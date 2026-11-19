import {limits} from './limits.js';

export const cubeFaces=['left','front','right','back','top','bottom']as const;
export type CubeFace=typeof cubeFaces[number];
export interface PanoramaCrop {fullWidth:number;fullHeight:number;left:number;top:number}
export type SingleImageProjection=
  {type:'equirectangular';crop?:PanoramaCrop}|
  {type:'cylindrical';horizontalFovDegrees:number}|
  {type:'flat';horizontalFovDegrees:number};
export type SceneProjection=SingleImageProjection|{type:'cubemap';faces:Record<CubeFace,{assetId:string;previewAssetId:string}>;flipTopBottom?:boolean};
/** Import specifications describe source interpretation before asset IDs exist. */
export type ProjectionImportSpec=SingleImageProjection|{type:'cubemap';flipTopBottom?:boolean};
export type ProjectionInputRole='image'|CubeFace;
export const projectionLimits=Object.freeze({cubeFaceSide:4096,cubePreviewSide:2048,cubeTotalPixels:6*4096*4096});
export const fullEquirectangular:SingleImageProjection=Object.freeze({type:'equirectangular'});
const radians=(degrees:number)=>degrees*Math.PI/180;
const wrap=(yaw:number)=>((yaw+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;

export function projectionFamily(projection?:SceneProjection):'tiled-equirectangular'|'cropped-equirectangular'|'cubemap'|'projected-image'{
  if(!projection||projection.type==='equirectangular')return projection?.crop?'cropped-equirectangular':'tiled-equirectangular';
  return projection.type==='cubemap'?'cubemap':'projected-image';
}

/** Source dimensions, not resized preview dimensions. Existing scenes without
 * metadata preserve the full 2:1 contract. All units here are explicit. */
export function projectionDimensionIssues(projection:SceneProjection|ProjectionImportSpec|undefined,width:number,height:number):string[]{
  const errors:string[]=[];
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1)return['Source image dimensions must be positive integers.'];
  const type=projection?.type??'equirectangular';
  const side=type==='flat'?limits.displayImageSide:type==='cubemap'?projectionLimits.cubeFaceSide:limits.panoramaWidth;
  const pixels=type==='flat'?limits.displayImagePixels:limits.panoramaPixels;
  if(width>side||height>side||width*height>pixels)errors.push('Source image exceeds the supported pixel dimensions.');
  if(type==='cubemap'){
    if(width!==height)errors.push('Each cubemap face must be square.');
    if(width*height*6>projectionLimits.cubeTotalPixels)errors.push('The six cubemap faces exceed the combined pixel limit.');
  }else if(!projection||projection.type==='equirectangular'){
    const crop=projection?.crop;
    if(!crop){if(width!==height*2)errors.push('Full equirectangular images must have a 2:1 ratio.');}
    else{
      if(![crop.fullWidth,crop.fullHeight,crop.left,crop.top].every(Number.isSafeInteger)||crop.fullWidth<2||crop.fullHeight<1||crop.left<0||crop.top<0)errors.push('Panorama crop dimensions and offsets must be nonnegative integers.');
      if(crop.fullWidth!==crop.fullHeight*2)errors.push('The full panorama canvas must have a 2:1 ratio.');
      if(crop.fullWidth>limits.panoramaWidth||crop.fullWidth*crop.fullHeight>limits.panoramaPixels)errors.push('The full panorama canvas exceeds the supported pixel dimensions.');
      if(crop.left+width>crop.fullWidth||crop.top+height>crop.fullHeight)errors.push('The source crop must fit inside its full panorama canvas.');
    }
  }else if(projection.type==='flat'||projection.type==='cylindrical'){
    if(!Number.isFinite(projection.horizontalFovDegrees)||projection.horizontalFovDegrees<1||projection.horizontalFovDegrees>(type==='flat'?160:360))errors.push('The source horizontal field of view is outside its supported range.');
  }
  return errors;
}

export interface ProjectionInputMetadata {id:string;role:ProjectionInputRole;width:number;height:number;mime:string;bytes:number}
/** Validate the complete source set before decoding or staging any project asset. */
export function croppedPanoramaData(crop:PanoramaCrop,sourceWidth:number,sourceHeight:number,previewWidth:number,previewHeight:number){
  const xScale=previewWidth/sourceWidth,yScale=previewHeight/sourceHeight;
  return{fullWidth:crop.fullWidth*xScale,fullHeight:crop.fullHeight*yScale,croppedWidth:previewWidth,croppedHeight:previewHeight,croppedX:crop.left*xScale,croppedY:crop.top*yScale};
}

/** Pixel X runs left-to-right and Y top-to-bottom. Spherical yaw/pitch follow
 * the existing PSV convention: center is yaw0, positive yaw moves right. */
export function projectionPixelToSpherical(projection:SingleImageProjection|undefined,width:number,height:number,point:{x:number;y:number}):{yaw:number;pitch:number}|undefined{
  if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<0||point.x>width||point.y<0||point.y>height||projectionDimensionIssues(projection,width,height).length)return;
  if(!projection||projection.type==='equirectangular'){
    const crop=projection?.crop,fullWidth=crop?.fullWidth??width,fullHeight=crop?.fullHeight??height;
    return{yaw:wrap(((point.x+(crop?.left??0))/fullWidth-.5)*Math.PI*2),pitch:(.5-(point.y+(crop?.top??0))/fullHeight)*Math.PI};
  }
  const horizontal=radians(projection.horizontalFovDegrees),u=point.x/width-.5,v=.5-point.y/height;
  if(projection.type==='cylindrical')return{yaw:u*horizontal,pitch:Math.atan(v*horizontal*height/width)};
  const x=2*u*Math.tan(horizontal/2),y=2*v*Math.tan(horizontal/2)*height/width;
  return{yaw:Math.atan(x),pitch:Math.atan2(y,Math.hypot(1,x))};
}

