import {Vector3} from 'three';
import {WORLD,type Feedback,type Pawn} from '../game/contract.ts';
import {clearReach} from '../game/player-reach.ts';
import type {FloorProbe,SkillInk} from './skill-ink.ts';
import type {HeldBreak} from './break-charge.ts';

const TAU=2*Math.PI,EPS=2e-6;
export const HEAVY_RIPPLE_TICKS=18;
export const HEAVY_RIPPLE_EVENT_Y_OFFSET=.045;
export const HEAVY_RIPPLE_LIFT_MIN=.03;
export const HEAVY_RIPPLE_LIFT_MAX=.05;
export const HEAVY_RIPPLE_OUTER_LIFT=.035;
export const HEAVY_RIPPLE_CREST_LIFT=.043;

const COLORS={coal:'#69443b',orange:'#e48030',edge:'#ffc46e',fibre:'#ffdea3',brass:'#aa6a41',latch:'#fff3c5',
 sign:'#d8ae66',seam:'#743b49',outerInk:'#442633',outerCrest:'#ffe4a8',rim:'#f8b46b',flint:'#af714f',tear:'#f0bc79',
 soot:'#634854',slab:'#99674b',shard:'#dea471',shardEdge:'#ffe0a4'} as const;
const cl=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease=(v:number)=>(v=cl(v),v*v*(3-2*v));
const wrap=(v:number)=>((v%TAU)+TAU)%TAU;
const covers=WORLD.arena.covers;
type P=Readonly<{x:number;y:number;z:number}>;
type Occlusion={a:number;h:number;mask:number};
type Plane={X:Vector3;Y:Vector3;N:Vector3};
const points=(n:number)=>Array.from({length:n},()=>new Vector3());

/** Reads the exact real damage/break radius from a confirmed heavy-impact event.
 * Never invents a fallback decorative radius when the event is invalid or incomplete. */
export function resolveHeavyRippleRadius(e:Feedback|null|undefined):number|null{
 if(!e||e.kind!=='heavy-impact'||e.source!=='hero'||e.target!=='world'||
   !Number.isFinite(e.radius)||!e.radius||e.radius<=.03||(e.halfAngle??0)<Math.PI-1e-8)return null;
 return e.radius;
}

/** Samples the ground-hugging ripple vertex at (angle, radius), keeping lift strictly
 * within [+0.03m, +0.05m] above the real sampled surface and dropping off-ledge points. */
export function sampleHeavyRippleFloor(
 e:Feedback,
 angle:number,
 radius:number,
 lift:number,
 height?:FloorProbe,
):{x:number;y:number;z:number}|null{
 const x=e.x+Math.sin(angle)*radius,z=e.z+Math.cos(angle)*radius;
 const baseY=height?height(x,z):e.y-HEAVY_RIPPLE_EVENT_Y_OFFSET;
 if(baseY===null||!Number.isFinite(baseY))return null;
 return {x,y:baseY+cl(lift,HEAVY_RIPPLE_LIFT_MIN,HEAVY_RIPPLE_LIFT_MAX),z};
}

/** Shared real near-face ray contract, clipped conservatively over each
 * submitted angular facet, not just its endpoints. */
