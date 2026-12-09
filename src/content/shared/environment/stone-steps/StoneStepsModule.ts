import * as THREE from 'three';

export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const STONE_STEPS_VARIANTS = ['straight-flight-6', 'wide-plaza-steps-4', 'corner-landing-steps'] as const;
export type StoneStepsVariant = (typeof STONE_STEPS_VARIANTS)[number];
export const STONE_STEPS_STATES = ['standard', 'moss-crevice', 'shortcut-retracted'] as const;
export type StoneStepsState = (typeof STONE_STEPS_STATES)[number];
export const STONE_STEPS_ANCHORS = ['bottomEntry', 'topExit', 'midLanding', 'curbLeft', 'curbRight'] as const;
export type StoneStepsAnchorName = (typeof STONE_STEPS_ANCHORS)[number];

export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];

export type StoneStepsThemePalette = Readonly<{
  treadPrimary: string;
  treadSecondary: string;
  treadHighlight: string;
  riserStone: string;
  mortarGroove: string;
  curbStone: string;
  curbCap: string;
  foliageLight: string;
  foliageDeep: string;
  cutEdgeLight: string;
  cutEdgeCore: string;
}>;

export type StoneStepsClimbableRamp = Readonly<{
  id: string;
  entryXZ: PointXZTuple;
  exitXZ: PointXZTuple;
  bottomY: number;
  topY: number;
  clearWidthM: number;
  slopeDeg: number;
  polygonXZ: ReadonlyArray<PointXZTuple>;
}>;

export type StoneStepsSlab = Readonly<{
  id: string;
  stepIndex: number;
  elevationY: number;
  minXZ: PointXZTuple;
  maxXZ: PointXZTuple;
}>;

export type StoneStepsObstacleBox = Readonly<{
  id: string;
  min: Vec3Tuple;
  max: Vec3Tuple;
  tag: 'cheek-curb-left' | 'cheek-curb-right' | 'corner-curb' | 'retracted-housing';
}>;

export type StoneStepsNavCollisionProxy = Readonly<{
  climbable: boolean;
  totalHeightM: number;
  stepRiseM: number;
  stepRunM: number;
  climbableRamps: ReadonlyArray<StoneStepsClimbableRamp>;
  stepSlabs: ReadonlyArray<StoneStepsSlab>;
  obstacleBoxes: ReadonlyArray<StoneStepsObstacleBox>;
}>;

