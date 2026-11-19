import {z} from 'zod';
import {tourActionSchema,tourConditionSchema} from './actionValidation.js';
import type {TourTimeline,TimelineAction} from './timelines.js';
import type {Project} from './model.js';
const id=z.string().regex(/^[A-Za-z0-9_-]{1,128}$/),time=z.number().min(0).max(7200);
const view=z.object({yaw:z.number().min(-2*Math.PI).max(2*Math.PI),pitch:z.number().min(-Math.PI/2).max(Math.PI/2),zoom:z.number().min(0).max(100)}).strict();
export const timelineActionSchema=tourActionSchema.refine((action):action is TimelineAction=>!['view','delay','download'].includes(action.type),'Camera motion belongs on the camera track; delays and automatic downloads are not timeline commands.') as z.ZodType<TimelineAction>;
export const timelineSchema:z.ZodType<TourTimeline>=z.object({
  id,sceneId:id,name:z.string().trim().min(1).max(160),duration:z.number().min(.1).max(7200),loop:z.boolean().optional(),autoplay:z.boolean().optional(),
  camera:z.array(z.object({id,time,view,easing:z.enum(['linear','smooth','ease-in','ease-out','hold']).optional()}).strict()).max(256),
  captions:z.array(z.object({id,start:time,end:time,text:z.string().max(2000)}).strict()).max(256),
  cues:z.array(z.object({id,time,name:z.string().max(160),conditions:z.array(tourConditionSchema).max(16).optional(),actions:z.array(timelineActionSchema).min(1).max(32)}).strict()).max(256),
}).strict().superRefine((timeline,ctx)=>{
  const issue=(message:string)=>ctx.addIssue({code:'custom',message});
  const ids=[...timeline.camera,...timeline.captions,...timeline.cues].map(item=>item.id);if(new Set(ids).size!==ids.length)issue('Timeline item IDs must be unique.');
  if(timeline.camera.some((frame,index)=>frame.time>timeline.duration||index>0&&frame.time<=timeline.camera[index-1].time))issue('Camera keys must be in strictly increasing order within the timeline.');
  if(timeline.cues.some((cue,index)=>cue.time>timeline.duration||index>0&&cue.time<timeline.cues[index-1].time))issue('Commands must be in time order within the timeline.');
  if(timeline.captions.some((caption,index)=>caption.start>=caption.end||caption.end>timeline.duration||index>0&&caption.start<timeline.captions[index-1].end))issue('Captions must have positive duration and must not overlap.');
  for(const cue of timeline.cues){const navigation=cue.actions.findIndex(action=>action.type==='navigate');if(navigation>=0&&navigation!==cue.actions.length-1)issue('Navigation must be the final command in its cue.');}
});
export function timelineReferenceIssues(project:Project,publishedSceneIds?:Set<string>):string[]{
  const errors:string[]=[],timelines=project.timelines??[],scenes=new Set(project.scenes.map(scene=>scene.id)),hotspots=new Set([...project.links.filter(link=>!publishedSceneIds||publishedSceneIds.has(link.fromSceneId)),...(project.infoSpots??[]).filter(spot=>!publishedSceneIds||publishedSceneIds.has(spot.sceneId))].map(spot=>spot.id)),autoplay=new Set<string>();
  if(new Set(timelines.map(item=>item.id)).size!==timelines.length)errors.push('Timeline IDs must be unique.');
  for(const timeline of timelines){
    if(!scenes.has(timeline.sceneId))errors.push(`Timeline ${timeline.name} references a missing scene.`);
    if(timeline.autoplay){if(autoplay.has(timeline.sceneId))errors.push('Only one timeline can start automatically in each scene.');autoplay.add(timeline.sceneId);}
    if(publishedSceneIds&&!publishedSceneIds.has(timeline.sceneId))continue;
    const variable=(id:string,value:unknown,ordered=false)=>{const target=project.variables?.find(item=>item.id===id);if(!target||typeof value!==target.type||ordered&&target.type!=='number')errors.push(`Timeline ${timeline.name} has a missing or incompatible variable.`);};
    for(const cue of timeline.cues){
      for(const condition of cue.conditions??[]){
        if(condition.type==='variable')variable(condition.variableId,condition.value,!['eq','neq'].includes(condition.operator));
        if(condition.type==='visited'&&(!scenes.has(condition.sceneId)||publishedSceneIds&&!publishedSceneIds.has(condition.sceneId)))errors.push(`Timeline ${timeline.name} references an unavailable scene condition.`);
        if(condition.type==='completed'&&!hotspots.has(condition.hotspotId))errors.push(`Timeline ${timeline.name} references a missing completion condition.`);
      }
      for(const action of cue.actions){
        if(action.type==='variable')variable(action.variableId,action.value);
        if(action.type==='navigate'&&!project.links.some(link=>link.id===action.linkId&&link.fromSceneId===timeline.sceneId))errors.push(`Timeline ${timeline.name} must navigate through a link from its own scene.`);
        if(action.type==='content'||action.type==='media'){
          const target=project.infoSpots?.find(spot=>spot.id===action.spotId);
          if(!target||publishedSceneIds&&!publishedSceneIds.has(target.sceneId))errors.push(`Timeline ${timeline.name} references unavailable content.`);
          else if(action.type==='media'&&!['audio','video'].includes(target.content.type))errors.push(`Timeline ${timeline.name} media target must be audio or video.`);
        }
        if((action.type==='visibility'||action.type==='complete')&&!hotspots.has(action.hotspotId))errors.push(`Timeline ${timeline.name} references a missing hotspot.`);
      }
    }
  }
  return [...new Set(errors)];
}
