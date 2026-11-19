import type {InfoContent,Project} from '../../shared/model';
export function canPlayMedia({active,offscreenBehavior,suspended,hidden}:{active:boolean;offscreenBehavior:'pause'|'continue';suspended:boolean;hidden:boolean}) {
 return !hidden&&!suspended&&(active||offscreenBehavior==='continue');
}
export function playbackSessionKey(project:Project,playerId:string,content:Extract<InfoContent,{type:'audio'|'video'}>) {
 const spotId=playerId.replace(/^(surface|popup)-/,'');
 const source=content.type==='audio'?content.assetId:content.source.kind==='youtube'?content.source.videoId:content.source.kind==='url'?content.source.url:content.source.assetId;
 return JSON.stringify([project.id,project.infoSpots?.find(spot=>spot.id===spotId)?.sceneId??'',spotId,content.type==='audio'?'audio':content.source.kind,source]);
}
