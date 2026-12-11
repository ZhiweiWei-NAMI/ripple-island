import * as THREE from 'three';

export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const PAPER_VEGETATION_VARIANTS = ['canopy-tree-with-grass', 'weeping-moss-tree', 'grass-tuft-clump'] as const;
export type PaperVegetationVariant = (typeof PAPER_VEGETATION_VARIANTS)[number];
export const PAPER_VEGETATION_STATES = ['calm', 'breeze', 'strong-wind'] as const;
export type PaperVegetationState = (typeof PAPER_VEGETATION_STATES)[number];
export const PAPER_VEGETATION_ANCHORS = ['trunkBase', 'canopyCenter', 'canopyApex', 'fallingLeafOrigin', 'grassBase'] as const;
export type PaperVegetationAnchorName = (typeof PAPER_VEGETATION_ANCHORS)[number];
export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];
type V3 = Vec3Tuple;

const { sin, cos, atan2, hypot, min, max, PI, sqrt, floor } = Math;
const r4 = (v: number): number => +v.toFixed(4);

export interface PaperVegetationThemePalette {
  readonly trunkLight: string;
  readonly trunkMain: string;
  readonly trunkDeep: string;
  readonly canopyTopBright: string;
  readonly canopyTopMain: string;
  readonly canopyMid: string;
  readonly canopyUnder: string;
  readonly pendantBright: string;
  readonly pendantDeep: string;
  readonly grassLight: string;
  readonly grassMain: string;
  readonly grassDeep: string;
  readonly turfPad: string;
  readonly cutEdgeWhite: string;
  readonly cutEdgeCore: string;
}
type VP = PaperVegetationThemePalette;
type VVar = PaperVegetationVariant;
type VSt = PaperVegetationState;

export interface PaperVegetationObstacleBox {
  readonly id: string;
  readonly min: Vec3Tuple;
  readonly max: Vec3Tuple;
  readonly tag: 'trunk-core' | 'root-buttress';
}
export interface PaperVegetationObstacleCylinder {
  readonly centerXZ: PointXZTuple;
  readonly radiusM: number;
  readonly heightM: number;
}
export interface PaperVegetationNavCollisionProxy {
  readonly assetId: 'A071';
  readonly code: 'E07';
  readonly variant: VVar;
  readonly walkable: boolean;
  readonly passThroughGrass: true;
  readonly walkablePolygons: ReadonlyArray<ReadonlyArray<PointXZTuple>>;
  readonly obstacleCylinder: PaperVegetationObstacleCylinder | null;
  readonly obstacleBoxes: ReadonlyArray<PaperVegetationObstacleBox>;
  readonly canopyRadiusM: number;
  readonly totalHeightM: number;
}
export interface PaperVegetationBudgetStats {
  readonly assetId: 'A071';
  readonly code: 'E07';
  readonly variant: VVar;
  readonly theme: IslandId;
  readonly state: VSt;
  readonly triangles: number;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly vertices: number;
  readonly bones: 0;
  readonly materials: 2;
  readonly meshes: number;
  readonly drawCalls: number;
  readonly degenerateTriangles: number;
  readonly flippedTriangles: number;
  readonly withinBudget: boolean;
}
export interface PaperVegetationOptions {
  readonly variant?: VVar;
  readonly theme?: IslandId;
  readonly state?: VSt;
}
export interface GrassFieldPlacement {
  readonly x: number;
  readonly y?: number;
  readonly z: number;
  readonly yawRad?: number;
  readonly scale?: number;
  readonly phaseOffsetRad?: number;
}
export interface GrassFieldBatchOptions {
  readonly theme?: IslandId;
  readonly state?: VSt;
}
export interface GrassFieldBatchBudgetStats {
  readonly assetId: 'A071';
  readonly code: 'E07';
  readonly variant: 'grass-tuft-clump';
  readonly theme: IslandId;
  readonly state: VSt;
  readonly instanceCount: number;
  readonly trianglesPerInstance: number;
  readonly totalRenderedTriangles: number;
  readonly bones: 0;
  readonly materials: 2;
  readonly instancedMeshes: 1;
  readonly drawCalls: 2;
}
export interface GrassFieldBatch {
  readonly root: THREE.Group;
  readonly instancedMesh: THREE.InstancedMesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setTheme(islandId: IslandId): void;
  getTheme(): IslandId;
  setState(state: VSt): void;
  getState(): VSt;
  update(dtSec: number): void;
  getNavCollisionProxy(): Readonly<PaperVegetationNavCollisionProxy>;
  getBudgetStats(): GrassFieldBatchBudgetStats;
  dispose(): void;
}
export interface GeomBuildPart {
  readonly geometry: THREE.BufferGeometry;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly degenerateTriangles: number;
  readonly flippedTriangles: number;
}
export interface PaperVegetationBuildResult {
  readonly trunkPart: GeomBuildPart | null;
  readonly canopyPart: GeomBuildPart | null;
  readonly grassPart: GeomBuildPart;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly degenerateTriangles: number;
  readonly flippedTriangles: number;
}

const PW = '#FAF6EE';
const PC = '#EFE7D9';
const PIV_Y = 1.20;
const frz = Object.freeze;

const mkT = (
  a: string, b: string, c: string, d: string, e: string, f: string, g: string,
  h: string, i: string, j: string, k: string, l: string, m: string,
): VP => ({
  trunkLight: a, trunkMain: b, trunkDeep: c,
  canopyTopBright: d, canopyTopMain: e, canopyMid: f, canopyUnder: g,
  pendantBright: h, pendantDeep: i,
  grassLight: j, grassMain: k, grassDeep: l, turfPad: m,
  cutEdgeWhite: PW, cutEdgeCore: PC,
});

