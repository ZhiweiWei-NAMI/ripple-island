import type {Feedback,V2} from '../game/contract.ts';

/** Furthest painted point of the progress ink; the fixed cut line is separate.
 * Reserve a visible strip until the simulator actually releases. The final
 * number is the same center as the previously authored inner cut seam. */
export function guideTip(p:number,inner:number,outer:number,released:boolean,inset:number){
 const span=Math.max(0,outer-inner);
 return released
  ? Math.max(inner,outer-inset)
  : inner+Math.min(1,Math.max(0,p))*Math.max(0,span-Math.min(.095,.40*span));
}

/** Existing feedback, no new collision, wall clock or damaging event. */
export function authoredWarningStrike(events:readonly Feedback[],from:number,epoch:number,
 kind:'slam'|'bell-ring',at:V2){
 for(let i=events.length-1;i>=0;i--){
  const e=events[i];if(e.tick<from)break;
  if(e.epoch===epoch&&e.kind===kind&&e.source==='boss'&&e.target==='world'&&
     Math.abs(e.x-at.x)<.002&&Math.abs(e.z-at.z)<.002&&
     (kind!=='bell-ring'||e.sourceId==='great-bell'))return e.tick;
 }
 return -1;
}

export const warningGuideGLSL=/* glsl */`
float warningGuide(float r,float tip,float px,float inner) {
  // One-sided feather: none of this ink can get ahead of its actual tip.
  float tail=tip-r;
  return smoothstep(0.,px,tail)*(1.-smoothstep(.027,.064+px*.7,tail))*
    smoothstep(0.,.13,tip-inner);
}
float warningTurnover(float r,float seam,float px) {
  return 1.-smoothstep(.010,.032+px*.55,abs(r-seam));
}
`;
