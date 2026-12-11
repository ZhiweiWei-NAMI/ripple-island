import * as THREE from 'three';

export type DeepPartial<T> = T extends ReadonlyArray<infer U>
 ? ReadonlyArray<DeepPartial<U>>
 : T extends object
  ? { [K in keyof T]?: DeepPartial<T[K]> }
  : T;

export type ChestState = 'closed' | 'opening' | 'open';
export type ChestClipName = 'closed' | 'open_burst' | 'open_idle';
export type ChestBoneName = 'root_ground' | 'chest_base' | 'lid_hinge' | 'lock_plate';
export type ChestSocketName = 'ground' | 'lootMount' | 'lockFront' | 'lidTop';

export interface SurfaceFeedbackState {
 telegraph: number;
 hitFlash: number;
}

export interface TreasureChestPalette {
 woodMid: string;
 woodLight: string;
 woodDark: string;
 woodGroove: string;
 cavityWall: string;
 cavityFloor: string;
 strapIron: string;
 strapBrass: string;
 rivetGold: string;
 lockGold: string;
 lockBevel: string;
 keyholeDark: string;
 cutEdge: string;
 previewCrystal: string;
}

export interface TreasureChestConfig {
 width: number;
 depth: number;
 baseHeight: number;
 closedHeight: number;
 wallThickness: number;
 maxOpenDeg: number;
 initialState: ChestState;
 showPreviewLoot: boolean;
 palette: TreasureChestPalette;
}

export const DEFAULT_TREASURE_CHEST_CONFIG: TreasureChestConfig = {
 width: 0.56,
 depth: 0.38,
 baseHeight: 0.22,
 closedHeight: 0.36,
 wallThickness: 0.036,
 maxOpenDeg: 65,
 initialState: 'closed',
 showPreviewLoot: false,
 palette: {
  woodMid: '#8C4A3E',
  woodLight: '#A45A4B',
  woodDark: '#723A30',
  woodGroove: '#592B23',
  cavityWall: '#472824',
  cavityFloor: '#371E1B',
  strapIron: '#68433B',
  strapBrass: '#B88B4A',
  rivetGold: '#E8C167',
  lockGold: '#ECC465',
  lockBevel: '#C69942',
  keyholeDark: '#3A2622',
  cutEdge: '#FAF6EE',
  previewCrystal: '#5FD2D6',
 },
};

type V3 = [number, number, number];
interface Stream {
 pos: number[];
 norm: number[];
 col: number[];
 idx: number[];
 wgt: number[];
}

const clamp01 = (v: number): number => (!Number.isFinite(v) ? 0 : v < 0 ? 0 : v > 1 ? 1 : v);

function mergeChestConfig(
 base: TreasureChestConfig,
 ov?: DeepPartial<TreasureChestConfig>,
): TreasureChestConfig {
 if (!ov) return { ...base, palette: { ...base.palette } };
 const p = ov.palette;
 return {
  width: ov.width ?? base.width,
  depth: ov.depth ?? base.depth,
  baseHeight: ov.baseHeight ?? base.baseHeight,
  closedHeight: ov.closedHeight ?? base.closedHeight,
  wallThickness: ov.wallThickness ?? base.wallThickness,
  maxOpenDeg: ov.maxOpenDeg ?? base.maxOpenDeg,
  initialState: ov.initialState ?? base.initialState,
  showPreviewLoot: ov.showPreviewLoot ?? base.showPreviewLoot,
  palette: {
   woodMid: p?.woodMid ?? base.palette.woodMid,
   woodLight: p?.woodLight ?? base.palette.woodLight,
   woodDark: p?.woodDark ?? base.palette.woodDark,
   woodGroove: p?.woodGroove ?? base.palette.woodGroove,
   cavityWall: p?.cavityWall ?? base.palette.cavityWall,
   cavityFloor: p?.cavityFloor ?? base.palette.cavityFloor,
   strapIron: p?.strapIron ?? base.palette.strapIron,
   strapBrass: p?.strapBrass ?? base.palette.strapBrass,
   rivetGold: p?.rivetGold ?? base.palette.rivetGold,
   lockGold: p?.lockGold ?? base.palette.lockGold,
   lockBevel: p?.lockBevel ?? base.palette.lockBevel,
   keyholeDark: p?.keyholeDark ?? base.palette.keyholeDark,
   cutEdge: p?.cutEdge ?? base.palette.cutEdge,
   previewCrystal: p?.previewCrystal ?? base.palette.previewCrystal,
  },
 };
}

