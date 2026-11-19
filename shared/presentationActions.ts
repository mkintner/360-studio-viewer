import {projectHotspots} from './actions.js';
import type {Project} from './model.js';

/** Export must not silently drop a condition or target and change a rule's meaning. */
export function presentationActionErrors(project: Project, includedSceneIds: Set<string>): string[] {
  const hotspots = projectHotspots(project);
  const includedHotspots = new Set(hotspots.filter(item => includedSceneIds.has(item.sceneId)).map(item => item.id));
  const errors: string[] = [];
  for (const hotspot of hotspots) {
    if (!includedSceneIds.has(hotspot.sceneId)) continue;
    for(const [channel,conditions] of Object.entries(hotspot.behavior?.annotations??{}))if(conditions&&conditions.some(condition=>condition.type==='visited'?!includedSceneIds.has(condition.sceneId):condition.type==='completed'?!includedHotspots.has(condition.hotspotId):false))errors.push(`Hotspot ${hotspot.id} ${channel} visibility references excluded content or a scene. Include its dependencies or edit the conditions before publishing.`);
    for (const rule of hotspot.behavior?.rules ?? []) {
      const excludedCondition = rule.conditions?.some(condition =>
        condition.type === 'visited' ? !includedSceneIds.has(condition.sceneId)
          : condition.type === 'completed' ? !includedHotspots.has(condition.hotspotId) : false);
      const excludedAction = rule.actions.some(action => {
        const id = action.type === 'navigate' ? action.linkId
          : action.type === 'content' || action.type === 'media' ? action.spotId
          : action.type === 'visibility' || action.type === 'complete' ? action.hotspotId : undefined;
        return id !== undefined && !includedHotspots.has(id);
      });
      if (excludedCondition || excludedAction) errors.push(`Rule ${rule.id} references excluded content or a scene. Include its dependencies or edit the rule before publishing.`);
    }
  }
  return errors;
}
