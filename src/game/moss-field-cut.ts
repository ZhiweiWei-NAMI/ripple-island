import {PLAYER_REACH} from './player-reach.ts';
import type {GameState,Pawn,V2} from "./contract.ts";
import {nativeFieldContact,fieldLook} from "../actors/fieldContactCast.ts";
/** The two original waist-high targets at Morning's optional flags. Their travel KCC and the
 * nearly twice as wide boss guide are not sword volumes. This file drives both wrist and contact. */
const RAD=Math.PI/180,STEEL=PLAYER_REACH.ordinary;
const clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v)),mix=(a:number,b:number,k:number)=>a+(b-a)*k;
const smooth=(v:number)=>{const k=clamp(v,0,1);return k*k*(3-2*k)};
const norm=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export const isMossPractice=(s:GameState)=>s.journey?.island==="morning-moss"&&s.journey.region==="arena"&&s.journey.encounter==="field";
const eligible=(b:Pawn|null|undefined):b is Pawn=>!!b&&fieldLook(b)&&b.hp>0&&b.phase!=="dead";
export function startMossCut(s:GameState,hero:Pawn,wish:number):void {
  hero.cutPitch=undefined;
  if(!isMossPractice(s))return;
  let target:Pawn|null=null, heightTarget:Pawn|null=null, score=Infinity, heightScore=Infinity, face=wish;
  for(const b of [s.boss,...(s.adds??[])]){
    if(!eligible(b))continue;
    const dx=b.x-hero.x,dz=b.z-hero.z,d=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),off=Math.abs(norm(yaw-wish));
    // Only soften the eight keyboard headings, never turn around or follow a target mid-swing.
    // A diagonal stroke can sweep a body on its rim. Read its height without snapping the heading.
    if(d<2.10&&off<1.03&&off+.16*d<heightScore){heightScore=off+.16*d;heightTarget=b;}
    if(d>1.88||off>.47)continue;
    const cost=off+.16*d;if(cost<score){score=cost;target=b;face=yaw;}
  }
  hero.attackYaw=target?face:wish;
  const seen=target??heightTarget,dy=seen?seen.y-hero.y:0;
  // A waist cut when closing on a grounded sprout, a higher stroke if it is already airborne.
  // The same extended ordinary steel gets *shorter* in plan view as the blade slopes down.
  hero.cutPitch=clamp(Math.atan2((seen?.look==='moss-hopper'?.60:.53)+dy-.985,.83)/RAD,-30,18);
}
export function fieldGrip(age:number){return .983-.010*smooth((age-7)/4);}
export function fieldPitch(aim:number,age:number){return aim+mix(2,-2,smooth((age-6)/5));}
export function fieldBlade(h:Pawn,age:number){
 const yaw=h.attackYaw+(h.variant?1:-1)*(age-8)*.29,tilt=fieldPitch(h.cutPitch??-26,age)*RAD,ct=Math.cos(tilt);
 return {x:h.x+.26*Math.sin(h.attackYaw),y:h.y+fieldGrip(age),z:h.z+.26*Math.cos(h.attackYaw),dx:Math.sin(yaw)*ct,dy:Math.sin(tilt),dz:Math.cos(yaw)*ct};
}
type Contact={x:number;y:number;z:number;nx:number;nz:number;span:number};
type Pick=Contact&({type:"body";who:Pawn}|{type:"cover";id:string});
export function mossFieldCut(s:GameState,h:Pawn,age:number,targets:readonly(Pawn|null|undefined)[],covers:readonly(V2&{id:string;r:number;h:number})[]):Pick|null {
 const l=fieldBlade(h,age);let first:Pick|null=null;
 const where=(t:number)=>({x:l.x+l.dx*t,y:l.y+l.dy*t,z:l.z+l.dz*t});
 for(const b of targets){if(!eligible(b))continue;
  // The full knife's physical range bounds this query. Ignore actors behind the hilt.
  const dx=b.x-l.x,dz=b.z-l.z,proj=(dx*l.dx+dz*l.dz)/Math.hypot(l.dx,l.dz);
  const across=Math.abs(dx*l.dz-dz*l.dx)/Math.hypot(l.dx,l.dz), y2=l.y+STEEL*l.dy;
  if(proj<=0||proj>STEEL+.65||across>.65||Math.hypot(dx,dz)>STEEL+.65||Math.max(l.y,y2)<b.y-.035||Math.min(l.y,y2)>b.y+1.30)continue;
  const hit=nativeFieldContact(s,b,l,first?.span??STEEL);
  if(hit&&(!first||hit.span<first.span))first={type:'body',who:b,...hit};
 }
 for(const c of covers){const qx=l.x-c.x,qz=l.z-c.z,a=l.dx*l.dx+l.dz*l.dz,b=qx*l.dx+qz*l.dz,det=b*b-a*(qx*qx+qz*qz-c.r*c.r);if(det<0)continue;
  let lo=Math.max(0,(-b-Math.sqrt(det))/a),hi=Math.min(first?.span??STEEL,(-b+Math.sqrt(det))/a);if(Math.abs(l.dy)>.0001){const v=[(-.012-l.y)/l.dy,(c.h+.012-l.y)/l.dy].sort((a,b)=>a-b);lo=Math.max(lo,v[0]);hi=Math.min(hi,v[1]);}else if(l.y>c.h+.012||l.y<-.012)continue;
  if(lo>hi+1e-6)continue;const p=where(lo),n=Math.hypot(p.x-c.x,p.z-c.z)||1;first={type:'cover',id:c.id,...p,span:lo,nx:(p.x-c.x)/n,nz:(p.z-c.z)/n};}
 return first;
}
