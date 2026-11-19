import {sceneIncluded, type Project, type Scene} from './model.js';

export interface SceneVariant {sceneId:string;label:string;yawOffset:number;alignmentReviewed:boolean}
export interface SceneVariantSet {id:string;name:string;entries:SceneVariant[]}

/** Initial comparison contract uses the same spherical projection/FOV interpretation. */
export function supportsSceneVariants(scene:Scene):boolean {
  return !scene.projection || scene.projection.type==='equirectangular'&&!scene.projection.crop;
}
export function sceneVariantIssues(project:Project):string[] {
  const errors:string[]=[],sets=new Set<string>(),members=new Set<string>(),scenes=new Map(project.scenes.map(scene=>[scene.id,scene]));
  for(const group of project.sceneVariants??[]){
    if(sets.has(group.id))errors.push('Scene variant sets must have unique IDs.');sets.add(group.id);
    for(const entry of group.entries){
      const scene=scenes.get(entry.sceneId);
      if(!scene)errors.push(`Variant ${entry.label} refers to a missing scene.`);
      else if(!supportsSceneVariants(scene))errors.push(`Variant ${entry.label} requires a full equirectangular panorama.`);
      if(members.has(entry.sceneId))errors.push('A scene may belong to only one variant set.');members.add(entry.sceneId);
    }
  }
  return errors;
}
export function pruneSceneVariants(project:Project,retained:ReadonlySet<string>):SceneVariantSet[]|undefined {
  const groups=project.sceneVariants?.map(group=>({...group,entries:group.entries.filter(entry=>retained.has(entry.sceneId))})).filter(group=>group.entries.length>=2);
  return groups?.length?groups:undefined;
}
export function visitorSceneVariants(project:Project):SceneVariantSet[]|undefined {
  return pruneSceneVariants(project,new Set(project.scenes.filter(scene=>sceneIncluded(project,scene)).map(scene=>scene.id)));
}
