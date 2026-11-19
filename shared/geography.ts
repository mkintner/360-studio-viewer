export interface GeoPoint {latitude:number; longitude:number}
export interface GeographicMapSettings {
  enabled:boolean; startVisible?:boolean; provider:'none'|'osm'|'xyz';
  urlTemplate?:string; attribution?:string; attributionUrl?:string; maxZoom?:number;
  center?:GeoPoint; zoom?:number;
}
export function safeMapUrl(value:string) {
  try {const url=new URL(value);return url.protocol==='https:'&&!url.username&&!url.password;}catch{return false;}
}
export function validTileTemplate(value:string) {
  return value.length<=4000&&['{z}','{x}','{y}'].every(part=>value.includes(part))
    &&!/[{}]/.test(value.replace(/\{[zxy]\}/g,'0'))&&safeMapUrl(value.replace(/\{[zxy]\}/g,'0'));
}