class ChestBuilder {
 private readonly surf: Stream = { pos: [], norm: [], col: [], idx: [], wgt: [] };
 private readonly edge: Stream = { pos: [], norm: [], col: [], idx: [], wgt: [] };
 private readonly tmp = new THREE.Color();

 public tri(a: V3, b: V3, c: V3, out: V3, hex: string, bone: number, cut = false, sh = 1): void {
  let p1 = b;
  let p2 = c;
  const ux = p1[0] - a[0], uy = p1[1] - a[1], uz = p1[2] - a[2];
  const vx = p2[0] - a[0], vy = p2[1] - a[1], vz = p2[2] - a[2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz);
  if (len <= 1e-8 || !Number.isFinite(len)) return;
  if (nx * out[0] + ny * out[1] + nz * out[2] < 0) {
   const t = p1; p1 = p2; p2 = t;
   nx = -nx; ny = -ny; nz = -nz;
  }
  nx /= len; ny /= len; nz /= len;
  this.tmp.set(hex);
  const cr = Math.min(1, this.tmp.r * sh);
  const cg = Math.min(1, this.tmp.g * sh);
  const cb = Math.min(1, this.tmp.b * sh);
  const s = cut ? this.edge : this.surf;
  for (const q of [a, p1, p2]) {
   s.pos.push(q[0], q[1], q[2]);
   s.norm.push(nx, ny, nz);
   s.col.push(cr, cg, cb);
   s.idx.push(bone, 0, 0, 0);
   s.wgt.push(1, 0, 0, 0);
  }
 }

 public quad(a: V3, b: V3, c: V3, d: V3, out: V3, hex: string, bone: number, cut = false, sh = 1): void {
  this.tri(a, b, c, out, hex, bone, cut, sh);
  this.tri(a, c, d, out, hex, bone, cut, sh);
 }

 public box(
  x0: number, x1: number, y0: number, y1: number, z0: number, z1: number,
  cols: { top?: string; bottom?: string; front?: string; back?: string; left?: string; right?: string },
  bone: number,
  cut = false,
 ): void {
  if (cols.top) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], cols.top, bone, cut);
  if (cols.bottom) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], cols.bottom, bone, cut);
  if (cols.front) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], cols.front, bone, cut);
  if (cols.back) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], cols.back, bone, cut);
  if (cols.left) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], cols.left, bone, cut);
  if (cols.right) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], cols.right, bone, cut);
 }

 public rivet(c: V3, n: V3, u: V3, v: V3, r: number, h: number, hex: string, bone: number): void {
  const sides = 4;
  const apex: V3 = [c[0] + n[0] * h, c[1] + n[1] * h, c[2] + n[2] * h];
  const ring: V3[] = [];
  for (let i = 0; i < sides; i++) {
   const th = ((i + 0.5) * Math.PI * 2) / sides;
   const cs = Math.cos(th) * r, sn = Math.sin(th) * r;
   ring.push([c[0] + u[0] * cs + v[0] * sn, c[1] + u[1] * cs + v[1] * sn, c[2] + u[2] * cs + v[2] * sn]);
  }
  for (let i = 0; i < sides; i++) {
   const j = (i + 1) % sides;
   const out: V3 = [
    (ring[i][0] + ring[j][0]) * 0.5 - c[0] + n[0] * r * 0.6,
    (ring[i][1] + ring[j][1]) * 0.5 - c[1] + n[1] * r * 0.6,
    (ring[i][2] + ring[j][2]) * 0.5 - c[2] + n[2] * r * 0.6,
   ];
   this.tri(ring[i], ring[j], apex, out, hex, bone, false, i < 2 ? 1.06 : 0.9);
  }
 }

 private mkGeom(s: Stream): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(s.norm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(s.col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(s.idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(s.wgt, 4));
  g.deleteAttribute('uv');
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
 }

 public finish() {
  return {
   surfaceGeometry: this.mkGeom(this.surf),
   cutEdgeGeometry: this.mkGeom(this.edge),
   totalTriangles: (this.surf.pos.length + this.edge.pos.length) / 9,
  };
 }
}

