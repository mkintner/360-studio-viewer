export const hotspotEasings=['linear','ease','ease-in','ease-out','ease-in-out','step-start','step-end'] as const;
export const hotspotDirections=['normal','reverse','alternate','alternate-reverse'] as const;
export interface HotspotAnimationTiming {delay?:number;iterations?:number;direction?:typeof hotspotDirections[number]}
export interface HotspotKeyframe {offset:number;x?:number;y?:number;scale?:number;rotation?:number;opacity?:number;color?:string;easing?:typeof hotspotEasings[number]}
const colorPattern=/^#[\da-f]{6}$/i;
export function hotspotKeyframeIssue(frames:HotspotKeyframe[]):string|undefined{
  if(frames.length<2||frames.length>32)return 'Use 2 to 32 keyframes.';
  if(frames[0].offset!==0||frames.at(-1)!.offset!==1)return 'The first keyframe must be at 0% and the last at 100%.';
  for(let index=0;index<frames.length;index++){
    const frame=frames[index];if(!Number.isFinite(frame.offset)||frame.offset<0||frame.offset>1||index>0&&frame.offset<=frames[index-1].offset)return 'Keep keyframes in strictly increasing time order.';
    for(const [key,min,max] of [['x',-200,200],['y',-200,200],['scale',.1,4],['rotation',-1080,1080],['opacity',0,1]] as const){const value=frame[key];if(value!==undefined&&(!Number.isFinite(value)||value<min||value>max))return `Keyframe ${key} is outside its supported range.`;}
    if(frame.color!==undefined&&!colorPattern.test(frame.color))return 'Use a six-digit hexadecimal keyframe color.';
    if(frame.easing!==undefined&&!hotspotEasings.includes(frame.easing))return 'Choose a supported keyframe easing.';
  }
}