export const PAPER_VEGETATION_THEMES: Readonly<Record<IslandId, VP>> = {
  'morning-moss': mkT('#8E7058', '#725744', '#5A4233', '#96C97E', '#77B06A', '#629A59', '#5E9558', '#A7D78D', '#5A9053', '#8FC578', '#71AA70', '#4E8052', '#5F915A'),
  'moon-shell': mkT('#9C7F67', '#7F644F', '#634D3C', '#89D0C1', '#68B5A7', '#529C90', '#4E968B', '#9DDCD1', '#4B9084', '#7EC8B8', '#5DAA9C', '#3F8075', '#529689'),
  'purple-bell': mkT('#7E675F', '#65514B', '#4D3C38', '#B09CC6', '#927CAA', '#7B6693', '#75618E', '#C1ACD6', '#6F5A87', '#A591BB', '#86729D', '#5F4D75', '#715E88'),
  'red-maple': mkT('#86604E', '#6D4C3D', '#53372C', '#EE8167', '#D9634E', '#C04F3E', '#B1493A', '#F6967D', '#B24536', '#E1745D', '#CA5C4A', '#963E31', '#AA4A3A'),
  'wind-lantern': mkT('#97775D', '#7B5F48', '#604937', '#B7D689', '#97BC6D', '#7EA459', '#749B52', '#C8E39C', '#71984E', '#AACC7D', '#8AB264', '#608744', '#759A53'),
  'lighthouse-center': mkT('#8E7058', '#725744', '#584233', '#8CC595', '#6DA97C', '#579268', '#528D65', '#A0D3A7', '#4F875F', '#84BE8D', '#66A275', '#487A57', '#588E66'),
};

const WIND: Readonly<Record<VSt, readonly [number, number, number, number, number, number, number]>> = {
  calm: [0.004, 0.011, 0.007, 0.008, 0.022, 0.014, 1.15],
  breeze: [0.020, 0.034, 0.020, 0.038, 0.062, 0.038, 2.25],
  'strong-wind': [0.052, 0.066, 0.038, 0.088, 0.115, 0.068, 3.65],
};

interface Bucket { p: number[]; n: number[]; c: number[]; u: number[]; }
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scl = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const crs = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const nrm = (v: V3): V3 => {
  const l = hypot(v[0], v[1], v[2]);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
};
const avg = (ps: readonly V3[]): V3 => {
  let x = 0, y = 0, z = 0;
  for (const p of ps) { x += p[0]; y += p[1]; z += p[2]; }
  const k = 1 / max(1, ps.length);
  return [x * k, y * k, z * k];
};
const f32 = (a: number[], s: number): THREE.Float32BufferAttribute => new THREE.Float32BufferAttribute(a, s);

class PaperGeom {
  private readonly bk: [Bucket, Bucket] = [{ p: [], n: [], c: [], u: [] }, { p: [], n: [], c: [], u: [] }];
  private readonly cols = new Map<string, THREE.Color>();
  public degen = 0;

  public tri(a: V3, b: V3, c: V3, h: V3, hex: string, g: 0 | 1, gn = 1): void {
    let p0 = a, p1 = b, p2 = c, n = crs(sub(p1, p0), sub(p2, p0));
    const l = hypot(n[0], n[1], n[2]);
    if (l < 1e-8) { this.degen += 1; return; }
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) {
      const t = p1; p1 = p2; p2 = t;
      n = [-n[0], -n[1], -n[2]];
    }
    const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
    let co = this.cols.get(hex);
    if (!co) { co = new THREE.Color(hex); this.cols.set(hex, co); }
    const r = min(1, max(0, co.r * gn)), gr = min(1, max(0, co.g * gn)), bl = min(1, max(0, co.b * gn));
    const bk = this.bk[g];
    bk.p.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    bk.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    bk.c.push(r, gr, bl, r, gr, bl, r, gr, bl);
    bk.u.push(p0[0] * 0.5 + 0.5, p0[2] * 0.5 + 0.5, p1[0] * 0.5 + 0.5, p1[2] * 0.5 + 0.5, p2[0] * 0.5 + 0.5, p2[2] * 0.5 + 0.5);
  }

  public quad(a: V3, b: V3, c: V3, d: V3, h: V3, hex: string, g: 0 | 1, gn = 1): void {
    this.tri(a, b, c, h, hex, g, gn);
    this.tri(a, c, d, h, hex, g, gn);
  }

  public build(single = false): GeomBuildPart {
    const [b0, b1] = this.bk;
    const sT = b0.p.length / 9;
    const eT = single ? 0 : b1.p.length / 9;
    const gm = new THREE.BufferGeometry();
    gm.setAttribute('position', f32(single ? b0.p : [...b0.p, ...b1.p], 3));
    gm.setAttribute('normal', f32(single ? b0.n : [...b0.n, ...b1.n], 3));
    gm.setAttribute('color', f32(single ? b0.c : [...b0.c, ...b1.c], 3));
    gm.setAttribute('uv', f32(single ? b0.u : [...b0.u, ...b1.u], 2));
    gm.clearGroups();
    gm.addGroup(0, sT * 3, 0);
    if (!single && eT > 0) gm.addGroup(sT * 3, eT * 3, 1);
    gm.computeBoundingBox();
    gm.computeBoundingSphere();
    return { geometry: gm, surfaceTriangles: sT, cutEdgeTriangles: eT, degenerateTriangles: this.degen, flippedTriangles: 0 };
  }
}

function addStarLoft(
  gb: PaperGeom,
  rings: ReadonlyArray<ReadonlyArray<V3>>,
  cols: readonly string[],
  bCol: string,
  tCol: string,
  centerCap = false,
  topDomeY = 0,
): void {
  const K = rings.length, M = rings[0].length;
  const r0 = rings[0], rT = rings[K - 1];
  const bH = scl(nrm(sub(avg(rings[1]), avg(r0))), -1);
  if (centerCap) {
    const c0 = avg(r0);
    for (let i = 0; i < M; i += 1) gb.tri(c0, r0[(i + 1) % M], r0[i], bH, bCol, 0, 0.88);
  } else {
    for (let i = 1; i < M - 1; i += 1) gb.tri(r0[0], r0[i + 1], r0[i], bH, bCol, 0, 0.88);
  }
  for (let k = 0; k < K - 1; k += 1) {
    const rA = rings[k], rB = rings[k + 1], sC = scl(add(avg(rA), avg(rB)), 0.5);
    for (let i = 0; i < M; i += 1) {
      const ni = (i + 1) % M, a = rA[i], b = rA[ni], c = rB[ni], d = rB[i];
      const qc: V3 = [(a[0] + b[0] + c[0] + d[0]) * 0.25, (a[1] + b[1] + c[1] + d[1]) * 0.25, (a[2] + b[2] + c[2] + d[2]) * 0.25];
      gb.quad(a, b, c, d, nrm(sub(qc, sC)), cols[i % cols.length], 0, 0.94 + ((i + k) % 3) * 0.04);
    }
  }
  const tH = nrm(sub(avg(rT), avg(rings[K - 2])));
  if (centerCap) {
    const rawC = avg(rT);
    const cT: V3 = [rawC[0], rawC[1] + topDomeY, rawC[2]];
    for (let i = 0; i < M; i += 1) gb.tri(cT, rT[i], rT[(i + 1) % M], tH, tCol, 0, 1.0);
  } else {
    for (let i = 1; i < M - 1; i += 1) gb.tri(rT[0], rT[i], rT[i + 1], tH, tCol, 0, 1.02);
  }
}

