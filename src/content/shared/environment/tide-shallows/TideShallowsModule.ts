import*as THREE from 'three';
export const ISLAND_IDS=['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern','lighthouse-center'] as const;
export type IslandId=(typeof ISLAND_IDS)[number];
export const TIDE_SHALLOWS_VARIANTS=['crescent-shore','tidal-sandbar-ford','reef-tide-pool'] as const;
export type TideShallowsVariant=(typeof TIDE_SHALLOWS_VARIANTS)[number];
export const TIDE_SHALLOWS_STATES=['low-tide','mid-tide','high-tide'] as const;
export type TideShallowsState=(typeof TIDE_SHALLOWS_STATES)[number];
export const TIDE_SHALLOWS_ANCHORS=['shoreEdge','fordCenter','foamCrest','seawardEdge','rippleSpot'] as const;
export type TideShallowsAnchorName=(typeof TIDE_SHALLOWS_ANCHORS)[number];
export type Vec3Tuple=readonly [number,number,number];
export type PointXZTuple=readonly [number,number];
type V3=Vec3Tuple;type P2=PointXZTuple;type TW=readonly [number,number,number,number];
export type TideShallowsThemePalette=Readonly<{ deepSea:string;midSea:string;shallowSea:string;clearRipple:string;drySand:string;wetSand:string;dampSandBed:string;reefStone:string;foamPaperWhite:string;cutEdgeCore:string;}>;
export type TideShallowsWaterZone=Readonly<{ id:string;waterSurfaceY:number;depthM:number;blocksFootTraffic:boolean;wadeable:boolean;boatNavigable:boolean;swimmable:false;polygonXZ:ReadonlyArray<P2>;}>;
export type TideShallowsNavCollisionProxy=Readonly<{ assetId:'A067';code:'E03';variant:TideShallowsVariant;state:TideShallowsState;fordPassable:boolean;waterlineY:number;sandCrestY:number;walkablePolygons:ReadonlyArray<ReadonlyArray<P2>>;waterZones:ReadonlyArray<TideShallowsWaterZone>;}>;
export type TideShallowsBudgetStats=Readonly<{ assetId:'A067';code:'E03';variant:TideShallowsVariant;theme:IslandId;state:TideShallowsState;triangles:number;surfaceTriangles:number;cutEdgeTriangles:number;vertices:number;bones:0;materials:2;meshes:1;drawCalls:2;degenerateTriangles:number;flippedTriangles:number;minY:number;maxY:number;withinBudget:boolean;}>;
export type TideShallowsOptions=Readonly<{ variant?:TideShallowsVariant;theme?:IslandId;state?:TideShallowsState;}>;
export type TideShallowsPlacement=Readonly<{ x:number;y?:number;z:number;yawRad?:number;scale?:number;}>;
export type TideShallowsBatchOptions=Readonly<{ variant?:TideShallowsVariant;theme?:IslandId;state?:TideShallowsState;}>;
export type TideShallowsBatchBudgetStats=Readonly<{ assetId:'A067';code:'E03';variant:TideShallowsVariant;theme:IslandId;state:TideShallowsState;instanceCount:number;trianglesPerInstance:number;totalRenderedTriangles:number;bones:0;materials:2;instancedMeshes:1;drawCalls:2;}>;
export interface TideShallowsBatch { readonly root:THREE.Group;readonly instancedMesh:THREE.InstancedMesh;readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];setTheme(islandId:IslandId):void;getTheme():IslandId;setState(state:TideShallowsState):void;getState():TideShallowsState;getBudgetStats():TideShallowsBatchBudgetStats;dispose():void;}
export type TideShallowsBuildResult=Readonly<{ geometry:THREE.BufferGeometry;restPositions:Float32Array;tideWeights:Float32Array;surfaceTriangles:number;cutEdgeTriangles:number;degenerateTriangles:number;flippedTriangles:number;minY:number;maxY:number;}>;

const { sin,cos,hypot,min,max,pow,PI,abs }=Math,PW='#FAF6EE',PC='#EFE7D8',W0:TW=[0,0,0,0],frz=Object.freeze,r4=(v:number):number=>+v.toFixed(4);
const rng=(n:number,a:number,b:number):number[]=>Array.from({ length:n+1 },(_,i)=>a+((b-a)*i)/n);
const mkT=(a:string,b:string,c:string,d:string,e:string,f:string,g:string,h:string):TideShallowsThemePalette =>
frz({ deepSea:a,midSea:b,shallowSea:c,clearRipple:d,drySand:e,wetSand:f,dampSandBed:g,reefStone:h,foamPaperWhite:PW,cutEdgeCore:PC });

