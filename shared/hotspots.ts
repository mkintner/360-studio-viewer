import type {HotspotAnimationTiming,HotspotKeyframe} from './hotspotKeyframes.js';
import type {Project} from './model.js';
import type {VectorArtwork} from './hotspotVector.js';
import {layerAssetIds,type HotspotLayer} from './hotspotLayers.js';
import {defaultCalloutLayout,type HotspotCalloutLayoutSettings} from './hotspotCalloutLayout.js';
import type {AnnotationRevealMode} from './hotspotAnnotationReveal.js';
import type {HotspotTextFormat} from './hotspotTextFormatting.js';

export const hotspotShapes = ['circle', 'ring', 'diamond', 'arrow', 'text', 'image', 'svg', 'layers'] as const;
export const hotspotAnimations = ['none', 'pulse', 'ripple', 'spin', 'bounce', 'fade', 'keyframes'] as const;
export const hotspotVisualStates = ['hover', 'focus', 'pressed', 'visited', 'completed', 'disabled'] as const;
export type HotspotVisualState = typeof hotspotVisualStates[number];
export type HotspotStateFlags = Partial<Record<HotspotVisualState, boolean>>;
export interface HotspotAnimation extends HotspotAnimationTiming {keyframes?:HotspotKeyframe[];type?: typeof hotspotAnimations[number]; duration?: number; loop?: boolean; trigger?: 'always' | 'hover'}
export interface HotspotTooltip {enabled?: boolean; mode?: AnnotationRevealMode; text?: string;delay?:number;duration?:number;format?:HotspotTextFormat;position?:'above'|'below'|'left'|'right'|'automatic';maxWidth?:number;offsetX?:number;offsetY?:number;keepInView?:boolean}
export interface HotspotCallout extends HotspotCalloutLayoutSettings {
  enabled?: boolean; title?: string; description?: string; direction?: 'left' | 'right'; length?: number;
  color?: string; textColor?: string; background?: string; trigger?: AnnotationRevealMode;delay?:number;duration?:number;format?:HotspotTextFormat;
}
export interface HotspotVisualStyle {
  shape?: typeof hotspotShapes[number]; size?: number; color?: string; borderColor?: string;
  borderWidth?: number; opacity?: number; glow?: number; rotation?: number; imageAssetId?: string; text?: string;
  imageFit?: 'contain' | 'cover'; imageMask?: 'none' | 'circle' | 'rounded'; animation?: HotspotAnimation;
  svg?:VectorArtwork;layers?:HotspotLayer[];
}
export interface HotspotAppearance extends HotspotVisualStyle {
  presetId?: string; hover?: {scale?: number; color?: string}; tooltip?: HotspotTooltip; callout?: HotspotCallout;
  /** Null suppresses the corresponding inherited preset state. Overrides are nonrecursive. */
  states?: Partial<Record<HotspotVisualState, HotspotVisualStyle | null>>;
}
export interface HotspotPreset {id: string; name: string; appearance: Omit<HotspotAppearance, 'presetId'>}
export const defaultHotspotAppearance = {
  shape: 'circle', size: 40, color: '#f7cc46', borderColor: '#ffffff', borderWidth: 2, opacity: 1, glow: 0, rotation: 0, text: '', imageFit:'cover', imageMask:'circle',
  animation: {type: 'none', duration: 1.5, loop: true, trigger: 'always', delay:0, iterations:1, direction:'normal'},
  hover: {scale: 1.15, color: '#ffe28a'}, tooltip: {enabled: true, mode: 'hover', text: '',delay:0,duration:5,format:'plain',position:'above',maxWidth:240,offsetX:0,offsetY:0,keepInView:true},
  callout: {...defaultCalloutLayout,enabled: false, title: '', description: '', direction: 'right', length: 40, color: '#ffffff', textColor: '#ffffff', background: '#20232b', trigger: 'always',delay:0,duration:5,format:'plain'},
} satisfies HotspotAppearance;
export function resolveHotspotAppearance(appearance?: HotspotAppearance, presets: HotspotPreset[] = []) {
  const preset = presets.find(item => item.id === appearance?.presetId)?.appearance;
  const states:HotspotAppearance['states']={};
  for(const name of hotspotVisualStates){
    const inherited=preset?.states?.[name],local=appearance?.states?.[name];
    if(local===null)states[name]=null;
    else if(local!==undefined||inherited){states[name]={...inherited,...local};if(inherited?.animation||local?.animation)states[name]!.animation={...inherited?.animation,...local?.animation};}
  }
  return {...defaultHotspotAppearance, ...preset, ...appearance,
    states,
    animation: {...defaultHotspotAppearance.animation, ...preset?.animation, ...appearance?.animation},
    hover: {...defaultHotspotAppearance.hover, ...preset?.hover, ...appearance?.hover},
    tooltip: {...defaultHotspotAppearance.tooltip, ...preset?.tooltip, ...appearance?.tooltip},
    callout: {...defaultHotspotAppearance.callout, ...preset?.callout, ...appearance?.callout}};
}
/** Partial states compose in increasing priority; disabled suppresses interaction styling. */
export function resolveHotspotVisualStyle(appearance?:HotspotAppearance,presets:HotspotPreset[]=[],flags:HotspotStateFlags={}){
  const base=resolveHotspotAppearance(appearance,presets);let value={...base},state:HotspotVisualState|'normal'='normal';
  const apply=(name:HotspotVisualState)=>{const override=base.states[name];if(override)value={...value,...override,animation:{...value.animation,...override.animation}};state=name;};
  if(flags.visited)apply('visited');if(flags.completed)apply('completed');
  if(!flags.disabled){
    if(flags.hover||flags.focus)value={...value,color:base.hover.color};
    for(const name of ['hover','focus','pressed'] as const)if(flags[name])apply(name);
  }else{value={...value,opacity:base.states.disabled?.opacity??Math.min(value.opacity,.45)};apply('disabled');}
  return{...value,state};
}
export function hotspotAppearanceAssetIds(appearance?:HotspotAppearance):string[]{
  return [appearance,...hotspotVisualStates.map(state=>appearance?.states?.[state])].flatMap(style=>[style?.imageAssetId,...layerAssetIds(style?.layers)]).filter((id):id is string=>!!id);
}
/** Original SVG text is retained in editable files only, never included in a visitor manifest. */
export function collectHotspotAssetIds(project: Pick<Project, 'links' | 'infoSpots' | 'hotspotPresets'>): Set<string> {
  const ids = new Set<string>();
  for (const appearance of [...project.links.map(item => item.appearance), ...(project.infoSpots ?? []).map(item => item.appearance), ...(project.hotspotPresets ?? []).map(item => item.appearance)]) {
    for(const id of hotspotAppearanceAssetIds(appearance))ids.add(id);
  }
  return ids;
}
