import * as THREE from 'three';

export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const ROCK_COVER_VARIANTS = ['arena-cover-cluster', 'angular-boulder', 'cracked-pillar-rock'] as const;
export type RockCoverVariant = (typeof ROCK_COVER_VARIANTS)[number];
export const ROCK_COVER_STATES = ['dry-intact', 'moss-capped', 'wet-shore'] as const;
export type RockCoverState = (typeof ROCK_COVER_STATES)[number];
export const ROCK_COVER_ANCHORS = ['baseCenter', 'rockApex', 'coverSafeBehind', 'flankLeft', 'flankRight'] as const;
export type RockCoverAnchorName = (typeof ROCK_COVER_ANCHORS)[number];

export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];

export type RockCoverThemePalette = Readonly<{
  crownLight: string;
  facetPrimary: string;
  facetSecondary: string;
  facetShadow: string;
  creaseDark: string;
  wetTideBand: string;
  foliageLight: string;
  foliageDeep: string;
  cutEdgeLight: string;
  cutEdgeCore: string;
}>;

export type RockCoverObstacleBox = Readonly<{
  id: string;
  min: Vec3Tuple;
  max: Vec3Tuple;
  tag: 'cover-rock' | 'companion-rock' | 'pillar-monolith';
  blocksLineOfSight: boolean;
}>;

export type RockCoverNavCollisionProxy = Readonly<{
  walkable: false;
  walkablePolygons: [];
  obstacleBoxes: ReadonlyArray<RockCoverObstacleBox>;
  coverHeightM: number;
  footprintRadiusM: number;
  coverGrade: 'crouch-cover' | 'low-obstacle' | 'full-pillar-cover';
}>;

export type RockCoverBudgetStats = Readonly<{
  assetId: 'A069';
  code: 'E05';
  variant: RockCoverVariant;
  theme: IslandId;
  state: RockCoverState;
  triangles: number;
  surfaceTriangles: number;
  cutEdgeTriangles: number;
  vertices: number;
  bones: 0;
  materials: 2;
  meshes: 1;
  drawCalls: 2;
  degenerateTriangles: number;
  flippedTriangles: number;
  minY: number;
  maxY: number;
  withinBudget: boolean;
}>;

export type RockCoverOptions = Readonly<{
  variant?: RockCoverVariant;
  theme?: IslandId;
  state?: RockCoverState;
}>;

export type RockCoverPlacement = Readonly<{
  x: number;
  y?: number;
  z: number;
  yawRad?: number;
  scale?: number;
}>;

export type RockCoverBatchOptions = Readonly<{
  variant?: RockCoverVariant;
  theme?: IslandId;
  state?: RockCoverState;
}>;

export type RockCoverBatchBudgetStats = Readonly<{
  assetId: 'A069';
  code: 'E05';
  variant: RockCoverVariant;
  theme: IslandId;
  state: RockCoverState;
  instanceCount: number;
  trianglesPerInstance: number;
  totalRenderedTriangles: number;
  bones: 0;
  materials: 2;
  instancedMeshes: 1;
  drawCalls: 2;
}>;

export interface RockCoverBatch {
  readonly root: THREE.Group;
  readonly instancedMesh: THREE.InstancedMesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setTheme(islandId: IslandId): void;
  getTheme(): IslandId;
  setState(state: RockCoverState): void;
  getState(): RockCoverState;
  getNavCollisionProxy(): Readonly<RockCoverNavCollisionProxy>;
  getBudgetStats(): RockCoverBatchBudgetStats;
  dispose(): void;
}

export type RockBuildResult = Readonly<{
  geometry: THREE.BufferGeometry;
  surfaceTriangles: number;
  cutEdgeTriangles: number;
  degenerateTriangles: number;
  flippedTriangles: number;
  minY: number;
  maxY: number;
}>;

const PW = '#FAF6EE';
const PC = '#EFE7D8';

const mkT = (
  crownLight: string,
  facetPrimary: string,
  facetSecondary: string,
  facetShadow: string,
  creaseDark: string,
  wetTideBand: string,
  foliageLight: string,
  foliageDeep: string,
): RockCoverThemePalette => ({
  crownLight,
  facetPrimary,
  facetSecondary,
  facetShadow,
  creaseDark,
  wetTideBand,
  foliageLight,
  foliageDeep,
  cutEdgeLight: PW,
  cutEdgeCore: PC,
});

export const ROCK_COVER_THEMES: Readonly<Record<IslandId, RockCoverThemePalette>> = {
  'morning-moss': mkT('#B6A8B2', '#978794', '#837381', '#675866', '#4E414E', '#485B63', '#80B878', '#548754'),
  'moon-shell': mkT('#C8C0C7', '#A9A0AA', '#938A96', '#766E7A', '#5B5460', '#457685', '#68BECF', '#388596'),
  'purple-bell': mkT('#A692B6', '#887499', '#736084', '#5A496B', '#413350', '#3C4761', '#DFBE78', '#A68346'),
  'red-maple': mkT('#C29A93', '#A47B75', '#8E6661', '#704E4B', '#543937', '#4D4750', '#E0674E', '#A83E2E'),
  'wind-lantern': mkT('#EFE3C9', '#DECDAE', '#CBB896', '#AC9978', '#86755B', '#587882', '#94BF74', '#638E4F'),
  'lighthouse-center': mkT('#E4D6BC', '#CCC0A6', '#B5A88F', '#8F846F', '#6B6253', '#3E6E7C', '#7AB278', '#4B7D52'),
};

interface TriB {
  p: number[];
  n: number[];
  c: number[];
  u: number[];
}

class PG {
  private readonly bk: [TriB, TriB] = [
    { p: [], n: [], c: [], u: [] },
    { p: [], n: [], c: [], u: [] },
  ];
  private readonly cols = new Map<string, THREE.Color>();
  public degen = 0;

