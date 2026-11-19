export type AnnotationRevealMode='always'|'hover'|'click'|'timed';
export interface AnnotationRevealSettings {mode:AnnotationRevealMode;delay?:number;duration?:number}
export interface AnnotationInteraction {hover?:boolean;focus?:boolean;disclosed?:boolean;allowed?:boolean}
export interface AnnotationVisibility {visible:boolean;nextChangeSeconds?:number}
/** Timing is content visibility, independent of decorative reduced-motion preferences. */
