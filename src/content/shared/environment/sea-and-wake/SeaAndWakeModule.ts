import * as THREE from 'three';
export const ISLAND_IDS = ['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern','lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const SEA_AND_WAKE_VARIANTS = ['sailing-wake-patch','open-sea-swell','updraft-sea-rings'] as const;
export type SeaAndWakeVariant = (typeof SEA_AND_WAKE_VARIANTS)[number];
export const SEA_AND_WAKE_STATES = ['calm-swell','cruising-wake','turning-wake'] as const;
export type SeaAndWakeState = (typeof SEA_AND_WAKE_STATES)[number];
export const SEA_AND_WAKE_ANCHORS = ['bowWakeApex','portWakeTail','starboardWakeTail','wakeCenter','seaTileOrigin'] as const;
export type SeaAndWakeAnchorName = (typeof SEA_AND_WAKE_ANCHORS)[number];
export type Vec3Tuple = readonly [number,number,number];
export type PointXZTuple = readonly [number,number];
export type SeaAndWakeThemePalette = Readonly<{ deepSea:string;midSea:string;shallowCrest:string;sunGlintCyan:string;wakePaperWhite:string;cutEdgeCore:string;windFoldCyan:string;}>;
export type SeaAndWakeWaterZone = Readonly<{ id:string;waterSurfaceY:number;depthM:number;boatNavigable:true;swimmable:false;blocksFootTraffic:true;glideUpdraftActive:boolean;polygonXZ:ReadonlyArray<PointXZTuple>;}>;
export type SeaAndWakeNavCollisionProxy = Readonly<{ assetId:'A068';code:'E04';variant:SeaAndWakeVariant;state:SeaAndWakeState;tileSizeM:readonly [4,4];periodicSeamless:boolean;waterlineY:number;walkablePolygons:readonly [];waterZones:ReadonlyArray<SeaAndWakeWaterZone>;}>;
export type SeaAndWakeBudgetStats = Readonly<{ assetId:'A068';code:'E04';variant:SeaAndWakeVariant;theme:IslandId;state:SeaAndWakeState;triangles:number;surfaceTriangles:number;cutEdgeTriangles:number;vertices:number;bones:0;materials:2;meshes:1;drawCalls:2;degenerateTriangles:number;flippedTriangles:number;minY:number;maxY:number;withinBudget:boolean;}>;
export type SeaAndWakeOptions = Readonly<{ variant?:SeaAndWakeVariant;theme?:IslandId;state?:SeaAndWakeState;}>;
export type SeaAndWakePlacement = Readonly<{ x:number;y?:number;z:number;yawRad?:number;scale?:number;}>;
export type SeaAndWakeBatchOptions = Readonly<{ variant?:SeaAndWakeVariant;theme?:IslandId;state?:SeaAndWakeState;}>;
export type SeaAndWakeBatchBudgetStats = Readonly<{ assetId:'A068';code:'E04';variant:SeaAndWakeVariant;theme:IslandId;state:SeaAndWakeState;instanceCount:number;trianglesPerInstance:number;totalRenderedTriangles:number;bones:0;materials:2;instancedMeshes:1;drawCalls:2;}>;
export interface SeaAndWakeBatch { readonly root:THREE.Group;readonly instancedMesh:THREE.InstancedMesh;readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];setTheme(islandId:IslandId):void;getTheme():IslandId;setState(state:SeaAndWakeState):void;getState():SeaAndWakeState;getBudgetStats():SeaAndWakeBatchBudgetStats;dispose():void;}
export type SeaAndWakeBuildResult = Readonly<{ geometry:THREE.BufferGeometry;restPositions:Float32Array;surfaceTriangles:number;cutEdgeTriangles:number;degenerateTriangles:number;flippedTriangles:number;minY:number;maxY:number;}>;

const { sin,cos,hypot,min,max,pow,PI,abs } = Math;
const PW = '#FAF6EE',PC = '#EFE7D8',frz = Object.freeze,r4 = (v:number):number => +v.toFixed(4);
const clp = (v:number,lo:number,hi:number):number => min(hi,max(lo,v));
const mkT = (deepSea:string,midSea:string,shallowCrest:string,sunGlintCyan:string,windFoldCyan:string):SeaAndWakeThemePalette =>
frz({ deepSea,midSea,shallowCrest,sunGlintCyan,wakePaperWhite:PW,cutEdgeCore:PC,windFoldCyan });