export const TIDE_SHALLOWS_THEMES:Readonly<Record<IslandId,TideShallowsThemePalette>>=frz({
'morning-moss':mkT('#2D7A8B','#3C93A4','#56B1BF','#7CCDD6','#E4C079','#CEAA64','#B79351','#8C8879'),
'moon-shell':mkT('#2E7D8F','#3E96A8','#58B4C4','#7ECFD9','#E9C477','#D5AE63','#BE974E','#978C96'),
'purple-bell':mkT('#2C7388','#3B8BA0','#55A8BA','#7AC4D2','#DEC089','#C6A672','#A8895A','#857594'),
'red-maple':mkT('#2E798A','#3E92A2','#58AEBC','#7ECAD4','#E6B974','#CF9F5C','#B68548','#9D6A5B'),
'wind-lantern':mkT('#2F7E90','#3F98AA','#5AB6C6','#81D2DC','#ECD089','#D7B972','#BF9F5B','#A3967E'),
'lighthouse-center':mkT('#2E7D8F','#3E96A8','#58B4C4','#7ECFD9','#E7C57D','#D2AF68','#BA9653','#7E8E95'),
});

interface Bk { p:number[];n:number[];c:number[];u:number[];w:number[];}
class PG {
private readonly bk:[Bk,Bk]=[{ p:[],n:[],c:[],u:[],w:[] },{ p:[],n:[],c:[],u:[],w:[] }];
private readonly cols=new Map<string,THREE.Color>();
public degen=0;
public tri(a:V3,b:V3,c:V3,h:V3,hex:string,g:0 | 1,gn=1,wt:TW=W0):void {
let p0=a,p1=b,p2=c;
const ux=p1[0]-p0[0],uy=p1[1]-p0[1],uz=p1[2]-p0[2],vx=p2[0]-p0[0],vy=p2[1]-p0[1],vz=p2[2]-p0[2];
let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
const len=hypot(nx,ny,nz);
if (len < 1e-8) { this.degen += 1;return;}
if (nx*h[0]+ny*h[1]+nz*h[2] < 0) { const t=p1;p1=p2;p2=t;nx=-nx;ny=-ny;nz=-nz;}
nx /= len;ny /= len;nz /= len;
let co=this.cols.get(hex);
if (!co) { co=new THREE.Color(hex);this.cols.set(hex,co);}
const cr=min(1,co.r*gn),cg=min(1,co.g*gn),cb=min(1,co.b*gn),dst=this.bk[g],ay=abs(ny),ax=abs(nx),az=abs(nz);
for (const v of [p0,p1,p2]) {
dst.p.push(v[0],v[1],v[2]);dst.n.push(nx,ny,nz);dst.c.push(cr,cg,cb);
dst.u.push((ay>=ax&&ay>=az?v[0] :ax>=az?v[2] :v[0])*0.25+0.5,(ay>=ax&&ay>=az?v[2] :v[1])*0.25+0.5);
const m=v[1]<=1e-5?0 :1;dst.w.push(wt[0]*m,wt[1]*m,wt[2]*m,wt[3]);
}
}
public quad(a:V3,b:V3,c:V3,d:V3,h:V3,hex:string,g:0 | 1,gn=1,wt:TW=W0):void {
this.tri(a,b,c,h,hex,g,gn,wt);this.tri(a,c,d,h,hex,g,gn,wt);
}
public rib(inP:ReadonlyArray<P2>,outP:ReadonlyArray<P2>,y0:number,y1:number,tH:string,tG:0 | 1,iH:string,iG:0 | 1,oH:string,oG:0 | 1,bot=false,cl=false,wt:TW=W0):void {
const n=min(inP.length,outP.length),segs=cl?n :n-1;
for (let i=0;i < segs;i += 1) {
const j=(i+1) % n,ai=inP[i],aj=inP[j],bi=outP[i],bj=outP[j];
this.quad([ai[0],y1,ai[1]],[bi[0],y1,bi[1]],[bj[0],y1,bj[1]],[aj[0],y1,aj[1]],[0,1,0],tH,tG,i % 2===0?1 :0.985,wt);
if (bot) this.quad([ai[0],y0,ai[1]],[aj[0],y0,aj[1]],[bj[0],y0,bj[1]],[bi[0],y0,bi[1]],[0,-1,0],tH,0,0.78,W0);
const mix=0.5*(ai[0]+aj[0]),miz=0.5*(ai[1]+aj[1]),mox=0.5*(bi[0]+bj[0]),moz=0.5*(bi[1]+bj[1]);
let inx=-(aj[1]-ai[1]),inz=aj[0]-ai[0];
if (inx*(mox-mix)+inz*(moz-miz) > 0) { inx=-inx;inz=-inz;}
this.quad([ai[0],y0,ai[1]],[aj[0],y0,aj[1]],[aj[0],y1,aj[1]],[ai[0],y1,ai[1]],[inx,0,inz],iH,iG,0.96,wt);
let onx=-(bj[1]-bi[1]),onz=bj[0]-bi[0];
if (onx*(mix-mox)+onz*(miz-moz) > 0) { onx=-onx;onz=-onz;}
this.quad([bi[0],y0,bi[1]],[bj[0],y0,bj[1]],[bj[0],y1,bj[1]],[bi[0],y1,bi[1]],[onx,0,onz],oH,oG,0.94,wt);
}
if (!cl&&n>=2) {
for (const [a,b,ap,bp] of [[inP[0],outP[0],inP[1],outP[1]],[inP[n-1],outP[n-1],inP[n-2],outP[n-2]]] as const) {
const cx=0.5*(a[0]+b[0]),cz=0.5*(a[1]+b[1]),sx=0.25*(a[0]+b[0]+ap[0]+bp[0]),sz=0.25*(a[1]+b[1]+ap[1]+bp[1]);
let nx=-(b[1]-a[1]),nz=b[0]-a[0];
if (nx*(sx-cx)+nz*(sz-cz) > 0) { nx=-nx;nz=-nz;}
this.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],y1,b[1]],[a[0],y1,a[1]],[nx,0,nz],oH,oG,0.93,wt);
}
}
}
public disc(ring:ReadonlyArray<P2>,ctr:P2,y0:number,y1:number,tH:string,tG:0 | 1,wH:string,wG:0 | 1,bot=false,lift=0,wt:TW=W0):void {
const m=ring.length,cT:V3=[ctr[0],y1+lift,ctr[1]],cB:V3=[ctr[0],y0,ctr[1]];
for (let i=0;i < m;i += 1) {
const j=(i+1) % m,pi=ring[i],pj=ring[j];
this.tri(cT,[pi[0],y1,pi[1]],[pj[0],y1,pj[1]],[0,1,0],tH,tG,i % 2===0?1 :0.97,wt);
if (bot) this.tri(cB,[pj[0],y0,pj[1]],[pi[0],y0,pi[1]],[0,-1,0],tH,0,0.78,W0);
const mx=0.5*(pi[0]+pj[0]),mz=0.5*(pi[1]+pj[1]);
let nx=-(pj[1]-pi[1]),nz=pj[0]-pi[0];
if (nx*(mx-ctr[0])+nz*(mz-ctr[1]) < 0) { nx=-nx;nz=-nz;}
this.quad([pi[0],y0,pi[1]],[pj[0],y0,pj[1]],[pj[0],y1,pj[1]],[pi[0],y1,pi[1]],[nx,0,nz],wH,wG,0.95,wt);
}
}
public drop(cx:number,cz:number,y0:number,tk:number,rx:number,rz:number,yaw:number,wt:TW):void {
const cs=cos(yaw),sn=sin(yaw);
const pts:P2[]=[[1.15*rx,0],[0.42*rx,0.88*rz],[-0.52*rx,0.76*rz],[-0.96*rx,0],[-0.52*rx,-0.76*rz],[0.42*rx,-0.88*rz]]
.map(([lx,lz])=>[cx+lx*cs-lz*sn,cz+lx*sn+lz*cs]);
this.disc(pts,[cx,cz],y0,y0+tk,PW,1,PC,1,false,0,wt);
}
public build():TideShallowsBuildResult {
const [b0,b1]=this.bk,v0=b0.p.length/3,v1=b1.p.length/3;
const cat=(x:number[],y:number[])=>{ const o=new Float32Array(x.length+y.length);o.set(x,0);o.set(y,x.length);return o;};
const pos=cat(b0.p,b1.p),restPositions=new Float32Array(pos),nrm=cat(b0.n,b1.n),col=cat(b0.c,b1.c),uv=cat(b0.u,b1.u),tideWeights=cat(b0.w,b1.w);
const g=new THREE.BufferGeometry(),ba=(a:Float32Array,s:number)=>new THREE.BufferAttribute(a,s);
g.setAttribute('position',ba(pos,3));g.setAttribute('normal',ba(nrm,3));g.setAttribute('color',ba(col,3));g.setAttribute('uv',ba(uv,2));
g.addGroup(0,v0,0);g.addGroup(v0,v1,1);g.computeBoundingBox();g.computeBoundingSphere();
let flipped=0,degen=this.degen,minY=Infinity,maxY=-Infinity;
for (let i=0;i < pos.length;i += 3) { if (pos[i+1] < minY) minY=pos[i+1];if (pos[i+1] > maxY) maxY=pos[i+1];}
for (let i=0;i < pos.length;i += 9) {
const ux=pos[i+3]-pos[i],uy=pos[i+4]-pos[i+1],uz=pos[i+5]-pos[i+2];
const vx=pos[i+6]-pos[i],vy=pos[i+7]-pos[i+1],vz=pos[i+8]-pos[i+2];
const cx=uy*vz-uz*vy,cy=uz*vx-ux*vz,cz=ux*vy-uy*vx;
if (hypot(cx,cy,cz) < 1e-8) degen += 1;
else if (cx*nrm[i]+cy*nrm[i+1]+cz*nrm[i+2]<=0) flipped += 1;
}
return { geometry:g,restPositions,tideWeights,surfaceTriangles:v0/3,cutEdgeTriangles:v1/3,degenerateTriangles:degen,flippedTriangles:flipped,minY:+((Number.isFinite(minY)?minY :0).toFixed(6)),maxY:+((Number.isFinite(maxY)?maxY :0).toFixed(6)) };
}
}

