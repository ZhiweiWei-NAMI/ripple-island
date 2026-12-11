import {Vector3} from 'three';
import {heroDodgeInvulnerable,RULE,type Pawn} from '../game/contract.ts';
import type {SkillInk} from './skill-ink.ts';

export const DODGE_IFRAME_COLORS={
 ghostBody:'#c9f1f5',
 ghostRim:'#f3feff',
 slipArc:'#8de0ec',
} as const;

export interface DodgeIframeVisualState{
 active:boolean;
 progress:number;
 opacity:number;
 ghostOffset:number;
}

type P=Readonly<{x:number;y:number;z:number}>;
const cl=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(x:number)=>(x=cl(x),x*x*(3-2*x));

/** Pure visual telemetry for the hero's active dodge i-frame window.
 * Strictly active on [RULE.iframeFirst, RULE.iframeLast] while hp > 0, and
 * immediately drops to active=false / opacity=0 on the first vulnerable frame. */
export function dodgeIframeVisual(h:Pick<Pawn,'phase'|'phaseT'|'hp'>,calm=false):DodgeIframeVisualState{
 if(!heroDodgeInvulnerable(h)){
  return {active:false,progress:0,opacity:0,ghostOffset:0};
 }
 const span=Math.max(1,RULE.iframeLast-RULE.iframeFirst);
 const progress=cl((h.phaseT-RULE.iframeFirst)/span);
 const fadeOut=1-ease((progress-.72)/.28);
 const opacity=calm?.62:.34+.54*fadeOut;
 const ghostOffset=calm?.18:.18+.28*ease(progress);
 return {active:true,progress,opacity,ghostOffset};
}

/** Zero-allocation paper-cut translucent afterimage and slip-rim emitted into the
 * unlit FieldFX ink stream strictly during the dodge i-frame window. */
export function createDodgeIframeInk(){
 const pts=Array.from({length:12},()=>new Vector3());
 let ox=0,oy=0,oz=0,fx=0,fz=1,sx=1,sz=0;
 const map=(o:Vector3,side:number,up:number,fwd:number)=>o.set(ox+side*sx+fwd*fx,oy+up,oz+side*sz+fwd*fz);

 function draw(b:SkillInk,h:Pawn,eye:P,calm:boolean){
  const vis=dodgeIframeVisual(h,calm);
  if(!vis.active)return;
  ox=h.x;oy=h.y;oz=h.z;
  fx=Math.sin(h.yaw);fz=Math.cos(h.yaw);sx=fz;sz=-fx;
  const eyeBias=eye.x*sx+eye.z*sz<0?-1:1;
  const trailCount=calm?1:2;
  for(let k=0;k<trailCount;k++){
   const back=-vis.ghostOffset*(k===0?1:1.65);
   const a=vis.opacity*(k===0?1:.52);
   const lift=.05+.04*k;
   // Translucent folded paper-cut silhouette trailing behind the rolling hero
   map(pts[0],0,1.08+lift,back+.06);
   map(pts[1],.25,.80+lift,back-.03);
   map(pts[2],.18,.22+lift,back-.08);
   map(pts[3],-.18,.22+lift,back-.08);
   map(pts[4],-.25,.80+lift,back-.03);
   b.tri(pts[0],pts[1],pts[4],DODGE_IFRAME_COLORS.ghostBody,a*.58,a*.42,a*.42);
   b.quad(pts[1],pts[2],pts[3],pts[4],DODGE_IFRAME_COLORS.ghostBody,a*.46,a*.24);

   // Crisp self-lit moon-white outer slip-rim so the i-frame window reads clearly
   // against both sunlit terrain and dark dungeon floors.
   map(pts[5],eyeBias*.28,.82+lift,back-.01);
   map(pts[6],eyeBias*.21,.22+lift,back-.06);
   map(pts[7],eyeBias*.33,.78+lift,back-.04);
   map(pts[8],eyeBias*.25,.24+lift,back-.09);
   b.quad(pts[5],pts[7],pts[8],pts[6],DODGE_IFRAME_COLORS.ghostRim,a*.92,a*.72);
  }
  // Subtle forward slip-arc around the hero's mid-body while invulnerable
  map(pts[9],-.30,.58,.14);
  map(pts[10],0,.74,.24);
  map(pts[11],.30,.58,.14);
  b.tri(pts[9],pts[10],pts[11],DODGE_IFRAME_COLORS.slipArc,vis.opacity*.24,vis.opacity*.78,vis.opacity*.24);
 }

 return {draw};
}