export const SEA_AND_WAKE_THEMES:Readonly<Record<IslandId,SeaAndWakeThemePalette>> = frz({
'morning-moss':mkT('#2D7A8C','#3B92A4','#56B1C0','#7CCDD7','#95DCE3'),
'moon-shell':mkT('#2E7D8F','#3E96A8','#58B4C4','#7ECFD9','#9BE0E7'),
'purple-bell':mkT('#2B7387','#398B9F','#53A8B9','#79C4D1','#94D4DF'),
'red-maple':mkT('#2E798B','#3D91A2','#57AEBD','#7DCAD4','#97D9E0'),
'wind-lantern':mkT('#2F7E90','#3E97A9','#5AB6C6','#80D2DC','#9EE2EA'),
'lighthouse-center':mkT('#2E7D8F','#3C93A5','#58B4C4','#7ECFD9','#99DFE6'),
});

interface Bk { p:number[];n:number[];c:number[];u:number[];}

class PG {
private readonly bk:[Bk,Bk] = [{ p:[],n:[],c:[],u:[] },{ p:[],n:[],c:[],u:[] }];
private readonly cols = new Map<string,THREE.Color>();
public degen = 0;

public tri(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,h:Vec3Tuple,hex:string,g:0 | 1,gn = 1):void {
let p0 = a,p1 = b,p2 = c;
const ux = p1[0] - p0[0],uy = p1[1] - p0[1],uz = p1[2] - p0[2],vx = p2[0] - p0[0],vy = p2[1] - p0[1],vz = p2[2] - p0[2];
let nx = uy * vz - uz * vy,ny = uz * vx - ux * vz,nz = ux * vy - uy * vx;
const len = hypot(nx,ny,nz);
if (len < 1e-8) { this.degen += 1;return;}
if (nx * h[0] + ny * h[1] + nz * h[2] < 0) { const t = p1;p1 = p2;p2 = t;nx = -nx;ny = -ny;nz = -nz;}
nx /= len;ny /= len;nz /= len;
let co = this.cols.get(hex);
if (!co) { co = new THREE.Color(hex);this.cols.set(hex,co);}
const cr = min(1,co.r * gn),cg = min(1,co.g * gn),cb = min(1,co.b * gn),dst = this.bk[g];
const ay = abs(ny),ax = abs(nx),az = abs(nz);
for (const v of [p0,p1,p2]) {
dst.p.push(v[0],v[1],v[2]);dst.n.push(nx,ny,nz);dst.c.push(cr,cg,cb);
dst.u.push((ay >= ax && ay >= az ? v[0] :ax >= az ? v[2] :v[0]) * 0.25 + 0.5,(ay >= ax && ay >= az ? v[2] :v[1]) * 0.25 + 0.5);
}
}

public quad(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,d:Vec3Tuple,h:Vec3Tuple,hex:string,g:0 | 1,gn = 1):void {
this.tri(a,b,c,h,hex,g,gn);this.tri(a,c,d,h,hex,g,gn);
}

public seaGridBase(half:number,cells:number,y1:number,hex:string,sideWalls = true):void {
const step = (half * 2) / cells;
for (let ix = 0;ix < cells;ix += 1) {
const x0 = -half + ix * step,x1 = x0 + step;
for (let iz = 0;iz < cells;iz += 1) {
const z0 = -half + iz * step,z1 = z0 + step,sh = (ix + iz) % 2 === 0 ? 1 :0.985;
this.quad([x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0],[0,1,0],hex,0,sh);
this.quad([x0,0,z0],[x1,0,z0],[x1,0,z1],[x0,0,z1],[0,-1,0],hex,0,0.78);
}
}
if (sideWalls) {
for (let i = 0;i < cells;i += 1) {
const a = -half + i * step,b = a + step;
this.quad([a,0,half],[b,0,half],[b,y1,half],[a,y1,half],[0,0,1],hex,0,0.94);
this.quad([b,0,-half],[a,0,-half],[a,y1,-half],[b,y1,-half],[0,0,-1],hex,0,0.9);
this.quad([-half,0,a],[-half,0,b],[-half,y1,b],[-half,y1,a],[-1,0,0],hex,0,0.92);
this.quad([half,0,b],[half,0,a],[half,y1,a],[half,y1,b],[1,0,0],hex,0,0.95);
}
}
}

public rib(inP:ReadonlyArray<PointXZTuple>,outP:ReadonlyArray<PointXZTuple>,y0:number,y1:number | ReadonlyArray<number>,tH:string,tG:0 | 1,iH:string,iG:0 | 1,oH:string,oG:0 | 1,closed = false,capEnds = true):void {
const n = min(inP.length,outP.length),segs = closed ? n :n - 1,yt = (k:number):number => (typeof y1 === 'number' ? y1 :y1[k]);
for (let i = 0;i < segs;i += 1) {
const j = (i + 1) % n,ai = inP[i],aj = inP[j],bi = outP[i],bj = outP[j],yi = yt(i),yj = yt(j),sh = i % 2 === 0 ? 1 :0.985;
this.quad([ai[0],yi,ai[1]],[bi[0],yi,bi[1]],[bj[0],yj,bj[1]],[aj[0],yj,aj[1]],[0,1,0],tH,tG,sh);
const mix = 0.5 * (ai[0] + aj[0]),miz = 0.5 * (ai[1] + aj[1]),mox = 0.5 * (bi[0] + bj[0]),moz = 0.5 * (bi[1] + bj[1]);
let inx = -(aj[1] - ai[1]),inz = aj[0] - ai[0];
if (inx * (mox - mix) + inz * (moz - miz) > 0) { inx = -inx;inz = -inz;}
this.quad([ai[0],y0,ai[1]],[aj[0],y0,aj[1]],[aj[0],yj,aj[1]],[ai[0],yi,ai[1]],[inx,0,inz],iH,iG,0.96);
let onx = -(bj[1] - bi[1]),onz = bj[0] - bi[0];
if (onx * (mix - mox) + onz * (miz - moz) > 0) { onx = -onx;onz = -onz;}
this.quad([bi[0],y0,bi[1]],[bj[0],y0,bj[1]],[bj[0],yj,bj[1]],[bi[0],yi,bi[1]],[onx,0,onz],oH,oG,0.94);
}
if (!closed && capEnds && n >= 2) {
for (const [idx,pIdx] of [[0,1],[n - 1,n - 2]] as const) {
const a = inP[idx],b = outP[idx],ap = inP[pIdx],bp = outP[pIdx],yCap = yt(idx);
const cx = 0.5 * (a[0] + b[0]),cz = 0.5 * (a[1] + b[1]),sx = 0.25 * (a[0] + b[0] + ap[0] + bp[0]),sz = 0.25 * (a[1] + b[1] + ap[1] + bp[1]);
let nx = -(b[1] - a[1]),nz = b[0] - a[0];
if (nx * (sx - cx) + nz * (sz - cz) > 0) { nx = -nx;nz = -nz;}
this.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[b[0],yCap,b[1]],[a[0],yCap,a[1]],[nx,0,nz],oH,oG,0.93);
}
}
}