  public tri(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, hint: Vec3Tuple, hex: string, grp: 0 | 1, gain = 1): void {
    let p0 = a;
    let p1 = b;
    let p2 = c;
    const ux = p1[0] - p0[0];
    const uy = p1[1] - p0[1];
    const uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0];
    const vy = p2[1] - p0[1];
    const vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-8) {
      this.degen += 1;
      return;
    }
    if (nx * hint[0] + ny * hint[1] + nz * hint[2] < 0) {
      const t = p1;
      p1 = p2;
      p2 = t;
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    nx /= len;
    ny /= len;
    nz /= len;
    let co = this.cols.get(hex);
    if (!co) {
      co = new THREE.Color(hex);
      this.cols.set(hex, co);
    }
    const cr = Math.min(1, co.r * gain);
    const cg = Math.min(1, co.g * gain);
    const cb = Math.min(1, co.b * gain);
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    const dst = this.bk[grp];
    for (const v of [p0, p1, p2]) {
      dst.p.push(v[0], v[1], v[2]);
      dst.n.push(nx, ny, nz);
      dst.c.push(cr, cg, cb);
      dst.u.push(
        (ay >= ax && ay >= az ? v[0] : ax >= az ? v[2] : v[0]) * 0.65 + 0.5,
        (ay >= ax && ay >= az ? v[2] : v[1]) * 0.65 + 0.5,
      );
    }
  }

  public quad(
    a: Vec3Tuple,
    b: Vec3Tuple,
    c: Vec3Tuple,
    d: Vec3Tuple,
    hint: Vec3Tuple,
    hex: string,
    grp: 0 | 1,
    gain = 1,
  ): void {
    this.tri(a, b, c, hint, hex, grp, gain);
    this.tri(a, c, d, hint, hex, grp, gain);
  }

  public build(): RockBuildResult {
    const [b0, b1] = this.bk;
    const v0 = b0.p.length / 3;
    const v1 = b1.p.length / 3;
    const cat = (x: number[], y: number[]) => {
      const o = new Float32Array(x.length + y.length);
      o.set(x, 0);
      o.set(y, x.length);
      return o;
    };
    const pos = cat(b0.p, b1.p);
    const nrm = cat(b0.n, b1.n);
    const col = cat(b0.c, b1.c);
    const uv = cat(b0.u, b1.u);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.addGroup(0, v0, 0);
    g.addGroup(v0, v1, 1);
    g.computeBoundingBox();
    g.computeBoundingSphere();

    let flipped = 0;
    let degen = this.degen;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i + 1] < minY) minY = pos[i + 1];
      if (pos[i + 1] > maxY) maxY = pos[i + 1];
    }
    for (let i = 0; i < pos.length; i += 9) {
      const ux = pos[i + 3] - pos[i];
      const uy = pos[i + 4] - pos[i + 1];
      const uz = pos[i + 5] - pos[i + 2];
      const vx = pos[i + 6] - pos[i];
      const vy = pos[i + 7] - pos[i + 1];
      const vz = pos[i + 8] - pos[i + 2];
      const cx = uy * vz - uz * vy;
      const cy = uz * vx - ux * vz;
      const cz = ux * vy - uy * vx;
      if (Math.hypot(cx, cy, cz) < 1e-8) degen += 1;
      else if (cx * nrm[i] + cy * nrm[i + 1] + cz * nrm[i + 2] <= 0) flipped += 1;
    }
    return {
      geometry: g,
      surfaceTriangles: v0 / 3,
      cutEdgeTriangles: v1 / 3,
      degenerateTriangles: degen,
      flippedTriangles: flipped,
      minY: Number((Number.isFinite(minY) ? minY : 0).toFixed(6)),
      maxY: Number((Number.isFinite(maxY) ? maxY : 0).toFixed(6)),
    };
  }
}

function strip(
  bd: PG,
  rA: readonly Vec3Tuple[],
  rB: readonly Vec3Tuple[],
  cx: number,
  cz: number,
  outY: number,
  colFn: (i: number, rx: number, rz: number) => string,
  grp: 0 | 1,
  gainFn?: (i: number) => number,
  overrideHints?: Readonly<Record<number, Vec3Tuple>>,
): void {
  const n = rA.length;
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    const mx = (rA[i][0] + rA[j][0] + rB[i][0] + rB[j][0]) * 0.25 - cx;
    const mz = (rA[i][2] + rA[j][2] + rB[i][2] + rB[j][2]) * 0.25 - cz;
    const rad = Math.hypot(mx, mz) || 1;
    const rx = mx / rad;
    const rz = mz / rad;
    const hint: Vec3Tuple =
      overrideHints?.[i] ??
      (Math.abs(outY) >= 0.88 ? [rx * 0.25, Math.sign(outY), rz * 0.25] : [rx * 0.88, outY, rz * 0.88]);
    bd.quad(rA[i], rA[j], rB[j], rB[i], hint, colFn(i, rx, rz), grp, gainFn ? gainFn(i) : 1);
  }
}

const fc = (rx: number, rz: number, p: RockCoverThemePalette): string => {
  const d = rx * 0.58 + rz * 0.68;
  return d > 0.30 ? p.facetPrimary : d > -0.24 ? p.facetSecondary : p.facetShadow;
};

/**
 * Watertight 3-vertex closed triangular-prism cardstock cut-edge trim (0.018–0.025 m wide).
 * Sits cleanly proud of the sunlit chiseled ridge or V-cleft arc (0 open edges, 0 coplanar overlaps).
 */
