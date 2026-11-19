import type {Project} from './model.js';
import {resolveHotspotAppearance, resolveHotspotVisualStyle, hotspotVisualStates, type HotspotAppearance} from './hotspots.js';
import {artworkFields} from './artworkLocalization.js';
import {galleryField,galleryLimits} from './imageGallery.js';

export interface TourLanguage {tag:string; label:string; direction:'ltr'|'rtl'}
export interface Translation {value:string; source:string}
export interface LocalizationCatalog {
  sourceLocale:string; defaultLocale:string; languages:TourLanguage[];
  entries:Record<string,Record<string,Translation>>;
}
export interface LocalizableField {key:string; group:string; label:string; source:string; kind:'text'|'audio'; maxLength:number}
export const contentKey=(kind:string,id:string,field:string)=>`${kind}:${id}:${field}`;
export function canonicalLocale(input:string):string|undefined {
  try {const tag=Intl.getCanonicalLocales(input.trim())[0];return tag&&tag.length<=64?tag:undefined;}catch{return undefined;}
}
/** The catalog contains display content only; executable actions and URLs are never translated. */
export function localizableFields(project:Project):LocalizableField[] {
  const rows:LocalizableField[]=[];
  const add=(kind:string,id:string,field:string,group:string,label:string,source:string|undefined,maxLength=10000,type:'text'|'audio'='text')=>rows.push({key:contentKey(kind,id,field),group,label,source:source??'',kind:type,maxLength});
  add('project','','name','Tour','Tour name',project.name);
  add('project','','description','Tour','Tour description',project.description);
  add('project','','brand','Tour','Viewer brand',project.presentation.brandName);
  for(const scene of project.scenes){add('scene',scene.id,'name',scene.name,'Scene name',scene.name);add('scene',scene.id,'description',scene.name,'Scene description',scene.description);}
  for(const level of project.levels){add('level',level.id,'name','Floors','Floor name',level.name);for(const link of level.mapLinks??[])rows.push({key:`maplink:${level.id}:${link.id}:label`,group:level.name,label:'Floor-map link label',source:link.label??'',kind:'text',maxLength:160});}
  for(const timeline of project.timelines??[]){
    add('timeline',timeline.id,'name',timeline.name,'Timeline name',timeline.name,160);
    for(const caption of timeline.captions)rows.push({key:`timeline-caption:${timeline.id}:${caption.id}:text`,group:timeline.name,label:'Timeline caption',source:caption.text,kind:'text',maxLength:2000});
    for(const cue of timeline.cues)rows.push({key:`timeline-cue:${timeline.id}:${cue.id}:name`,group:timeline.name,label:'Timeline command name',source:cue.name,kind:'text',maxLength:160});
  }
  for(const group of project.sceneVariants??[]){add('variant-set',group.id,'name',group.name,'Variant set name',group.name,160);for(const entry of group.entries)rows.push({key:`variant:${group.id}:${entry.sceneId}:label`,group:group.name,label:'Variant label',source:entry.label,kind:'text',maxLength:160});}
  const appearance=(kind:'link'|'spot',id:string,group:string,value:HotspotAppearance|undefined)=>{
    const a=resolveHotspotAppearance(value,project.hotspotPresets);
    rows.push(...artworkFields(value,project.hotspotPresets??[],kind,id,group));
    if(a.shape==='text')add(kind,id,'artwork',group,'Hotspot text',a.text,40);
    for(const state of hotspotVisualStates){const visual=resolveHotspotVisualStyle(value,project.hotspotPresets,{[state]:true});if(visual.shape==='text'&&(a.shape!=='text'||a.states?.[state]?.text!==undefined))add(kind,id,`artwork-${state}`,group,`${state} hotspot text`,visual.text,40);}
    if(a.tooltip.enabled)add(kind,id,'tooltip',group,'Tooltip',a.tooltip.text,500);
    if(a.callout.enabled){add(kind,id,'callout-title',group,'Callout title',a.callout.title,160);add(kind,id,'callout-description',group,'Callout description',a.callout.description,1000);}
  };
  for(const link of project.links){add('link',link.id,'label',link.label||'Navigation','Navigation label',link.label);appearance('link',link.id,link.label||'Navigation',link.appearance);}
  for(const spot of project.infoSpots??[]){
    add('spot',spot.id,'title',spot.title,'Hotspot title',spot.title,160);appearance('spot',spot.id,spot.title,spot.appearance);
    if(spot.content.type==='text')add('spot',spot.id,'text',spot.title,'Content',spot.content.text);
    if (spot.content.type === 'image') {
      if (spot.content.gallery) {
        for (const [index, item] of spot.content.gallery.entries()) {
          add('spot', spot.id, galleryField(item, 'caption'), spot.title, `Image ${index + 1} caption`, item.caption, galleryLimits.caption);
          add('spot', spot.id, galleryField(item, 'alt'), spot.title, `Image ${index + 1} alt text`, item.alt, galleryLimits.alt);
        }
      } else add('spot',spot.id,'caption',spot.title,'Image caption',spot.content.caption);
    }
    if(spot.content.type==='audio')add('spot',spot.id,'audio',spot.title,'Audio recording',spot.content.assetId,128,'audio');
  }
  return rows;
}
export function localizationIssues(project:Project):string[] {
  const c=project.localization;if(!c)return[];const errors:string[]=[];
  const tags=new Set(c.languages.map(l=>l.tag));
  if(tags.size!==c.languages.length)errors.push('Tour languages must have unique language codes.');
  if(!tags.has(c.sourceLocale)||!tags.has(c.defaultLocale))errors.push('Source and opening languages must exist in the catalog.');
  const fields=new Map(localizableFields(project).map(row=>[row.key,row]));
  for(const [key,values] of Object.entries(c.entries))for(const [locale,entry] of Object.entries(values)){
    if(!tags.has(locale)||locale===c.sourceLocale)errors.push(`Translation ${key} has an unknown or source language.`);
    const row=fields.get(key);if(!row)continue; // Retain recoverable orphan translations in editable projects; strip them from visitors.
    if(entry.value.length>row.maxLength)errors.push(`Translation exceeds the limit for ${row.label}.`);
    if(row.kind==='audio'&&entry.source===row.source&&project.assets[entry.value]?.kind!=='audio')errors.push(`Translated audio for ${row.group} is missing or incompatible.`);
  }
  return errors;
}
