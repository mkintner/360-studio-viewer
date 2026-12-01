import {geoPointSchema, geographicMapSchema} from './geographyValidation.js';
import {skinAccents, skinTypefaces} from './tourSkin.js';
import {sceneProjectionSchema} from './projectionValidation.js';
import {cubeFaces,projectionDimensionIssues,projectionFamily,projectionLimits} from './projections.js';
import {localizationSchema} from './localizationValidation.js';
import {timelineSchema,timelineReferenceIssues} from './timelineValidation.js';
import {sceneVariantSetSchema} from './sceneVariantValidation.js';
import {sceneVariantIssues,visitorSceneVariants} from './sceneVariants.js';
import {localizationIssues} from './localization.js';
import {hotspotGeometrySchema} from './hotspotGeometryValidation.js';
import {galleryLimits} from './imageGallery.js';
import {hotspotBehaviorSchema, tourVariableSchema, validateActionReferences} from './actionValidation.js';
import {presentationActionErrors} from './presentationActions.js';
import {limits as mediaLimits} from './limits.js';
import {sceneGraphSchema, graphReferenceErrors} from './graphValidation.js';
import {hotspotAppearanceSchema, hotspotPresetSchema, validateHotspotReferences} from './hotspotValidation.js';
import {SCHEMA_VERSION} from './model.js';
import {directVideoUrl} from './presentation.js';
import {validCorners} from './surfaces.js';
import { z } from 'zod';
import {sceneIncluded} from './model.js';
import type { Asset, PackageManifest, Project } from './model.js';