function addCutEdgeStrip(
  bd: PG,
  pts: readonly Vec3Tuple[],
  cx: number,
  cz: number,
  upBias = 1,
  widthM = 0.022,
): void {
  const m = pts.length;
  if (m < 2) return;
  const sec: Array<[Vec3Tuple, Vec3Tuple, Vec3Tuple]> = [];
  for (let i = 0; i < m; i += 1) {
    const pt = pts[i];
    let rx = pt[0] - cx;
    let rz = pt[2] - cz;
    const rl = Math.hypot(rx, rz);
    if (rl < 1e-4) {
      rx = 0.7071;
      rz = 0.7071;
    } else {
      rx /= rl;
      rz /= rl;
    }
    const a: Vec3Tuple = [
      pt[0] - rx * (widthM * 0.58),
      pt[1] + 0.0075 * upBias,
      pt[2] - rz * (widthM * 0.58),
    ];
    const b: Vec3Tuple = [
      pt[0] + rx * (widthM * 0.44),
      pt[1] + 0.0095 * upBias,
      pt[2] + rz * (widthM * 0.44),
    ];
    const c: Vec3Tuple = [
      pt[0] + rx * (widthM * 0.34),
      pt[1] - widthM * 0.68,
      pt[2] + rz * (widthM * 0.34),
    ];
    sec.push([a, b, c]);
  }
  const tStart: Vec3Tuple = [
    pts[0][0] - pts[1][0],
    pts[0][1] - pts[1][1],
    pts[0][2] - pts[1][2],
  ];
  const tEnd: Vec3Tuple = [
    pts[m - 1][0] - pts[m - 2][0],
    pts[m - 1][1] - pts[m - 2][1],
    pts[m - 1][2] - pts[m - 2][2],
  ];
  bd.tri(sec[0][0], sec[0][2], sec[0][1], tStart, PC, 1);
  bd.tri(sec[m - 1][0], sec[m - 1][1], sec[m - 1][2], tEnd, PC, 1);
  for (let i = 0; i < m - 1; i += 1) {
    const [a0, b0, c0] = sec[i];
    const [a1, b1, c1] = sec[i + 1];
    const mx = (b0[0] + b1[0]) * 0.5 - cx;
    const mz = (b0[2] + b1[2]) * 0.5 - cz;
    const rl = Math.hypot(mx, mz) || 1;
    const rx = mx / rl;
    const rz = mz / rl;
    bd.quad(a0, a1, b1, b0, [rx * 0.22, 0.96, rz * 0.22], PW, 1);
    bd.quad(b0, b1, c1, c0, [rx * 0.94, 0.12, rz * 0.94], i % 2 === 0 ? PW : PC, 1);
    bd.quad(c0, c1, a1, a0, [-rx * 0.65, -0.68, -rz * 0.65], PC, 1, 0.96);
  }
}

interface FacetRockSpec {
  cx: number;
  cz: number;
  h: number;
  ang: readonly number[];
  rad: readonly number[];
  shMod?: readonly number[];
  shScale?: number;
  midScale?: number;
  tx: number;
  tz: number;
  shFrac: number;
  midFrac?: number;
  cutIndices: readonly number[];
  ridge?: {
    pE: Vec3Tuple;
    pW: Vec3Tuple;
  };
  apexOffset?: readonly [number, number];
}

function addFacetedBoulder(
  bd: PG,
  s: FacetRockSpec,
  p: RockCoverThemePalette,
  st: RockCoverState,
): Vec3Tuple[] {
  const n = s.rad.length;
  const wet = st === 'wet-shore';
  const wg = wet ? 0.91 : 1.0;

  const mkRing = (yf: number, sc: number, tw: number, tilt: boolean, useMod: boolean): Vec3Tuple[] =>
    s.rad.map((r, k) => {
      const a = s.ang[k] + tw;
      const modR = useMod && s.shMod ? 1 - s.shMod[k] * 0.35 : 1;
      const lx = r * sc * modR * Math.cos(a);
      const lz = r * sc * modR * Math.sin(a);
      const modY = useMod && s.shMod ? s.shMod[k] * s.h : 0;
      const y = yf <= 0 ? 0 : Math.max(0.02, s.h * yf + modY + (tilt ? lx * s.tx + lz * s.tz : 0));
      return [s.cx + lx, y, s.cz + lz] as const;
    });

  const r0 = mkRing(0, 1.0, 0, false, false);
  for (let i = 0; i < n; i += 1) {
    bd.tri([s.cx, 0, s.cz], r0[(i + 1) % n], r0[i], [0, -1, 0], p.facetShadow, 0, 0.78 * wg);
  }

  let rT: Vec3Tuple[];
  if (s.midFrac !== undefined) {
    const rM = mkRing(s.midFrac, s.midScale ?? 0.90, 0.055, false, false);
    rT = mkRing(s.shFrac, s.shScale ?? 0.68, 0.11, true, true);
    strip(
      bd,
      r0,
      rM,
      s.cx,
      s.cz,
      0.16,
      (_i, rx, rz) => (wet && s.h * s.midFrac! <= 0.42 ? p.wetTideBand : fc(rx, rz, p)),
      0,
      (i) => (0.94 + (i % 2) * 0.05) * wg,
    );
    strip(
      bd,
      rM,
      rT,
      s.cx,
      s.cz,
      0.32,
      (_i, rx, rz) => fc(rx, rz, p),
      0,
      (i) => (0.97 + ((i + 1) % 2) * 0.04) * wg,
    );
  } else {
    rT = mkRing(s.shFrac, s.shScale ?? 0.74, 0.07, true, true);
    strip(
      bd,
      r0,
      rT,
      s.cx,
      s.cz,
      0.26,
      (_i, rx, rz) => (wet && s.h <= 0.46 ? p.wetTideBand : fc(rx, rz, p)),
      0,
      (i) => (0.95 + (i % 2) * 0.05) * wg,
    );
  }

  if (s.ridge && n === 7) {
    const { pE, pW } = s.ridge;
    bd.tri(pE, rT[6], rT[0], [0.22, 1, -0.08], p.crownLight, 0, 1.03 * wg);
    bd.tri(pE, rT[0], rT[1], [0.24, 1, 0.16], p.crownLight, 0, 1.02 * wg);
    bd.tri(pE, rT[1], rT[2], [0.06, 1, 0.25], p.facetPrimary, 0, 1.01 * wg);
    bd.tri(pE, rT[2], pW, [0.04, 1, 0.26], p.crownLight, 0, 1.03 * wg);
    bd.tri(pW, rT[2], rT[3], [-0.20, 1, 0.16], p.facetPrimary, 0, wg);
    bd.tri(pW, rT[3], rT[4], [-0.24, 1, -0.06], p.facetSecondary, 0, 0.99 * wg);
    bd.tri(pW, rT[4], rT[5], [-0.10, 1, -0.24], p.facetSecondary, 0, 0.98 * wg);
    bd.tri(pW, rT[5], pE, [0.0, 1, -0.26], p.facetPrimary, 0, wg);
    bd.tri(pE, rT[5], rT[6], [0.18, 1, -0.20], p.crownLight, 0, 1.01 * wg);
  } else {
    const ax = s.apexOffset?.[0] ?? 0;
    const az = s.apexOffset?.[1] ?? 0;
    const ap: Vec3Tuple = [s.cx + ax, s.h, s.cz + az];
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const mx = (rT[i][0] + rT[j][0]) * 0.5 - s.cx;
      const mz = (rT[i][2] + rT[j][2]) * 0.5 - s.cz;
      const sun = mx * 0.55 + mz * 0.65 > -0.04;
      bd.tri(ap, rT[i], rT[j], [0, 1, 0], sun ? p.crownLight : p.facetPrimary, 0, (sun ? 1.02 : 0.98) * wg);
    }
  }

  if (s.cutIndices.length >= 2) {
    const arcPts = s.cutIndices.map((idx) => rT[((idx % n) + n) % n]);
    addCutEdgeStrip(bd, arcPts, s.cx, s.cz, 1, 0.022);
  }

  return rT;
}

