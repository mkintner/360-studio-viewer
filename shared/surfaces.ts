import type {SurfaceCorners} from './model.js';
export type Point={x:number;y:number};
export function convex(points:Point[]):boolean {
 if(points.length!==4||points.some(p=>!Number.isFinite(p.x+p.y)))return false;
 const cross=points.map((p,i)=>{const b=points[(i+1)%4],c=points[(i+2)%4];return(b.x-p.x)*(c.y-b.y)-(b.y-p.y)*(c.x-b.x);});
 return cross.every(v=>v>1e-6)||cross.every(v=>v< -1e-6);
}
export function validCorners(corners:SurfaceCorners):boolean {
 // Gnomonic projection about the average direction also handles the panorama seam.
 const vectors=corners.map(p=>[Math.cos(p.pitch)*Math.sin(p.yaw),Math.sin(p.pitch),Math.cos(p.pitch)*Math.cos(p.yaw)]);
 const center=[0,1,2].map(i=>vectors.reduce((n,v)=>n+v[i],0));const length=Math.hypot(...center);if(length<.01)return false;
 const n=center.map(v=>v/length);const right=[n[2],0,-n[0]];const r=Math.hypot(...right);if(r<1e-6)return false;for(let i=0;i<3;i++)right[i]/=r;
 const up=[n[1]*right[2]-n[2]*right[1],n[2]*right[0]-n[0]*right[2],n[0]*right[1]-n[1]*right[0]];
 const dot=(a:number[],b:number[])=>a.reduce((s,v,i)=>s+v*b[i],0);
 if(vectors.some(v=>dot(v,n)<.05))return false;
 return convex(vectors.map(v=>({x:dot(v,right)/dot(v,n),y:dot(v,up)/dot(v,n)})));
}
export function homography(p:Point[]) {
 const [a,b,c,d]=p,dx1=b.x-c.x,dx2=d.x-c.x,dx3=a.x-b.x+c.x-d.x,dy1=b.y-c.y,dy2=d.y-c.y,dy3=a.y-b.y+c.y-d.y;
 const det=dx1*dy2-dx2*dy1;if(Math.abs(det)<1e-10)return;
 const g=(dx3*dy2-dx2*dy3)/det,h=(dx1*dy3-dx3*dy1)/det;
 return [b.x-a.x+g*b.x,d.x-a.x+h*d.x,a.x,b.y-a.y+g*b.y,d.y-a.y+h*d.y,a.y,g,h];
}
export function transformPoint(m:number[],x:number,y:number):Point {const w=m[6]*x+m[7]*y+1;return{x:(m[0]*x+m[1]*y+m[2])/w,y:(m[3]*x+m[4]*y+m[5])/w};}
export function cssProjection(points:Point[],width=640,height=360) {const m=homography(points);return m?`matrix3d(${[m[0]/width,m[3]/width,0,m[6]/width,m[1]/height,m[4]/height,0,m[7]/height,0,0,1,0,m[2],m[5],0,1].join(',')})`:undefined;}