function tiltOutward(lp: V3, twistYaw: number, outAz: number, outTilt: number): V3 {
  let [x, y, z] = lp;
  if (twistYaw !== 0) {
    const cy = cos(twistYaw), sy = sin(twistYaw);
    const nx = x * cy + z * sy;
    z = -x * sy + z * cy;
    x = nx;
  }
  if (outTilt !== 0) {
    const rx = sin(outAz), rz = cos(outAz);
    const tx = rz, tz = -rx;
    const radComp = x * rx + z * rz;
    const tanComp = x * tx + z * tz;
    const ct = cos(outTilt), st = sin(outTilt);
    const newRad = radComp * ct + y * st;
    const newY = -radComp * st + y * ct;
    x = newRad * rx + tanComp * tx;
    y = newY;
    z = newRad * rz + tanComp * tz;
  }
  return [x, y, z];
}

function addCanopyLobe(
  gb: PaperGeom,
  ctr: V3,
  rx: number,
  rz: number,
  hTotal: number,
  sd: number,
  outAz: number,
  outTilt: number,
  twistYaw: number,
  cBright: string,
  cMain: string,
  cMid: string,
  cUnder: string,
  ew: string,
  ec: string,
): V3[] {
  const hCup = hTotal * 0.21;
  const hCrown = hTotal * 0.79;
  const cutThk = 0.044;
  const xf = (lp: V3): V3 => add(ctr, tiltOutward(lp, twistYaw, outAz, outTilt));

  const rBot: V3[] = [];
  const rSkLo: V3[] = [];
  const rSkHi: V3[] = [];
  const rMid: V3[] = [];

  for (let i = 0; i < sd; i += 1) {
    const ang = (i / sd) * PI * 2;
    const lb = (i % 2 === 0 ? 1.04 : 0.90) + 0.025 * sin(i * 2.1);
    const wv = i % 2 === 0 ? 0.016 : -0.012;
    const sx = sin(ang) * rx * lb, cz = cos(ang) * rz * lb;
    rBot.push(xf([sx * 0.66, -hCup * 0.54 + wv * 0.3, cz * 0.66]));
    rSkLo.push(xf([sx, wv, cz]));
    rSkHi.push(xf([sx * 0.982, cutThk + wv, cz * 0.982]));

    const angM = ang + (PI / sd) * 0.28;
    const lbM = i % 2 === 0 ? 0.97 : 1.03;
    rMid.push(xf([sin(angM) * rx * 0.62 * lbM, cutThk + hCrown * 0.54 + wv * 0.35, cos(angM) * rz * 0.62 * lbM]));
  }

  const bCt = xf([0, -hCup, 0]);
  const tAp = xf([0, cutThk + hCrown, 0]);

  for (let i = 0; i < sd; i += 1) {
    const ni = (i + 1) % sd;
    const fcB = avg([bCt, rBot[ni], rBot[i]]);
    gb.tri(bCt, rBot[ni], rBot[i], nrm(sub(fcB, ctr)), cUnder, 0, 0.96 + (i % 2) * 0.04);

    const fcU = avg([rBot[i], rBot[ni], rSkLo[ni], rSkLo[i]]);
    gb.quad(rBot[i], rBot[ni], rSkLo[ni], rSkLo[i], nrm(sub(fcU, ctr)), cUnder, 0, 1.0 + (i % 2) * 0.03);

    const fcE = avg([rSkLo[i], rSkLo[ni], rSkHi[ni], rSkHi[i]]);
    gb.quad(rSkLo[i], rSkLo[ni], rSkHi[ni], rSkHi[i], nrm(sub(fcE, ctr)), i % 2 === 0 ? ew : ec, 1, 1.0);

    const fcM = avg([rSkHi[i], rSkHi[ni], rMid[ni], rMid[i]]);
    gb.quad(rSkHi[i], rSkHi[ni], rMid[ni], rMid[i], nrm(sub(fcM, ctr)), i % 2 === 0 ? cMain : cMid, 0, 0.97 + (i % 3) * 0.03);

    const fcT = avg([tAp, rMid[i], rMid[ni]]);
    gb.tri(tAp, rMid[i], rMid[ni], nrm(sub(fcT, ctr)), i % 2 === 0 ? cBright : cMain, 0, 1.0 + (i % 2) * 0.03);
  }

  return rSkLo;
}

function addTurfPad(gb: PaperGeom, rx: number, rz: number, sd: number, pal: VP): void {
  const { turfPad: tf, grassDeep: gD, trunkDeep: tD, cutEdgeWhite: ew, cutEdgeCore: ec } = pal;
  const bCt: V3 = [0, 0, 0];
  const tAp: V3 = [0, 0.046, 0];
  const bR: V3[] = [];
  const tR: V3[] = [];
  for (let i = 0; i < sd; i += 1) {
    const ang = (i / sd) * PI * 2 + 0.2;
    const lb = i % 2 === 0 ? 1.03 : 0.92;
    const lx = sin(ang) * rx * lb, lz = cos(ang) * rz * lb;
    bR.push([lx * 0.98, 0, lz * 0.98]);
    tR.push([lx, 0.026 + (i % 2 === 0 ? 0.004 : -0.003), lz]);
  }
  const midC: V3 = [0, 0.018, 0];
  for (let i = 0; i < sd; i += 1) {
    const ni = (i + 1) % sd;
    gb.tri(bCt, bR[ni], bR[i], [0, -1, 0], tD, 0, 0.92);
    const fcE = avg([bR[i], bR[ni], tR[ni], tR[i]]);
    gb.quad(bR[i], bR[ni], tR[ni], tR[i], nrm(sub(fcE, midC)), i % 2 === 0 ? ew : ec, 1, 1.0);
    gb.tri(tAp, tR[i], tR[ni], [0, 1, 0], i % 2 === 0 ? tf : gD, 0, 0.98);
  }
}