function buildChest(cfg: TreasureChestConfig) {
 const b = new ChestBuilder();
 const pal = cfg.palette;
 const hx = cfg.width * 0.5, hz = cfg.depth * 0.5;
 const bh = cfg.baseHeight, ch = cfg.closedHeight, wt = cfg.wallThickness;
 const ix = hx - wt, iz = hz - wt, floorY = 0.046;
 const B_BASE = 1, B_LID = 2, B_LOCK = 3;

 const gy0 = bh * 0.47, gy1 = bh * 0.53;
 b.box(-hx, hx, 0, gy0, -hz, hz, { bottom: pal.woodGroove, front: pal.woodDark, back: pal.woodDark, left: pal.woodGroove, right: pal.woodGroove }, B_BASE);
 b.box(-hx + 0.005, hx - 0.005, gy0, gy1, -hz + 0.005, hz - 0.005, { front: pal.woodGroove, back: pal.woodGroove, left: pal.woodGroove, right: pal.woodGroove }, B_BASE);
 b.box(-hx, hx, gy1, bh, -hz, hz, { front: pal.woodMid, back: pal.woodMid, left: pal.woodDark, right: pal.woodDark }, B_BASE);

 b.quad([-hx, bh, hz], [hx, bh, hz], [ix, bh, iz], [-ix, bh, iz], [0, 1, 0], pal.woodLight, B_BASE);
 b.quad([hx, bh, -hz], [-hx, bh, -hz], [-ix, bh, -iz], [ix, bh, -iz], [0, 1, 0], pal.woodMid, B_BASE);
 b.quad([-hx, bh, -hz], [-hx, bh, hz], [-ix, bh, iz], [-ix, bh, -iz], [0, 1, 0], pal.woodMid, B_BASE);
 b.quad([hx, bh, hz], [hx, bh, -hz], [ix, bh, -iz], [ix, bh, iz], [0, 1, 0], pal.woodMid, B_BASE);

 b.quad([-ix, floorY, iz], [ix, floorY, iz], [ix, bh, iz], [-ix, bh, iz], [0, 0, -1], pal.cavityWall, B_BASE);
 b.quad([ix, floorY, -iz], [-ix, floorY, -iz], [-ix, bh, -iz], [ix, bh, -iz], [0, 0, 1], pal.cavityWall, B_BASE);
 b.quad([-ix, floorY, -iz], [-ix, floorY, iz], [-ix, bh, iz], [-ix, bh, -iz], [1, 0, 0], pal.cavityWall, B_BASE);
 b.quad([ix, floorY, iz], [ix, floorY, -iz], [ix, bh, -iz], [ix, bh, iz], [-1, 0, 0], pal.cavityWall, B_BASE);
 b.quad([-ix, floorY, iz], [ix, floorY, iz], [ix, floorY, -iz], [-ix, floorY, -iz], [0, 1, 0], pal.cavityFloor, B_BASE);

 const cw = 0.056, chH = 0.068, cp = 0.004;
 for (const sx of [-1, 1] as const) {
  const x0 = Math.min(sx * (hx + cp), sx * (hx - cw));
  const x1 = Math.max(sx * (hx + cp), sx * (hx - cw));
  b.box(x0, x1, 0.002, chH, hz - cw, hz + cp, {
   top: pal.strapIron, front: pal.strapBrass,
   left: sx < 0 ? pal.strapBrass : pal.strapIron,
   right: sx > 0 ? pal.strapBrass : pal.strapIron,
  }, B_BASE);
  b.rivet([sx * (hx - cw * 0.45), chH * 0.5, hz + cp + 0.001], [0, 0, 1], [1, 0, 0], [0, 1, 0], 0.011, 0.007, pal.rivetGold, B_BASE);
 }

 const lidH = ch - bh;
 const arch: Array<[number, number]> = [
  [-hz, bh], [-hz * 0.9, bh + lidH * 0.46], [-hz * 0.44, bh + lidH * 0.89],
  [0, bh + lidH], [hz * 0.44, bh + lidH * 0.89], [hz * 0.9, bh + lidH * 0.46], [hz, bh],
 ];
 const fCols = [pal.woodDark, pal.woodMid, pal.woodLight, pal.woodLight, pal.woodMid, pal.woodMid];
 for (let i = 0; i < arch.length - 1; i++) {
  const [z0, y0] = arch[i], [z1, y1] = arch[i + 1];
  b.quad([-hx, y0, z0], [-hx, y1, z1], [hx, y1, z1], [hx, y0, z0], [0, z1 - z0, -(y1 - y0)], fCols[i], B_LID);
 }
 for (const sx of [-1, 1] as const) {
  const x = sx * hx, outX: V3 = [sx, 0, 0], cPt: V3 = [x, bh + lidH * 0.35, 0];
  for (let i = 0; i < arch.length - 1; i++) {
   b.tri(cPt, [x, arch[i][1], arch[i][0]], [x, arch[i + 1][1], arch[i + 1][0]], outX, pal.woodDark, B_LID, false, i % 2 ? 0.93 : 1);
  }
  b.tri(cPt, [x, arch[arch.length - 1][1], arch[arch.length - 1][0]], [x, arch[0][1], arch[0][0]], outX, pal.woodDark, B_LID, false, 0.9);
 }
 b.quad([-hx, bh, hz], [-ix, bh, iz], [ix, bh, iz], [hx, bh, hz], [0, -1, 0], pal.woodMid, B_LID);
 b.quad([hx, bh, -hz], [ix, bh, -iz], [-ix, bh, -iz], [-hx, bh, -hz], [0, -1, 0], pal.woodDark, B_LID);
 b.quad([-hx, bh, -hz], [-ix, bh, -iz], [-ix, bh, iz], [-hx, bh, hz], [0, -1, 0], pal.woodDark, B_LID);
 b.quad([hx, bh, hz], [ix, bh, iz], [ix, bh, -iz], [hx, bh, -hz], [0, -1, 0], pal.woodDark, B_LID);

 const inArch: Array<[number, number]> = [[-iz, bh], [-iz * 0.56, bh + lidH * 0.62], [0, bh + lidH * 0.76], [iz * 0.56, bh + lidH * 0.62], [iz, bh]];
 for (let i = 0; i < inArch.length - 1; i++) {
  const [z0, y0] = inArch[i], [z1, y1] = inArch[i + 1];
  b.quad([-ix, y0, z0], [ix, y0, z0], [ix, y1, z1], [-ix, y1, z1], [0, -(z1 - z0), y1 - y0], pal.cavityWall, B_LID);
 }
 for (const sx of [-1, 1] as const) {
  const x = sx * ix, inX: V3 = [-sx, 0, 0], hub: V3 = [x, bh + 0.01, 0];
  for (let i = 0; i < inArch.length - 1; i++) {
   b.tri(hub, [x, inArch[i][1], inArch[i][0]], [x, inArch[i + 1][1], inArch[i + 1][0]], inX, pal.cavityFloor, B_LID);
  }
 }

 const strapPts: Array<[number, number]> = arch.map(([z, y]) => {
  const dy = y - bh + 0.08, inv = 0.007 / Math.hypot(z, dy);
  return [z + z * inv, y + dy * inv];
 });
 for (const sx of [-0.15, 0.15]) {
  const xL = sx - 0.025, xR = sx + 0.025;
  for (let i = 0; i < strapPts.length - 1; i++) {
   const [z0, y0] = strapPts[i], [z1, y1] = strapPts[i + 1];
   const [bz0, by0] = arch[i], [bz1, by1] = arch[i + 1];
   b.quad([xL, y0, z0], [xL, y1, z1], [xR, y1, z1], [xR, y0, z0], [0, z1 - z0, -(y1 - y0)], pal.strapBrass, B_LID);
   b.quad([xL, by0, bz0], [xL, by1, bz1], [xL, y1, z1], [xL, y0, z0], [-1, 0, 0], pal.strapIron, B_LID);
   b.quad([xR, by0, bz0], [xR, y0, z0], [xR, y1, z1], [xR, by1, bz1], [1, 0, 0], pal.strapIron, B_LID);
  }
  const last = arch.length - 1;
  b.quad([xL, arch[last][1], arch[last][0]], [xR, arch[last][1], arch[last][0]], [xR, strapPts[last][1], strapPts[last][0]], [xL, strapPts[last][1], strapPts[last][0]], [0, -0.3, 1], pal.strapIron, B_LID);
  b.quad([xR, arch[0][1], arch[0][0]], [xL, arch[0][1], arch[0][0]], [xL, strapPts[0][1], strapPts[0][0]], [xR, strapPts[0][1], strapPts[0][0]], [0, -0.3, -1], pal.strapIron, B_LID);

  for (const seg of [4, 5] as const) {
   const [z0, y0] = strapPts[seg], [z1, y1] = strapPts[seg + 1];
   const dz = z1 - z0, dy = y1 - y0, len = Math.hypot(dz, dy);
   b.rivet([sx, (y0 + y1) * 0.5, (z0 + z1) * 0.5], [0, dz / len, -dy / len], [1, 0, 0], [0, dy / len, dz / len], 0.0125, 0.0085, pal.rivetGold, B_LID);
  }
  b.box(xL, xR, bh - 0.036, bh - 0.002, hz, hz + 0.006, { bottom: pal.strapIron, front: pal.strapBrass, left: pal.strapIron, right: pal.strapIron }, B_BASE);
  b.box(xL, xR, bh - 0.03, bh + 0.004, -hz - 0.006, -hz, { back: pal.strapIron, left: pal.strapIron, right: pal.strapIron }, B_BASE);
 }

 const lw = 0.052, lh = 0.056, chm = 0.015, lockY = bh - 0.025, zB = hz + 0.001, zF = hz + 0.015;
 const oct: Array<[number, number]> = [
  [-lw + chm, lockY + lh], [lw - chm, lockY + lh], [lw, lockY + lh - chm], [lw, lockY - lh + chm],
  [lw - chm, lockY - lh], [-lw + chm, lockY - lh], [-lw, lockY - lh + chm], [-lw, lockY + lh - chm],
 ];
 for (let i = 0; i < oct.length; i++) {
  const j = (i + 1) % oct.length;
  const [x0, y0] = oct[i], [x1, y1] = oct[j];
  b.tri([0, lockY, zF], [x0, y0, zF], [x1, y1, zF], [0, 0, 1], pal.lockGold, B_LOCK, false, i < 3 ? 1.05 : 0.98);
  b.quad([x0, y0, zB], [x0, y0, zF], [x1, y1, zF], [x1, y1, zB], [-(y1 - y0), x1 - x0, 0.15], pal.lockBevel, B_LOCK);
 }
 const kz = zF + 0.0022, ky = lockY + 0.012, kr = 0.014;
 for (let i = 0; i < 6; i++) {
  const a0 = (i * Math.PI) / 3, a1 = ((i + 1) * Math.PI) / 3;
  b.tri([0, ky, kz], [Math.cos(a0) * kr, ky + Math.sin(a0) * kr, kz], [Math.cos(a1) * kr, ky + Math.sin(a1) * kr, kz], [0, 0, 1], pal.keyholeDark, B_LOCK);
 }
 b.quad([-0.0105, lockY - 0.032, kz], [0.0105, lockY - 0.032, kz], [0.0065, ky - 0.004, kz], [-0.0065, ky - 0.004, kz], [0, 0, 1], pal.keyholeDark, B_LOCK);

 b.box(-hx - 0.001, hx + 0.001, bh + 0.001, bh + 0.007, hz, hz + 0.0025, { top: pal.cutEdge, front: pal.cutEdge }, B_LID, true);
 b.box(-hx + 0.004, hx - 0.004, ch, ch + 0.003, -0.0035, 0.0035, { top: pal.cutEdge, front: pal.cutEdge }, B_LID, true);
 b.box(-hx - 0.001, -lw - 0.004, bh - 0.005, bh, hz, hz + 0.002, { front: pal.cutEdge }, B_BASE, true);
 b.box(lw + 0.004, hx + 0.001, bh - 0.005, bh, hz, hz + 0.002, { front: pal.cutEdge }, B_BASE, true);
 for (let i = 0; i < oct.length; i++) {
  const j = (i + 1) % oct.length;
  const x0 = oct[i][0] * 1.075, y0 = lockY + (oct[i][1] - lockY) * 1.075;
  const x1 = oct[j][0] * 1.075, y1 = lockY + (oct[j][1] - lockY) * 1.075;
  b.quad([oct[i][0], oct[i][1], zB + 0.001], [x0, y0, zB + 0.001], [x1, y1, zB + 0.001], [oct[j][0], oct[j][1], zB + 0.001], [0, 0, 1], pal.cutEdge, B_LOCK, true);
 }

 if (cfg.showPreviewLoot) {
  const cy = 0.145, cr = 0.068, tA: V3 = [0, cy + 0.055, 0], bA: V3 = [0, cy - 0.055, 0];
  for (let i = 0; i < 6; i++) {
   const a0 = (i * Math.PI) / 3, a1 = ((i + 1) * Math.PI) / 3;
   const p0: V3 = [Math.cos(a0) * cr, cy, Math.sin(a0) * cr], p1: V3 = [Math.cos(a1) * cr, cy, Math.sin(a1) * cr];
   b.tri(p0, p1, tA, [(p0[0] + p1[0]) * 0.5, 0.5, (p0[2] + p1[2]) * 0.5], pal.previewCrystal, B_BASE, false, i % 2 ? 1.08 : 0.94);
   b.tri(p1, p0, bA, [(p0[0] + p1[0]) * 0.5, -0.5, (p0[2] + p1[2]) * 0.5], pal.previewCrystal, B_BASE, false, 0.8);
  }
 }

 return b.finish();
}

