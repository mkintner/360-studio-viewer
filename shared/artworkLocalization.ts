import {hotspotVisualStates, resolveHotspotAppearance, resolveHotspotVisualStyle, type HotspotAppearance, type HotspotPreset, type HotspotVisualStyle} from './hotspots.js';
import type {VectorArtwork, VectorNode} from './hotspotVector.js';
import type {LocalizableField} from './localization.js';

type Slot = 'normal' | typeof hotspotVisualStates[number];
type Entity = 'link' | 'spot';
/** Inherited artwork uses the normal translation; explicit state artwork owns separate keys. */
function slots(value:HotspotAppearance|undefined,presets:HotspotPreset[]):[Slot,HotspotVisualStyle][] {
  const base=resolveHotspotAppearance(value,presets),rows:[Slot,HotspotVisualStyle][]=[['normal',base]];
  for(const state of hotspotVisualStates){
    const style=resolveHotspotVisualStyle(value,presets,{[state]:true});
    if((style.shape==='svg'&&(base.shape!=='svg'||base.states[state]?.svg!==undefined))
      ||(style.shape==='layers'&&(base.shape!=='layers'||base.states[state]?.layers!==undefined)))rows.push([state,style]);
  }
  return rows;
}
function vectorNodes(artwork:VectorArtwork,visit:(node:Extract<VectorNode,{type:'text'}>)=>void){
  const walk=(nodes:VectorNode[])=>{for(const node of nodes)if(node.type==='text')visit(node);else if(node.type==='group')walk(node.children);};
  walk(artwork.nodes);for(const clip of artwork.clips??[])walk(clip.nodes);
}
export function artworkFields(value:HotspotAppearance|undefined,presets:HotspotPreset[],kind:Entity,id:string,group:string):LocalizableField[]{
  const rows:LocalizableField[]=[];
  for(const[state,style]of slots(value,presets)){
    const vector=(artwork:VectorArtwork,location:string)=>vectorNodes(artwork,node=>rows.push({key:`vector:${kind}:${id}:${state}:${location}:${node.id}:text`,group,label:`${state} vector text`,source:node.text,kind:'text',maxLength:1000}));
    if(style.shape==='svg'&&style.svg)vector(style.svg,'base');
    if(style.shape==='layers')for(const layer of style.layers??[]){
      if(layer.source.type==='text')rows.push({key:`layer:${kind}:${id}:${state}:${layer.id}:text`,group,label:`${state} layer ${layer.name||layer.id}`,source:layer.source.text,kind:'text',maxLength:160});
      else if(layer.source.type==='svg')vector(layer.source.artwork,`layer:${layer.id}`);
    }
  }
  return rows;
}
