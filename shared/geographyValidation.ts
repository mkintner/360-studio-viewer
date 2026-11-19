import {z} from 'zod';
import {safeMapUrl,validTileTemplate} from './geography.js';
export const geoPointSchema=z.object({latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180)}).strict();
export const geographicMapSchema=z.object({
  enabled:z.boolean(),startVisible:z.boolean().optional(),provider:z.enum(['none','osm','xyz']),
  urlTemplate:z.string().max(4000).refine(validTileTemplate,'Use an HTTPS XYZ tile URL with {z}, {x} and {y} placeholders').optional(),
  attribution:z.string().trim().max(500).optional(),attributionUrl:z.string().max(2000).refine(safeMapUrl,'Use an HTTPS attribution link').optional(),
  maxZoom:z.number().int().min(1).max(22).optional(),center:geoPointSchema.optional(),zoom:z.number().min(0).max(22).optional(),
}).strict().superRefine((settings,context)=>{
  if(settings.provider==='xyz'&&(!settings.urlTemplate||!settings.attribution?.trim()))context.addIssue({code:'custom',message:'Custom tile providers require a valid URL and visible attribution.'});
});
