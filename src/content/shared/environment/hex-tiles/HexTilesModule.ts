import * as THREE from 'three';
export const ISLAND_IDS = ['morning-moss','moon-shell','purple-bell','red-maple','wind-lantern','lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const HEX_TILE_VARIANTS = ['standard-hex','moss-rimmed-hex','cracked-flagstone'] as const;
export type HexTileVariant = (typeof HEX_TILE_VARIANTS)[number];
export const HEX_TILE_STATES = ['dry','dew-wet','depressed'] as const;
export type HexTileState = (typeof HEX_TILE_STATES)[number];
export const HEX_TILE_ANCHORS = ['centerTop','baseOrigin','edgeN','edgeNE','edgeSE','edgeS','edgeSW','edgeNW'] as const;
export type HexTileAnchorName = (typeof HEX_TILE_ANCHORS)[number];
export type Vec3Tuple = readonly [number,number,number];
export type PointXZTuple = readonly [number,number];
export type HexTileThemePalette = Readonly<{
 stonePrimary:string;stoneSecondary:string;stoneHighlight:string;
 creaseGroove:string;plinthMortar:string;mossLight:string;mossDeep:string;
 cutEdgeLight:string;cutEdgeCore:string;
}>;
export type HexTileNavCollisionProxy = Readonly<{
 walkable:boolean;circumradiusM:number;apothemM:number;
 nominalTopY:number;effectiveTopY:number;submeshDepressionOffsetM:number;
 surfaceTag:'paper-stone-dry' | 'paper-stone-dew-wet' | 'paper-stone-depressed';
 frictionMultiplier:number;polygonXZ:ReadonlyArray<PointXZTuple>;
}>;
export type HexTileBudgetStats = Readonly<{
 assetId:'A065';code:'E01';variant:HexTileVariant;theme:IslandId;state:HexTileState;
 triangles:number;surfaceTriangles:number;cutEdgeTriangles:number;vertices:number;
 bones:0;materials:2;meshes:1;drawCalls:2;
 degenerateTriangles:number;flippedTriangles:number;
 minY:number;maxY:number;submeshOffsetY:number;withinBudget:boolean;
}>;
export type HexTileOptions = Readonly<{ variant?:HexTileVariant;theme?:IslandId;state?:HexTileState }>;
export type HexTilePlacement = Readonly<{ x:number;y?:number;z:number;yawRad?:number;scale?:number;tintHex?:string }>;
export type HexTileBatchOptions = Readonly<{
 variant?:HexTileVariant;theme?:IslandId;state?:HexTileState;subtleCardToneVariation?:boolean;
}>;
export type HexTileBatchBudgetStats = Readonly<{
 assetId:'A065';code:'E01';variant:HexTileVariant;theme:IslandId;state:HexTileState;
 instanceCount:number;trianglesPerInstance:number;totalRenderedTriangles:number;
 bones:0;materials:2;instancedMeshes:1;drawCalls:2;cutEdgeProtectedFromInstanceColor:true;
}>;
export interface HexTileClusterBatch {
 readonly root:THREE.Group;
 readonly instancedMesh:THREE.InstancedMesh;
 readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
 setTheme(islandId:IslandId):void;
 getTheme():IslandId;
 setState(state:HexTileState):void;
 getState():HexTileState;
 getBudgetStats():HexTileBatchBudgetStats;
 dispose():void;
}
export type HexTileBuildResult = Readonly<{
 geometry:THREE.BufferGeometry;surfaceTriangles:number;cutEdgeTriangles:number;
 degenerateTriangles:number;flippedTriangles:number;minY:number;maxY:number;
}>;
export const HEX_CIRCUMRADIUS_M = 0.58;
export const HEX_APOTHEM_M = Number((Math.sqrt(3) * 0.5 * HEX_CIRCUMRADIUS_M).toFixed(4));
export const HEX_TOP_HEIGHT_M = 0.14;
export const HEX_DEPRESSED_OFFSET_M = -0.006;
const PW = '#FAF6EE';
const PC = '#EFE7D8';
const INV_COS30 = 2 / Math.sqrt(3);
const mkT = (
 stonePrimary:string,stoneSecondary:string,stoneHighlight:string,
 creaseGroove:string,plinthMortar:string,mossLight:string,mossDeep:string,
):HexTileThemePalette =>
 Object.freeze({
  stonePrimary,stoneSecondary,stoneHighlight,creaseGroove,plinthMortar,
  mossLight,mossDeep,cutEdgeLight:PW,cutEdgeCore:PC,
 });
export const HEX_TILE_THEMES:Readonly<Record<IslandId,HexTileThemePalette>> = Object.freeze({
 'morning-moss':mkT('#D6C6AA','#C8B696','#E5D8BF','#9B8C75','#6E6250','#7AB874','#4E824F'),
 'moon-shell':mkT('#EECB82','#DFBA6D','#F7DDA2','#B58D4A','#836131','#63BACB','#358293'),
 'purple-bell':mkT('#9681A8','#846F96','#AA96BC','#665377','#473856','#DFBE78','#9E7C42'),
 'red-maple':mkT('#D8846A','#C67057','#E69B82','#95493A','#6B3127','#E06048','#9D3728'),
 'wind-lantern':mkT('#EEE1C5','#DFD0B0','#F7EEDC','#B6A27E','#847358','#8FB971','#5E884B'),
 'lighthouse-center':mkT('#E5D3AF','#D6C29C','#F0E2C6','#568B98','#39646F','#77AF74','#48794F'),
});
function freezeDeep<T>(obj:T):T {
 if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
  Object.freeze(obj);
  for (const val of Object.values(obj as Record<string,unknown>)) freezeDeep(val);
 }
 return obj;
}
interface TriB { p:number[];n:number[];c:number[];u:number[] }
class PG {
 private readonly bk:[TriB,TriB] = [{ p:[],n:[],c:[],u:[] },{ p:[],n:[],c:[],u:[] }];
 private readonly cols = new Map<string,THREE.Color>();
 public degen = 0;
 public tri(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,hint:Vec3Tuple,hex:string,grp:0 | 1,gain = 1):void {
  let p0 = a,p1 = b,p2 = c;
  const ux = p1[0] - p0[0],uy = p1[1] - p0[1],uz = p1[2] - p0[2];
  const vx = p2[0] - p0[0],vy = p2[1] - p0[1],vz = p2[2] - p0[2];
  let nx = uy * vz - uz * vy,ny = uz * vx - ux * vz,nz = ux * vy - uy * vx;
  const len = Math.hypot(nx,ny,nz);
  if (len < 1e-8) { this.degen += 1;return;}
  if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) {
  const t = p1;p1 = p2;p2 = t;nx = -nx;ny = -ny;nz = -nz;
  }
  nx /= len;ny /= len;nz /= len;
  let base = this.cols.get(hex);
  if (!base) { base = new THREE.Color(hex);this.cols.set(hex,base);}
  const cr = Math.min(1,Math.max(0,base.r * gain));
  const cg = Math.min(1,Math.max(0,base.g * gain));
  const cb = Math.min(1,Math.max(0,base.b * gain));
  const ax = Math.abs(nx),ay = Math.abs(ny),az = Math.abs(nz),dst = this.bk[grp];
  for (const v of [p0,p1,p2]) {
  dst.p.push(v[0],v[1],v[2]);
  dst.n.push(nx,ny,nz);
  dst.c.push(cr,cg,cb);
  dst.u.push(
  (ay >= ax && ay >= az ? v[0] :ax >= az ? v[2] :v[0]) * 0.65 + 0.5,
  (ay >= ax && ay >= az ? v[2] :v[1]) * 0.65 + 0.5,
  );
  }
 }
 public quad(a:Vec3Tuple,b:Vec3Tuple,c:Vec3Tuple,d:Vec3Tuple,hint:Vec3Tuple,hex:string,grp:0 | 1,gain = 1):void {
  this.tri(a,b,c,hint,hex,grp,gain);
  this.tri(a,c,d,hint,hex,grp,gain);
 }
 public build():HexTileBuildResult {
  const [b0,b1] = this.bk,v0 = b0.p.length / 3,v1 = b1.p.length / 3;
  const cat = (x:number[],y:number[]):Float32Array => {
  const o = new Float32Array(x.length + y.length);o.set(x,0);o.set(y,x.length);return o;
  };
  const pos = cat(b0.p,b1.p),nrm = cat(b0.n,b1.n),col = cat(b0.c,b1.c),uv = cat(b0.u,b1.u);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('normal',new THREE.BufferAttribute(nrm,3));
  g.setAttribute('color',new THREE.BufferAttribute(col,3));
  g.setAttribute('uv',new THREE.BufferAttribute(uv,2));
  g.addGroup(0,v0,0);g.addGroup(v0,v1,1);
  g.computeBoundingBox();g.computeBoundingSphere();
  let flipped = 0,degen = this.degen,minY = Infinity,maxY = -Infinity;
  for (let i = 0;i < pos.length;i += 3) {
  if (pos[i + 1] < minY) minY = pos[i + 1];
  if (pos[i + 1] > maxY) maxY = pos[i + 1];
  }
  for (let i = 0;i < pos.length;i += 9) {
  const ux = pos[i + 3] - pos[i],uy = pos[i + 4] - pos[i + 1],uz = pos[i + 5] - pos[i + 2];
  const vx = pos[i + 6] - pos[i],vy = pos[i + 7] - pos[i + 1],vz = pos[i + 8] - pos[i + 2];
  const cx = uy * vz - uz * vy,cy = uz * vx - ux * vz,cz = ux * vy - uy * vx;
  if (Math.hypot(cx,cy,cz) < 1e-8) degen += 1;
  else if (cx * nrm[i] + cy * nrm[i + 1] + cz * nrm[i + 2] <= 0) flipped += 1;
  }
  return {
  geometry:g,surfaceTriangles:v0 / 3,cutEdgeTriangles:v1 / 3,
  degenerateTriangles:degen,flippedTriangles:flipped,
  minY:Number((Number.isFinite(minY) ? minY :0).toFixed(6)),
  maxY:Number((Number.isFinite(maxY) ? maxY :0).toFixed(6)),
  };
 }
}
function hexRing(radius:number,cx = 0,cz = 0):PointXZTuple[] {
 return Array.from({ length:6 },(_,k) => {
  const a = (k * Math.PI) / 3;
  return [Number((cx + radius * Math.cos(a)).toFixed(6)),Number((cz + radius * Math.sin(a)).toFixed(6))] as const;
 });
}
function hexTileSurfaceY(x:number,z:number):number {
 let rEq = 0;
 for (let m = 0;m < 6;m += 1) {
  const a = Math.PI / 6 + (m * Math.PI) / 3;
  const d = (x * Math.cos(a) + z * Math.sin(a)) * INV_COS30;
  if (d > rEq) rEq = d;
 }
 if (rEq <= 0.195) return 0.142 + (rEq / 0.195) * (0.14 - 0.142);
 if (rEq <= 0.412) return 0.14 + ((rEq - 0.195) / (0.412 - 0.195)) * (0.139 - 0.14);
 if (rEq <= 0.442) return 0.139 + ((rEq - 0.412) / (0.442 - 0.412)) * (0.131 - 0.139);
 if (rEq <= 0.476) return 0.131 + ((rEq - 0.442) / (0.476 - 0.442)) * (0.138 - 0.131);
 if (rEq <= 0.548) return 0.138 + ((rEq - 0.476) / (0.548 - 0.476)) * (0.128 - 0.138);
 return 0.128 + ((rEq - 0.548) / (0.58 - 0.548)) * (0.114 - 0.128);
}
function centroidXZ(pts:ReadonlyArray<PointXZTuple>):PointXZTuple {
 let sx = 0,sz = 0;
 for (const p of pts) { sx += p[0];sz += p[1];}
 return [sx / pts.length,sz / pts.length];
}
const scalePoly = (pts:ReadonlyArray<PointXZTuple>,c:PointXZTuple,f:number):PointXZTuple[] =>
 pts.map(([x,z]) => [c[0] + (x - c[0]) * f,c[1] + (z - c[1]) * f]);