function createChestMaterial(
 key: string,
 roughness: number,
 uniforms: { uTelegraph: { value: number }; uHitFlash: { value: number } },
): THREE.MeshStandardMaterial {
 const mat = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness,
  metalness: 0,
  side: THREE.FrontSide,
 });
 mat.name = key;
 mat.userData.uniforms = uniforms;
 mat.customProgramCacheKey = () => key;
 mat.onBeforeCompile = (shader) => {
  shader.uniforms.uTelegraph = uniforms.uTelegraph;
  shader.uniforms.uHitFlash = uniforms.uHitFlash;
  shader.fragmentShader = 'uniform float uTelegraph;\nuniform float uHitFlash;\n' + shader.fragmentShader;
  shader.fragmentShader = shader.fragmentShader.replace(
   '#include <opaque_fragment>',
   `float tg=clamp(uTelegraph,0.0,1.0);if(tg>0.0001){outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.16,0.82,0.52)+vec3(0.42,0.19,0.04),tg*0.68);}
    float hf=clamp(uHitFlash,0.0,1.0);if(hf>0.0001){outgoingLight=mix(outgoingLight,vec3(0.980,0.965,0.933),hf*0.88);}
    #include <opaque_fragment>`,
  );
 };
 return mat;
}

export class TreasureChestMesh {
 public readonly root: THREE.Group;
 public readonly config: TreasureChestConfig;
 public readonly surfaceMaterial: THREE.MeshStandardMaterial;
 public readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
 public readonly surfaceMesh: THREE.SkinnedMesh;
 public readonly cutEdgeMesh: THREE.SkinnedMesh;
 public readonly skeleton: THREE.Skeleton;
 public readonly bones: Record<ChestBoneName, THREE.Bone>;
 public readonly sockets: Record<ChestSocketName, THREE.Object3D>;
 public readonly triangleCount: number;