public disc(ring:ReadonlyArray<PointXZTuple>,ctr:PointXZTuple,y0:number,y1:number,tH:string,tG:0 | 1,wH:string,wG:0 | 1):void {
const m = ring.length,cT:Vec3Tuple = [ctr[0],y1,ctr[1]];
for (let i = 0;i < m;i += 1) {
const j = (i + 1) % m,pi = ring[i],pj = ring[j];
this.tri(cT,[pi[0],y1,pi[1]],[pj[0],y1,pj[1]],[0,1,0],tH,tG,i % 2 === 0 ? 1 :0.97);
const mx = 0.5 * (pi[0] + pj[0]),mz = 0.5 * (pi[1] + pj[1]);
let nx = -(pj[1] - pi[1]),nz = pj[0] - pi[0];
if (nx * (mx - ctr[0]) + nz * (mz - ctr[1]) < 0) { nx = -nx;nz = -nz;}
this.quad([pi[0],y0,pi[1]],[pj[0],y0,pj[1]],[pj[0],y1,pj[1]],[pi[0],y1,pi[1]],[nx,0,nz],wH,wG,0.95);
}
}

public foamOval(cx:number,cz:number,y0:number,tk:number,rx:number,rz:number,yaw:number):void {
const cs = cos(yaw),sn = sin(yaw);
const ring:PointXZTuple[] = Array.from({ length:6 },(_,k) => {
const a = (k / 6) * PI * 2,lx = cos(a) * rx,lz = sin(a) * rz;
return [cx + lx * cs - lz * sn,cz + lx * sn + lz * cs];
});
this.disc(ring,[cx,cz],y0,y0 + tk,PW,1,PC,1);
}

