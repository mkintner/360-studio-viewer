import {EquirectangularAdapter,type AdapterConstructor} from '@photo-sphere-viewer/core';
import {EquirectangularTilesAdapter} from '@photo-sphere-viewer/equirectangular-tiles-adapter';
import {CubemapAdapter} from '@photo-sphere-viewer/cubemap-adapter';
import {cubeFaces,croppedPanoramaData,projectionFamily,type SceneProjection} from '../../shared/projections';
import type {Scene} from '../../shared/model';
import {ProjectedImageAdapter} from './projectedImageAdapter';

/** Explicit source interpretation; XMP never silently overrides reviewed data. */
export function projectionViewerAdapter(projection?:SceneProjection):AdapterConstructor|[AdapterConstructor,unknown]{
  switch(projectionFamily(projection)){
    case'tiled-equirectangular':return[EquirectangularTilesAdapter,{baseBlur:false}];
    case'cropped-equirectangular':return[EquirectangularAdapter,{useXmpData:false}];
    case'cubemap':return CubemapAdapter;
    case'projected-image':return ProjectedImageAdapter;
  }
}
export function projectionPanoramaSource(scene:Scene,assetUrl:(id:string)=>string){
  const projection=scene.projection,path=assetUrl(scene.previewAssetId??scene.assetId);
  if(projection?.type==='cubemap')return{type:'separate',paths:Object.fromEntries(cubeFaces.map(face=>[face,assetUrl(projection.faces[face].previewAssetId)])),flipTopBottom:projection.flipTopBottom??false};
  if(projection?.type==='flat'||projection?.type==='cylindrical')return{path,projection,width:scene.width,height:scene.height};
  if(projection?.crop){const crop=projection.crop;return{path,data:(image:HTMLImageElement)=>croppedPanoramaData(crop,scene.width,scene.height,image.width,image.height)};}
  return{baseUrl:path,levels:scene.tiles.length?scene.tiles.map(({width,cols,rows})=>({width,cols,rows})):[{width:scene.width,cols:1,rows:1}],tileUrl:(col:number,row:number,level:number)=>{const id=scene.tiles[level]?.assetIds[row]?.[col];return id?assetUrl(id):null;}};
}
