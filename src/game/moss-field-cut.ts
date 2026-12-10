import type {GameState,Pawn,V2} from './contract.ts';
import {nativeFieldContact,fieldLook,usesNativeMossFit} from '../actors/fieldContactCast.ts';
import {ordinarySteel,ordinaryInFront,bladeBlock,ORDINARY_CUT,type SteelRay,type SteelCover,type SteelContact} from './ordinary-geometry.ts';
/** The two original waist-high targets at Morning's optional flags use their poses, never the prototype boss body. */
const RAD=Math.PI/180,STEEL=ORDINARY_CUT.radius,clamp=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v)),mix=(a:number,b:number,k:number)=>a+(b-a)*k;
const smooth=(v:number)=>{const k=clamp(v,0,1);return k*k*(3-2*k);};
const norm=(v:number)=>Math.atan2(Math.sin(v),Math.cos(v));
export const isMossPractice=(s:GameState)=>s.journey?.island==='morning-moss'&&s.journey.region==='arena'&&s.journey.encounter==='field';
const eligible=(b:Pawn|null|undefined):b is Pawn=>!!b&&fieldLook(b)&&b.hp>0&&b.phase!=='dead';
export function startMossCut(s:GameState,hero:Pawn,wish:number):void {
 hero.cutPitch=undefined;if(!isMossPractice(s))return;
 let target:Pawn|null=null,heightTarget:Pawn|null=null,score=Infinity,heightScore=Infinity,face=wish;
 for(const b of [s.boss,...(s.adds??[])]){
  if(!eligible(b))continue;const dx=b.x-hero.x,dz=b.z-hero.z,d=Math.hypot(dx,dz),yaw=Math.atan2(dx,dz),off=Math.abs(norm(yaw-wish));
  // These only guide the eight pad headings at commitment. They cannot exclude any body from the arc.
  if(d<2.10&&off<1.03&&off+.16*d<heightScore){heightScore=off+.16*d;heightTarget=b;}
  if(d>1.88||off>.47)continue;const cost=off+.16*d;if(cost<score){score=cost;target=b;face=yaw;}
 }
 hero.attackYaw=target?face:wish;
 const seen=target??heightTarget,dy=seen?seen.y-hero.y:0;
 hero.cutPitch=clamp(Math.atan2((seen?.look==='moss-hopper'?.60:.53)+dy-.985,.83)/RAD,-30,18);
}
export const fieldGrip=(age:number)=>.983-.010*smooth((age-7)/4);
export const fieldPitch=(aim:number,age:number)=>aim+mix(2,-2,smooth((age-6)/5));
export function fieldBlade(h:Pawn,age:number){return ordinarySteel(h,age,fieldGrip(age),fieldPitch(h.cutPitch??-26,age),true);}
export function nativeMossBodyCut(s:GameState,h:Pawn,l:SteelRay,b:Pawn,limit:number):SteelContact|null {
 if(!eligible(b)||!ordinaryInFront(h,b))return null;
 const ll=Math.hypot(l.dx,l.dz),dx=b.x-l.x,dz=b.z-l.z,proj=(dx*l.dx+dz*l.dz)/ll,across=Math.abs(dx*l.dz-dz*l.dx)/ll,y2=l.y+limit*l.dy;
 if((proj<=0||proj>limit+.65||across>.65||Math.hypot(dx,dz)>limit+.65||Math.max(l.y,y2)<b.y-.035||Math.min(l.y,y2)>b.y+1.30)&&usesNativeMossFit(s,b))return null;
 const hit=nativeFieldContact(s,b,l,limit);return hit&&hit.span<limit?hit:null;
}
export function mossFieldCut(s:GameState,h:Pawn,age:number,targets:readonly(Pawn|null|undefined)[],covers:readonly SteelCover[]){
 const l=fieldBlade(h,age),cover=bladeBlock(l,covers,.012),limit=cover?.hit.span??STEEL;
 let best:({type:'body';who:Pawn}&SteelContact)|null=null;
 for(const b of targets){if(!b)continue;const hit=nativeMossBodyCut(s,h,l,b,best?.span??limit);if(hit)best={type:'body',who:b,...hit};}
 return best??(cover?{type:'cover' as const,id:cover.id,...cover.hit}:null);
}
