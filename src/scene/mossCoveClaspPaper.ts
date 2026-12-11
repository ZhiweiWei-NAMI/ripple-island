import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {groundHeight,siteOf} from '../islands/world.ts';
import {Paper,beam,box,type Hex,type Vec} from './paperGeometry.ts';

const PUZZLE_FLAG='puzzle:morning-moss';
const CHEST_FLAG='chest:morning-moss';

export const MOSS_COVE_CLASP={
 root:'morning-cove/parcel',
 coffer:'cove/recessed-coffer-and-eyelets',
 hinge:'cove/rear-hinge',
 lid:'cove/lid-on-rear-hinge',
 tiedGroup:'cove/tied-rig',
 boundSash:'cove/bound-cross-sash',
 bowKnot:'cove/top-bow-knot',
 tautCord:'cove/taut-cord-and-bound-sash',
 sealGroup:'cove/waterfall-knot',
 sealKnot:'cove/wind-end-of-knot',
 slackGroup:'cove/slack-rig',
 looseSash:'cove/loose-sash',
 looseCord:'cove/loose-sash-and-cord',
 severedEnd:'cove/severed-end',
} as const;

export const MOSS_COVE_CLASP_PALETTE={
 vermilionCore:'#a12113',
 vermilionAlt:'#b22616',
 vermilionShade:'#88180d',
 vermilionCrest:'#eb4927',
 warmPaperTrim:'#fcf4df',
 darkGrooveLiner:'#261914',
 lidTopLight:'#e3c792',
 lidTopMid:'#d6b77e',
 lidSideWood:'#7b654f',
 cofferFrontWood:'#caa273',
 darkInterior:'#2d241e',
 brassClasp:'#dfc785',
} as const;

/** Slight unlatched crack when the cord is untied so the closed lid seam is crisp without opening early. */
export const MOSS_CLASP_AJAR_ANGLE=-0.048;
/** Settled open lid angle when the player presses E to claim the coffer. */
export const MOSS_CLASP_OPEN_ANGLE=-1.86;
export const MOSS_CLASP_OPEN_TICKS=17;

export type MossClaspPhase='tight'|'loosened'|'opened';

export interface MossClaspFrame {
 readonly phase:MossClaspPhase;
 readonly loosened:boolean;
 readonly opened:boolean;
 readonly openingAge:number;
 readonly lidAngle:number;
 readonly tiedVisible:boolean;
 readonly knotVisible:boolean;
 readonly slackVisible:boolean;
}

export interface SashWidthSpec {
 readonly coreHalfWidth:number;
 readonly trimHalfWidth:number;
 readonly grooveHalfWidth:number;
 readonly edgeHeight:number;
 readonly crestHeight:number;
 readonly cordRadius:number;
}

const clamp01=(v:number)=>Math.max(0,Math.min(1,v));
const smooth01=(v:number)=>{const t=clamp01(v);return t*t*(3-2*t);};

export function mossClaspSpec(low:boolean):SashWidthSpec{
 return low
  ? {coreHalfWidth:0.068,trimHalfWidth:0.088,grooveHalfWidth:0.106,edgeHeight:0.022,crestHeight:0.036,cordRadius:0.055}
  : {coreHalfWidth:0.058,trimHalfWidth:0.072,grooveHalfWidth:0.084,edgeHeight:0.017,crestHeight:0.028,cordRadius:0.045};
}