function addHuggingLeaf(
  bd: PG,
  cx: number,
  by: number,
  cz: number,
  yaw: number,
  len: number,
  hw: number,
  tiltX: number,
  tiltZ: number,
  p: RockCoverThemePalette,
): void {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const th = 0.018;
  const w = (lx: number, ly: number, lz: number): Vec3Tuple => {
    const wx = lx * cs - lz * sn;
    const wz = lx * sn + lz * cs;
    return [cx + wx, by + ly + wx * tiltX + wz * tiltZ, cz + wz];
  };
  const bR: Vec3Tuple[] = [w(0, 0.001, -len * 0.44), w(hw, 0.005, 0.0), w(0, 0.004, len * 0.56), w(-hw, 0.005, 0.0)];
  const tR: Vec3Tuple[] = [
    w(0, 0.001 + th, -len * 0.42),
    w(hw * 0.93, 0.005 + th, 0.0),
    w(0, 0.005 + th, len * 0.54),
    w(-hw * 0.93, 0.005 + th, 0.0),
  ];
  const sp = w(0, 0.010 + th * 1.4, len * 0.08);
  strip(bd, bR, tR, (bR[0][0] + bR[2][0]) * 0.5, (bR[0][2] + bR[2][2]) * 0.5, 0.18, (i) => (i % 2 === 0 ? PW : PC), 1);
  bd.tri(tR[0], tR[1], sp, [0, 1, 0], p.foliageLight, 0, 1.03);
  bd.tri(tR[1], tR[2], sp, [0, 1, 0], p.foliageLight, 0, 0.99);
  bd.tri(tR[2], tR[3], sp, [0, 1, 0], p.foliageDeep, 0, 0.98);
  bd.tri(tR[3], tR[0], sp, [0, 1, 0], p.foliageDeep, 0, 0.94);
  bd.tri(bR[0], bR[3], bR[2], [0, -1, 0], p.foliageDeep, 0, 0.82);
  bd.tri(bR[0], bR[2], bR[1], [0, -1, 0], p.foliageDeep, 0, 0.82);
}

function addMossCap(
  bd: PG,
  cx: number,
  yc: number,
  cz: number,
  rad: number,
  skirtDrop: number,
  tiltX: number,
  tiltZ: number,
  p: RockCoverThemePalette,
): void {
  const n = 6;
  const bR: Vec3Tuple[] = [];
  const tR: Vec3Tuple[] = [];
  const angs = [0.15, 1.18, 2.24, 3.28, 4.35, 5.36];
  for (let k = 0; k < n; k += 1) {
    const a = angs[k];
    const r = rad * (k % 2 === 0 ? 1.05 : 0.85);
    const lx = r * Math.cos(a);
    const lz = r * Math.sin(a);
    const drop = k % 2 === 0 ? -skirtDrop : -skirtDrop * 0.55;
    const baseH = yc + lx * tiltX + lz * tiltZ + drop;
    bR.push([cx + lx, baseH, cz + lz]);
    tR.push([cx + lx * 0.92, baseH + 0.025, cz + lz * 0.92]);
  }
  const botC: Vec3Tuple = [cx, yc - skirtDrop * 0.35, cz];
  const pk: Vec3Tuple = [cx + 0.012, yc + 0.048, cz + 0.008];
  for (let i = 0; i < n; i += 1) {
    bd.tri(botC, bR[(i + 1) % n], bR[i], [0, -1, 0], p.foliageDeep, 0, 0.82);
  }
  strip(bd, bR, tR, cx, cz, 0.22, (i) => (i % 2 === 0 ? PW : PC), 1);
  for (let i = 0; i < n; i += 1) {
    bd.tri(pk, tR[i], tR[(i + 1) % n], [0, 1, 0], i % 2 === 0 ? p.foliageLight : p.foliageDeep, 0, 1.01);
  }
}