 private readonly feedbackUniforms = { uTelegraph: { value: 0 }, uHitFlash: { value: 0 } };
 private state: ChestState = 'closed';
 private activeClip: ChestClipName = 'closed';
 private openAmount = 0;
 private openVelocity = 0;
 private clipTime = 0;
 private disposed = false;

 public constructor(options?: DeepPartial<TreasureChestConfig>) {
  this.config = mergeChestConfig(DEFAULT_TREASURE_CHEST_CONFIG, options);
  this.root = new THREE.Group();
  this.root.name = 'A063_treasure_chest';
  this.root.position.set(0, 0, 0);

  const bh = this.config.baseHeight, hz = this.config.depth * 0.5, ch = this.config.closedHeight;
  const rootGround = new THREE.Bone(); rootGround.name = 'root_ground';
  const chestBase = new THREE.Bone(); chestBase.name = 'chest_base'; rootGround.add(chestBase);
  const lidHinge = new THREE.Bone(); lidHinge.name = 'lid_hinge'; lidHinge.position.set(0, bh, -hz); chestBase.add(lidHinge);
  const lockPlate = new THREE.Bone(); lockPlate.name = 'lock_plate'; lockPlate.position.set(0, bh - 0.025, hz + 0.001); chestBase.add(lockPlate);
  this.bones = { root_ground: rootGround, chest_base: chestBase, lid_hinge: lidHinge, lock_plate: lockPlate };

  const mkSock = (name: ChestSocketName, parent: THREE.Object3D, p: V3) => {
   const o = new THREE.Object3D(); o.name = name; o.position.set(p[0], p[1], p[2]); parent.add(o); return o;
  };
  this.sockets = {
   ground: mkSock('ground', rootGround, [0, 0, 0]),
   lootMount: mkSock('lootMount', chestBase, [0, 0.125, 0]),
   lockFront: mkSock('lockFront', lockPlate, [0, 0, 0.016]),
   lidTop: mkSock('lidTop', lidHinge, [0, ch - bh, hz]),
  };

  this.surfaceMaterial = createChestMaterial('ripple-a063-chest-surface-v1', 0.92, this.feedbackUniforms);
  this.cutEdgeMaterial = createChestMaterial('ripple-a063-chest-cutedge-v1', 0.86, this.feedbackUniforms);

  const built = buildChest(this.config);
  this.triangleCount = built.totalTriangles;

  this.surfaceMesh = new THREE.SkinnedMesh(built.surfaceGeometry, this.surfaceMaterial);
  this.surfaceMesh.name = 'treasure_chest_surface';
  this.surfaceMesh.castShadow = true;
  this.surfaceMesh.receiveShadow = true;
  this.surfaceMesh.frustumCulled = false;

  this.cutEdgeMesh = new THREE.SkinnedMesh(built.cutEdgeGeometry, this.cutEdgeMaterial);
  this.cutEdgeMesh.name = 'treasure_chest_cut_edge';
  this.cutEdgeMesh.receiveShadow = true;
  this.cutEdgeMesh.frustumCulled = false;

  this.surfaceMesh.add(rootGround);
  this.root.add(this.surfaceMesh, this.cutEdgeMesh);
  this.root.updateMatrixWorld(true);

  this.skeleton = new THREE.Skeleton([rootGround, chestBase, lidHinge, lockPlate]);
  this.surfaceMesh.bind(this.skeleton);
  this.cutEdgeMesh.bind(this.skeleton);
  this.setChestState(this.config.initialState);
 }

