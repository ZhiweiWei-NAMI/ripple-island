import {beam,box,type Hex,type Paper,type Vec} from './paperGeometry.ts';

// Low-quality cord folds adapted from PR #109 (70de0045). No chest pose, state,
// material, camera, or award belongs in this static rope geometry.
const INK={
 vermilionCore:'#a12113',
 vermilionAlt:'#b22616',
 vermilionShade:'#88180d',
 vermilionCrest:'#eb4927',
 warmPaperTrim:'#fcf4df',
 darkGrooveLiner:'#261914',
} as const;

const LOW_SASH={coreHalfWidth:.068,trimHalfWidth:.088,grooveHalfWidth:.106,edgeHeight:.022,crestHeight:.036,cordRadius:.055};
interface SashWidthSpec {
 readonly coreHalfWidth:number;
 readonly trimHalfWidth:number;
 readonly grooveHalfWidth:number;
 readonly edgeHeight:number;
 readonly crestHeight:number;
 readonly cordRadius:number;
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
 const P=INK;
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

function addBraidedCord(b:Paper,pts:readonly Vec[],r:number){
 const P=INK;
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
function buildBowKnot(b:Paper,spec:SashWidthSpec,cx:number){
 const P=INK;
 const cy=0.454,cz=0.085;
 const wingX=0.318;
 const peakY=0.668;
 const midY=0.578;
 const zHalf=0.082;

 // 1. Base contact-shadow rosette + warm-ivory folded collar pad on lid top
 const pad=(rx:number,rz:number,y:number,col:Hex)=>{
  const N=8;
  const loop:Vec[]=Array.from({length:N},(_,i)=>{
   const a=(i/N)*Math.PI*2;
   return [cx+Math.cos(a)*rx,y,cz+Math.sin(a)*rz];
  });
  b.surface([...loop].reverse(),col);
 };
 pad(0.245,0.155,cy+0.004,P.darkGrooveLiner);
 pad(0.208,0.130,cy+0.009,P.warmPaperTrim);

 // 2. Central 3D faceted origami knot pillow
 const kw=0.138,kh=0.128,kd=0.136;
 box(b,cx,cy+0.012,cz,kw+0.020,0.018,kd+0.020,P.darkGrooveLiner,P.warmPaperTrim);
 box(b,cx,cy+0.024,cz,kw,kh,kd,P.vermilionShade,P.vermilionCrest);
 box(b,cx,cy+0.024+kh,cz,kw*0.76,0.018,kd*0.76,P.warmPaperTrim,P.vermilionCrest);

 // 3. Left & right puffed 3D hollow origami bow wings
 for(const side of [-1,1] as const){
  const x0=cx+side*(kw*0.44);
  const x1=cx+side*(wingX*0.52);
  const x2=cx+side*wingX;
  const x3=cx+side*(wingX*0.86);
  const zF=cz+zHalf,zB=cz-zHalf;
  const trim=0.018;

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
  const hCenterF:Vec=[cx+side*(wingX*0.54),cy+0.075,zF-0.012];
  const hCenterB:Vec=[cx+side*(wingX*0.54),cy+0.075,zB+0.012];
  for(const [pA,pB] of [[u0F,u1F],[u1F,u2F],[u2F,u3F],[u3F,l0F]] as const){
   if(side>0)b.tri(pA,hCenterF,pB,P.vermilionAlt);
   else b.tri(pB,hCenterF,pA,P.vermilionAlt);
  }
  for(const [pA,pB] of [[u0B,u1B],[u1B,u2B],[u2B,u3B],[u3B,l0B]] as const){
   if(side>0)b.tri(pB,hCenterB,pA,P.vermilionShade);
   else b.tri(pA,hCenterB,pB,P.vermilionShade);
  }
  // Dark inner hollow core triangle visible from front-elevated camera
  const hIn1:Vec=[cx+side*(wingX*0.32),cy+0.068,zF+0.002];
  const hIn2:Vec=[cx+side*(wingX*0.74),midY-0.036,zF+0.002];
  const hIn3:Vec=[cx+side*(wingX*0.64),cy+0.048,zF+0.002];
  if(side>0)b.tri(hIn1,hIn3,hIn2,P.darkGrooveLiner);
  else b.tri(hIn2,hIn3,hIn1,P.darkGrooveLiner);

  // Crisp angled bow tail resting on front-top of lid (strictly on lid, never hanging down)
  addOrigamiSash(b,[
   {p:[cx+side*0.045,cy+0.014,cz+0.050],up:[0,1,0]},
   {p:[cx+side*0.135,cy+0.008,cz+0.145],up:[0,1,0]},
   {p:[cx+side*0.205,cy+0.003,cz+0.245],up:[0,1,0]},
  ],{
   ...spec,
   coreHalfWidth:spec.coreHalfWidth*0.78,
   trimHalfWidth:spec.trimHalfWidth*0.80,
   grooveHalfWidth:spec.grooveHalfWidth*0.82,
  },true);
 }
}


interface LowRopeParts {
 readonly bound:Paper;
 readonly loose:Paper;
 readonly ends:Paper;
 readonly front:number;
 readonly back:number;
 readonly w:number;
 readonly floor:(x:number,z:number)=>number;
 readonly knot:Vec;
 readonly relay:Vec;
 readonly eye:Vec;
}

export function addMossCoveClaspLowRope({bound,loose,ends,front,back,w,floor,knot,relay,eye}:LowRopeParts) {
 const spec=LOW_SASH,cx=-.074;
 // Tied: both paper straps clamp to the original lid and the original brass receiver.
 const lidSurfY=.451,halfLidW=(w+.054)*.5;
 const zBackWall=back-.014,zFrontWall=front+.056;
 // Longitudinal strap (front wall -> across lid center -> back wall)
 addOrigamiSash(bound,[
  {p:[cx,0.105,zFrontWall],up:[0,0,1]},
  {p:[cx,0.285,zFrontWall],up:[0,0,1]},
  {p:[cx,0.440,zFrontWall-0.004],up:[0,0.68,0.73]},
  {p:[cx,lidSurfY,0.340],up:[0,1,0]},
  {p:[cx,lidSurfY,0.085],up:[0,1,0]},
  {p:[cx,lidSurfY,-0.175],up:[0,1,0]},
  {p:[cx,0.440,zBackWall+0.004],up:[0,0.68,-0.73]},
  {p:[cx,0.275,zBackWall],up:[0,0,-1]},
  {p:[cx,0.115,zBackWall],up:[0,0,-1]},
 ],spec);

 // Transverse cross-strap (left side wall -> across lid center -> right side wall)
 addOrigamiSash(bound,[
  {p:[-halfLidW,0.100,0.085],up:[-1,0,0]},
  {p:[-halfLidW,0.280,0.085],up:[-1,0,0]},
  {p:[-halfLidW+0.005,0.442,0.085],up:[-0.72,0.69,0]},
  {p:[-0.310,lidSurfY+0.003,0.085],up:[0,1,0]},
  {p:[cx,lidSurfY+0.004,0.085],up:[0,1,0]},
  {p:[0.310,lidSurfY+0.003,0.085],up:[0,1,0]},
  {p:[halfLidW-0.005,0.442,0.085],up:[0.72,0.69,0]},
  {p:[halfLidW,0.280,0.085],up:[1,0,0]},
  {p:[halfLidW,0.100,0.085],up:[1,0,0]},
 ],spec);

 buildBowKnot(bound,spec,cx);
 addBraidedCord(bound,[[cx,.365,front+.052],[.285,.406,.442],relay,eye,knot],spec.cordRadius);

 // Loose: the bow leaves the lid; broad ends hang off the box and pool on solid cave paper.
 const gPt=(x:number,z:number,lift=0.003):SashStation=>({
  p:[x,floor(x,z)+lift,z],
  up:[0,1,0],
 });

 // Left draped primary sash: slips off lower-left plinth shoulder onto wide left floor arc
 addOrigamiSash(loose,[
  {p:[-0.452,0.172,0.075],up:[-0.86,0.51,0]},
  {p:[-0.515,floor(-0.515,0.135)+0.062,0.135],up:[-0.48,0.88,0]},
  gPt(-0.585,0.205),
  gPt(-0.715,0.330),
  gPt(-0.825,0.485),
  gPt(-0.770,0.665),
 ],spec,true);

 // Left secondary uncoiled tail fanning backward-left on solid floor
 addOrigamiSash(loose,[
  gPt(-0.525,0.055,0.006),
  gPt(-0.655,-0.035),
  gPt(-0.765,-0.115),
 ],spec,true);

 // Right draped primary sash: slips off lower-right plinth shoulder onto wide right floor arc
 addOrigamiSash(loose,[
  {p:[0.452,0.174,0.090],up:[0.86,0.51,0]},
  {p:[0.520,floor(0.520,0.155)+0.064,0.155],up:[0.48,0.88,0]},
  gPt(0.595,0.230),
  gPt(0.735,0.370),
  gPt(0.845,0.535),
  gPt(0.795,0.715),
 ],spec,true);

 // Right secondary uncoiled tail fanning backward-right on solid floor
 addOrigamiSash(loose,[
  gPt(0.530,0.050,0.006),
  gPt(0.665,-0.045),
  gPt(0.775,-0.125),
 ],spec,true);

 // Front unlatched sash apron lying flat on the floor ahead of the brass clasp
 addOrigamiSash(loose,[
  {p:[-0.045,0.142,front+0.046],up:[0,0.45,0.89]},
  gPt(-0.110,0.515),
  gPt(-0.215,0.675),
  gPt(-0.035,0.815),
 ],spec,true);

 // Slack waterfall delivery cord dropped completely onto the cove floor beside the pin bases
 const fCord=(x:number,z:number):Vec=>[x,floor(x,z)+spec.cordRadius*0.82,z];
 addBraidedCord(loose,[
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
}
