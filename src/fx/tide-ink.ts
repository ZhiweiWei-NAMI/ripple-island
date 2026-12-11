import {Vector3,type OrthographicCamera} from 'three';
import {RULE,type Feedback,type GameState,type Pawn} from '../game/contract.ts';
import {roomInfo} from '../islands/world.ts';
import type {SkillInk} from './skill-ink.ts';

export const TIDE_EDGE_LIGHT=.72;
export const TIDE_OPEN_PULSE_TICKS=5;
export const TIDE_RIM_COLORS={
 prismCyan:'#b8f4ff',
 moonWhite:'#f4feff',
 prismGold:'#fff3c4',
} as const;
export interface TidePrismRimProfile{
 openPulse:number;
 fresnel:number;
 outerRimAlpha:number;
 rimColor:string;
 sheenPeak:number;
 sheenColor:string;
}
const INK={deep:'#143f62',ocean:'#238cb3',fold:'#4389ad',ice:'#a3ecff',sheen:'#e5faff',
           goldShadow:'#79542c',gold:'#ffc251',goldFoam:'#fff1a1',
           brine:'#075a85',surge:'#35cdf1',foam:'#dcfcff',crash:'#ffca67',crashFoam:'#fff6bd',
           load:'#738991'} as const;
const OUTLINE=[
 [0,.56],[.31,.45],[.515,.20],[.49,-.145],[.275,-.392],[0,-.475],
 [-.275,-.392],[-.49,-.145],[-.515,.20],[-.31,.45],
] as const;
const SHEET=[INK.ocean,INK.ice,INK.ocean,INK.fold,INK.ocean,INK.fold,INK.ocean,INK.fold,INK.ice,INK.ocean] as const;
const KICK=[2.05,1.20,.40,-.64,-.24,.14] as const;
type P=Readonly<{x:number;y:number;z:number}>;
type Guard=Pick<Pawn,'phase'|'phaseT'|'hp'>;
const cl=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(x:number)=>(x=cl(x),x*x*(3-2*x));

export function tideReady(h:Guard,learned:boolean){
 return learned&&h.hp>0&&h.phase==='guard'&&h.phaseT>=0&&h.phaseT<RULE.parry;
}
export function isTideDarkDungeon(s:Pick<GameState,'journey'|'hero'>):boolean{
 const j=s.journey;
 if(!j)return false;
 if(j.region==='arena')return j.island==='purple-bell';
 if(j.region==='land')return !!roomInfo(j.island,s.hero).dungeon;
 return false;
}
export function tidePrismRimProfile(phaseT:number,optical:number,darkDungeon=false,calm=false):TidePrismRimProfile{
 const opt=cl(optical);
 const openPulse=!calm&&phaseT>=0&&phaseT<TIDE_OPEN_PULSE_TICKS
  ?1-ease(phaseT/TIDE_OPEN_PULSE_TICKS)
  :0;
 const floor=darkDungeon?.56:.38;
 const peak=darkDungeon?.92:TIDE_EDGE_LIGHT;
 const baseFresnel=floor+(peak-floor)*opt*opt;
 const fresnel=Math.min(.98,baseFresnel+openPulse*(darkDungeon?.22:.24));
 const steadyRim=(darkDungeon?.74:.54)+(darkDungeon?.20:.24)*opt*opt;
 const outerRimAlpha=Math.min(1,steadyRim+openPulse*.22);
 const rimColor=openPulse>.35||darkDungeon||opt>.55
  ?TIDE_RIM_COLORS.moonWhite
  :TIDE_RIM_COLORS.prismCyan;
 const sheenPeak=Math.min(.96,(darkDungeon?.78:.62)+openPulse*.28);
 const sheenColor=openPulse>.45?TIDE_RIM_COLORS.prismGold:INK.sheen;
 return {openPulse,fresnel,outerRimAlpha,rimColor,sheenPeak,sheenColor};
}
export function isTideParry(e:Feedback){
 return e.kind==='tide-parry'&&e.source==='hero'&&e.target==='boss';
}
export function tideReflect(events:readonly Feedback[],contact:Feedback){
 for(let i=events.length-1;i>=0;i--){
  const e=events[i];if(e.tick<contact.tick)break;
  if(e.tick===contact.tick&&e.epoch===contact.epoch&&e.kind==='reflect'&&e.source==='hero'&&e.target==='boss'&&
     Math.abs(e.x-contact.x)<.001&&Math.abs(e.y-contact.y)<.001&&Math.abs(e.z-contact.z)<.001&&
     (!e.targetId||!contact.targetId||e.targetId===contact.targetId))return e;
 }
 return null;
}

/** Cinematic displacement only. Loop rebuilds its camera each frame. Drift never enters
 * the chase target or simulation. Apply before projection so projected labels move with
 * the world; no CSS transform, postpass, shake timer, control movement, or stacking. */
