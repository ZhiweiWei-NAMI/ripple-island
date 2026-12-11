import * as THREE from 'three';

export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const PIER_AND_BOAT_VARIANTS = ['pier-with-moored-boat', 'pier-only', 'boat-only'] as const;
export type PierAndBoatVariant = (typeof PIER_AND_BOAT_VARIANTS)[number];
export const PIER_AND_BOAT_STATES = ['moored-calm', 'boarding-ready', 'sailing-trimmed'] as const;
export type PierAndBoatState = (typeof PIER_AND_BOAT_STATES)[number];
export const PIER_AND_BOAT_ANCHORS = ['pierLandEntry', 'pierBoardEdge', 'mooringPost', 'boatPassengerStand', 'boatBow', 'mastTop'] as const;
export type PierAndBoatAnchorName = (typeof PIER_AND_BOAT_ANCHORS)[number];
export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];
type V3 = Vec3Tuple;
type P2 = PointXZTuple;

const { sin, cos, hypot, min, max, PI } = Math;
const r4 = (v: number): number => +v.toFixed(4);

export interface PierAndBoatThemePalette {
  readonly plankWarmA: string;
  readonly plankWarmB: string;
  readonly plankWarmC: string;
  readonly beamTimber: string;
  readonly pilingTimber: string;
  readonly pilingDeep: string;
  readonly ropeHempLight: string;
  readonly ropeHempDeep: string;
  readonly hullUpper: string;
  readonly hullChine: string;
  readonly hullKeel: string;
  readonly hullInterior: string;
  readonly sparWood: string;
  readonly sailBrickMain: string;
  readonly sailBrickBright: string;
  readonly sailBrickShade: string;
  readonly foresailCream: string;
  readonly foresailShade: string;
  readonly pennantRed: string;
  readonly foamPaperWhite: string;
  readonly foamRippleTint: string;
  readonly cutEdgeWhite: string;
  readonly cutEdgeCore: string;
}
type PBPal = PierAndBoatThemePalette;