export function createPaperGroundDisk(kind:'heavy-impact'|'ember-start',cap=128){
 let event:Feedback|null=null,count=0,shadowN=0,r=0,solidOrigin=false;
 const max=cap+1+4*covers.length;
 const a=new Float64Array(max),xs=new Float64Array(max),zs=new Float64Array(max),
       bound=new Float64Array(max);
 const guard:Occlusion[]=covers.map(()=>({a:0,h:0,mask:0}));
 const insert=(t:number)=>{
  t=wrap(t);if(t<EPS*.1||t>TAU-EPS*.1)return;
  let i=0;while(i<count&&a[i]<t-EPS*.05)i++;
  if(i<count&&Math.abs(a[i]-t)<EPS*.05)return;
  for(let j=count;j>i;j--)a[j]=a[j-1];a[i]=t;count++;
 };
 function limit(lo:number,hi:number){
  if(solidOrigin||!event)return 0;let out=r;
  for(let i=0;i<shadowN;i++){
   const g=guard[i];
   for(let k=-1;k<=1;k++){
    const c=g.a+k*TAU,L=c-g.h,H=c+g.h;
    if(hi<L-EPS*.5||lo>H+EPS*.5)continue;
    const ang=cl(cl(c,lo,hi),L+EPS*.001,H-EPS*.001);
    out=Math.min(out,clearReach(event,Math.sin(ang),Math.cos(ang),r,g.mask));
   }
  }
  return out<r?Math.max(0,out-.002):r;
 }
 function begin(e:Feedback){
  if(e.kind!==kind||e.source!=='hero'||e.target!=='world'||
    !Number.isFinite(e.radius)||!e.radius||e.radius<=.03||(e.halfAngle??0)<Math.PI-1e-8)return;
  event=e;r=e.radius;shadowN=0;solidOrigin=false;
  for(let i=0;i<covers.length;i++){
   if(!((e.skillCoverMask??0)&(1<<i)))continue;
   const q=covers[i],x=q.x-e.x,z=q.z-e.z,d=Math.hypot(x,z);
   if(d<=q.r){solidOrigin=true;break;}
   if(d-q.r>=r)continue;
   const v=guard[shadowN++];v.a=wrap(Math.atan2(x,z));v.h=Math.asin(q.r/d);v.mask=1<<i;
  }
  count=cap+1;for(let i=0;i<count;i++)a[i]=i/cap*TAU;
  if(!solidOrigin)for(let i=0;i<shadowN;i++){
   const v=guard[i];insert(v.a-v.h-EPS);insert(v.a+v.h+EPS);
  }
  for(let i=0;i<count;i++){
   xs[i]=Math.sin(a[i]);zs[i]=Math.cos(a[i]);
   if(i>0)bound[i-1]=limit(a[i-1],a[i]);
  }
 }
 return {begin,reset(){event=null},limit,a,xs,zs,bound,get count(){return count},get event(){return event}};
}

export const createBreakDisk=()=>createPaperGroundDisk('heavy-impact');

/** One ready/impact drawing recipe using the existing depth-tested ink buffer.
 * Keep flying pieces on the real visible side of a cover. No physics emitter or
 * ground pre-hit area in this class; the passing weapon and floor remain visible. */
