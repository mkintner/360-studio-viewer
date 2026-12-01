import type {GeoPoint} from './geography.js';
import type {SceneProjection} from './projections.js';
import type {TourTimeline} from './timelines.js';
import type {SceneVariantSet} from './sceneVariants.js';
import type {LocalizationCatalog} from './localization.js';
import type {HotspotGeometry} from './hotspotGeometry.js';
import type {MapPresentation} from './mapNavigation.js';
import type {HotspotBehavior, TourVariable} from './actions.js';
import type {SceneGraphLayout} from './graph.js';
import type {HotspotAppearance, HotspotPreset} from './hotspots.js';
import type {TourSkin} from './tourSkin.js';
export const SCHEMA_VERSION = 5 as const;
export type DisplayMode = 'map' | 'panorama' | 'combined' | 'flat';
export type MapLayout = 'inset' | 'split' | 'sidebar';
export const DEFAULT_TOUR_MAP_LAYOUT: MapLayout = 'sidebar';
export type FrameRatio = 'fit' | '16:9' | '9:16' | '1:1' | '4:3' | '2.35:1';
export interface Viewpoint { yaw: number; pitch: number; zoom: number }
export interface Asset {
  id: string; path: string; mime: string; size: number; sha256: string;
  kind: 'original' | 'map' | 'preview' | 'thumbnail' | 'tile' | 'overlay' | 'content-image' | 'audio' | 'video';
  name: string; width?: number; height?: number;
}
export interface EditorPins { color?: string; hidden?: boolean }
export interface MapLink { id: string; toSceneId: string; position: {x: number; y: number}; label?: string }
export interface Level { id: string; name: string; mapAssetId?: string; showMapSimulationNotice?: boolean; northBearing?: number; color?: string; editorPins?: EditorPins; mapLinks?: MapLink[] }
export interface TileLevel { width: number; cols: number; rows: number; zoomRange: [number, number]; assetIds: string[][] }
export interface Scene {
  id: string; name: string; assetId: string; previewAssetId?: string; thumbnailAssetId?: string;
  description?: string; tags?: string[]; geo?: GeoPoint;
  width: number; height: number; tiles: TileLevel[]; levelId?: string;
  /** Missing metadata retains the original full 2:1 equirectangular contract. */
  projection?:SceneProjection;
  position?: { x: number; y: number }; defaultView: Viewpoint;
  rotation?: RotationSettings; viewLimits?: ViewLimits; included?: boolean; heading?: number; northHeading?: number; tripodCover?: Partial<TripodCover>; alignmentReviewed: boolean; editorPins?: EditorPins;
}
export interface NavigationLink { id: string; fromSceneId: string; toSceneId: string; yaw: number; pitch: number; label: string; arrivalView?: Viewpoint; appearance?: HotspotAppearance; behavior?: HotspotBehavior; geometry?: HotspotGeometry }
export interface GuidedRoute { sceneIds: string[]; dwellSeconds?: number; stopSeconds?: Record<string, number>; loop?: boolean }
export interface RotationSettings {enabled: boolean; speed: number; direction: 'clockwise' | 'counterclockwise'; delaySeconds: number; restartOnIdle: boolean}
export type OpeningInset = {x: number; y: number; width: number; height: number};
export interface TourOpeningView {
  sceneId: string;
  camera: Viewpoint;
  levelId?: string;
  mapMain: boolean;
  detachedMap: boolean;
  showPinLabels: boolean;
  inset?: OpeningInset;
  splitWidth?: number;
}
export interface PresentationSettings {
  rotation?: RotationSettings; maintainDirection?: boolean; youtubePlayerOrigin?: string;
  showCompass?: boolean; tripodCover?: TripodCover; map?: MapPresentation;
  startSceneId?: string; mode: DisplayMode; frame: FrameRatio; brandName: string;
  mapLayout?: MapLayout; showLabels?: boolean; shareClientName?: boolean;
  openingView?: TourOpeningView;
  skin?: TourSkin;
}
export interface Publication { slug: string; releaseId: string; access: 'unlisted' | 'password'; url: string; publishedAt: string; name?: string; active?: boolean }
export interface Project {
  schemaVersion: 1 | 2 | 3 | 4 | typeof SCHEMA_VERSION; kind: 'project' | 'tour'; id: string; name: string;
  clientName: string; description: string; createdAt: string; updatedAt: string;
  revision: number; archived: boolean; coverAssetId?: string;
  editorShowCrosshair?: boolean;
  library?: import('./panoramaLibrary.js').PanoramaLibraryLayout;
  infoSpots?: InfoSpot[];
  graph?: SceneGraphLayout;
  hotspotPresets?: HotspotPreset[];
  variables?: TourVariable[];
  localization?: LocalizationCatalog;
  timelines?: TourTimeline[];
  sceneVariants?: SceneVariantSet[];
  levels: Level[]; scenes: Scene[]; links: NavigationLink[]; route: GuidedRoute;
  assets: Record<string, Asset>; presentation: PresentationSettings; publication?: Publication;
}
export interface PackageManifest { format: '360cnerdai'; version: 1 | 2 | 3 | 4 | 5; project: Project }
export interface TripodCover {
  assetId?: string; enabled: boolean; size: number; yaw: number; pitch: number; rotation: number; background: string;
}
export const defaultTripodCover: TripodCover = {enabled: true, size: 40, yaw: 0, pitch: -Math.PI / 2, rotation: 0, background: '#ffffff'};
export function effectiveTripodCover(project: Project, scene?: Scene): TripodCover {
  return {...defaultTripodCover, ...project.presentation.tripodCover, ...scene?.tripodCover, assetId: project.presentation.tripodCover?.assetId};
}
export function sceneIncluded(project: Project, scene: Scene): boolean {
  return scene.included ?? Boolean(scene.position && project.levels.some(l => l.id === scene.levelId && l.mapAssetId));
}

export interface ViewLimits {minYaw?:number;maxYaw?:number;minPitch?:number;maxPitch?:number;minZoom?:number;maxZoom?:number}
export interface SpherePoint {yaw:number;pitch:number}
export type SurfaceCorners = [SpherePoint,SpherePoint,SpherePoint,SpherePoint];
export type VideoSource = {kind:'upload';assetId:string}|{kind:'youtube';videoId:string}|{kind:'url';url:string};
export interface ImageGalleryItem {id:string;assetId:string;caption:string;alt:string}
/** The first gallery entry is also the single-image fallback for schema 5 readers. */
export interface ImageContent {type:'image';assetId:string;caption:string;gallery?:ImageGalleryItem[]}
export type InfoContent = {type:'text';text:string}|ImageContent|{type:'link';url:string}|{type:'audio';assetId:string}|{type:'video';source:VideoSource;display:'popup'|'surface';corners?:SurfaceCorners;autoplay:boolean;loop:boolean;muted?:boolean;volume?:number;offscreenBehavior?:'pause'|'continue';returnBehavior?:'resume'|'restart'};
export interface InfoSpot {id:string;sceneId:string;title:string;icon:'info'|'image'|'video'|'audio'|'link';yaw:number;pitch:number;content:InfoContent;appearance?:HotspotAppearance;behavior?:HotspotBehavior;geometry?:HotspotGeometry}