 public setChestState(state: ChestState): void {
  this.state = state;
  this.openVelocity = 0;
  this.clipTime = 0;
  this.activeClip = state === 'closed' ? 'closed' : state === 'opening' ? 'open_burst' : 'open_idle';
  this.openAmount = state === 'closed' ? 0 : state === 'opening' ? 0.52 : 1;
  this.applyPose(0);
 }

 public getChestState(): ChestState { return this.state; }

 public setOpenAmount(amount01: number): void {
  const c = clamp01(amount01);
  this.openAmount = c;
  this.openVelocity = 0;
  this.state = c <= 0.001 ? 'closed' : c >= 0.999 ? 'open' : 'opening';
  this.activeClip = this.state === 'closed' ? 'closed' : 'open_idle';
  this.applyPose(0);
 }

 public getOpenAmount(): number { return this.openAmount; }

 public playClip(clip: ChestClipName): void {
  this.activeClip = clip;
  this.clipTime = 0;
  if (clip === 'closed') {
   this.state = this.openAmount > 0.01 ? 'opening' : 'closed';
  } else if (clip === 'open_burst') {
   if (this.openAmount >= 0.98) this.openAmount = 0;
   this.openVelocity = 3.8;
   this.state = 'opening';
  } else {
   this.openAmount = 1;
   this.openVelocity = 0;
   this.state = 'open';
   this.applyPose(0);
  }
 }