const tAdv=(st:TideShallowsState):number=>(st==='low-tide'?-0.18 :st==='high-tide'?0.2 :0);

export function buildTideShallowsGeometry(variant:TideShallowsVariant,theme:IslandId,state:TideShallowsState):TideShallowsBuildResult {
const pal=TIDE_SHALLOWS_THEMES[theme],bd=new PG(),adv=tAdv(state);
const rS=(a:ReadonlyArray<P2>,b:ReadonlyArray<P2>,y0:number,y1:number,c:string,iH:string,iG:0 | 1,oH:string,wt:TW=W0,cl=false) =>
bd.rib(a,b,y0,y1,c,0,iH,iG,oH,1,false,cl,wt);
const rF=(a:ReadonlyArray<P2>,b:ReadonlyArray<P2>,y0:number,y1:number,wt:TW=W0,cl=false) =>
bd.rib(a,b,y0,y1,PW,1,PW,1,PC,1,false,cl,wt);

if (variant==='crescent-shore') {
const S=10,xs=rng(S,-1.92,1.92),arcZ=(x:number):number=>0.42*(x/1.92)*(x/1.92);
const sc=(i:number,f:number,a:number,p:number):number=>sin((i/S)*PI*f+p)*a;
bd.rib(xs.map((x)=>[x,-1.62+arcZ(x)*0.4]),xs.map((x)=>[x,1.64]),0,0.018,pal.deepSea,0,pal.dampSandBed,0,pal.deepSea,0,true);
let shF:P2[]=[],wetF:P2[]=[];
for (const [kx,zB,zF,ak,cA,fq,am,ph,y0,y1,col,iC,oC,wt] of [
[0.985,-1.59,1.18,0.3,0.35,5,0.065,0.2,0.018,0.035,pal.midSea,pal.midSea,PC,[0,0.0016,-0.008,0.2]],
[0.97,-1.56,0.72,0.52,0.62,5,0.075,0.9,0.035,0.052,pal.shallowSea,pal.shallowSea,PW,[0,0.002,-0.013,0.7]],
[0.955,-1.53,0.24,0.72,0.85,6,0.075,0.4,0.052,0.068,pal.clearRipple,pal.clearRipple,PW,[0,0.0024,-0.017,1.2]],
[0.94,-1.5,-0.28,0.88,1.05,4,0.05,0.3,0.068,0.086,pal.wetSand,pal.dampSandBed,PC,W0],
[0.92,-1.47,-0.74,0.45,1.08,3,0.04,0.8,0.086,0.106,pal.drySand,pal.wetSand,PW,W0],
] as const) {
const fr:P2[]=xs.map((x,i)=>[x*kx,zF-adv*ak+arcZ(x)*cA+sc(i,fq,am,ph)]);
if (y0===0.035) shF=fr;
if (y0===0.068) wetF=fr;
rS(xs.map((x)=>[x*kx,zB+arcZ(x)*0.4]),fr,y0,y1,col,iC,0,oC,wt);
}
rF(wetF.map(([wx,wz])=>[wx*0.985,wz+0.05]),wetF.map(([wx,wz],i)=>[wx*0.985,wz+0.19+(i % 2===0?0.055 :0.015)]),0.068,0.083,[0,0.0024,-0.017,1.2]);
const f2=shF.slice(1,10);
rF(f2.map(([sx,sz])=>[sx*0.96,sz-0.18]),f2.map(([sx,sz],k)=>[sx*0.96,sz-0.05-(k % 2===1?0 :0.03)]),0.052,0.067,[0,0.002,-0.013,0.7]);
const wA:TW=[0,0.0024,-0.017,1.2],wB:TW=[0,0.0016,-0.008,0.2];
for (const [dx,dz,y0,rx,rz,yw,wt] of [[-1.05,0.215-adv*0.8,0.068,0.09,0.048,0.18,wA],[0.46,0.13-adv*0.8,0.068,0.096,0.05,-0.18,wA],[-0.42,0.98-adv*0.44,0.035,0.11,0.06,0.18,wB],[1.08,1.04-adv*0.44,0.035,0.1,0.056,-0.38,wB]] as const) bd.drop(dx,dz,y0,0.015,rx,rz,yw,wt);
} else if (variant==='tidal-sandbar-ford') {
const zs=rng(10,-1.65,1.65),spX=(z:number):number=>0.22*sin((z/1.65)*PI*0.85),pn=(z:number):number=>0.68+0.32*pow(abs(z)/1.65,1.4);
bd.rib(zs.map((z)=>[-1.96,z]),zs.map((z)=>[1.96,z]),0,0.018,pal.deepSea,0,pal.deepSea,0,pal.deepSea,0,true);
const clW=state==='low-tide'?0.94 :state==='mid-tide'?0.98 :1.04;
for (const [hw,useP,fq,am,kz,y0,y1,col,eC,wt] of [
[1.56,0,1.4,0.055,0.99,0.018,0.035,pal.midSea,PC,[0.008,0.0016,0,0.2]],
[1.24,1,1.6,0.05,0.98,0.035,0.052,pal.shallowSea,PW,[0.011,0.002,0,0.6]],
[clW,1,1.7,0.04,0.97,0.052,0.068,pal.clearRipple,PW,[0.014,0.0024,0,1.0]],
] as const) {
rS(zs.map((z,i)=>[spX(z)-hw*(useP?pn(z) :1)-sin(i*fq)*am,z*kz]),zs.map((z,i)=>[spX(z)+hw*(useP?pn(z) :1)+cos(i*fq)*am,z*kz]),y0,y1,col,eC,1,eC,wt);
}
if (state!=='high-tide') {
const wH=state==='low-tide'?0.66 :0.46,dH=state==='low-tide'?0.44 :0.25;
rS(zs.map((z,i)=>[spX(z)-wH*pn(z)-sin(i*1.3)*0.025,z*0.96]),zs.map((z,i)=>[spX(z)+wH*pn(z)+cos(i*1.3)*0.025,z*0.96]),0.068,0.086,pal.wetSand,PC,1,PC);
rS(zs.map((z,i)=>[spX(z)-dH*pn(z)-sin(i*1.5)*0.02,z*0.95]),zs.map((z,i)=>[spX(z)+dH*pn(z)+cos(i*1.4)*0.02,z*0.95]),0.086,0.106,pal.drySand,PW,1,PW);
const fz=rng(8,-1.48,1.48),off=wH+0.05;
for (const sd of [-1,1] as const) {
const nr:P2[]=fz.map((z)=>[spX(z)+sd*off*pn(z),z]),fr:P2[]=fz.map((z,i)=>[spX(z)+sd*(off*pn(z)+0.12+(i % 2===0?0.035 :0)),z]);
rF(sd < 0?fr :nr,sd < 0?nr :fr,0.068,0.083,[-sd*0.012,0.0024,0,sd < 0?0.8 :1.4]);
}
} else {
for (const [zA,zB] of [[-1.56,-1.04],[1.04,1.56]] as const) {
const tz=rng(4,zA,zB);
rS(tz.map((z)=>[spX(z)-0.54,z]),tz.map((z)=>[spX(z)+0.54,z]),0.068,0.086,pal.wetSand,PC,1,PC);
rS(tz.map((z)=>[spX(z)-0.36,z*0.985]),tz.map((z)=>[spX(z)+0.36,z*0.985]),0.086,0.104,pal.drySand,PW,1,PW);
}
const fz=rng(8,-0.92,0.92);
for (const sd of [-1,1] as const) {
const a:P2[]=fz.map((z,i)=>[spX(z)+sd*(0.09+sin(i*1.5)*0.03),z]),b:P2[]=fz.map((z,i)=>[spX(z)+sd*(0.24+(i % 2===0?0.04 :0)),z]);
rF(sd < 0?b :a,sd < 0?a :b,0.068,0.084,[-sd*0.015,0.0026,0,sd < 0?0.7 :1.3]);
}
}
for (const [dx,dz,yw,ph,sx] of [[-1.35,-0.62,0.35,0.4,1],[1.34,0.58,-0.32,1.2,-1],[-1.38,0.78,0.22,0.7,1],[1.36,-0.74,-0.26,1.5,-1]] as const) bd.drop(dx,dz,0.035,0.015,0.1,0.055,yw,[0.01*sx,0.0018,0,ph]);
} else {
const N=16,scP=1-adv*0.18;
const rg=(rad:number,amp:number,fq:number,ph=0):P2[]=>Array.from({ length:N },(_,i)=>{ const a=(i/N)*PI*2,r=rad+sin(a*fq+ph)*amp;return [cos(a)*r,sin(a)*r];});
bd.disc(rg(1.86,0.05,5,0.2),[0,0],0,0.018,pal.deepSea,0,pal.deepSea,0,true);
for (const [rI,aI,fI,pI,rO,aO,fO,pO,y0,y1,col,eC,wt] of [
[0.42*scP,0.03,5,0.4,1.68,0.045,6,0.1,0.018,0.035,pal.midSea,PC,[0.006,0.0016,0.006,0.3]],
[0.7*scP,0.03,6,0.9,1.41,0.035,6,0.3,0.035,0.052,pal.shallowSea,PW,[0.009,0.002,0.009,0.8]],
[0.95*scP,0.03,7,0.5,1.33,0.025,7,0.5,0.052,0.068,pal.clearRipple,PW,[0.011,0.0022,0.011,1.1]],
] as const) rS(rg(rI,aI,fI,pI),rg(rO,aO,fO,pO),y0,y1,col,eC,1,eC,wt,true);
const wA=rng(10,-PI*0.92,PI*0.54);
rS(wA.map((a)=>[cos(a)*1.04,sin(a)*1.04]),wA.map((a)=>[cos(a)*1.28,sin(a)*1.28]),0.068,0.086,state==='high-tide'?pal.wetSand :pal.drySand,PW,1,PC);
const oA=Array.from({ length:14 },(_,i)=>(i/14)*PI*2);
rF(oA.map((a)=>[cos(a)*1.46,sin(a)*1.46]),oA.map((a,i)=>{ const r1=1.56+(i % 2===0?0.02 :0);return [cos(a)*r1,sin(a)*r1];}),0.035,0.05,[0.008,0.0018,0.008,0.5],true);
const iA=rng(8,0.25,0.25+PI*1.35),r0=0.76*scP;
rF(iA.map((a)=>[cos(a)*r0,sin(a)*r0]),iA.map((a)=>[cos(a)*(r0+0.095),sin(a)*(r0+0.095)]),0.052,0.067,[-0.008,0.002,0.008,0.9]);
for (const [ang,rad,h] of [[0.85,1.15,0.078],[1.58,1.16,0.094],[2.32,1.15,0.072]] as const) {
const cx=cos(ang)*rad,cz=sin(ang)*rad;
bd.disc(Array.from({ length:5 },(_,k)=>{ const ra=ang+(k/5)*PI*2,rr=k % 2===0?0.125 :0.108;return [cx+cos(ra)*rr,cz+sin(ra)*rr];}),[cx,cz],0.068,0.068+h,pal.reefStone,0,PC,1,false,0.018);
}
for (const [dx,dz,y0,yw,wt] of [[-0.18,0.14,0.018,0.4,[0.005,0.0015,0.005,0.4]],[0.51,-0.19,0.035,1.2,[-0.006,0.0018,0.006,0.9]],[-0.5,-0.2,0.035,-1.18,[0.006,0.0018,-0.006,1.3]]] as const) bd.drop(dx,dz,y0,0.014,0.086,0.048,yw,wt);
}
return bd.build();
}