export function buildRockCoverGeometry(
  variant: RockCoverVariant,
  theme: IslandId,
  state: RockCoverState,
): RockBuildResult {
  const p = ROCK_COVER_THEMES[theme];
  const bd = new PG();

  if (variant === 'arena-cover-cluster') {
    addFacetedBoulder(
      bd,
      {
        cx: -0.15,
        cz: -0.07,
        h: 1.05,
        ang: [0.10, 0.86, 1.94, 2.80, 3.68, 4.72, 5.52],
        rad: [0.46, 0.36, 0.56, 0.45, 0.59, 0.47, 0.58],
        shMod: [0.06, -0.05, 0.03, -0.07, 0.04, -0.04, 0.07],
        midScale: 0.89,
        shScale: 0.64,
        tx: -0.06,
        tz: 0.08,
        midFrac: 0.38,
        shFrac: 0.77,
        cutIndices: [6, 0, 1, 2],
        ridge: {
          pE: [-0.02, 1.05, -0.03],
          pW: [-0.27, 1.02, -0.10],
        },
      },
      p,
      state,
    );

    addFacetedBoulder(
      bd,
      {
        cx: 0.51,
        cz: 0.26,
        h: 0.58,
        ang: [0.18, 1.12, 2.28, 3.35, 4.42, 5.38],
        rad: [0.33, 0.26, 0.34, 0.25, 0.27, 0.34],
        shMod: [0.06, -0.05, 0.04, -0.06, 0.02, 0.05],
        midScale: 0.90,
        shScale: 0.68,
        tx: 0.08,
        tz: 0.07,
        midFrac: 0.40,
        shFrac: 0.76,
        cutIndices: [5, 0, 1, 2],
        apexOffset: [0.03, 0.02],
      },
      p,
      state,
    );

    addFacetedBoulder(
      bd,
      {
        cx: -0.58,
        cz: 0.42,
        h: 0.35,
        ang: [0.22, 1.46, 2.78, 4.02, 5.18],
        rad: [0.21, 0.27, 0.21, 0.26, 0.18],
        shMod: [0.06, -0.06, 0.04, -0.05, 0.05],
        shScale: 0.70,
        tx: -0.09,
        tz: 0.10,
        shFrac: 0.73,
        cutIndices: [4, 0, 1],
        apexOffset: [-0.02, 0.02],
      },
      p,
      state,
    );

    if (state === 'moss-capped') {
      addMossCap(bd, -0.14, 1.032, -0.06, 0.25, 0.052, -0.06, 0.08, p);
      addHuggingLeaf(bd, -0.28, 0.988, 0.03, 0.72, 0.24, 0.098, -0.16, -0.22, p);
      addHuggingLeaf(bd, 0.53, 0.555, 0.27, -0.64, 0.21, 0.088, -0.14, -0.18, p);
    }
  } else if (variant === 'angular-boulder') {
    addFacetedBoulder(
      bd,
      {
        cx: -0.03,
        cz: -0.02,
        h: 0.76,
        ang: [0.06, 0.84, 1.96, 2.82, 3.70, 4.74, 5.52],
        rad: [0.60, 0.45, 0.59, 0.46, 0.62, 0.48, 0.58],
        shMod: [0.05, -0.05, 0.04, -0.06, 0.03, -0.04, 0.06],
        midScale: 0.91,
        shScale: 0.68,
        tx: -0.05,
        tz: 0.07,
        midFrac: 0.37,
        shFrac: 0.78,
        cutIndices: [6, 0, 1, 2],
        ridge: {
          pE: [0.12, 0.76, 0.03],
          pW: [-0.17, 0.742, -0.05],
        },
      },
      p,
      state,
    );

    // 2-tier 5-facet companion reef rock (brings dry-intact total cleanly to 114 tris within [110, 280])
    addFacetedBoulder(
      bd,
      {
        cx: 0.47,
        cz: 0.43,
        h: 0.28,
        ang: [0.35, 1.62, 2.85, 4.05, 5.25],
        rad: [0.18, 0.14, 0.19, 0.15, 0.19],
        shMod: [0.06, -0.05, 0.04, -0.05, 0.05],
        midScale: 0.91,
        shScale: 0.70,
        tx: 0.08,
        tz: 0.08,
        midFrac: 0.42,
        shFrac: 0.76,
        cutIndices: [3, 4, 0, 1],
        apexOffset: [0.01, 0.01],
      },
      p,
      state,
    );

    if (state === 'moss-capped') {
      addMossCap(bd, -0.02, 0.746, -0.01, 0.25, 0.044, -0.05, 0.07, p);
      addHuggingLeaf(bd, 0.13, 0.730, 0.06, -0.58, 0.23, 0.095, -0.14, -0.16, p);
      addHuggingLeaf(bd, -0.18, 0.715, -0.06, 2.15, 0.21, 0.088, 0.14, 0.14, p);
    }
  } else {
    const wet = state === 'wet-shore';
    const wg = wet ? 0.91 : 1.0;

    const baseXZ: ReadonlyArray<PointXZTuple> = [
      [0.13, 0.45],   // 0: front-right V-cleft lip
      [0.54, 0.28],   // 1: right-front wide chiseled facet
      [0.58, -0.20],  // 2: right-back flank
      [0.23, -0.51],  // 3: back-right facet
      [-0.26, -0.49], // 4: back-left saddle divide
      [-0.60, -0.13], // 5: left-back flank
      [-0.52, 0.34],  // 6: left-front wide chiseled facet
      [-0.12, 0.47],  // 7: front-left V-cleft lip
      [0.01, 0.02],   // 8: deep inner V-fold fracture root
    ];
    const cragMod = [0.03, -0.06, 0.02, -0.05, -0.04, 0.05, 0.07, 0.04, -0.10];

    const mkMonoRing = (yBase: number, sc: number, cleftShiftX: number, rightDrop: number, modAmp: number): Vec3Tuple[] =>
      baseXZ.map(([bx, bz], idx) => {
        const isCleft = idx === 8;
        const x = isCleft ? bx * sc + cleftShiftX : bx * sc;
        const z = isCleft ? bz * sc + 0.02 : bz * sc;
        const lobeDrop = idx <= 3 ? rightDrop : idx === 8 ? rightDrop * 1.45 : 0;
        const y = yBase <= 0 ? 0 : Math.max(0.05, yBase - lobeDrop + cragMod[idx] * modAmp + z * 0.05);
        return [x, y, z] as const;
      });

    const r0 = mkMonoRing(0, 1.0, 0, 0, 0);
    const r1 = mkMonoRing(0.40, 0.91, -0.030, 0.04, 0.25);
    const r2 = mkMonoRing(0.84, 0.78, 0.026, 0.12, 0.55);
    const rT = mkMonoRing(1.12, 0.62, 0.006, 0.20, 0.85);

    const kBot: Vec3Tuple = [0, 0, -0.16];
    for (let i = 0; i < 9; i += 1) {
      bd.tri(kBot, r0[(i + 1) % 9], r0[i], [0, -1, 0], p.facetShadow, 0, 0.78 * wg);
    }

    const cleftHints: Readonly<Record<number, Vec3Tuple>> = {
      7: [0.86, 0.16, 0.48],
      8: [-0.86, 0.16, 0.48],
    };
    const cleftCol = (i: number, rx: number, rz: number, low: boolean): string => {
      if (i === 7 || i === 8) return p.creaseDark;
      if (low && wet) return p.wetTideBand;
      return fc(rx, rz, p);
    };

    strip(bd, r0, r1, 0, -0.12, 0.16, (i, rx, rz) => cleftCol(i, rx, rz, true), 0, (i) => (i >= 7 ? 0.88 : 0.96) * wg, cleftHints);
    strip(bd, r1, r2, 0, -0.12, 0.24, (i, rx, rz) => cleftCol(i, rx, rz, false), 0, (i) => (i >= 7 ? 0.90 : 0.99) * wg, cleftHints);
    strip(bd, r2, rT, 0, -0.12, 0.34, (i, rx, rz) => cleftCol(i, rx, rz, false), 0, (i) => (i >= 7 ? 0.92 : 1.0) * wg, cleftHints);

    const pL: Vec3Tuple = [-0.21, 1.34, -0.04];
    const pR: Vec3Tuple = [0.21, 1.11, -0.05];
    for (const k of [4, 5, 6, 7]) {
      bd.tri(pL, rT[k], rT[k + 1], [-0.12, 1, 0.08], k >= 6 ? p.crownLight : p.facetPrimary, 0, 1.02 * wg);
    }
    for (const k of [8, 0, 1, 2, 3]) {
      const kn = (k + 1) % 9;
      bd.tri(pR, rT[k], rT[kn], [0.15, 1, 0.08], k <= 1 ? p.crownLight : p.facetPrimary, 0, wg);
    }
    bd.tri(pL, rT[8], pR, [0, 0.92, 0.38], p.creaseDark, 0, 0.94 * wg);
    bd.tri(pR, rT[4], pL, [0, 0.90, -0.42], p.facetSecondary, 0, 0.96 * wg);

    // Distinct radial centers (-0.28,-0.09) and (+0.28,-0.09) so cleft endpoints never coincide with center
    addCutEdgeStrip(bd, [r1[7], r2[7], rT[7], pL], -0.28, -0.09, 1, 0.021);
    addCutEdgeStrip(bd, [r1[0], r2[0], rT[0], pR], 0.28, -0.09, 1, 0.021);
    addCutEdgeStrip(bd, [rT[5], rT[6], rT[7]], -0.26, -0.06, 1, 0.022);
    addCutEdgeStrip(bd, [rT[0], rT[1], rT[2]], 0.26, -0.07, 1, 0.022);

    addFacetedBoulder(
      bd,
      {
        cx: 0.50,
        cz: 0.49,
        h: 0.29,
        ang: [0.30, 1.55, 2.82, 4.05, 5.22],
        rad: [0.19, 0.15, 0.18, 0.15, 0.19],
        shMod: [0.06, -0.05, 0.04, -0.05, 0.05],
        shScale: 0.72,
        tx: 0.09,
        tz: 0.10,
        shFrac: 0.73,
        cutIndices: [4, 0, 1],
        apexOffset: [0.01, 0.01],
      },
      p,
      state,
    );

    if (state === 'moss-capped') {
      addMossCap(bd, 0.21, 1.095, -0.05, 0.17, 0.072, 0.10, 0.08, p);
      addHuggingLeaf(bd, -0.22, 1.285, 0.03, 0.35, 0.22, 0.090, -0.18, -0.34, p);
      addHuggingLeaf(bd, 0.22, 1.078, 0.02, -0.68, 0.20, 0.084, 0.12, -0.28, p);
    }
  }

  return bd.build();
}

