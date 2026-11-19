import type {SpherePoint,SurfaceCorners} from './model.js';
import {convex,type Point} from './surfaces.js';

export type HotspotGeometry =
  | {kind:'polygon';vertices:SpherePoint[];fillOpacity?:number}
  | {kind:'projected';corners:SurfaceCorners};
export interface HotspotGeometryEdit {hotspotId:string;mode:'draw'|'edit';kind:HotspotGeometry['kind']}

type Vector=[number,number,number];
const vector=(point:SpherePoint):Vector=>[Math.cos(point.pitch)*Math.sin(point.yaw),Math.sin(point.pitch),Math.cos(point.pitch)*Math.cos(point.yaw)];
const dot=(a:Vector,b:Vector)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Vector,b:Vector):Vector=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function normalize(value:Vector):Vector|undefined{const length=Math.hypot(...value);return length>1e-9?value.map(component=>component/length) as Vector:undefined;}
function centerVector(points:SpherePoint[]):Vector|undefined{return normalize(points.map(vector).reduce<Vector>((total,value)=>[total[0]+value[0],total[1]+value[1],total[2]+value[2]],[0,0,0]));}
export function sphericalPolygonCenter(points:SpherePoint[]):SpherePoint|undefined{
  const center=centerVector(points);if(!center)return;
  return{yaw:Math.hypot(center[0],center[2])<1e-12?0:Math.atan2(center[0],center[2]),pitch:Math.asin(Math.max(-1,Math.min(1,center[1])))};
}
/** Great-circle edges become straight under this projection, including across ±π. */
function projectPolygon(points:SpherePoint[]):Point[]|undefined{
  const normal=centerVector(points);if(!normal)return;
  const reference:Vector=Math.abs(normal[1])<.9?[0,1,0]:[1,0,0];
  const right=normalize(cross(reference,normal))!;const up=cross(normal,right);
  const vectors=points.map(vector);if(vectors.some(value=>dot(value,normal)<=.01))return;
  return vectors.map(value=>({x:dot(value,right)/dot(value,normal),y:dot(value,up)/dot(value,normal)}));
}
function intersects(a:Point,b:Point,c:Point,d:Point,epsilon:number){
  const turn=(p:Point,q:Point,r:Point)=>(q.x-p.x)*(r.y-p.y)-(q.y-p.y)*(r.x-p.x);
  const on=(p:Point,q:Point,r:Point)=>Math.abs(turn(p,q,r))<=epsilon&&r.x>=Math.min(p.x,q.x)-epsilon&&r.x<=Math.max(p.x,q.x)+epsilon&&r.y>=Math.min(p.y,q.y)-epsilon&&r.y<=Math.max(p.y,q.y)+epsilon;
  const abC=turn(a,b,c),abD=turn(a,b,d),cdA=turn(c,d,a),cdB=turn(c,d,b);
  return (abC>epsilon&&abD< -epsilon||abC< -epsilon&&abD>epsilon)&&(cdA>epsilon&&cdB< -epsilon||cdA< -epsilon&&cdB>epsilon)||on(a,b,c)||on(a,b,d)||on(c,d,a)||on(c,d,b);
}
export function polygonIssue(vertices:SpherePoint[]):string|undefined{
  if(vertices.length<3||vertices.length>64)return 'A polygon needs 3 to 64 vertices.';
  if(vertices.some(point=>!Number.isFinite(point.yaw)||!Number.isFinite(point.pitch)||Math.abs(point.yaw)>Math.PI*2||Math.abs(point.pitch)>Math.PI/2))return 'Use finite spherical coordinates within the panorama.';
  const vectors=vertices.map(vector);
  for(let i=0;i<vectors.length;i++)for(let j=i+1;j<vectors.length;j++)if(Math.hypot(...vectors[i].map((value,axis)=>value-vectors[j][axis]))<1e-6)return 'Each polygon vertex must be distinct; the last vertex closes automatically.';
  const points=projectPolygon(vertices);if(!points)return 'Keep a region within one hemisphere. Split a larger region into separate hotspots.';
  const scale=Math.max(1,...points.flatMap(point=>[Math.abs(point.x),Math.abs(point.y)])),epsilon=1e-10*scale*scale;
  for(let i=0;i<points.length;i++)for(let j=i+1;j<points.length;j++){
    if((i+1)%points.length===j||(j+1)%points.length===i)continue;
    if(intersects(points[i],points[(i+1)%points.length],points[j],points[(j+1)%points.length],epsilon))return 'Polygon edges must not cross or overlap.';
  }
  const area=points.reduce((sum,point,index)=>{const next=points[(index+1)%points.length];return sum+point.x*next.y-next.x*point.y;},0);
  if(Math.abs(area)<=epsilon)return 'The region must enclose an area.';
}
export function hotspotGeometryIssue(geometry:HotspotGeometry):string|undefined{
  if(geometry.kind==='polygon')return polygonIssue(geometry.vertices);
  const projected=projectPolygon(geometry.corners);
  if(geometry.corners.length!==4||geometry.corners.some(point=>!Number.isFinite(point.yaw)||!Number.isFinite(point.pitch)||Math.abs(point.yaw)>Math.PI*2||Math.abs(point.pitch)>Math.PI/2)||!projected||!convex(projected))return 'Keep four distinct corners in order around a convex projected surface.';
}
/** Only explicit authoring uses starter coordinates; imports retain their supplied geometry. */
