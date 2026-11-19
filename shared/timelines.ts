import type {Viewpoint} from './model.js';
import type {TourAction,TourCondition} from './actions.js';

export type TimelineEasing='linear'|'smooth'|'ease-in'|'ease-out'|'hold';
export interface TimelineCameraKeyframe {id:string;time:number;view:Viewpoint;easing?:TimelineEasing}
export interface TimelineCaption {id:string;start:number;end:number;text:string}
/** Actions are commands. Seeking previews the camera/captions and never replays earlier commands. */
export type TimelineAction=Exclude<TourAction,{type:'view'|'delay'|'download'}>;
export interface TimelineCue {id:string;time:number;name:string;conditions?:TourCondition[];actions:TimelineAction[]}
export interface TourTimeline {
  id:string;sceneId:string;name:string;duration:number;loop?:boolean;autoplay?:boolean;
  camera:TimelineCameraKeyframe[];captions:TimelineCaption[];cues:TimelineCue[];
}
