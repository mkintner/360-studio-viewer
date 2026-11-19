import {z} from 'zod';
import {hotspotAnimationSchema} from './hotspotAnimationValidation.js';
import {vectorArtworkSchema} from './hotspotVectorValidation.js';
const color=z.string().regex(/^#[\da-f]{6}$/i),id=z.string().regex(/^[A-Za-z0-9_-]{1,24}$/),assetId=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const hotspotLayerSourceSchema=z.discriminatedUnion('type',[
  z.object({type:z.literal('shape'),shape:z.enum(['circle','ring','diamond','arrow','rectangle'])}).strict(),
  z.object({type:z.literal('text'),text:z.string().max(160),fontFamily:z.enum(['sans-serif','serif','monospace']).optional(),fontSize:z.number().min(8).max(160).optional(),fontWeight:z.number().int().min(100).max(900).optional(),align:z.enum(['left','center','right']).optional()}).strict(),
  z.object({type:z.literal('image'),assetId,fit:z.enum(['contain','cover']).optional(),mask:z.enum(['none','circle','rounded']).optional()}).strict(),
  z.object({type:z.literal('svg'),artwork:vectorArtworkSchema}).strict(),
]);
export const hotspotLayerSchema=z.object({
  id,name:z.string().max(80).optional(),source:hotspotLayerSourceSchema,
  x:z.number().min(-200).max(200).optional(),y:z.number().min(-200).max(200).optional(),width:z.number().min(1).max(400).optional(),height:z.number().min(1).max(400).optional(),
  rotation:z.number().min(-360).max(360).optional(),opacity:z.number().min(0).max(1).optional(),visible:z.boolean().optional(),
  color:color.optional(),borderColor:color.optional(),borderWidth:z.number().min(0).max(12).optional(),cornerRadius:z.number().min(0).max(50).optional(),padding:z.number().min(0).max(40).optional(),
  shadow:z.object({x:z.number().min(-40).max(40),y:z.number().min(-40).max(40),blur:z.number().min(0).max(40),color}).strict().optional(),outline:z.object({width:z.number().min(0).max(12),color}).strict().optional(),
  animation:hotspotAnimationSchema.optional(),
}).strict();
export const hotspotLayersSchema=z.array(hotspotLayerSchema).min(1).max(16).refine(layers=>new Set(layers.map(layer=>layer.id)).size===layers.length,'Layer identifiers must be unique.');
