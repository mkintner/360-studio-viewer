import type {HotspotAnimation} from './hotspots.js';
import type {VectorArtwork} from './hotspotVector.js';

export type HotspotLayerSource =
  {type:'shape';shape:'circle'|'ring'|'diamond'|'arrow'|'rectangle'} |
  {type:'text';text:string;fontFamily?:'sans-serif'|'serif'|'monospace';fontSize?:number;fontWeight?:number;align?:'left'|'center'|'right'} |
  {type:'image';assetId:string;fit?:'contain'|'cover';mask?:'none'|'circle'|'rounded'} |
  {type:'svg';artwork:VectorArtwork};
export interface HotspotLayer {
  id:string;name?:string;source:HotspotLayerSource;
  /** Position and dimensions are percentages of the parent marker's size. Zero position is centered. */
  x?:number;y?:number;width?:number;height?:number;rotation?:number;opacity?:number;visible?:boolean;
  color?:string;borderColor?:string;borderWidth?:number;cornerRadius?:number;padding?:number;
  shadow?:{x:number;y:number;blur:number;color:string};outline?:{width:number;color:string};
  animation?:HotspotAnimation;
}
export function layerAssetIds(layers:HotspotLayer[]|undefined):string[]{return(layers??[]).flatMap(layer=>layer.source.type==='image'?[layer.source.assetId]:[]);}