export function projectionSphericalToPixel(projection:SingleImageProjection|undefined,width:number,height:number,point:{yaw:number;pitch:number}):{x:number;y:number}|undefined{
  if(!Number.isFinite(point.yaw)||!Number.isFinite(point.pitch)||Math.abs(point.pitch)>Math.PI/2||projectionDimensionIssues(projection,width,height).length)return;
  const yaw=wrap(point.yaw);let x:number,y:number;
  if(!projection||projection.type==='equirectangular'){
    const crop=projection?.crop;x=(yaw/(Math.PI*2)+.5)*(crop?.fullWidth??width)-(crop?.left??0);y=(.5-point.pitch/Math.PI)*(crop?.fullHeight??height)-(crop?.top??0);
  }else{
    const horizontal=radians(projection.horizontalFovDegrees);
    if(projection.type==='cylindrical'){x=(yaw/horizontal+.5)*width;y=(.5-Math.tan(point.pitch)/(horizontal*height/width))*height;}
    else{
      if(Math.cos(yaw)<=0)return;const tangent=Math.tan(yaw),half=Math.tan(horizontal/2);
      x=(tangent/(2*half)+.5)*width;y=(.5-Math.tan(point.pitch)*Math.hypot(1,tangent)/(2*half*height/width))*height;
    }
  }
  const epsilon=1e-7;if(x< -epsilon||x>width+epsilon||y< -epsilon||y>height+epsilon)return;
  return{x:Math.max(0,Math.min(width,x)),y:Math.max(0,Math.min(height,y))};
}

/** Flat previews show the crop or front cube face, so north can be uncovered. */
export function projectionNorthPosition(projection:SceneProjection|undefined,width:number,height:number,northHeading:number):number|undefined{
  const image=projection?.type==='cubemap'?{type:'flat' as const,horizontalFovDegrees:90}:projection;
  const point=projectionSphericalToPixel(image,width,height,{yaw:-northHeading,pitch:0});
  return point?point.x/width:undefined;
}
