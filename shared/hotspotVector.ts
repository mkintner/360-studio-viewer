/** Native vector artwork. Imported SVG markup is never used as rendered markup. */
export type VectorMatrix = [number, number, number, number, number, number];
export type VectorPaint = {kind: 'none'} | {kind: 'color'; color: string} | {kind: 'current'} | {kind: 'gradient'; id: string};
export interface VectorStyle {
  fill?: VectorPaint; stroke?: VectorPaint; color?: string; opacity?: number; fillOpacity?: number; strokeOpacity?: number;
  strokeWidth?: number; lineCap?: 'butt'|'round'|'square'; lineJoin?: 'miter'|'round'|'bevel'; miterLimit?: number;
  fillRule?: 'nonzero'|'evenodd'; dashArray?: number[]; dashOffset?: number; clipId?: string;
}
interface VectorNodeBase {id: string; transform?: VectorMatrix; style?: VectorStyle}
export type VectorNode = VectorNodeBase & (
  {type: 'group'; children: VectorNode[]} |
  {type: 'path'; d: string} |
  {type: 'rect'; x: number; y: number; width: number; height: number; rx?: number; ry?: number} |
  {type: 'circle'; cx: number; cy: number; r: number} |
  {type: 'ellipse'; cx: number; cy: number; rx: number; ry: number} |
  {type: 'line'; x1: number; y1: number; x2: number; y2: number} |
  {type: 'polyline'|'polygon'; points: [number,number][]} |
  {type: 'text'; x: number; y: number; text: string; fontFamily?: 'sans-serif'|'serif'|'monospace'; fontSize?: number; fontWeight?: number; anchor?: 'start'|'middle'|'end'}
);
export interface VectorStop {offset: number; color: string; opacity?: number}
interface VectorGradientBase {id: string; units?: 'objectBoundingBox'|'userSpaceOnUse'; transform?: VectorMatrix; spread?: 'pad'|'reflect'|'repeat'; stops: VectorStop[]}
export type VectorGradient = VectorGradientBase & (
  {type: 'linear'; x1:number; y1:number; x2:number; y2:number} |
  {type: 'radial'; cx:number; cy:number; r:number; fx:number; fy:number}
);
export interface VectorClip {id: string; units?: 'userSpaceOnUse'|'objectBoundingBox'; nodes: VectorNode[]}
export interface VectorArtwork {
  viewBox: [number,number,number,number]; nodes: VectorNode[]; gradients?: VectorGradient[]; clips?: VectorClip[];
  /** Editable provenance only. Never rendered; visitor export removes this source. */
  source?: {name: string; encoding: 'utf-8'; text: string};
}
export const vectorLimits = {sourceBytes:262144, nodes:256, depth:12, pathChars:8192, totalPathChars:65536, points:512, gradients:16, clips:16, stops:32} as const;
export const vectorNumberLimit = 1_000_000;
export const vectorIdPattern = /^[A-Za-z0-9_-]{1,24}$/;

/** Parse the entire SVG path grammar, including arity and arc flags. */
export function validVectorPath(path:string):boolean {
  if(!path || path.length>vectorLimits.pathChars)return false;
  const tokens=path.match(/[AaCcHhLlMmQqSsTtVvZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if(!tokens || path.replace(/[AaCcHhLlMmQqSsTtVvZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[\s,]/g,'')!=='')return false;
  if(tokens[0]!=='M'&&tokens[0]!=='m')return false;
  const arity:Record<string,number>={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0};
  let index=0;
  while(index<tokens.length){
    const command=tokens[index++].toUpperCase(),count=arity[command];
    if(count===undefined)return false;
    if(count===0)continue;
    let batches=0;
    while(index<tokens.length&&!/^[A-Za-z]$/.test(tokens[index])){
      const values=tokens.slice(index,index+count).map(Number);
      if(values.length!==count||values.some(n=>!Number.isFinite(n)||Math.abs(n)>vectorNumberLimit))return false;
      if(command==='A'&&(values[0]<0||values[1]<0||![0,1].includes(values[3])||![0,1].includes(values[4])))return false;
      index+=count;batches++;
    }
    if(!batches)return false;
  }
  return true;
}

export function vectorArtworkIssues(artwork:VectorArtwork):string[]{
  const errors:string[]=[],ids=new Set<string>(),gradients=new Set((artwork.gradients??[]).map(g=>g.id)),clips=new Map((artwork.clips??[]).map(c=>[c.id,c]));
  let count=0,pathChars=0,visibleShapes=0;
  const unique=(id:string)=>{if(ids.has(id))errors.push(`Duplicate artwork identifier: ${id}`);ids.add(id);};
  for(const gradient of artwork.gradients??[]){unique(gradient.id);let last=-1;for(const stop of gradient.stops){if(stop.offset<last)errors.push('Gradient stops must be ordered.');last=stop.offset;}}
  for(const clip of artwork.clips??[])unique(clip.id);
  const walk=(nodes:VectorNode[],depth:number,clipOwner?:string)=>{
    if(depth>vectorLimits.depth){errors.push('Artwork nesting is too deep.');return;}
    for(const node of nodes){
      count++;unique(node.id);
      if(!clipOwner&&node.type!=='group')visibleShapes++;
      if(node.type==='path')pathChars+=node.d.length;
      for(const paint of [node.style?.fill,node.style?.stroke])if(paint?.kind==='gradient'&&!gradients.has(paint.id))errors.push(`Missing artwork gradient: ${paint.id}`);
      if(node.style?.clipId){if(!clips.has(node.style.clipId))errors.push(`Missing artwork clip: ${node.style.clipId}`);if(clipOwner)errors.push('Nested clip references are not supported.');}
      if(node.type==='group')walk(node.children,depth+1,clipOwner);
    }
  };
  walk(artwork.nodes,1);for(const clip of artwork.clips??[])walk(clip.nodes,1,clip.id);
  if(count>vectorLimits.nodes)errors.push('Artwork has too many nodes.');
  if(!visibleShapes)errors.push('Artwork needs at least one visible shape or text node.');
  if(pathChars>vectorLimits.totalPathChars)errors.push('Artwork has too much path data.');
  if(artwork.source&&new TextEncoder().encode(artwork.source.text).length>vectorLimits.sourceBytes)errors.push('Artwork source exceeds 256 KiB.');
  return [...new Set(errors)];
}