function applyPaperAmbientFloor(mat: THREE.MeshStandardMaterial, cacheKey: string): void {
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight = max(outgoingLight, diffuseColor.rgb * 0.30);\n\t#include <opaque_fragment>',
    );
  };
  mat.customProgramCacheKey = () => cacheKey;
}

export function createRockCoverMaterials(
  state: RockCoverState,
): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const wet = state === 'wet-shore';
  const surfaceMaterial = new THREE.MeshStandardMaterial({
    name: 'ripple-rock-cover-paper-surface',
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
    roughness: wet ? 0.52 : state === 'moss-capped' ? 0.86 : 0.84,
    metalness: 0.03,
  });
  applyPaperAmbientFloor(surfaceMaterial, 'ripple-a069-rock-cover-surface-v2');

  const cutEdgeMaterial = new THREE.MeshStandardMaterial({
    name: 'ripple-rock-cover-paper-cut-edge',
    color: new THREE.Color(PW),
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
    roughness: wet ? 0.56 : 0.74,
    metalness: 0.01,
    emissive: new THREE.Color(PW),
    emissiveIntensity: 0.07,
  });
  applyPaperAmbientFloor(cutEdgeMaterial, 'ripple-a069-rock-cover-cutedge-v2');

  return [surfaceMaterial, cutEdgeMaterial];
}