public build():SeaAndWakeBuildResult {
const [b0,b1] = this.bk,v0 = b0.p.length / 3,v1 = b1.p.length / 3;
const cat = (x:number[],y:number[]) => { const o = new Float32Array(x.length + y.length);o.set(x,0);o.set(y,x.length);return o;};
const pos = cat(b0.p,b1.p),restPositions = new Float32Array(pos),nrm = cat(b0.n,b1.n),col = cat(b0.c,b1.c),uv = cat(b0.u,b1.u);
const g = new THREE.BufferGeometry();
g.setAttribute('position',new THREE.BufferAttribute(pos,3));
g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
g.setAttribute('color',new THREE.BufferAttribute(col,3));
g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
g.addGroup(0,v0,0);g.addGroup(v0,v1,1);
g.computeBoundingBox();g.computeBoundingSphere();
let flipped = 0,degen = this.degen,minY = Infinity,maxY = -Infinity;
for (let i = 0;i < pos.length;i += 3) { if (pos[i + 1] < minY) minY = pos[i + 1];if (pos[i + 1] > maxY) maxY = pos[i + 1];}
for (let i = 0;i < pos.length;i += 9) {
const ux = pos[i + 3] - pos[i],uy = pos[i + 4] - pos[i + 1],uz = pos[i + 5] - pos[i + 2];
const vx = pos[i + 6] - pos[i],vy = pos[i + 7] - pos[i + 1],vz = pos[i + 8] - pos[i + 2];
const cx = uy * vz - uz * vy,cy = uz * vx - ux * vz,cz = ux * vy - uy * vx;
if (hypot(cx,cy,cz) < 1e-8) degen += 1;
else if (cx * nrm[i] + cy * nrm[i + 1] + cz * nrm[i + 2] <= 0) flipped += 1;
}
return {
geometry:g,restPositions,surfaceTriangles:v0 / 3,cutEdgeTriangles:v1 / 3,
degenerateTriangles:degen,flippedTriangles:flipped,
minY:+((Number.isFinite(minY) ? minY :0).toFixed(6)),maxY:+((Number.isFinite(maxY) ? maxY :0).toFixed(6)),
};
}
}

