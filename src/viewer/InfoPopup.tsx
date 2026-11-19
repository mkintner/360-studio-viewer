import {useEffect,useRef} from 'react';
import type {InfoSpot,Project} from '../../shared/model';
import {MediaPlayer,useMediaUrl,type MediaReader} from './MediaPlayer';
export function InfoPopup({spot,project,readAsset,onClose,onInteract}:{spot:InfoSpot;project:Project;readAsset:MediaReader;onClose:()=>void;onInteract:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),c=spot.content;const {url,error}=useMediaUrl(c.type==='image'?c.assetId:undefined,readAsset);
 useEffect(()=>{const previous=document.activeElement as HTMLElement;dialog.current?.showModal();return()=>previous?.focus();},[]);
 return <dialog ref={dialog} className="info-dialog" aria-label={spot.title} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div className="info-heading"><h2>{spot.title}</h2><button autoFocus type="button" className="button" onClick={onClose}>Close</button></div>
 {c.type==='text'&&<div className="formatted-text">{c.text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((s,i)=>s.startsWith('**')?<strong key={i}>{s.slice(2,-2)}</strong>:s.startsWith('*')?<em key={i}>{s.slice(1,-1)}</em>:s)}</div>}
 {c.type==='image'&&(url?<figure><img src={url} alt={c.caption||spot.title}/><figcaption>{c.caption}</figcaption></figure>:<p>{error||'Loading image…'}</p>)}
 {c.type==='link'&&<a className="button" href={c.url} target="_blank" rel="noopener noreferrer">Open {new URL(c.url).hostname}</a>}
 {c.type==='video'&&c.source.kind==='youtube'&&<p className="quiet-text">YouTube requires an internet connection. Live YouTube frames are not included in snapshots.</p>}
 {(c.type==='audio'||c.type==='video')&&<MediaPlayer playerId={`popup-${spot.id}`} content={c} project={project} readAsset={readAsset} onInteract={onInteract}/>}
 </dialog>;
}