export function mossCoveClaspFrame(s:GameState,calm=false):MossClaspFrame{
 const j=s.journey;
 if(!j){
  return {phase:'tight',loosened:false,opened:false,openingAge:-1,lidAngle:0,tiedVisible:true,knotVisible:true,slackVisible:false};
 }
 const opened=j.flags.includes(CHEST_FLAG);
 const loosened=opened||j.flags.includes(PUZZLE_FLAG);
 const phase:MossClaspPhase=opened?'opened':loosened?'loosened':'tight';
 if(!opened){
  return {
   phase,
   loosened,
   opened:false,
   openingAge:-1,
   lidAngle:loosened?MOSS_CLASP_AJAR_ANGLE:0,
   tiedVisible:!loosened,
   knotVisible:!loosened,
   slackVisible:loosened,
  };
 }
 const site=siteOf('morning-moss','chest')!;
 let openingAge=Infinity;
 for(let i=s.events.length-1;i>=0;i--){
  const e=s.events[i];
  if(e.epoch!==s.epoch)continue;
  const age=s.tick-e.tick;
  if(age<0)continue;
  if(e.kind==='pickup'&&(e.sourceId===CHEST_FLAG||(Math.abs(e.x-site.x)<0.018&&Math.abs(e.z-site.z)<0.018))){
   openingAge=age;
   break;
  }
 }
 const progress=calm||!Number.isFinite(openingAge)?1:smooth01((openingAge+1)/MOSS_CLASP_OPEN_TICKS);
 const lidAngle=MOSS_CLASP_AJAR_ANGLE+progress*(MOSS_CLASP_OPEN_ANGLE-MOSS_CLASP_AJAR_ANGLE);
 return {
  phase:'opened',
  loosened:true,
  opened:true,
  openingAge,
  lidAngle,
  tiedVisible:false,
  knotVisible:false,
  slackVisible:true,
 };
}

interface SashStation {
 readonly p:Vec;
 readonly up:Vec;
}

const vAdd=(a:Vec,b:Vec):Vec=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const vSub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const vScale=(a:Vec,s:number):Vec=>[a[0]*s,a[1]*s,a[2]*s];
const vCross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const vNorm=(a:Vec):Vec=>{const m=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/m,a[1]/m,a[2]/m];};

/**
 * Extrudes a 3D faceted origami vermilion sash with disjoint stepped borders:
 * - Outer deep-umber contact-shadow groove (#261914) for unshadowed low-quality pop against wood/moss
 * - Middle warm-ivory paper cut-edge trim (#fcf4df) for high contrast against dark cove stone
 * - Raised two-slope vermilion origami core + bright cinnabar central fold ridge
 */
