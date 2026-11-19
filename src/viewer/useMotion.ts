import {useEffect,useRef,useState,type MutableRefObject} from 'react';
import type {Viewer} from '@photo-sphere-viewer/core';
import type {RotationSettings} from '../../shared/model';
export function useMotion(viewer:MutableRefObject<Viewer|null>,settings:RotationSettings|undefined,ready:boolean,visible:boolean,editing:boolean){
 const [paused,setPausedState]=useState(false),[reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 function setPaused(value:boolean){clearTimeout(timer.current);setPausedState(value);}
 function interact(){setPaused(true);if(settings?.restartOnIdle&&!editing)timer.current=setTimeout(()=>setPausedState(false),Math.max(1,settings.delaySeconds)*1000);}
 useEffect(()=>{const media=matchMedia('(prefers-reduced-motion: reduce)');const change=()=>setReduced(media.matches);media.addEventListener('change',change);return()=>media.removeEventListener('change',change);},[]);
 useEffect(()=>()=>clearTimeout(timer.current),[]);
 useEffect(()=>{if(editing)clearTimeout(timer.current);},[editing]);
 useEffect(()=>{if(!settings?.enabled||!ready||!visible||editing||paused||reduced)return;let frame=0,last=0,start=performance.now()+settings.delaySeconds*1000;
 const tick=(time:number)=>{if(document.hidden){last=0;start=time+settings.delaySeconds*1000;}else if(time>=start&&viewer.current){if(last){const p=viewer.current.getPosition();viewer.current.rotate({...p,yaw:p.yaw+Math.min((time-last)/1000,.1)*settings.speed*Math.PI/180*(settings.direction==='clockwise'?1:-1)});}last=time;}frame=requestAnimationFrame(tick);};frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);},[viewer,settings,ready,visible,editing,paused,reduced]);
 return {paused,setPaused,interact};
}
