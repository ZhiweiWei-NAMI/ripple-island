import {Vector3} from 'three';
import type {Feedback,Pawn} from '../game/contract';
import type {FloorProbe,SkillInk} from './skill-ink';
import {createPaperGroundDisk} from './break-ink.ts';

type Plane={X:Vector3;Y:Vector3;N:Vector3};
const TICKS=20,THIRD=9;
// Presentation only: keep the real spent Maple glyphs legible through a
// multi-tick render gap. The damaging/ground disk still expires on schedule.
const MAPLE_THIRD_HOLD=18,MAPLE_THIRD_END=24;
const MAPLE_SPENT_EDGE='#291827',MAPLE_SPENT_SPINE='#fff4d2';
export const EMBER_IDLE_DECAY_SECONDS=12;
export const EMBER_IDLE_DECAY_TICKS=EMBER_IDLE_DECAY_SECONDS*60;
export const EMBER_EXTINGUISH_FADE_TICKS=30;
export type EmberDecayPhase='empty'|'active'|'extinguishing'|'extinguished';
export interface EmberDecaySnapshot{
 readonly phase:EmberDecayPhase;
 readonly count:number;
 readonly fade:number;
 readonly idleTicks:number;
}
import {EMBER_LEAF as LEAF, EMBER_COLORS as C} from './ember-paper-colors.ts';
const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=(x:number)=>(x=clamp(x),x*x*(3-2*x));
const legitimate=(e:Feedback)=>e.source==='hero'&&Number.isInteger(e.originCutActionId)&&
 (e.emberMark?.via==='ordinary'||e.emberMark?.via==='brazier');

/** A metadata-authorized picture only; the game owns the ledger, heat and hurt.
 * Persistent one/two leaves read only real inventory. Three is an ephemeral
 * view of the genuinely spent mark, not a third charge retained in the diary. */
