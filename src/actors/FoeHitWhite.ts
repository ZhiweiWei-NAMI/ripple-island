import type {Feedback,GameState} from '../game/contract';

/** One local paper-on-hit envelope, sampled on the fixed simulation clock.
 * Neither animation phase, hitbox nor shader telemetry may earn this cue. */
export const PAPER_HIT_WHITE_MS=120;
const ticks=PAPER_HIT_WHITE_MS*60/1000;
export function paperHitWhite(age:number,reduced=false):number {
 if(!(age>=0&&age<ticks))return 0;
 const envelope=1-Math.max(0,age-1)/(ticks-1);
 return (reduced ? .34 : .72)*envelope;
}
function owner(e:Feedback){
 const h=e.health;
 if(e.source!=='hero'||e.target!=='boss'||!h||!(h.after<h.before))return null;
 return e.targetId===undefined||e.targetId===h.owner?h.owner:null;
}
const reduce=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;

/** One cursor for the rendered cast. Observe after the native solver starts
 * the hit, even if a borrowed small rig already sampled its same-tick pose. */
export class FoeHitWhite{
 private epoch=-1;
 private last=-1;
 private readonly started=new Map<string,number>();
 observe(s:Pick<GameState,'epoch'|'tick'|'events'>) {
  if(s.epoch!==this.epoch){this.epoch=s.epoch;this.last=-1;this.started.clear();}
  let end=s.events.length-1,latest=this.last;
  for(;end>=0;end--){
   const e=s.events[end];
   if(e.id<=this.last)break;
   latest=Math.max(latest,e.id);
   if(e.epoch!==s.epoch||e.tick>s.tick||s.tick-e.tick>=ticks)continue;
   const id=owner(e);
   if(id&&e.tick>(this.started.get(id)??-1))this.started.set(id,e.tick);
  }
  this.last=latest;
 }
 weight(id:string,tick:number,reduced=reduce?.matches??false) {
  const start=this.started.get(id);if(start===undefined)return 0;
  if(tick-start>=ticks){this.started.delete(id);return 0;}
  return paperHitWhite(tick-start,reduced);
 }
}
