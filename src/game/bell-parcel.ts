import {TRADES,type BellParcelSide,type Journey,type OuterId} from './campaign-types.ts';
import type {GameState,V2} from './contract.ts';

/** A transient performance receipt. Loading a guide choice never recreates this receipt. */
type Receipt={epoch:number;tick:number;line:number;actor:V2;performing:boolean};
const receipts=new WeakMap<Journey,Receipt>();
export const BELL_BREATH=28, BELL_BREATH_END=66, BELL_PARCEL_END=138;
export function recordBellParcel(s:GameState,id:OuterId,item:string|null,step:number,line:{id:number;speaker:V2}){
 const j=s.journey;if(!j)return;
 if(id!=='purple-bell'||item!==TRADES[2]||step!==3||!carriesBellParcel(j)){
  const prior=receipts.get(j);if(prior)prior.performing=false;return;
 }
 j.bellParcelGuide={side:'auto'};
 receipts.set(j,{epoch:s.epoch,tick:s.tick,line:line.id,actor:{...line.speaker},performing:true});
}
function carriesBellParcel(j:Journey|undefined):j is Journey{
 return !!(j&&j.tradeStep===3&&j.flags.includes('trade:2')&&!j.flags.includes('trade:3'));
}
export const bellParcelRoute=(j:Journey|undefined)=>carriesBellParcel(j)&&j.bellParcelGuide?.side==='auto';
/** Old markerless diaries cannot tell an active guide from a dismissed one. Never infer it from the item alone. */
export function bellParcelSide<T extends BellParcelSide>(j:Journey|undefined,fallback:T,lights=true):T|BellParcelSide{
 if(!carriesBellParcel(j)||!j.bellParcelGuide)return fallback;
 const a=j.bellParcelGuide;
 if(a.side==='auto')return lights?'trade':fallback;
 if('island' in a&&a.island!==j.island)return fallback;
 return a.side;
}
/** Explicit player choices beat automatic routing, including after export or a cold start. */
export function leaveBellParcelRoute(j:Journey|undefined,side:BellParcelSide='main'){
 if(!carriesBellParcel(j))return false;
 const a=j.bellParcelGuide;
 if(a?.side===side&&(!('island' in a)||a.island===j.island))return false;
 j.bellParcelGuide=side==='field'||side==='secret'?{side,island:j.island}:{side};
 return true;
}
export function declineAutomaticBellGuide(j:Journey|undefined,side:BellParcelSide,lights:boolean){
 return !lights&&bellParcelRoute(j)&&leaveBellParcelRoute(j,side);
}
export function bellPerformance(s:GameState,currentLine?:number){
 const j=s.journey,r=j&&receipts.get(j);
 if(!j||!r||!r.performing)return null;
 if(r.epoch!==s.epoch||j.tradeStep!==3||j.island!=='purple-bell'||j.region!=='land'||
    !s.playing||s.paused||j.transition||s.hero.hp<=0||s.tick<r.tick||s.tick-r.tick>=BELL_PARCEL_END||
    (currentLine!==undefined&&currentLine!==r.line)||Math.hypot(s.hero.x-r.actor.x,s.hero.z-r.actor.z)>3.2){r.performing=false;return null;}
 return r;
}
export class BellBreathGate {
 private seen=-1;
 take(s:GameState,line:number|undefined,audible:boolean){
  const r=bellPerformance(s,line);if(!r||s.tick-r.tick<BELL_BREATH||this.seen===r.line)return null;
  this.seen=r.line; // Muted, hidden or old frames are consumed, never queued.
  return audible&&s.tick-r.tick<=BELL_BREATH+9?r:null;
 }
}