function injectPaperAmbientFloor(mat:THREE.MeshStandardMaterial,floorVal:string,cacheKey:string):void {
mat.onBeforeCompile=(shader)=>{
shader.fragmentShader=shader.fragmentShader.replace(
'#include <opaque_fragment>',
`outgoingLight = max(outgoingLight, diffuseColor.rgb * ${floorVal});\n#include <opaque_fragment>`,
);
};
mat.customProgramCacheKey=()=>cacheKey;
}

const rgh=(st:TideShallowsState):number=>(st==='high-tide'?0.72 :st==='mid-tide'?0.75 :0.79);
export function createTideShallowsMaterials(state:TideShallowsState):[THREE.MeshStandardMaterial,THREE.MeshStandardMaterial] {
const s=new THREE.MeshStandardMaterial({ name:'ripple-a067-tide-shallows-paper-surface',vertexColors:true,flatShading:true,side:THREE.FrontSide,roughness:rgh(state),metalness:0.03 });
injectPaperAmbientFloor(s,'0.32','ripple-a067-tide-shallows-surface-v2');
const c=new THREE.MeshStandardMaterial({ name:'ripple-a067-tide-shallows-foam-cutedge',color:new THREE.Color(PW),vertexColors:true,flatShading:true,side:THREE.FrontSide,roughness:0.7,metalness:0.01,emissive:new THREE.Color(PW),emissiveIntensity:0.06 });
injectPaperAmbientFloor(c,'0.44','ripple-a067-tide-shallows-cutedge-v2');
return [s,c];
}