function addVBlade(
  gb: PaperGeom,
  bs: V3,
  yw: number,
  ptc: number,
  bnd: number,
  ln: number,
  hw: number,
  cr: number,
  thk: number,
  cL: string,
  cR: string,
  cB: string,
  ew: string,
  ec: string,
  dn = false,
  flatGroundBase = false,
): void {
  const sg = dn ? -1 : 1, sY = sin(yw), cY = cos(yw), rAx: V3 = [cY, 0, -sY], rd: V3 = [sY, 0, cY];
  const pt = (s: number, p: number, xO: number, nO: number): V3 => {
    const sl = s * ln, sp = sin(p), cp = cos(p), fn = nrm([rd[0] * cp, -sp * sg, rd[2] * cp]);
    return [
      bs[0] + rd[0] * sl * sp + rAx[0] * xO + fn[0] * nO,
      bs[1] + sl * cp * sg + rAx[1] * xO + fn[1] * nO,
      bs[2] + rd[2] * sl * sp + rAx[2] * xO + fn[2] * nO,
    ];
  };
  const h = thk * 0.5;
  const ptFlat = (xO: number, zO: number): V3 => [
    bs[0] + rAx[0] * xO + rd[0] * zO,
    bs[1],
    bs[2] + rAx[2] * xO + rd[2] * zO,
  ];
  const sec = (s: number, p: number, ws: number): [V3, V3, V3, V3, V3, V3] => {
    const w = hw * ws, c = cr * ws;
    if (s === 0 && flatGroundBase) {
      return [ptFlat(-w, h), ptFlat(0, c + h), ptFlat(w, h), ptFlat(w, -h), ptFlat(0, c - h), ptFlat(-w, -h)];
    }
    return [pt(s, p, -w, h), pt(s, p, 0, c + h), pt(s, p, w, h), pt(s, p, w, -h), pt(s, p, 0, c - h), pt(s, p, -w, -h)];
  };

  const pM = ptc + bnd * 0.55, pT = ptc + bnd;
  const r0 = sec(0, ptc, 1), r1 = sec(0.54, pM, 0.72);
  const tF = pt(1, pT, 0, h * 0.85), tB = pt(1, pT, 0, -h * 0.85);
  const cH: V3 = flatGroundBase ? [0, -1, 0] : scl(nrm([rd[0] * sin(ptc), cos(ptc) * sg, rd[2] * sin(ptc)]), -1);

  gb.quad(r0[0], r0[5], r0[4], r0[1], cH, cB, 0, 0.88);
  gb.quad(r0[1], r0[4], r0[3], r0[2], cH, cB, 0, 0.88);

  const fnM = nrm([rd[0] * cos(pM), -sin(pM) * sg, rd[2] * cos(pM)]);
  const fL = nrm(add(fnM, scl(rAx, -0.45))), fR = nrm(add(fnM, scl(rAx, 0.45)));
  const bR = nrm(add(scl(fnM, -1), scl(rAx, -0.35))), bL = nrm(add(scl(fnM, -1), scl(rAx, 0.35))), eL = scl(rAx, -1);

  gb.quad(r0[0], r0[1], r1[1], r1[0], fL, cL, 0, 1.03);
  gb.quad(r0[1], r0[2], r1[2], r1[1], fR, cR, 0, 0.96);
  gb.quad(r0[2], r0[3], r1[3], r1[2], rAx, ew, 1, 1.0);
  gb.quad(r0[3], r0[4], r1[4], r1[3], bR, cB, 0, 0.91);
  gb.quad(r0[4], r0[5], r1[5], r1[4], bL, cB, 0, 0.94);
  gb.quad(r0[5], r0[0], r1[0], r1[5], eL, ec, 1, 1.0);

  gb.tri(r1[0], r1[1], tF, fL, cL, 0, 1.06);
  gb.tri(r1[1], r1[2], tF, fR, cR, 0, 0.99);
  gb.quad(r1[2], r1[3], tB, tF, rAx, ew, 1, 1.0);
  gb.tri(r1[3], r1[4], tB, bR, cB, 0, 0.92);
  gb.tri(r1[4], r1[5], tB, bL, cB, 0, 0.95);
  gb.quad(r1[5], r1[0], tF, tB, eL, ec, 1, 1.0);
}

function trunkForkXZ(wp: boolean): readonly [number, number] {
  return wp ? [0.14, 0.08] : [0.05, -0.03];
}

function buildTrunk(pal: VP, wp: boolean): GeomBuildPart {
  const gb = new PaperGeom();
  const bk = [pal.trunkLight, pal.trunkMain, pal.trunkDeep];
  const [fx, fz] = trunkForkXZ(wp);
  const stages: readonly [number, number, number, number, number][] = [
    [0.0, wp ? 0.23 : 0.21, wp ? 0.48 : 0.43, 0.0, 0.0],
    [0.34, wp ? 0.195 : 0.18, wp ? 0.265 : 0.245, 0.24, 0.08],
    [1.18, wp ? 0.146 : 0.136, wp ? 0.158 : 0.148, 1.0, 0.22],
  ];
  const rings: V3[][] = stages.map(([y, rCore, rButt, k, tw]) => {
    const pts: V3[] = [];
    for (let q = 0; q < 4; q += 1) {
      const a0 = 0.24 + q * (PI * 0.5) + tw;
      for (const [da, rad] of [[-0.34, rCore], [0, rButt], [0.34, rCore]] as const) {
        const a = a0 + da;
        pts.push([fx * k + sin(a) * rad, y, fz * k + cos(a) * rad]);
      }
    }
    return pts;
  });
  addStarLoft(gb, rings, bk, pal.trunkDeep, pal.trunkMain, true, 0.075);
  return gb.build(true);
}