export function buildSeaAndWakeGeometry(variant:SeaAndWakeVariant,theme:IslandId,state:SeaAndWakeState):SeaAndWakeBuildResult {
const pal = SEA_AND_WAKE_THEMES[theme],bd = new PG();
const spread = state === 'calm-swell' ? 0.84 :state === 'turning-wake' ? 1.02 :1.0,turn = state === 'turning-wake' ? 0.26 :0;
if (variant === 'sailing-wake-patch') {
bd.seaGridBase(2.0,5,0.02,pal.deepSea);
const bendX = (z:number):number => { const u = max(0,(z + 1.32) / 2.86);return turn * u * u;};
const S = 10,zs1 = Array.from({ length:S + 1 },(_,i) => -1.52 + (3.12 * i) / S);
const hw1 = (u:number):number => (0.5 + 0.98 * pow(u,0.82)) * spread;
bd.rib(
zs1.map((z,i) => [clp(bendX(z) - hw1(i / S) - sin(i * 1.4) * 0.035,-1.94,1.94),z]),
zs1.map((z,i) => [clp(bendX(z) + hw1(i / S) + cos(i * 1.3) * 0.035,-1.94,1.94),z]),
0.02,0.038,pal.midSea,0,PC,1,PC,1,
);
for (const sd of [-1,1] as const) {
const sx = [0,1,2,3,4,5].map((k) => sd * (1.02 + 0.16 * k));
bd.rib(sx.map((x,k) => [x,-1.66 + k * 0.14 + sin(k * 1.2) * 0.04]),sx.map((x,k) => [x,-1.32 + k * 0.16 + cos(k * 1.2) * 0.04]),0.02,0.036,pal.midSea,0,PC,1,pal.midSea,0);
}
const zs2 = Array.from({ length:S + 1 },(_,i) => -1.38 + (2.86 * i) / S);
const hw2 = (u:number):number => (0.36 + 0.9 * pow(u,0.84)) * spread;
bd.rib(
zs2.map((z,i) => [clp(bendX(z) - hw2(i / S) - sin(i * 1.5 + 0.4) * 0.028,-1.84,1.84),z]),
zs2.map((z,i) => [clp(bendX(z) + hw2(i / S) + cos(i * 1.5 + 0.3) * 0.028,-1.84,1.84),z]),
0.038,0.055,pal.shallowCrest,0,PW,1,PW,1,
);
const zsB = Array.from({ length:6 },(_,i) => -1.28 + (0.62 * i) / 5);
bd.rib(zsB.map((z,i) => [bendX(z) - (0.24 + 0.24 * (i / 5)) * spread,z]),zsB.map((z,i) => [bendX(z) + (0.24 + 0.24 * (i / 5)) * spread,z]),0.055,0.07,pal.sunGlintCyan,0,PW,1,PW,1);
for (const sd of [-1,1] as const) {
const asym = state === 'turning-wake' && sd > 0 ? 1.06 :1.0,inW:PointXZTuple[] = [],outW:PointXZTuple[] = [];
for (let i = 0;i <= 9;i += 1) {
const u = i / 9,z = -0.62 + 1.98 * u,off = (0.22 + 0.74 * pow(u,0.86)) * spread * asym;
const w = (0.11 + 0.1 * sin(u * PI) + (i % 2 === 0 ? 0.022 :0)) * asym,cx = bendX(z) + sd * off;
if (sd < 0) { outW.push([cx,z]);inW.push([cx - w,z]);} else { inW.push([cx,z]);outW.push([cx + w,z]);}
}
bd.rib(inW,outW,0.055,0.072,PW,1,PC,1,PW,1);
}
const curlPeak = state === 'calm-swell' ? 0.1 :state === 'turning-wake' ? 0.126 :0.116;
for (const sd of [-1,1] as const) {
const cIn:PointXZTuple[] = [],cOut:PointXZTuple[] = [],cTop:number[] = [];
for (let i = 0;i <= 5;i += 1) {
const u = i / 5,z = -1.24 + 0.52 * u,off = (0.06 + 0.24 * u) * spread,w = 0.065 + 0.035 * sin(u * PI),cx = bendX(z) + sd * off;
if (sd < 0) { cOut.push([cx,z]);cIn.push([cx - w,z]);} else { cIn.push([cx,z]);cOut.push([cx + w,z]);}
cTop.push(0.084 + (curlPeak - 0.084) * sin(u * PI * 0.88));
}
bd.rib(cIn,cOut,0.07,cTop,PW,1,pal.windFoldCyan,0,PW,1);
}
bd.foamOval(bendX(-0.18),-0.18,0.055,0.015,0.09,0.16,-turn * 0.4);
bd.foamOval(bendX(0.34) - 0.16,0.34,0.055,0.015,0.085,0.15,0.18 - turn * 0.5);
bd.foamOval(bendX(0.56) + 0.18,0.56,0.055,0.015,0.085,0.14,-0.2 - turn * 0.5);
bd.foamOval(bendX(1.06),1.06,0.055,0.015,0.1,0.17,-turn * 0.6);
bd.foamOval(bendX(1.76) - 0.78 * spread,1.76,0.02,0.015,0.095,0.15,0.32);
bd.foamOval(bendX(1.76) + 0.78 * spread,1.76,0.02,0.015,0.095,0.15,-0.32);
} else if (variant === 'open-sea-swell') {
bd.seaGridBase(2.0,6,0.02,pal.deepSea,false);
const S = 10,xs = Array.from({ length:S + 1 },(_,i) => -2.0 + (4.0 * i) / S);
const amp = state === 'calm-swell' ? 0.14 :state === 'turning-wake' ? 0.24 :0.19;
const waveZ = (x:number,zc:number,ph:number):number => zc + sin((x * PI) / 2 + ph) * amp + cos(x * PI + ph * 0.5) * (amp * 0.25);
for (const [zc,ph] of [[-0.96,0.35],[0.96,2.15]] as const) {
bd.rib(xs.map((x) => [x,waveZ(x,zc,ph) - 0.56]),xs.map((x) => [x,waveZ(x,zc,ph) + 0.56]),0.02,0.038,pal.midSea,0,PC,1,PC,1,false,false);
bd.rib(xs.map((x) => [x,waveZ(x,zc,ph) - 0.34]),xs.map((x) => [x,waveZ(x,zc,ph) + 0.34]),0.038,0.054,pal.shallowCrest,0,PW,1,PW,1,false,false);
const xs6 = Array.from({ length:7 },(_,i) => -2.0 + (4.0 * i) / 6);
bd.rib(xs6.map((x) => [x,waveZ(x,zc,ph) - 0.16]),xs6.map((x) => [x,waveZ(x,zc,ph) + 0.16]),0.054,0.068,pal.sunGlintCyan,0,PW,1,PW,1,false,false);
bd.rib(xs6.map((x) => [x,waveZ(x,zc,ph) - 0.05]),xs6.map((x,i) => [x,waveZ(x,zc,ph) + 0.06 + ((i > 0 && i < 6 && i % 2 === 0) ? 0.022 :0)]),0.068,0.082,PW,1,PC,1,PW,1,false,false);
}
bd.foamOval(-1.15,waveZ(-1.15,-0.96,0.35) + 0.42,0.038,0.014,0.12,0.055,0.15);
bd.foamOval(0.95,waveZ(0.95,-0.96,0.35) - 0.42,0.038,0.014,0.11,0.052,-0.18);
bd.foamOval(-0.85,waveZ(-0.85,0.96,2.15) - 0.42,0.038,0.014,0.115,0.054,-0.14);
bd.foamOval(1.2,waveZ(1.2,0.96,2.15) + 0.42,0.038,0.014,0.12,0.055,0.2);
} else {
bd.seaGridBase(2.0,5,0.02,pal.deepSea);
const rg = (n:number,rad:number,amp:number,fq:number,ph = 0):PointXZTuple[] =>
Array.from({ length:n },(_,i) => { const a = (i / n) * PI * 2,r = rad + sin(a * fq + ph) * amp;return [cos(a) * r,sin(a) * r];});
bd.disc(rg(18,1.72,0.045,6,0.2),[0,0],0.02,0.038,pal.midSea,0,PC,1);
bd.disc(rg(16,1.3,0.035,6,0.7),[0,0],0.038,0.056,pal.shallowCrest,0,PW,1);
bd.disc(rg(14,0.78,0.025,7,0.3),[0,0],0.056,0.072,pal.sunGlintCyan,0,PW,1);
const r1I:PointXZTuple[] = [],r1O:PointXZTuple[] = [];
for (let i = 0;i < 16;i += 1) { const a = (i / 16) * PI * 2,r0 = 1.42 + (i % 2 === 0 ? 0.02 :-0.01);r1I.push([cos(a) * r0,sin(a) * r0]);r1O.push([cos(a) * (r0 + 0.12),sin(a) * (r0 + 0.12)]);}
bd.rib(r1I,r1O,0.038,0.054,PW,1,PW,1,PC,1,true);
const r2I:PointXZTuple[] = [],r2O:PointXZTuple[] = [];
for (let i = 0;i < 14;i += 1) { const a = (i / 14) * PI * 2,r0 = 0.86 + (i % 2 === 0 ? 0.018 :-0.01);r2I.push([cos(a) * r0,sin(a) * r0]);r2O.push([cos(a) * (r0 + 0.11),sin(a) * (r0 + 0.11)]);}
bd.rib(r2I,r2O,0.056,0.072,PW,1,PW,1,PC,1,true);
const finPeak = state === 'calm-swell' ? 0.175 :0.215,yawOff = state === 'turning-wake' ? 0.35 :0;
for (let arm = 0;arm < 3;arm += 1) {
const baseA = (arm * PI * 2) / 3 + yawOff,fIn:PointXZTuple[] = [],fOut:PointXZTuple[] = [],fTop:number[] = [];
for (let i = 0;i <= 7;i += 1) {
const u = i / 7,a = baseA + u * 1.42,rMid = 1.19 - 0.15 * u,hw = 0.034 + 0.018 * sin(u * PI);
fIn.push([cos(a) * (rMid - hw),sin(a) * (rMid - hw)]);fOut.push([cos(a) * (rMid + hw),sin(a) * (rMid + hw)]);
fTop.push(0.076 + (finPeak - 0.076) * pow(sin(u * PI * 0.86),0.9));
}
bd.rib(fIn,fOut,0.056,fTop,PW,1,pal.windFoldCyan,0,PW,1);
}
for (let k = 0;k < 4;k += 1) { const a = (k * PI) / 2 + 0.4;bd.foamOval(cos(a) * 0.44,sin(a) * 0.44,0.072,0.015,0.11,0.052,-a);}
}
return bd.build();
}

