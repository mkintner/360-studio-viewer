import {type Project, type Scene, type Viewpoint} from './model.js';
export function savedOpeningView(project: Project, scene?: Scene) {
  const {openingView, startSceneId} = project.presentation;
  return openingView && openingView.sceneId === startSceneId && openingView.sceneId === scene?.id
    ? openingView : undefined;
}

export const normalizedYaw = (yaw: number) => ((yaw + Math.PI) % (2*Math.PI) + 2*Math.PI) % (2*Math.PI)-Math.PI;
export function clampView(view: Viewpoint, scene?: Scene): Viewpoint {
  const l=scene?.viewLimits;
  return {yaw:l&&(l.minYaw!==undefined||l.maxYaw!==undefined)?Math.max(l.minYaw??-Math.PI,Math.min(l.maxYaw??Math.PI,normalizedYaw(view.yaw))):view.yaw,
    pitch:Math.max(l?.minPitch??-Math.PI/2,Math.min(l?.maxPitch??Math.PI/2,view.pitch)),zoom:Math.max(l?.minZoom??0,Math.min(l?.maxZoom??100,view.zoom))};
}
export function arrivalView(project:Project, from:Scene|undefined, to:Scene, current:Viewpoint, linkId?:string, guided=false) {
  const explicit=!guided&&project.links.find(l=>l.id===linkId&&l.toSceneId===to.id)?.arrivalView;
  const maintained=!guided&&project.presentation.maintainDirection&&from?.northHeading!==undefined&&to.northHeading!==undefined;
  return clampView(explicit || (maintained?{...current,yaw:normalizedYaw(from!.northHeading!+current.yaw-to.northHeading!)}:to.defaultView),to);
}
export function directVideoUrl(input:string):string|undefined {
  try {const url=new URL(input);if(url.protocol==='https:'&&!url.username&&!url.password&&/\.mp4$/i.test(url.pathname))return url.href;}catch{/* invalid URL */}
}
