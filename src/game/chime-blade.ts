import { firstChimeContact } from './chime-sweep.ts';
import { ARCHIPELAGO, type WorldSite } from '../islands/world.ts';
import { chimeBody } from '../islands/world-data/chime-layout.ts';
import { ORDINARY_CUT, ordinaryGrip } from './ordinary-geometry.ts';
import type { Feedback, GameState, Pawn } from './contract.ts';

type Point={x:number;y:number;z:number};
export type ChimeBladeContact={site:WorldSite;point:Point;hilt:Point;age:number};
const sites=ARCHIPELAGO['purple-bell'].sites.filter(p=>p.kind==='puzzle'&&(p.order===1||p.order===2||p.order===3));
const instruments=sites.map(site=>({site,...chimeBody(site,site.order as 1|2|3)}));
function playingField(s:GameState){const j=s.journey;return j?.island==='purple-bell'&&j.region==='land'&&j.travel==='foot'&&!j.transition;}
const radius=ORDINARY_CUT.radius;
/** A real raised guard on a nearby, facing ordinary cut, not a lock-on hit.
 * Swing yaw, size and active frames remain unchanged; no lateral adjustment.
 * The visible steel still has to touch a physical bronze face later in the action. */
export function chimeGripLift(s:GameState,h:Pawn){
 if(!playingField(s))return;
 let best=Infinity,aim:typeof instruments[number]|undefined;
 for(const b of instruments){
  const dx=b.x-h.x,dz=b.z-h.z,d=Math.hypot(dx,dz);
  if(d>ORDINARY_CUT.hilt+radius+.35*b.scale||d<.01)continue;
  const dot=(dx*Math.sin(h.attackYaw)+dz*Math.cos(h.attackYaw))/d;
  if(dot<.34)continue;
  const score=(1-dot)+d*.14;if(score<best){best=score;aim=b;}
 }
 if(aim)return Math.max(0,Math.min(.23,aim.rim+.024-h.y-ordinaryGrip(8)));
}
/** Use the finite active cut and moving open metal, never the interaction candidate. */
export function sweepChime(s:GameState,h:Pawn,age:number):ChimeBladeContact|undefined{
 if(!playingField(s)||!h.normalCut||age<ORDINARY_CUT.activeFirst||age>ORDINARY_CUT.activeLast)return;
 const prev=marks.get(h);
 const previous=prev?.epoch===s.epoch&&prev.action===h.actionId&&prev.tick===s.tick-1?prev:undefined;
 const poses=[];
 for(const b of instruments){
  // Broad phase only: actual lip plus the maximum suspended displacement.
  const pad=previous?Math.hypot(previous.x-h.x,previous.z-h.z):0;
  if(Math.hypot(b.x-h.x,b.z-h.z)>ORDINARY_CUT.hilt+radius+.07+.60*b.scale+pad)continue;
  let e:Feedback|undefined,prior:Feedback|undefined;
  for(let i=s.events.length-1;i>=0;i--){const q=s.events[i];
   if(q.epoch!==s.epoch||q.targetId!==b.site.id||(q.kind!=='chime-strike'&&q.kind!=='chime-recall'))continue;
   if(!e){e=q;if(q.tick!==s.tick)break;}else if(q.tick<s.tick){prior=q;break;}
  }
  poses.push({b,e,prior});
 }
 // The renderer reads the same committed pre-motion point, even when a later
 // KCC step moves the child or the rendered frame skips intermediate ticks.
 if(poses.length)marks.set(h,{x:h.x,y:h.y,z:h.z,epoch:s.epoch,tick:s.tick,action:h.actionId});
 return firstChimeContact(h,age,s.tick,poses,s.journey!.equipment.weapon===3,previous);
}

type Mark=Point&{epoch:number;tick:number;action:number};
const marks=new WeakMap<Pawn,Mark>();
export function chimeFrameRoot(s:GameState){const h=s.hero,q=marks.get(h);
 return q?.epoch===s.epoch&&q.tick===s.tick&&q.action===h.actionId?q:undefined;
}