const rectXZ=(x0:number,x1:number,z0:number,z1:number):ReadonlyArray<P2>=>frz([[x0,z0],[x1,z0],[x1,z1],[x0,z1]] as const);
const mkWZ=(id:string,waterSurfaceY:number,depthM:number,blocksFootTraffic:boolean,wadeable:boolean,polygonXZ:ReadonlyArray<P2>):TideShallowsWaterZone =>
frz({ id,waterSurfaceY,depthM,blocksFootTraffic,wadeable,boatNavigable:false,swimmable:false,polygonXZ });

function nDat(variant:TideShallowsVariant,state:TideShallowsState):{ anchors:Readonly<Record<TideShallowsAnchorName,V3>>;proxy:Readonly<TideShallowsNavCollisionProxy> } {
const adv=tAdv(state),high=state==='high-tide';
if (variant==='crescent-shore') {
const wY=high?0.068 :state==='mid-tide'?0.058 :0.052,sfZ=r4(-0.28-adv*0.88);
return {
anchors:frz({ shoreEdge:[0,0.106,-1.16],fordCenter:[0,0.086,r4(-0.5-adv*0.55)],foamCrest:[0,0.083,r4(-0.18-adv*0.88)],seawardEdge:[0,0.018,1.56],rippleSpot:[0.46,0.068,r4(0.13-adv*0.8)] }),
proxy:frz({ assetId:'A067',code:'E03',variant,state,fordPassable:!high,waterlineY:wY,sandCrestY:0.106,walkablePolygons:frz([rectXZ(-1.78,1.78,-1.48,sfZ)]),waterZones:frz([mkWZ('crescent-shallows-sea',wY,high?0.42 :state==='mid-tide'?0.28 :0.18,high,!high,rectXZ(-1.88,1.88,sfZ,1.62))]) }),
};
}
if (variant==='tidal-sandbar-ford') {
const hW=state==='low-tide'?0.62 :0.42,wY=high?0.068 :state==='mid-tide'?0.058 :0.052;
return {
anchors:frz({ shoreEdge:[0,0.104,-1.52],fordCenter:[0,high?0.068 :0.106,0],foamCrest:[high?0.16 :r4(hW+0.11),high?0.084 :0.083,0.12],seawardEdge:[1.82,0.018,0],rippleSpot:[-1.18,0.052,0.48] }),
proxy:frz({
assetId:'A067',code:'E03',variant,state,fordPassable:!high,waterlineY:wY,sandCrestY:high?0.068 :0.106,
walkablePolygons:high?frz([rectXZ(-0.52,0.52,-1.56,-1.04),rectXZ(-0.52,0.52,1.04,1.56)]) :frz([rectXZ(-hW,hW,-1.58,1.58)]),
waterZones:high?frz([mkWZ('sandbar-submerged-channel',0.068,0.48,true,false,rectXZ(-1.92,1.92,-1.04,1.04))]) :frz([mkWZ('sandbar-flank-west',wY,0.34,true,false,rectXZ(-1.92,-hW,-1.58,1.58)),mkWZ('sandbar-flank-east',wY,0.34,true,false,rectXZ(hW,1.92,-1.58,1.58))]),
}),
};
}
const wY=high?0.068 :state==='mid-tide'?0.052 :0.035;
return {
anchors:frz({ shoreEdge:[0,0.086,-1.18],fordCenter:[-0.84,0.086,-0.82],foamCrest:[0,0.05,1.52],seawardEdge:[0,0.018,1.78],rippleSpot:[0,0.018,0] }),
proxy:frz({ assetId:'A067',code:'E03',variant,state,fordPassable:!high,waterlineY:wY,sandCrestY:0.086,walkablePolygons:high?frz([]) :frz([rectXZ(-1.24,1.24,-1.24,-0.94)]),waterZones:frz([mkWZ('reef-tide-pool-basin',wY,high?0.46 :0.26,high,!high,rectXZ(-1.02,1.02,-1.02,1.02))]) }),
};
}

