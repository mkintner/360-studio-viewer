import type {DisplayMode, FrameRatio, MapLayout} from './model.js';

export interface GraphPoint {x: number; y: number}
export interface GraphAppearance {
  path: 'bezier' | 'smoothstep' | 'step' | 'straight';
  cornerRadius: number;
  curvature: number;
  lineWidth: number;
  lineColor: string;
  arrow: 'closed' | 'open' | 'none';
  arrowSize: number;
  animated: boolean;
  showLabels: boolean;
  cardRadius: number;
  showGrid: boolean;
}
export interface SceneGraphGroup {
  id: string;
  name: string;
  color: string;
  sceneIds: string[];
  position: GraphPoint;
  collapsed?: boolean;
}
export interface GraphWorkspace {
  mode: DisplayMode; graphOpen: boolean; previewVisible: boolean; libraryCollapsed: boolean; inspectorCollapsed: boolean;
  frame: FrameRatio; mapLayout: MapLayout; mapMain: boolean; showLabels: boolean;
}
/** Editor coordinates are independent of normalized floor-map positions. */
export interface SceneGraphSnapshot {
  positions: Record<string, GraphPoint>;
  groups: SceneGraphGroup[];
  viewport?: GraphPoint & {zoom: number};
  workspace?: GraphWorkspace;
  appearance?: GraphAppearance;
}
export interface SavedGraphLayout extends SceneGraphSnapshot {id: string; name: string}
export interface SceneGraphLayout extends SceneGraphSnapshot {
  savedLayouts?: SavedGraphLayout[];
  snapToGrid?: boolean;
  gridSize?: number;
}