export function createBreakInk(){
 const clip=createBreakDisk(),V=points(16);
 const place=(q:Vector3,source:P,atan:number,radius:number,y:number)=>q.set(source.x+Math.sin(atan)*radius,source.y+y,source.z+Math.cos(atan)*radius);
 function charge(b:SkillInk,h:Pawn,c:HeldBreak|null,age:number,axes:Plane,low:boolean,calm:boolean){
  // Short, ordinary taps have no charge decoration, beat, or signature latch.
  if((!c||c.heldTicks<5)&&age<0)return;
  const p=c?cl(c.heldTicks/Math.max(1,c.readyTicks)):0,power=ease((p-.16)/.8);
  const ready=age>=0;
  if(p>.16&&(!ready||age<6)){
   const n=low||calm?4:6,fold=ready?.76+.24*ease(age/6):power;
   for(let i=0;i<n;i++){
    const side=i%2?1:-1,az=h.yaw+i/n*TAU+(calm?.19:fold*.77),rr=1.11-.41*fold;
    const level=.45+.20*(i%3)+.19*fold,tail=.44+.14*power;
    const ink=(ready?(1-ease((age-1)/6)):.45+.53*power)*(calm?.86:1);
    place(V[0],h,az-.10*side,rr+tail,level-.19);
    place(V[1],h,az+.13*side,rr+.19,level+.033);
    place(V[2],h,az+.49*side,rr-.099,level+.24);
    place(V[3],h,az+.56*side,Math.max(.15,rr-.40),level+.28);
    place(V[4],h,az+.18*side,rr+.025,level-.018);
    place(V[5],h,az+.38*side,rr-.144,level+.029);
    // Unfold on the visible face of the courier rather than hiding the whole
    // ribbon behind the planar body. Position still follows the actual hero.
    for(let j=0;j<6;j++)V[j].addScaledVector(axes.N,.21);
    b.tri(V[0],V[1],V[4],COLORS.coal,ink*.71,ink,ink);
    b.quad(V[1],V[4],V[5],V[2],COLORS.orange,ink*.92,ink*.89);
    b.tri(V[2],V[5],V[3],COLORS.edge,ink,ink*.76,ink);
    V[6].lerpVectors(V[4],V[2],.48);
    b.tri(V[1],V[6],V[3],COLORS.fibre,ink*.64,ink*.84,ink*.94);
   }
  }
  if(!ready||age>=7)return;
  const shock=calm?.47:.47+.18*ease((age+.3)/4),fade=calm?.84*(1-ease((age-3)/4)):1-ease((age-.7)/6.3);
  const primary=calm?COLORS.edge:COLORS.latch,nt=calm?4:6;
  // The latch opens once on the real ready pose. Never turn the courier mask,
  // wash the whole screen, or paint ranges that haven't landed yet.
  const anchor=V[15].set(h.x+Math.sin(h.yaw)*.24,h.y+1.13,h.z+Math.cos(h.yaw)*.24).addScaledVector(axes.N,.62);
  const kernel=calm?.071:.087;
  V[7].copy(anchor).addScaledVector(axes.X,kernel);
  V[8].copy(anchor).addScaledVector(axes.Y,kernel*1.2);
  V[9].copy(anchor).addScaledVector(axes.X,-kernel);
  V[10].copy(anchor).addScaledVector(axes.Y,-kernel*1.2);
  b.quad(V[7],V[8],V[9],V[10],primary,fade*.96);
  for(let i=0;i<nt;i++){
   const th=.28+i/nt*TAU,cs=Math.cos(th),sn=Math.sin(th);
   V[0].copy(anchor).addScaledVector(axes.X,cs*shock).addScaledVector(axes.Y,sn*shock);
   V[1].copy(anchor).addScaledVector(axes.X,(cs*.22-sn*.170)*shock).addScaledVector(axes.Y,(sn*.22+cs*.170)*shock);
   V[2].copy(anchor).addScaledVector(axes.X,(cs*.23+sn*.235)*shock).addScaledVector(axes.Y,(sn*.23-cs*.235)*shock);
   V[3].copy(anchor).addScaledVector(axes.X,cs*shock*.788).addScaledVector(axes.Y,sn*shock*.788);
   b.tri(V[0],V[1],V[2],COLORS.brass,fade*.56,fade,fade);
   b.tri(V[3],V[1],anchor,primary,fade*.82,fade*.97,fade*.99);
  }
 }
 function surface(v:Vector3,e:Feedback,a:number,r:number,off:number,height:FloorProbe|undefined,airborne=false){
  if(!airborne){
   const pt=sampleHeavyRippleFloor(e,a,r,off,height);
   if(!pt)return false;
   v.set(pt.x,pt.y,pt.z);
   return true;
  }
  const x=e.x+Math.sin(a)*r,z=e.z+Math.cos(a)*r;
  const y=height?height(x,z):e.y-HEAVY_RIPPLE_EVENT_Y_OFFSET;
  if(y===null||!Number.isFinite(y))return false;
  v.set(x,y+off,z);
  return true;
 }
 function preview(b:SkillInk,e:Feedback,age:number,sample?:FloorProbe){
  if(age<0||age>=13||!(e.radius&&e.radius>0))return;
  const yaw=Math.atan2(e.nx,e.nz),alpha=.50+.26*ease((age+1)/9);
  // A local struck-point fold, not a second countdown painted over enemy tells.
  for(let k=0;k<2;k++){
   const a=yaw+(k===0?0:Math.PI);
   if(!surface(V[0],e,a-.55,.12,.045,sample)||!surface(V[1],e,a+.55,.12,.045,sample)
    ||!surface(V[2],e,a,.28,.045,sample))continue;
   b.tri(V[0],V[1],V[2],COLORS.sign,alpha);
  }
 }
 function impact(b:SkillInk,tick:number,low:boolean,calm:boolean,sample?:FloorProbe,part:'rim'|'relief'|'all'='all'){
  const e=clip.event;if(!e)return;
  const r=resolveHeavyRippleRadius(e);
  if(r===null){clip.reset();return;}
  const age=tick-e.tick;if(age<0)return;if(age>=HEAVY_RIPPLE_TICKS){clip.reset();return;}
  const alive=1-ease((age-5)/13),draw=clip.count-1;
  // Edge first: dual-contrast ground-hugging rim aligned 1:1 with the real break radius (cap <= r).
  // Dark outer backing reads cleanly on bright sand; warm inner crest reads cleanly on dark dungeon stone.
  if(part!=='relief')for(let i=0;i<draw;i++){
   const cap=clip.bound[i],a=clip.a[i],z=clip.a[i+1];
   if(cap<=.18||z-a<EPS*.25)continue;
   const w=(i%5===1?.102:.122+.026*(i%3))*(1-.22*ease(age/17)),occluded=cap<r-.004;
   const f=occluded?.70:1;
   if(surface(V[0],e,a,cap,HEAVY_RIPPLE_OUTER_LIFT,sample)&&surface(V[1],e,z,cap,HEAVY_RIPPLE_OUTER_LIFT,sample)&&
      surface(V[2],e,z,Math.max(.08,cap-w),HEAVY_RIPPLE_OUTER_LIFT,sample)&&surface(V[3],e,a,Math.max(.08,cap-w),HEAVY_RIPPLE_OUTER_LIFT,sample)){
    b.quad(V[0],V[1],V[2],V[3],COLORS.outerInk,alive*.92*f,alive*.86*f);
   }
   const crestOut=Math.max(.10,cap-w*.14),crestIn=Math.max(.06,cap-w*.74);
   if(crestOut>crestIn&&surface(V[0],e,a,crestOut,HEAVY_RIPPLE_CREST_LIFT,sample)&&surface(V[1],e,z,crestOut,HEAVY_RIPPLE_CREST_LIFT,sample)&&
      surface(V[2],e,z,crestIn,HEAVY_RIPPLE_CREST_LIFT,sample)&&surface(V[3],e,a,crestIn,HEAVY_RIPPLE_CREST_LIFT,sample)){
    b.quad(V[0],V[1],V[2],V[3],i%11<3?COLORS.rim:COLORS.outerCrest,alive*.94*f,alive*.88*f);
   }
  }
  if(part==='rim')return;
  const creep=calm?.60:.43+.27*ease((age+1)/5),hump=calm?0:Math.sin(Math.PI*cl((age+.5)/14));
  for(let i=0;i<draw;i++){
   const cap=clip.bound[i],a=clip.a[i],z=clip.a[i+1],m=(a+z)*.5;
   if(cap<.18||z-a<EPS*.25)continue;
   // Small inlaid ring and distinct forked fracture, not a single bright disk.
   if(i%7<4){
    const rr=Math.min(cap-.015,r*(creep+(i%7===0?.020:0))),w=.113+(i%4)*.017;
    if(rr>.25&&surface(V[0],e,a,rr,.038,sample)&&surface(V[1],e,z,rr,.037,sample)
       &&surface(V[2],e,z,rr-w*.63,.039,sample)&&surface(V[3],e,a,rr-w,.040,sample)){
     b.quad(V[0],V[1],V[2],V[3],i%7<2?COLORS.tear:COLORS.seam,alive*.82,alive*.72);
    }
   }
   if(i%(low?11:8)!==3)continue;
   // The slit and bevel fan across up to three neighbouring facets; solve
   // the same true ray cap across the full triangle before drawing it.
   const ahead=Math.min(i+2,draw),behind=Math.max(i-1,0),
     wingA=clip.a[behind],wingB=clip.a[ahead],wingCap=clip.limit(wingA,wingB);
   const rr=Math.min(wingCap-.017,r*.980),nose=Math.min(rr*.34,r*.36),notch=Math.min(rr*.67,r*.61);
   const w=Math.min(m-wingA,wingB-m)*.90;
   if(rr>.28&&surface(V[0],e,m-w,nose,.038,sample)&&surface(V[1],e,m+w*.41,notch,.043,sample)
     &&surface(V[2],e,m+w,rr,.038,sample)&&surface(V[3],e,m-w*.450,notch+.075,.041,sample)){
     b.quad(V[0],V[1],V[2],V[3],COLORS.soot,alive*.95,alive*.82);
     V[4].lerpVectors(V[1],V[3],.39);b.tri(V[0],V[4],V[2],COLORS.flint,alive*.81,alive*.94,alive*.46);
   }
   if(calm||age>=14||wingCap<.63)continue;
   const travel=ease((age+.65)/6),base=Math.min(wingCap-.138,r*(.34+.075*(i%3)+.17*travel));
   if(base<.25)continue;
   const lift=.13+hump*(.28+.06*(i%4)),skew=w*.79;
   if(surface(V[0],e,m-skew,base-.089,.057+lift,sample,true)&&surface(V[1],e,m+skew,base+.015,.045+lift,sample,true)
    &&surface(V[2],e,m,base+.124,.135+lift,sample,true)&&surface(V[3],e,m,base-.023,.019+lift,sample,true)){
     b.tri(V[0],V[1],V[2],COLORS.shardEdge,alive*.92);
     b.tri(V[0],V[2],V[3],COLORS.shard,alive*.89);
     b.tri(V[1],V[3],V[2],COLORS.slab,alive*.93);
   }
  }
 }
 return {begin:clip.begin,reset:clip.reset,charge,preview,impact};
}