export class TideShallowsModule {
public readonly root:THREE.Group;public readonly mesh:THREE.Mesh;
public readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
private v:TideShallowsVariant;private th:IslandId;private st:TideShallowsState;
private bt:TideShallowsBuildResult;private tm=0;private dp=false;

public constructor(opts:TideShallowsOptions={}) {
this.v=opts.variant ?? 'crescent-shore';this.th=opts.theme ?? 'moon-shell';this.st=opts.state ?? 'low-tide';
this.materials=createTideShallowsMaterials(this.st);
this.bt=buildTideShallowsGeometry(this.v,this.th,this.st);
this.mesh=new THREE.Mesh(this.bt.geometry,[this.materials[0],this.materials[1]]);
this.mesh.name=`tide-shallows-mesh-${this.v}`;this.mesh.castShadow=true;this.mesh.receiveShadow=true;
this.root=new THREE.Group();this.root.name=`A067-E03-tide-shallows-${this.v}`;this.root.add(this.mesh);
}
private rebuild():void {
if (this.dp) return;
const prev=this.mesh.geometry;this.bt=buildTideShallowsGeometry(this.v,this.th,this.st);
this.mesh.geometry=this.bt.geometry;this.mesh.name=`tide-shallows-mesh-${this.v}`;this.ab();prev.dispose();
}
private ab():void {
const attr=this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
if (!attr||this.tm===0) return;
const arr=attr.array as Float32Array,rest=this.bt.restPositions,w=this.bt.tideWeights,fq=this.st==='high-tide'?1.85 :this.st==='mid-tide'?1.45 :1.15;
for (let pi=0,wi=0;pi < arr.length;pi += 3,wi += 4) {
const wx=w[wi],wy=w[wi+1],wz=w[wi+2];
if (wx===0&&wy===0&&wz===0) continue;
const s=sin(this.tm*fq+w[wi+3]);
arr[pi]=rest[pi]+wx*s;arr[pi+1]=max(0.002,rest[pi+1]+wy*s);arr[pi+2]=rest[pi+2]+wz*s;
}
attr.needsUpdate=true;
}
public setTheme(id:IslandId):void { if (!this.dp&&this.th!==id) { this.th=id;this.rebuild();} }
public getTheme():IslandId { return this.th;}
public setState(st:TideShallowsState):void {
if (this.dp) return;
this.materials[0].roughness=rgh(st);if (this.st!==st) { this.st=st;this.rebuild();}
}
public getState():TideShallowsState { return this.st;}
public setVariant(v:TideShallowsVariant):void { if (!this.dp&&this.v!==v) { this.v=v;this.root.name=`A067-E03-tide-shallows-${v}`;this.rebuild();} }
public getVariant():TideShallowsVariant { return this.v;}
public update(dtSec:number):void { if (!this.dp&&Number.isFinite(dtSec)&&dtSec>=0) { this.tm += min(dtSec,1);this.ab();} }
public getAnchors():Readonly<Record<TideShallowsAnchorName,V3>> { return nDat(this.v,this.st).anchors;}
public getAnchorWorldPosition(name:TideShallowsAnchorName,target=new THREE.Vector3()):THREE.Vector3 {
const a=this.getAnchors()[name];this.root.updateWorldMatrix(true,false);return target.set(a[0],a[1],a[2]).applyMatrix4(this.root.matrixWorld);
}
public getNavCollisionProxy():Readonly<TideShallowsNavCollisionProxy> { return nDat(this.v,this.st).proxy;}
public getBudgetStats():TideShallowsBudgetStats {
const { surfaceTriangles,cutEdgeTriangles,degenerateTriangles,flippedTriangles,minY,maxY }=this.bt;
const triangles=surfaceTriangles+cutEdgeTriangles,pos=this.mesh.geometry.getAttribute('position');
return {
assetId:'A067',code:'E03',variant:this.v,theme:this.th,state:this.st,
triangles,surfaceTriangles,cutEdgeTriangles,vertices:pos?pos.count :0,bones:0,materials:2,meshes:1,drawCalls:2,
degenerateTriangles,flippedTriangles,minY,maxY,
withinBudget:triangles>=380&&triangles<=740&&!degenerateTriangles&&!flippedTriangles&&abs(minY) < 1e-5,
};
}
public dispose():void {
if (this.dp) return;
this.dp=true;this.mesh.geometry.dispose();this.materials[0].dispose();this.materials[1].dispose();this.root.remove(this.mesh);
}
}