function injectPaperAmbientFloor(mat:THREE.MeshStandardMaterial,floorVal:string,cacheKey:string):void {
mat.onBeforeCompile = (shader) => {
shader.fragmentShader = shader.fragmentShader.replace(
'#include <opaque_fragment>',
`outgoingLight = max(outgoingLight, diffuseColor.rgb * ${floorVal});\n#include <opaque_fragment>`,
);
};
mat.customProgramCacheKey = () => cacheKey;
}

export function createSeaAndWakeMaterials(state:SeaAndWakeState):[THREE.MeshStandardMaterial,THREE.MeshStandardMaterial] {
const sMat = new THREE.MeshStandardMaterial({
name:'ripple-a068-sea-and-wake-paper-surface',vertexColors:true,flatShading:true,side:THREE.FrontSide,
roughness:state === 'calm-swell' ? 0.77 :0.73,metalness:0.03,
});
injectPaperAmbientFloor(sMat,'0.35','ripple-a068-sea-and-wake-surface-v2');
const cMat = new THREE.MeshStandardMaterial({
name:'ripple-a068-sea-and-wake-foam-cutedge',color:new THREE.Color(PW),vertexColors:true,flatShading:true,
side:THREE.FrontSide,roughness:0.69,metalness:0.01,emissive:new THREE.Color(PW),emissiveIntensity:0.07,
});
injectPaperAmbientFloor(cMat,'0.45','ripple-a068-sea-and-wake-cutedge-v2');
return [sMat,cMat];
}