 public update(dtSec: number): void {
  if (this.disposed || !Number.isFinite(dtSec) || dtSec <= 0) return;
  const dt = Math.min(dtSec, 0.1);
  this.clipTime += dt;
  if (this.activeClip === 'closed') {
   this.openVelocity += (-68 * this.openAmount - 16 * this.openVelocity) * dt;
   this.openAmount += this.openVelocity * dt;
   if (this.openAmount <= 0.002 && Math.abs(this.openVelocity) < 0.02) {
    this.openAmount = 0; this.openVelocity = 0; this.state = 'closed';
   } else {
    this.state = 'opening';
   }
   this.applyPose(0);
  } else if (this.activeClip === 'open_burst') {
   this.openVelocity += (92 * (1 - this.openAmount) - 11.5 * this.openVelocity) * dt;
   this.openAmount = Math.max(0, Math.min(1.12, this.openAmount + this.openVelocity * dt));
   const jiggle = Math.exp(-this.clipTime * 9) * Math.sin(this.clipTime * 34) * 0.06;
   if (Math.abs(1 - this.openAmount) < 0.004 && Math.abs(this.openVelocity) < 0.02) {
    this.openAmount = 1; this.openVelocity = 0; this.state = 'open'; this.activeClip = 'open_idle';
   } else {
    this.state = 'opening';
   }
   this.applyPose(jiggle);
  } else {
   this.openAmount = 1;
   this.state = 'open';
   this.applyPose(0, Math.sin(this.clipTime * 2.4) * 0.016);
  }
 }

