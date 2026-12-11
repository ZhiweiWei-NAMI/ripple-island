import {Vector3} from 'three';
import type {Feedback,Pawn} from '../game/contract';
import type {FloorProbe,SkillInk} from './skill-ink';
import {createPaperGroundDisk} from './break-ink.ts';
import {EMBER_LEAF as LEAF, EMBER_COLORS as C} from './ember-paper-colors.ts';

type Plane={X:Vector3;Y:Vector3;N:Vector3};
const TICKS=20,THIRD=9;
export const EMBER_IDLE_FADE_START=690,EMBER_IDLE_TICKS=720;
export const EMBER_ORBIT=Object.freeze({
 crownLift:2.22,
 depthBias:1.88,
 radiusBase:.64,
 radiusIgniteBoost:.08,
 tiltRad:.14,
 angularSpeed:.042,
 basePhase:Math.PI/6,
 phaseStep:Math.PI*2/3,
 sizeBase:.203,
 sizeIgnite:.236,
});

const clamp=(x:number,a=0,b=1)=>Math.max(a,Math.min(b,x));
const ease=(x:number)=>(x=clamp(x),x*x*(3-2*x));
const legitimate=(e:Feedback)=>e.source==='hero'&&Number.isInteger(e.originCutActionId)&&
 (e.emberMark?.via==='ordinary'||e.emberMark?.via==='brazier');

/** A metadata-authorized picture only; the game owns the ledger, heat and hurt.
 * Persistent one/two leaves read only real inventory. Three is an ephemeral
 * view of the genuinely spent mark, not a third charge retained in the diary. */