function seaAnchorsAndProxy(variant:SeaAndWakeVariant,state:SeaAndWakeState):{
anchors:Readonly<Record<SeaAndWakeAnchorName,Vec3Tuple>>;proxy:Readonly<SeaAndWakeNavCollisionProxy>;
} {
const spread = state === 'calm-swell' ? 0.84 :state === 'turning-wake' ? 1.02 :1.0,turn = state === 'turning-wake' ? 0.26 :0;
const anchors:Record<SeaAndWakeAnchorName,Vec3Tuple> =
variant === 'sailing-wake-patch'
? { bowWakeApex:[0,0.112,-1.22],portWakeTail:[r4(turn - 0.96 * spread),0.072,1.36],starboardWakeTail:[r4(turn + 0.96 * spread * (state === 'turning-wake' ? 1.06 :1)),0.072,1.36],wakeCenter:[r4(turn * 0.28),0.055,0.12],seaTileOrigin:[0,0.02,0] }
:variant === 'open-sea-swell'
? { bowWakeApex:[0,0.082,-0.96],portWakeTail:[-1.45,0.082,0.96],starboardWakeTail:[1.45,0.082,0.96],wakeCenter:[0,0.038,0],seaTileOrigin:[0,0.02,0] }
:{ bowWakeApex:[0,0.072,-0.92],portWakeTail:[-1.12,0.195,0.52],starboardWakeTail:[1.12,0.195,0.52],wakeCenter:[0,0.072,0],seaTileOrigin:[0,0.02,0] };
const proxy:SeaAndWakeNavCollisionProxy = {
assetId:'A068',code:'E04',variant,state,tileSizeM:[4,4] as const,periodicSeamless:variant === 'open-sea-swell',
waterlineY:0.038,walkablePolygons:frz([]),
waterZones:frz([frz({ id:`sea-zone-${variant}`,waterSurfaceY:0.038,depthM:2.4,boatNavigable:true,swimmable:false,blocksFootTraffic:true,glideUpdraftActive:variant === 'updraft-sea-rings',polygonXZ:frz([[-2,-2],[2,-2],[2,2],[-2,2]] as const) })]),
};
return { anchors:frz(anchors),proxy:frz(proxy) };
}

export class SeaAndWakeModule {
public readonly root:THREE.Group;public readonly mesh:THREE.Mesh;
public readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
private variant:SeaAndWakeVariant;private theme:IslandId;private state:SeaAndWakeState;
private built:SeaAndWakeBuildResult;private timeSec = 0;private dp = false;

public constructor(opts:SeaAndWakeOptions = {}) {
this.variant = opts.variant ?? 'sailing-wake-patch';this.theme = opts.theme ?? 'lighthouse-center';this.state = opts.state ?? 'cruising-wake';
this.materials = createSeaAndWakeMaterials(this.state);
this.built = buildSeaAndWakeGeometry(this.variant,this.theme,this.state);
this.mesh = new THREE.Mesh(this.built.geometry,[this.materials[0],this.materials[1]]);
this.mesh.name = `sea-and-wake-mesh-${this.variant}`;this.mesh.castShadow = true;this.mesh.receiveShadow = true;
this.root = new THREE.Group();this.root.name = `A068-E04-sea-and-wake-${this.variant}`;this.root.add(this.mesh);
}
private rebuild():void {
if (this.dp) return;
const prev = this.mesh.geometry;
this.built = buildSeaAndWakeGeometry(this.variant,this.theme,this.state);
this.mesh.geometry = this.built.geometry;this.mesh.name = `sea-and-wake-mesh-${this.variant}`;
this.applySwell();prev.dispose();
}
private applySwell():void {
const attr = this.mesh.geometry.getAttribute('position') as THREE.BufferAttribute | undefined;
if (!attr || this.timeSec === 0) return;
const arr = attr.array as Float32Array,rest = this.built.restPositions;
const amp = this.state === 'calm-swell' ? 0.006 :this.state === 'turning-wake' ? 0.012 :0.009;
const fq = this.state === 'calm-swell' ? 1.35 :this.state === 'turning-wake' ? 2.15 :1.8,k = PI * 0.5;
for (let i = 0;i < arr.length;i += 3) {
const y0 = rest[i + 1];
if (y0 <= 1e-5) continue;
const w = amp * (0.62 * sin(k * rest[i] + this.timeSec * fq) + 0.38 * cos(k * rest[i + 2] - this.timeSec * fq * 1.15));
arr[i + 1] = max(0.004,y0 + w * min(1,y0 / 0.02));
}
attr.needsUpdate = true;
}
public setTheme(islandId:IslandId):void { if (!this.dp && this.theme !== islandId) { this.theme = islandId;this.rebuild();} }
public getTheme():IslandId { return this.theme;}
public setState(state:SeaAndWakeState):void {
if (this.dp) return;
this.materials[0].roughness = state === 'calm-swell' ? 0.77 :0.73;
if (this.state !== state) { this.state = state;this.rebuild();}
}
public getState():SeaAndWakeState { return this.state;}
public setVariant(v:SeaAndWakeVariant):void { if (!this.dp && this.variant !== v) { this.variant = v;this.root.name = `A068-E04-sea-and-wake-${v}`;this.rebuild();} }
public getVariant():SeaAndWakeVariant { return this.variant;}
public update(dtSec:number):void { if (!this.dp && Number.isFinite(dtSec) && dtSec >= 0) { this.timeSec += min(dtSec,1);this.applySwell();} }
public getAnchors():Readonly<Record<SeaAndWakeAnchorName,Vec3Tuple>> { return seaAnchorsAndProxy(this.variant,this.state).anchors;}
public getAnchorWorldPosition(name:SeaAndWakeAnchorName,target = new THREE.Vector3()):THREE.Vector3 {
const a = this.getAnchors()[name];this.root.updateWorldMatrix(true,false);return target.set(a[0],a[1],a[2]).applyMatrix4(this.root.matrixWorld);
}
public getNavCollisionProxy():Readonly<SeaAndWakeNavCollisionProxy> { return seaAnchorsAndProxy(this.variant,this.state).proxy;}
public getBudgetStats():SeaAndWakeBudgetStats {
const { surfaceTriangles,cutEdgeTriangles,degenerateTriangles,flippedTriangles,minY,maxY } = this.built;
const triangles = surfaceTriangles + cutEdgeTriangles,pos = this.mesh.geometry.getAttribute('position');
return {
assetId:'A068',code:'E04',variant:this.variant,theme:this.theme,state:this.state,
triangles,surfaceTriangles,cutEdgeTriangles,vertices:pos ? pos.count :0,
bones:0,materials:2,meshes:1,drawCalls:2,degenerateTriangles,flippedTriangles,minY,maxY,
withinBudget:triangles >= 360 && triangles <= 740 && !degenerateTriangles && !flippedTriangles && abs(minY) < 1e-5,
};
}
public dispose():void {
if (this.dp) return;
this.dp = true;this.mesh.geometry.dispose();this.materials[0].dispose();this.materials[1].dispose();this.root.remove(this.mesh);
}
}