 private applyPose(lockPitch: number, extraLid = 0): void {
  const maxRad = THREE.MathUtils.degToRad(this.config.maxOpenDeg);
  this.bones.root_ground.position.set(0, 0, 0);
  this.bones.chest_base.position.set(0, 0, 0);
  this.bones.lid_hinge.rotation.set(-(this.openAmount * maxRad + extraLid), 0, 0);
  this.bones.lock_plate.rotation.set(lockPitch, 0, 0);
  this.root.position.set(0, 0, 0);
  this.root.updateMatrixWorld(true);
  this.skeleton.update();
 }

 public setSurfaceFeedback(fb: Partial<SurfaceFeedbackState>): void {
  if (fb.telegraph !== undefined) this.feedbackUniforms.uTelegraph.value = clamp01(fb.telegraph);
  if (fb.hitFlash !== undefined) this.feedbackUniforms.uHitFlash.value = clamp01(fb.hitFlash);
 }
 public setTelegraph(v: number): void { this.feedbackUniforms.uTelegraph.value = clamp01(v); }
 public setHitFlash(v: number): void { this.feedbackUniforms.uHitFlash.value = clamp01(v); }
 public getSurfaceFeedback(): SurfaceFeedbackState {
  return { telegraph: this.feedbackUniforms.uTelegraph.value, hitFlash: this.feedbackUniforms.uHitFlash.value };
 }

 public computeMinWorldY(): number {
  this.root.updateMatrixWorld(true);
  this.skeleton.update();
  const v = new THREE.Vector3();
  let minY = Infinity;
  for (const m of [this.surfaceMesh, this.cutEdgeMesh]) {
   const n = m.geometry.getAttribute('position').count;
   for (let i = 0; i < n; i++) {
    m.getVertexPosition(i, v);
    v.applyMatrix4(m.matrixWorld);
    if (v.y < minY) minY = v.y;
   }
  }
  return minY;
 }

 public dispose(): void {
  if (this.disposed) return;
  this.disposed = true;
  this.surfaceMesh.geometry.dispose();
  this.cutEdgeMesh.geometry.dispose();
  this.skeleton.dispose();
  this.surfaceMaterial.dispose();
  this.cutEdgeMaterial.dispose();
 }
}

export function createTreasureChestMesh(options?: DeepPartial<TreasureChestConfig>): TreasureChestMesh {
 return new TreasureChestMesh(options);
}
