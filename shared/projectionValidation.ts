import {z} from 'zod';
import {limits} from './limits.js';
const dimension=z.number().int().min(1).max(limits.panoramaWidth),offset=z.number().int().min(0).max(limits.panoramaWidth),id=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const face=z.object({assetId:id,previewAssetId:id}).strict();
const equirectangular=z.object({type:z.literal('equirectangular'),crop:z.object({fullWidth:dimension,fullHeight:dimension,left:offset,top:offset}).strict().optional()}).strict();
const cylindrical=z.object({type:z.literal('cylindrical'),horizontalFovDegrees:z.number().min(1).max(360)}).strict();
const flat=z.object({type:z.literal('flat'),horizontalFovDegrees:z.number().min(1).max(160)}).strict();
export const sceneProjectionSchema=z.discriminatedUnion('type',[
  equirectangular,cylindrical,flat,
  z.object({type:z.literal('cubemap'),faces:z.object({left:face,front:face,right:face,back:face,top:face,bottom:face}).strict(),flipTopBottom:z.boolean().optional()}).strict(),
]);
