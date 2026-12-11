import type {Feedback,GameState,Pawn} from './contract.ts';
import {foeArmorRaised} from './foe-armor.ts';

export const BELL_SKIRT_PUSH_TICKS=16;
export const BELL_SKIRT_BRACE_TICKS=12;
export const BELL_SKIRT_SHUDDER_TICKS=8;

const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth01=(v:number)=>{const x=clamp01(v);return x*x*(3-2*x);};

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
export function bellSkirtBlock(e:Feedback){
 return bellSkirtReceipt(e)||(e.kind==='block'&&e.source==='boss'&&e.target==='hero'&&e.sourceId==='bell-shell'&&e.targetId==='hero');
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
export type BellSkirtReply={
 kind:'push'|'brace';
 push:number;
 brace:number;
 shudder:number;
 side:1|-1;
 age:number;
};
export function bellSkirtBodyReply(s:GameState,b:Pawn):BellSkirtReply|undefined{
 if(!bellSkirtField(s,b))return;
 const intact=(b.foeArmor?.layers??0)>0;
 let zeroKind:'push'|'brace'|undefined;
 for(let i=s.events.length-1;i>=0;i--){
  const e=s.events[i],age=s.tick-e.tick;
  if(age>=BELL_SKIRT_PUSH_TICKS)break;
  if(age<0||e.epoch!==s.epoch)continue;
  const hp=e.health,hit=e.source==='hero'&&e.target==='boss'&&e.targetId===b.id&&!!hp&&hp.owner===b.id&&hp.after<hp.before;
  const blocked=!hit&&intact&&bellSkirtBlock(e)&&e.sourceId===b.id;
  if(!hit&&!blocked)continue;
  const kind:'push'|'brace'=hit?'push':'brace';
  // Contact tick itself stays posed on the surface that accepted it; never leak an older opposite-polarity reply across a fresh contact.
  if(age===0){zeroKind??=kind;continue;}
  if(zeroKind&&zeroKind!==kind)return;
  const yaw=b.phase==='windup'||b.phase==='active'?b.attackYaw:b.yaw;
  const lx=(e.x-b.x)*Math.cos(yaw)-(e.z-b.z)*Math.sin(yaw);
  const side:1|-1=Math.abs(lx)>1e-4?(lx>0?1:-1):(Math.sign(e.x-b.x)>=0?1:-1);
  if(hit){
   const push=Math.min(1,age/3)*(1-smooth01((age-3)/(BELL_SKIRT_PUSH_TICKS-3)));
   if(push<=0)return;
   return {kind:'push',push,brace:0,shudder:0,side,age};
  }
  if(age>=BELL_SKIRT_BRACE_TICKS)return;
  const brace=Math.min(1,age/2)*(1-smooth01((age-2)/(BELL_SKIRT_BRACE_TICKS-2)));
  if(brace<=0)return;
  const shudder=age<=BELL_SKIRT_SHUDDER_TICKS
   ?Math.sin(age*2.15-.7)*Math.exp(-(age-1)*.38)*(1-(age-1)/BELL_SKIRT_SHUDDER_TICKS)
   :0;
  return {kind:'brace',push:0,brace,shudder,side,age};
 }
}
type Stroke=(x:number,y:number,xx:number,yy:number,width:number,color:string,alpha:number)=>void;
export function drawBellSkirtSparks(e:Feedback,age:number,stroke:Stroke){
 if(!bellSkirtReceipt(e))return false;
 if(age<0||age>8)return true;
 const v=Math.min(1,(age+.5)/6),fade=Math.min(1,(9-age)/4);
 for(const [x,y] of [[.29,.25],[.36,.07],[.27,-.21],[.12,.34]] as const){
  const a=.10+.58*v,b=.58+.46*v,m=(a+b)*.5;
  stroke(x*a,y*a,x*b,y*b,.058,'#664d5e',fade);
  stroke(x*a,y*a,x*b,y*b,.028,'#f5ce8f',fade);
  stroke(x*m,y*m,x*b,y*b,.015,'#fff4d2',fade);
 }
 if(age<=4){
  const glint=(1-age/4.5)*fade;
  stroke(-.04,-.13,.09,.15,.034,'#e8be7b',glint);
 }
 return true;
}
