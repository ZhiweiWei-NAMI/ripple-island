import type {Feedback,GameState,Pawn} from './contract.ts';
import {foeArmorRaised} from './foe-armor.ts';

/** The optional small actor only. This gate permits measuring its original
 * raised sheet; it cannot invent a block or turn the formal boss into this case. */
export function bellSkirtField(s:GameState,b:Pawn){
 return b.id==='bell-shell'&&b.look==='bell-shell'&&s.journey?.island==='purple-bell'&&s.journey.region==='arena'&&s.journey.encounter==='field';
}
export function presentsBellSkirt(s:GameState,h:Pawn,b:Pawn){
 if(!bellSkirtField(s,b)||b.foeArmor?.material!=='bell-skirt'||!foeArmorRaised(b))return false;
 const dx=h.x-b.x,dz=h.z-b.z,d=Math.hypot(dx,dz);
 return d>1e-8&&dx*Math.sin(b.attackYaw)+dz*Math.cos(b.attackYaw)>=d*Math.cos(.95);
}
export function bellSkirtReceipt(e:Feedback){
 return e.kind==='block'&&e.source==='boss'&&e.target==='hero'&&e.sourceId==='bell-shell'&&e.targetId==='hero'&&e.bellSkirtFace!==undefined&&e.bladeActionId!==undefined&&e.bladeContactAge!==undefined&&!!e.normalCut;
}
/** Rewind the same active wrist away from the witnessed skirt, then re-sheath.
 * No extra swing, damage, or movement is introduced by the presentation. */
export function bellSkirtRebound(s:GameState,h:Pawn){
 if(h.phase!=='attack'||h.phaseDuration!==24||!h.normalCut||s.journey?.island!=='purple-bell')return;
 for(let i=s.events.length-1;i>=0;i--){const e=s.events[i],dt=s.tick-e.tick;
  if(dt>24)break;
  if(dt<0||e.epoch!==s.epoch||e.bladeActionId!==h.actionId||!bellSkirtReceipt(e))continue;
  const at=e.bladeContactAge!,back=Math.min(at,1.55),u=Math.min(1,dt/4),v=Math.min(1,Math.max(0,(dt-4)/(24-at-4)));
  return {age:at-back*(1-(1-u)**2)-(at-back)*v*v*(3-2*v),dt,event:e};
 }
}
export function bellSkirtBodyReply(s:GameState,b:Pawn){
 if(!bellSkirtField(s,b))return;
 for(let i=s.events.length-1;i>=0;i--){
  const e=s.events[i],age=s.tick-e.tick;
  if(age>15)break;
  if(age<=0||e.epoch!==s.epoch)continue; // Contact tick itself stays posed on the surface that accepted it.
  const hp=e.health,hit=e.targetId===b.id&&e.bladeActionId!==undefined&&!!hp&&hp.owner===b.id&&hp.after<hp.before;
  if(!hit&&!(bellSkirtReceipt(e)&&e.sourceId===b.id))continue;
  const tail=Math.min(1,age/3)*Math.max(0,1-(age-3)/13);
  return {push:hit?tail:0,brace:hit?0:tail,side:Math.sign(e.x-b.x)||1};
 }
}
type Stroke=(x:number,y:number,xx:number,yy:number,width:number,color:string,alpha:number)=>void;
export function drawBellSkirtSparks(e:Feedback,age:number,stroke:Stroke){
 if(!bellSkirtReceipt(e))return false;
 if(age<0||age>8)return true;
 const v=Math.min(1,(age+.5)/6),fade=Math.min(1,(9-age)/4);
 for(const [x,y] of [[.29,.25],[.36,.07],[.27,-.21],[.12,.34]]){
  const a=.12+.58*v,b=.58+.44*v;stroke(x*a,y*a,x*b,y*b,.057,'#664d5e',fade);
  stroke(x*a,y*a,x*b,y*b,.025,'#f5ce8f',fade);
 }
 return true;
}
