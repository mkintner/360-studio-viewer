import {z} from 'zod';
import {hotspotEasings,hotspotKeyframeIssue} from './hotspotKeyframes.js';

export const hotspotKeyframeSchema=z.object({offset:z.number().min(0).max(1),x:z.number().min(-200).max(200).optional(),y:z.number().min(-200).max(200).optional(),scale:z.number().min(.1).max(4).optional(),rotation:z.number().min(-1080).max(1080).optional(),opacity:z.number().min(0).max(1).optional(),color:z.string().regex(/^#[\da-f]{6}$/i).optional(),easing:z.enum(hotspotEasings).optional()}).strict();
export const hotspotKeyframesSchema=z.array(hotspotKeyframeSchema).min(2).max(32).superRefine((frames,context)=>{const message=hotspotKeyframeIssue(frames);if(message)context.addIssue({code:'custom',message});});
