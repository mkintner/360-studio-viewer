export interface CalloutRect {x:number;y:number;width:number;height:number}
export interface CalloutPoint {x:number;y:number}
export type AnnotationSide='left'|'right'|'above'|'below';
export interface HotspotCalloutLayoutSettings {
  placement?:'fixed'|'automatic';offsetX?:number;offsetY?:number;maxWidth?:number;
  keepInView?:boolean;avoidOverlap?:boolean;leader?:'line'|'elbow'|'none';lineWidth?:number;endpoint?:'none'|'dot'|'ring';
}
export const defaultCalloutLayout={placement:'fixed',offsetX:0,offsetY:0,maxWidth:230,keepInView:true,avoidOverlap:false,leader:'line',lineWidth:2,endpoint:'none'} satisfies HotspotCalloutLayoutSettings;
export interface CalloutPlacement {
  id:string;anchor:CalloutPoint;radius:number;width:number;height:number;
  direction:AnnotationSide;alternatives?:AnnotationSide[];length:number;offsetX:number;offsetY:number;
  placement:'fixed'|'automatic';keepInView:boolean;avoidOverlap:boolean;
}
export interface PositionedCallout {id:string;box:CalloutRect;direction:AnnotationSide;start:CalloutPoint;end:CalloutPoint;overlap:number}