export const createTideShallows=(options?:TideShallowsOptions):TideShallowsModule=>new TideShallowsModule(options);

export function createTideShallowsBatch(placements:readonly TideShallowsPlacement[],opts:TideShallowsBatchOptions={}):TideShallowsBatch {
const variant=opts.variant ?? 'crescent-shore';
let theme=opts.theme ?? 'moon-shell',state=opts.state ?? 'low-tide';
const cnt=max(1,placements.length),materials=createTideShallowsMaterials(state);
let bt=buildTideShallowsGeometry(variant,theme,state);
const im=new THREE.InstancedMesh(bt.geometry,[materials[0],materials[1]],cnt);
im.name=`A067-E03-tide-shallows-batch-${variant}-${cnt}`;im.castShadow=true;im.receiveShadow=true;
const dm=new THREE.Object3D();
for (let i=0;i < cnt;i += 1) {
const p=placements[i] ?? { x:0,z:0 },sc=p.scale ?? 1;
dm.position.set(p.x,p.y ?? 0,p.z);dm.rotation.set(0,p.yawRad ?? 0,0);dm.scale.set(sc,sc,sc);dm.updateMatrix();im.setMatrixAt(i,dm.matrix);
}
im.instanceMatrix.needsUpdate=true;im.computeBoundingSphere();
const root=new THREE.Group();root.name='A067-E03-tide-shallows-batch-root';root.add(im);
let dp=false;
const rf=():void=>{ const prev=im.geometry;bt=buildTideShallowsGeometry(variant,theme,state);im.geometry=bt.geometry;prev.dispose();};
return {
root,instancedMesh:im,materials,
setTheme(id:IslandId):void { if (!dp&&theme!==id) { theme=id;rf();} },
getTheme:()=>theme,
setState(st:TideShallowsState):void { if (!dp&&state!==st) { state=st;materials[0].roughness=rgh(st);rf();} },
getState:()=>state,
getBudgetStats():TideShallowsBatchBudgetStats {
const tris=bt.surfaceTriangles+bt.cutEdgeTriangles;
return { assetId:'A067',code:'E03',variant,theme,state,instanceCount:placements.length,trianglesPerInstance:tris,totalRenderedTriangles:tris*placements.length,bones:0,materials:2,instancedMeshes:1,drawCalls:2 };
},
dispose():void { if (!dp) { dp=true;im.geometry.dispose();materials[0].dispose();materials[1].dispose();im.dispose();root.remove(im);} },
};
}
