import {mediaSignature} from '../../shared/media';
export async function validateMediaBlob(blob:Blob,mime:string) {
 if(!await mediaSignature(new Uint8Array(await blob.slice(0,12).arrayBuffer()),mime))throw new Error('The file contents do not match the media format.');
 if(mime.startsWith('image/')||typeof document==='undefined')return;
 const url=URL.createObjectURL(blob); const media=document.createElement(mime.startsWith('video/')?'video':'audio');
 try {await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Media could not be decoded.')),15000);const done=(error?:Error)=>{clearTimeout(timer);media.onloadedmetadata=null;media.onerror=null;error?reject(error):resolve();};media.preload='metadata';media.onloadedmetadata=()=>Number.isFinite(media.duration)&&media.duration>0?done():done(new Error('Media has no playable duration.'));media.onerror=()=>done(new Error('Unsupported media. Use H.264 MP4, MP3, WAV, or AAC M4A.'));media.src=url;});}
 finally {media.removeAttribute('src');media.load();URL.revokeObjectURL(url);}
}
