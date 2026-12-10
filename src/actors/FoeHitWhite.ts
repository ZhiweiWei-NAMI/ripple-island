import type { Feedback, GameState } from '../game/contract';

/** A paper-on-hit envelope, armed only by a settled HP receipt. */
export const PAPER_HIT_WHITE_MS=120;
const ticks=PAPER_HIT_WHITE_MS*60/1000;
const freshestPresentedTicks=2;

export type PaperWhiteClock='logical'|'render-ms';
/** Render-time duration is a separate, reviewed choice from solver hitstop. */
export const DEFAULT_PAPER_WHITE_CLOCK:PaperWhiteClock='render-ms';

export function paperHitWhite(age:number,reduced=false):number {
 if(!(age>=0&&age<ticks))return 0;
 const envelope=1-Math.max(0,age-1)/(ticks-1);
 return (reduced ? .34 : .72)*envelope;
}
export function paperHitWhiteMs(ageMs:number,reduced=false):number {
 return ageMs>=0&&ageMs<PAPER_HIT_WHITE_MS?paperHitWhite(ageMs*60/1000,reduced):0;
}
function owner(e:Feedback){
 const h=e.health;
 if(e.source!=='hero'||e.target!=='boss'||!h||!(h.after<h.before))return null;
 return e.targetId===undefined||e.targetId===h.owner?h.owner:null;
}
const reduce=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
type WhiteState=Pick<GameState,'epoch'|'tick'|'events'>;
type PresentationSample={nowMs:number;visibleLive:boolean};
type Start={tick:number;firstMs:number};

/** Observe after the solver, irrespective of whether a borrowed rig already
 * sampled its pose. Only the duration of the material cue uses render time. */
export class FoeHitWhite{
 readonly usesWall:boolean;
 private epoch=-1;
 private last=-1;
 private presentMs=-Infinity;
 private readonly started=new Map<string,Start>();
 constructor(clock:PaperWhiteClock=DEFAULT_PAPER_WHITE_CLOCK){this.usesWall=clock==='render-ms';}
 private align(epoch:number){
  if(epoch!==this.epoch){this.epoch=epoch;this.last=-1;this.presentMs=-Infinity;this.started.clear();}
 }
 /** Invalidate a visible pulse and consume the paused/background ledger. */
 discard(s:WhiteState){
  this.align(s.epoch);this.started.clear();
  this.last=Math.max(this.last,s.events.at(-1)?.id??-1);
 }
 observe(s:WhiteState,presentation?:PresentationSample) {
  this.align(s.epoch);
  if(this.usesWall){
   if(!presentation?.visibleLive||!Number.isFinite(presentation.nowMs)||presentation.nowMs<this.presentMs){
    this.discard(s);return;
   }
   this.presentMs=presentation.nowMs;
  }
  let end=s.events.length-1,latest=this.last;
  for(;end>=0;end--){
   const e=s.events[end];
   if(e.id<=this.last)break;
   latest=Math.max(latest,e.id);
   const age=s.tick-e.tick;
   if(e.epoch!==s.epoch||age<0||(this.usesWall?age>freshestPresentedTicks:age>=ticks))continue;
   const id=owner(e);
   if(id&&e.tick>(this.started.get(id)?.tick??-1))this.started.set(id,{tick:e.tick,firstMs:this.presentMs});
  }
  this.last=latest;
 }
 weight(id:string,tick:number,reduced=reduce?.matches??false) {
  const start=this.started.get(id);if(start===undefined)return 0;
  if(this.usesWall){
   const age=this.presentMs-start.firstMs;
   if(age>=PAPER_HIT_WHITE_MS){this.started.delete(id);return 0;}
   return paperHitWhiteMs(age,reduced);
  }
  if(tick-start.tick>=ticks){this.started.delete(id);return 0;}
  return paperHitWhite(tick-start.tick,reduced);
 }
}
