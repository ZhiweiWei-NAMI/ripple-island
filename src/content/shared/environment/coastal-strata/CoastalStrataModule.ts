import*as THREE from 'three';
export const ISLAND_IDS=['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern','lighthouse-center'] as const;
export type IslandId=(typeof ISLAND_IDS)[number];
export const COASTAL_STRATA_VARIANTS=['straight-cliff-4m','convex-headland','stepped-terrace-wall'] as const;
export type CoastalStrataVariant=(typeof COASTAL_STRATA_VARIANTS)[number];
export const COASTAL_STRATA_STATES=['calm-dry','high-tide-wet'] as const;
export type CoastalStrataState=(typeof COASTAL_STRATA_STATES)[number];
export const COASTAL_STRATA_ANCHORS=['baseCenter','cliffTopCenter','snapLeft','snapRight','waterlineLip','overhangEdge'] as const;
export type CoastalStrataAnchorName=(typeof COASTAL_STRATA_ANCHORS)[number];
export type Vec3Tuple=readonly [number,number,number];
export type PointXZTuple=readonly [number,number];
export type CoastalStrataThemePalette=Readonly<{
 turfTop:string;turfRimShade:string;overhangSoffit:string;
 stratumUpper:string;stratumMidHi:string;stratumMidLo:string;stratumLower:string;
 benchLedge:string;wetSkirtRock:string;wetSkirtDeep:string;
 cutEdgeLight:string;cutEdgeCore:string;
}>;
export type CoastalStrataBarrierBox=Readonly<{
 id:string;min:Vec3Tuple;max:Vec3Tuple;
 tag:'cliff-wall-barrier' | 'headland-prow-barrier' | 'waterline-skirt';
 blocksMovement:true;blocksCameraClip:true;
}>;
export type CoastalStrataNavCollisionProxy=Readonly<{
 spanWidthM:4.0;cliffHeightM:2.4;
 seamlessSnapLeft:Vec3Tuple;seamlessSnapRight:Vec3Tuple;
 waterlineElevationM:number;upperPlateauWalkable:true;upperPlateauY:2.4;
 upperPlateauPolygonXZ:ReadonlyArray<PointXZTuple>;
 dropOffGuardPolylineXZ:ReadonlyArray<PointXZTuple>;
 barrierBoxes:ReadonlyArray<CoastalStrataBarrierBox>;
}>;
export type CoastalStrataBudgetStats=Readonly<{
 assetId:'A066';code:'E02';variant:CoastalStrataVariant;theme:IslandId;state:CoastalStrataState;
 triangles:number;surfaceTriangles:number;cutEdgeTriangles:number;vertices:number;
 bones:0;materials:2;meshes:1;drawCalls:2;
 degenerateTriangles:number;flippedTriangles:number;
 minY:number;maxY:number;seamlessEndProfileDeltaM:number;withinBudget:boolean;
}>;
export type CoastalStrataOptions=Readonly<{ variant?:CoastalStrataVariant;theme?:IslandId;state?:CoastalStrataState }>;
export type CoastalStrataPlacement=Readonly<{ x:number;y?:number;z:number;yawRad?:number;scale?:number;tintHex?:string }>;
export type CoastalStrataBatchOptions=Readonly<{ variant?:CoastalStrataVariant;theme?:IslandId;state?:CoastalStrataState }>;
export type CoastalStrataBatchBudgetStats=Readonly<{
 assetId:'A066';code:'E02';variant:CoastalStrataVariant;theme:IslandId;state:CoastalStrataState;
 instanceCount:number;trianglesPerInstance:number;totalRenderedTriangles:number;
 bones:0;materials:2;instancedMeshes:1;drawCalls:2;
}>;
export interface CoastalStrataBatch {
 readonly root:THREE.Group;
 readonly instancedMesh:THREE.InstancedMesh;
 readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
 setTheme(islandId:IslandId):void;
 getTheme():IslandId;
 setState(state:CoastalStrataState):void;
 getState():CoastalStrataState;
 getBudgetStats():CoastalStrataBatchBudgetStats;
 dispose():void;
}
export type CoastalStrataBuildResult=Readonly<{
 geometry:THREE.BufferGeometry;surfaceTriangles:number;cutEdgeTriangles:number;
 degenerateTriangles:number;flippedTriangles:number;
 minY:number;maxY:number;seamlessEndProfileDeltaM:number;
 centerWaterlineZ:number;centerOverhangZ:number;
}>;
export const CLIFF_SPAN_M=4.0;
export const CLIFF_HALF_SPAN_M=2.0;
export const CLIFF_TOP_Y_M=2.4;
const Z_BACK=-0.82;
const PW='#FAF6EE';
const PC='#EFE7D8';
const mkC=(
 turfTop:string,turfRimShade:string,overhangSoffit:string,
 stratumUpper:string,stratumMidHi:string,stratumMidLo:string,stratumLower:string,
 benchLedge:string,wetSkirtRock:string,wetSkirtDeep:string,
):CoastalStrataThemePalette =>
 Object.freeze({
  turfTop,turfRimShade,overhangSoffit,stratumUpper,stratumMidHi,stratumMidLo,
  stratumLower,benchLedge,wetSkirtRock,wetSkirtDeep,cutEdgeLight:PW,cutEdgeCore:PC,
 });