export function createEmberInk(){
 const disk=createPaperGroundDisk('ember-start',76),V=Array.from({length:32},()=>new Vector3());
 let last:Feedback|null=null;
 function mark(e:Feedback){
  if(e.kind==='ember-mark'&&e.target==='hero'&&legitimate(e)&&
    e.emberMark!.count>=1&&e.emberMark!.count<=3)last=e;
 }
 function start(e:Feedback){
  if(e.kind!=='ember-start'||e.target!=='world'||!legitimate(e)||e.emberMark!.count!==3||
     !last||last.emberMark!.count!==3||last.epoch!==e.epoch||last.tick!==e.tick||
     last.originCutActionId!==e.originCutActionId||last.emberMark!.via!==e.emberMark!.via||
     last.emberMark!.targetId!==e.emberMark!.targetId)return;
  disk.begin(e);
 }
 function seed(b:SkillInk,center:Vector3,plane:Plane,angle:number,size:number,fade:number,ignite:boolean){
  const cos=Math.cos(angle)*size,sin=Math.sin(angle)*size,a=V[24],z=V[25],root=V[26],
        A=V[27],B=V[28],D=V[29],E=V[30];
  const point=(out:Vector3,x:number,y:number)=>out.copy(center).addScaledVector(plane.X,x*cos-y*sin).addScaledVector(plane.Y,x*sin+y*cos);
  const rim=ignite?1.12:1.04,bx=ignite?.76:.78,by=ignite?.78:.80;
  point(root,0,-.24);
  for(let i=0;i<LEAF.length;i++){
   const [x,y]=LEAF[i],[u,v]=LEAF[(i+1)%LEAF.length];
   point(a,x*rim,y*rim);point(z,u*rim,v*rim);b.tri(root,a,z,C.seedEdge,(ignite?1:.97)*fade);
   point(a,x*bx,y*by);point(z,u*bx,v*by);
   b.tri(root,a,z,i>=8&&i<15?C.seedFold:(ignite?C.seedRidge:C.seedRed),fade);
  }
  // Bipolar cream-gold spine + incandescent cream-white core so all 3 sparks stay crisp
  // on both deep crimson maple leaves and sunlit amber/sugar boards.
  if(ignite){
   point(A,-.16,-.70);point(B,.02,.84);point(D,.18,-.42);
   b.tri(A,B,D,C.seedSpine,fade,fade*.94,fade);
   point(A,-.06,-.12);point(B,-.48,.26);point(D,-.14,.18);
   b.tri(A,B,D,C.seedSpine,fade*.96);
   point(A,.06,-.12);point(B,.48,.25);point(D,.15,.17);
   b.tri(A,B,D,C.seedSpine,fade*.96);
   point(A,0,-.56);point(B,.15,-.06);point(D,0,.72);point(E,-.15,-.06);
   b.quad(A,B,D,E,C.seedCore,fade,fade*.97);
   point(A,-.06,.34);point(B,0,.92);point(D,.06,.34);
   b.tri(A,B,D,C.seedCore,fade*.98);
  }else{
   point(A,-.08,-.68);point(B,.035,.68);point(D,.10,-.38);
   b.tri(A,B,D,C.seedSpine,fade*.98,fade*.84,fade);
   point(A,-.035,-.34);point(B,.022,.44);point(D,.052,-.20);
   b.tri(A,B,D,C.seedCore,fade*.94,fade*.88,fade*.94);
  }
  point(A,-.21,-.69);point(B,-.052,-.57);point(D,.055,-1.0);point(E,-.11,-1.28);
  b.quad(A,B,D,E,C.seedStem,fade*.99,fade*.83);
 }
 function seeds(b:SkillInk,h:Pawn,label:number,tick:number,axes:Plane,calm:boolean){
  const released=disk.event,age=released?tick-released.tick:-1;
  const spent=label===0&&age>=0&&age<THIRD;
  const n=spent?3:label===1||label===2?label:0;if(!n)return;
  const fresh=last?tick-last.tick:-1;
  if(!spent&&fresh>=EMBER_IDLE_TICKS)return;
  const idleFade=!spent&&fresh>=EMBER_IDLE_FADE_START?1-ease((fresh-EMBER_IDLE_FADE_START)/(EMBER_IDLE_TICKS-EMBER_IDLE_FADE_START)):1;
  const fade=(spent?1-ease((age-5)/(THIRD-5)):.97)*idleFade;
  if(fade<.007)return;
  const sinTilt=Math.sin(EMBER_ORBIT.tiltRad),cosTilt=Math.cos(EMBER_ORBIT.tiltRad);
  const U=V[21].copy(axes.X);
  const Vv=V[22].copy(axes.N).multiplyScalar(cosTilt).addScaledVector(axes.Y,sinTilt);
  const breath=calm?0:Math.sin(tick*.083)*.028;
  const ringCenter=V[20].set(h.x,h.y+EMBER_ORBIT.crownLift+breath,h.z)
    // This is a status readout, not hit art: lift the 120°-spaced crown halo clear above
    // the hero's front face/hat and pull it toward camera only along the sightline.
    .addScaledVector(axes.N,EMBER_ORBIT.depthBias);
  const sharedPop=spent?(!calm?.08*ease(age/8):0):0;
  const ringRadius=EMBER_ORBIT.radiusBase+(spent?EMBER_ORBIT.radiusIgniteBoost:0)+sharedPop;
  const baseTheta=EMBER_ORBIT.basePhase+(calm?0:tick*EMBER_ORBIT.angularSpeed);
  for(let i=0;i<n;i++){
   const theta=baseTheta+i*EMBER_ORBIT.phaseStep;
   const arrivalPop=!spent&&fresh>=0&&fresh<10&&i===n-1&&!calm?.075*(1-ease(fresh/10)):0;
   const r=ringRadius+arrivalPop;
   V[31].copy(ringCenter)
     .addScaledVector(U,Math.cos(theta)*r)
     .addScaledVector(Vv,Math.sin(theta)*r);
   const tilt=-Math.cos(theta)*.12+(calm?0:Math.sin(tick*.083+i*EMBER_ORBIT.phaseStep)*.055);
   const pulse=spent&&!calm?1+.05*Math.sin(age*.95):1;
   const size=((spent?EMBER_ORBIT.sizeIgnite:EMBER_ORBIT.sizeBase)+sharedPop*.35+arrivalPop*.35)*pulse;
   seed(b,V[31],axes,tilt,size,fade,spent);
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
      !(!at(V[6],e,z,r-w*.74,.053,sample)||!at(V[7],e,a,r-w*.78,.053,sample))){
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
 return {mark,start,seeds,wave,reset(){last=null;disk.reset();}};
}
