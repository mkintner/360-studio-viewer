import {hotspotAnimationSchema} from './hotspotAnimationValidation.js';
import {vectorArtworkSchema} from './hotspotVectorValidation.js';
import {hotspotLayersSchema} from './hotspotLayerValidation.js';
import {z} from 'zod';
import type {Project} from './model.js';
import {hotspotShapes, hotspotVisualStates, collectHotspotAssetIds, resolveHotspotAppearance, resolveHotspotVisualStyle} from './hotspots.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
export const hotspotVisualStyleSchema = z.object({
  shape: z.enum(hotspotShapes).optional(), size: z.number().min(20).max(160).optional(),
  color: color.optional(), borderColor: color.optional(), borderWidth: z.number().min(0).max(12).optional(),
  opacity: z.number().min(.1).max(1).optional(), glow: z.number().min(0).max(40).optional(), rotation: z.number().min(-360).max(360).optional(),
  imageAssetId: id.optional(), text: z.string().max(40).optional(),
  imageFit:z.enum(['contain','cover']).optional(),imageMask:z.enum(['none','circle','rounded']).optional(),
  animation:hotspotAnimationSchema.optional(),svg:vectorArtworkSchema.optional(),layers:hotspotLayersSchema.optional(),
});
export const hotspotAppearanceSchema = hotspotVisualStyleSchema.extend({
  presetId:id.optional(),
  states:z.partialRecord(z.enum(hotspotVisualStates),hotspotVisualStyleSchema.strict().nullable()).optional(),
  hover: z.object({scale: z.number().min(1).max(2).optional(), color: color.optional()}).optional(),
  tooltip: z.object({enabled: z.boolean().optional(), mode: z.enum(['hover', 'always','click','timed']).optional(), text: z.string().max(500).optional(),delay:z.number().min(0).max(60).optional(),duration:z.number().min(.2).max(120).optional(),format:z.enum(['plain','basic']).optional(),position:z.enum(['above','below','left','right','automatic']).optional(),maxWidth:z.number().min(120).max(480).optional(),offsetX:z.number().min(-1000).max(1000).optional(),offsetY:z.number().min(-1000).max(1000).optional(),keepInView:z.boolean().optional()}).optional(),
  callout: z.object({enabled: z.boolean().optional(), title: z.string().max(160).optional(), description: z.string().max(1000).optional(),
    placement:z.enum(['fixed','automatic']).optional(),offsetX:z.number().min(-1000).max(1000).optional(),offsetY:z.number().min(-1000).max(1000).optional(),maxWidth:z.number().min(120).max(480).optional(),keepInView:z.boolean().optional(),avoidOverlap:z.boolean().optional(),leader:z.enum(['line','elbow','none']).optional(),lineWidth:z.number().min(.5).max(8).optional(),endpoint:z.enum(['none','dot','ring']).optional(),
    delay:z.number().min(0).max(60).optional(),duration:z.number().min(.2).max(120).optional(),format:z.enum(['plain','basic']).optional(),direction: z.enum(['left', 'right']).optional(), length: z.number().min(10).max(200).optional(), color: color.optional(), textColor: color.optional(), background: color.optional(), trigger: z.enum(['always', 'hover','click','timed']).optional()}).optional(),
});
export const hotspotPresetSchema = z.object({id, name: z.string().min(1).max(80), appearance: hotspotAppearanceSchema.omit({presetId: true})});
export function validateHotspotReferences(project: Project): string[] {
  const errors: string[] = [], presets = project.hotspotPresets ?? [], ids = new Set<string>();
  for (const preset of presets) {
    if (ids.has(preset.id)) errors.push(`Duplicate hotspot preset: ${preset.id}`);
    ids.add(preset.id);
    if ('presetId' in preset.appearance) errors.push(`Hotspot preset ${preset.name} cannot reference another preset`);
  }
  for (const item of [...project.links, ...(project.infoSpots ?? [])]) {
    if (item.appearance?.presetId && !ids.has(item.appearance.presetId)) errors.push(`Hotspot ${item.id} references a missing preset`);
    if (item.appearance && resolveHotspotAppearance(item.appearance, presets).shape === 'image' && !resolveHotspotAppearance(item.appearance, presets).imageAssetId) errors.push(`Hotspot ${item.id} needs a custom image`);
    for(const state of ['normal',...hotspotVisualStates] as const){const value=resolveHotspotVisualStyle(item.appearance,presets,state==='normal'?{}:{[state]:true});if(value.shape==='image'&&!value.imageAssetId)errors.push(`Hotspot ${item.id} needs a custom image for ${state}`);if(value.shape==='svg'&&!value.svg)errors.push(`Hotspot ${item.id} needs SVG artwork for ${state}`);if(value.shape==='layers'&&!value.layers?.length)errors.push(`Hotspot ${item.id} needs artwork layers for ${state}`);}
  }
  for (const assetId of collectHotspotAssetIds(project)) {
    const asset = project.assets[assetId];
    if (!asset || !['content-image', 'overlay', 'thumbnail', 'preview'].includes(asset.kind) || !['image/png', 'image/jpeg', 'image/webp'].includes(asset.mime)) errors.push(`Hotspot image ${assetId} references a missing or incompatible asset`);
  }
  return errors;
}