export const COASTAL_STRATA_THEMES:Readonly<Record<IslandId,CoastalStrataThemePalette>>=Object.freeze({
 'morning-moss':mkC('#7AB872','#5A9658','#B8A68B','#DAC9AC','#C9B697','#B6A283','#9F8C6F','#839E6E','#5B6961','#45524B'),
 'moon-shell':mkC('#F2CE80','#D9B05F','#CCA35C','#F4D58D','#E5BE6E','#D3A654','#BC8D3F','#E8C679','#5D797D','#425B60'),
 'purple-bell':mkC('#A893BC','#8B74A0','#7C6690','#9B85AE','#88729B','#745E87','#614B73','#917BA4','#4A3B5C','#372A46'),
 'red-maple':mkC('#DE6B52','#B84C38','#AD604B','#DF8E74','#CC765C','#B65F48','#9D4B38','#C6694F','#6B352C','#51251E'),
 'wind-lantern':mkC('#90BA70','#6E9952','#CAB99B','#F2E6CC','#E3D4B5','#D1C09E','#BBA886','#A7B97B','#786C57','#5C5241'),
 'lighthouse-center':mkC('#7FB677','#5C9358','#C8B696','#EAD8B4','#669BA6','#DBC6A0','#4E838F','#74A985','#38646F','#284B54'),
});
function freezeDeep<T>(obj:T):T {
 if (obj&&typeof obj==='object'&&!Object.isFrozen(obj)) {
  Object.freeze(obj);
  for (const val of Object.values(obj as Record<string,unknown>)) freezeDeep(val);
 }
 return obj;
}
interface TriB { p:number[];n:number[];c:number[];u:number[] }
class SB {
 private readonly bk:[TriB,TriB]=[{ p:[],n:[],c:[],u:[] },{ p:[],n:[],c:[],u:[] }];
 private readonly cols=new Map<string,THREE.Color>();
 public degen=0;
 public tri(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,hint:Vec3Tuple,hex:string,grp:0 | 1,gain=1):void {
  let p0=a,p1=b,p2=c;
  const ux=p1[0]-p0[0],uy=p1[1]-p0[1],uz=p1[2]-p0[2];
  const vx=p2[0]-p0[0],vy=p2[1]-p0[1],vz=p2[2]-p0[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
  const len=Math.hypot(nx,ny,nz);
  if (len < 1e-8) { this.degen += 1;return;}
  if (nx*hint[0]+ny*hint[1]+nz*hint[2] < 0) {
  const t=p1;p1=p2;p2=t;nx=-nx;ny=-ny;nz=-nz;
  }
  nx /= len;ny /= len;nz /= len;
  let base=this.cols.get(hex);
  if (!base) { base=new THREE.Color(hex);this.cols.set(hex,base);}
  const cr=Math.min(1,Math.max(0,base.r*gain));
  const cg=Math.min(1,Math.max(0,base.g*gain));
  const cb=Math.min(1,Math.max(0,base.b*gain));
  const ax=Math.abs(nx),ay=Math.abs(ny),az=Math.abs(nz),dst=this.bk[grp];
  for (const v of [p0,p1,p2]) {
  dst.p.push(v[0],v[1],v[2]);
  dst.n.push(nx,ny,nz);
  dst.c.push(cr,cg,cb);
  dst.u.push(
  (ay >= ax&&ay >= az?v[0] :ax >= az?v[2] :v[0])*0.25+0.5,
  (ay >= ax&&ay >= az?v[2] :v[1])*0.25+0.5,
  );
  }
 }
 public quad(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,d:Vec3Tuple,hint:Vec3Tuple,hex:string,grp:0 | 1,gain=1):void {
  this.tri(a,b,c,hint,hex,grp,gain);
  this.tri(a,c,d,hint,hex,grp,gain);
 }
 public build(seamlessDelta:number,centerWaterlineZ:number,centerOverhangZ:number):CoastalStrataBuildResult {
  const [b0,b1]=this.bk,v0=b0.p.length/3,v1=b1.p.length/3;
  const cat=(x:number[],y:number[]):Float32Array => {
  const o=new Float32Array(x.length+y.length);o.set(x,0);o.set(y,x.length);return o;
  };
  const pos=cat(b0.p,b1.p),nrm=cat(b0.n,b1.n),col=cat(b0.c,b1.c),uv=cat(b0.u,b1.u);
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.addGroup(0,v0,0);g.addGroup(v0,v1,1);
  g.computeBoundingBox();g.computeBoundingSphere();
  let flipped=0,degen=this.degen,minY=Infinity,maxY=-Infinity;
  for (let i=0;i < pos.length;i += 3) {
  if (pos[i+1] < minY) minY=pos[i+1];
  if (pos[i+1] > maxY) maxY=pos[i+1];
  }
  for (let i=0;i < pos.length;i += 9) {
  const ux=pos[i+3]-pos[i],uy=pos[i+4]-pos[i+1],uz=pos[i+5]-pos[i+2];
  const vx=pos[i+6]-pos[i],vy=pos[i+7]-pos[i+1],vz=pos[i+8]-pos[i+2];
  const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx;
  if (Math.hypot(cx,cy,cz) < 1e-8) degen += 1;
  else if (cx*nrm[i]+cy*nrm[i+1]+cz*nrm[i+2] <= 0) flipped += 1;
  }
  return {
  geometry:g,surfaceTriangles:v0/3,cutEdgeTriangles:v1/3,
  degenerateTriangles:degen,flippedTriangles:flipped,
  minY:Number((Number.isFinite(minY)?minY :0).toFixed(6)),
  maxY:Number((Number.isFinite(maxY)?maxY :0).toFixed(6)),
  seamlessEndProfileDeltaM:Number(seamlessDelta.toFixed(6)),
  centerWaterlineZ:Number(centerWaterlineZ.toFixed(4)),
  centerOverhangZ:Number(centerOverhangZ.toFixed(4)),
  };
 }
}
interface ProfSt { readonly y:number;readonly z:number }
interface BandSt { readonly grp:0 | 1;readonly color:string;readonly alt?:string;readonly gain?:number }
function addToeRock(
 bd:SB,cx:number,cz:number,rx:number,rz:number,h:number,yaw:number,
 rCol:string,cCol:string,wg:number,
):void {
 const cs=Math.cos(yaw),sn=Math.sin(yaw),y0=0.003;
 const tr=(lx:number,ly:number,lz:number):Vec3Tuple => [cx+lx*cs-lz*sn,ly,cz+lx*sn+lz*cs];
 const raw:readonly PointXZTuple[]=[[rx,0],[rx*0.35,rz],[-rx*0.85,rz*0.68],[-rx*0.92,-rz*0.62],[rx*0.42,-rz*0.88]];
 const bP=raw.map(([x,z]) => tr(x,y0,z)),mP=raw.map(([x,z]) => tr(x*0.86,h*0.78,z*0.86));
 const tP=raw.map(([x,z]) => tr(x*0.66,h*0.94,z*0.66)),ap=tr(-rx*0.06,h,rz*0.04);
 for (let i=0;i < 5;i += 1) {
  const j=(i+1) % 5,mx=(bP[i][0]+bP[j][0])*0.5-cx,mz=(bP[i][2]+bP[j][2])*0.5-cz,l=Math.hypot(mx,mz)||1;
  bd.tri([cx,y0,cz],bP[j],bP[i],[0,-1,0],rCol,0,0.82*wg);
  bd.quad(bP[i],bP[j],mP[j],mP[i],[mx/l,0.22,mz/l],rCol,0,(i % 2===0?1 :0.93)*wg);
  bd.quad(mP[i],mP[j],tP[j],tP[i],[mx/l,0.68,mz/l],i % 2===0?PW :PC,1);
  bd.tri(ap,tP[i],tP[j],[0,1,0],cCol,0,wg);
 }
}
function addTuft(bd:SB,cx:number,by:number,cz:number,yaw:number,len:number,hw:number,lift:number,pal:CoastalStrataThemePalette):void {
 const cs=Math.cos(yaw),sn=Math.sin(yaw),th=0.01;
 const w=(lx:number,ly:number,lz:number):Vec3Tuple => [cx+lx*cs-lz*sn,by+ly,cz+lx*sn+lz*cs];
 const bR=[w(0,0,-len*0.32),w(hw,0,len*0.08),w(0,0,len*0.68),w(-hw,0,len*0.08)];
 const tR=[w(0,th,-len*0.3),w(hw*0.93,lift*0.35+th,len*0.08),w(0,lift+th,len*0.65),w(-hw*0.93,lift*0.35+th,len*0.08)];
 const sp=w(0,lift*0.65+th*1.45,len*0.16);
 for (let i=0;i < 4;i += 1) {
  const j=(i+1) % 4,mx=(bR[i][0]+bR[j][0])*0.5-cx,mz=(bR[i][2]+bR[j][2])*0.5-cz,h=Math.hypot(mx,mz)||1;
  bd.quad(bR[i],bR[j],tR[j],tR[i],[mx/h,0.16,mz/h],i % 2===0?PW :PC,1);
 }
 bd.tri(tR[0],tR[1],sp,[0,1,0],pal.turfTop,0,1.04);
 bd.tri(tR[1],tR[2],sp,[0,1,0],pal.turfTop,0,0.98);
 bd.tri(tR[2],tR[3],sp,[0,1,0],pal.turfRimShade,0,0.98);
 bd.tri(tR[3],tR[0],sp,[0,1,0],pal.turfRimShade,0,0.94);
 bd.tri(bR[0],bR[3],bR[2],[0,-1,0],pal.turfRimShade,0,0.88);
 bd.tri(bR[0],bR[2],bR[1],[0,-1,0],pal.turfRimShade,0,0.88);
}
function colProfile(idx:number,nx:number,variant:CoastalStrataVariant):ProfSt[] {
 const isEnd=idx===0||idx===nx,u=isEnd?0 :idx/nx,tau=Math.PI*2;
 const w1=Math.sin(tau*u+0.35),w2=Math.sin(2*tau*u-0.5),w3=Math.cos(3*tau*u+0.4);
 const rib=isEnd?0 :(idx % 2===1?1 :-0.75)*0.052;
 const env=isEnd?0 :Math.pow(Math.sin(Math.PI*(idx/nx)),1.15);
 const hBulge=variant==='convex-headland'?0.56*env :0,tStep=variant==='stepped-terrace-wall'?env :0;
 const base:readonly [number,number,number,number][]=[
  [0.0,0.62,1.0,0.0],[0.25,0.54,0.95,0.014],[0.29,0.515,0.94,0.014],
  [0.33,0.41+0.14*tStep,0.9,0.016],[0.68,0.35+0.13*tStep,0.86,0.022],
  [0.72,0.33+0.13*tStep,0.85,0.022],[0.76,0.22+0.04*tStep,0.8,0.02],
  [1.12,0.17+0.04*tStep,0.76,0.026],[1.16,0.15+0.18*tStep,0.75,0.026],
  [1.21,0.05+0.05*tStep,0.7,0.022],[1.6,0.01+0.04*tStep,0.66,0.024],
  [1.64,-0.01+0.04*tStep,0.65,0.024],[1.69,-0.09-0.05*tStep,0.6,0.018],
  [2.09,-0.13-0.06*tStep,0.55,0.016],[2.16,-0.08-0.05*tStep,0.55,0.014],
  [2.26,0.12-0.03*tStep,0.62,0.012],[2.33,0.135-0.03*tStep,0.62,0.01],
  [CLIFF_TOP_Y_M,0.085-0.03*tStep,0.6,0.0],
 ];
 const out:ProfSt[]=[];
 let py=-0.01;
 for (let s=0;s < base.length;s += 1) {
  const [by,bz,bw,ya]=base[s];
  const wz=0.068*w1+0.036*w2+0.018*w3+rib*(0.55+0.45*bw);
  const sz=variant==='stepped-terrace-wall'&&!isEnd?(Math.floor((idx/nx)*4) % 2===0?0.038 :-0.032)*env :0;
  const ry=s===0?0 :s===base.length-1?CLIFF_TOP_Y_M :by+ya*(0.65*w1-0.35*w2);
  const y=s===0?0 :s===base.length-1?CLIFF_TOP_Y_M :Math.max(py+0.022,ry);
  py=y;
  out.push({ y:Number(y.toFixed(5)),z:Number((bz+wz+sz+hBulge*bw).toFixed(5)) });
 }
 return out;
}
export function buildCoastalStrataGeometry(
 variant:CoastalStrataVariant,theme:IslandId,state:CoastalStrataState,
):CoastalStrataBuildResult {
 const pal=COASTAL_STRATA_THEMES[theme],hiTide=state==='high-tide-wet';
 const nx=variant==='convex-headland'?14 :variant==='stepped-terrace-wall'?13 :12;
 const xs=Array.from({ length:nx+1 },(_,i) =>
  i===0?-CLIFF_HALF_SPAN_M :i===nx?CLIFF_HALF_SPAN_M :
  Number((-CLIFF_HALF_SPAN_M+(CLIFF_SPAN_M*i)/nx+(i % 2===0?0.014 :-0.014)*Math.sin((Math.PI*i)/nx)).toFixed(5)),
 );
 const cols=Array.from({ length:nx+1 },(_,i) => colProfile(i,nx,variant));
 let delta=0;
 for (let j=0;j < cols[0].length;j += 1) {
  delta=Math.max(delta,Math.abs(cols[0][j].y-cols[nx][j].y),Math.abs(cols[0][j].z-cols[nx][j].z));
 }
 const styles:readonly BandSt[]=[
  { grp:0,color:pal.wetSkirtDeep,alt:pal.wetSkirtRock,gain:hiTide?0.88:0.96 },
  { grp:1,color:PC,alt:PW },
  { grp:0,color:hiTide?pal.wetSkirtRock:pal.benchLedge,gain:hiTide?0.9:0.98 },
  { grp:0,color:hiTide?pal.wetSkirtRock:pal.stratumLower,gain:hiTide?0.91:1.0 },
  { grp:1,color:PW,alt:PC },
  { grp:0,color:pal.benchLedge,gain:hiTide?0.94:1.0 },
  { grp:0,color:pal.stratumMidLo,gain:1.0 },
  { grp:1,color:PW },
  { grp:0,color:variant==='stepped-terrace-wall'?pal.turfTop:pal.benchLedge,alt:variant==='stepped-terrace-wall'?pal.turfRimShade:pal.benchLedge,gain:1.0 },
  { grp:0,color:pal.stratumMidHi,gain:1.0 },
  { grp:1,color:PW,alt:PC },
  { grp:0,color:pal.benchLedge,gain:1.02 },
  { grp:0,color:pal.stratumUpper,gain:1.02 },
  { grp:0,color:pal.overhangSoffit,gain:1.04 },
  { grp:0,color:pal.overhangSoffit,gain:1.08 },
  { grp:1,color:PW },
  { grp:0,color:pal.turfTop,alt:pal.turfRimShade,gain:1.02 },
  ];
 const bd=new SB(),kMax=cols[0].length-1;
 for (let i=0;i < nx;i += 1) {
  const xL=xs[i],xR=xs[i+1],cL=cols[i],cR=cols[i+1],dx=xR-xL;
  for (let j=0;j < kMax;j += 1) {
  const dyX=(cR[j].y-cL[j].y+cR[j+1].y-cL[j+1].y)*0.5;
  const dzX=(cR[j].z-cL[j].z+cR[j+1].z-cL[j+1].z)*0.5;
  const dyP=(cL[j+1].y-cL[j].y+cR[j+1].y-cR[j].y)*0.5;
  const dzP=(cL[j+1].z-cL[j].z+cR[j+1].z-cR[j].z)*0.5;
  const st=styles[j],cHex=i % 2===1&&st.alt?st.alt :st.color;
  bd.quad(
  [xL,cL[j].y,cL[j].z],[xR,cR[j].y,cR[j].z],[xR,cR[j+1].y,cR[j+1].z],[xL,cL[j+1].y,cL[j+1].z],
  [dyX*dzP-dzX*dyP,-dx*dzP,dx*dyP],cHex,st.grp,(st.gain ?? 1)*(st.grp===0?(i % 2===0?1.02 :0.95) :1),
  );
  }
  bd.quad([xL,CLIFF_TOP_Y_M,cL[kMax].z],[xR,CLIFF_TOP_Y_M,cR[kMax].z],[xR,CLIFF_TOP_Y_M,Z_BACK],[xL,CLIFF_TOP_Y_M,Z_BACK],[0,1,0],i % 2===0?pal.turfTop :pal.turfRimShade,0,1.02);
  bd.quad([xL,0,Z_BACK],[xR,0,Z_BACK],[xR,0,cR[0].z],[xL,0,cL[0].z],[0,-1,0],pal.wetSkirtDeep,0,0.86);
  if (i===0) {
  for (let j=0;j < kMax;j += 1) {
   bd.tri([xR,0,Z_BACK],[xL,cL[j].y,Z_BACK],[xL,cL[j+1].y,Z_BACK],[0,0,-1],pal.stratumMidLo,0,0.9);
  }
  bd.tri([xR,0,Z_BACK],[xL,CLIFF_TOP_Y_M,Z_BACK],[xR,CLIFF_TOP_Y_M,Z_BACK],[0,0,-1],pal.stratumMidLo,0,0.9);
  } else if (i===nx-1) {
  for (let j=0;j < kMax;j += 1) {
   bd.tri([xL,0,Z_BACK],[xR,cR[j+1].y,Z_BACK],[xR,cR[j].y,Z_BACK],[0,0,-1],pal.stratumMidLo,0,0.9);
  }
  bd.tri([xL,0,Z_BACK],[xL,CLIFF_TOP_Y_M,Z_BACK],[xR,CLIFF_TOP_Y_M,Z_BACK],[0,0,-1],pal.stratumMidLo,0,0.9);
  } else {
  bd.quad([xR,0,Z_BACK],[xL,0,Z_BACK],[xL,CLIFF_TOP_Y_M,Z_BACK],[xR,CLIFF_TOP_Y_M,Z_BACK],[0,0,-1],pal.stratumMidLo,0,0.9);
  }
 }
 for (const [eIdx,xE,nS] of [[0,-CLIFF_HALF_SPAN_M,-1],[nx,CLIFF_HALF_SPAN_M,1]] as const) {
  const pr=cols[eIdx];
  for (let j=0;j < kMax;j += 1) {
  const st=styles[j];
  bd.quad(
  [xE,pr[j].y,Z_BACK],[xE,pr[j].y,pr[j].z],[xE,pr[j+1].y,pr[j+1].z],[xE,pr[j+1].y,Z_BACK],
  [nS,0,0],st.grp===1?PC :st.color,st.grp,st.grp===1?1.0 :0.93,
  );
  }
 }
 const zFrontAt=(xq:number):number => {
  const xc=Math.max(-CLIFF_HALF_SPAN_M,Math.min(CLIFF_HALF_SPAN_M,xq));
  for (let k=0;k < nx;k += 1) {
  if (xc >= xs[k]&&xc <= xs[k+1]) {
   const t=(xc-xs[k])/Math.max(1e-6,xs[k+1]-xs[k]);
   return cols[k][kMax].z+t*(cols[k+1][kMax].z-cols[k][kMax].z);
  }
  }
  return cols[0][kMax].z;
 };
 const safeTuftCz=(xc:number,margin=0.28):number =>
  Math.min(zFrontAt(xc-0.2),zFrontAt(xc),zFrontAt(xc+0.2))-margin;
 const wg=hiTide?0.88 :0.98;
 if (variant==='straight-cliff-4m') {
  addToeRock(bd,-0.82,0.68,0.28,0.22,0.27,0.28,pal.wetSkirtRock,pal.stratumLower,wg);
  addToeRock(bd,0.94,0.64,0.24,0.2,0.23,-0.42,pal.wetSkirtDeep,pal.stratumMidLo,wg);
 } else if (variant==='convex-headland') {
  addToeRock(bd,-0.34,1.18,0.32,0.24,0.31,0.36,pal.wetSkirtRock,pal.stratumLower,wg);
  addToeRock(bd,0.42,1.14,0.27,0.21,0.26,-0.48,pal.wetSkirtDeep,pal.stratumMidLo,wg);
  addTuft(bd,0.04,CLIFF_TOP_Y_M-0.001,safeTuftCz(0.04,0.28),0.12,0.24,0.095,0.01,pal);
 } else {
  addToeRock(bd,0.08,0.72,0.3,0.22,0.26,0.14,pal.wetSkirtRock,pal.benchLedge,wg);
  addTuft(bd,0.56,CLIFF_TOP_Y_M-0.001,safeTuftCz(0.56,0.28),-0.22,0.23,0.09,0.01,pal);
 }
 const mid=cols[Math.floor(nx*0.5)];
 return bd.build(delta,hiTide?mid[4].z :mid[1].z,mid[16].z);
}
function attachCliffShader(mat:THREE.MeshStandardMaterial,fl:readonly [number,number,number],lockEdge:boolean):void {
 mat.onBeforeCompile=(sh) => {
  if (lockEdge) {
  sh.vertexShader=sh.vertexShader.replace(
  '#include <color_vertex>',
  '#if defined( USE_COLOR_ALPHA )\n vColor=vec4( 1.0 );\n#elif defined( USE_COLOR )||defined( USE_INSTANCING_COLOR )||defined( USE_BATCHING_COLOR )\n vColor=vec3( 1.0 );\n#endif\n#ifdef USE_COLOR\n vColor *= color;\n#endif',
  );
  }
  sh.fragmentShader=sh.fragmentShader.replace(
  '#include <lights_fragment_end>',
  `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse=max( reflectedLight.indirectDiffuse,diffuseColor.rgb*vec3( ${fl[0].toFixed(3)},${fl[1].toFixed(3)},${fl[2].toFixed(3)} ) );`,
  );
 };
}
export function createCoastalStrataMaterials(
 state:CoastalStrataState='calm-dry',
):[THREE.MeshStandardMaterial,THREE.MeshStandardMaterial] {
 const wet=state==='high-tide-wet';
 const sM=new THREE.MeshStandardMaterial({
  name:'ripple-coastal-strata-paper-surface',vertexColors:true,flatShading:true,side:THREE.FrontSide,
  roughness:wet?0.58 :0.85,metalness:0.03,
 });
 attachCliffShader(sM,[0.3,0.286,0.268],false);
 sM.customProgramCacheKey=() => 'ripple-a066-coastal-strata-surface-v1';
 const cM=new THREE.MeshStandardMaterial({
  name:'ripple-coastal-strata-paper-cut-edge',color:new THREE.Color(PW),vertexColors:true,flatShading:true,
  side:THREE.FrontSide,roughness:wet?0.62 :0.73,metalness:0.01,
  emissive:new THREE.Color(PW),emissiveIntensity:0.08,
 });
 attachCliffShader(cM,[0.44,0.425,0.404],true);
 cM.customProgramCacheKey=() => 'ripple-a066-coastal-strata-cutedge-v1';
 return [sM,cM];
}
function cliffNavAndAnchors(variant:CoastalStrataVariant,state:CoastalStrataState,wZ:number,oZ:number) {
 const wY=state==='high-tide-wet'?0.68 :0.26;
 const fZ=variant==='convex-headland'?1.24 :variant==='stepped-terrace-wall'?0.78 :0.72;
 const bZ=variant==='convex-headland'?0.44 :variant==='stepped-terrace-wall'?0.06 :0.09;
 const anchors=freezeDeep<Record<CoastalStrataAnchorName,Vec3Tuple>>({
  baseCenter:[0,0,0],cliffTopCenter:[0,CLIFF_TOP_Y_M,-0.36],
  snapLeft:[-CLIFF_HALF_SPAN_M,0,0],snapRight:[CLIFF_HALF_SPAN_M,0,0],
  waterlineLip:[0,wY,Number(wZ.toFixed(4))],overhangEdge:[0,2.33,Number(oZ.toFixed(4))],
 });
 const mZ=Number(((0.08+bZ)*0.5).toFixed(4));
 const proxy=freezeDeep<CoastalStrataNavCollisionProxy>({
  spanWidthM:4.0,cliffHeightM:2.4,
  seamlessSnapLeft:[-CLIFF_HALF_SPAN_M,0,0],seamlessSnapRight:[CLIFF_HALF_SPAN_M,0,0],
  waterlineElevationM:wY,upperPlateauWalkable:true,upperPlateauY:2.4,
  upperPlateauPolygonXZ:[[-CLIFF_HALF_SPAN_M,Z_BACK],[CLIFF_HALF_SPAN_M,Z_BACK],[CLIFF_HALF_SPAN_M,0.08],[0,bZ],[-CLIFF_HALF_SPAN_M,0.08]],
  dropOffGuardPolylineXZ:[[-CLIFF_HALF_SPAN_M,0.08],[-1.0,mZ],[0,bZ],[1.0,mZ],[CLIFF_HALF_SPAN_M,0.08]],
  barrierBoxes:[
  { id:`coastal-strata-wall-${variant}`,min:[-CLIFF_HALF_SPAN_M,0,-0.18],max:[CLIFF_HALF_SPAN_M,CLIFF_TOP_Y_M,fZ],tag:variant==='convex-headland'?'headland-prow-barrier' :'cliff-wall-barrier',blocksMovement:true,blocksCameraClip:true },
  { id:`coastal-strata-skirt-${variant}`,min:[-CLIFF_HALF_SPAN_M,0,0.25],max:[CLIFF_HALF_SPAN_M,wY,Number((fZ+0.14).toFixed(4))],tag:'waterline-skirt',blocksMovement:true,blocksCameraClip:true },
  ],
 });
 return { anchors,proxy };
}
export class CoastalStrataModule {
 public readonly root:THREE.Group;
 public readonly mesh:THREE.Mesh;
 public readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
 private variant:CoastalStrataVariant;
 private theme:IslandId;
 private state:CoastalStrataState;
 private meta:Omit<CoastalStrataBuildResult,'geometry'>;
 private dp=false;
 public constructor(opts:CoastalStrataOptions={}) {
  this.variant=opts.variant ?? 'straight-cliff-4m';
  this.theme=opts.theme ?? 'morning-moss';
  this.state=opts.state ?? 'calm-dry';
  this.materials=createCoastalStrataMaterials(this.state);
  const bt=buildCoastalStrataGeometry(this.variant,this.theme,this.state);
  this.meta=bt;
  this.mesh=new THREE.Mesh(bt.geometry,[this.materials[0],this.materials[1]]);
  this.mesh.name=`coastal-strata-mesh-${this.variant}`;
  this.mesh.castShadow=true;
  this.mesh.receiveShadow=true;
  this.root=new THREE.Group();
  this.root.name=`A066-E02-coastal-strata-${this.variant}`;
  this.root.add(this.mesh);
 }
 private rebuild():void {
  if (this.dp) return;
  const prev=this.mesh.geometry,bt=buildCoastalStrataGeometry(this.variant,this.theme,this.state);
  this.mesh.geometry=bt.geometry;
  this.mesh.name=`coastal-strata-mesh-${this.variant}`;
  this.meta=bt;
  prev.dispose();
 }
 public setTheme(islandId:IslandId):void { if (this.theme!==islandId) { this.theme=islandId;this.rebuild();} }
 public getTheme():IslandId { return this.theme;}
 public setState(state:CoastalStrataState):void {
  const wet=state==='high-tide-wet';
  this.materials[0].roughness=wet?0.58 :0.85;
  this.materials[1].roughness=wet?0.62 :0.73;
  if (this.state!==state) { this.state=state;this.rebuild();}
 }
 public getState():CoastalStrataState { return this.state;}
 public setVariant(variant:CoastalStrataVariant):void {
  if (this.variant!==variant) { this.variant=variant;this.root.name=`A066-E02-coastal-strata-${variant}`;this.rebuild();}
 }
 public getVariant():CoastalStrataVariant { return this.variant;}
 public getAnchors():Readonly<Record<CoastalStrataAnchorName,Vec3Tuple>> {
  return cliffNavAndAnchors(this.variant,this.state,this.meta.centerWaterlineZ,this.meta.centerOverhangZ).anchors;
 }
 public getAnchorWorldPosition(name:CoastalStrataAnchorName,target=new THREE.Vector3()):THREE.Vector3 {
  const a=this.getAnchors()[name];
  target.set(a[0],a[1],a[2]);
  this.root.updateWorldMatrix(true,false);
  return target.applyMatrix4(this.root.matrixWorld);
 }
 public getNavCollisionProxy():Readonly<CoastalStrataNavCollisionProxy> {
  return cliffNavAndAnchors(this.variant,this.state,this.meta.centerWaterlineZ,this.meta.centerOverhangZ).proxy;
 }
 public getBudgetStats():CoastalStrataBudgetStats {
  const { surfaceTriangles,cutEdgeTriangles,degenerateTriangles,flippedTriangles,minY,maxY,seamlessEndProfileDeltaM }=this.meta;
  const triangles=surfaceTriangles+cutEdgeTriangles,pos=this.mesh.geometry.getAttribute('position');
  return {
  assetId:'A066',code:'E02',variant:this.variant,theme:this.theme,state:this.state,
  triangles,surfaceTriangles,cutEdgeTriangles,vertices:pos?pos.count :0,
  bones:0,materials:2,meshes:1,drawCalls:2,degenerateTriangles,flippedTriangles,
  minY,maxY,seamlessEndProfileDeltaM,
  withinBudget:triangles >= 420&&triangles <= 760&&!degenerateTriangles&&!flippedTriangles&&Math.abs(minY) < 1e-5&&seamlessEndProfileDeltaM < 1e-6,
  };
 }
 public dispose():void {
  if (this.dp) return;
  this.dp=true;
  this.mesh.geometry.dispose();
  this.materials[0].dispose();
  this.materials[1].dispose();
  this.root.remove(this.mesh);
 }
}
export const createCoastalStrata=(options?:CoastalStrataOptions):CoastalStrataModule => new CoastalStrataModule(options);
export function createCoastalStrataBatch(
 placements:readonly CoastalStrataPlacement[],opts:CoastalStrataBatchOptions={},
):CoastalStrataBatch {
 const variant=opts.variant ?? 'straight-cliff-4m';
 let theme=opts.theme ?? 'morning-moss',state=opts.state ?? 'calm-dry';
 const cnt=Math.max(1,placements.length),materials=createCoastalStrataMaterials(state);
 let bt=buildCoastalStrataGeometry(variant,theme,state);
 const instancedMesh=new THREE.InstancedMesh(bt.geometry,[materials[0],materials[1]],cnt);
 instancedMesh.name=`A066-E02-coastal-strata-batch-${variant}-${cnt}`;
 instancedMesh.castShadow=true;
 instancedMesh.receiveShadow=true;
 const dm=new THREE.Object3D(),cTmp=new THREE.Color();
 let hasTint=false;
 for (let i=0;i < cnt;i += 1) {
  const p=placements[i] ?? { x:0,z:0 },sc=p.scale ?? 1;
  dm.position.set(p.x,p.y ?? 0,p.z);dm.rotation.set(0,p.yawRad ?? 0,0);dm.scale.set(sc,sc,sc);
  dm.updateMatrix();instancedMesh.setMatrixAt(i,dm.matrix);
  if (p.tintHex) hasTint=true;
 }
 if (hasTint) {
  for (let i=0;i < cnt;i += 1) {
  cTmp.set(placements[i]?.tintHex ?? '#FFFFFF');
  instancedMesh.setColorAt(i,cTmp);
  }
  if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate=true;
 }
 instancedMesh.instanceMatrix.needsUpdate=true;
 instancedMesh.computeBoundingSphere();
 const root=new THREE.Group();
 root.name='A066-E02-coastal-strata-batch-root';
 root.add(instancedMesh);
 let dp=false;
 const rf=():void => {
  const prev=instancedMesh.geometry;
  bt=buildCoastalStrataGeometry(variant,theme,state);
  instancedMesh.geometry=bt.geometry;
  prev.dispose();
 };
 return {
  root,instancedMesh,materials,
  setTheme(id:IslandId):void { if (!dp&&theme!==id) { theme=id;rf();} },
  getTheme:() => theme,
  setState(next:CoastalStrataState):void {
  if (dp) return;
  const wet=next==='high-tide-wet';
  materials[0].roughness=wet?0.58 :0.85;
  materials[1].roughness=wet?0.62 :0.73;
  if (state!==next) { state=next;rf();}
  },
  getState:() => state,
  getBudgetStats():CoastalStrataBatchBudgetStats {
  const tris=bt.surfaceTriangles+bt.cutEdgeTriangles;
  return {
  assetId:'A066',code:'E02',variant,theme,state,
  instanceCount:placements.length,trianglesPerInstance:tris,totalRenderedTriangles:tris*placements.length,
  bones:0,materials:2,instancedMeshes:1,drawCalls:2,
  };
  },
  dispose():void {
  if (dp) return;
  dp=true;instancedMesh.geometry.dispose();materials[0].dispose();materials[1].dispose();
  instancedMesh.dispose();root.remove(instancedMesh);
  },
 };
}
