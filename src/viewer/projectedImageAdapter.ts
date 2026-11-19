import {AbstractAdapter,CONSTANTS,utils,type PanoramaPosition,type Position,type TextureData} from '@photo-sphere-viewer/core';
import {CylinderGeometry,DoubleSide,Mesh,MeshBasicMaterial,PlaneGeometry,PerspectiveCamera,type BufferGeometry,type Texture} from 'three';
import {projectionDimensionIssues,projectionPixelToSpherical,projectionSphericalToPixel,type SingleImageProjection} from '../../shared/projections';

export type ProjectedImageProjection=Exclude<SingleImageProjection,{type:'equirectangular'}>;
export interface ProjectedImageSource {path:string;projection:ProjectedImageProjection;width:number;height:number}
export interface ProjectedImageData {projection:ProjectedImageProjection;width:number;height:number}
type ProjectedMesh=Mesh<BufferGeometry,MeshBasicMaterial>;
type ProjectedTexture=TextureData<Texture,ProjectedImageSource,ProjectedImageData>;

/** Real image-plane/cylinder geometry. The existing spherical camera and marker
 * rays retain their coordinates; source pixels are not stretched over a sphere. */
export class ProjectedImageAdapter extends AbstractAdapter<ProjectedImageSource,ProjectedImageData,Texture,ProjectedMesh>{
  static readonly id='cnerd-projected-image';
  static readonly supportsDownload=false;

  async loadTexture(source:ProjectedImageSource,loader=true):Promise<ProjectedTexture>{
    const issues=projectionDimensionIssues(source.projection,source.width,source.height);
    if(issues.length||!source.path)throw new Error(issues.join(' ')||'Projected source path is missing.');
    // Planes and tall cylinders can extend beyond PSV's fixed sphere far plane.
    // Use its supported renderer hook, retaining the actual perspective rays.
    const half=source.projection.horizontalFovDegrees*Math.PI/360;
    const vertical=source.projection.type==='flat'?Math.tan(half)*source.height/source.width:half*source.height/source.width;
    const far=CONSTANTS.SPHERE_RADIUS*Math.max(2,Math.hypot(1,source.projection.type==='flat'?Math.tan(half):0,vertical)*1.1);
    this.viewer.renderer.setCustomRenderer(renderer=>({render:(scene,camera)=>{const perspective=camera as PerspectiveCamera;if(perspective.isPerspectiveCamera&&perspective.far!==far){perspective.far=far;perspective.updateProjectionMatrix();}renderer.render(scene,camera);}}));
    const blob=await this.viewer.textureLoader.loadFile(source.path,loader?value=>this.viewer.loader.setProgress(value):undefined,source.path);
    const image=await this.viewer.textureLoader.blobToImage(blob);
    if(!image.width||!image.height||Math.abs(image.width/image.height-source.width/source.height)>Math.max(1/source.height,1/image.height))throw new Error('Projected preview dimensions do not match its source aspect ratio.');
    return{panorama:source,texture:utils.createTexture(image),panoData:{projection:source.projection,width:source.width,height:source.height},cacheKey:source.path};
  }
  createMesh(data:ProjectedImageData):ProjectedMesh{
    const radius=CONSTANTS.SPHERE_RADIUS,horizontal=data.projection.horizontalFovDegrees*Math.PI/180;
    let geometry:BufferGeometry;
    if(data.projection.type==='flat'){
      const width=2*radius*Math.tan(horizontal/2),height=width*data.height/data.width;
      geometry=new PlaneGeometry(width,height).scale(-1,1,1).translate(0,0,radius);
    }else{
      const height=radius*horizontal*data.height/data.width;
      geometry=new CylinderGeometry(radius,radius,height,128,1,true,-horizontal/2,horizontal).scale(-1,1,1);
    }
    return new Mesh(geometry,new MeshBasicMaterial({side:DoubleSide,transparent:true}));
  }
  setTexture(mesh:ProjectedMesh,data:ProjectedTexture){mesh.material.map=data.texture;mesh.material.needsUpdate=true;}
  setTextureOpacity(mesh:ProjectedMesh,opacity:number){mesh.material.opacity=opacity;}
  disposeTexture(data:ProjectedTexture){data.texture.dispose();}
  disposeMesh(mesh:ProjectedMesh){mesh.geometry.dispose();mesh.material.dispose();}
  textureCoordsToSphericalCoords(point:PanoramaPosition,data:ProjectedImageData):Position{
    const position=projectionPixelToSpherical(data.projection,data.width,data.height,{x:point.textureX!,y:point.textureY!});
    if(!position)throw new Error('The selected texture point is outside this image.');return position;
  }
  sphericalCoordsToTextureCoords(point:Position,data:ProjectedImageData):PanoramaPosition{
    const position=projectionSphericalToPixel(data.projection,data.width,data.height,point);
    // PSV's equirectangular adapter also returns absent texture coordinates for
    // empty crop areas. Its public PanoramaPosition declaration is stricter.
    if(!position)return {textureX:undefined,textureY:undefined} as unknown as PanoramaPosition;
    return{textureX:position.x,textureY:position.y};
  }
}