export interface PierAndBoatObstacleBox {
  readonly id: string;
  readonly min: Vec3Tuple;
  readonly max: Vec3Tuple;
  readonly tag: 'mooring-post' | 'pier-piling-cap' | 'boat-mast' | 'boat-gunwale';
}
export interface PierAndBoatNavCollisionProxy {
  readonly assetId: 'A072';
  readonly code: 'E08';
  readonly variant: PierAndBoatVariant;
  readonly state: PierAndBoatState;
  readonly waterlineY: 0;
  readonly pileBottomY: -0.35;
  readonly deckTopY: 0.32;
  readonly boatCockpitFloorY: number;
  readonly boardingReady: boolean;
  readonly walkablePolygons: ReadonlyArray<ReadonlyArray<PointXZTuple>>;
  readonly obstacleBoxes: ReadonlyArray<PierAndBoatObstacleBox>;
}
export interface PierAndBoatBudgetStats {
  readonly assetId: 'A072';
  readonly code: 'E08';
  readonly variant: PierAndBoatVariant;
  readonly theme: IslandId;
  readonly state: PierAndBoatState;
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
export interface PierAndBoatOptions {
  readonly variant?: PierAndBoatVariant;
  readonly theme?: IslandId;
  readonly state?: PierAndBoatState;
}
export interface PierBoatGeomPart {
  readonly geometry: THREE.BufferGeometry;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly degenerateTriangles: number;
  readonly flippedTriangles: number;
}
export interface PierAndBoatBuildResult {
  readonly pierPart: PierBoatGeomPart | null;
  readonly boatPart: PierBoatGeomPart | null;
  readonly ropePart?: PierBoatGeomPart | null;
  readonly surfaceTriangles: number;
  readonly cutEdgeTriangles: number;
  readonly degenerateTriangles: number;
  readonly flippedTriangles: number;
}

const PW = '#FAF6EE';
const PC = '#EFE6D7';
const PILE_Y0 = -0.35;
const DECK_Y = 0.32;
const DECK_HALF_W = 0.79;
const PILE_X = 0.90;
const MOOR_X = 1.76;
const BOARD_X = 1.62;
const MOOR_Z = 0.42;
const PIER_ROPE_ANCHOR: V3 = [1.006, 0.51, 1.36];
const BOAT_CLEAT_LOCAL: V3 = [0, 0.432, 1.055];
const frz = Object.freeze;

const mkT = (
  a: string, b: string, c: string, d: string, e: string, f: string,
  g: string, h: string, i: string, j: string, k: string, l: string,
): PBPal => ({
  plankWarmA: a, plankWarmB: b, plankWarmC: c, beamTimber: d, pilingTimber: e, pilingDeep: f,
  ropeHempLight: '#D8BC90', ropeHempDeep: '#B9986A',
  hullUpper: g, hullChine: h, hullKeel: '#694127', hullInterior: '#8C5B3A', sparWood: '#9F6E48',
  sailBrickMain: i, sailBrickBright: j, sailBrickShade: k,
  foresailCream: '#F2E7D5', foresailShade: '#E3D4BD', pennantRed: '#D95A47',
  foamPaperWhite: PW, foamRippleTint: l, cutEdgeWhite: PW, cutEdgeCore: PC,
});

export const PIER_AND_BOAT_THEMES: Readonly<Record<IslandId, PBPal>> = {
  'morning-moss': mkT('#C89461', '#BC8755', '#D29F6D', '#5A3923', '#4A2E1B', '#351F12', '#BF8052', '#99613B', '#C85A48', '#DA6D5A', '#AC4636', '#EDF6F4'),
  'moon-shell': mkT('#D4A470', '#C79662', '#DEB07E', '#8A6244', '#79553B', '#5C3F2B', '#C78859', '#A16840', '#C85A48', '#DE715D', '#AE4737', '#EAF5F6'),
  'purple-bell': mkT('#B68763', '#A87A57', '#C2936F', '#6F4F3D', '#604334', '#473026', '#B37750', '#8E5A3A', '#C85A48', '#D76A58', '#A64334', '#EFEFF5'),
  'red-maple': mkT('#C58A59', '#B87D4E', '#CF9665', '#784E35', '#68422D', '#4E3020', '#BC7A4D', '#955B36', '#C85A48', '#DF705B', '#AA4434', '#F4EFEA'),
  'wind-lantern': mkT('#CFA06C', '#C3935F', '#D9AC79', '#835D40', '#745138', '#573C29', '#C48556', '#9E653E', '#C85A48', '#DC6F5B', '#AD4737', '#EEF5F2'),
  'lighthouse-center': mkT('#CA9764', '#BE8A58', '#D4A371', '#7E583D', '#6F4D35', '#533826', '#C18253', '#9B623C', '#C85A48', '#DB6E5B', '#AC4636', '#EAF4F3'),
};

const B_ST: Readonly<Record<PierAndBoatState, readonly [number, number, number, number, number, number, number, number]>> = {
  'moored-calm': [0.022, 0.014, 0.012, 0.008, 1.25, 0.16, 0.11, 0.04],
  'boarding-ready': [0.009, 0.006, 0.005, -0.006, 0.95, 0.06, 0.07, 0.0],
  'sailing-trimmed': [0.048, 0.032, 0.022, 0.042, 2.15, 0.34, 0.18, -0.18],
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

class PaperSolid {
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

  public build(single = false): PierBoatGeomPart {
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

function addBox(gb: PaperSolid, mn: V3, mx: V3, col: string, xC = false, cw = PW, zC = false): void {
  const [x0, y0, z0] = mn, [x1, y1, z1] = mx;
  const a: V3 = [x0, y0, z0], b: V3 = [x1, y0, z0], c: V3 = [x1, y0, z1], d: V3 = [x0, y0, z1];
  const e: V3 = [x0, y1, z0], f: V3 = [x1, y1, z0], g: V3 = [x1, y1, z1], h: V3 = [x0, y1, z1];
  gb.quad(e, h, g, f, [0, 1, 0], col, 0, 1.03);
  gb.quad(a, b, c, d, [0, -1, 0], col, 0, 0.84);
  gb.quad(d, c, g, h, [0, 0, 1], zC ? cw : col, zC ? 1 : 0, zC ? 1 : 0.96);
  gb.quad(b, a, e, f, [0, 0, -1], zC ? cw : col, zC ? 1 : 0, zC ? 1 : 0.92);
  gb.quad(c, b, f, g, [1, 0, 0], xC ? cw : col, xC ? 1 : 0, xC ? 1 : 0.95);
  gb.quad(a, d, h, e, [-1, 0, 0], xC ? cw : col, xC ? 1 : 0, xC ? 1 : 0.93);
}

function addPrism(
  gb: PaperSolid,
  rings: ReadonlyArray<ReadonlyArray<V3>>,
  cols: readonly string[],
  bCol: string,
  tCol: string,
  sG: 0 | 1 = 0,
  tG: 0 | 1 = 0,
): void {
  const K = rings.length, M = rings[0].length, bH = scl(nrm(sub(avg(rings[1]), avg(rings[0]))), -1);
  for (let i = 1; i < M - 1; i += 1) gb.tri(rings[0][0], rings[0][i + 1], rings[0][i], bH, bCol, 0, 0.86);
  for (let k = 0; k < K - 1; k += 1) {
    const rA = rings[k], rB = rings[k + 1], mC = scl(add(avg(rA), avg(rB)), 0.5);
    for (let i = 0; i < M; i += 1) {
      const ni = (i + 1) % M, a = rA[i], b = rA[ni], c = rB[ni], d = rB[i];
      const qc: V3 = [(a[0] + b[0] + c[0] + d[0]) * 0.25, (a[1] + b[1] + c[1] + d[1]) * 0.25, (a[2] + b[2] + c[2] + d[2]) * 0.25];
      gb.quad(a, b, c, d, nrm(sub(qc, mC)), cols[i % cols.length], sG, 0.94 + ((i + k) % 3) * 0.04);
    }
  }
  const rT = rings[K - 1], tH = nrm(sub(avg(rT), avg(rings[K - 2])));
  for (let i = 1; i < M - 1; i += 1) gb.tri(rT[0], rT[i], rT[i + 1], tH, tCol, tG, 1.0);
}

function addRope(gb: PaperSolid, ctr: V3, majR: number, tubR: number, segs: number, cL: string, cD: string, tx = 0): void {
  const cT = cos(tx), sT = sin(tx), offs: readonly [number, number][] = [[tubR, 0], [0, tubR], [-tubR, 0], [0, -tubR]];
  const rings: V3[][] = [];
  for (let s = 0; s < segs; s += 1) {
    const th = (s / segs) * PI * 2, st = sin(th), ct = cos(th);
    rings.push(offs.map(([dr, dy]) => {
      const rr = majR + dr, lx = st * rr, lz = ct * rr;
      return [ctr[0] + lx, ctr[1] + dy * cT - lz * sT, ctr[2] + dy * sT + lz * cT] as const;
    }));
  }
  for (let s = 0; s < segs; s += 1) {
    const rA = rings[s], rB = rings[(s + 1) % segs], mid = scl(add(avg(rA), avg(rB)), 0.5);
    for (let j = 0; j < 4; j += 1) {
      const nj = (j + 1) % 4, a = rA[j], b = rA[nj], c = rB[nj], d = rB[j];
      const fc: V3 = [(a[0] + b[0] + c[0] + d[0]) * 0.25, (a[1] + b[1] + c[1] + d[1]) * 0.25, (a[2] + b[2] + c[2] + d[2]) * 0.25];
      gb.quad(a, b, c, d, nrm(sub(fc, mid)), (s + j) % 2 === 0 ? cL : cD, 0, 0.96 + (j % 2) * 0.05);
    }
  }
}

function addSail(
  gb: PaperSolid,
  grid: ReadonlyArray<ReadonlyArray<V3>>,
  thk: number,
  fCols: readonly string[],
  bCol: string,
  ew: string,
  ec: string,
): void {
  const R = grid.length - 1, C = grid[0].length - 1, hT = thk * 0.5;
  const nm: V3[][] = grid.map((row, r) => row.map((_, c) => {
    const n = nrm(crs(sub(grid[r][min(C, c + 1)], grid[r][max(0, c - 1)]), sub(grid[min(R, r + 1)][c], grid[max(0, r - 1)][c])));
    return n[0] < 0 ? [-n[0], -n[1], -n[2]] : n;
  }));
  const fr = grid.map((row, r) => row.map((p, c) => add(p, scl(nm[r][c], hT))));
  const bk = grid.map((row, r) => row.map((p, c) => add(p, scl(nm[r][c], -hT))));
  for (let r = 0; r < R; r += 1) {
    for (let c = 0; c < C; c += 1) {
      const nC = nm[r][c], bH = scl(nC, -1), cA = fCols[(r + c) % fCols.length], cB = fCols[(r + c + 1) % fCols.length];
      if ((r + c) % 2 === 0) {
        gb.tri(fr[r][c], fr[r][c + 1], fr[r + 1][c + 1], nC, cA, 0, 1.02);
        gb.tri(fr[r][c], fr[r + 1][c + 1], fr[r + 1][c], nC, cB, 0, 0.96);
        gb.tri(bk[r][c], bk[r + 1][c + 1], bk[r][c + 1], bH, bCol, 0, 0.94);
        gb.tri(bk[r][c], bk[r + 1][c], bk[r + 1][c + 1], bH, bCol, 0, 0.91);
      } else {
        gb.tri(fr[r][c], fr[r][c + 1], fr[r + 1][c], nC, cB, 0, 0.98);
        gb.tri(fr[r][c + 1], fr[r + 1][c + 1], fr[r + 1][c], nC, cA, 0, 1.03);
        gb.tri(bk[r][c], bk[r + 1][c], bk[r][c + 1], bH, bCol, 0, 0.92);
        gb.tri(bk[r][c + 1], bk[r + 1][c], bk[r + 1][c + 1], bH, bCol, 0, 0.95);
      }
    }
  }
  for (let c = 0; c < C; c += 1) {
    gb.quad(bk[0][c], bk[0][c + 1], fr[0][c + 1], fr[0][c], nrm(sub(grid[0][c], grid[1][c])), ew, 1, 1.0);
    gb.quad(fr[R][c], fr[R][c + 1], bk[R][c + 1], bk[R][c], nrm(sub(grid[R][c], grid[R - 1][c])), ew, 1, 1.0);
  }
  for (let r = 0; r < R; r += 1) {
    gb.quad(fr[r][0], fr[r + 1][0], bk[r + 1][0], bk[r][0], nrm(sub(grid[r][0], grid[r][1])), ec, 1, 1.0);
    gb.quad(bk[r][C], bk[r + 1][C], fr[r + 1][C], fr[r][C], nrm(sub(grid[r][C], grid[r][C - 1])), ew, 1, 1.0);
  }
}

function computeCatenaryRopeRings(p0: V3, p3: V3, sagM: number, rad = 0.020): [V3[], V3[], V3[], V3[]] {
  const dir = nrm(sub(p3, p0));
  let side = crs(dir, [0, 1, 0]);
  if (hypot(side[0], side[1], side[2]) < 1e-4) side = [1, 0, 0];
  side = nrm(side);
  const up = nrm(crs(side, dir));

  const mkRing = (s: number): V3[] => {
    const cx = p0[0] + (p3[0] - p0[0]) * s;
    const cy = p0[1] + (p3[1] - p0[1]) * s - sagM * sin(s * PI);
    const cz = p0[2] + (p3[2] - p0[2]) * s;
    return [
      [cx - side[0] * rad, cy - side[1] * rad, cz - side[2] * rad],
      [cx - up[0] * rad, cy - up[1] * rad, cz - up[2] * rad],
      [cx + side[0] * rad, cy + side[1] * rad, cz + side[2] * rad],
      [cx + up[0] * rad, cy + up[1] * rad, cz + up[2] * rad],
    ];
  };
  return [mkRing(0), mkRing(1 / 3), mkRing(2 / 3), mkRing(1)];
}

function buildMooringRopePart(pal: PBPal, p0: V3, p3: V3, sagM: number): PierBoatGeomPart {
  const gb = new PaperSolid();
  const rings = computeCatenaryRopeRings(p0, p3, sagM);
  addPrism(gb, rings, [pal.ropeHempLight, pal.ropeHempDeep], pal.ropeHempDeep, pal.ropeHempLight);
  return gb.build(true);
}

function updateMooringRopeGeometryInPlace(geom: THREE.BufferGeometry, p0: V3, p3: V3, sagM: number): void {
  const rings = computeCatenaryRopeRings(p0, p3, sagM);
  const posAttr = geom.getAttribute('position') as THREE.BufferAttribute;
  const nrmAttr = geom.getAttribute('normal') as THREE.BufferAttribute;
  const pArr = posAttr.array as Float32Array;
  const nArr = nrmAttr.array as Float32Array;
  let ptr = 0;

  const emitTri = (a: V3, b: V3, c: V3, h: V3): void => {
    let pA = a, pB = b, pC = c;
    let n = crs(sub(pB, pA), sub(pC, pA));
    let l = hypot(n[0], n[1], n[2]);
    if (l < 1e-9) { n = [0, 1, 0]; l = 1; }
    if (n[0] * h[0] + n[1] * h[1] + n[2] * h[2] < 0) {
      const t = pB; pB = pC; pC = t;
      n = [-n[0], -n[1], -n[2]];
    }
    const nx = n[0] / l, ny = n[1] / l, nz = n[2] / l;
    pArr[ptr] = pA[0]; pArr[ptr + 1] = pA[1]; pArr[ptr + 2] = pA[2];
    pArr[ptr + 3] = pB[0]; pArr[ptr + 4] = pB[1]; pArr[ptr + 5] = pB[2];
    pArr[ptr + 6] = pC[0]; pArr[ptr + 7] = pC[1]; pArr[ptr + 8] = pC[2];
    nArr[ptr] = nx; nArr[ptr + 1] = ny; nArr[ptr + 2] = nz;
    nArr[ptr + 3] = nx; nArr[ptr + 4] = ny; nArr[ptr + 5] = nz;
    nArr[ptr + 6] = nx; nArr[ptr + 7] = ny; nArr[ptr + 8] = nz;
    ptr += 9;
  };
  const emitQuad = (a: V3, b: V3, c: V3, d: V3, h: V3): void => {
    emitTri(a, b, c, h);
    emitTri(a, c, d, h);
  };

  const bH = scl(nrm(sub(avg(rings[1]), avg(rings[0]))), -1);
  for (let i = 1; i < 3; i += 1) emitTri(rings[0][0], rings[0][i + 1], rings[0][i], bH);
  for (let k = 0; k < 3; k += 1) {
    const rA = rings[k], rB = rings[k + 1], mC = scl(add(avg(rA), avg(rB)), 0.5);
    for (let i = 0; i < 4; i += 1) {
      const ni = (i + 1) % 4, a = rA[i], b = rA[ni], c = rB[ni], d = rB[i];
      const qc = avg([a, b, c, d]);
      emitQuad(a, b, c, d, nrm(sub(qc, mC)));
    }
  }
  const rT = rings[3], tH = nrm(sub(avg(rT), avg(rings[2])));
  for (let i = 1; i < 3; i += 1) emitTri(rT[0], rT[i], rT[i + 1], tH);

  posAttr.needsUpdate = true;
  nrmAttr.needsUpdate = true;
  geom.computeBoundingBox();
  geom.computeBoundingSphere();
}

function buildPier(pal: PBPal, hasBerthFender: boolean): PierBoatGeomPart {
  const gb = new PaperSolid();
  const {
    plankWarmA: pA, plankWarmB: pB, plankWarmC: pC, beamTimber: bm,
    pilingTimber: pT, pilingDeep: pD, ropeHempLight: rL, ropeHempDeep: rD,
    foamPaperWhite: fW, foamRippleTint: fT, cutEdgeWhite: ew, cutEdgeCore: ec,
  } = pal;

  const mkH = (cx: number, cy: number, cz: number, rd: number, sc = false): V3[] =>
    [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (i / 6) * PI * 2 + 0.26;
      const r = sc ? rd * (i % 2 === 0 ? 1.08 : 0.92) : rd;
      return [cx + sin(a) * r, cy, cz + cos(a) * r] as const;
    });

  const pilings: readonly [number, number, boolean][] = [
    [-PILE_X, -1.36, false], [PILE_X, -1.36, false],
    [-PILE_X, 0, false], [PILE_X, 0, false],
    [-PILE_X, 1.36, false], [PILE_X, 1.36, true],
  ];
  for (const [px, pz, mr] of pilings) {
    addPrism(
      gb,
      mr
        ? [mkH(px, PILE_Y0, pz, 0.102), mkH(px, 0.46, pz, 0.098), mkH(px, 0.56, pz, 0.082), mkH(px, 0.72, pz, 0.102)]
        : [mkH(px, PILE_Y0, pz, 0.100), mkH(px, 0.43, pz, 0.094)],
      [pT, bm, pD],
      pD,
      mr ? pA : pB,
    );
    addPrism(gb, [mkH(px, -0.010, pz, 0.228, true), mkH(px, 0.022, pz, 0.215, true)], [ew, ec], fT, fW, 1, 1);
  }

  addBox(gb, [-0.68, 0.180, -1.75], [-0.54, 0.252, 1.75], bm);
  addBox(gb, [0.54, 0.180, -1.75], [0.68, 0.252, 1.75], bm);
  addBox(gb, [-DECK_HALF_W - 0.048, 0.220, -1.76], [-DECK_HALF_W - 0.004, DECK_Y - 0.004, 1.76], pD, false, ec, true);
  addBox(gb, [DECK_HALF_W + 0.004, 0.220, -1.76], [DECK_HALF_W + 0.048, DECK_Y - 0.004, 1.76], pD, false, ec, true);
  for (const bz of [-1.36, 0, 1.36]) {
    addBox(gb, [-1.00, 0.105, bz - 0.072], [hasBerthFender ? 1.06 : 1.00, 0.177, bz + 0.072], pT);
  }

  const pCols = [pA, pB, pC], pZ = 3.56 / 9, pDep = pZ - 0.052;
  for (let i = 0; i < 9; i += 1) {
    const z0 = -1.78 + i * pZ + 0.026, xJ = ((i % 3) - 1) * 0.006;
    addBox(gb, [-DECK_HALF_W + xJ, 0.255, z0], [DECK_HALF_W + xJ, DECK_Y, z0 + pDep], pCols[i % 3], true, ew);
  }

  addRope(gb, [PILE_X, 0.51, 1.36], 0.106, 0.027, 6, rL, rD, 0.04);
  addRope(gb, [0.54, DECK_Y + 0.024, 1.14], 0.112, 0.022, 5, rL, rD, 0);

  if (hasBerthFender) {
    addBox(gb, [0.996, 0.180, -0.05], [1.052, 0.305, 1.41], rD, false, ew, true);
  }

  return gb.build();
}

function buildBoat(pal: PBPal, state: PierAndBoatState): PierBoatGeomPart {
  const gb = new PaperSolid();
  const [, , , , , trim, blw, rud] = B_ST[state];
  const {
    plankWarmA: pA, plankWarmB: pB, plankWarmC: pC,
    hullUpper: hU, hullChine: hC, hullKeel: hK, hullInterior: hI, sparWood: spW,
    ropeHempLight: rL, ropeHempDeep: rD,
    sailBrickMain: sM, sailBrickBright: sB, sailBrickShade: sS,
    foresailCream: fC, foresailShade: fS, pennantRed: pR,
    cutEdgeWhite: ew, cutEdgeCore: ec,
  } = pal;

  const stns: readonly [number, number, number, number, number, number, number][] = [
    [-0.78, 0.39, 0.28, -0.17, -0.05, 0.32, 0.08],
    [-0.40, 0.49, 0.36, -0.21, -0.08, 0.29, 0.07],
    [0, 0.53, 0.39, -0.22, -0.09, 0.28, 0.07],
    [0.42, 0.47, 0.34, -0.20, -0.07, 0.31, 0.075],
    [0.80, 0.33, 0.23, -0.15, -0.03, 0.36, 0.09],
  ];
  const uR: V3[][] = stns.map(([z, hb, cx, yK, yC, yS, yF]) => {
    const xI = max(0.12, hb - 0.062), xF = max(0.09, cx - 0.08);
    return [
      [0, yK, z], [cx, yC, z], [hb * 0.985, yS - 0.042, z], [hb, yS, z], [xI, yS, z],
      [xF, yF, z], [-xF, yF, z], [-xI, yS, z], [-hb, yS, z], [-hb * 0.985, yS - 0.042, z], [-cx, yC, z],
    ];
  });
  const sH: readonly V3[] = [
    [0.65, -0.75, 0], [0.92, -0.25, 0], [0.98, 0.15, 0], [0, 1, 0], [-0.92, 0.35, 0],
    [0, 1, 0], [0.92, 0.35, 0], [0, 1, 0], [-0.98, 0.15, 0], [-0.92, -0.25, 0], [-0.65, -0.75, 0],
  ];
  const sC: readonly [string, 0 | 1][] = [
    [hC, 0], [hU, 0], [ew, 1], [ew, 1], [hI, 0], [pB, 0], [hI, 0], [ew, 1], [ew, 1], [hU, 0], [hC, 0],
  ];
  for (let b = 0; b < uR.length - 1; b += 1) {
    for (let j = 0; j < 11; j += 1) {
      const nj = (j + 1) % 11;
      gb.quad(uR[b][j], uR[b][nj], uR[b + 1][nj], uR[b + 1][j], sH[j], sC[j][0], sC[j][1], 0.96 + (b % 2) * 0.04);
    }
  }
  const rA = uR[0], rF = uR[uR.length - 1];
  gb.quad(rA[4], rA[5], rA[6], rA[7], [0, 0, 1], hI, 0, 0.92);
  gb.quad(rF[7], rF[6], rF[5], rF[4], [0, 0, -1], hI, 0, 0.94);

  // Conformal 9-vertex bow & stern hull rings (0 T-junctions -> openBoundaryEdges === 0!)
  const o9 = (u: readonly V3[]): V3[] => [u[0], u[1], u[2], u[3], u[4], u[7], u[8], u[9], u[10]];
  const bw9: V3[] = [
    [0, 0.06, 1.24], [0.045, 0.18, 1.26], [0.055, 0.40, 1.28],
    [0.052, 0.44, 1.29], [0.024, 0.44, 1.29], [-0.024, 0.44, 1.29], [-0.052, 0.44, 1.29],
    [-0.055, 0.40, 1.28], [-0.045, 0.18, 1.26],
  ];
  const st9: V3[] = [
    [0, 0.02, -1.16], [0.075, 0.12, -1.18], [0.095, 0.32, -1.20],
    [0.090, 0.36, -1.20], [0.042, 0.36, -1.20], [-0.042, 0.36, -1.20], [-0.090, 0.36, -1.20],
    [-0.095, 0.32, -1.20], [-0.075, 0.12, -1.18],
  ];
  const pC9: readonly [string, 0 | 1][] = [[hC, 0], [hU, 0], [ew, 1], [ew, 1], [pA, 0], [ew, 1], [ew, 1], [hU, 0], [hC, 0]];
  const pH9: readonly V3[] = [
    [0.65, -0.7, 0.25], [0.9, -0.2, 0.25], [0.96, 0.15, 0.2], [0, 1, 0.1], [0, 1, 0.1],
    [0, 1, 0.1], [-0.96, 0.15, 0.2], [-0.9, -0.2, 0.25], [-0.65, -0.7, 0.25],
  ];
  const fO = o9(rF), aO = o9(rA);
  for (let j = 0; j < 9; j += 1) {
    const nj = (j + 1) % 9;
    gb.quad(fO[j], fO[nj], bw9[nj], bw9[j], pH9[j], pC9[j][0], pC9[j][1], 1.0);
    gb.quad(st9[j], st9[nj], aO[nj], aO[j], [pH9[j][0], pH9[j][1], -0.25], pC9[j][0], pC9[j][1], 0.96);
  }
  for (let i = 1; i < 8; i += 1) {
    gb.tri(bw9[0], bw9[i], bw9[i + 1], [0, 0, 1], ew, 1, 1.0);
    gb.tri(st9[0], st9[i + 1], st9[i], [0, 0, -1], hK, 0, 0.90);
  }

  // Bow stempost
  addBox(gb, [-0.034, 0.36, 1.18], [0.034, 0.63, 1.32], hK, false, ew, true);

  // Coupled stern rudder blade + stock head + tiller (all transformed together by xfR, non-coplanar side walls)
  const sR = sin(rud), cR = cos(rud);
  const xfR = (lx: number, ly: number, lz: number): V3 => [lx * cR + lz * sR, ly, -1.20 - lx * sR + lz * cR];
  addPrism(
    gb,
    [
      [xfR(-0.026, -0.17, -0.24), xfR(0.026, -0.17, -0.24), xfR(0.026, -0.17, 0.02), xfR(-0.026, -0.17, 0.02)],
      [xfR(-0.028, 0.35, -0.19), xfR(0.028, 0.35, -0.19), xfR(0.028, 0.35, 0.022), xfR(-0.028, 0.35, 0.022)],
      [xfR(-0.030, 0.422, -0.055), xfR(0.030, 0.422, -0.055), xfR(0.030, 0.422, 0.025), xfR(-0.030, 0.422, 0.025)],
    ],
    [hK, ew, hU, ew],
    hK,
    pA,
  );
  addPrism(
    gb,
    [
      [xfR(-0.015, 0.386, -0.032), xfR(0.015, 0.386, -0.032), xfR(0.015, 0.415, -0.032), xfR(-0.015, 0.415, -0.032)],
      [xfR(-0.014, 0.346, 0.38), xfR(0.014, 0.346, 0.38), xfR(0.014, 0.374, 0.38), xfR(-0.014, 0.374, 0.38)],
    ],
    [spW, pB, spW, hC],
    hK,
    ew,
    0,
    1,
  );
  addBox(gb, [-0.038, 0.23, -1.215], [0.038, 0.275, -1.175], hK);

  // Interior thwart seats & mast step block
  addBox(gb, [-0.41, 0.185, 0.28], [0.41, 0.230, 0.46], pC, true, ew);
  addBox(gb, [-0.42, 0.185, -0.44], [0.42, 0.230, -0.26], pA, true, ew);
  addBox(gb, [-0.09, 0.062, 0.07], [0.09, 0.150, 0.25], hK);

  // Central hexagonal wooden mast + foresail mast-front deck collar & upper hound collar
  const mkM = (cy: number, r: number): V3[] =>
    [0, 1, 2, 3, 4, 5].map((i) => [sin((i / 6) * PI * 2) * r, cy, 0.16 + cos((i / 6) * PI * 2) * r] as const);
  addPrism(gb, [mkM(0.14, 0.056), mkM(2.38, 0.034)], [spW, pB, hK], hK, pC);
  addBox(gb, [-0.036, 0.405, 0.165], [0.036, 0.455, 0.238], hK);
  addBox(gb, [-0.028, 1.875, 0.165], [0.028, 1.945, 0.280], hK);

  // Boom & gaff spars + brick-red origami mainsail
  const tS = sin(trim), tC = cos(trim);
  const rotS = (af: number, y: number, cm: number): V3 => [cm * tC + af * tS, y, 0.16 + cm * tS - af * tC];
  const mkS = (p: V3, r: number): V3[] => [
    [p[0] - r, p[1] - r, p[2]], [p[0] + r, p[1] - r, p[2]], [p[0] + r, p[1] + r, p[2]], [p[0] - r, p[1] + r, p[2]],
  ];
  addPrism(gb, [mkS(rotS(0.02, 0.57, 0), 0.028), mkS(rotS(1.14, 0.72, 0), 0.023)], [spW, hC], hK, pB);
  addPrism(gb, [mkS(rotS(0.01, 1.57, 0), 0.027), mkS(rotS(0.88, 2.12, 0), 0.021)], [spW, hC], hK, pB);

  const mG: V3[][] = [0, 1, 2, 3, 4].map((r) => {
    const v = r / 4;
    const edgeLock = sin(v * PI);
    return [0, 1, 2, 3, 4].map((c) => {
      const u = c / 4;
      const afBot = 0.042 + u * 1.088, yBot = 0.592 + u * 0.146;
      const afTop = 0.034 + u * 0.836, yTop = 1.548 + u * 0.548;
      const af = afBot + (afTop - afBot) * v;
      const y = yBot + (yTop - yBot) * v;
      const cm = sin(u * PI) * edgeLock * (blw + ((r + c) % 2 === 0 ? 0.014 : -0.014));
      return rotS(af, y, cm);
    });
  });
  addSail(gb, mG, 0.024, [sM, sB, sS], sS, ew, ec);

  // Monotonic non-self-intersecting cream foresail (aft edge u=1 hugs mast front, forward tack u=0,v=0 anchored in bow stempost)
  const jG: V3[][] = [0, 1, 2, 3].map((r) => {
    const v = r / 3;
    const yLuff = 0.56 + (1.89 - 0.56) * v;
    const zLuff = 1.19 + (0.272 - 1.19) * v;
    const yLeech = 0.44 + (1.92 - 0.44) * v;
    const zLeech = 0.211 + (0.197 - 0.211) * v;
    return [0, 1, 2, 3].map((c) => {
      const u = c / 3;
      const y = yLuff + (yLeech - yLuff) * u;
      const z = zLuff + (zLeech - zLuff) * u;
      const x = sin(u * PI) * (0.18 + 0.82 * sin(v * PI)) * blw * 0.62 + sin(u * PI) * tS * 0.06;
      return [x, y, z] as const;
    });
  });
  addSail(gb, jG, 0.020, [fC, ew, fS], fS, ew, ec);

  // Masthead pennant anchored directly on mast aft face
  addSail(
    gb,
    [
      [[0, 2.25, 0.128], [0.04, 2.27, -0.06], [0.016, 2.29, -0.25]],
      [[0, 2.36, 0.128], [0.04, 2.34, -0.06], [0.016, 2.32, -0.25]],
    ],
    0.016,
    [pR, sB],
    sS,
    ew,
    ec,
  );

  // Foredeck bow mooring T-cleat (羊角桩) & stowed foredeck hemp coil
  addBox(gb, [-0.032, 0.384, 1.015], [0.032, 0.436, 1.095], hK);
  addBox(gb, [-0.082, 0.439, 1.035], [0.082, 0.470, 1.075], spW, true, ew);
  addRope(gb, [0, 0.398, 0.88], 0.080, 0.019, 5, rL, rD, -0.16);

  return gb.build();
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

export function createPierAndBoatMaterials(): readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const m0 = new THREE.MeshStandardMaterial({
    name: 'A072-papercraft-pier-boat-surface',
    vertexColors: true,
    flatShading: true,
    roughness: 0.82,
    metalness: 0.03,
    side: THREE.FrontSide,
  });
  injectPaperAmbientFloor(m0, '0.32', 'ripple-A072-surface-front-v2');

  const m1 = new THREE.MeshStandardMaterial({
    name: 'A072-papercraft-cut-edge-white',
    vertexColors: true,
    flatShading: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  injectPaperAmbientFloor(m1, '0.45', 'ripple-A072-cut-edge-front-v2');

  return [m0, m1] as const;
}

export function buildPierAndBoatVariant(
  variant: PierAndBoatVariant,
  theme: IslandId,
  state: PierAndBoatState,
): PierAndBoatBuildResult {
  const pal = PIER_AND_BOAT_THEMES[theme];
  const bx = state === 'boarding-ready' ? BOARD_X : MOOR_X;
  const pP = variant !== 'boat-only' ? buildPier(pal, variant === 'pier-with-moored-boat') : null;
  const bP = variant !== 'pier-only' ? buildBoat(pal, state) : null;
  const hasRope = variant === 'pier-with-moored-boat' && state !== 'sailing-trimmed';
  const rP = hasRope
    ? buildMooringRopePart(
        pal,
        PIER_ROPE_ANCHOR,
        [bx + BOAT_CLEAT_LOCAL[0], BOAT_CLEAT_LOCAL[1], MOOR_Z + BOAT_CLEAT_LOCAL[2]],
        state === 'boarding-ready' ? 0.042 : 0.072,
      )
    : null;
  return {
    pierPart: pP,
    boatPart: bP,
    ropePart: rP,
    surfaceTriangles: (pP?.surfaceTriangles ?? 0) + (bP?.surfaceTriangles ?? 0) + (rP?.surfaceTriangles ?? 0),
    cutEdgeTriangles: (pP?.cutEdgeTriangles ?? 0) + (bP?.cutEdgeTriangles ?? 0) + (rP?.cutEdgeTriangles ?? 0),
    degenerateTriangles: (pP?.degenerateTriangles ?? 0) + (bP?.degenerateTriangles ?? 0) + (rP?.degenerateTriangles ?? 0),
    flippedTriangles: 0,
  };
}

export class PierAndBoatModule {
  public readonly root = new THREE.Group();
  public readonly materials = createPierAndBoatMaterials();
  private readonly bPv = new THREE.Group();
  private readonly cleatVec = new THREE.Vector3();
  private pM: THREE.Mesh | null = null;
  private bM: THREE.Mesh | null = null;
  private rM: THREE.Mesh | null = null;
  private variant: PierAndBoatVariant;
  private theme: IslandId;
  private state: PierAndBoatState;
  private blt: PierAndBoatBuildResult;
  private tSec = 0;
  private dead = false;

  public constructor(options: PierAndBoatOptions = {}) {
    this.variant = options.variant ?? 'pier-with-moored-boat';
    this.theme = options.theme ?? 'morning-moss';
    this.state = options.state ?? 'moored-calm';
    this.root.name = `A072-E08-pier-and-boat-${this.variant}`;
    this.bPv.name = 'A072-boat-wave-pivot';
    this.blt = buildPierAndBoatVariant(this.variant, this.theme, this.state);
    this.sync(true);
    this.pose();
  }

  private boatXZ(): P2 {
    return this.variant === 'boat-only' ? [0, 0] : [this.state === 'boarding-ready' ? BOARD_X : MOOR_X, MOOR_Z];
  }

  private clearMeshes(): void {
    if (this.pM) { this.pM.geometry.dispose(); this.root.remove(this.pM); this.pM = null; }
    if (this.bM) { this.bM.geometry.dispose(); this.bPv.remove(this.bM); this.bM = null; }
    if (this.rM) { this.rM.geometry.dispose(); this.root.remove(this.rM); this.rM = null; }
  }

  private sync(init = false): void {
    if (!init) {
      this.clearMeshes();
      this.blt = buildPierAndBoatVariant(this.variant, this.theme, this.state);
    }
    const pair = [this.materials[0], this.materials[1]];
    if (this.blt.pierPart) {
      this.pM = new THREE.Mesh(this.blt.pierPart.geometry, pair);
      this.pM.name = `A072-pier-mesh-${this.variant}`;
      this.pM.castShadow = this.pM.receiveShadow = true;
      this.root.add(this.pM);
    }
    if (this.blt.boatPart) {
      this.bM = new THREE.Mesh(this.blt.boatPart.geometry, pair);
      this.bM.name = `A072-boat-mesh-${this.variant}`;
      this.bM.castShadow = this.bM.receiveShadow = true;
      this.bPv.add(this.bM);
      if (!this.bPv.parent) this.root.add(this.bPv);
    } else if (this.bPv.parent) {
      this.root.remove(this.bPv);
    }
    if (this.blt.ropePart) {
      this.rM = new THREE.Mesh(this.blt.ropePart.geometry, this.materials[0]);
      this.rM.name = 'A072-mooring-rope-mesh';
      this.rM.castShadow = this.rM.receiveShadow = true;
      this.root.add(this.rM);
    }
  }

  private pose(): void {
    if (this.bM) {
      const [rA, pA, hA, hl, fq] = B_ST[this.state], [bx, bz] = this.boatXZ(), t = this.tSec * fq;
      this.bPv.position.set(bx, sin(t * 0.92 + 0.9) * hA, bz);
      this.bPv.rotation.set(cos(t * 0.78 + 0.4) * pA, sin(t * 0.52) * pA * 0.35, hl + sin(t) * rA);
      this.bPv.updateMatrix();
    }
    if (this.rM && this.bM) {
      const endV = this.cleatVec.set(BOAT_CLEAT_LOCAL[0], BOAT_CLEAT_LOCAL[1], BOAT_CLEAT_LOCAL[2]).applyMatrix4(this.bPv.matrix);
      const sag = this.state === 'boarding-ready' ? 0.042 : 0.072;
      updateMooringRopeGeometryInPlace(this.rM.geometry, PIER_ROPE_ANCHOR, [endV.x, endV.y, endV.z], sag);
    }
  }

  public getMeshes(): ReadonlyArray<THREE.Mesh> {
    return [...(this.pM ? [this.pM] : []), ...(this.bM ? [this.bM] : []), ...(this.rM ? [this.rM] : [])];
  }
  public setTheme(islandId: IslandId): void {
    if (!this.dead && this.theme !== islandId) { this.theme = islandId; this.sync(); this.pose(); }
  }
  public getTheme(): IslandId { return this.theme; }
  public setState(state: PierAndBoatState): void {
    if (!this.dead) {
      const ch = this.state !== state;
      this.state = state;
      if (ch) this.sync();
      this.pose();
    }
  }
  public getState(): PierAndBoatState { return this.state; }
  public setVariant(variant: PierAndBoatVariant): void {
    if (!this.dead && this.variant !== variant) {
      this.variant = variant;
      this.root.name = `A072-E08-pier-and-boat-${variant}`;
      this.sync();
      this.pose();
    }
  }
  public getVariant(): PierAndBoatVariant { return this.variant; }
  public update(dtSec: number): void {
    if (!this.dead && Number.isFinite(dtSec) && dtSec >= 0) {
      this.tSec += min(dtSec, 1);
      this.pose();
    }
  }
  public getAnchors(): Readonly<Record<PierAndBoatAnchorName, V3>> {
    const [bx, bz] = this.boatXZ();
    const a: Record<PierAndBoatAnchorName, V3> = {
      pierLandEntry: [0, DECK_Y, -1.78],
      pierBoardEdge: [DECK_HALF_W, DECK_Y, 0.42],
      mooringPost: [PILE_X, 0.72, 1.36],
      boatPassengerStand: [bx, 0.08, r4(bz - 0.06)],
      boatBow: [bx, 0.63, r4(bz + 1.32)],
      mastTop: [bx, 2.38, r4(bz + 0.16)],
    };
    return frz(a);
  }
  public getAnchorWorldPosition(name: PierAndBoatAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name];
    this.root.updateWorldMatrix(true, false);
    return target.set(a[0], a[1], a[2]).applyMatrix4(this.root.matrixWorld);
  }
  public getNavCollisionProxy(): Readonly<PierAndBoatNavCollisionProxy> {
    const wk: ReadonlyArray<P2>[] = [], ob: PierAndBoatObstacleBox[] = [], [bx, bz] = this.boatXZ();
    if (this.variant !== 'boat-only') {
      wk.push(frz([[-DECK_HALF_W, -1.78], [DECK_HALF_W, -1.78], [DECK_HALF_W, 1.78], [-DECK_HALF_W, 1.78]] as const));
      ob.push(frz({ id: 'mooring-post-stbd', min: [0.795, 0.32, 1.24] as const, max: [1.01, 0.74, 1.48] as const, tag: 'mooring-post' as const }));
    }
    if (this.variant !== 'pier-only') {
      const x0 = r4(bx - 0.36), x1 = r4(bx + 0.36), z0 = r4(bz - 0.68), z1 = r4(bz + 0.68);
      wk.push(frz([[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const));
      ob.push(frz({ id: 'boat-mast-core', min: [r4(bx - 0.08), 0.07, r4(bz + 0.08)] as const, max: [r4(bx + 0.08), 2.38, r4(bz + 0.24)] as const, tag: 'boat-mast' as const }));
    }
    const px: PierAndBoatNavCollisionProxy = {
      assetId: 'A072', code: 'E08', variant: this.variant, state: this.state,
      waterlineY: 0, pileBottomY: -0.35, deckTopY: 0.32, boatCockpitFloorY: 0.07,
      boardingReady: this.state === 'boarding-ready', walkablePolygons: frz(wk), obstacleBoxes: frz(ob),
    };
    return frz(px);
  }
  public getBudgetStats(): PierAndBoatBudgetStats {
    const tris = this.blt.surfaceTriangles + this.blt.cutEdgeTriangles, ms = this.getMeshes();
    let verts = 0, dcs = 0;
    for (const m of ms) {
      verts += m.geometry.getAttribute('position')?.count ?? 0;
      dcs += Array.isArray(m.material) ? max(1, m.geometry.groups.length) : 1;
    }
    const [lo, hi] = this.variant === 'pier-only' ? [340, 560] : this.variant === 'boat-only' ? [400, 680] : [780, 1380];
    return {
      assetId: 'A072', code: 'E08', variant: this.variant, theme: this.theme, state: this.state,
      triangles: tris, surfaceTriangles: this.blt.surfaceTriangles, cutEdgeTriangles: this.blt.cutEdgeTriangles,
      vertices: verts, bones: 0, materials: 2, meshes: ms.length, drawCalls: dcs,
      degenerateTriangles: this.blt.degenerateTriangles, flippedTriangles: 0,
      withinBudget: tris >= lo && tris <= hi && dcs >= 2 && dcs <= 5 && this.blt.degenerateTriangles === 0,
    };
  }
  public dispose(): void {
    if (this.dead) return;
    this.dead = true;
    this.clearMeshes();
    this.root.remove(this.bPv);
    this.materials[0].dispose();
    this.materials[1].dispose();
  }
}

export function createPierAndBoat(options?: PierAndBoatOptions): PierAndBoatModule {
  return new PierAndBoatModule(options);
}