function edgeNormXZ(a:PointXZTuple,b:PointXZTuple,c:PointXZTuple):PointXZTuple {
 const dx = b[0] - a[0],dz = b[1] - a[1];
 const mx = (a[0] + b[0]) * 0.5 - c[0],mz = (a[1] + b[1]) * 0.5 - c[1];
 let nx = dz,nz = -dx;
 if (nx * mx + nz * mz < 0) { nx = -nx;nz = -nz;}
 const l = Math.hypot(nx,nz) || 1;
 return [nx / l,nz / l];
}
function linkRings(
 bd:PG,rA:ReadonlyArray<PointXZTuple>,yA:number,rB:ReadonlyArray<PointXZTuple>,yB:number,
 ctr:PointXZTuple,yH:number,cols:ReadonlyArray<string>,grp:0 | 1,gain = 1,
):void {
 const n = rA.length;
 for (let i = 0;i < n;i += 1) {
  const j = (i + 1) % n,[nx,nz] = edgeNormXZ(rA[i],rA[j],ctr);
  bd.quad(
  [rA[i][0],yA,rA[i][1]],[rA[j][0],yA,rA[j][1]],
  [rB[j][0],yB,rB[j][1]],[rB[i][0],yB,rB[i][1]],
  [nx,yH,nz],cols[i % cols.length],grp,gain,
  );
 }
}
function addMossLeaf(
 bd:PG,cx:number,by:number,cz:number,yaw:number,len:number,hw:number,lift:number,
 pal:HexTileThemePalette,gain:number,surfY?:(x:number,z:number) => number,
):void {
 const cs = Math.cos(yaw),sn = Math.sin(yaw),th = 0.0075;
 const w = (lx:number,dy:number,lz:number,embed = 0):Vec3Tuple => {
  const wx = cx + lx * cs - lz * sn,wz = cz + lx * sn + lz * cs;
  const base = surfY ? surfY(wx,wz) - embed :by;
  return [wx,base + dy,wz];
 };
 const bR = [
  w(0,0,-len * 0.34,0.0003),
  w(hw,surfY ? 0 :lift * 0.22,len * 0.08,0.0003),
  w(0,surfY ? 0 :lift * 0.55,len * 0.66,0.0003),
  w(-hw,surfY ? 0 :lift * 0.22,len * 0.08,0.0003),
 ];
 const tR = [
  w(0,th,-len * 0.32),
  w(hw * 0.93,lift * 0.3 + th,len * 0.08),
  w(0,lift * 0.85 + th,len * 0.64),
  w(-hw * 0.93,lift * 0.3 + th,len * 0.08),
 ];
 const sp = w(0,lift * 0.55 + th * 1.38,len * 0.16);
 for (let i = 0;i < 4;i += 1) {
  const j = (i + 1) % 4,mx = (bR[i][0] + bR[j][0]) * 0.5 - cx,mz = (bR[i][2] + bR[j][2]) * 0.5 - cz,h = Math.hypot(mx,mz) || 1;
  bd.quad(bR[i],bR[j],tR[j],tR[i],[mx / h,0.16,mz / h],i % 2 === 0 ? PW :PC,1);
 }
 bd.tri(tR[0],tR[1],sp,[0,1,0],pal.mossLight,0,gain);
 bd.tri(tR[1],tR[2],sp,[0,1,0],pal.mossLight,0,gain * 0.97);
 bd.tri(tR[2],tR[3],sp,[0,1,0],pal.mossDeep,0,gain * 0.96);
 bd.tri(tR[3],tR[0],sp,[0,1,0],pal.mossDeep,0,gain * 0.92);
 bd.tri(bR[0],bR[3],bR[2],[0,-1,0],pal.mossDeep,0,gain * 0.84);
 bd.tri(bR[0],bR[2],bR[1],[0,-1,0],pal.mossDeep,0,gain * 0.84);
}
function addSplitPlate(
 bd:PG,pts:ReadonlyArray<PointXZTuple>,yBase:number,yTop:number,
 pal:HexTileThemePalette,topCols:readonly [string,string,string],gain:number,
):void {
 const ctr = centroidXZ(pts),rB = scalePoly(pts,ctr,0.97),rO = scalePoly(pts,ctr,1),rS = scalePoly(pts,ctr,0.92),rC = scalePoly(pts,ctr,0.72);
 const yL = yBase + 0.008,yH = yTop - 0.02,yS = yTop - 0.009,yCr = yTop - 0.003;
 for (let i = 0;i < rB.length;i += 1) {
  const j = (i + 1) % rB.length;
  bd.tri([ctr[0],yBase,ctr[1]],[rB[j][0],yBase,rB[j][1]],[rB[i][0],yBase,rB[i][1]],[0,-1,0],pal.plinthMortar,0,0.82 * gain);
 }
 linkRings(bd,rB,yBase,rO,yL,ctr,-0.55,[PC],1);
 linkRings(bd,rO,yL,rO,yH,ctr,0.05,[PW],1);
 linkRings(bd,rO,yH,rS,yS,ctr,0.68,[PW,PC],1);
 linkRings(bd,rS,yS,rC,yCr,ctr,0.85,[pal.stoneSecondary,pal.creaseGroove],0,gain);
 for (let i = 0;i < rC.length;i += 1) {
  const j = (i + 1) % rC.length;
  bd.tri([ctr[0],yTop,ctr[1]],[rC[i][0],yCr,rC[i][1]],[rC[j][0],yCr,rC[j][1]],[0,1,0],topCols[i % 3],0,gain);
 }
}
export function buildHexTileGeometry(variant:HexTileVariant,theme:IslandId,state:HexTileState):HexTileBuildResult {
 const pal = HEX_TILE_THEMES[theme];
 const sG = state === 'dew-wet' ? 0.91 :state === 'depressed' ? 0.96 :1.0;
 const mG = state === 'dew-wet' ? 1.05 :1.0;
 const bd = new PG(),ori:PointXZTuple = [0,0];
 const rFoot = hexRing(0.552),rPlinth = hexRing(0.562);
 for (let i = 0;i < 6;i += 1) {
  const j = (i + 1) % 6;
  bd.tri([0,0,0],[rFoot[j][0],0,rFoot[j][1]],[rFoot[i][0],0,rFoot[i][1]],[0,-1,0],pal.plinthMortar,0,0.84);
 }
 linkRings(bd,rFoot,0,rPlinth,0.05,ori,0.12,[pal.plinthMortar],0,0.92 * sG);
 if (variant === 'standard-hex' || variant === 'moss-rimmed-hex') {
  const rCut = hexRing(HEX_CIRCUMRADIUS_M),rPT = hexRing(0.548),rBv = hexRing(0.476);
  const rSV = hexRing(0.442),rSI = hexRing(0.412),rIn = hexRing(0.195);
  linkRings(bd,rPlinth,0.05,rCut,0.06,ori,-0.52,[PC],1);
  linkRings(bd,rCut,0.06,rCut,0.114,ori,0.04,[PW],1);
  linkRings(bd,rCut,0.114,rPT,0.128,ori,0.65,[PW],1);
  linkRings(bd,rPT,0.128,rBv,0.138,ori,0.82,[pal.stoneSecondary,pal.stonePrimary],0,sG);
  linkRings(bd,rBv,0.138,rSV,0.131,ori,0.72,[pal.creaseGroove],0,sG * 0.95);
  linkRings(bd,rSV,0.131,rSI,0.139,ori,0.78,[PW,PC],1);
  linkRings(bd,rSI,0.139,rIn,0.14,ori,0.98,[pal.stonePrimary,pal.stoneHighlight,pal.stoneSecondary],0,sG);
  for (let i = 0;i < 6;i += 1) {
  const j = (i + 1) % 6;
  const tc = i % 3 === 0 ? pal.stoneHighlight :i % 3 === 1 ? pal.stonePrimary :pal.stoneSecondary;
  bd.tri([0,0.142,0],[rIn[i][0],0.14,rIn[i][1]],[rIn[j][0],0.14,rIn[j][1]],[0,1,0],tc,0,sG);
  }
  if (variant === 'moss-rimmed-hex') {
  const rimSpecs:readonly [number,number,number,number,number,number][] = [
   [0,-0.036,0.23,0.0255,0.0034,0],
   [1,0.032,0.21,0.025,0.003,Math.PI],
   [2,-0.034,0.22,0.0255,0.0032,0],
   [4,-0.03,0.22,0.025,0.0032,0],
   [5,0.034,0.205,0.0245,0.0028,Math.PI],
  ];
  for (const [m,sOff,len,hw,lift,flip] of rimSpecs) {
   const a = Math.PI / 6 + (m * Math.PI) / 3,dPerp = 0.448;
   const cx = dPerp * Math.cos(a) - sOff * Math.sin(a);
   const cz = dPerp * Math.sin(a) + sOff * Math.cos(a);
   const yaw = flip === 0 ? a :a + Math.PI;
   addMossLeaf(bd,cx,hexTileSurfaceY(cx,cz),cz,yaw,len,hw,lift,pal,mG,hexTileSurfaceY);
  }
  }
 } else {
  for (let i = 0;i < 6;i += 1) {
  const j = (i + 1) % 6;
  bd.tri([0,0.05,0],[rPlinth[i][0],0.05,rPlinth[i][1]],[rPlinth[j][0],0.05,rPlinth[j][1]],[0,1,0],pal.creaseGroove,0,0.78 * sG);
  }
  const v = hexRing(HEX_CIRCUMRADIUS_M);
  addSplitPlate(bd,[[-0.06,0.042],[-0.468,-0.184],v[4],v[5],[0.448,-0.228]],0.051,0.144,pal,[pal.stoneHighlight,pal.stonePrimary,pal.stoneSecondary],sG);
  addSplitPlate(bd,[[-0.034,0.078],[0.462,-0.198],v[0],v[1],[-0.018,0.5023]],0.051,0.134,pal,[pal.stonePrimary,pal.stoneSecondary,pal.stoneHighlight],sG * 0.98);
  addSplitPlate(bd,[[-0.082,0.082],[-0.056,0.5023],v[2],v[3],[-0.482,-0.152]],0.051,0.125,pal,[pal.stoneSecondary,pal.stonePrimary,pal.creaseGroove],sG * 0.95);
  addMossLeaf(bd,-0.055,0.0506,0.135,-0.05,0.072,0.011,0.0028,pal,mG);
 }
 return bd.build();
}
function attachPaperShader(mat:THREE.MeshStandardMaterial,fl:readonly [number,number,number],lockEdge:boolean):void {
 mat.onBeforeCompile = (sh) => {
  if (lockEdge) {
  sh.vertexShader = sh.vertexShader.replace(
  '#include <color_vertex>',
  '#if defined( USE_COLOR_ALPHA )\n vColor = vec4( 1.0 );\n#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )\n vColor = vec3( 1.0 );\n#endif\n#ifdef USE_COLOR\n vColor *= color;\n#endif',
  );
  }
  sh.fragmentShader = sh.fragmentShader.replace(
  '#include <lights_fragment_end>',
  `#include <lights_fragment_end>\nreflectedLight.indirectDiffuse = max( reflectedLight.indirectDiffuse,diffuseColor.rgb * vec3( ${fl[0].toFixed(3)},${fl[1].toFixed(3)},${fl[2].toFixed(3)} ) );`,
  );
 };
}
export function createHexTileMaterials(state:HexTileState = 'dry'):[THREE.MeshStandardMaterial,THREE.MeshStandardMaterial] {
 const wet = state === 'dew-wet';
 const sM = new THREE.MeshStandardMaterial({
  name:'ripple-hex-tiles-paper-surface',vertexColors:true,flatShading:true,side:THREE.FrontSide,
  roughness:wet ? 0.52 :state === 'depressed' ? 0.79 :0.85,metalness:0.03,
 });
 attachPaperShader(sM,[0.285,0.272,0.254],false);
 sM.customProgramCacheKey = () => 'ripple-a065-hex-tiles-surface-v1';
 const cM = new THREE.MeshStandardMaterial({
  name:'ripple-hex-tiles-paper-cut-edge',color:new THREE.Color(PW),vertexColors:true,flatShading:true,
  side:THREE.FrontSide,roughness:wet ? 0.58 :0.73,metalness:0.01,
  emissive:new THREE.Color(PW),emissiveIntensity:0.08,
 });
 attachPaperShader(cM,[0.43,0.416,0.396],true);
 cM.customProgramCacheKey = () => 'ripple-a065-hex-tiles-cutedge-v1';
 return [sM,cM];
}
function navAndAnchors(variant:HexTileVariant,state:HexTileState) {
 const dy = state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
 const nom = variant === 'cracked-flagstone' ? 0.138 :HEX_TOP_HEIGHT_M;
 const eff = Number((nom + dy).toFixed(4)),ey = Number((0.128 + dy).toFixed(4));
 const a = HEX_APOTHEM_M,qx = Number((0.75 * HEX_CIRCUMRADIUS_M).toFixed(4)),qz = Number((0.5 * a).toFixed(4));
 const anchors = freezeDeep<Record<HexTileAnchorName,Vec3Tuple>>({
  centerTop:[0,eff,0],baseOrigin:[0,0,0],
  edgeN:[0,ey,-a],edgeNE:[qx,ey,-qz],edgeSE:[qx,ey,qz],
  edgeS:[0,ey,a],edgeSW:[-qx,ey,qz],edgeNW:[-qx,ey,-qz],
 });
 const proxy = freezeDeep<HexTileNavCollisionProxy>({
  walkable:true,circumradiusM:HEX_CIRCUMRADIUS_M,apothemM:HEX_APOTHEM_M,
  nominalTopY:nom,effectiveTopY:eff,submeshDepressionOffsetM:dy,
  surfaceTag:state === 'dew-wet' ? 'paper-stone-dew-wet' :state === 'depressed' ? 'paper-stone-depressed' :'paper-stone-dry',
  frictionMultiplier:state === 'dew-wet' ? 0.86 :1.0,
  polygonXZ:hexRing(HEX_CIRCUMRADIUS_M).map(([x,z]):PointXZTuple => [Number(x.toFixed(4)),Number(z.toFixed(4))]),
 });
 return { anchors,proxy };
}
export function generateHoneycombHexPlacements(rings = 2,gapM = 0.032):HexTilePlacement[] {
 const pitchR = HEX_CIRCUMRADIUS_M + gapM / Math.sqrt(3);
 const out:HexTilePlacement[] = [];
 const tints = ['#FFFFFF','#FFFDF8','#FAF6EE','#F7F2E7','#FDF9F1'] as const;
 let idx = 0;
 for (let q = -rings;q <= rings;q += 1) {
  const r0 = Math.max(-rings,-q - rings),r1 = Math.min(rings,-q + rings);
  for (let r = r0;r <= r1;r += 1) {
  out.push({
  x:Number((1.5 * pitchR * q).toFixed(4)),y:0,
  z:Number((Math.sqrt(3) * pitchR * (r + q * 0.5)).toFixed(4)),
  yawRad:((idx % 6) * Math.PI) / 3,scale:1,tintHex:tints[idx % tints.length],
  });
  idx += 1;
  }
 }
 return out;
}
export class HexTilesModule {
 public readonly root:THREE.Group;
 public readonly mesh:THREE.Mesh;
 public readonly materials:readonly [THREE.MeshStandardMaterial,THREE.MeshStandardMaterial];
 private variant:HexTileVariant;
 private theme:IslandId;
 private state:HexTileState;
 private meta:Omit<HexTileBuildResult,'geometry'>;
 private dp = false;
 public constructor(opts:HexTileOptions = {}) {
  this.variant = opts.variant ?? 'standard-hex';
  this.theme = opts.theme ?? 'morning-moss';
  this.state = opts.state ?? 'dry';
  this.materials = createHexTileMaterials(this.state);
  const bt = buildHexTileGeometry(this.variant,this.theme,this.state);
  this.meta = bt;
  this.mesh = new THREE.Mesh(bt.geometry,[this.materials[0],this.materials[1]]);
  this.mesh.name = `hex-tile-mesh-${this.variant}`;
  this.mesh.position.y = this.state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
  this.mesh.castShadow = true;
  this.mesh.receiveShadow = true;
  this.root = new THREE.Group();
  this.root.name = `A065-E01-hex-tiles-${this.variant}`;
  this.root.add(this.mesh);
 }
 private rebuild():void {
  if (this.dp) return;
  const prev = this.mesh.geometry,bt = buildHexTileGeometry(this.variant,this.theme,this.state);
  this.mesh.geometry = bt.geometry;
  this.mesh.name = `hex-tile-mesh-${this.variant}`;
  this.mesh.position.y = this.state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
  this.meta = bt;
  prev.dispose();
 }
 public setTheme(islandId:IslandId):void { if (this.theme !== islandId) { this.theme = islandId;this.rebuild();} }
 public getTheme():IslandId { return this.theme;}
 public setState(state:HexTileState):void {
  const wet = state === 'dew-wet';
  this.materials[0].roughness = wet ? 0.52 :state === 'depressed' ? 0.79 :0.85;
  this.materials[1].roughness = wet ? 0.58 :0.73;
  this.mesh.position.y = state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
  if (this.state !== state) { this.state = state;this.rebuild();}
 }
 public getState():HexTileState { return this.state;}
 public setVariant(variant:HexTileVariant):void {
  if (this.variant !== variant) { this.variant = variant;this.root.name = `A065-E01-hex-tiles-${variant}`;this.rebuild();}
 }
 public getVariant():HexTileVariant { return this.variant;}
 public getAnchors():Readonly<Record<HexTileAnchorName,Vec3Tuple>> { return navAndAnchors(this.variant,this.state).anchors;}
 public getAnchorWorldPosition(name:HexTileAnchorName,target = new THREE.Vector3()):THREE.Vector3 {
  const a = this.getAnchors()[name];
  target.set(a[0],a[1],a[2]);
  this.root.updateWorldMatrix(true,false);
  return target.applyMatrix4(this.root.matrixWorld);
 }
 public getNavCollisionProxy():Readonly<HexTileNavCollisionProxy> { return navAndAnchors(this.variant,this.state).proxy;}
 public getBudgetStats():HexTileBudgetStats {
  const { surfaceTriangles,cutEdgeTriangles,degenerateTriangles,flippedTriangles,minY,maxY } = this.meta;
  const triangles = surfaceTriangles + cutEdgeTriangles,pos = this.mesh.geometry.getAttribute('position');
  return {
  assetId:'A065',code:'E01',variant:this.variant,theme:this.theme,state:this.state,
  triangles,surfaceTriangles,cutEdgeTriangles,vertices:pos ? pos.count :0,
  bones:0,materials:2,meshes:1,drawCalls:2,degenerateTriangles,flippedTriangles,
  minY,maxY,submeshOffsetY:this.mesh.position.y,
  withinBudget:triangles >= 84 && triangles <= 220 && !degenerateTriangles && !flippedTriangles && Math.abs(minY) < 1e-5,
  };
 }
 public dispose():void {
  if (this.dp) return;
  this.dp = true;
  this.mesh.geometry.dispose();
  this.materials[0].dispose();
  this.materials[1].dispose();
  this.root.remove(this.mesh);
 }
}
export const createHexTile = (options?:HexTileOptions):HexTilesModule => new HexTilesModule(options);
export function createHexTileClusterBatch(
 placements:readonly HexTilePlacement[],opts:HexTileBatchOptions = {},
):HexTileClusterBatch {
 const variant = opts.variant ?? 'standard-hex',useVar = opts.subtleCardToneVariation ?? true;
 let theme = opts.theme ?? 'morning-moss',state = opts.state ?? 'dry';
 const cnt = Math.max(1,placements.length),materials = createHexTileMaterials(state);
 let bt = buildHexTileGeometry(variant,theme,state);
 const instancedMesh = new THREE.InstancedMesh(bt.geometry,[materials[0],materials[1]],cnt);
 instancedMesh.name = `A065-E01-hex-tiles-cluster-batch-${variant}-${cnt}`;
 instancedMesh.position.y = state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
 instancedMesh.castShadow = true;
 instancedMesh.receiveShadow = true;
 const dm = new THREE.Object3D(),cTmp = new THREE.Color();
 const tints = ['#FFFFFF','#FFFDF7','#FAF5EB','#F7F1E5','#FDF9F0'] as const;
 for (let i = 0;i < cnt;i += 1) {
  const p = placements[i] ?? { x:0,z:0 },sc = p.scale ?? 1;
  dm.position.set(p.x,p.y ?? 0,p.z);dm.rotation.set(0,p.yawRad ?? 0,0);dm.scale.set(sc,sc,sc);
  dm.updateMatrix();instancedMesh.setMatrixAt(i,dm.matrix);
  cTmp.set(p.tintHex ?? (useVar ? tints[i % tints.length] :'#FFFFFF'));
  instancedMesh.setColorAt(i,cTmp);
 }
 instancedMesh.instanceMatrix.needsUpdate = true;
 if (instancedMesh.instanceColor) instancedMesh.instanceColor.needsUpdate = true;
 instancedMesh.computeBoundingSphere();
 const root = new THREE.Group();
 root.name = 'A065-E01-hex-tiles-cluster-root';
 root.add(instancedMesh);
 let dp = false;
 const rf = ():void => {
  const prev = instancedMesh.geometry;
  bt = buildHexTileGeometry(variant,theme,state);
  instancedMesh.geometry = bt.geometry;
  instancedMesh.position.y = state === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
  prev.dispose();
 };
 return {
  root,instancedMesh,materials,
  setTheme(id:IslandId):void { if (!dp && theme !== id) { theme = id;rf();} },
  getTheme:() => theme,
  setState(next:HexTileState):void {
  if (dp) return;
  const wet = next === 'dew-wet';
  materials[0].roughness = wet ? 0.52 :next === 'depressed' ? 0.79 :0.85;
  materials[1].roughness = wet ? 0.58 :0.73;
  instancedMesh.position.y = next === 'depressed' ? HEX_DEPRESSED_OFFSET_M :0;
  if (state !== next) { state = next;rf();}
  },
  getState:() => state,
  getBudgetStats():HexTileBatchBudgetStats {
  const tris = bt.surfaceTriangles + bt.cutEdgeTriangles;
  return {
  assetId:'A065',code:'E01',variant,theme,state,
  instanceCount:placements.length,trianglesPerInstance:tris,totalRenderedTriangles:tris * placements.length,
  bones:0,materials:2,instancedMeshes:1,drawCalls:2,cutEdgeProtectedFromInstanceColor:true,
  };
  },
  dispose():void {
  if (dp) return;
  dp = true;instancedMesh.geometry.dispose();materials[0].dispose();materials[1].dispose();
  instancedMesh.dispose();root.remove(instancedMesh);
  },
 };
}