const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const string = z.string().max(10_000);
const positiveInt = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const maxAssetBytes = mediaLimits.assetBytes;
const powerOfTwo = (value: number) => (value & (value - 1)) === 0;
const fraction = z.number().min(0).max(1);
const mapPosition = z.object({x: fraction, y: fraction});
const mapLink = z.object({id, toSceneId: id, position: mapPosition, label: z.string().max(160).optional()});
const yaw = z.number().min(-2 * Math.PI).max(2 * Math.PI);
const pitch = z.number().min(-Math.PI / 2).max(Math.PI / 2);
const date = z.string().datetime();
const color = z.string().regex(/^#[0-9a-f]{6}$/i).optional();
const editorPins = z.object({ color, hidden: z.boolean().optional() }).optional();
const coverFields = {assetId: id.optional(), enabled: z.boolean(), size: z.number().min(5).max(120), yaw, pitch, rotation: yaw, background: z.union([z.literal('transparent'), z.string().regex(/^#[0-9a-f]{6}$/i)])};
const cover = z.object(coverFields);
const asset = z.object({
  id, path: z.string().regex(/^assets\/[A-Za-z0-9_-]{1,128}\.(?:png|jpe?g|webp|mp4|mp3|wav|m4a)$/),
  mime: z.enum(['image/png', 'image/jpeg', 'image/webp','video/mp4','audio/mpeg','audio/wav','audio/mp4']),
  size: positiveInt.max(maxAssetBytes), sha256: z.string().regex(/^[a-f0-9]{64}$/),
  kind: z.enum(['original', 'map', 'preview', 'thumbnail', 'tile', 'overlay','content-image','audio','video']),
  name: string, width: positiveInt.optional(), height: positiveInt.optional(),
});
const tileLevel = z.object({
  width: positiveInt.max(65536), cols: positiveInt.max(64), rows: positiveInt.max(32),
  zoomRange: z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]),
  assetIds: z.array(z.array(id).max(64)).max(32),
});
const rotation = z.object({enabled:z.boolean(),speed:z.number().min(.1).max(30),direction:z.enum(['clockwise','counterclockwise']),delaySeconds:z.number().min(0).max(300),restartOnIdle:z.boolean()});
const viewpoint=z.object({yaw,pitch,zoom:z.number().min(0).max(100)});
const point=z.object({yaw,pitch});
const limits=z.object({minYaw:yaw.optional(),maxYaw:yaw.optional(),minPitch:pitch.optional(),maxPitch:pitch.optional(),minZoom:z.number().min(0).max(100).optional(),maxZoom:z.number().min(0).max(100).optional()});
const source=z.discriminatedUnion('kind',[z.object({kind:z.literal('upload'),assetId:id}),z.object({kind:z.literal('youtube'),videoId:z.string().regex(/^[\w-]{11}$/)}),z.object({kind:z.literal('url'),url:z.string().max(10000).refine(v=>Boolean(directVideoUrl(v)),'Use a direct HTTPS MP4 URL')})]);
const infoSpot=z.object({id,appearance:hotspotAppearanceSchema.optional(),behavior:hotspotBehaviorSchema.optional(),geometry:hotspotGeometrySchema.optional(),sceneId:id,title:z.string().max(160),icon:z.enum(['info','image','video','audio','link']),yaw,pitch,content:z.discriminatedUnion('type',[
 z.object({type:z.literal('text'),text:string}),
 z.object({type:z.literal('image'),assetId:id,caption:string,gallery:z.array(z.object({
   id:z.string().regex(/^[a-p]{20}$/),assetId:id,caption:z.string().max(galleryLimits.caption),alt:z.string().max(galleryLimits.alt),
 }).strict()).min(1).max(galleryLimits.images).optional()}),
 z.object({type:z.literal('audio'),assetId:id}),
 z.object({type:z.literal('link'),url:z.string().url().refine(v=>/^https?:\/\//i.test(v),'Use an HTTP or HTTPS link')}),
 z.object({type:z.literal('video'),source,display:z.enum(['popup','surface']),corners:z.tuple([point,point,point,point]).optional(),autoplay:z.boolean(),loop:z.boolean(),muted:z.boolean().optional(),volume:fraction.optional(),offscreenBehavior:z.enum(['pause','continue']).optional(),returnBehavior:z.enum(['resume','restart']).optional()})])});
const scene = z.object({
  id, name: string, assetId: id, previewAssetId: id.optional(), thumbnailAssetId: id.optional(),
  width: positiveInt.max(65536), height: positiveInt.max(32768), tiles: z.array(tileLevel).max(10),
  projection:sceneProjectionSchema.optional(),
  levelId: id.optional(), position: mapPosition.optional(), geo: geoPointSchema.optional(),
  defaultView: z.object({ yaw, pitch, zoom: z.number().min(0).max(100) }),
  rotation: rotation.optional(), viewLimits:limits.optional(),
  included: z.boolean().optional(), heading: yaw.optional(), northHeading: yaw.optional(), tripodCover: cover.partial().optional(), alignmentReviewed: z.boolean(), editorPins,
  description: string.optional(), tags: z.array(z.string().trim().min(1).max(80)).max(30).refine(tags => new Set(tags.map(tag => tag.toLocaleLowerCase('en-US'))).size === tags.length, 'Scene tags must be unique').optional(),
});
const projectSchema = z.object({
  schemaVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]), kind: z.enum(['project', 'tour']), id, name: string,
  clientName: string, description: string, createdAt: date, updatedAt: date,
  revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER), archived: z.boolean(),
  coverAssetId: id.optional(), editorShowCrosshair: z.boolean().optional(),
  levels: z.array(z.object({ id, name: string, mapAssetId: id.optional(), showMapSimulationNotice: z.boolean().optional(), northBearing: yaw.optional(), color, editorPins, mapLinks: z.array(mapLink).max(1000).optional() })).max(1000),
  scenes: z.array(scene).max(10_000),
  links: z.array(z.object({ id, fromSceneId: id, toSceneId: id, yaw, pitch, label: string, arrivalView:viewpoint.optional(), appearance:hotspotAppearanceSchema.optional(),behavior:hotspotBehaviorSchema.optional(),geometry:hotspotGeometrySchema.optional() })).max(100_000),
  route: z.object({ sceneIds: z.array(id).max(10_000), dwellSeconds:z.number().min(1).max(3600).optional(),stopSeconds:z.record(id,z.number().min(1).max(3600)).optional(),loop:z.boolean().optional() }),
  infoSpots:z.array(infoSpot).max(10000).optional(),
  graph:sceneGraphSchema.optional(),
  library: z.object({
    groupOrder: z.array(z.string().regex(/^(unplaced|level:[A-Za-z0-9_-]{1,128})$/)).max(1001).optional(),
    collapsedGroups: z.array(z.string().regex(/^(unplaced|level:[A-Za-z0-9_-]{1,128})$/)).max(1001).optional(),
    sceneOrder: z.array(id).max(10_000).optional(),
    sceneGroups: z.record(id, z.string().regex(/^(unplaced|level:[A-Za-z0-9_-]{1,128})$/)).refine(value => Object.keys(value).length <= 10_000).optional(),
  }).optional(),
  hotspotPresets:z.array(hotspotPresetSchema).max(1000).optional(),
  variables:z.array(tourVariableSchema).max(1000).optional(),
  localization:localizationSchema.optional(),
  timelines:z.array(timelineSchema).max(64).optional(),
  sceneVariants:z.array(sceneVariantSetSchema).max(64).optional(),
  assets: z.record(id, asset),
  presentation: z.object({
    rotation: z.object({enabled:z.boolean(),speed:z.number().min(.1).max(30),direction:z.enum(['clockwise','counterclockwise']),delaySeconds:z.number().min(0).max(300),restartOnIdle:z.boolean()}).optional(),
    maintainDirection:z.boolean().optional(),youtubePlayerOrigin:z.string().url().refine(v=>v.startsWith('https://')).optional(),
    showCompass: z.boolean().optional(), tripodCover: cover.optional(),
    map: z.object({geographic:geographicMapSchema.optional(),showRadar:z.boolean().optional(),showConnections:z.boolean().optional(),showVisited:z.boolean().optional(),radarRadius:z.number().min(24).max(160).optional(),connectionColor:color}).optional(),
    startSceneId: id.optional(), mode: z.enum(['map', 'panorama', 'combined', 'flat']),
    frame: z.enum(['fit', '16:9', '9:16', '1:1', '4:3', '2.35:1']), brandName: string,
    mapLayout: z.enum(['inset', 'split', 'sidebar']).optional(), showLabels: z.boolean().optional(),
    openingView: z.object({
      sceneId: id, camera: viewpoint, levelId: id.optional(),
      mapMain: z.boolean(), detachedMap: z.boolean(), showPinLabels: z.boolean(),
      inset: z.object({x: fraction, y: fraction, width: fraction.gt(0), height: fraction.gt(0)}).optional(),
      splitWidth: z.number().int().min(25).max(70).optional(),
    }).optional(),
    shareClientName: z.boolean().optional(),
    skin: z.object({
      accent: z.enum(skinAccents).optional(),
      typeface: z.enum(skinTypefaces).optional(),
      logoAssetId: id.optional(),
    }).optional(),
  }),
  publication: z.object({
    slug: id, releaseId: id, access: z.enum(['unlisted', 'password']), url: string, publishedAt: date,
    name: string.optional(), active: z.boolean().optional(),
  }).optional(),
});
const manifestSchema = z.object({ format: z.literal('360cnerdai'), version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]), project: projectSchema });

export function extensionForMime(mime: string): string {
  switch (mime) {
    case 'video/mp4': return 'mp4';
    case 'audio/mpeg': return 'mp3';
    case 'audio/wav': return 'wav';
    case 'audio/mp4': return 'm4a';
    case 'image/png': return 'png';
    case 'image/jpeg': return 'jpg';
    case 'image/webp': return 'webp';
    default: throw new Error('Unsupported image format');
  }
}

export function validateProject(project: Project): string[] {
  const result = projectSchema.safeParse(project);
  if (!result.success) return result.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`);
  const errors: string[] = [...validateHotspotReferences(project), ...graphReferenceErrors(project), ...validateActionReferences(project), ...localizationIssues(project),...timelineReferenceIssues(project),...sceneVariantIssues(project)];
  if(project.schemaVersion<5&&project.sceneVariants)errors.push('Scene variants require package version 5.');
  if(project.schemaVersion<5&&project.timelines)errors.push('Timelines require package version 5.');
  if(project.schemaVersion<5&&project.localization)errors.push('Language catalogs require package version 5.');
  if (project.schemaVersion < 5 && project.presentation.skin) errors.push('Viewer skins require package version 5.');
  if (project.schemaVersion < 5 && (project.graph || project.hotspotPresets || project.variables || project.presentation.map || project.scenes.some(scene => scene.description !== undefined || scene.tags !== undefined || scene.geo !== undefined) || project.links.some(link => link.appearance || link.behavior || link.geometry) || project.infoSpots?.some(spot => spot.appearance || spot.behavior || spot.geometry))) {
    errors.push('Scene graph, metadata and hotspot styles require package version 5.');
  }
  if (project.kind === 'tour' && project.graph) errors.push('Client tours cannot contain editor graph data.');
  if (project.kind === 'tour' && project.library) errors.push('Client tours cannot contain editor library data.');
  if (project.schemaVersion < 5 && project.library) errors.push('Library organization requires package version 5.');
  if(project.schemaVersion<4&&(project.infoSpots??[]).some(s=>s.content.type==='video'&&(s.content.source.kind==='url'||s.content.muted!==undefined||s.content.volume!==undefined||s.content.offscreenBehavior!==undefined||s.content.returnBehavior!==undefined)))errors.push('Video playback settings require package version 4.');
  const paths = new Set<string>();
  for (const [key, item] of Object.entries(project.assets)) {
    if (key !== item.id || item.path !== `assets/${key}.${extensionForMime(item.mime)}` || paths.has(item.path.toLowerCase())) {
      errors.push(`Asset ${key} has an invalid or duplicate path`);
    }
    if (project.kind === 'tour' && item.kind === 'original') errors.push('A client tour cannot contain original assets');
    if (item.kind === 'map' && ((item.width ?? 0) > mediaLimits.displayImageSide || (item.height ?? 0) > mediaLimits.displayImageSide
      || (item.width ?? 0) * (item.height ?? 0) > mediaLimits.displayImagePixels)) {
      errors.push(`Floor map exceeds the supported pixel dimensions: ${item.name}`);
    }
    if((item.kind==='video'&&item.mime!=='video/mp4')||(item.kind==='audio'&&!item.mime.startsWith('audio/'))||(!['audio','video'].includes(item.kind)&&!item.mime.startsWith('image/')))errors.push('Asset media type does not match its role');
    paths.add(item.path.toLowerCase());
  }
  const checkAsset = (key: string | undefined, kinds: Asset['kind'][], label: string) => {
    if (!key) return;
    if (!Object.hasOwn(project.assets, key) || !kinds.includes(project.assets[key].kind)) {
      errors.push(`${label} references a missing or incompatible asset`);
    }
  };
  const uniqueIds = (items: { id: string }[], name: string) => {
    const ids = new Set(items.map(item => item.id));
    if (ids.size !== items.length) errors.push(`Duplicate ${name} ID`);
    return ids;
  };
  checkAsset(project.presentation.tripodCover?.assetId, ['overlay'], 'Tripod cover');
  checkAsset(project.presentation.skin?.logoAssetId, ['content-image'], 'Viewer logo');
  for(const spot of project.infoSpots??[]) {
    if(!project.scenes.some(scene=>scene.id===spot.sceneId)) errors.push('Information hotspot references an unknown scene');
    const c=spot.content;
    if (c.type === 'image') {
      checkAsset(c.assetId, ['content-image'], 'Information image');
      if (c.gallery) {
        if (project.schemaVersion < 5) errors.push('Image galleries require package version 5.');
        uniqueIds(c.gallery, 'gallery item');
        if (new Set(c.gallery.map(item => item.assetId)).size !== c.gallery.length) errors.push('Gallery images must have unique asset IDs.');
        if (c.gallery[0].assetId !== c.assetId || c.gallery[0].caption !== c.caption) errors.push('The gallery cover must match its first image and caption.');
        for (const item of c.gallery) checkAsset(item.assetId, ['content-image'], 'Gallery image');
      }
    }
    if(c.type==='audio')checkAsset(c.assetId,['audio'],'Information audio');
    if(c.type==='video'&&c.source.kind==='upload')checkAsset(c.source.assetId,['video'],'Information video');
    if(c.type==='video'&&c.corners&&!validCorners(c.corners))errors.push('Video corners must form a noncrossed surface');
    if(c.type==='video'&&c.display==='surface'&&!c.corners)errors.push('Place all four video corners');
  }
  uniqueIds(project.infoSpots??[],'information hotspot');
  for(const scene of project.scenes) {const l=scene.viewLimits;if(l)for(const [lo,hi] of [[l.minYaw,l.maxYaw],[l.minPitch,l.maxPitch],[l.minZoom,l.maxZoom]])if(lo!==undefined&&hi!==undefined&&lo>hi)errors.push('Viewing limit minimum exceeds maximum');}
  const levels = uniqueIds(project.levels, 'level');
  const scenes = uniqueIds(project.scenes, 'scene');
  uniqueIds(project.links, 'link');
  checkAsset(project.coverAssetId, ['map', 'original', 'preview', 'thumbnail'], 'Cover');
  for (const level of project.levels) {
    checkAsset(level.mapAssetId, ['map'], level.name);
    uniqueIds(level.mapLinks ?? [], 'map link');
    if (level.mapLinks?.some(link => !scenes.has(link.toSceneId))) errors.push(`A map link on ${level.name} references an unknown scene.`);
    if (project.kind === 'tour' && !level.mapAssetId && level.mapLinks?.length) errors.push(`Map links on ${level.name} require a map image.`);
  }
  for (const item of project.scenes) {
    checkAsset(item.assetId, project.kind === 'project' ? ['original', 'preview'] : ['preview'], item.name);
    checkAsset(item.previewAssetId, ['preview'], item.name);
    checkAsset(item.thumbnailAssetId, ['thumbnail'], item.name);
    for(const issue of projectionDimensionIssues(item.projection,item.width,item.height))errors.push(`${item.name}: ${issue}`);
    if(projectionFamily(item.projection)!=='tiled-equirectangular'&&item.tiles.length)errors.push(`${item.name} has spherical tiles for an incompatible projection`);
    if(item.projection?.type==='cubemap'){
      const faces=item.projection.faces;let previewSide:number|undefined;
      if(item.assetId!==faces.front.assetId||item.previewAssetId!==faces.front.previewAssetId)errors.push(`${item.name} must use its front cube face for its primary image`);
      for(const name of cubeFaces){
        const face=faces[name];checkAsset(face.assetId,project.kind==='project'?['original','preview']:['preview'],`${item.name} ${name} cube source`);checkAsset(face.previewAssetId,['preview'],`${item.name} ${name} cube preview`);
        const source=project.assets[face.assetId],preview=project.assets[face.previewAssetId];
        if(source?.kind==='original'&&(source.width!==item.width||source.height!==item.height))errors.push(`${item.name} cube source dimensions differ`);
        if(preview){if(!preview.width||preview.height!==preview.width||preview.width>projectionLimits.cubePreviewSide)errors.push(`${item.name} cube preview must be a square within the texture limit`);if(previewSide!==undefined&&preview.width!==previewSide)errors.push(`${item.name} cube previews have different dimensions`);previewSide=preview.width;}
      }
    }
    if (item.levelId && !levels.has(item.levelId)) errors.push(`${item.name} has an unknown level`);
    if (item.position && !item.levelId) errors.push(`${item.name} needs a level for its map position`);
    for (const [index, level] of item.tiles.entries()) {
      if (level.assetIds.length !== level.rows || level.assetIds.some(row => row.length !== level.cols)
        || !powerOfTwo(level.cols) || !powerOfTwo(level.rows)
        || level.zoomRange[0] >= level.zoomRange[1]
        || level.zoomRange[0] !== (item.tiles[index - 1]?.zoomRange[1] ?? 0)
        || (index === item.tiles.length - 1 && level.zoomRange[1] !== 100)
        || level.width <= (item.tiles[index - 1]?.width ?? 0) || level.width > item.width
        || level.width % level.cols !== 0
        || level.width % (2 * level.rows) !== 0 || level.width / level.cols > 1024
        || level.width / (2 * level.rows) > 1024) {
        errors.push(`${item.name} has an invalid tile grid`);
      }
      for (const row of level.assetIds) for (const tile of row) checkAsset(tile, ['tile'], item.name);
    }
  }
  for (const link of project.links) {
    if (!scenes.has(link.fromSceneId) || !scenes.has(link.toSceneId) || link.fromSceneId === link.toSceneId) {
      errors.push(`Link ${link.label} must connect two distinct scenes`);
    }
  }
  if (project.route.sceneIds.some(key => !scenes.has(key))) errors.push('Route references an unknown scene');
  if (new Set(project.route.sceneIds).size !== project.route.sceneIds.length) errors.push('The guided route repeats a panorama.');
  if (project.presentation.startSceneId && !scenes.has(project.presentation.startSceneId)) {
    errors.push('The start scene is missing');
  }
  if (project.kind === 'tour') {
    const placed = includedScenes(project);
    errors.push(...presentationErrors(project, placed));
    if (placed.length !== project.scenes.length) errors.push('Every scene in a client tour must be included (legacy scenes require a floor map).');
  }
  return errors;
}

export function includedScenes(project: Project) {return project.scenes.filter(scene => sceneIncluded(project,scene));}

export function placedScenes(project: Project) {
  const mappedLevels = new Set(project.levels.filter(level => level.mapAssetId).map(level => level.id));
  return project.scenes.filter(scene => scene.position && scene.levelId && mappedLevels.has(scene.levelId));
}

function presentationErrors(project: Project, placed: Project['scenes']): string[] {
  const errors: string[] = [];
  const ids = new Set(placed.map(scene => scene.id));
  errors.push(...presentationActionErrors(project, ids));
  errors.push(...timelineReferenceIssues(project,ids));
  for(const group of visitorSceneVariants(project)??[])for(const entry of group.entries)if(!entry.alignmentReviewed)errors.push(`Review variant alignment for ${entry.label} in ${group.name}.`);
  if (!placed.length) errors.push('Include a panorama in the tour (legacy scenes require a floor map).');
  if (!project.presentation.startSceneId) errors.push('Choose the opening panorama.');
  else if (!ids.has(project.presentation.startSceneId)) errors.push('Include the opening panorama in the tour (legacy scenes require a floor map).');
  if (project.route.sceneIds.some(id => !ids.has(id))) errors.push('Include every guided route stop in the tour.');
  if (project.links.some(link => !ids.has(link.fromSceneId) || !ids.has(link.toSceneId))) {
    errors.push('Include both ends of each navigation link in the tour.');
  }
  if (project.levels.some(level => level.mapAssetId && level.mapLinks?.some(link => !ids.has(link.toSceneId)))) {
    errors.push('Include the destination of each map link in the tour.');
  }
  for (const scene of placed) {
    if (!scene.previewAssetId) errors.push(`Generate a preview for ${scene.name}.`);
    if (!scene.alignmentReviewed) errors.push(`Review the panorama alignment for ${scene.name}.`);
  }
  return errors;
}

export function parseManifest(input: unknown): PackageManifest {
  const raw = input as {version?: number; project?: {schemaVersion?: number}};
  if (!Number.isInteger(raw?.version) || !raw?.version || raw.version < 1 || raw.version > SCHEMA_VERSION) throw new Error('This package needs a newer version of Studio.');
  if (raw.version !== raw.project?.schemaVersion) throw new Error('Package and project versions do not match.');
  const manifest = manifestSchema.parse(input);
  const errors = validateProject(manifest.project);
  if (errors.length) throw new Error(errors.slice(0, 8).join('\n'));
  return manifest;
}

export {asset as assetSchema, scene as sceneSchema};