export const createSeaAndWake = (options?:SeaAndWakeOptions):SeaAndWakeModule => new SeaAndWakeModule(options);

export function createSeaAndWakeBatch(placements:readonly SeaAndWakePlacement[],opts:SeaAndWakeBatchOptions = {}):SeaAndWakeBatch {
const variant = opts.variant ?? 'open-sea-swell';
let theme = opts.theme ?? 'lighthouse-center',state = opts.state ?? 'cruising-wake';
const cnt = max(1,placements.length),materials = createSeaAndWakeMaterials(state);
let bt = buildSeaAndWakeGeometry(variant,theme,state);
const instancedMesh = new THREE.InstancedMesh(bt.geometry,[materials[0],materials[1]],cnt);
instancedMesh.name = `A068-E04-sea-and-wake-batch-${variant}-${cnt}`;instancedMesh.castShadow = true;instancedMesh.receiveShadow = true;
const dm = new THREE.Object3D();
for (let i = 0;i < cnt;i += 1) {
const p = placements[i] ?? { x:0,z:0 },sc = p.scale ?? 1;
dm.position.set(p.x,p.y ?? 0,p.z);dm.rotation.set(0,p.yawRad ?? 0,0);dm.scale.set(sc,sc,sc);
dm.updateMatrix();instancedMesh.setMatrixAt(i,dm.matrix);
}
instancedMesh.instanceMatrix.needsUpdate = true;instancedMesh.computeBoundingSphere();
const root = new THREE.Group();root.name = 'A068-E04-sea-and-wake-batch-root';root.add(instancedMesh);
let dp = false;
const rf = ():void => { const prev = instancedMesh.geometry;bt = buildSeaAndWakeGeometry(variant,theme,state);instancedMesh.geometry = bt.geometry;prev.dispose();};
return {
root,instancedMesh,materials,
setTheme(id:IslandId):void { if (!dp && theme !== id) { theme = id;rf();} },
getTheme:() => theme,
setState(st:SeaAndWakeState):void { if (!dp && state !== st) { state = st;materials[0].roughness = st === 'calm-swell' ? 0.77 :0.73;rf();} },
getState:() => state,
getBudgetStats():SeaAndWakeBatchBudgetStats {
const tris = bt.surfaceTriangles + bt.cutEdgeTriangles;
return { assetId:'A068',code:'E04',variant,theme,state,instanceCount:placements.length,trianglesPerInstance:tris,totalRenderedTriangles:tris * placements.length,bones:0,materials:2,instancedMeshes:1,drawCalls:2 };
},
dispose():void {
if (dp) return;
dp = true;instancedMesh.geometry.dispose();materials[0].dispose();materials[1].dispose();instancedMesh.dispose();root.remove(instancedMesh);
},
};
}
