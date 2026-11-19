import type {Project, Viewpoint} from './model.js';

export type TourValue = boolean | number | string;
export interface TourVariable {id: string; name: string; type: 'boolean' | 'number' | 'string'; initial: TourValue}
export type HotspotTrigger = {type: 'click' | 'focus' | 'scene-enter'} | {type: 'elapsed'; seconds: number} | {type: 'view-angle'; angle: number};
export type TourCondition =
  | {type: 'variable'; variableId: string; operator: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte'; value: TourValue}
  | {type: 'visited'; sceneId: string; visited: boolean}
  | {type: 'completed'; hotspotId: string; completed: boolean}
  | {type: 'device'; device: 'touch' | 'mouse'}
  | {type: 'zoom'; min: number; max: number};
export type MediaCommand = {command: 'play'} | {command: 'pause'} | {command: 'seek'; value: number} | {command: 'volume'; value: number};
export type TourAction =
  | {type: 'navigate'; linkId: string}
  | {type: 'view'; view: Viewpoint; seconds?: number}
  | {type: 'content'; spotId: string}
  | {type: 'close-content'}
  | ({type: 'media'; spotId: string} & MediaCommand)
  | {type: 'visibility'; hotspotId: string; visible: boolean}
  | {type: 'variable'; variableId: string; value: TourValue}
  | {type: 'complete'; hotspotId: string; completed: boolean}
  | {type: 'delay'; seconds: number}
  | {type: 'download'; assetId: string};
export interface HotspotRule {id: string; trigger: HotspotTrigger; conditions?: TourCondition[]; actions: TourAction[]; once?: boolean}
/** False is a fail-closed tombstone after a visibility prerequisite is deleted. */
export type AnnotationConditions=Partial<Record<'tooltip'|'callout',TourCondition[]|false>>;
export interface HotspotBehavior {defaultAction?: boolean; rules: HotspotRule[];annotations?:AnnotationConditions}
export function projectHotspots(project: Pick<Project,'links'|'infoSpots'>, sceneId?: string) {
  return [...project.links.map(link => ({...link, sceneId: link.fromSceneId})), ...(project.infoSpots ?? [])].filter(item => sceneId === undefined || item.sceneId === sceneId);
}
