import {z} from 'zod';
import type {Project} from './model.js';
import {projectHotspots} from './actions.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const value = z.union([z.boolean(), z.number().min(-1e12).max(1e12), z.string().max(1000)]);
const point = z.object({yaw:z.number().min(-2*Math.PI).max(2*Math.PI),pitch:z.number().min(-Math.PI/2).max(Math.PI/2),zoom:z.number().min(0).max(100)});
export const tourVariableSchema = z.object({id, name:z.string().min(1).max(80),type:z.enum(['boolean','number','string']),initial:value}).refine(item=>typeof item.initial===item.type,'Variable initial value must match its type');
export const tourConditionSchema = z.discriminatedUnion('type',[
  z.object({type:z.literal('variable'),variableId:id,operator:z.enum(['eq','neq','gt','gte','lt','lte']),value}),
  z.object({type:z.literal('visited'),sceneId:id,visited:z.boolean()}),
  z.object({type:z.literal('completed'),hotspotId:id,completed:z.boolean()}),
  z.object({type:z.literal('device'),device:z.enum(['touch','mouse'])}),
  z.object({type:z.literal('zoom'),min:z.number().min(0).max(100),max:z.number().min(0).max(100)}).refine(item=>item.min<=item.max,'Minimum zoom must not exceed maximum'),
]);
export const tourActionSchema = z.union([
  z.object({type:z.literal('navigate'),linkId:id}),z.object({type:z.literal('view'),view:point,seconds:z.number().min(0).max(30).optional()}),
  z.object({type:z.literal('content'),spotId:id}),z.object({type:z.literal('close-content')}),
  z.discriminatedUnion('command',[
    z.object({type:z.literal('media'),spotId:id,command:z.literal('play')}),
    z.object({type:z.literal('media'),spotId:id,command:z.literal('pause')}),
    z.object({type:z.literal('media'),spotId:id,command:z.literal('seek'),value:z.number().min(0).max(86400)}),
    z.object({type:z.literal('media'),spotId:id,command:z.literal('volume'),value:z.number().min(0).max(1)}),
  ]),
  z.object({type:z.literal('visibility'),hotspotId:id,visible:z.boolean()}),
  z.object({type:z.literal('variable'),variableId:id,value}),z.object({type:z.literal('complete'),hotspotId:id,completed:z.boolean()}),
  z.object({type:z.literal('delay'),seconds:z.number().min(.1).max(60)}),z.object({type:z.literal('download'),assetId:id}),
]);
const trigger = z.discriminatedUnion('type',[
  z.object({type:z.literal('click')}),z.object({type:z.literal('focus')}),z.object({type:z.literal('scene-enter')}),
  z.object({type:z.literal('elapsed'),seconds:z.number().min(.1).max(3600)}),z.object({type:z.literal('view-angle'),angle:z.number().min(1).max(90)}),
]);
const annotationConditions=z.union([z.literal(false),z.array(tourConditionSchema).max(16)]);
export const hotspotBehaviorSchema = z.object({defaultAction:z.boolean().optional(),annotations:z.object({tooltip:annotationConditions.optional(),callout:annotationConditions.optional()}).strict().optional(),rules:z.array(z.object({id,trigger,conditions:z.array(tourConditionSchema).max(16).optional(),actions:z.array(tourActionSchema).min(1).max(32),once:z.boolean().optional()})).max(32)});
export function validateActionReferences(project: Project): string[] {
  const errors:string[]=[], variables=project.variables??[], hotspots=projectHotspots(project), hotspotIds=new Set(hotspots.map(item=>item.id));
  if(hotspotIds.size!==hotspots.length)errors.push('Navigation and information hotspot IDs must be unique across both types');
  if(new Set(variables.map(item=>item.id)).size!==variables.length)errors.push('Tour variable IDs must be unique');
  const checkVariable=(variableId:string,value:unknown,operator?:string)=>{const variable=variables.find(item=>item.id===variableId);if(!variable)errors.push(`Action references a missing variable: ${variableId}`);else if(typeof value!==variable.type)errors.push(`Value does not match variable type: ${variable.name}`);else if(operator&&!['eq','neq'].includes(operator)&&variable.type!=='number')errors.push(`Ordered comparisons require a number variable: ${variable.name}`);};
  for(const hotspot of hotspots){
    for(const [channel,conditions] of Object.entries(hotspot.behavior?.annotations??{}))if(conditions)for(const condition of conditions){
      if(condition.type==='variable')checkVariable(condition.variableId,condition.value,condition.operator);
      if(condition.type==='visited'&&!project.scenes.some(scene=>scene.id===condition.sceneId))errors.push(`Hotspot ${hotspot.id} ${channel} visibility references a missing scene`);
      if(condition.type==='completed'&&!hotspotIds.has(condition.hotspotId))errors.push(`Hotspot ${hotspot.id} ${channel} visibility references a missing hotspot`);
    }
    const rules=hotspot.behavior?.rules??[];
    if(new Set(rules.map(rule=>rule.id)).size!==rules.length)errors.push(`Hotspot ${hotspot.id} has duplicate rule IDs`);
    for(const rule of rules){
      if('content' in hotspot&&hotspot.content.type==='video'&&hotspot.content.display==='surface'&&(rule.trigger.type==='click'||rule.trigger.type==='focus'))errors.push(`Rule ${rule.id}: surface videos require an automatic trigger`);
      for(const condition of rule.conditions??[]){
        if(condition.type==='variable')checkVariable(condition.variableId,condition.value,condition.operator);
        if(condition.type==='visited'&&!project.scenes.some(scene=>scene.id===condition.sceneId))errors.push(`Rule ${rule.id} references a missing scene`);
        if(condition.type==='completed'&&!hotspotIds.has(condition.hotspotId))errors.push(`Rule ${rule.id} references a missing hotspot`);
      }
      let delay=0;
      for(const action of rule.actions){
        if(action.type==='navigate'&&!project.links.some(link=>link.id===action.linkId&&link.fromSceneId===hotspot.sceneId))errors.push(`Rule ${rule.id} must navigate through a link from its own scene`);
        if(action.type==='content'||action.type==='media'){
          const spot=project.infoSpots?.find(item=>item.id===action.spotId);
          if(!spot)errors.push(`Rule ${rule.id} references missing content`);
          else if(action.type==='media'&&!['audio','video'].includes(spot.content.type))errors.push(`Rule ${rule.id} media target is not audio or video`);
        }
        if((action.type==='visibility'||action.type==='complete')&&!hotspotIds.has(action.hotspotId))errors.push(`Rule ${rule.id} references a missing hotspot`);
        if(action.type==='variable')checkVariable(action.variableId,action.value);
        if(action.type==='delay')delay+=action.seconds;
        if(action.type==='download'){
          if(!project.assets[action.assetId])errors.push(`Rule ${rule.id} references a missing download asset`);
          else if(project.assets[action.assetId].kind==='original')errors.push(`Rule ${rule.id} cannot expose an original source asset as a download`);
          if(rule.trigger.type!=='click')errors.push(`Rule ${rule.id}: downloads require a click trigger`);
        }
      }
      if(delay>300)errors.push(`Rule ${rule.id} exceeds five minutes of delays`);
    }
  }
  return errors;
}
