import type {Feedback,GameState,Pawn} from './contract.ts';
import {foeArmorRaised} from './foe-armor.ts';

/** Facing gates a shield test; it never creates a hit. An ordinary cut still has
 * to meet the submitted shield itself, above its hilt and in front of all covers. */
export function presentsWindShield(s:GameState,h:Pawn,b:Pawn){
 if(b.id!=='wind-guard'||b.look!==b.id||s.journey?.island!=='wind-lantern'||s.journey.region!=='arena'||
    s.journey.encounter!=='field'||b.foeArmor?.material!=='wind-shield'||!foeArmorRaised(b))return false;
 const dx=h.x-b.x,dz=h.z-b.z,d=Math.hypot(dx,dz);
 return d>1e-8 && dx*Math.sin(b.attackYaw)+dz*Math.cos(b.attackYaw)>=d*Math.cos(.95);
}
export function windShieldReceipt(e:Feedback){
 return e.kind==='block'&&e.source==='boss'&&e.target==='hero'&&e.sourceId==='wind-guard'&&
  e.targetId==='hero'&&e.windShieldFace!==undefined&&e.bladeActionId!==undefined&&e.bladeContactAge!==undefined&&!!e.normalCut;
}
/** At impact use the witnessed wrist. Then the real existing wrist/blade
 * keys run back toward their folded starting pose, never forward through the shield. */
export function windShieldRebound(s:GameState,h:Pawn){
 if(h.phase!=='attack'||h.phaseDuration!==24||!h.normalCut||s.journey?.island!=='wind-lantern')return;
 for(let i=s.events.length-1;i>=0;i--){const e=s.events[i],dt=s.tick-e.tick;
  if(dt>24)break;
  if(dt<0||e.epoch!==s.epoch||e.bladeActionId!==h.actionId||!windShieldReceipt(e))continue;
  const at=e.bladeContactAge!,back=Math.min(at,1.35);
  const k=Math.min(1,dt/4),tail=Math.min(1,Math.max(0,(dt-4)/(24-at-4)));
  const age=at-back*(1-(1-k)**2)-(at-back)*tail*tail*(3-2*tail);
  return {age,dt,event:e};
 }
}
type Stroke=(x:number,y:number,xx:number,yy:number,width:number,color:string,alpha:number)=>void;
const sparks=[[.30,.22],[.35,-.04],[.10,.32],[.13,-.25]] as const;
/** Gold paper sparks anchored to the single physical receipt, never a white damage flash. */
export function drawWindShieldSparks(e:Feedback,t:number,stroke:Stroke){
 if(!windShieldReceipt(e))return false;
 if(t<0||t>=9)return true;
 const drift=Math.min(1,(t+.65)/5),fade=Math.min(1,(9-t)/4);
 for(const [x,y] of sparks){const a=.06+.67*drift,b=.60+.49*drift;
  stroke(x*a,y*a,x*b,y*b,.060,'#704320',fade);
  stroke(x*a,y*a,x*b,y*b,.036,'#ffc24a',fade);
  stroke(x*(a+b)/2,y*(a+b)/2,x*b,y*b,.016,'#fff2ac',fade);
 }return true;
}
