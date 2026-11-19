import {z} from 'zod';
import {hotspotGeometryIssue} from './hotspotGeometry.js';

const point=z.object({yaw:z.number().min(-Math.PI*2).max(Math.PI*2),pitch:z.number().min(-Math.PI/2).max(Math.PI/2)}).strict();
export const hotspotGeometrySchema=z.discriminatedUnion('kind',[
  z.object({kind:z.literal('polygon'),vertices:z.array(point).min(3).max(64),fillOpacity:z.number().min(0).max(1).optional()}).strict(),
  z.object({kind:z.literal('projected'),corners:z.tuple([point,point,point,point])}).strict(),
]).superRefine((geometry,context)=>{
  const issue=hotspotGeometryIssue(geometry);if(issue)context.addIssue({code:'custom',message:issue,path:[geometry.kind==='polygon'?'vertices':'corners']});
});