function addOrigamiSash(b:Paper,stations:readonly SashStation[],spec:SashWidthSpec,taperEnd=false){
 const P=MOSS_COVE_CLASP_PALETTE;
 const n=stations.length;
 if(n<2)return;
 const frames=stations.map((st,i)=>{
  const prev=stations[Math.max(0,i-1)].p;
  const next=stations[Math.min(n-1,i+1)].p;
  const up=vNorm(st.up);
  let tang=vSub(next,prev);
  if(Math.hypot(tang[0],tang[1],tang[2])<1e-6)tang=[0,0,1];
  tang=vNorm(tang);
  let right=vCross(up,tang);
  if(Math.hypot(right[0],right[1],right[2])<1e-5){
   const fallback:Vec=Math.abs(up[1])>0.9?[1,0,0]:[0,1,0];
   right=vCross(up,fallback);
  }
  right=vNorm(right);
  const scale=taperEnd&&i===n-1?0.72:1;
  return {p:st.p,up,right,tang,scale};
 });

 const pt=(f:typeof frames[number],lat:number,h:number):Vec=>
  vAdd(vAdd(f.p,vScale(f.right,lat*f.scale)),vScale(f.up,h));

 const hG0=0.0015,hG1=0.005,hT1=0.011,hE=spec.edgeHeight,hC=spec.crestHeight,ridgeW=spec.coreHalfWidth*0.24;

 for(let i=1;i<n;i++){
  const A=frames[i-1],B=frames[i];
  const odd=i%2===1;
  const leftRed:Hex=odd?P.vermilionCore:P.vermilionAlt;
  const rightRed:Hex=odd?P.vermilionShade:P.vermilionCore;

  // 1. Disjoint dark contact-groove liner strips
  b.quad(pt(A,-spec.grooveHalfWidth,hG0),pt(B,-spec.grooveHalfWidth,hG0),pt(B,-spec.trimHalfWidth,hG1),pt(A,-spec.trimHalfWidth,hG1),P.darkGrooveLiner);
  b.quad(pt(A,spec.trimHalfWidth,hG1),pt(B,spec.trimHalfWidth,hG1),pt(B,spec.grooveHalfWidth,hG0),pt(A,spec.grooveHalfWidth,hG0),P.darkGrooveLiner);

  // 2. Disjoint warm-ivory paper cut-edge border strips
  b.quad(pt(A,-spec.trimHalfWidth,hG1),pt(B,-spec.trimHalfWidth,hG1),pt(B,-spec.coreHalfWidth,hT1),pt(A,-spec.coreHalfWidth,hT1),P.warmPaperTrim);
  b.quad(pt(A,spec.coreHalfWidth,hT1),pt(B,spec.coreHalfWidth,hT1),pt(B,spec.trimHalfWidth,hG1),pt(A,spec.trimHalfWidth,hG1),P.warmPaperTrim);

  // 3. Physical 3D side walls of the vermilion ribbon
  b.quad(pt(A,-spec.coreHalfWidth,hT1),pt(B,-spec.coreHalfWidth,hT1),pt(B,-spec.coreHalfWidth,hE),pt(A,-spec.coreHalfWidth,hE),P.vermilionShade);
  b.quad(pt(A,spec.coreHalfWidth,hE),pt(B,spec.coreHalfWidth,hE),pt(B,spec.coreHalfWidth,hT1),pt(A,spec.coreHalfWidth,hT1),P.vermilionShade);

  // 4. Dual-faceted 3D origami vermilion slopes + bright central fold crest
  b.quad(pt(A,-spec.coreHalfWidth,hE),pt(B,-spec.coreHalfWidth,hE),pt(B,-ridgeW,hC),pt(A,-ridgeW,hC),leftRed);
  b.quad(pt(A,-ridgeW,hC),pt(B,-ridgeW,hC),pt(B,ridgeW,hC),pt(A,ridgeW,hC),P.vermilionCrest);
  b.quad(pt(A,ridgeW,hC),pt(B,ridgeW,hC),pt(B,spec.coreHalfWidth,hE),pt(A,spec.coreHalfWidth,hE),rightRed);
 }

 // End caps so ribbon terminals have crisp 3D paper thickness
 const first=frames[0],last=frames[n-1];
 b.quad(pt(first,spec.coreHalfWidth,hT1),pt(first,-spec.coreHalfWidth,hT1),pt(first,-spec.coreHalfWidth,hE),pt(first,spec.coreHalfWidth,hE),P.warmPaperTrim);
 b.quad(pt(last,-spec.coreHalfWidth,hT1),pt(last,spec.coreHalfWidth,hT1),pt(last,spec.coreHalfWidth,hE),pt(last,-spec.coreHalfWidth,hE),P.warmPaperTrim);
}

/** Braided high-contrast 3D origami cord prism that stays >= 3-6px wide on 844x390 low quality. */
function addBraidedCord(b:Paper,pts:readonly Vec[],r:number){
 const P=MOSS_COVE_CLASP_PALETTE;
 for(let i=1;i<pts.length;i++){
  const a=pts[i-1],c=pts[i];
  const col=i%2?P.vermilionCore:P.vermilionCrest;
  beam(b,a,c,r,r*0.96,col,P.warmPaperTrim,6);
  // Dark under-liner fin for unshadowed contrast against pale walk/moss floor
  const dx=c[0]-a[0],dz=c[2]-a[2],len=Math.hypot(dx,dz)||1;
  const nx=-dz/len*(r*1.18),nz=dx/len*(r*1.18);
  const ay=a[1]-r*0.72,cy=c[1]-r*0.72;
  b.quad([a[0]-nx,ay,a[2]-nz],[c[0]-nx,cy,c[2]-nz],[c[0]+nx,cy,c[2]+nz],[a[0]+nx,ay,a[2]+nz],P.darkGrooveLiner);
 }
}