function vs(v: RockCoverVariant): {
  apex: Vec3Tuple;
  radiusM: number;
  grade: 'crouch-cover' | 'low-obstacle' | 'full-pillar-cover';
  boxes: ReadonlyArray<RockCoverObstacleBox>;
} {
  if (v === 'arena-cover-cluster') {
    return {
      apex: [-0.02, 1.05, -0.03],
      radiusM: 0.86,
      grade: 'crouch-cover',
      boxes: [
        { id: 'rock-cluster-primary', min: [-0.75, 0, -0.66], max: [0.33, 1.05, 0.52], tag: 'cover-rock', blocksLineOfSight: true },
        { id: 'rock-cluster-companion', min: [0.23, 0, -0.03], max: [0.85, 0.58, 0.61], tag: 'companion-rock', blocksLineOfSight: false },
      ],
    };
  }
  if (v === 'angular-boulder') {
    return {
      apex: [0.12, 0.76, 0.03],
      radiusM: 0.65,
      grade: 'low-obstacle',
      boxes: [{ id: 'angular-boulder-core', min: [-0.65, 0, -0.60], max: [0.65, 0.76, 0.62], tag: 'cover-rock', blocksLineOfSight: false }],
    };
  }
  return {
    apex: [-0.21, 1.34, -0.04],
    radiusM: 0.68,
    grade: 'full-pillar-cover',
    boxes: [{ id: 'cracked-pillar-monolith', min: [-0.61, 0, -0.52], max: [0.69, 1.34, 0.68], tag: 'pillar-monolith', blocksLineOfSight: true }],
  };
}

export class RockCoverModule {
  public readonly root: THREE.Group;
  public readonly mesh: THREE.Mesh;
  public readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private variant: RockCoverVariant;
  private theme: IslandId;
  private state: RockCoverState;
  private meta: Omit<RockBuildResult, 'geometry'>;
  private dp = false;

  public constructor(opts: RockCoverOptions = {}) {
    this.variant = opts.variant ?? 'arena-cover-cluster';
    this.theme = opts.theme ?? 'morning-moss';
    this.state = opts.state ?? 'dry-intact';
    this.materials = createRockCoverMaterials(this.state);
    const bt = buildRockCoverGeometry(this.variant, this.theme, this.state);
    this.meta = bt;
    this.mesh = new THREE.Mesh(bt.geometry, [this.materials[0], this.materials[1]]);
    this.mesh.name = `rock-cover-mesh-${this.variant}`;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.root = new THREE.Group();
    this.root.name = `A069-E05-rock-cover-${this.variant}`;
    this.root.add(this.mesh);
  }

  private rebuild(): void {
    if (this.dp) return;
    const prev = this.mesh.geometry;
    const bt = buildRockCoverGeometry(this.variant, this.theme, this.state);
    this.mesh.geometry = bt.geometry;
    this.mesh.name = `rock-cover-mesh-${this.variant}`;
    this.meta = bt;
    prev.dispose();
  }

  public setTheme(id: IslandId): void {
    if (this.theme !== id) {
      this.theme = id;
      this.rebuild();
    }
  }

  public getTheme(): IslandId {
    return this.theme;
  }

  public setState(st: RockCoverState): void {
    const wet = st === 'wet-shore';
    this.materials[0].roughness = wet ? 0.52 : st === 'moss-capped' ? 0.86 : 0.84;
    this.materials[1].roughness = wet ? 0.56 : 0.74;
    if (this.state !== st) {
      this.state = st;
      this.rebuild();
    }
  }

  public getState(): RockCoverState {
    return this.state;
  }

  public setVariant(v: RockCoverVariant): void {
    if (this.variant !== v) {
      this.variant = v;
      this.root.name = `A069-E05-rock-cover-${v}`;
      this.rebuild();
    }
  }

  public getVariant(): RockCoverVariant {
    return this.variant;
  }

  public getAnchors(): Readonly<Record<RockCoverAnchorName, Vec3Tuple>> {
    const sp = vs(this.variant);
    const r = sp.radiusM;
    return {
      baseCenter: [0, 0, 0],
      rockApex: sp.apex,
      coverSafeBehind: [0, 0, +(-r - 0.14).toFixed(4)],
      flankLeft: [+(-r - 0.1).toFixed(4), 0, 0.08],
      flankRight: [+(r + 0.1).toFixed(4), 0, 0.08],
    };
  }

