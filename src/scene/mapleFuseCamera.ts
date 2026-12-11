import type {GameState} from '../game/contract.ts';
import {MAPLE_FUSE_ARRIVAL as ARRIVE,MAPLE_VINE_ASH_TICKS as ASH,MAPLE_OPEN} from '../game/maple-fuse.ts';
import {RED_VINE_GATE as gate,groundHeight} from '../islands/world.ts';
import {mapleFusePoint} from './mapleFusePaper.ts';

const gateY=groundHeight('red-maple',gate.center);
const finish={x:gate.center.x+.05,y:gateY+.57,z:gate.center.z+.21};
const smooth=(t:number)=>{const u=Math.min(1,Math.max(0,t));return u*u*(3-2*u);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const MAPLE_RETURN_TICKS=36;
export const MAPLE_SHOT_END=ASH+MAPLE_RETURN_TICKS;
const KEEP_WICK=4, STILL_AT=5, STILL_BACK_Y=5.1, CAMERA_BACK_Z=11.15, CATCH=11;

// For reduced motion make only one fixed cut after the flame appears. Fit the
// remainder of the very same cord AND the real shoulders/knot in the centre.
// Same screen axes as play; the static, lower angle makes the ash legible.
function stillFrame(){
 const d=Math.hypot(CAMERA_BACK_Z,STILL_BACK_Y),ay=CAMERA_BACK_Z/d,az=STILL_BACK_Y/d;
 let loX=gate.center.x-1.25,hiX=gate.center.x+1.25;
 let loV=ay*gateY-az*(gate.center.z+.48),hiV=ay*(gateY+1.30)-az*(gate.center.z-.38);
 const p={x:0,y:0,z:0};
 for(let age=STILL_AT-.5;age<=ARRIVE;age+=.5){
   mapleFusePoint(age,p);loX=Math.min(loX,p.x-.16);hiX=Math.max(hiX,p.x+.16);
   loV=Math.min(loV,ay*p.y-az*(p.z+.15));hiV=Math.max(hiV,ay*(p.y+.44)-az*(p.z-.15));
 }
 return {x:(loX+hiX)*.5-.57,y:finish.y,z:(ay*finish.y-(loV+hiV)*.5)/az+.38,xSpan:hiX-loX,vSpan:hiV-loV};
}
const still=stillFrame();
export const newMapleFuseView=()=>({epoch:-1,tick:-1,seen:0,notBefore:-1,start:-1,heroX:0,heroZ:0,
  weight:0,stage:'' as ''|'route'|'vine'|'still'|'return',backY:8.2,width:0,focus:{x:0,y:0,z:0}});

/** A local receipt-owned camera pose, not a movement/animation clock. On a walk,
 * roll, panel, region transition or new diary the scene immediately yields to play. */
export function updateMapleFuseView(q:ReturnType<typeof newMapleFuseView>,s:GameState,aspect:number,calm:boolean,foreground=true){
 const j=s.journey,h=s.hero;
 if(q.epoch!==s.epoch||s.tick<q.tick){q.epoch=s.epoch;q.seen=0;q.notBefore=-1;q.start=-1;}
 q.tick=s.tick;q.weight=0;q.stage='';q.backY=8.2;
 if(!foreground||!s.playing||s.paused||s.mode!=='approach'||j?.island!=='red-maple'||j.region!=='land'||j.travel!=='foot'||j.transition){
   q.start=-1;q.notBefore=s.tick;return q;
 }
 if(q.start<0){
   // A restored partial fuse keeps burning physically, but it is not a new strike.
   const age=j.mapleFuse;
   if(age===undefined||age>ARRIVE+3)return q;
   const receipt=s.events.find(e=>e.epoch===s.epoch&&e.tick>q.notBefore&&e.id>q.seen&&e.tick===s.tick-age&&
     e.kind==='ember-contact'&&e.source==='hero'&&e.target==='world'&&e.targetId===MAPLE_OPEN&&e.originCutActionId!==undefined);
   if(!receipt||Math.hypot(h.x-receipt.x,h.z-receipt.z)>2.05)return q;
   q.seen=receipt.id;q.start=receipt.tick;q.heroX=h.x;q.heroZ=h.z;
 }
 const age=s.tick-q.start;
 if(age>=MAPLE_SHOT_END||(calm&&age>ASH)||h.phase==='dodge'||h.phase==='hurt'||h.phase==='dead'||h.phase==='rest'||h.phase==='guard'||
   (h.phase==='walk'&&h.speed>.32)||Math.hypot(h.x-q.heroX,h.z-q.heroZ)>.32){q.start=-1;return q;}
 if(calm){
   if(age<STILL_AT)return q;
   q.weight=1;q.stage='still';q.backY=STILL_BACK_Y;
   q.width=Math.max(still.xSpan/.67,aspect*still.vSpan/.61);
   q.focus.x=still.x;q.focus.y=still.y;q.focus.z=still.z;
   return q;
 }
 if(age<=KEEP_WICK)return q;
 q.weight=smooth((age-KEEP_WICK)/(CATCH-KEEP_WICK));
 const close=smooth((age-26)/10);
 // Keep the established framing through the frame which shows the last
 // actual vine reach ash. The renderer's live player follow has already
 // kept updating below this weight, so easing to zero requires no reset.
 if(age>ASH)q.weight*=1-smooth((age-ASH)/MAPLE_RETURN_TICKS);
 q.stage=age>ASH?'return':age>=36?'vine':'route';
 q.width=mix(Math.max(14,aspect*7.6),Math.max(7.65,aspect*4.6),close);
 const aim=mapleFusePoint(age-.9,q.focus);
 aim.x=mix(aim.x,finish.x,close);aim.y=mix(aim.y+.18,finish.y,close);aim.z=mix(aim.z,finish.z,close);
 return q;
}