/** Stereoscopic 3D double-loop origami bow knot sitting prominently atop the lid cross. */
function buildBowKnot(b:Paper,spec:SashWidthSpec,low:boolean){
 const P=MOSS_COVE_CLASP_PALETTE;
 const cy=0.454,cz=0.085;
 const wingX=low?0.318:0.278;
 const peakY=low?0.668:0.636;
 const midY=low?0.578:0.556;
 const zHalf=low?0.082:0.072;

 // 1. Base contact-shadow rosette + warm-ivory folded collar pad on lid top
 const pad=(rx:number,rz:number,y:number,col:Hex)=>{
  const N=8;
  const loop:Vec[]=Array.from({length:N},(_,i)=>{
   const a=(i/N)*Math.PI*2;
   return [Math.cos(a)*rx,y,cz+Math.sin(a)*rz];
  });
  b.surface([...loop].reverse(),col);
 };
 pad(low?0.245:0.210,low?0.155:0.134,cy+0.004,P.darkGrooveLiner);
 pad(low?0.208:0.178,low?0.130:0.112,cy+0.009,P.warmPaperTrim);

 // 2. Central 3D faceted origami knot pillow
 const kw=low?0.138:0.120,kh=low?0.128:0.112,kd=low?0.136:0.118;
 box(b,0,cy+0.012,cz,kw+0.020,0.018,kd+0.020,P.darkGrooveLiner,P.warmPaperTrim);
 box(b,0,cy+0.024,cz,kw,kh,kd,P.vermilionShade,P.vermilionCrest);
 box(b,0,cy+0.024+kh,cz,kw*0.76,0.018,kd*0.76,P.warmPaperTrim,P.vermilionCrest);

 // 3. Left & right puffed 3D hollow origami bow wings
 for(const side of [-1,1] as const){
  const x0=side*(kw*0.44);
  const x1=side*(wingX*0.52);
  const x2=side*wingX;
  const x3=side*(wingX*0.86);
  const zF=cz+zHalf,zB=cz-zHalf;
  const trim=low?0.018:0.013;

  // Helper that ensures outward CCW winding regardless of left (-1) vs right (+1) mirror
  const qOut=(a:Vec,c:Vec,d:Vec,e:Vec,col:Hex)=>{
   if(side>0)b.quad(a,c,d,e,col);
   else b.quad(c,a,e,d,col);
  };

  // Upper rising arch + crest + outer turn + lower return fold
  const u0B:Vec=[x0,cy+kh*0.86,zB],u0F:Vec=[x0,cy+kh*0.86,zF];
  const u1B:Vec=[x1,peakY,zB*0.96+cz*0.04],u1F:Vec=[x1,peakY,zF*0.96+cz*0.04];
  const u2B:Vec=[x2,midY,zB],u2F:Vec=[x2,midY,zF];
  const u3B:Vec=[x3,cy+0.036,zB],u3F:Vec=[x3,cy+0.036,zF];
  const l0B:Vec=[x0,cy+0.022,zB],l0F:Vec=[x0,cy+0.022,zF];

  // Top & outer vermilion ribbon shell
  qOut(u0B,u1B,u1F,u0F,P.vermilionCrest);
  qOut(u1B,u2B,u2F,u1F,P.vermilionCore);
  qOut(u2B,u3B,u3F,u2F,P.vermilionShade);
  qOut(u3B,l0B,l0F,u3F,P.darkGrooveLiner);

  // Warm-ivory outer paper silhouette rim along front & top of bow wing
  const t0F:Vec=[x0,cy+kh*0.86+trim,zF+0.004],t1F:Vec=[x1,peakY+trim,zF+0.004],t2F:Vec=[x2+side*trim,midY,zF+0.004],t3F:Vec=[x3+side*trim*0.6,cy+0.034,zF+0.004];
  qOut(u0F,u1F,t1F,t0F,P.warmPaperTrim);
  qOut(u1F,u2F,t2F,t1F,P.warmPaperTrim);
  qOut(u2F,u3F,t3F,t2F,P.warmPaperTrim);

  // Front & back 3D side walls + dark inner loop hollow so loop reads as 3D folded ribbon
  const hCenterF:Vec=[side*(wingX*0.54),cy+0.075,zF-0.012];
  const hCenterB:Vec=[side*(wingX*0.54),cy+0.075,zB+0.012];
  for(const [pA,pB] of [[u0F,u1F],[u1F,u2F],[u2F,u3F],[u3F,l0F]] as const){
   if(side>0)b.tri(pA,hCenterF,pB,P.vermilionAlt);
   else b.tri(pB,hCenterF,pA,P.vermilionAlt);
  }
  for(const [pA,pB] of [[u0B,u1B],[u1B,u2B],[u2B,u3B],[u3B,l0B]] as const){
   if(side>0)b.tri(pB,hCenterB,pA,P.vermilionShade);
   else b.tri(pA,hCenterB,pB,P.vermilionShade);
  }
  // Dark inner hollow core triangle visible from front-elevated camera
  const hIn1:Vec=[side*(wingX*0.32),cy+0.068,zF+0.002];
  const hIn2:Vec=[side*(wingX*0.74),midY-0.036,zF+0.002];
  const hIn3:Vec=[side*(wingX*0.64),cy+0.048,zF+0.002];
  if(side>0)b.tri(hIn1,hIn3,hIn2,P.darkGrooveLiner);
  else b.tri(hIn2,hIn3,hIn1,P.darkGrooveLiner);

  // Crisp angled bow tail resting on front-top of lid (strictly on lid, never hanging down)
  addOrigamiSash(b,[
   {p:[side*0.045,cy+0.014,cz+0.050],up:[0,1,0]},
   {p:[side*0.135,cy+0.008,cz+0.145],up:[0,1,0]},
   {p:[side*0.205,cy+0.003,cz+0.245],up:[0,1,0]},
  ],{
   ...spec,
   coreHalfWidth:spec.coreHalfWidth*0.78,
   trimHalfWidth:spec.trimHalfWidth*0.80,
   grooveHalfWidth:spec.grooveHalfWidth*0.82,
  },true);
 }
}