  public getAnchorWorldPosition(name: RockCoverAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name];
    target.set(a[0], a[1], a[2]);
    this.root.updateWorldMatrix(true, false);
    return target.applyMatrix4(this.root.matrixWorld);
  }

  public getNavCollisionProxy(): Readonly<RockCoverNavCollisionProxy> {
    const sp = vs(this.variant);
    return {
      walkable: false,
      walkablePolygons: [],
      obstacleBoxes: sp.boxes,
      coverHeightM: sp.apex[1],
      footprintRadiusM: sp.radiusM,
      coverGrade: sp.grade,
    };
  }

  public getBudgetStats(): RockCoverBudgetStats {
    const { surfaceTriangles, cutEdgeTriangles, degenerateTriangles, flippedTriangles, minY, maxY } = this.meta;
    const triangles = surfaceTriangles + cutEdgeTriangles;
    const pos = this.mesh.geometry.getAttribute('position');
    return {
      assetId: 'A069',
      code: 'E05',
      variant: this.variant,
      theme: this.theme,
      state: this.state,
      triangles,
      surfaceTriangles,
      cutEdgeTriangles,
      vertices: pos ? pos.count : 0,
      bones: 0,
      materials: 2,
      meshes: 1,
      drawCalls: 2,
      degenerateTriangles,
      flippedTriangles,
      minY,
      maxY,
      withinBudget:
        triangles >= 110 &&
        triangles <= 280 &&
        !degenerateTriangles &&
        !flippedTriangles &&
        Math.abs(minY) < 1e-5,
    };
  }

  public dispose(): void {
    if (this.dp) return;
    this.dp = true;
    this.mesh.geometry.dispose();
    this.materials[0].dispose();
    this.materials[1].dispose();
    this.root.remove(this.mesh);
  }
}

export const createRockCover = (options?: RockCoverOptions): RockCoverModule => new RockCoverModule(options);

function xb(box: RockCoverObstacleBox, p: RockCoverPlacement, idx: number): RockCoverObstacleBox {
  const sc = p.scale ?? 1;
  const cs = Math.cos(p.yawRad ?? 0);
  const sn = Math.sin(p.yawRad ?? 0);
  const py = p.y ?? 0;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [lx, lz] of [
    [box.min[0] * sc, box.min[2] * sc],
    [box.min[0] * sc, box.max[2] * sc],
    [box.max[0] * sc, box.min[2] * sc],
    [box.max[0] * sc, box.max[2] * sc],
  ]) {
    const wx = p.x + lx * cs + lz * sn;
    const wz = p.z - lx * sn + lz * cs;
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wz < minZ) minZ = wz;
    if (wz > maxZ) maxZ = wz;
  }
  return {
    id: `${box.id}-${idx}`,
    tag: box.tag,
    blocksLineOfSight: box.blocksLineOfSight,
    min: [Number(minX.toFixed(4)), +(py + box.min[1] * sc).toFixed(4), Number(minZ.toFixed(4))],
    max: [Number(maxX.toFixed(4)), +(py + box.max[1] * sc).toFixed(4), Number(maxZ.toFixed(4))],
  };
}

export function createRockCoverBatch(
  placements: readonly RockCoverPlacement[],
  options: RockCoverBatchOptions = {},
): RockCoverBatch {
  const variant = options.variant ?? 'arena-cover-cluster';
  let theme = options.theme ?? 'morning-moss';
  let state = options.state ?? 'dry-intact';
  const cnt = Math.max(1, placements.length);
  const materials = createRockCoverMaterials(state);
  let bt = buildRockCoverGeometry(variant, theme, state);
  const instancedMesh = new THREE.InstancedMesh(bt.geometry, [materials[0], materials[1]], cnt);
  instancedMesh.name = `A069-E05-rock-cover-batch-${variant}-${cnt}`;
  instancedMesh.castShadow = true;
  instancedMesh.receiveShadow = true;
  const dm = new THREE.Object3D();
  for (let i = 0; i < cnt; i += 1) {
    const p = placements[i] ?? { x: 0, z: 0 };
    const sc = p.scale ?? 1;
    dm.position.set(p.x, p.y ?? 0, p.z);
    dm.rotation.set(0, p.yawRad ?? 0, 0);
    dm.scale.set(sc, sc, sc);
    dm.updateMatrix();
    instancedMesh.setMatrixAt(i, dm.matrix);
  }
  instancedMesh.instanceMatrix.needsUpdate = true;
  instancedMesh.computeBoundingSphere();
  const root = new THREE.Group();
  root.name = 'A069-E05-rock-cover-batch-root';
  root.add(instancedMesh);
  let dp = false;
  const refresh = (): void => {
    const prev = instancedMesh.geometry;
    bt = buildRockCoverGeometry(variant, theme, state);
    instancedMesh.geometry = bt.geometry;
    prev.dispose();
  };
  return {
    root,
    instancedMesh,
    materials,
    setTheme(id: IslandId): void {
      if (!dp && theme !== id) {
        theme = id;
        refresh();
      }
    },
    getTheme: () => theme,
    setState(st: RockCoverState): void {
      if (dp || state === st) return;
      state = st;
      const wet = st === 'wet-shore';
      materials[0].roughness = wet ? 0.52 : st === 'moss-capped' ? 0.86 : 0.84;
      materials[1].roughness = wet ? 0.56 : 0.74;
      refresh();
    },
    getState: () => state,
    getNavCollisionProxy(): Readonly<RockCoverNavCollisionProxy> {
      const sp = vs(variant);
      const boxes: RockCoverObstacleBox[] = [];
      placements.forEach((p, idx) => {
        for (const b of sp.boxes) boxes.push(xb(b, p, idx));
      });
      return {
        walkable: false,
        walkablePolygons: [],
        obstacleBoxes: boxes,
        coverHeightM: sp.apex[1],
        footprintRadiusM: sp.radiusM,
        coverGrade: sp.grade,
      };
    },
    getBudgetStats(): RockCoverBatchBudgetStats {
      const tris = bt.surfaceTriangles + bt.cutEdgeTriangles;
      return {
        assetId: 'A069',
        code: 'E05',
        variant,
        theme,
        state,
        instanceCount: placements.length,
        trianglesPerInstance: tris,
        totalRenderedTriangles: tris * placements.length,
        bones: 0,
        materials: 2,
        instancedMeshes: 1,
        drawCalls: 2,
      };
    },
    dispose(): void {
      if (dp) return;
      dp = true;
      instancedMesh.geometry.dispose();
      materials[0].dispose();
      materials[1].dispose();
      instancedMesh.dispose();
      root.remove(instancedMesh);
    },
  };
}
