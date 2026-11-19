import type {GeographicMapSettings} from './geography.js';

export interface MapPresentation {
  showRadar?: boolean; showConnections?: boolean; showVisited?: boolean;
  radarRadius?: number; connectionColor?: string; geographic?: GeographicMapSettings;
}
