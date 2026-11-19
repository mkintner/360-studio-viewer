import type {TripodCover} from '../../shared/model';
export function tripodCorners(cover: TripodCover) {
  const {yaw: y, pitch: p, rotation: r} = cover;
  const center = [Math.sin(y)*Math.cos(p), Math.sin(p), Math.cos(y)*Math.cos(p)];
  const right = [Math.cos(y), 0, -Math.sin(y)];
  const up = [-Math.sin(y)*Math.sin(p), Math.cos(p), -Math.cos(y)*Math.sin(p)];
  const t = Math.tan(cover.size * Math.PI / 360);
  return [[-1,1],[1,1],[1,-1],[-1,-1]].map(([x,z]) => {
    const a = (x*Math.cos(r)-z*Math.sin(r))*t, b = (x*Math.sin(r)+z*Math.cos(r))*t;
    const v = center.map((n,i) => n + right[i]*a + up[i]*b);
    const length = Math.hypot(...v);
    return {yaw: Math.atan2(v[0],v[2]), pitch: Math.asin(v[1]/length)};
  }) as [{yaw:number;pitch:number},{yaw:number;pitch:number},{yaw:number;pitch:number},{yaw:number;pitch:number}];
}
