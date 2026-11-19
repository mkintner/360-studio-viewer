import {z} from 'zod';
import {validVectorPath, vectorArtworkIssues, vectorIdPattern, vectorLimits, vectorNumberLimit, type VectorNode} from './hotspotVector.js';

const number=z.number().min(-vectorNumberLimit).max(vectorNumberLimit),positive=number.nonnegative(),alpha=z.number().min(0).max(1),id=z.string().regex(vectorIdPattern),color=z.string().regex(/^#[\da-f]{6}$/i);
const matrix=z.tuple([number,number,number,number,number,number]);
export const vectorPaintSchema=z.discriminatedUnion('kind',[z.object({kind:z.literal('none')}).strict(),z.object({kind:z.literal('current')}).strict(),z.object({kind:z.literal('color'),color}).strict(),z.object({kind:z.literal('gradient'),id}).strict()]);
export const vectorStyleSchema=z.object({fill:vectorPaintSchema.optional(),stroke:vectorPaintSchema.optional(),color:color.optional(),opacity:alpha.optional(),fillOpacity:alpha.optional(),strokeOpacity:alpha.optional(),strokeWidth:positive.optional(),lineCap:z.enum(['butt','round','square']).optional(),lineJoin:z.enum(['miter','round','bevel']).optional(),miterLimit:z.number().min(1).max(1000).optional(),fillRule:z.enum(['nonzero','evenodd']).optional(),dashArray:z.array(positive).max(64).optional(),dashOffset:number.optional(),clipId:id.optional()}).strict();
const base={id,transform:matrix.optional(),style:vectorStyleSchema.optional()};
export const vectorNodeSchema:z.ZodType<VectorNode>=z.lazy(()=>z.discriminatedUnion('type',[
  z.object({...base,type:z.literal('group'),children:z.array(vectorNodeSchema).max(vectorLimits.nodes)}).strict(),
  z.object({...base,type:z.literal('path'),d:z.string().max(vectorLimits.pathChars).refine(validVectorPath,'Invalid or excessive vector path.')}).strict(),
  z.object({...base,type:z.literal('rect'),x:number,y:number,width:positive,height:positive,rx:positive.optional(),ry:positive.optional()}).strict(),
  z.object({...base,type:z.literal('circle'),cx:number,cy:number,r:positive}).strict(),
  z.object({...base,type:z.literal('ellipse'),cx:number,cy:number,rx:positive,ry:positive}).strict(),
  z.object({...base,type:z.literal('line'),x1:number,y1:number,x2:number,y2:number}).strict(),
  z.object({...base,type:z.enum(['polyline','polygon']),points:z.array(z.tuple([number,number])).min(2).max(vectorLimits.points)}).strict(),
  z.object({...base,type:z.literal('text'),x:number,y:number,text:z.string().max(1000),fontFamily:z.enum(['sans-serif','serif','monospace']).optional(),fontSize:positive.optional(),fontWeight:z.number().int().min(100).max(900).optional(),anchor:z.enum(['start','middle','end']).optional()}).strict(),
]));
const gradientBase={id,units:z.enum(['objectBoundingBox','userSpaceOnUse']).optional(),transform:matrix.optional(),spread:z.enum(['pad','reflect','repeat']).optional(),stops:z.array(z.object({offset:alpha,color,opacity:alpha.optional()}).strict()).min(1).max(vectorLimits.stops)};
export const vectorGradientSchema=z.discriminatedUnion('type',[
  z.object({...gradientBase,type:z.literal('linear'),x1:number,y1:number,x2:number,y2:number}).strict(),
  z.object({...gradientBase,type:z.literal('radial'),cx:number,cy:number,r:positive,fx:number,fy:number}).strict(),
]);
const rawArtworkSchema=z.object({viewBox:z.tuple([number,number,z.number().positive().max(vectorNumberLimit),z.number().positive().max(vectorNumberLimit)]),nodes:z.array(vectorNodeSchema).min(1).max(vectorLimits.nodes),gradients:z.array(vectorGradientSchema).max(vectorLimits.gradients).optional(),clips:z.array(z.object({id,units:z.enum(['userSpaceOnUse','objectBoundingBox']).optional(),nodes:z.array(vectorNodeSchema).min(1).max(vectorLimits.nodes)}).strict()).max(vectorLimits.clips).optional(),source:z.object({name:z.string().max(256),encoding:z.literal('utf-8'),text:z.string().max(vectorLimits.sourceBytes)}).strict().optional()}).strict();
/** Iterative admission keeps deeply nested imported JSON away from recursive Zod traversal. */
function nestingIssue(input:unknown):string|undefined{
  const stack:{value:unknown;depth:number}[]=[{value:input,depth:0}];let count=0;
  while(stack.length){const {value,depth}=stack.pop()!;if(!value||typeof value!=='object')continue;if(depth>32)return'Artwork nesting is too deep.';if(++count>4096)return'Artwork has too many structures.';for(const child of Object.values(value))stack.push({value:child,depth:depth+1});}
}
export const vectorArtworkSchema=z.unknown().superRefine((input,ctx)=>{const issue=nestingIssue(input);if(issue)ctx.addIssue({code:'custom',message:issue});}).pipe(rawArtworkSchema).superRefine((artwork,ctx)=>{for(const message of vectorArtworkIssues(artwork))ctx.addIssue({code:'custom',message});});
