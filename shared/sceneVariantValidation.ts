import {z} from 'zod';
const id=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
export const sceneVariantSetSchema=z.object({
  id,name:z.string().trim().min(1).max(160),
  entries:z.array(z.object({sceneId:id,label:z.string().trim().min(1).max(160),yawOffset:z.number().finite().min(-Math.PI).max(Math.PI),alignmentReviewed:z.boolean()})).min(2).max(16),
});