function buildCanopy(pal: VP, wp: boolean): GeomBuildPart {
  const gb = new PaperGeom();
  const {
    trunkLight: tL, trunkMain: tM, trunkDeep: tD,
    canopyTopBright: cB, canopyTopMain: cM, canopyMid: cMd, canopyUnder: cU,
    pendantBright: pB, pendantDeep: pD, cutEdgeWhite: ew, cutEdgeCore: ec,
  } = pal;
  const bk = [tL, tM, tD];

  const mkSq = (cx: number, cy: number, cz: number, rd: number, yw: number): V3[] =>
    [0, 1, 2, 3].map((i) => {
      const a = (i / 4) * PI * 2 + yw + 0.35;
      return [cx + sin(a) * rd, cy, cz + cos(a) * rd] as const;
    });

  const branches: readonly [number, number, number, number, number, number][] = wp
    ? [
        [-0.74, 0.56, -0.05, 0.56, 0.092, 0.050],
        [0.84, 0.58, -0.04, 0.58, 0.092, 0.050],
        [2.38, 0.54, -0.03, 0.62, 0.088, 0.048],
        [-2.28, 0.55, -0.02, 0.60, 0.088, 0.048],
      ]
    : [
        [-0.72, 0.55, -0.05, 0.58, 0.090, 0.050],
        [0.86, 0.57, -0.04, 0.62, 0.090, 0.050],
        [2.40, 0.53, -0.03, 0.65, 0.086, 0.048],
        [-2.26, 0.55, -0.02, 0.63, 0.086, 0.048],
      ];

  for (const [az, reach, y0, y1, r0, r1] of branches) {
    const sx = sin(az), cz = cos(az);
    addStarLoft(gb, [mkSq(sx * 0.032, y0, cz * 0.032, r0, az), mkSq(sx * reach, y1, cz * reach, r1, az)], bk, tD, tL);
  }
  addStarLoft(gb, [mkSq(0, -0.01, 0, 0.096, 0.2), mkSq(wp ? 0.03 : 0.01, wp ? 0.80 : 0.84, 0.01, 0.054, 0.45)], bk, tD, tL);

  const shades: readonly [string, string, string, string][] = [
    [cB, cM, cMd, cU],
    [cM, cB, cMd, cU],
    [pB, cB, cM, cMd],
  ];

  const lobeSpecs: readonly [number, number, number, number, number, number, number, number, number, number, number][] = wp
    ? [
        [-0.48, 0.58, 0.50, 0.72, 0.68, 0.66, 7, -0.74, 0.48, 0.18, 0],
        [0.52, 0.60, 0.46, 0.72, 0.66, 0.66, 7, 0.84, 0.50, 0.82, 1],
        [0.48, 0.64, -0.48, 0.68, 0.65, 0.64, 7, 2.38, 0.45, 1.54, 0],
        [-0.50, 0.62, -0.46, 0.70, 0.66, 0.65, 7, -2.28, 0.47, 2.26, 1],
        [-0.16, 0.81, 0.18, 0.64, 0.60, 0.58, 7, -0.58, 0.39, 0.65, 1],
        [0.03, 0.87, 0.01, 0.82, 0.78, 0.72, 7, 0.35, 0.10, 0.40, 2],
      ]
    : [
        [-0.47, 0.61, 0.50, 0.73, 0.69, 0.64, 7, -0.72, 0.46, 0.15, 0],
        [0.51, 0.64, 0.46, 0.73, 0.69, 0.64, 7, 0.86, 0.48, 0.76, 1],
        [0.47, 0.68, -0.48, 0.70, 0.66, 0.62, 7, 2.40, 0.43, 1.48, 0],
        [-0.49, 0.66, -0.46, 0.71, 0.67, 0.62, 7, -2.26, 0.45, 2.18, 1],
        [-0.15, 0.84, 0.17, 0.64, 0.60, 0.56, 7, -0.55, 0.39, 0.62, 1],
        [0.02, 0.91, 0.00, 0.82, 0.79, 0.74, 7, 0.30, 0.08, 0.38, 2],
      ];

  const lobeRings: { ctr: V3; ring: V3[] }[] = [];
  for (const [cx, cy, cz, rx, rz, hT, sd, az, tilt, tw, si] of lobeSpecs) {
    const s = shades[si];
    const ctr: V3 = [cx, cy, cz];
    const ring = addCanopyLobe(gb, ctr, rx, rz, hT, sd, az, tilt, tw, s[0], s[1], s[2], s[3], ew, ec);
    lobeRings.push({ ctr, ring });
  }

  const pickOuterVertex = (lobeIdx: number, rank = 0): { anchor: V3; yaw: number } => {
    const { ctr, ring } = lobeRings[lobeIdx];
    const sorted = ring
      .map((v) => ({ v, d: hypot(v[0], v[2]) }))
      .sort((a, b) => b.d - a.d);
    const chosen = sorted[min(rank, sorted.length - 1)].v;
    const inward = nrm(sub(ctr, chosen));
    const anchor = add(chosen, scl(inward, 0.014));
    return { anchor, yaw: atan2(chosen[0], chosen[2]) };
  };

  const pendantRefs: readonly [number, number][] = wp
    ? [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [3, 0], [3, 1]]
    : [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]];

  pendantRefs.forEach(([lobeIdx, rank], idx) => {
    const { anchor, yaw } = pickOuterVertex(lobeIdx, rank);
    addVBlade(
      gb,
      anchor,
      yaw,
      wp ? 0.24 : 0.44,
      wp ? -0.12 : -0.18,
      wp ? 0.54 + (idx % 3) * 0.08 : 0.31 + (idx % 2) * 0.05,
      wp ? 0.105 : 0.125,
      0.032,
      0.022,
      pB,
      cM,
      pD,
      ew,
      ec,
      true,
      false,
    );
  });

  return gb.build(false);
}

function buildGrass(pal: VP, clump: boolean, bladeCount = 5): GeomBuildPart {
  const gb = new PaperGeom();
  const { grassLight: gL, grassMain: gM, grassDeep: gD, cutEdgeWhite: ew, cutEdgeCore: ec } = pal;
  if (clump) {
    addTurfPad(gb, 0.24, 0.23, 6, pal);
    const bl: readonly [number, number, number, number, number, number, number][] = [
      [-0.04, 0.03, 0.18, 0.22, 0.26, 0.44, 0.056],
      [0.08, 0.05, 1.24, 0.30, 0.28, 0.38, 0.052],
      [0.05, -0.07, 2.32, 0.26, 0.24, 0.42, 0.054],
      [-0.08, -0.05, 3.45, 0.34, 0.30, 0.34, 0.048],
      [-0.10, 0.07, 4.55, 0.38, 0.32, 0.30, 0.046],
      [0.02, 0.11, 5.58, 0.35, 0.27, 0.33, 0.050],
    ];
    bl.forEach(([bx, bz, yw, pt, bd, ln, hw], i) =>
      addVBlade(
        gb,
        [bx, 0.011 + i * 0.0022, bz],
        yw,
        pt,
        bd,
        ln,
        hw,
        0.022,
        0.016,
        i % 2 === 0 ? gL : gM,
        i % 2 === 0 ? gM : gD,
        gD,
        ew,
        ec,
        false,
        true,
      ),
    );
  } else {
    const valleyTufts: readonly [number, number, number, number, number][] = [
      [0.94, 0.37, 0.86, 0.42, 0.054],
      [1.16, 0.42, 1.28, 0.33, 0.048],
      [2.59, 0.38, 2.50, 0.38, 0.052],
      [4.16, 0.37, 4.22, 0.40, 0.054],
      [5.73, 0.39, 5.65, 0.35, 0.050],
    ];
    for (let i = 0; i < min(bladeCount, valleyTufts.length); i += 1) {
      const [a, rd, yw, ln, hw] = valleyTufts[i];
      addVBlade(gb, [sin(a) * rd, 0, cos(a) * rd], yw, 0.28, 0.26, ln, hw, 0.022, 0.016, gL, gM, gD, ew, ec, false, true);
    }
  }
  return gb.build(false);
}