export function mossCoveClaspPaper(material:T.Material,opts?:{low?:boolean}){
 const low=!!opts?.low;
 const spec=mossClaspSpec(low);
 const P=MOSS_COVE_CLASP_PALETTE;
 const site=siteOf('morning-moss','chest')!,fall=siteOf('morning-moss','puzzle')!;
 const base=groundHeight('morning-moss',site);
 const floor=(a:number,c:number)=>groundHeight('morning-moss',{x:site.x+a,z:site.z+c})-base;

 const wood=new Paper(),lid=new Paper();
 const boundSash=new Paper(),bow=new Paper(),tautCord=new Paper(),insignia=new Paper();
 const looseSash=new Paper(),looseCord=new Paper(),ends=new Paper();

 const top=0.352,back=-0.232,front=0.373,w=0.865,pivot:Vec=[0,top,back];

 // 1. Coffer wooden plinth, recessed dark interior cavity, and front brass receiver
 box(wood,0,0.025,0.064,w+0.035,0.140,0.623,'#665444','#967454');
 box(wood,0,0.143,0.065,w-0.025,0.108,0.547,'#906849','#aa855b');
 box(wood,0,0.248,0.070,w-0.095,0.016,0.480,P.darkInterior,P.darkInterior);
 box(wood,0,0.229,back,w,0.123,0.043,'#725b47','#b88b5b');
 box(wood,0,0.180,front,w,0.172,0.053,'#887154',P.cofferFrontWood);
 // Crisp dark inner mouth rim so the slightly ajar unlatched lid seam reads sharply without shadows
 box(wood,0,0.344,front-0.004,w-0.04,0.010,0.048,P.darkGrooveLiner,P.darkGrooveLiner);
 for(const side of [-1,1])box(wood,side*(w*0.5-0.018),0.181,0.073,0.047,0.171,0.589,'#735f4b','#bb976c');
 for(const side of [-1,1])box(wood,side*0.353,0.133,front+0.030,0.065,0.143,0.025,'#71746a','#b7b394');
 for(let k=0;k<2;k++)box(wood,0,0.182+k*0.073,front+0.024,0.69,0.016,0.014,'#a47d50','#c09967');
 box(wood,0,0.248,front+0.040,0.182,0.082,0.030,'#9f865a',P.brassClasp);

 // 2. Rear-hinged warm wooden lid + dark central seam slot exposed when untied
 const depth=0.635;
 box(lid,0,0.002,depth*0.5,w+0.050,0.083,depth,P.lidSideWood,P.lidTopMid);
 for(let n=0;n<4;n++){
  box(lid,0,0.085,0.082+n*0.153,w+0.016,0.014,0.138,'#bfa16f',n%2?P.lidTopLight:P.lidTopMid);
 }
 // Central longitudinal lid joinery seam & clasp mortise (covered by cross-sash when tight, exposed when loosened)
 box(lid,0,0.095,depth*0.50,0.036,0.007,depth-0.050,P.darkGrooveLiner,P.darkInterior);
 box(lid,0,0.096,depth-0.045,0.118,0.008,0.062,'#8d7548',P.brassClasp);
 for(const side of [-1,1]){
  box(lid,side*0.358,0.099,depth*0.50,0.059,0.009,depth-0.015,'#748a79','#899c80');
  box(lid,side*0.358,0.015,depth-0.006,0.059,0.082,0.021,'#6d806e','#9aa586');
  box(lid,side*0.350,-0.021,depth*0.47,0.052,0.018,depth*0.83,'#9d8060','#a88b62');
 }
 box(lid,0,-0.018,depth*0.48,0.55,0.012,0.37,'#59766a','#789887');

 // 3. TIGHT STATE: Cruciform (+) wide origami vermilion sashes tightly clamping lid & 4 walls + 3D top bow
 const lidSurfY=0.451;
 const halfLidW=(w+0.054)*0.5; // 0.4595
 const zBackWall=back-0.014;   // -0.246
 const zFrontWall=front+0.042; // +0.415

 // 3a. Longitudinal strap (front wall -> across lid center -> back wall)
 addOrigamiSash(boundSash,[
  {p:[0,0.105,zFrontWall],up:[0,0,1]},
  {p:[0,0.285,zFrontWall],up:[0,0,1]},
  {p:[0,0.440,zFrontWall-0.004],up:[0,0.68,0.73]},
  {p:[0,lidSurfY,0.340],up:[0,1,0]},
  {p:[0,lidSurfY,0.085],up:[0,1,0]},
  {p:[0,lidSurfY,-0.175],up:[0,1,0]},
  {p:[0,0.440,zBackWall+0.004],up:[0,0.68,-0.73]},
  {p:[0,0.275,zBackWall],up:[0,0,-1]},
  {p:[0,0.115,zBackWall],up:[0,0,-1]},
 ],spec);

 // 3b. Transverse cross-strap (left side wall -> across lid center -> right side wall)
 addOrigamiSash(boundSash,[
  {p:[-halfLidW,0.100,0.085],up:[-1,0,0]},
  {p:[-halfLidW,0.280,0.085],up:[-1,0,0]},
  {p:[-halfLidW+0.005,0.442,0.085],up:[-0.72,0.69,0]},
  {p:[-0.310,lidSurfY+0.003,0.085],up:[0,1,0]},
  {p:[0,lidSurfY+0.004,0.085],up:[0,1,0]},
  {p:[0.310,lidSurfY+0.003,0.085],up:[0,1,0]},
  {p:[halfLidW-0.005,0.442,0.085],up:[0.72,0.69,0]},
  {p:[halfLidW,0.280,0.085],up:[1,0,0]},
  {p:[halfLidW,0.100,0.085],up:[1,0,0]},
 ],spec);

 // 3c. Prominent 3D stereoscopic double-loop bow knot on top of the lid cross
 buildBowKnot(bow,spec,low);

 // 4. Cove guide eyelets, waterfall anchor post, and taut delivery cord
 const sx=fall.x-site.x,sz=fall.z-site.z;
 const knot:Vec=[sx-0.245,floor(sx-0.245,sz-0.105)+0.52,sz-0.105];
 const pin=(x:number,z:number,h:number):Vec=>{
  const y=floor(x,z);
  beam(wood,[x+0.023,y,z],[x,y+h,z],0.034,0.034,'#867657','#b9a06f',7);
  return [x,y+h,z];
 };
 const relay=pin(0.53,0.87,0.24),eye=pin(0.80,1.53,0.32);
 beam(wood,[knot[0]-0.12,floor(knot[0]-0.12,knot[2]),knot[2]],[knot[0],knot[1]+0.085,knot[2]],0.056,0.034,'#82775b','#aa996d',7);

 addBraidedCord(tautCord,[
  [0,0.315,front+0.056],
  [0.285,0.388,0.455],
  relay,
  eye,
  knot,
 ],spec.cordRadius);

 // Folded vermilion + warm-ivory origami wind seal suspended at waterfall knot when tight
 const sealWing=(A:Vec,B:Vec,C:Vec,D:Vec)=>{
  insignia.tri(A,B,C,P.vermilionCore);
  insignia.tri(A,C,D,P.vermilionCrest);
  insignia.tri(D,C,[C[0]*1.08,C[1]-0.022,C[2]+0.006],P.warmPaperTrim);
 };
 sealWing([0,-0.01,0],[-0.115,-0.035,0],[-0.175,-0.255,0.022],[-0.012,-0.195,0.048]);
 sealWing([0,-0.01,0],[0.138,-0.072,0.018],[0.145,-0.238,0.066],[0.004,-0.165,0.090]);

 // 5. LOOSENED & OPENED STATE: Top knot vanished; wide ribbons slid off both sides & pooled across cove floor
 // Every floor coordinate stays strictly inside morning-moss solid cove land (signedLand < -0.20)
 // and well below y = 0.21m so the rear-hinged lid never touches or clips them when opened (-1.86 rad).
 const gPt=(x:number,z:number,lift=0.003):SashStation=>({
  p:[x,floor(x,z)+lift,z],
  up:[0,1,0],
 });

 // Left draped primary sash: slips off lower-left plinth shoulder onto wide left floor arc
 addOrigamiSash(looseSash,[
  {p:[-0.452,0.172,0.075],up:[-0.86,0.51,0]},
  {p:[-0.515,floor(-0.515,0.135)+0.062,0.135],up:[-0.48,0.88,0]},
  gPt(-0.585,0.205),
  gPt(-0.715,0.330),
  gPt(-0.825,0.485),
  gPt(-0.770,0.665),
 ],spec,true);

 // Left secondary uncoiled tail fanning backward-left on solid floor
 addOrigamiSash(looseSash,[
  gPt(-0.525,0.055,0.006),
  gPt(-0.655,-0.035),
  gPt(-0.765,-0.115),
 ],spec,true);

 // Right draped primary sash: slips off lower-right plinth shoulder onto wide right floor arc
 addOrigamiSash(looseSash,[
  {p:[0.452,0.174,0.090],up:[0.86,0.51,0]},
  {p:[0.520,floor(0.520,0.155)+0.064,0.155],up:[0.48,0.88,0]},
  gPt(0.595,0.230),
  gPt(0.735,0.370),
  gPt(0.845,0.535),
  gPt(0.795,0.715),
 ],spec,true);

 // Right secondary uncoiled tail fanning backward-right on solid floor
 addOrigamiSash(looseSash,[
  gPt(0.530,0.050,0.006),
  gPt(0.665,-0.045),
  gPt(0.775,-0.125),
 ],spec,true);

 // Front unlatched sash apron lying flat on the floor ahead of the brass clasp
 addOrigamiSash(looseSash,[
  {p:[-0.045,0.142,front+0.046],up:[0,0.45,0.89]},
  gPt(-0.110,0.515),
  gPt(-0.215,0.675),
  gPt(-0.035,0.815),
 ],spec,true);

 // Slack waterfall delivery cord dropped completely onto the cove floor beside the pin bases
 const fCord=(x:number,z:number):Vec=>[x,floor(x,z)+spec.cordRadius*0.82,z];
 addBraidedCord(looseCord,[
  fCord(0.24,0.54),
  fCord(0.45,0.76),
  fCord(0.60,1.08),
  fCord(0.75,1.46),
  fCord(knot[0]-0.11,knot[2]-0.11),
 ],spec.cordRadius);

 // Fallen severed wind-seal tail lying on the ground at the base of the waterfall post
 addOrigamiSash(ends,[
  gPt(knot[0]-0.13,knot[2]-0.07,0.005),
  gPt(knot[0]-0.02,knot[2]+0.03,0.005),
  gPt(knot[0]+0.11,knot[2]+0.12,0.005),
 ],{
  ...spec,
  coreHalfWidth:spec.coreHalfWidth*0.82,
  trimHalfWidth:spec.trimHalfWidth*0.84,
  grooveHalfWidth:spec.grooveHalfWidth*0.86,
 },true);

 const root=new T.Group();
 root.name=MOSS_COVE_CLASP.root;
 root.position.set(site.x,base,site.z);

 const cofferMesh=new T.Mesh(wood.geom(),material);
 cofferMesh.name=MOSS_COVE_CLASP.coffer;
 cofferMesh.receiveShadow=true;

 const hingeGroup=new T.Group();
 hingeGroup.name=MOSS_COVE_CLASP.hinge;
 hingeGroup.position.set(...pivot);

 const lidMesh=new T.Mesh(lid.geom(),material);
 lidMesh.name=MOSS_COVE_CLASP.lid;
 lidMesh.receiveShadow=true;
 hingeGroup.add(lidMesh);

 const tiedGroup=new T.Group();
 tiedGroup.name=MOSS_COVE_CLASP.tiedGroup;
 const boundSashMesh=new T.Mesh(boundSash.geom(),material);
 boundSashMesh.name=MOSS_COVE_CLASP.boundSash;
 const bowKnotMesh=new T.Mesh(bow.geom(),material);
 bowKnotMesh.name=MOSS_COVE_CLASP.bowKnot;
 const tautCordMesh=new T.Mesh(tautCord.geom(),material);
 tautCordMesh.name=MOSS_COVE_CLASP.tautCord;
 tiedGroup.add(boundSashMesh,bowKnotMesh,tautCordMesh);

 const sealGroup=new T.Group();
 sealGroup.name=MOSS_COVE_CLASP.sealGroup;
 sealGroup.position.set(...knot);
 const sealKnotMesh=new T.Mesh(insignia.geom(),material);
 sealKnotMesh.name=MOSS_COVE_CLASP.sealKnot;
 sealGroup.add(sealKnotMesh);

 const slackGroup=new T.Group();
 slackGroup.name=MOSS_COVE_CLASP.slackGroup;
 slackGroup.visible=false;
 const looseSashMesh=new T.Mesh(looseSash.geom(),material);
 looseSashMesh.name=MOSS_COVE_CLASP.looseSash;
 const looseCordMesh=new T.Mesh(looseCord.geom(),material);
 looseCordMesh.name=MOSS_COVE_CLASP.looseCord;
 const severedEndMesh=new T.Mesh(ends.geom(),material);
 severedEndMesh.name=MOSS_COVE_CLASP.severedEnd;
 slackGroup.add(looseSashMesh,looseCordMesh,severedEndMesh);

 root.add(cofferMesh,hingeGroup,tiedGroup,sealGroup,slackGroup);

 const ownedGeometries=[
  cofferMesh.geometry,
  lidMesh.geometry,
  boundSashMesh.geometry,
  bowKnotMesh.geometry,
  tautCordMesh.geometry,
  sealKnotMesh.geometry,
  looseSashMesh.geometry,
  looseCordMesh.geometry,
  severedEndMesh.geometry,
 ];

 const present=(state:GameState,calm=false)=>{
  const f=mossCoveClaspFrame(state,calm);
  tiedGroup.visible=f.tiedVisible;
  sealGroup.visible=f.knotVisible;
  slackGroup.visible=f.slackVisible;
  hingeGroup.rotation.x=f.lidAngle;
  return f;
 };

 return {
  low,
  spec,
  site,
  base,
  pivot,
  knot,
  root,
  cofferMesh,
  hingeGroup,
  lidMesh,
  tiedGroup,
  boundSashMesh,
  bowKnotMesh,
  tautCordMesh,
  sealGroup,
  sealKnotMesh,
  slackGroup,
  looseSashMesh,
  looseCordMesh,
  severedEndMesh,
  present,
  dispose(){
   for(const g of ownedGeometries)g.dispose();
  },
 };
}