export function createEmberInk(){
 const disk=createPaperGroundDisk('ember-start',76),V=Array.from({length:32},()=>new Vector3());
 let last:Feedback|null=null, mapleSpentTick:number|null=null;
 let lastCombatTick:number|null=null, trackedCount=0, extinguished=false, rebased=false;
 function mark(e:Feedback){
  if(e.kind==='ember-mark'&&e.target==='hero'&&legitimate(e)&&
    e.emberMark!.count>=1&&e.emberMark!.count<=3){
   const expired=extinguished||(lastCombatTick!==null&&e.tick-lastCombatTick>=EMBER_IDLE_DECAY_TICKS+EMBER_EXTINGUISH_FADE_TICKS);
   last=e;
   lastCombatTick=e.tick;
   if(expired){
    extinguished=false;
    rebased=true;
    trackedCount=1;
   }else if(e.emberMark!.count===3){
    trackedCount=0;
    rebased=false;
   }else{
    trackedCount=rebased?Math.min(2,trackedCount+1):e.emberMark!.count;
   }
  }
 }
 function touchCombat(tick:number){
  if(lastCombatTick!==null&&tick>=lastCombatTick&&!extinguished&&
     tick-lastCombatTick<EMBER_IDLE_DECAY_TICKS){
   lastCombatTick=tick;
  }
 }
 function decayState(label:number,tick:number):EmberDecaySnapshot{
  const raw=label===1||label===2?label:0;
  if(raw===0)return {phase:'empty',count:0,fade:0,idleTicks:0};
  if(lastCombatTick===null)return {phase:'active',count:raw,fade:.97,idleTicks:0};
  const idleTicks=Math.max(0,tick-lastCombatTick);
  const count=trackedCount>0?Math.min(trackedCount,raw):raw;
  if(idleTicks<EMBER_IDLE_DECAY_TICKS){
   return {phase:'active',count,fade:.97,idleTicks};
  }
  const fadeAge=idleTicks-EMBER_IDLE_DECAY_TICKS;
  if(fadeAge<EMBER_EXTINGUISH_FADE_TICKS){
   const fade=.97*(1-ease(fadeAge/EMBER_EXTINGUISH_FADE_TICKS));
   return {phase:'extinguishing',count,fade,idleTicks};
  }
  extinguished=true;
  trackedCount=0;
  return {phase:'extinguished',count:0,fade:0,idleTicks};
 }
 function start(e:Feedback){
  if(e.kind!=='ember-start'||e.target!=='world'||!legitimate(e)||e.emberMark!.count!==3||
     !last||last.emberMark!.count!==3||last.epoch!==e.epoch||last.tick!==e.tick||
     last.originCutActionId!==e.originCutActionId||last.emberMark!.via!==e.emberMark!.via||
     last.emberMark!.targetId!==e.emberMark!.targetId)return;
  disk.begin(e);
  mapleSpentTick=e.tick;
  lastCombatTick=e.tick;
  trackedCount=0;
  extinguished=false;rebased=false;
 }
 function seed(b:SkillInk,center:Vector3,plane:Plane,angle:number,size:number,fade:number,ignite:boolean,spentMaple:boolean){
  const cos=Math.cos(angle)*size,sin=Math.sin(angle)*size,a=V[24],z=V[25],root=V[26],
        A=V[27],B=V[28],D=V[29],E=V[30];
  const point=(out:Vector3,x:number,y:number)=>out.copy(center).addScaledVector(plane.X,x*cos-y*sin).addScaledVector(plane.Y,x*sin+y*cos);
  const cut=spentMaple?1.045:1;
  point(root,0,-.24);
  for(let i=0;i<LEAF.length;i++){
   const [x,y]=LEAF[i],[u,v]=LEAF[(i+1)%LEAF.length];
   point(a,x*cut,y*cut);point(z,u*cut,v*cut);
   b.tri(root,a,z,spentMaple?MAPLE_SPENT_EDGE:C.seedEdge,.97*fade);
   point(a,x*.78,y*.80);point(z,u*.78,v*.80);
   b.tri(root,a,z,i>=8&&i<15?C.seedFold:(ignite?C.seedRidge:C.seedRed),fade);
  }
  // The pale crease never turns a leaf into a nondescript orb. One gold stem
  // per actual seed also gives temporal separation when another one arrives.
  if(spentMaple){
   point(A,-.155,-.70);point(B,.025,.80);point(D,.158,-.40);
   b.tri(A,B,D,MAPLE_SPENT_SPINE,fade*.98,fade*.94,fade);
  }else{
   point(A,-.07,-.67);point(B,.035,.65);point(D,.090,-.39);
   b.tri(A,B,D,C.seedSpine,fade*.97,fade*.80,fade);
  }
  point(A,-.21,-.69);point(B,-.052,-.57);point(D,.055,-1.0);point(E,-.11,-1.28);
  b.quad(A,B,D,E,C.seedStem,fade*.99,fade*.83);
 }
 function seeds(b:SkillInk,h:Pawn,label:number,tick:number,axes:Plane,calm:boolean,redMaple=false){
  const released=disk.event,spentTick=redMaple?mapleSpentTick:released?.tick;
  const age=spentTick==null?-1:tick-spentTick, end=redMaple?MAPLE_THIRD_END:THIRD;
  const spent=label===0&&age>=0&&age<end;
  const decay=spent?null:decayState(label,tick);
  const n=spent?3:decay?decay.count:0;if(!n)return;
  const spentMaple=spent&&redMaple;
  const fresh=last?tick-last.tick:-1,hold=spentMaple?MAPLE_THIRD_HOLD:5;
  const fade=spent?1-ease((age-hold)/(end-hold)):decay!.fade;
  if(fade<=.001)return;
  const decayScale=decay?.phase==='extinguishing'?.72+.28*(fade/.97):1;
  for(let i=0;i<n;i++){
   // Keep the two flanks separate and lift the central third leaf above the
   // hero crown across all islands so no seed ever overlaps the front face.
   const side=i===0?1:i===1?-1:0,
     phase=tick*.083+i*1.91,bob=calm?0:Math.sin(phase)*.046,
     pop=spent?(!calm?.09*ease(age/8):0):fresh>=0&&fresh<10&&i===n-1&&!calm?.085*(1-ease(fresh/10)):0;
   V[31].set(h.x,h.y+1.86+bob,h.z)
     .addScaledVector(axes.X,side*(.66+pop+(spentMaple?.12:0))+(calm?0:Math.sin(phase*.50)*.043))
     // This is a status readout, not hit art: lift it above the silhouette and
     // pull it toward camera only along the sightline. A passing white wing
     // must not erase one of the three earned leaves at the same screen point.
     .addScaledVector(axes.N,1.88);
   if(i===2)V[31].addScaledVector(axes.Y,.43);
   seed(b,V[31],axes,side*.235+(calm?0:Math.sin(phase)*.098),(.203+pop*.40)*decayScale,fade,spent,spentMaple);
  }
 }
 function at(p:Vector3,e:Feedback,a:number,r:number,y:number,sample?:FloorProbe){
  const x=e.x+Math.sin(a)*r,z=e.z+Math.cos(a)*r,h=sample?sample(x,z):e.y-.045;
  if(h===null)return false;p.set(x,h+y,z);return true;
 }
 function wave(b:SkillInk,tick:number,low:boolean,calm:boolean,sample?:FloorProbe,part:'rim'|'flame'|'all'='all'){
  const e=disk.event;if(!e)return;const age=tick-e.tick;if(age<0)return;
  if(age>=TICKS){disk.reset();return;}
  const R=e.radius!,f=1-ease((age-5)/15),draw=disk.count-1;
  if(part!=='flame')for(let i=0;i<draw;i++){
   let r=disk.bound[i];const a=disk.a[i],z=disk.a[i+1];
   if(r<.28||z-a<1e-7)continue;
   const w=(i%5===1?.126:.176+.031*(i%4))*(1-.35*ease(age/19)),shadow=r<R-.004;
   const F=f*(shadow?.80:1);
   if(!at(V[0],e,a,r,.043,sample)||!at(V[1],e,z,r,.043,sample)||
      !at(V[2],e,z,r-w,.049,sample)||!at(V[3],e,a,r-w*.88,.049,sample))continue;
   // The real first frame contains the actual rim in wine red, even while
   // the recessed flame tip is still opening. The interior is never filled.
   b.quad(V[0],V[1],V[2],V[3],i%15<3?C.coal:C.soot,F*.92);
   if(i%3!==2&&at(V[4],e,a,r-w*.23,.050,sample)&&at(V[5],e,z,r-w*.28,.050,sample)&&
      at(V[6],e,z,r-w*.74,.053,sample)&&at(V[7],e,a,r-w*.78,.053,sample)){
    b.quad(V[4],V[5],V[6],V[7],i%13<4?C.verm:C.red,F*.99,F*.85);
   }
  }
  if(part==='rim')return;
  // Uneven wrapped-grain folds around the real disk. The geometry prunes a
  // whole patch if its ground samples disappear into water or behind a rock.
  const step=low?9:7,open=calm?.65:.42+.58*ease((age+1)/5),cool=1-.67*ease((age-6)/14);
  for(let i=2;i<draw;i+=step){
   const a=disk.a[Math.max(0,i-2)],z=disk.a[Math.min(i+3,draw)],m=(a+z)*.5;
   const cap=disk.limit(a,z);
   if(cap<.73)continue;
   const v=.66+.16*((i*7)%6),roof=calm?.12:(.24+.18*v)*open*cool,
     r=cap-.055,base=r-(.23+.07*v),ws=z-a;
   if(!at(V[0],e,a,r,.046,sample)||!at(V[1],e,z,r-.060,.052,sample)||
      !at(V[2],e,m-.16*ws,base,.052,sample)||
      !at(V[3],e,m+.27*ws,r-.128,.056+roof,sample)||
      !at(V[4],e,m+.03*ws,r-.10,.052+.41*roof,sample)||
      !at(V[5],e,m+.26*ws,r-.086,.050,sample))continue;
   // Dark rolled paper back, vermilion outer lip, saffron torn inner face.
   b.quad(V[0],V[2],V[3],V[4],C.coal,f*.97);
   b.quad(V[5],V[4],V[3],V[1],C.red,f*.93);
   b.tri(V[2],V[5],V[3],C.verm,f*.97);
   V[6].lerpVectors(V[2],V[3],.71);V[7].lerpVectors(V[2],V[5],.38);
   b.tri(V[2],V[7],V[6],C.lick,f*.99);
   V[8].lerpVectors(V[2],V[6],.26);V[9].lerpVectors(V[7],V[6],.41);
   b.tri(V[8],V[9],V[6],C.tip,f*.96);
   if(calm||age>=16)continue;
   const lift=.23+ease((age+.4)/12)*(.42+.28*v),rr=r-.37-.12*ease(age/15),
     sm=m-.012*age/6,L=(z-a)*.13,tail=(z-a)*.08,G=f*(1-.54*ease((age-8)/8));
   if(!at(V[0],e,sm-L,rr-.05,.060+lift,sample)||!at(V[1],e,sm+L,rr+.04,.087+lift,sample)||
      !at(V[2],e,sm+tail,rr+.058,.212+lift,sample)||!at(V[3],e,sm-tail,rr,.038+lift,sample))continue;
   b.quad(V[0],V[1],V[2],V[3],C.ash,G);
   V[4].lerpVectors(V[0],V[1],.32);V[5].lerpVectors(V[1],V[2],.66);
   b.tri(V[4],V[5],V[2],C.spark,G*.98);
   V[6].lerpVectors(V[4],V[2],.47);
   b.tri(V[0],V[3],V[6],C.sparkFold,G*.92);
  }
 }
 return {
  mark,
  touchCombat,
  decayState,
  start,
  seeds,
  wave,
  reset(){last=null;mapleSpentTick=null;lastCombatTick=null;trackedCount=0;extinguished=false;rebased=false;disk.reset();},
 };
}