function injectPaperAmbientFloor(mat: THREE.MeshStandardMaterial, floorFactor: string, cacheKey: string): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `outgoingLight = max(outgoingLight, diffuseColor.rgb * ${floorFactor});\n\t#include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

export function createPaperVegetationMaterials(): readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const m0 = new THREE.MeshStandardMaterial({
    name: 'A071-papercraft-vegetation-surface',
    vertexColors: true,
    flatShading: true,
    roughness: 0.83,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  injectPaperAmbientFloor(m0, '0.35', 'ripple-A071-surface-front-v2');

  const m1 = new THREE.MeshStandardMaterial({
    name: 'A071-papercraft-cut-edge-white',
    vertexColors: true,
    flatShading: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  injectPaperAmbientFloor(m1, '0.45', 'ripple-A071-cut-edge-front-v2');

  return [m0, m1] as const;
}

export function buildPaperVegetationVariant(variant: VVar, theme: IslandId): PaperVegetationBuildResult {
  const pal = PAPER_VEGETATION_THEMES[theme];
  if (variant === 'grass-tuft-clump') {
    const gp = buildGrass(pal, true);
    return {
      trunkPart: null,
      canopyPart: null,
      grassPart: gp,
      surfaceTriangles: gp.surfaceTriangles,
      cutEdgeTriangles: gp.cutEdgeTriangles,
      degenerateTriangles: gp.degenerateTriangles,
      flippedTriangles: 0,
    };
  }
  const wp = variant === 'weeping-moss-tree';
  const tp = buildTrunk(pal, wp);
  const cp = buildCanopy(pal, wp);
  const gp = buildGrass(pal, false, wp ? 4 : 5);
  return {
    trunkPart: tp,
    canopyPart: cp,
    grassPart: gp,
    surfaceTriangles: tp.surfaceTriangles + cp.surfaceTriangles + gp.surfaceTriangles,
    cutEdgeTriangles: tp.cutEdgeTriangles + cp.cutEdgeTriangles + gp.cutEdgeTriangles,
    degenerateTriangles: tp.degenerateTriangles + cp.degenerateTriangles + gp.degenerateTriangles,
    flippedTriangles: 0,
  };
}

export class PaperVegetationModule {
  public readonly root = new THREE.Group();
  public readonly materials = createPaperVegetationMaterials();
  private readonly cPv = new THREE.Group();
  private readonly gPv = new THREE.Group();
  private tM: THREE.Mesh | null = null;
  private cM: THREE.Mesh | null = null;
  private gM: THREE.Mesh;
  private gBasePos = new Float32Array(0);
  private variant: VVar;
  private theme: IslandId;
  private state: VSt;
  private blt: PaperVegetationBuildResult;
  private tSec = 0;
  private dead = false;

  public constructor(options: PaperVegetationOptions = {}) {
    this.variant = options.variant ?? 'canopy-tree-with-grass';
    this.theme = options.theme ?? 'morning-moss';
    this.state = options.state ?? 'calm';
    this.root.name = `A071-E07-paper-vegetation-${this.variant}`;
    this.cPv.name = 'A071-canopy-wind-pivot';
    this.gPv.name = 'A071-grass-wind-pivot';
    this.blt = buildPaperVegetationVariant(this.variant, this.theme);
    this.gM = new THREE.Mesh(this.blt.grassPart.geometry, [this.materials[0], this.materials[1]]);
    this.sync(true);
    this.pose();
  }

  private clearMeshes(): void {
    if (this.tM) { this.tM.geometry.dispose(); this.root.remove(this.tM); this.tM = null; }
    if (this.cM) { this.cM.geometry.dispose(); this.cPv.remove(this.cM); this.cM = null; }
    this.gM.geometry.dispose();
    this.gPv.remove(this.gM);
  }

  private sync(init = false): void {
    if (!init) {
      this.clearMeshes();
      this.blt = buildPaperVegetationVariant(this.variant, this.theme);
    }
    const pair = [this.materials[0], this.materials[1]];
    if (this.blt.trunkPart) {
      this.tM = new THREE.Mesh(this.blt.trunkPart.geometry, this.materials[0]);
      this.tM.name = `A071-trunk-${this.variant}`;
      this.tM.castShadow = this.tM.receiveShadow = true;
      this.root.add(this.tM);
    }
    if (this.blt.canopyPart) {
      const [fx, fz] = trunkForkXZ(this.variant === 'weeping-moss-tree');
      this.cPv.position.set(fx, PIV_Y, fz);
      this.cM = new THREE.Mesh(this.blt.canopyPart.geometry, pair);
      this.cM.name = `A071-canopy-${this.variant}`;
      this.cM.castShadow = this.cM.receiveShadow = true;
      this.cPv.add(this.cM);
      if (!this.cPv.parent) this.root.add(this.cPv);
    } else if (this.cPv.parent) {
      this.root.remove(this.cPv);
    }
    this.gM = new THREE.Mesh(this.blt.grassPart.geometry, pair);
    this.gM.name = `A071-grass-${this.variant}`;
    this.gM.castShadow = this.gM.receiveShadow = true;
    const posAttr = this.blt.grassPart.geometry.getAttribute('position') as THREE.BufferAttribute;
    this.gBasePos = new Float32Array(posAttr.array as ArrayLike<number>);
    this.gPv.rotation.set(0, 0, 0);
    this.gPv.add(this.gM);
    if (!this.gPv.parent) this.root.add(this.gPv);
  }

  private pose(): void {
    const [cLz, cAz, cAx, gLz, gAz, gAx, fq] = WIND[this.state];
    const t = this.tSec * fq;
    this.cPv.rotation.set(cos(t * 0.83) * cAx, sin(t * 0.45) * cAx * 0.5, -(cLz + sin(t) * cAz + sin(t * 2.1) * cAz * 0.25));

    this.gPv.rotation.set(0, 0, 0);
    const geom = this.gM.geometry;
    const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
    const nrmAttr = geom.getAttribute('normal') as THREE.BufferAttribute;
    const pArr = posAttr.array as Float32Array;
    const nArr = nrmAttr.array as Float32Array;
    const base = this.gBasePos;
    const bendX = (gLz + sin(t * 1.35 + 0.6) * gAz) * 0.52;
    const bendZ = cos(t * 1.12 + 0.3) * gAx * 0.52;

    for (let i = 0; i < base.length; i += 9) {
      for (let v = 0; v < 9; v += 3) {
        const x0 = base[i + v], y0 = base[i + v + 1], z0 = base[i + v + 2];
        if (y0 <= 0.028) {
          pArr[i + v] = x0;
          pArr[i + v + 1] = y0;
          pArr[i + v + 2] = z0;
        } else {
          const h = min(1.2, (y0 - 0.028) / 0.38);
          const w = h * h * (1 + 0.14 * sin(x0 * 6.5 + z0 * 5.3));
          pArr[i + v] = x0 + bendX * w;
          pArr[i + v + 1] = y0;
          pArr[i + v + 2] = z0 + bendZ * w;
        }
      }
      const ax = pArr[i], ay = pArr[i + 1], az = pArr[i + 2];
      const e1x = pArr[i + 3] - ax, e1y = pArr[i + 4] - ay, e1z = pArr[i + 5] - az;
      const e2x = pArr[i + 6] - ax, e2y = pArr[i + 7] - ay, e2z = pArr[i + 8] - az;
      let nx = e1y * e2z - e1z * e2y;
      let ny = e1z * e2x - e1x * e2z;
      let nz = e1x * e2y - e1y * e2x;
      const nl = hypot(nx, ny, nz);
      if (nl > 1e-9) {
        nx /= nl; ny /= nl; nz /= nl;
        nArr[i] = nx; nArr[i + 1] = ny; nArr[i + 2] = nz;
        nArr[i + 3] = nx; nArr[i + 4] = ny; nArr[i + 5] = nz;
        nArr[i + 6] = nx; nArr[i + 7] = ny; nArr[i + 8] = nz;
      }
    }
    posAttr.needsUpdate = true;
    nrmAttr.needsUpdate = true;
    geom.computeBoundingBox();
  }

  public getMeshes(): ReadonlyArray<THREE.Mesh> {
    return [...(this.tM ? [this.tM] : []), ...(this.cM ? [this.cM] : []), this.gM];
  }
  public setTheme(islandId: IslandId): void {
    if (!this.dead && this.theme !== islandId) { this.theme = islandId; this.sync(); this.pose(); }
  }
  public getTheme(): IslandId { return this.theme; }
  public setState(state: VSt): void {
    if (!this.dead) { this.state = state; this.pose(); }
  }
  public getState(): VSt { return this.state; }
  public setVariant(variant: VVar): void {
    if (!this.dead && this.variant !== variant) {
      this.variant = variant;
      this.root.name = `A071-E07-paper-vegetation-${variant}`;
      this.sync();
      this.pose();
    }
  }
  public getVariant(): VVar { return this.variant; }
  public update(dtSec: number): void {
    if (!this.dead && Number.isFinite(dtSec) && dtSec >= 0) {
      this.tSec += min(dtSec, 1);
      this.pose();
    }
  }
  public getAnchors(): Readonly<Record<PaperVegetationAnchorName, V3>> {
    const a: Record<PaperVegetationAnchorName, V3> = this.variant === 'grass-tuft-clump'
      ? { trunkBase: [0, 0, 0], canopyCenter: [0, 0.24, 0], canopyApex: [0, 0.45, 0], fallingLeafOrigin: [0.11, 0.35, 0.08], grassBase: [0, 0, 0] }
      : this.variant === 'weeping-moss-tree'
      ? { trunkBase: [0, 0, 0], canopyCenter: [0.16, 2.01, 0.09], canopyApex: [0.18, 2.69, 0.09], fallingLeafOrigin: [0.74, 1.56, 0.56], grassBase: [0.30, 0, 0.22] }
      : { trunkBase: [0, 0, 0], canopyCenter: [0.07, 2.06, -0.02], canopyApex: [0.08, 2.74, -0.03], fallingLeafOrigin: [0.68, 1.66, 0.52], grassBase: [0.28, 0, 0.20] };
    return frz(a);
  }
  public getAnchorWorldPosition(name: PaperVegetationAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name];
    this.root.updateWorldMatrix(true, false);
    return target.set(a[0], a[1], a[2]).applyMatrix4(this.root.matrixWorld);
  }
  public getNavCollisionProxy(): Readonly<PaperVegetationNavCollisionProxy> {
    if (this.variant === 'grass-tuft-clump') {
      const r = 0.25, h = r * 0.866, q = r * 0.5;
      const p: PaperVegetationNavCollisionProxy = {
        assetId: 'A071', code: 'E07', variant: this.variant, walkable: true, passThroughGrass: true,
        walkablePolygons: frz([frz([[0, r], [h, q], [h, -q], [0, -r], [-h, -q], [-h, q]] as const)]),
        obstacleCylinder: null, obstacleBoxes: frz([]), canopyRadiusM: 0.28, totalHeightM: 0.45,
      };
      return frz(p);
    }
    const wp = this.variant === 'weeping-moss-tree', cr = wp ? 0.38 : 0.34, th = wp ? 2.69 : 2.74;
    const p: PaperVegetationNavCollisionProxy = {
      assetId: 'A071', code: 'E07', variant: this.variant, walkable: false, passThroughGrass: true,
      walkablePolygons: frz([]), obstacleCylinder: frz({ centerXZ: [0, 0] as const, radiusM: cr, heightM: th }),
      obstacleBoxes: frz([frz({ id: 'trunk-core', min: [-cr, 0, -cr] as const, max: [cr, 1.85, cr] as const, tag: 'trunk-core' as const })]),
      canopyRadiusM: wp ? 1.28 : 1.24, totalHeightM: th,
    };
    return frz(p);
  }
  public getBudgetStats(): PaperVegetationBudgetStats {
    const tris = this.blt.surfaceTriangles + this.blt.cutEdgeTriangles, ms = this.getMeshes();
    let verts = 0, dcs = 0;
    for (const m of ms) {
      verts += m.geometry.getAttribute('position')?.count ?? 0;
      dcs += Array.isArray(m.material) ? max(1, m.geometry.groups.length) : 1;
    }
    const [lo, hi] = this.variant === 'grass-tuft-clump' ? [84, 180] : [420, 760];
    return {
      assetId: 'A071', code: 'E07', variant: this.variant, theme: this.theme, state: this.state,
      triangles: tris, surfaceTriangles: this.blt.surfaceTriangles, cutEdgeTriangles: this.blt.cutEdgeTriangles,
      vertices: verts, bones: 0, materials: 2, meshes: ms.length, drawCalls: dcs,
      degenerateTriangles: this.blt.degenerateTriangles, flippedTriangles: 0,
      withinBudget: tris >= lo && tris <= hi && this.blt.degenerateTriangles === 0,
    };
  }
  public dispose(): void {
    if (this.dead) return;
    this.dead = true;
    this.clearMeshes();
    this.root.remove(this.cPv, this.gPv);
    this.materials[0].dispose();
    this.materials[1].dispose();
  }
}

export function createPaperVegetation(options?: PaperVegetationOptions): PaperVegetationModule {
  return new PaperVegetationModule(options);
}

export function generateGrassRingPlacements(count = 16, innerRadiusM = 0.65, outerRadiusM = 1.85): GrassFieldPlacement[] {
  const out: GrassFieldPlacement[] = [], n = max(1, floor(count));
  for (let i = 0; i < n; i += 1) {
    const ang = i * 2.3999632, r = innerRadiusM + (outerRadiusM - innerRadiusM) * sqrt(i / n);
    out.push({
      x: Number((sin(ang) * r).toFixed(4)),
      y: 0,
      z: Number((cos(ang) * r).toFixed(4)),
      yawRad: Number(((ang * 1.7) % (PI * 2)).toFixed(4)),
      scale: Number((0.86 + ((i * 7) % 5) * 0.08).toFixed(3)),
      phaseOffsetRad: Number(((i * 0.91) % (PI * 2)).toFixed(4)),
    });
  }
  return out;
}

export function createGrassFieldBatch(placements: readonly GrassFieldPlacement[], options: GrassFieldBatchOptions = {}): GrassFieldBatch {
  let theme = options.theme ?? 'morning-moss', state: VSt = options.state ?? 'calm', tSec = 0, dead = false;
  const safe: readonly GrassFieldPlacement[] = placements.length > 0 ? placements : [{ x: 0, y: 0, z: 0, yawRad: 0, scale: 1 }];
  const n = safe.length, materials = createPaperVegetationMaterials();
  let blt = buildGrass(PAPER_VEGETATION_THEMES[theme], true);
  const instancedMesh = new THREE.InstancedMesh(blt.geometry, [materials[0], materials[1]], n);
  instancedMesh.name = `A071-E07-grass-field-batch-${n}`;
  instancedMesh.castShadow = instancedMesh.receiveShadow = true;
  const dm = new THREE.Object3D();

  const sync = (): void => {
    const [, , , gLz, gAz, gAx, fq] = WIND[state];
    for (let i = 0; i < n; i += 1) {
      const p = safe[i], sc = p.scale ?? 1, t = tSec * fq + (p.phaseOffsetRad ?? i * 0.73);
      dm.position.set(p.x, p.y ?? 0, p.z);
      dm.rotation.set(0, p.yawRad ?? 0, 0);
      dm.scale.set(sc, sc, sc);
      dm.updateMatrix();
      const shX = (gLz + sin(t * 1.3) * gAz) * 0.55;
      const shZ = cos(t * 1.07) * gAx * 0.55;
      dm.matrix.elements[4] += shX * sc;
      dm.matrix.elements[6] += shZ * sc;
      instancedMesh.setMatrixAt(i, dm.matrix);
    }
    instancedMesh.instanceMatrix.needsUpdate = true;
  };
  sync();
  instancedMesh.computeBoundingSphere();

  const root = new THREE.Group();
  root.name = 'A071-E07-grass-field-root';
  root.add(instancedMesh);

  return {
    root,
    instancedMesh,
    materials,
    setTheme(next: IslandId): void {
      if (!dead && theme !== next) {
        theme = next;
        const old = instancedMesh.geometry;
        blt = buildGrass(PAPER_VEGETATION_THEMES[theme], true);
        instancedMesh.geometry = blt.geometry;
        old.dispose();
      }
    },
    getTheme: () => theme,
    setState(next: VSt): void { if (!dead) { state = next; sync(); } },
    getState: () => state,
    update(dtSec: number): void {
      if (!dead && Number.isFinite(dtSec) && dtSec >= 0) { tSec += min(dtSec, 1); sync(); }
    },
    getNavCollisionProxy(): Readonly<PaperVegetationNavCollisionProxy> {
      const polys = safe.map((p) => {
        const r = 0.25 * (p.scale ?? 1);
        return frz([[r4(p.x), r4(p.z + r)], [r4(p.x + r), r4(p.z)], [r4(p.x), r4(p.z - r)], [r4(p.x - r), r4(p.z)]] as const);
      });
      const px: PaperVegetationNavCollisionProxy = {
        assetId: 'A071', code: 'E07', variant: 'grass-tuft-clump', walkable: true, passThroughGrass: true,
        walkablePolygons: frz(polys), obstacleCylinder: null, obstacleBoxes: frz([]), canopyRadiusM: 0.28, totalHeightM: 0.45,
      };
      return frz(px);
    },
    getBudgetStats(): GrassFieldBatchBudgetStats {
      const t = blt.surfaceTriangles + blt.cutEdgeTriangles;
      return {
        assetId: 'A071', code: 'E07', variant: 'grass-tuft-clump', theme, state,
        instanceCount: n, trianglesPerInstance: t, totalRenderedTriangles: t * n,
        bones: 0, materials: 2, instancedMeshes: 1, drawCalls: 2,
      };
    },
    dispose(): void {
      if (dead) return;
      dead = true;
      instancedMesh.geometry.dispose();
      materials[0].dispose();
      materials[1].dispose();
      instancedMesh.dispose();
      root.remove(instancedMesh);
    },
  };
}
