import {z} from 'zod';
import {hotspotDirections} from './hotspotKeyframes.js';
import {hotspotKeyframesSchema} from './hotspotKeyframeValidation.js';
import {hotspotAnimations} from './hotspots.js';
export const hotspotAnimationSchema=z.object({
  type:z.enum(hotspotAnimations).optional(),duration:z.number().min(.2).max(30).optional(),loop:z.boolean().optional(),trigger:z.enum(['always','hover']).optional(),
  delay:z.number().min(0).max(60).optional(),iterations:z.number().int().min(1).max(100).optional(),direction:z.enum(hotspotDirections).optional(),keyframes:hotspotKeyframesSchema.optional(),
}).strict();