export type StoneStepsBudgetStats = Readonly<{
  assetId: 'A070';
  code: 'E06';
  variant: StoneStepsVariant;
  theme: IslandId;
  state: StoneStepsState;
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

export type StoneStepsOptions = Readonly<{
  variant?: StoneStepsVariant;
  theme?: IslandId;
  state?: StoneStepsState;
}>;

export type StoneStepsPlacement = Readonly<{
  x: number;
  y?: number;
  z: number;
  yawRad?: number;
  scale?: number;
}>;

export type StoneStepsBatchOptions = Readonly<{
  variant?: StoneStepsVariant;
  theme?: IslandId;
  state?: StoneStepsState;
}>;

export type StoneStepsBatchBudgetStats = Readonly<{
  assetId: 'A070';
  code: 'E06';
  variant: StoneStepsVariant;
  theme: IslandId;
  state: StoneStepsState;
  instanceCount: number;
  trianglesPerInstance: number;
  totalRenderedTriangles: number;
  bones: 0;
  materials: 2;
  instancedMeshes: 1;
  drawCalls: 2;
}>;

export interface StoneStepsBatch {
  readonly root: THREE.Group;
  readonly instancedMesh: THREE.InstancedMesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setTheme(islandId: IslandId): void;
  getTheme(): IslandId;
  setState(state: StoneStepsState): void;
  getState(): StoneStepsState;
  getBudgetStats(): StoneStepsBatchBudgetStats;
  dispose(): void;
}

export type StepsBuildResult = Readonly<{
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
const STEP_RISE = 0.18;
const RETRACT_Y = 0.22;

const mkT = (
  treadPrimary: string,
  treadSecondary: string,
  treadHighlight: string,
  riserStone: string,
  mortarGroove: string,
  curbStone: string,
  curbCap: string,
  foliageLight: string,
  foliageDeep: string,
): StoneStepsThemePalette => ({
  treadPrimary,
  treadSecondary,
  treadHighlight,
  riserStone,
  mortarGroove,
  curbStone,
  curbCap,
  foliageLight,
  foliageDeep,
  cutEdgeLight: PW,
  cutEdgeCore: PC,
});

export const STONE_STEPS_THEMES: Readonly<Record<IslandId, StoneStepsThemePalette>> = {
  'morning-moss': mkT('#D4C3A6', '#C6B394', '#E3D5BC', '#988872', '#6E6150', '#8A7B68', '#DFCBB0', '#7AB575', '#4F8250'),
  'moon-shell': mkT('#EDC87E', '#DFB86B', '#F5D99B', '#B58B48', '#856332', '#A67E42', '#F4D48E', '#62BACB', '#348192'),
  'purple-bell': mkT('#947FA6', '#836E95', '#A894BA', '#635073', '#463754', '#584668', '#A18CB3', '#DFBE78', '#9E7B42'),
  // High-contrast fresh moss-chartreuse & warm olive green so crevice foliage pops crisply against terracotta treads
  'red-maple': mkT('#D68268', '#C56F56', '#E4987F', '#944839', '#6B3127', '#853F32', '#DF8E74', '#9AC968', '#5E8E40'),
  'wind-lantern': mkT('#EDE0C4', '#DFCFAF', '#F6ECDA', '#B5A17E', '#857459', '#A39070', '#F3E7CE', '#8EB870', '#5E884B'),
  'lighthouse-center': mkT('#E4D2AE', '#D5C19B', '#EFE1C4', '#548A97', '#38636E', '#487986', '#EBDCBC', '#76AE74', '#48794F'),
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
        (ay >= ax && ay >= az ? v[0] : ax >= az ? v[2] : v[0]) * 0.55 + 0.5,
        (ay >= ax && ay >= az ? v[2] : v[1]) * 0.55 + 0.5,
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

  public build(): StepsBuildResult {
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

interface FX {
  p: (lx: number, ly: number, lz: number) => Vec3Tuple;
  d: (dx: number, dy: number, dz: number) => Vec3Tuple;
}

const mf = (ox: number, oz: number, yaw: number): FX => {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  return {
    p: (lx, ly, lz) => [ox + lx * cs - lz * sn, ly, oz + lx * sn + lz * cs],
    d: (dx, dy, dz) => [dx * cs - dz * sn, dy, dx * sn + dz * cs],
  };
};

/**
 * Watertight 6-face closed box (0 open edges, 0 non-manifold edges).
 */
function addClosedBox(
  bd: PG,
  fr: FX,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  zB: number,
  zF: number,
  tC: string,
  sC: string,
  fC: string,
  grp: 0 | 1,
): void {
  const { p, d } = fr;
  bd.quad(p(x0, y1, zF), p(x1, y1, zF), p(x1, y1, zB), p(x0, y1, zB), d(0, 1, 0), tC, grp);
  bd.quad(p(x0, y0, zB), p(x1, y0, zB), p(x1, y0, zF), p(x0, y0, zF), d(0, -1, 0), sC, grp, 0.78);
  bd.quad(p(x0, y0, zF), p(x1, y0, zF), p(x1, y1, zF), p(x0, y1, zF), d(0, 0, 1), fC, grp);
  bd.quad(p(x1, y0, zB), p(x0, y0, zB), p(x0, y1, zB), p(x1, y1, zB), d(0, 0, -1), sC, grp, 0.88);
  bd.quad(p(x0, y0, zB), p(x0, y0, zF), p(x0, y1, zF), p(x0, y1, zB), d(-1, 0, 0), sC, grp, 0.92);
  bd.quad(p(x1, y0, zF), p(x1, y0, zB), p(x1, y1, zB), p(x1, y1, zF), d(1, 0, 0), sC, grp, 0.96);
}

/**
 * Watertight 2-tier closed entry pier (stone plinth body + #FAF6EE paper-white coping cap, 0 internal face).
 */
function addTwoTierPier(
  bd: PG,
  fr: FX,
  x0: number,
  x1: number,
  yMid: number,
  yTop: number,
  zB: number,
  zF: number,
  bodyC: string,
  frontC: string,
  capTopC: string,
  capGrp: 0 | 1,
): void {
  const { p, d } = fr;
  // Bottom at y = 0
  bd.quad(p(x0, 0, zB), p(x1, 0, zB), p(x1, 0, zF), p(x0, 0, zF), d(0, -1, 0), bodyC, 0, 0.78);
  // Lower body 4 walls (0 -> yMid)
  bd.quad(p(x0, 0, zF), p(x1, 0, zF), p(x1, yMid, zF), p(x0, yMid, zF), d(0, 0, 1), frontC, 0, 0.96);
  bd.quad(p(x1, 0, zB), p(x0, 0, zB), p(x0, yMid, zB), p(x1, yMid, zB), d(0, 0, -1), bodyC, 0, 0.88);
  bd.quad(p(x0, 0, zB), p(x0, 0, zF), p(x0, yMid, zF), p(x0, yMid, zB), d(-1, 0, 0), bodyC, 0, 0.92);
  bd.quad(p(x1, 0, zF), p(x1, 0, zB), p(x1, yMid, zB), p(x1, yMid, zF), d(1, 0, 0), bodyC, 0, 0.96);
  // Upper cap 4 walls (yMid -> yTop) + Top at yTop
  bd.quad(p(x0, yMid, zF), p(x1, yMid, zF), p(x1, yTop, zF), p(x0, yTop, zF), d(0, 0, 1), PW, capGrp);
  bd.quad(p(x1, yMid, zB), p(x0, yMid, zB), p(x0, yTop, zB), p(x1, yTop, zB), d(0, 0, -1), PC, capGrp, 0.94);
  bd.quad(p(x0, yMid, zB), p(x0, yMid, zF), p(x0, yTop, zF), p(x0, yTop, zB), d(-1, 0, 0), PC, capGrp, 0.96);
  bd.quad(p(x1, yMid, zF), p(x1, yMid, zB), p(x1, yTop, zB), p(x1, yTop, zF), d(1, 0, 0), PC, capGrp, 0.98);
  bd.quad(p(x0, yTop, zF), p(x1, yTop, zF), p(x1, yTop, zB), p(x0, yTop, zB), d(0, 1, 0), capTopC, capGrp);
}

/**
 * Watertight 2-manifold T-junction-free stepped mortar stair carriage (0 open edges, 0 non-manifold edges).
 */
function addSteppedCarriage(
  bd: PG,
  fr: FX,
  x0: number,
  x1: number,
  stN: number,
  bo: number,
  rise: number,
  tk: number,
  run: number,
  z0: number,
  rC: string,
  mC: string,
  sC: string,
): void {
  const { p, d } = fr;
  const ys: number[] = [];
  for (let s = 0; s < stN; s += 1) {
    ys.push(Math.max(0.015 * (s + 1), (bo + s + 1) * rise - tk));
  }
  const zAt = (idx: number): number => (idx === 0 ? z0 - 0.001 : idx === stN ? z0 - stN * run + 0.001 : z0 - idx * run);

  for (let s = 0; s < stN; s += 1) {
    const zF = zAt(s);
    const zB = zAt(s + 1);
    const yPrev = s === 0 ? 0 : ys[s - 1];
    const yCur = ys[s];
    // Subdivided bottom slice (matches side-column bottom edges 1-to-1)
    bd.quad(p(x0, 0, zB), p(x1, 0, zB), p(x1, 0, zF), p(x0, 0, zF), d(0, -1, 0), sC, 0, 0.76);
    // Front riser
    bd.quad(p(x0, yPrev, zF), p(x1, yPrev, zF), p(x1, yCur, zF), p(x0, yCur, zF), d(0, 0, 1), rC, 0, 0.92);
    // Exposed mortar bed top
    bd.quad(p(x0, yCur, zF), p(x1, yCur, zF), p(x1, yCur, zB), p(x0, yCur, zB), d(0, 1, 0), mC, 0, 0.86);

    if (s === 0) {
      bd.quad(p(x0, 0, zB), p(x0, 0, zF), p(x0, yCur, zF), p(x0, yCur, zB), d(-1, 0, 0), sC, 0, 0.92);
      bd.quad(p(x1, 0, zF), p(x1, 0, zB), p(x1, yCur, zB), p(x1, yCur, zF), d(1, 0, 0), sC, 0, 0.96);
    } else {
      // 5-vertex T-junction-free pentagon column spanning full step run
      bd.tri(p(x0, 0, zB), p(x0, 0, zF), p(x0, yPrev, zF), d(-1, 0, 0), sC, 0, 0.92);
      bd.tri(p(x0, 0, zB), p(x0, yPrev, zF), p(x0, yCur, zF), d(-1, 0, 0), sC, 0, 0.92);
      bd.tri(p(x0, 0, zB), p(x0, yCur, zF), p(x0, yCur, zB), d(-1, 0, 0), sC, 0, 0.92);

      bd.tri(p(x1, 0, zB), p(x1, yPrev, zF), p(x1, 0, zF), d(1, 0, 0), sC, 0, 0.96);
      bd.tri(p(x1, 0, zB), p(x1, yCur, zF), p(x1, yPrev, zF), d(1, 0, 0), sC, 0, 0.96);
      bd.tri(p(x1, 0, zB), p(x1, yCur, zB), p(x1, yCur, zF), d(1, 0, 0), sC, 0, 0.96);
    }
  }
  const zEnd = zAt(stN);
  const yEnd = ys[stN - 1];
  bd.quad(p(x1, 0, zEnd), p(x0, 0, zEnd), p(x0, yEnd, zEnd), p(x1, yEnd, zEnd), d(0, 0, -1), sC, 0, 0.88);
}

/**
 * Watertight 2-manifold stepped cheek curb with integrated coping caps (0 hidden duplicate mortar tops, 0 non-manifold edges).
 */
function addSteppedCheekCurb(
  bd: PG,
  fr: FX,
  cx0: number,
  cx1: number,
  stN: number,
  bo: number,
  rise: number,
  ex: number,
  capT: number,
  run: number,
  z0: number,
  pCol: StoneStepsThemePalette,
): void {
  const { p, d } = fr;
  const yCapB: number[] = [];
  const yCapT: number[] = [];
  for (let s = 0; s < stN; s += 1) {
    const yt = (bo + s + 1) * rise + ex;
    yCapT.push(yt);
    yCapB.push(yt - capT);
  }

  for (let s = 0; s < stN; s += 1) {
    const zF = z0 - s * run;
    const zB = zF - run;
    const yPrevT = s === 0 ? 0 : yCapT[s - 1];
    const yb = yCapB[s];
    const yt = yCapT[s];
    const capGrp: 0 | 1 = s % 2 === 0 ? 0 : 1;
    const capTopHex = s % 2 === 0 ? pCol.curbCap : PW;

    // Bottom slice
    bd.quad(p(cx0, 0, zB), p(cx1, 0, zB), p(cx1, 0, zF), p(cx0, 0, zF), d(0, -1, 0), pCol.curbStone, 0, 0.76);
    // Stone riser from previous step's cap top up to current cap bottom
    bd.quad(p(cx0, yPrevT, zF), p(cx1, yPrevT, zF), p(cx1, yb, zF), p(cx0, yb, zF), d(0, 0, 1), pCol.curbStone, 0, 0.93);
    // Coping cap front & single exposed top (ZERO hidden horizontal mortar top underneath!)
    bd.quad(p(cx0, yb, zF), p(cx1, yb, zF), p(cx1, yt, zF), p(cx0, yt, zF), d(0, 0, 1), PW, capGrp);
    bd.quad(p(cx0, yt, zF), p(cx1, yt, zF), p(cx1, yt, zB), p(cx0, yt, zB), d(0, 1, 0), capTopHex, capGrp);
    // Coping cap left & right bands
    bd.quad(p(cx0, yb, zB), p(cx0, yb, zF), p(cx0, yt, zF), p(cx0, yt, zB), d(-1, 0, 0), PC, capGrp, 0.95);
    bd.quad(p(cx1, yb, zF), p(cx1, yb, zB), p(cx1, yt, zB), p(cx1, yt, zF), d(1, 0, 0), PC, capGrp, 0.98);

    // Lower stone side walls (0 -> yb), matching adjacent column vertices [0, yCapB_{s-1}, yCapT_{s-1}] at zF
    if (s === 0) {
      bd.quad(p(cx0, 0, zB), p(cx0, 0, zF), p(cx0, yb, zF), p(cx0, yb, zB), d(-1, 0, 0), pCol.curbStone, 0, 0.92);
      bd.quad(p(cx1, 0, zF), p(cx1, 0, zB), p(cx1, yb, zB), p(cx1, yb, zF), d(1, 0, 0), pCol.curbStone, 0, 0.96);
    } else {
      const yPrevB = yCapB[s - 1];
      bd.tri(p(cx0, 0, zB), p(cx0, 0, zF), p(cx0, yPrevB, zF), d(-1, 0, 0), pCol.curbStone, 0, 0.92);
      bd.tri(p(cx0, 0, zB), p(cx0, yPrevB, zF), p(cx0, yPrevT, zF), d(-1, 0, 0), pCol.curbStone, 0, 0.92);
      bd.tri(p(cx0, 0, zB), p(cx0, yPrevT, zF), p(cx0, yb, zF), d(-1, 0, 0), pCol.curbStone, 0, 0.92);
      bd.tri(p(cx0, 0, zB), p(cx0, yb, zF), p(cx0, yb, zB), d(-1, 0, 0), pCol.curbStone, 0, 0.92);

      bd.tri(p(cx1, 0, zB), p(cx1, yPrevB, zF), p(cx1, 0, zF), d(1, 0, 0), pCol.curbStone, 0, 0.96);
      bd.tri(p(cx1, 0, zB), p(cx1, yPrevT, zF), p(cx1, yPrevB, zF), d(1, 0, 0), pCol.curbStone, 0, 0.96);
      bd.tri(p(cx1, 0, zB), p(cx1, yb, zF), p(cx1, yPrevT, zF), d(1, 0, 0), pCol.curbStone, 0, 0.96);
      bd.tri(p(cx1, 0, zB), p(cx1, yb, zB), p(cx1, yb, zF), d(1, 0, 0), pCol.curbStone, 0, 0.96);
    }
  }

  const zEnd = z0 - stN * run;
  const ybEnd = yCapB[stN - 1];
  const ytEnd = yCapT[stN - 1];
  const lastGrp: 0 | 1 = (stN - 1) % 2 === 0 ? 0 : 1;
  bd.quad(p(cx1, 0, zEnd), p(cx0, 0, zEnd), p(cx0, ybEnd, zEnd), p(cx1, ybEnd, zEnd), d(0, 0, -1), pCol.curbStone, 0, 0.88);
  bd.quad(p(cx1, ybEnd, zEnd), p(cx0, ybEnd, zEnd), p(cx0, ytEnd, zEnd), p(cx1, ytEnd, zEnd), d(0, 0, -1), PC, lastGrp, 0.92);
}

/**
 * Watertight 10-vertex front-beveled ashlar tread slab with #FAF6EE warm paper-white nosing lip (16 tris, 0 open edges).
 */
function addAshlarSlab(
  bd: PG,
  fr: FX,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  zB: number,
  zF: number,
  tC: string,
  bC: string,
  pal: StoneStepsThemePalette,
): void {
  const { p, d } = fr;
  const zN = zF + 0.015;
  const zTopF = zN - 0.018;
  const yS = y0 + (y1 - y0) * 0.62;

  const b0 = p(x0, y0, zN);
  const b1 = p(x1, y0, zN);
  const b2 = p(x1, y0, zB);
  const b3 = p(x0, y0, zB);
  const s0 = p(x0, yS, zN);
  const s1 = p(x1, yS, zN);
  const t0 = p(x0, y1, zTopF);
  const t1 = p(x1, y1, zTopF);
  const t2 = p(x1, y1, zB);
  const t3 = p(x0, y1, zB);

  // Bottom, back, top
  bd.quad(b0, b3, b2, b1, d(0, -1, 0), pal.riserStone, 0, 0.82);
  bd.quad(b2, b3, t3, t2, d(0, 0, -1), pal.mortarGroove, 0, 0.90);
  bd.quad(t0, t1, t2, t3, d(0, 1, 0), tC, 0);
  // Crisp #FAF6EE warm paper-white cut-edge front nosing + bevel
  bd.quad(b0, b1, s1, s0, d(0, 0, 1), PW, 1);
  bd.quad(s0, s1, t1, t0, d(0, 0.78, 0.62), PW, 1);
  // Left & right 5-vertex side faces fanned from back-bottom corners (all triangles span full slab depth)
  bd.tri(b3, b0, s0, d(-1, 0, 0), pal.riserStone, 0, 0.94);
  bd.tri(b3, s0, t0, d(-1, 0, 0), bC, 0, 0.96);
  bd.tri(b3, t0, t3, d(-1, 0, 0), bC, 0, 0.96);

  bd.tri(b2, s1, b1, d(1, 0, 0), pal.riserStone, 0, 0.98);
  bd.tri(b2, t1, s1, d(1, 0, 0), bC, 0, 0.98);
  bd.tri(b2, t2, t1, d(1, 0, 0), bC, 0, 0.98);
}

function addFlight(
  bd: PG,
  fr: FX,
  cHW: number,
  oHW: number,
  stN: number,
  bo: number,
  rise: number,
  tk: number,
  ex: number,
  capT: number,
  run: number,
  z0: number,
  threeSplit: boolean,
  p: StoneStepsThemePalette,
): void {
  // Core mortar stair carriage (inset 1 mm laterally so its edges never collide with cheek curbs)
  addSteppedCarriage(bd, fr, -cHW + 0.001, cHW - 0.001, stN, bo, rise, tk, run, z0, p.riserStone, p.mortarGroove, p.curbStone);

  const sm = 0.016;
  const edgeGap = 0.022;
  for (let s = 0; s < stN; s += 1) {
    const yT = (bo + s + 1) * rise;
    const yBed = Math.max(0.015 * (s + 1), yT - tk);
    const zF = z0 - s * run;
    const zBk = zF - run + 0.012;
    if (threeSplit) {
      const a = s % 2 === 0 ? -cHW * 0.34 : -cHW * 0.24;
      const b = s % 2 === 0 ? cHW * 0.28 : cHW * 0.38;
      addAshlarSlab(bd, fr, -cHW + edgeGap, a - sm * 0.5, yBed, yT, zBk, zF, s % 2 === 0 ? p.treadPrimary : p.treadHighlight, p.treadSecondary, p);
      addAshlarSlab(bd, fr, a + sm * 0.5, b - sm * 0.5, yBed, yT, zBk, zF, s % 2 === 0 ? p.treadHighlight : p.treadSecondary, p.treadSecondary, p);
      addAshlarSlab(bd, fr, b + sm * 0.5, cHW - edgeGap, yBed, yT, zBk, zF, s % 2 === 0 ? p.treadSecondary : p.treadPrimary, p.treadSecondary, p);
    } else {
      const sp = s % 2 === 0 ? cHW * 0.14 : -cHW * 0.16;
      addAshlarSlab(bd, fr, -cHW + edgeGap, sp - sm * 0.5, yBed, yT, zBk, zF, s % 2 === 0 ? p.treadHighlight : p.treadPrimary, p.treadSecondary, p);
      addAshlarSlab(bd, fr, sp + sm * 0.5, cHW - edgeGap, yBed, yT, zBk, zF, s % 2 === 0 ? p.treadSecondary : p.treadHighlight, p.treadPrimary, p);
    }
  }

  // Left & right stepped cheek curbs (no hidden mortar horizontal tops)
  addSteppedCheekCurb(bd, fr, -oHW, -cHW, stN, bo, rise, ex, capT, run, z0, p);
  addSteppedCheekCurb(bd, fr, cHW, oHW, stN, bo, rise, ex, capT, run, z0, p);
}

function addCreviceLeaf(
  bd: PG,
  cx: number,
  by: number,
  cz: number,
  yaw: number,
  len: number,
  hw: number,
  lift: number,
  p: StoneStepsThemePalette,
): void {
  const cs = Math.cos(yaw);
  const sn = Math.sin(yaw);
  const th = 0.015;
  const w = (lx: number, ly: number, lz: number): Vec3Tuple => [
    cx + lx * cs - lz * sn,
    by + ly,
    cz + lx * sn + lz * cs,
  ];
  const bR = [w(0, 0, -len * 0.36), w(hw, lift * 0.32, 0.016), w(0, lift * 0.80, len * 0.64), w(-hw, lift * 0.32, 0.016)];
  const tR = [
    w(0, th, -len * 0.34),
    w(hw * 0.94, lift * 0.32 + th, 0.016),
    w(0, lift * 0.84 + th, len * 0.62),
    w(-hw * 0.94, lift * 0.32 + th, 0.016),
  ];
  const sp = w(0, lift * 0.52 + th * 1.45, len * 0.14);
  for (let i = 0; i < 4; i += 1) {
    const j = (i + 1) % 4;
    const mx = (bR[i][0] + bR[j][0]) * 0.5 - cx;
    const mz = (bR[i][2] + bR[j][2]) * 0.5 - cz;
    const h = Math.hypot(mx, mz) || 1;
    bd.quad(bR[i], bR[j], tR[j], tR[i], [mx / h, 0.15, mz / h], i % 2 === 0 ? PW : PC, 1);
  }
  bd.tri(tR[0], tR[1], sp, [0, 1, 0], p.foliageLight, 0, 1.04);
  bd.tri(tR[1], tR[2], sp, [0, 1, 0], p.foliageLight, 0, 0.99);
  bd.tri(tR[2], tR[3], sp, [0, 1, 0], p.foliageDeep, 0, 0.98);
  bd.tri(tR[3], tR[0], sp, [0, 1, 0], p.foliageDeep, 0, 0.93);
  bd.tri(bR[0], bR[3], bR[2], [0, -1, 0], p.foliageDeep, 0, 0.82);
  bd.tri(bR[0], bR[2], bR[1], [0, -1, 0], p.foliageDeep, 0, 0.82);
}

export function buildStoneStepsGeometry(
  variant: StoneStepsVariant,
  theme: IslandId,
  state: StoneStepsState,
): StepsBuildResult {
  const p = STONE_STEPS_THEMES[theme];
  const ret = state === 'shortcut-retracted';
  const ySc = ret ? RETRACT_Y : 1.0;
  const rise = STEP_RISE * ySc;
  const tk = ret ? 0.025 : 0.044;
  const ex = ret ? 0.036 : 0.068;
  const capT = ret ? 0.018 : 0.024;
  const bd = new PG();

  if (variant === 'straight-flight-6') {
    const fr = mf(0, 0, 0);
    const run = 0.34;
    const z0 = 1.02;
    addFlight(bd, fr, 0.72, 0.90, 6, 0, rise, tk, ex, capT, run, z0, false, p);

    // Entry piers positioned strictly forward of cheek-curb front z0 with +0.018 m lateral projection (ZERO coplanar Z-fighting!)
    const pierTop = rise + ex + (ret ? 0.022 : 0.042);
    const pierMid = pierTop - capT;
    addTwoTierPier(bd, fr, -0.918, -0.702, pierMid, pierTop, z0, z0 + 0.14, p.curbStone, p.curbStone, p.curbCap, 1);
    addTwoTierPier(bd, fr, 0.702, 0.918, pierMid, pierTop, z0, z0 + 0.14, p.curbStone, p.curbStone, p.curbCap, 1);

    if (state === 'moss-crevice') {
      addCreviceLeaf(bd, -0.65, 2 * rise + 0.004, z0 - 1.45 * run, 0.42, 0.21, 0.085, 0.042, p);
      addCreviceLeaf(bd, 0.12, 4 * rise + 0.004, z0 - 3.5 * run, -0.35, 0.19, 0.078, 0.038, p);
      addCreviceLeaf(bd, 0.64, 5 * rise + 0.004, z0 - 4.4 * run, -0.68, 0.22, 0.088, 0.044, p);
    }
  } else if (variant === 'wide-plaza-steps-4') {
    const fr = mf(0, 0, 0);
    const run = 0.38;
    const z0 = 0.76;
    const pTop = rise + ex + (ret ? 0.026 : 0.075);
    const pMid = pTop - capT;
    addFlight(bd, fr, 1.08, 1.30, 4, 0, rise, tk, ex, capT, run, z0, true, p);

    // Entry piers strictly forward of cheek curbs (z ∈ [z0, z0 + 0.16]) and widened laterally by 0.018 m (0 coplanar overlap)
    addTwoTierPier(bd, fr, -1.318, -1.062, pMid, pTop, z0, z0 + 0.16, p.curbStone, p.curbStone, PW, 1);
    addTwoTierPier(bd, fr, 1.062, 1.318, pMid, pTop, z0, z0 + 0.16, p.curbStone, p.curbStone, PW, 1);

    if (state === 'moss-crevice') {
      addCreviceLeaf(bd, -0.97, rise + 0.004, z0 - 0.55 * run, 0.52, 0.23, 0.094, 0.044, p);
      addCreviceLeaf(bd, -0.33, 3 * rise + 0.004, z0 - 2.45 * run, 0.20, 0.21, 0.084, 0.040, p);
      addCreviceLeaf(bd, 0.95, 4 * rise + 0.004, z0 - 3.4 * run, -0.62, 0.22, 0.090, 0.042, p);
    }
  } else {
    const run = 0.34;
    const frL = mf(-0.36, 0, 0);
    const frM = mf(0, 0, 0);
    const frU = mf(0, -0.36, Math.PI * 0.5);
    addFlight(bd, frL, 0.56, 0.72, 3, 0, rise, tk, ex, capT, run, 1.38, false, p);

    const lY = 3 * rise;
    const lBed = Math.max(0.045, lY - tk);
    const lCurb = lY + ex;
    // Disjoint landing base plinth [-1.079, 0.359] × [-1.079, 0.359] (0 y=0 overlap with lower or upper flight)
    addClosedBox(bd, frM, -1.079, 0.359, 0, lBed, -1.079, 0.359, p.mortarGroove, p.curbStone, p.riserStone, 0);
    addAshlarSlab(bd, frM, -0.905, 0.345, lBed, lY, -0.905, -0.30, p.treadHighlight, p.treadSecondary, p);
    addAshlarSlab(bd, frM, -0.905, 0.185, lBed, lY, -0.275, 0.345, p.treadSecondary, p.treadPrimary, p);
    // Watertight corner landing curbs & inner corner post
    addClosedBox(bd, frM, -1.08, -0.92, lBed, lCurb, -1.08, 0.358, PW, p.curbStone, PC, 1);
    addClosedBox(bd, frM, -0.918, 0.358, lBed, lCurb, -1.08, -0.92, PW, p.curbStone, PC, 1);
    addClosedBox(bd, frM, 0.20, 0.358, lBed, lCurb + (ret ? 0.018 : 0.028), 0.20, 0.358, PW, p.curbStone, PC, 1);

    addFlight(bd, frU, 0.56, 0.72, 3, 3, rise, tk, ex, capT, run, -0.36, false, p);

    if (state === 'moss-crevice') {
      addCreviceLeaf(bd, -0.84, 2 * rise + 0.004, 0.85, 0.48, 0.21, 0.086, 0.040, p);
      addCreviceLeaf(bd, -0.78, lY + 0.004, -0.78, 0.82, 0.23, 0.094, 0.044, p);
      addCreviceLeaf(bd, 0.88, 5 * rise + 0.004, -0.84, -0.75, 0.21, 0.086, 0.040, p);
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

export function createStoneStepsMaterials(
  state: StoneStepsState,
): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const surfaceMaterial = new THREE.MeshStandardMaterial({
    name: 'ripple-stone-steps-paper-surface',
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
    roughness: state === 'moss-crevice' ? 0.86 : 0.83,
    metalness: 0.03,
  });
  applyPaperAmbientFloor(surfaceMaterial, 'ripple-a070-stone-steps-surface-v2');

  const cutEdgeMaterial = new THREE.MeshStandardMaterial({
    name: 'ripple-stone-steps-paper-cut-edge',
    color: new THREE.Color(PW),
    vertexColors: true,
    flatShading: true,
    side: THREE.FrontSide,
    roughness: 0.73,
    metalness: 0.01,
    emissive: new THREE.Color(PW),
    emissiveIntensity: 0.07,
  });
  applyPaperAmbientFloor(cutEdgeMaterial, 'ripple-a070-stone-steps-cutedge-v2');

  return [surfaceMaterial, cutEdgeMaterial];
}

function sNav(
  stN: number,
  run: number,
  cHW: number,
  oHW: number,
  pierExt: number,
  rise: number,
  ret: boolean,
  tag: string,
) {
  const z0 = Number(((stN * run) * 0.5).toFixed(4));
  const topY = +(stN * rise).toFixed(4);
  const cTop = Number((topY + (ret ? 0.036 : 0.068)).toFixed(4));
  const midY = Number(((stN * 0.5) * rise).toFixed(4));
  const midC = Number(((oHW + cHW) * 0.5).toFixed(4));
  const sl: StoneStepsSlab[] = Array.from({ length: stN }, (_, s) => ({
    id: `${tag}-step-${s + 1}`,
    stepIndex: s + 1,
    elevationY: Number(((s + 1) * rise).toFixed(4)),
    minXZ: [-cHW, Number((z0 - (s + 1) * run).toFixed(4))],
    maxXZ: [cHW, +(z0 - s * run).toFixed(4)],
  }));
  const bxA: StoneStepsObstacleBox[] = [
    { id: `${tag}-curb-left`, min: [-(oHW + 0.018), 0, -z0], max: [-cHW, cTop, +(z0 + pierExt).toFixed(4)], tag: 'cheek-curb-left' },
    { id: `${tag}-curb-right`, min: [cHW, 0, -z0], max: [+(oHW + 0.018).toFixed(4), cTop, +(z0 + pierExt).toFixed(4)], tag: 'cheek-curb-right' },
  ];
  if (ret) bxA.push({ id: `${tag}-retracted`, min: [-cHW, 0, -z0], max: [cHW, topY, z0], tag: 'retracted-housing' });
  return {
    anchors: {
      bottomEntry: [0, 0, z0],
      topExit: [0, topY, -z0],
      midLanding: [0, midY, 0],
      curbLeft: [-midC, +(midY + 0.06).toFixed(4), 0],
      curbRight: [midC, +(midY + 0.06).toFixed(4), 0],
    } as Record<StoneStepsAnchorName, Vec3Tuple>,
    proxy: {
      climbable: !ret,
      totalHeightM: topY,
      stepRiseM: rise,
      stepRunM: run,
      climbableRamps: ret
        ? []
        : [
            {
              id: `ramp-${tag}`,
              entryXZ: [0, z0] as const,
              exitXZ: [0, -z0] as const,
              bottomY: 0,
              topY,
              clearWidthM: +(cHW * 2).toFixed(4),
              slopeDeg: Number(((Math.atan2(topY, stN * run) * 180) / Math.PI).toFixed(2)),
              polygonXZ: [
                [-cHW, z0],
                [cHW, z0],
                [cHW, -z0],
                [-cHW, -z0],
              ] as const,
            },
          ],
      stepSlabs: sl,
      obstacleBoxes: bxA,
    } satisfies StoneStepsNavCollisionProxy,
  };
}

function nDat(
  v: StoneStepsVariant,
  st: StoneStepsState,
): { anchors: Record<StoneStepsAnchorName, Vec3Tuple>; proxy: StoneStepsNavCollisionProxy } {
  const ret = st === 'shortcut-retracted';
  const rise = Number((STEP_RISE * (ret ? RETRACT_Y : 1)).toFixed(4));
  if (v === 'straight-flight-6') return sNav(6, 0.34, 0.72, 0.90, 0.14, rise, ret, 'straight-6');
  if (v === 'wide-plaza-steps-4') return sNav(4, 0.38, 1.08, 1.30, 0.16, rise, ret, 'plaza-4');

  const lY = +(3 * rise).toFixed(4);
  const topY = +(6 * rise).toFixed(4);
  const cTop = Number((topY + (ret ? 0.036 : 0.068)).toFixed(4));
  const sl: StoneStepsSlab[] = [
    ...Array.from({ length: 3 }, (_, s) => ({
      id: `lower-step-${s + 1}`,
      stepIndex: s + 1,
      elevationY: Number(((s + 1) * rise).toFixed(4)),
      minXZ: [-0.92, Number((1.38 - (s + 1) * 0.34).toFixed(4))] as const,
      maxXZ: [0.20, +(1.38 - s * 0.34).toFixed(4)] as const,
    })),
    { id: 'corner-landing-slab', stepIndex: 3, elevationY: lY, minXZ: [-0.92, -0.92], maxXZ: [0.36, 0.36] },
    ...Array.from({ length: 3 }, (_, s) => ({
      id: `upper-step-${s + 4}`,
      stepIndex: s + 4,
      elevationY: Number(((s + 4) * rise).toFixed(4)),
      minXZ: [+(0.36 + s * 0.34).toFixed(4), -0.92] as const,
      maxXZ: [Number((0.36 + (s + 1) * 0.34).toFixed(4)), 0.20] as const,
    })),
  ];
  const bxA: StoneStepsObstacleBox[] = [
    { id: 'lower-curb-left', min: [-1.08, 0, -1.08], max: [-0.92, +(lY + 0.068).toFixed(4), 1.38], tag: 'cheek-curb-left' },
    { id: 'lower-curb-right', min: [0.20, 0, 0.20], max: [0.36, +(lY + 0.096).toFixed(4), 1.38], tag: 'cheek-curb-right' },
    { id: 'upper-curb-outer', min: [-0.92, 0, -1.08], max: [1.38, cTop, -0.92], tag: 'corner-curb' },
    { id: 'upper-curb-inner', min: [0.36, 0, 0.20], max: [1.38, cTop, 0.36], tag: 'cheek-curb-right' },
  ];
  if (ret) bxA.push({ id: 'retracted-corner', min: [-1.08, 0, -1.08], max: [1.38, topY, 1.38], tag: 'retracted-housing' });
  const slp = Number(((Math.atan2(lY, 1.02) * 180) / Math.PI).toFixed(2));
  return {
    anchors: {
      bottomEntry: [-0.36, 0, 1.38],
      topExit: [1.38, topY, -0.36],
      midLanding: [-0.36, lY, -0.36],
      curbLeft: [-1.0, +(lY + 0.06).toFixed(4), 0.15],
      curbRight: [0.28, +(lY + 0.08).toFixed(4), 0.28],
    },
    proxy: {
      climbable: !ret,
      totalHeightM: topY,
      stepRiseM: rise,
      stepRunM: 0.34,
      climbableRamps: ret
        ? []
        : [
            {
              id: 'ramp-corner-lower',
              entryXZ: [-0.36, 1.38],
              exitXZ: [-0.36, 0.36],
              bottomY: 0,
              topY: lY,
              clearWidthM: 1.12,
              slopeDeg: slp,
              polygonXZ: [
                [-0.92, 1.38],
                [0.20, 1.38],
                [0.20, 0.36],
                [-0.92, 0.36],
              ],
            },
            {
              id: 'ramp-corner-upper',
              entryXZ: [0.36, -0.36],
              exitXZ: [1.38, -0.36],
              bottomY: lY,
              topY,
              clearWidthM: 1.12,
              slopeDeg: slp,
              polygonXZ: [
                [0.36, -0.92],
                [1.38, -0.92],
                [1.38, 0.20],
                [0.36, 0.20],
              ],
            },
          ],
      stepSlabs: sl,
      obstacleBoxes: bxA,
    },
  };
}

export class StoneStepsModule {
  public readonly root: THREE.Group;
  public readonly mesh: THREE.Mesh;
  public readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private variant: StoneStepsVariant;
  private theme: IslandId;
  private state: StoneStepsState;
  private meta: Omit<StepsBuildResult, 'geometry'>;
  private dp = false;

  public constructor(opts: StoneStepsOptions = {}) {
    this.variant = opts.variant ?? 'straight-flight-6';
    this.theme = opts.theme ?? 'morning-moss';
    this.state = opts.state ?? 'standard';
    this.materials = createStoneStepsMaterials(this.state);
    const bt = buildStoneStepsGeometry(this.variant, this.theme, this.state);
    this.meta = bt;
    this.mesh = new THREE.Mesh(bt.geometry, [this.materials[0], this.materials[1]]);
    this.mesh.name = `stone-steps-mesh-${this.variant}`;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.root = new THREE.Group();
    this.root.name = `A070-E06-stone-steps-${this.variant}`;
    this.root.add(this.mesh);
  }

  private rebuild(): void {
    if (this.dp) return;
    const prev = this.mesh.geometry;
    const bt = buildStoneStepsGeometry(this.variant, this.theme, this.state);
    this.mesh.geometry = bt.geometry;
    this.mesh.name = `stone-steps-mesh-${this.variant}`;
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

  public setState(st: StoneStepsState): void {
    this.materials[0].roughness = st === 'moss-crevice' ? 0.86 : 0.83;
    if (this.state !== st) {
      this.state = st;
      this.rebuild();
    }
  }

  public getState(): StoneStepsState {
    return this.state;
  }

  public setVariant(v: StoneStepsVariant): void {
    if (this.variant !== v) {
      this.variant = v;
      this.root.name = `A070-E06-stone-steps-${v}`;
      this.rebuild();
    }
  }

  public getVariant(): StoneStepsVariant {
    return this.variant;
  }

  public getAnchors(): Readonly<Record<StoneStepsAnchorName, Vec3Tuple>> {
    return nDat(this.variant, this.state).anchors;
  }

  public getAnchorWorldPosition(name: StoneStepsAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name];
    target.set(a[0], a[1], a[2]);
    this.root.updateWorldMatrix(true, false);
    return target.applyMatrix4(this.root.matrixWorld);
  }

  public getNavCollisionProxy(): Readonly<StoneStepsNavCollisionProxy> {
    return nDat(this.variant, this.state).proxy;
  }

  public getBudgetStats(): StoneStepsBudgetStats {
    const { surfaceTriangles, cutEdgeTriangles, degenerateTriangles, flippedTriangles, minY, maxY } = this.meta;
    const triangles = surfaceTriangles + cutEdgeTriangles;
    const pos = this.mesh.geometry.getAttribute('position');
    return {
      assetId: 'A070',
      code: 'E06',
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
        triangles >= 340 &&
        triangles <= 680 &&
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

export const createStoneSteps = (options?: StoneStepsOptions): StoneStepsModule => new StoneStepsModule(options);

export function createStoneStepsBatch(
  placements: readonly StoneStepsPlacement[],
  opts: StoneStepsBatchOptions = {},
): StoneStepsBatch {
  const variant = opts.variant ?? 'straight-flight-6';
  let theme = opts.theme ?? 'morning-moss';
  let state = opts.state ?? 'standard';
  const cnt = Math.max(1, placements.length);
  const materials = createStoneStepsMaterials(state);
  let bt = buildStoneStepsGeometry(variant, theme, state);
  const instancedMesh = new THREE.InstancedMesh(bt.geometry, [materials[0], materials[1]], cnt);
  instancedMesh.name = `A070-E06-stone-steps-batch-${variant}-${cnt}`;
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
  root.name = 'A070-E06-stone-steps-batch-root';
  root.add(instancedMesh);
  let dp = false;
  const rf = (): void => {
    const prev = instancedMesh.geometry;
    bt = buildStoneStepsGeometry(variant, theme, state);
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
        rf();
      }
    },
    getTheme: () => theme,
    setState(st: StoneStepsState): void {
      if (!dp && state !== st) {
        state = st;
        materials[0].roughness = st === 'moss-crevice' ? 0.86 : 0.83;
        rf();
      }
    },
    getState: () => state,
    getBudgetStats(): StoneStepsBatchBudgetStats {
      const tris = bt.surfaceTriangles + bt.cutEdgeTriangles;
      return {
        assetId: 'A070',
        code: 'E06',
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
