import * as THREE from 'three';
export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const RAIL_AND_SIGN_VARIANTS = ['rail-and-sign-combo', 'guardrail-span-2m4', 'wayfinding-signpost'] as const;
export type RailAndSignVariant = (typeof RAIL_AND_SIGN_VARIANTS)[number];
export const RAIL_AND_SIGN_STATES = ['calm', 'wind-quiver', 'highlighted'] as const;
export type RailAndSignState = (typeof RAIL_AND_SIGN_STATES)[number];
export const RAIL_AND_SIGN_ANCHORS = ['railSnapStart', 'railSnapEnd', 'signPostBase', 'upperArrowTip', 'lowerArrowTip'] as const;
export type RailAndSignAnchorName = (typeof RAIL_AND_SIGN_ANCHORS)[number];
export const WAYFINDING_SEMANTICS = ['trial', 'look', 'return'] as const;
export type WayfindingSemantic = (typeof WAYFINDING_SEMANTICS)[number];
export const WAYFINDING_SIGN_COLORS: Readonly<Record<WayfindingSemantic, string>> = {
  trial: '#794F3B', look: '#48656A', return: '#4E6668',
};
export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];
export interface RailAndSignThemePalette {
  railTopCap: string; railTopBevel: string; timberPost: string; timberShadow: string;
  plinthStone: string; plinthShadow: string; ballastLight: string; signFrameRim: string;
  cutEdgeLight: string; cutEdgeCore: string;
}
export interface RailAndSignObstacleBox {
  id: string; min: Vec3Tuple; max: Vec3Tuple;
  tag: 'guardrail-barrier' | 'wayfinding-signpost';
  blocksMovement: true; blocksFallOffEdge: boolean;
}
export interface RailAndSignNavCollisionProxy {
  walkable: false; walkablePolygons: readonly [];
  obstacleBoxes: ReadonlyArray<RailAndSignObstacleBox>;
  guardrailHeightM: number; signpostHeightM: number; spanLengthM: number;
}
export interface RailSignBuildResult {
  geometry: THREE.BufferGeometry; surfaceTriangles: number; cutEdgeTriangles: number;
  degenerateTriangles: number; flippedTriangles: number; minY: number; maxY: number;
  upperArrowTip: Vec3Tuple; lowerArrowTip: Vec3Tuple;
}
export interface RailAndSignBudgetStats extends Omit<RailSignBuildResult, 'geometry' | 'upperArrowTip' | 'lowerArrowTip'> {
  assetId: 'A074'; code: 'E10'; variant: RailAndSignVariant; theme: IslandId;
  state: RailAndSignState; triangles: number; vertices: number;
  bones: 0; materials: 2; meshes: 1; drawCalls: 2; withinBudget: boolean;
}
export interface RailAndSignOptions {
  variant?: RailAndSignVariant; theme?: IslandId; state?: RailAndSignState;
  upperSemantic?: WayfindingSemantic; lowerSemantic?: WayfindingSemantic;
}
export interface GuardrailSegmentPlacement {
  x?: number; y?: number; z?: number; yawRad?: number; scale?: number;
  start?: PointXZTuple; end?: PointXZTuple;
}
export interface GuardrailLineBatchOptions {
  variant?: 'guardrail-span-2m4' | 'rail-and-sign-combo'; theme?: IslandId; state?: RailAndSignState;
}
export interface GuardrailLineBatchBudgetStats {
  assetId: 'A074'; code: 'E10'; variant: 'guardrail-span-2m4' | 'rail-and-sign-combo';
  theme: IslandId; state: RailAndSignState; instanceCount: number; trianglesPerInstance: number;
  totalRenderedTriangles: number; bones: 0; materials: 2; instancedMeshes: 1; drawCalls: 2;
}
export interface GuardrailLineBatch {
  readonly root: THREE.Group; readonly instancedMesh: THREE.InstancedMesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setTheme(islandId: IslandId): void; getTheme(): IslandId;
  setState(state: RailAndSignState): void; getState(): RailAndSignState;
  getNavCollisionProxy(): Readonly<RailAndSignNavCollisionProxy>;
  getBudgetStats(): GuardrailLineBatchBudgetStats; dispose(): void;
}
const SPAN_M = 2.40, HS = 1.20, RAIL_H = 0.92, COMBO_SIGN_H = 1.48, STANDALONE_SIGN_H = 1.32, PW = '#FAF6EE', PC = '#EFE8DA';
const mkT = (
  railTopCap: string, railTopBevel: string, timberPost: string, timberShadow: string,
  plinthStone: string, plinthShadow: string, ballastLight: string, signFrameRim: string
): Readonly<RailAndSignThemePalette> => ({
  railTopCap, railTopBevel, timberPost, timberShadow, plinthStone, plinthShadow,
  ballastLight, signFrameRim, cutEdgeLight: PW, cutEdgeCore: PC,
});
export const RAIL_AND_SIGN_THEMES: Readonly<Record<IslandId, Readonly<RailAndSignThemePalette>>> = {
  'lighthouse-center': mkT('#F3E8D0', '#DEC9A3', '#8B6849', '#5E4430', '#968B79', '#676055', '#B7A78E', '#C6B38E'),
  'morning-moss': mkT('#EFE4CC', '#D6C5A2', '#826347', '#58412E', '#948E7B', '#686455', '#B0A991', '#BFB08D'),
  'moon-shell': mkT('#F7ECD4', '#E7CFA0', '#97704B', '#684B31', '#C2A879', '#8C744C', '#DFC696', '#D2BC92'),
  'purple-bell': mkT('#EDE3D5', '#CBBBD3', '#755B4B', '#4F3C32', '#837191', '#564663', '#A392B2', '#B7A7BF'),
  'red-maple': mkT('#F3E4CE', '#DFBC9B', '#88513B', '#5C3325', '#AD6754', '#784134', '#CA8571', '#C8A889'),
  'wind-lantern': mkT('#F6ECDA', '#E6D3AF', '#956E49', '#66492F', '#C7B493', '#8E7D62', '#DFCEAF', '#CEBC97'),
};
const BUDGETS: Record<RailAndSignVariant, readonly [number, number]> = {
  'rail-and-sign-combo': [210, 296], 'guardrail-span-2m4': [96, 170], 'wayfinding-signpost': [120, 210],
};
interface Bucket { p: number[]; n: number[]; c: number[]; u: number[]; }
class PaperGeom {
  private readonly bk: [Bucket, Bucket] = [{ p: [], n: [], c: [], u: [] }, { p: [], n: [], c: [], u: [] }];
  private readonly cm = new Map<string, THREE.Color>();
  degen = 0;
  tri(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, h: Vec3Tuple, hex: string, grp: 0 | 1, gn = 1): void {
    let p0 = a, p1 = b, p2 = c;
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-8) { this.degen += 1; return; }
    if (nx * h[0] + ny * h[1] + nz * h[2] < 0) { const t = p1; p1 = p2; p2 = t; nx = -nx; ny = -ny; nz = -nz; }
    nx /= l; ny /= l; nz /= l;
    let col = this.cm.get(hex);
    if (!col) { col = new THREE.Color(hex); this.cm.set(hex, col); }
    const cr = Math.min(1, col.r * gn), cg = Math.min(1, col.g * gn), cb = Math.min(1, col.b * gn);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), buc = this.bk[grp];
    for (const v of [p0, p1, p2]) {
      buc.p.push(v[0], v[1], v[2]); buc.n.push(nx, ny, nz); buc.c.push(cr, cg, cb);
      buc.u.push((ay >= ax && ay >= az ? v[0] : ax >= az ? v[2] : v[0]) * 0.65 + 0.5, (ay >= ax && ay >= az ? v[2] : v[1]) * 0.65 + 0.5);
    }
  }
  quad(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, d: Vec3Tuple, h: Vec3Tuple, hex: string, grp: 0 | 1, gn = 1): void {
    this.tri(a, b, c, h, hex, grp, gn); this.tri(a, c, d, h, hex, grp, gn);
  }
  cap(r: readonly Vec3Tuple[], up: boolean, hex: string, grp: 0 | 1, gn = 1): void {
    for (let i = 1; i + 1 < r.length; i += 1) this.tri(r[0], up ? r[i] : r[i + 1], up ? r[i + 1] : r[i], [0, up ? 1 : -1, 0], hex, grp, gn);
  }
  band(rA: readonly Vec3Tuple[], rB: readonly Vec3Tuple[], cx: number, cz: number, ny: number, fn: (i: number) => string, grp: 0 | 1, gn = 1): void {
    const n = rA.length;
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n, mx = (rA[i][0] + rA[j][0]) * 0.5 - cx, mz = (rA[i][2] + rA[j][2]) * 0.5 - cz;
      this.quad(rA[i], rA[j], rB[j], rB[i], [mx, ny, mz], fn(i), grp, gn);
    }
  }
  build(uTip: Vec3Tuple, lTip: Vec3Tuple): RailSignBuildResult {
    const [b0, b1] = this.bk, v0 = b0.p.length / 3, v1 = b1.p.length / 3;
    const cat = (x: number[], y: number[]) => { const o = new Float32Array(x.length + y.length); o.set(x, 0); o.set(y, x.length); return o; };
    const pos = cat(b0.p, b1.p), nrm = cat(b0.n, b1.n), col = cat(b0.c, b1.c), uv = cat(b0.u, b1.u);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.addGroup(0, v0, 0); g.addGroup(v0, v1, 1); g.computeBoundingBox(); g.computeBoundingSphere();
    let flip = 0, deg = this.degen, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.length; i += 3) { if (pos[i + 1] < minY) minY = pos[i + 1]; if (pos[i + 1] > maxY) maxY = pos[i + 1]; }
    for (let i = 0; i < pos.length; i += 9) {
      const ux = pos[i + 3] - pos[i], uy = pos[i + 4] - pos[i + 1], uz = pos[i + 5] - pos[i + 2], vx = pos[i + 6] - pos[i], vy = pos[i + 7] - pos[i + 1], vz = pos[i + 8] - pos[i + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      if (Math.hypot(cx, cy, cz) < 1e-8) deg += 1; else if (cx * nrm[i] + cy * nrm[i + 1] + cz * nrm[i + 2] <= 0) flip += 1;
    }
    return {
      geometry: g, surfaceTriangles: v0 / 3, cutEdgeTriangles: v1 / 3, degenerateTriangles: deg, flippedTriangles: flip,
      minY: Number.isFinite(minY) ? Number(minY.toFixed(5)) : 0, maxY: Number.isFinite(maxY) ? Number(maxY.toFixed(5)) : 0,
      upperArrowTip: uTip, lowerArrowTip: lTip,
    };
  }
}
function addPlinthPost(bd: PaperGeom, cx: number, cz: number, pal: RailAndSignThemePalette, tenon: boolean, g: number): void {
  const { timberPost: tP, timberShadow: tS, plinthStone: p1, plinthShadow: p2, ballastLight: bL } = pal;
  const sq = (r: number, y: number): Vec3Tuple[] => [[cx - r, y, cz + r], [cx + r, y, cz + r], [cx + r, y, cz - r], [cx - r, y, cz - r]];
  const r0 = sq(0.115, 0), r1 = sq(0.098, 0.116), r2 = sq(0.074, 0.142);
  bd.cap(r0, false, p2, 0, 0.8 * g);
  bd.band(r0, r1, cx, cz, 0.03, (i) => (i % 2 === 0 ? p1 : p2), 0, g);
  bd.band(r1, r2, cx, cz, 0.14, (i) => (i % 2 === 0 ? PW : PC), 1);
  bd.cap(r2, true, bL, 0, 1.02 * g);
  const hw = 0.052, b: Vec3Tuple[] = [[cx - hw, 0.136, cz + hw * 0.92], [cx + hw, 0.136, cz + hw * 0.92], [cx + hw * 0.92, 0.136, cz - hw], [cx - hw * 0.92, 0.136, cz - hw]];
  const topY = tenon ? 0.912 : 0.876;
  const t: Vec3Tuple[] = b.map((p): Vec3Tuple => [cx + (p[0] - cx) * 0.88, topY, cz + (p[2] - cz) * 0.88]);
  bd.cap(b, false, tS, 0, 0.82 * g);
  bd.band(b, t, cx, cz, 0, (i) => (i < 2 ? tP : tS), 0, g);
  if (tenon) {
    const ap: Vec3Tuple = [cx, 0.942, cz];
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4;
      bd.tri(t[i], t[j], ap, [(t[i][0] + t[j][0]) * 0.5 - cx, 0.10, (t[i][2] + t[j][2]) * 0.5 - cz], i < 2 ? PW : PC, 1);
    }
  } else {
    bd.cap(t, true, tP, 0, g);
  }
}
function extrudeX(
  bd: PaperGeom,
  yz: ReadonlyArray<readonly [number, number]>,
  cs: ReadonlyArray<readonly [string, 0 | 1, number]>,
  capTris: ReadonlyArray<readonly [number, number, number]>
): void {
  const n = yz.length; let cy = 0;
  for (const [y] of yz) cy += y;
  cy /= n;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n, [yA, zA] = yz[i], [yB, zB] = yz[j], [hex, grp, gn] = cs[i];
    bd.quad([-HS, yA, zA], [HS, yA, zA], [HS, yB, zB], [-HS, yB, zB], [0, (yA + yB) * 0.5 - cy, (zA + zB) * 0.5], hex, grp, gn);
  }
  for (const sx of [-1, 1] as const) {
    const ring = yz.map(([y, z]): Vec3Tuple => [sx * HS, y, z]);
    for (const [a, b, c] of capTris) bd.tri(ring[a], ring[b], ring[c], [sx, 0, 0], sx === 1 ? PW : PC, 1);
  }
}
function addRails(bd: PaperGeom, pal: RailAndSignThemePalette, g: number): void {
  const { railTopCap: rC, railTopBevel: rB, timberPost: tP, timberShadow: tS } = pal;
  const uz = 0.086, u2 = 0.032, mz = 0.046;
  extrudeX(
    bd,
    [[0.830, uz], [0.886, uz], [RAIL_H, u2], [RAIL_H, -u2], [0.886, -uz], [0.830, -uz]],
    [[rB, 0, g], [PW, 1, 1], [rC, 0, 1.03 * g], [PC, 1, 1], [tP, 0, 0.96 * g], [tS, 0, 0.88 * g]],
    [[0, 1, 5], [1, 4, 5], [1, 2, 4], [2, 3, 4]]
  );
  extrudeX(
    bd,
    [[0.460, mz], [0.514, mz], [0.538, 0], [0.514, -mz], [0.460, -mz]],
    [[tP, 0, g], [PW, 1, 1], [PC, 1, 1], [tS, 0, 0.95 * g], [tS, 0, 0.85 * g]],
    [[0, 1, 4], [1, 3, 4], [1, 2, 3]]
  );
}
function addCragPost(bd: PaperGeom, cx: number, cz: number, nAcc: 1 | 2, topY: number, pal: RailAndSignThemePalette, g: number): void {
  const { railTopBevel: rBv, timberPost: tP, timberShadow: tS, plinthStone: p1, plinthShadow: p2, ballastLight: bL } = pal;
  const rads = [0.168, 0.152, 0.164, 0.148, 0.162];
  const ring = (sc: number, y: number): Vec3Tuple[] => rads.map((r, k): Vec3Tuple => {
    const a = (k * Math.PI * 2) / 5 + 0.24; return [cx + r * sc * Math.cos(a), y, cz + r * 0.92 * sc * Math.sin(a)];
  });
  const rB = ring(1, 0), rM = ring(0.91, 0.094), rT = ring(0.70, 0.130), ap: Vec3Tuple = [cx - 0.010, 0.156, cz + 0.008], cols = [p1, bL, p2];
  bd.cap(rB, false, p2, 0, 0.78 * g);
  bd.band(rB, rM, cx, cz, 0.04, (i) => cols[i % 3], 0, g);
  bd.band(rM, rT, cx, cz, 0.18, (i) => (i % 2 === 0 ? PW : PC), 1);
  for (let i = 0; i < 5; i += 1) bd.tri(rT[i], rT[(i + 1) % 5], ap, [0, 1, 0], cols[(i + 1) % 3], 0, 1.03 * g);
  const pebs = nAcc === 2
    ? [[cx + 0.228, cz + 0.098, 0.066, 0.076], [cx - 0.224, cz - 0.092, 0.062, 0.068]] as const
    : [[cx - 0.226, cz + 0.096, 0.066, 0.074]] as const;
  for (const [px, pz, rad, h] of pebs) {
    const b: Vec3Tuple[] = [[px - rad, 0, pz + rad * 0.85], [px + rad, 0, pz + rad * 0.90], [px + rad * 0.88, 0, pz - rad], [px - rad * 0.92, 0, pz - rad * 0.82]];
    const t: Vec3Tuple[] = b.map((p): Vec3Tuple => [px + (p[0] - px) * 0.62, h, pz + (p[2] - pz) * 0.62]);
    bd.cap(b, false, p2, 0, 0.78 * g); bd.band(b, t, px, pz, 0.04, (i) => (i % 2 === 0 ? bL : p1), 0, g); bd.cap(t, true, PW, 1);
  }
  const pn = (ox: number, y: number, oz: number, r: number): Vec3Tuple[] => Array.from({ length: 5 }, (_, k): Vec3Tuple => {
    const a = (k * Math.PI * 2) / 5 + 0.15; return [ox + r * Math.cos(a), y, oz + r * Math.sin(a)];
  });
  const h0 = pn(cx, 0.112, cz, 0.064), h1 = pn(cx - 0.018, topY - 0.028, cz - 0.012, 0.054), h2 = pn(cx - 0.020, topY, cz - 0.014, 0.036);
  bd.cap(h0, false, tS, 0, 0.8 * g);
  bd.band(h0, h1, cx - 0.01, cz - 0.008, 0.01, (i) => (i % 2 === 0 ? tP : tS), 0, g);
  bd.band(h1, h2, cx - 0.020, cz - 0.014, 0.09, (i) => (i % 2 === 0 ? PW : PC), 1);
  bd.cap(h2, true, rBv, 0, 1.03 * g);
}
function addBlade(bd: PaperGeom, pX: number, cY: number, pZ: number, wM: number, dir: -1 | 1, yaw: number, roll: number, sem: WayfindingSemantic, g: number): Vec3Tuple {
  const fHex = WAYFINDING_SIGN_COLORS[sem], hH = 0.104, hT = 0.028, uS = dir * 0.12;
  const cY0 = Math.cos(yaw), sY0 = Math.sin(yaw), cR = Math.cos(roll), sR = Math.sin(roll);
  const toW = (lx: number, ly: number, lz: number): Vec3Tuple => {
    const ux = uS + lx, rx = ux * cR - ly * sR, ry = ux * sR + ly * cR;
    return [pX + rx * cY0 - lz * sY0, cY + ry, pZ + rx * sY0 + lz * cY0];
  };
  const nW = (nx: number, ny: number, nz: number): Vec3Tuple => {
    const rx = nx * cR - ny * sR, ry = nx * sR + ny * cR;
    return [rx * cY0 - nz * sY0, ry, rx * sY0 + nz * cY0];
  };
  const prof = (ins: number): Array<readonly [number, number]> => {
    const xT = -dir * (wM * 0.48 - ins), xS = dir * (wM * 0.28 - ins * 0.45), xP = dir * (wM * 0.53 - ins * 1.35), h = hH - ins;
    return dir === 1 ? [[xT, -h], [xS, -h], [xP, 0], [xS, h], [xT, h]] : [[xT, h], [xS, h], [xP, 0], [xS, -h], [xT, -h]];
  };
  const o2 = prof(0), i2 = prof(0.020), nF = nW(0, 0, 1), nB = nW(0, 0, -1);
  const fO = o2.map(([x, y]) => toW(x, y, hT)), bO = o2.map(([x, y]) => toW(x, y, -hT));
  const fI = i2.map(([x, y]) => toW(x, y, hT + 0.002)), bI = i2.map(([x, y]) => toW(x, y, -hT - 0.002));
  for (let i = 0; i < 5; i += 1) {
    const j = (i + 1) % 5, eOut = nW(o2[j][1] - o2[i][1], -(o2[j][0] - o2[i][0]), 0);
    bd.quad(fO[i], fO[j], bO[j], bO[i], eOut, i % 2 === 0 ? PW : PC, 1);
    bd.quad(fO[i], fO[j], fI[j], fI[i], nF, PW, 1, 1.01);
    bd.quad(bO[j], bO[i], bI[i], bI[j], nB, PC, 1, 0.99);
  }
  for (let i = 1; i < 4; i += 1) {
    bd.tri(fI[0], fI[i], fI[i + 1], nF, fHex, 0, (0.98 + (i % 2) * 0.03) * g);
    bd.tri(bI[0], bI[i + 1], bI[i], nB, fHex, 0, (0.92 + (i % 2) * 0.03) * g);
  }
  const addOrigamiArrow = (sz: 1 | -1) => {
    const z0 = sz * (hT + 0.0065), z1 = sz * (hT + 0.0175);
    const nOut = sz === 1 ? nF : nB, nIn = sz === 1 ? nB : nF;
    const x0 = -0.32 * wM, x1 = 0.03 * wM, x2 = 0.35 * wM, sY = 0.025, hY = 0.062;
    const B0 = toW(dir * x0, -sY, z0), B1 = toW(dir * x1, -sY, z0), B2 = toW(dir * x1, -hY, z0);
    const B3 = toW(dir * x2, 0, z0), B4 = toW(dir * x1, hY, z0), B5 = toW(dir * x1, sY, z0), B6 = toW(dir * x0, sY, z0);
    const R0 = toW(dir * (x0 + 0.06 * wM), 0, z1), R1 = toW(dir * (x1 + 0.07 * wM), 0, z1);
    bd.tri(B0, B1, B5, nIn, PC, 1, 0.90);
    bd.tri(B0, B5, B6, nIn, PC, 1, 0.90);
    bd.tri(B1, B2, B3, nIn, PC, 1, 0.90);
    bd.tri(B1, B3, B5, nIn, PC, 1, 0.90);
    bd.tri(B5, B3, B4, nIn, PC, 1, 0.90);
    bd.tri(B6, B0, R0, nOut, PC, 1, 0.99);
    bd.quad(B0, B1, R1, R0, nOut, PC, 1, 0.96);
    bd.quad(R0, R1, B5, B6, nOut, PW, 1, 1.03);
    bd.tri(B1, B2, R1, nOut, PC, 1, 0.95);
    bd.tri(B2, B3, R1, nOut, PC, 1, 0.98);
    bd.tri(R1, B3, B4, nOut, PW, 1, 1.04);
    bd.tri(R1, B4, B5, nOut, PW, 1, 1.02);
  };
  addOrigamiArrow(1);
  addOrigamiArrow(-1);
  return toW(dir * wM * 0.53, 0, 0);
}
export function buildRailAndSignGeometry(
  variant: RailAndSignVariant, theme: IslandId, state: RailAndSignState,
  upperSemantic?: WayfindingSemantic, lowerSemantic?: WayfindingSemantic
): RailSignBuildResult {
  const pal = RAIL_AND_SIGN_THEMES[theme], bd = new PaperGeom();
  const g = state === 'highlighted' ? 1.08 : 1.0, qY = state === 'wind-quiver' ? 0.085 : 0, qR = state === 'wind-quiver' ? 0.022 : 0;
  if (variant === 'guardrail-span-2m4') {
    for (const px of [-1.12, 0, 1.12]) addPlinthPost(bd, px, 0, pal, true, g);
    addRails(bd, pal, g); return bd.build([HS, RAIL_H, 0], [HS, 0.50, 0]);
  }
  if (variant === 'wayfinding-signpost') {
    addCragPost(bd, 0, 0, 2, STANDALONE_SIGN_H, pal, g);
    return bd.build(
      addBlade(bd, -0.016, 1.05, 0.044, 1.08, -1, -0.08 + qY, qR, upperSemantic ?? 'trial', g),
      addBlade(bd, -0.012, 0.78, -0.042, 1.00, 1, 0.24 - qY * 1.15, -qR * 0.85, lowerSemantic ?? 'look', g)
    );
  }
  for (const px of [-1.12, 0]) addPlinthPost(bd, px, 0, pal, false, g);
  addRails(bd, pal, g); addCragPost(bd, 1.12, 0, 1, COMBO_SIGN_H, pal, g);
  return bd.build(
    addBlade(bd, 1.104, 1.33, 0.050, 1.04, -1, -0.12 + qY, qR, upperSemantic ?? 'return', g),
    addBlade(bd, 1.107, 1.07, 0.056, 0.96, 1, 0.46 - qY * 1.1, -qR * 0.8, lowerSemantic ?? 'look', g)
  );
}
function injectPaperAmbientFloor(mat: THREE.MeshStandardMaterial, paperAmbientFloor: number): void {
  mat.userData.paperAmbientFloor = paperAmbientFloor;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uPaperAmbientFloor = { value: paperAmbientFloor };
    shader.fragmentShader =
      'uniform float uPaperAmbientFloor;\n' +
      shader.fragmentShader.replace(
        '#include <lights_fragment_end>',
        '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse = max( reflectedLight.indirectDiffuse, diffuseColor.rgb * uPaperAmbientFloor );'
      );
  };
}
export function createRailAndSignMaterials(state: RailAndSignState = 'calm'): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const sM = new THREE.MeshStandardMaterial({
    name: 'ripple-rail-and-sign-paper-surface', vertexColors: true, flatShading: true, side: THREE.FrontSide,
    roughness: state === 'highlighted' ? 0.74 : 0.84, metalness: 0.03,
  });
  injectPaperAmbientFloor(sM, 0.30);
  sM.customProgramCacheKey = () => 'ripple-a074-railsign-surface-v2';
  const cM = new THREE.MeshStandardMaterial({
    name: 'ripple-rail-and-sign-paper-cut-edge', color: new THREE.Color(PW), vertexColors: true, flatShading: true, side: THREE.FrontSide,
    roughness: state === 'highlighted' ? 0.62 : 0.73, metalness: 0.01,
    emissive: new THREE.Color(state === 'highlighted' ? '#FFF3D6' : PW),
    emissiveIntensity: state === 'highlighted' ? 0.24 : state === 'wind-quiver' ? 0.10 : 0.07,
  });
  injectPaperAmbientFloor(cM, 0.42);
  cM.customProgramCacheKey = () => 'ripple-a074-railsign-cutedge-v2';
  return [sM, cM];
}
export class RailAndSignModule {
  readonly root: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private v: RailAndSignVariant;
  private th: IslandId;
  private st: RailAndSignState;
  private upS?: WayfindingSemantic;
  private loS?: WayfindingSemantic;
  private m: Omit<RailSignBuildResult, 'geometry'>;
  private dead = false;
  constructor(opt: RailAndSignOptions = {}) {
    this.v = opt.variant ?? 'rail-and-sign-combo'; this.th = opt.theme ?? 'lighthouse-center';
    this.st = opt.state ?? 'calm'; this.upS = opt.upperSemantic; this.loS = opt.lowerSemantic;
    this.materials = createRailAndSignMaterials(this.st);
    const b = buildRailAndSignGeometry(this.v, this.th, this.st, this.upS, this.loS);
    this.m = b;
    this.mesh = new THREE.Mesh(b.geometry, [this.materials[0], this.materials[1]]);
    this.mesh.name = `rail-and-sign-mesh-${this.v}`; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.root = new THREE.Group(); this.root.name = `A074-E10-rail-and-sign-${this.v}`; this.root.add(this.mesh);
  }
  private reb(): void {
    if (this.dead) return;
    const prev = this.mesh.geometry, b = buildRailAndSignGeometry(this.v, this.th, this.st, this.upS, this.loS);
    this.mesh.geometry = b.geometry; this.mesh.name = `rail-and-sign-mesh-${this.v}`; this.m = b; prev.dispose();
  }
  setTheme(id: IslandId): void { if (this.th !== id) { this.th = id; this.reb(); } }
  getTheme(): IslandId { return this.th; }
  setState(st: RailAndSignState): void {
    this.materials[0].roughness = st === 'highlighted' ? 0.74 : 0.84;
    this.materials[1].roughness = st === 'highlighted' ? 0.62 : 0.73;
    this.materials[1].emissive.set(st === 'highlighted' ? '#FFF3D6' : PW);
    this.materials[1].emissiveIntensity = st === 'highlighted' ? 0.24 : st === 'wind-quiver' ? 0.10 : 0.07;
    if (this.st !== st) { this.st = st; this.reb(); }
  }
  getState(): RailAndSignState { return this.st; }
  setVariant(v: RailAndSignVariant): void { if (this.v !== v) { this.v = v; this.root.name = `A074-E10-rail-and-sign-${v}`; this.reb(); } }
  getVariant(): RailAndSignVariant { return this.v; }
  setWayfindingSemantics(up: WayfindingSemantic, lo?: WayfindingSemantic): void { this.upS = up; this.loS = lo ?? this.loS; this.reb(); }
  getAnchors(): Readonly<Record<RailAndSignAnchorName, Vec3Tuple>> {
    const rd = (v: Vec3Tuple): Vec3Tuple => [Number(v[0].toFixed(4)), Number(v[1].toFixed(4)), Number(v[2].toFixed(4))];
    if (this.v === 'wayfinding-signpost') return { railSnapStart: [-0.20, 0, 0], railSnapEnd: [0.20, 0, 0], signPostBase: [0, 0, 0], upperArrowTip: rd(this.m.upperArrowTip), lowerArrowTip: rd(this.m.lowerArrowTip) };
    return { railSnapStart: [-HS, 0, 0], railSnapEnd: [HS, 0, 0], signPostBase: [1.12, 0, 0], upperArrowTip: rd(this.m.upperArrowTip), lowerArrowTip: rd(this.m.lowerArrowTip) };
  }
  getAnchorWorldPosition(name: RailAndSignAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name]; target.set(a[0], a[1], a[2]);
    this.root.updateWorldMatrix(true, false); return target.applyMatrix4(this.root.matrixWorld);
  }
  getNavCollisionProxy(): Readonly<RailAndSignNavCollisionProxy> {
    const boxes: RailAndSignObstacleBox[] = [];
    const sh = this.v === 'rail-and-sign-combo' ? COMBO_SIGN_H : this.v === 'wayfinding-signpost' ? STANDALONE_SIGN_H : 0;
    if (this.v !== 'wayfinding-signpost') boxes.push({ id: 'guardrail-barrier-2m4', min: [-HS, 0, -0.12], max: [HS, RAIL_H, 0.12], tag: 'guardrail-barrier', blocksMovement: true, blocksFallOffEdge: true });
    if (this.v !== 'guardrail-span-2m4') {
      const sx = this.v === 'rail-and-sign-combo' ? 1.12 : 0;
      boxes.push({ id: 'wayfinding-signpost-column', min: [sx - 0.22, 0, -0.20], max: [sx + 0.22, sh, 0.20], tag: 'wayfinding-signpost', blocksMovement: true, blocksFallOffEdge: this.v === 'rail-and-sign-combo' });
    }
    return {
      walkable: false, walkablePolygons: [], obstacleBoxes: boxes,
      guardrailHeightM: this.v === 'wayfinding-signpost' ? 0 : RAIL_H,
      signpostHeightM: sh,
      spanLengthM: this.v === 'wayfinding-signpost' ? 0.40 : SPAN_M,
    };
  }
  getBudgetStats(): RailAndSignBudgetStats {
    const tris = this.m.surfaceTriangles + this.m.cutEdgeTriangles, [lo, hi] = BUDGETS[this.v], pos = this.mesh.geometry.getAttribute('position');
    return {
      assetId: 'A074', code: 'E10', variant: this.v, theme: this.th, state: this.st, triangles: tris,
      surfaceTriangles: this.m.surfaceTriangles, cutEdgeTriangles: this.m.cutEdgeTriangles,
      vertices: pos ? pos.count : 0, bones: 0, materials: 2, meshes: 1, drawCalls: 2,
      degenerateTriangles: this.m.degenerateTriangles, flippedTriangles: this.m.flippedTriangles, minY: this.m.minY, maxY: this.m.maxY,
      withinBudget: tris >= lo && tris <= hi && tris <= 300 && Math.abs(this.m.minY) < 1e-4 && this.m.degenerateTriangles === 0 && this.m.flippedTriangles === 0,
    };
  }
  dispose(): void {
    if (!this.dead) { this.dead = true; this.mesh.geometry.dispose(); this.materials[0].dispose(); this.materials[1].dispose(); this.root.remove(this.mesh); }
  }
}
export function createRailAndSign(options?: RailAndSignOptions): RailAndSignModule { return new RailAndSignModule(options); }
export function generateGuardrailPolylineSegments(waypointsXZ: readonly PointXZTuple[], y = 0): GuardrailSegmentPlacement[] {
  const out: GuardrailSegmentPlacement[] = [];
  for (let i = 0; i + 1 < waypointsXZ.length; i += 1) {
    const a = waypointsXZ[i], b = waypointsXZ[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], dist = Math.hypot(dx, dz);
    if (dist < 1e-4) continue;
    const spans = Math.max(1, Math.round(dist / SPAN_M)), yawRad = Math.atan2(-dz, dx), sc = dist / (spans * SPAN_M);
    for (let s = 0; s < spans; s += 1) {
      const t = (s + 0.5) / spans;
      out.push({ x: Number((a[0] + dx * t).toFixed(5)), y, z: Number((a[1] + dz * t).toFixed(5)), yawRad, scale: sc });
    }
  }
  return out;
}
export function createGuardrailLineBatch(segments: readonly GuardrailSegmentPlacement[], opt: GuardrailLineBatchOptions = {}): GuardrailLineBatch {
  const variant = opt.variant ?? 'guardrail-span-2m4';
  let theme = opt.theme ?? 'lighthouse-center', state = opt.state ?? 'calm';
  const mats = createRailAndSignMaterials(state);
  let built = buildRailAndSignGeometry(variant, theme, state);
  const im = new THREE.InstancedMesh(built.geometry, [mats[0], mats[1]], Math.max(1, segments.length));
  im.name = `A074-E10-guardrail-batch-${variant}-${segments.length}`; im.castShadow = true; im.receiveShadow = true;
  const dm = new THREE.Object3D();
  const res = segments.map((seg) => {
    if (seg.start && seg.end) {
      const dx = seg.end[0] - seg.start[0], dz = seg.end[1] - seg.start[1], len = Math.hypot(dx, dz) || SPAN_M;
      return { x: (seg.start[0] + seg.end[0]) * 0.5, y: seg.y ?? 0, z: (seg.start[1] + seg.end[1]) * 0.5, yawRad: Math.atan2(-dz, dx), scaleX: len / SPAN_M };
    }
    return { x: seg.x ?? 0, y: seg.y ?? 0, z: seg.z ?? 0, yawRad: seg.yawRad ?? 0, scaleX: seg.scale ?? 1 };
  });
  res.forEach((r, idx) => {
    dm.position.set(r.x, r.y, r.z); dm.rotation.set(0, r.yawRad, 0); dm.scale.set(r.scaleX, 1, 1);
    dm.updateMatrix(); im.setMatrixAt(idx, dm.matrix);
  });
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
  const root = new THREE.Group(); root.name = 'A074-E10-guardrail-line-batch-root'; root.add(im);
  let dead = false;
  const reb = () => { if (!dead) { const old = im.geometry; built = buildRailAndSignGeometry(variant, theme, state); im.geometry = built.geometry; old.dispose(); } };
  return {
    root, instancedMesh: im, materials: mats,
    setTheme(next: IslandId) { if (theme !== next) { theme = next; reb(); } },
    getTheme: () => theme,
    setState(next: RailAndSignState) {
      mats[0].roughness = next === 'highlighted' ? 0.74 : 0.84; mats[1].roughness = next === 'highlighted' ? 0.62 : 0.73;
      mats[1].emissive.set(next === 'highlighted' ? '#FFF3D6' : PW);
      mats[1].emissiveIntensity = next === 'highlighted' ? 0.24 : next === 'wind-quiver' ? 0.10 : 0.07;
      if (state !== next) { state = next; reb(); }
    },
    getState: () => state,
    getNavCollisionProxy: () => {
      const obstacleBoxes: RailAndSignObstacleBox[] = res.map((r, idx) => {
        const hL = HS * r.scaleX, c = Math.abs(Math.cos(r.yawRad)), s = Math.abs(Math.sin(r.yawRad));
        const ex = hL * c + 0.12 * s, ez = hL * s + 0.12 * c;
        return {
          id: `guardrail-batch-span-${idx}`, min: [Number((r.x - ex).toFixed(4)), r.y, Number((r.z - ez).toFixed(4))],
          max: [Number((r.x + ex).toFixed(4)), Number((r.y + RAIL_H).toFixed(4)), Number((r.z + ez).toFixed(4))],
          tag: 'guardrail-barrier', blocksMovement: true, blocksFallOffEdge: true,
        };
      });
      return {
        walkable: false, walkablePolygons: [], obstacleBoxes, guardrailHeightM: RAIL_H,
        signpostHeightM: variant === 'rail-and-sign-combo' ? COMBO_SIGN_H : 0,
        spanLengthM: Number(res.reduce((acc, r) => acc + SPAN_M * r.scaleX, 0).toFixed(3)),
      };
    },
    getBudgetStats: () => {
      const tris = built.surfaceTriangles + built.cutEdgeTriangles;
      return { assetId: 'A074', code: 'E10', variant, theme, state, instanceCount: segments.length, trianglesPerInstance: tris, totalRenderedTriangles: tris * segments.length, bones: 0, materials: 2, instancedMeshes: 1, drawCalls: 2 };
    },
    dispose() { if (!dead) { dead = true; im.geometry.dispose(); mats[0].dispose(); mats[1].dispose(); im.dispose(); root.remove(im); } },
  };
}