export function shiftTideCamera(cam:OrthographicCamera,s:GameState,metersPerPixel:number,calm:boolean){
 if(calm||s.paused||!s.playing||s.mode!=='arena'||!s.journey?.skills.includes('tide')||!s.events.length)return;
 for(let i=s.events.length-1;i>=0;i--){
  const e=s.events[i],age=s.tick-e.tick;
  if(age>=KICK.length)break;
  if(age<0||e.epoch!==s.epoch||!isTideParry(e))continue;
  const m=metersPerPixel*KICK[age];
  // Stable side for a perpendicular catch rather than amplifying hand jitter.
  cam.translateX(e.nx<0?-m:m);
  cam.translateY(-.26*Math.abs(m));
  return;
 }
}

/** Both panes use the one existing, depth-tested ink stream. No per-frame allocations,
 * new draw passes, ground paint, collision tests or reflected projectile duplicates. */
export function createTideInk(){
 const n=OUTLINE.length,points=(count:number)=>Array.from({length:count},()=>new Vector3());
 const rim=points(n),bevel=points(n),silk=points(n),goldIn=points(n),goldOut=points(n);
 const cusp=new Vector3(),side=new Vector3(),normal=new Vector3(),A=new Vector3(),B=new Vector3(),C=new Vector3();
 const V=points(12);
 let ox=0,oy=0,oz=0,fx=0,fz=1,sx=1,sz=0;
 const map=(o:Vector3,x:number,y:number,z:number)=>o.set(ox+x*sx+z*fx,oy+y,oz+x*sz+z*fz);

 function shield(b:SkillInk,h:Pawn,eye:P,calm:boolean,load:Feedback|null,loadAge:number,darkDungeon=false){
  if(h.phase!=='guard'||h.hp<=0||h.stamina<=0)return;
  // The closed sheet is visible from the first true guard tick. A small unfolding
  // along the real facing, not a scaling flash or a full-circle floor marker.
  const open=calm?1:.88+.12*ease(h.phaseT/2.8),ready=tideReady(h,true);
  ox=h.x;oy=h.y+.86;oz=h.z;fx=Math.sin(h.yaw);fz=Math.cos(h.yaw);sx=fz;sz=-fx;
  const lx=load?load.x-h.x:0,lz=load?load.z-h.z:0,ff=lx*fx+lz*fz,ss=lx*sx+lz*sz;
  const press=load&&ff>.06&&ff<.64&&Math.abs(ss)<.40&&Math.hypot(lx,lz)<.67
    ?ease((loadAge+1.35)/2.8)*(1-ease((loadAge-3.5)/5.5)):0;
  // Crease both lips into the near side of the upright sheet. An almost
  // edge-on camera must still read a plate and a ring, not a one-pixel gold
  // sliver. The grip/front center does not turn; only the two free paper wings.
  const face=eye.x*fx+eye.z*fz, flank=eye.x*sx+eye.z*sz;
  const foldNear=(flank<0?-1:1)*(face<-.02?-1:1)*.73*(1-ease(Math.abs(face)/.65));
  map(cusp,0,.075,.735);
  for(let i=0;i<n;i++){
   const [x,y]=OUTLINE[i],xx=x*open,yy=y*open,z=.474+y*.128-.12*Math.abs(x);
   // This is dark, contact-loaded paper, not a flash. Foot-height Bell catches
   // draw back the local lower panel around the real intercepted wave only.
   const w=y<-.13&&load?press*(1-ease(Math.abs(xx-ss)/.38))*.70:0;
   const height=yy+(load?(load.y-oy-yy)*w:0),d=z+(ff-z)*w;
   const wz=foldNear*(1-w);
   map(rim[i],xx,height,Math.max(.10,d+xx*wz));
   map(bevel[i],xx*.922,height*.922,Math.max(.12,d+.025+xx*.92*wz));
   map(silk[i],xx*.79,height*.79,Math.max(.14,d+.060+xx*.79*wz));
   if(ready){
    map(goldIn[i],xx*1.071,yy*1.071,Math.max(.10,z+.07+xx*1.071*foldNear));
    map(goldOut[i],xx*1.234,yy*1.225,Math.max(.10,z+.092+xx*1.234*foldNear));
   }
  }
  for(let i=0;i<n;i++){
   const k=(i+1)%n;
   side.subVectors(silk[k],cusp);normal.subVectors(silk[i],cusp).cross(side).normalize();
   const optical=1-Math.min(1,Math.abs(normal.dot(eye)));
   // Self-lit view-dependent Fresnel seam + crisp outer prism rim reflection.
   // Stays sharply legible on bright sunlit sand and in dark purple-bell dungeons.
   const rimProfile=tidePrismRimProfile(h.phaseT,optical,darkDungeon,calm);
   b.tri(cusp,silk[i],silk[k],SHEET[i],.31,.44,.36);
   b.quad(silk[i],bevel[i],bevel[k],silk[k],INK.fold,.56);
   b.quad(bevel[i],rim[i],rim[k],bevel[k],INK.deep,darkDungeon?.88:.94);
   A.lerpVectors(rim[i],bevel[i],.40);B.lerpVectors(rim[k],bevel[k],.40);
   b.quad(bevel[i],A,B,bevel[k],INK.ice,rimProfile.fresnel,rimProfile.fresnel*.83);
   V[3].lerpVectors(rim[i],bevel[i],.18);V[4].lerpVectors(rim[k],bevel[k],.18);
   b.quad(rim[i],V[3],V[4],rim[k],rimProfile.rimColor,rimProfile.outerRimAlpha,rimProfile.outerRimAlpha*.88);
   if(rimProfile.openPulse>.02&&i%2===0){
    V[5].lerpVectors(rim[i],rim[k],.58);
    b.tri(bevel[i],rim[i],V[5],rimProfile.sheenColor,.34*rimProfile.openPulse,.94*rimProfile.openPulse,.52*rimProfile.openPulse);
   }
   if(i===1||i===8||i===5||i===4){
    C.lerpVectors(cusp,silk[k],.70);
    b.tri(cusp,bevel[i],C,rimProfile.sheenColor,.28+.14*rimProfile.openPulse,rimProfile.sheenPeak,.25+.10*rimProfile.openPulse);
   }
   if(!ready)continue;
   // A separated gold wave-crest, on the inclined paper rim (never a damage disk).
   // Every piece disappears immediately when actual guard age is >= RULE.parry.
   A.lerpVectors(goldOut[i],goldOut[k],.095);
   B.lerpVectors(goldOut[k],goldOut[i],.075);
   C.lerpVectors(goldIn[k],goldIn[i],.075);
   b.quad(goldIn[i],A,B,C,INK.goldShadow,.90);
   V[0].lerpVectors(A,goldIn[i],.21);V[1].lerpVectors(B,C,.16);
   b.quad(goldIn[i],V[0],V[1],C,INK.gold,.94,.84);
   if(i%2===0){
    V[2].lerpVectors(A,B,.60);
    b.tri(V[0],V[2],C,INK.goldFoam,.96,.92,.47);
   }
  }
  if(!press)return;
  // A small, soaked-fold load on the existing sheet; no particles, water pillar
  // or bright gold are emitted by a normal block.
  A.copy(cusp);A.y-=.26;A.x-=fx*.095;A.z-=fz*.095;
  b.tri(A,silk[4],silk[6],INK.load,.40*press,.72*press,.72*press);
 }
 function counter(b:SkillInk,e:Feedback,paired:Feedback|null,age:number,calm:boolean){
  if(age<0||age>=12||!isTideParry(e))return;
  ox=e.x;oy=e.y;oz=e.z;
  // Use the genuinely returned velocity for flight catches, the reversed
  // incident direction of the existing physical contact for melee.
  const x=paired?.nx??-e.nx,z=paired?.nz??-e.nz,d=Math.hypot(x,z);
  fx=d>.001?x/d:0;fz=d>.001?z/d:1;sx=fz;sz=-fx;
  const travel=calm?.62:ease((age+.95)/4.4),f=1-ease((age-2)/10);
  const hf=.53+.54*travel,reach=.41+.45*travel;
  for(let s=-1;s<=1;s+=2){
   // Front and reverse surfaces fold from the exact world contact, vertical
   // even on a low bronze hit; the plume is an after-splash, never re-collides.
   map(V[0],s*.051,0,0);map(V[1],s*.236,hf*.472,reach*.30);
   map(V[2],s*(.145+.126*travel),hf*(s<0?.86:1),reach*(s<0?.666:.86));map(V[3],s*.081,hf*.48,reach*(s<0?.89:.71));
   map(V[4],0,hf*.22,reach*.21);map(V[5],s*.14,hf*.54,reach*.40);
   map(V[6],s*.105,hf*.82,reach*.75);map(V[7],s*.040,hf*.56,reach*.54);
   b.quad(V[0],V[1],V[2],V[3],INK.brine,.91*f,.76*f);
   b.quad(V[0],V[4],V[5],V[1],INK.surge,.90*f,.79*f);
   b.tri(V[4],V[5],V[6],INK.surge,.83*f,.96*f,.50*f);
   b.tri(V[4],V[6],V[7],INK.foam,.89*f,.86*f,.15*f);

   // Split into thin ivory foam above the caught projectile. Reduced-motion
   // keeps a fixed two-fold white mark and gold contact; no orbiting fragments.
   const gold=1-ease((age-2)/6),g=.10+.10*travel;
   if(gold>.02){
    map(V[8],s*.088,.018,.01);map(V[9],s*(g+.18),.082+.075*travel,.15);
    map(V[10],s*(g+.12),.240+.10*travel,.285);map(V[11],s*(g+.023),.109,.165);
    b.quad(V[8],V[9],V[10],V[11],INK.crash,.96*gold,.68*gold);
    b.tri(V[8],V[10],V[11],INK.crashFoam,.98*gold,.81*gold,.67*gold);
   }
   if(!calm&&age>=1&&age<9){
    map(V[8],s*(.27+.056*age),hf*.74+age*.024,reach*.62);
    map(V[9],s*(.36+.061*age),hf*.78+age*.026,reach*.68);
    map(V[10],s*(.30+.054*age),hf*.63+age*.024,reach*.69);
    b.tri(V[8],V[9],V[10],INK.foam,.82*f,.28*f,.66*f);
   }
  }
 }
 return {shield,counter};
}
