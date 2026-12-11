import * as THREE from 'three';
export const ISLAND_IDS = ['morning-moss', 'moon-shell', 'purple-bell', 'red-maple', 'wind-lantern', 'lighthouse-center'] as const;
export type IslandId = (typeof ISLAND_IDS)[number];
export const DOORWAY_FRAME_VARIANTS = ['arched-stone-portal', 'trapezoid-cliff-portal', 'timber-workshop-frame'] as const;
export type DoorwayFrameVariant = (typeof DOORWAY_FRAME_VARIANTS)[number];
export const DOORWAY_FRAME_STATES = ['open', 'sealed', 'ajar'] as const;
export type DoorwayFrameState = (typeof DOORWAY_FRAME_STATES)[number];
export const DOORWAY_FRAME_ANCHORS = ['thresholdEntry', 'thresholdExit', 'archKeystone', 'jambSconceL', 'jambSconceR'] as const;
export type DoorwayFrameAnchorName = (typeof DOORWAY_FRAME_ANCHORS)[number];
export type Vec3Tuple = readonly [number, number, number];
export type PointXZTuple = readonly [number, number];
export interface DoorwayFrameThemePalette {
  stonePrimary: string; stoneSecondary: string; stoneHighlight: string; stoneShadow: string;
  keystoneAccent: string; timberPrimary: string; timberDark: string;
  sealSlabFace: string; sealRuneAccent: string; cutEdgeLight: string; cutEdgeCore: string;
}
export interface DoorwayObstacleBox {
  id: string; min: Vec3Tuple; max: Vec3Tuple;
  tag: 'jamb-left' | 'jamb-right' | 'portal-seal' | 'door-leaf-ajar';
  blocksMovement: true; blocksLineOfSight: boolean;
}
export interface DoorwayFrameNavCollisionProxy {
  walkable: boolean; passageState: DoorwayFrameState;
  walkablePolygons: ReadonlyArray<ReadonlyArray<PointXZTuple>>;
  obstacleBoxes: ReadonlyArray<DoorwayObstacleBox>;
  clearWidthM: number; clearHeightM: number; thresholdSurfaceHeightM: number;
}
export interface DoorwayBuildResult {
  geometry: THREE.BufferGeometry; surfaceTriangles: number; cutEdgeTriangles: number;
  degenerateTriangles: number; flippedTriangles: number; minY: number; maxY: number;
}
export interface DoorwayFrameBudgetStats extends Omit<DoorwayBuildResult, 'geometry'> {
  assetId: 'A073'; code: 'E09'; variant: DoorwayFrameVariant; theme: IslandId;
  state: DoorwayFrameState; triangles: number; vertices: number;
  bones: 0; materials: 2; meshes: 1; drawCalls: 2; withinBudget: boolean;
}
export interface DoorwayFrameOptions {
  variant?: DoorwayFrameVariant; theme?: IslandId; state?: DoorwayFrameState; includeDoors?: boolean;
}
export type DoorwayFrameBatchOptions = DoorwayFrameOptions;
export interface DoorwayFramePlacement { x: number; z: number; y?: number; yawRad?: number; scale?: number; }
export interface DoorwayFrameBatchBudgetStats {
  assetId: 'A073'; code: 'E09'; variant: DoorwayFrameVariant; theme: IslandId; state: DoorwayFrameState;
  instanceCount: number; trianglesPerInstance: number; totalRenderedTriangles: number;
  bones: 0; materials: 2; instancedMeshes: 1; drawCalls: 2;
}
export interface DoorwayFrameBatch {
  readonly root: THREE.Group; readonly instancedMesh: THREE.InstancedMesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  setTheme(islandId: IslandId): void; getTheme(): IslandId;
  setState(state: DoorwayFrameState): void; getState(): DoorwayFrameState;
  getBudgetStats(): DoorwayFrameBatchBudgetStats; dispose(): void;
}
const HW = 0.80, SY = 0.05, HY = 2.20, PW = '#FAF6EE', PC = '#EFE8DA';
const mkT = (
  stonePrimary: string, stoneSecondary: string, stoneHighlight: string, stoneShadow: string,
  keystoneAccent: string, timberPrimary: string, timberDark: string, sealSlabFace: string, sealRuneAccent: string
): Readonly<DoorwayFrameThemePalette> => ({
  stonePrimary, stoneSecondary, stoneHighlight, stoneShadow, keystoneAccent,
  timberPrimary, timberDark, sealSlabFace, sealRuneAccent, cutEdgeLight: PW, cutEdgeCore: PC,
});
export const DOORWAY_FRAME_THEMES: Readonly<Record<IslandId, Readonly<DoorwayFrameThemePalette>>> = {
  'purple-bell': mkT('#7D688C', '#917CA1', '#A793B7', '#544362', '#B7A2C8', '#7F5C47', '#5A3F31', '#675377', '#E5C675'),
  'morning-moss': mkT('#A59C88', '#B8AF9B', '#CCC3AE', '#736C5D', '#8BB37E', '#8C6747', '#614630', '#87806F', '#7AB579'),
  'moon-shell': mkT('#D8BC84', '#E6CC98', '#F2DDAF', '#9B7D4E', '#74BAC8', '#9D734C', '#6F4E33', '#B99C6B', '#6EC4D2'),
  'red-maple': mkT('#B96550', '#CC7963', '#DE917B', '#7B3C30', '#E08B58', '#874B36', '#5D3123', '#964E3E', '#F0B365'),
  'wind-lantern': mkT('#DECAA3', '#EAD8B6', '#F4E6CA', '#9C8868', '#E8B85F', '#9D7149', '#6E4D31', '#BEAA86', '#F0C56D'),
  'lighthouse-center': mkT('#D2BC93', '#E1CEAA', '#EFE0C2', '#477886', '#63A1B0', '#8F6A48', '#624730', '#5A8592', '#F2CE74'),
};
const BUDGETS: Record<DoorwayFrameVariant, readonly [number, number]> = {
  'arched-stone-portal': [380, 620], 'trapezoid-cliff-portal': [310, 480], 'timber-workshop-frame': [240, 420],
};
interface Bucket { p: number[]; n: number[]; c: number[]; u: number[]; }
type Quad4 = readonly [Vec3Tuple, Vec3Tuple, Vec3Tuple, Vec3Tuple];
type CutMode = 'none' | 'top' | 'front-back';
const qZ = (x0: number, x1: number, y: number, zF: number, zB = -zF): Quad4 => [[x0, y, zF], [x1, y, zF], [x1, y, zB], [x0, y, zB]];
class PaperMesh {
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
    let co = this.cm.get(hex);
    if (!co) { co = new THREE.Color(hex); this.cm.set(hex, co); }
    const cr = Math.min(1, co.r * gn), cg = Math.min(1, co.g * gn), cb = Math.min(1, co.b * gn);
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), buc = this.bk[grp];
    for (const v of [p0, p1, p2]) {
      buc.p.push(v[0], v[1], v[2]); buc.n.push(nx, ny, nz); buc.c.push(cr, cg, cb);
      buc.u.push((ay >= ax && ay >= az ? v[0] : ax >= az ? v[2] : v[0]) * 0.45 + 0.5, (ay >= ax && ay >= az ? v[2] : v[1]) * 0.45 + 0.5);
    }
  }
  quad(a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, d: Vec3Tuple, h: Vec3Tuple, hex: string, grp: 0 | 1, gn = 1): void {
    this.tri(a, b, c, h, hex, grp, gn); this.tri(a, c, d, h, hex, grp, gn);
  }
  bevel(f: Quad4, n: Vec3Tuple, hex: string, mM: number, pM: number, gn = 1): void {
    const [q0, q1, q2, q3] = f;
    const cx = (q0[0] + q1[0] + q2[0] + q3[0]) * 0.25, cy = (q0[1] + q1[1] + q2[1] + q3[1]) * 0.25, cz = (q0[2] + q1[2] + q2[2] + q3[2]) * 0.25;
    const eH = Math.hypot(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]) || 0.1, eV = Math.hypot(q3[0] - q0[0], q3[1] - q0[1], q3[2] - q0[2]) || 0.1;
    const u0 = (1 - Math.max(0.58, 1 - (2 * mM) / eH)) * 0.5, v0 = (1 - Math.max(0.58, 1 - (2 * mM) / eV)) * 0.5;
    const bl = (u: number, v: number): Vec3Tuple => {
      const a0 = (1 - u) * (1 - v), a1 = u * (1 - v), a2 = u * v, a3 = (1 - u) * v;
      return [q0[0] * a0 + q1[0] * a1 + q2[0] * a2 + q3[0] * a3 + n[0] * pM, q0[1] * a0 + q1[1] * a1 + q2[1] * a2 + q3[1] * a3 + n[1] * pM, q0[2] * a0 + q1[2] * a1 + q2[2] * a2 + q3[2] * a3 + n[2] * pM];
    };
    const inn: Quad4 = [bl(u0, v0), bl(1 - u0, v0), bl(1 - u0, 1 - v0), bl(u0, 1 - v0)];
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4, ex = (f[i][0] + f[j][0]) * 0.5 - cx, ey = (f[i][1] + f[j][1]) * 0.5 - cy, ez = (f[i][2] + f[j][2]) * 0.5 - cz, el = Math.hypot(ex, ey, ez) || 1;
      this.quad(f[i], f[j], inn[j], inn[i], [n[0] + (ex / el) * 0.45, n[1] + (ey / el) * 0.45, n[2] + (ez / el) * 0.45], i === 2 || i === 1 ? PW : PC, 1, i === 2 ? 1.02 : 0.97);
    }
    this.quad(inn[0], inn[1], inn[2], inn[3], n, hex, 0, gn);
  }
  hexa(bot: Quad4, top: Quad4, mH: string, sH: string, tH: string, md: CutMode = 'front-back', mM = 0.022, pM = 0.014, gn = 1): void {
    let cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < 4; i += 1) { cx += bot[i][0] + top[i][0]; cy += bot[i][1] + top[i][1]; cz += bot[i][2] + top[i][2]; }
    cx *= 0.125; cy *= 0.125; cz *= 0.125;
    const fN = (f: Quad4): Vec3Tuple => {
      const mx = (f[0][0] + f[1][0] + f[2][0] + f[3][0]) * 0.25 - cx, my = (f[0][1] + f[1][1] + f[2][1] + f[3][1]) * 0.25 - cy, mz = (f[0][2] + f[1][2] + f[2][2] + f[3][2]) * 0.25 - cz;
      const l = Math.hypot(mx, my, mz) || 1; return [mx / l, my / l, mz / l];
    };
    const bF: Quad4 = [bot[0], bot[3], bot[2], bot[1]];
    this.quad(bF[0], bF[1], bF[2], bF[3], fN(bF), sH, 0, 0.78 * gn);
    if (md === 'top') this.bevel(top, fN(top), tH, mM, pM, 1.03 * gn);
    else this.quad(top[0], top[1], top[2], top[3], fN(top), tH, 0, 1.04 * gn);
    for (let i = 0; i < 4; i += 1) {
      const j = (i + 1) % 4, sf: Quad4 = [bot[i], bot[j], top[j], top[i]], nrm = fN(sf);
      if (md === 'front-back' && (i === 0 || i === 2)) this.bevel(sf, nrm, mH, mM, pM, (i === 0 ? 1 : 0.94) * gn);
      else this.quad(sf[0], sf[1], sf[2], sf[3], nrm, i === 0 || i === 2 ? mH : sH, 0, (i === 1 ? 0.9 : 0.95) * gn);
    }
  }
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, mH: string, sH: string, tH: string, md: CutMode = 'front-back', mM = 0.022, pM = 0.014, gn = 1): void {
    this.hexa(qZ(x0, x1, y0, z1, z0), qZ(x0, x1, y1, z1, z0), mH, sH, tH, md, mM, pM, gn);
  }
  build(): DoorwayBuildResult {
    const [b0, b1] = this.bk, v0 = b0.p.length / 3, v1 = b1.p.length / 3;
    const cat = (a: number[], b: number[]) => { const o = new Float32Array(a.length + b.length); o.set(a, 0); o.set(b, a.length); return o; };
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
    };
  }
}
function addUBracket(bd: PaperMesh, x0: number, x1: number, cMain: string, cDark: string): void {
  const yz: ReadonlyArray<readonly [number, number]> = [
    [1.030, 0.242], [1.030, 0.346], [1.254, 0.346], [1.254, 0.331],
    [1.074, 0.331], [1.074, 0.254], [1.254, 0.254], [1.254, 0.242],
  ];
  const nms: ReadonlyArray<readonly [number, number, string, 0 | 1]> = [
    [-1, 0, cDark, 0], [0, 1, PW, 1], [1, 0, PW, 1], [0, -1, cMain, 0],
    [1, 0, cMain, 0], [0, 1, cDark, 0], [1, 0, PC, 1], [0, -1, cDark, 0],
  ];
  for (let i = 0; i < 8; i += 1) {
    const j = (i + 1) % 8, [yA, zA] = yz[i], [yB, zB] = yz[j], [ny, nz, hx, grp] = nms[i];
    bd.quad([x0, yA, zA], [x1, yA, zA], [x1, yB, zB], [x0, yB, zB], [0, ny, nz], hx, grp);
  }
  for (const [x, sx] of [[x0, -1], [x1, 1]] as const) {
    const P = yz.map(([y, z]): Vec3Tuple => [x, y, z]), h: Vec3Tuple = [sx, 0, 0];
    bd.quad(P[0], P[5], P[6], P[7], h, cMain, 0, 0.94);
    bd.quad(P[0], P[1], P[4], P[5], h, cMain, 0, 0.96);
    bd.quad(P[1], P[2], P[3], P[4], h, cMain, 0, 0.98);
  }
}
function addDoors(bd: PaperMesh, pal: DoorwayFrameThemePalette, st: DoorwayFrameState, variant: DoorwayFrameVariant, hZ: number): void {
  const { stoneSecondary: s2, stoneHighlight: sH, stoneShadow: sD, keystoneAccent: kA, timberPrimary: t1, timberDark: tD, sealSlabFace: sF, sealRuneAccent: sR } = pal;
  const tim = variant === 'timber-workshop-frame';
  const lW = 0.835, y0 = SY + 0.008, y1 = 2.175, hT = 0.022, lM = tim ? t1 : tD, br = tim ? sH : s2;
  const leaf = (side: -1 | 1, ang: number) => {
    const hx = side * (HW + 0.04), dir = -side, cs = Math.cos(ang), sn = Math.sin(ang);
    const xf = (u: number, y: number, w: number): Vec3Tuple => [hx + dir * u * cs - w * sn, y, hZ + dir * u * sn + w * cs];
    const pr = (u0: number, u1: number, aY: number, bY: number, w0: number, w1: number): [Quad4, Quad4] => {
      const A = xf(u0, aY, w1), B = xf(u1, aY, w1), C = xf(u1, aY, w0), D = xf(u0, aY, w0);
      const E = xf(u0, bY, w1), F = xf(u1, bY, w1), G = xf(u1, bY, w0), H = xf(u0, bY, w0);
      return side === -1 ? [[A, B, C, D], [E, F, G, H]] : [[B, A, D, C], [F, E, H, G]];
    };
    const [bot, top] = pr(0.012, lW, y0, y1, -hT, hT);
    bd.hexa(bot, top, lM, tD, t1, 'front-back', 0.022, 0.010);
    const [bb, bt] = pr(0.08, lW - 0.06, 1.06, 1.20, -hT - 0.012, hT + 0.012);
    bd.hexa(bb, bt, br, tD, br, 'none', 0.014, 0.008, 1.03);
  };
  if (st === 'open') { leaf(-1, -Math.PI * 0.56); leaf(1, Math.PI * 0.56); return; }
  if (st === 'ajar') { leaf(-1, -0.58); leaf(1, 0.42); return; }
  if (tim) {
    for (const s of [-1, 1] as const) {
      const xA = s === -1 ? -0.794 : 0.004, xB = s === -1 ? -0.004 : 0.794;
      bd.box(xA, xB, SY + 0.008, 2.175, -0.042, 0.022, t1, tD, t1, 'front-back', 0.022, 0.010);
    }
    bd.box(-0.58, 0.58, 0.36, 1.96, 0.052, 0.125, sF, sD, sH, 'front-back', 0.026, 0.012);
    bd.box(-1.05, 1.05, 1.080, 1.225, 0.265, 0.319, kA, tD, sH, 'front-back', 0.018, 0.007, 1.05);
    addUBracket(bd, -1.02, -0.86, tD, sD);
    addUBracket(bd, 0.86, 1.02, tD, sD);
    return;
  }
  if (variant === 'arched-stone-portal') {
    bd.box(-0.795, 0.795, SY + 0.008, HY - 0.003, -0.14, 0.14, sF, sD, s2, 'front-back', 0.032, 0.016);
    bd.hexa(qZ(-0.792, 0.792, HY + 0.002, 0.13, -0.13), qZ(-0.646, 0.646, 2.648, 0.125, -0.125), sF, sD, s2, 'front-back', 0.026, 0.013);
    bd.hexa(qZ(-0.640, 0.640, 2.652, 0.122, -0.122), qZ(-0.268, 0.268, 2.918, 0.118, -0.118), sF, sD, sH, 'front-back', 0.022, 0.011);
  } else {
    bd.box(-0.795, 0.795, SY + 0.008, HY - 0.003, -0.15, 0.15, sF, sD, s2, 'front-back', 0.032, 0.016);
    bd.hexa(qZ(-0.792, 0.792, HY + 0.002, 0.14, -0.14), qZ(-0.620, 0.620, 2.333, 0.135, -0.135), sF, sD, sH, 'front-back', 0.020, 0.011);
  }
  for (const [z0, z1] of [[0.172, 0.204], [-0.204, -0.172]] as const) {
    bd.hexa(
      [[0, 0.94, z1], [0.34, 1.28, z1], [0.34, 1.28, z0], [0, 0.94, z0]],
      [[-0.34, 1.28, z1], [0, 1.62, z1], [0, 1.62, z0], [-0.34, 1.28, z0]],
      sR, sD, kA, 'front-back', 0.020, 0.008, 1.06
    );
  }
}
export function buildDoorwayFrameGeometry(
  variant: DoorwayFrameVariant, theme: IslandId, state: DoorwayFrameState, includeDoors = true
): DoorwayBuildResult {
  const pal = DOORWAY_FRAME_THEMES[theme], bd = new PaperMesh();
  const { stonePrimary: s1, stoneSecondary: s2, stoneHighlight: sH, stoneShadow: sD, keystoneAccent: kA, timberPrimary: t1, timberDark: tD } = pal;
  const hasHingeStile = includeDoors && state !== 'sealed';
  if (variant === 'arched-stone-portal') {
    bd.hexa(qZ(-0.796, 0.796, 0, 0.50, -0.415), qZ(-0.796, 0.796, SY, 0.44, -0.405), s2, sD, sH, 'top', 0.024, 0.006);
    for (const s of [-1, 1] as const) {
      const bx = (a: number, b: number, y0: number, y1: number, z0: number, z1: number, cM: string, cT: string, md: CutMode, m = 0.024) =>
        bd.box(Math.min(s * a, s * b), Math.max(s * a, s * b), y0, y1, z0, z1, cM, sD, cT, md, m, 0.014);
      bx(HW, 1.54, 0, 0.258, -0.415, 0.54, sD, s2, 'top', 0.026);
      bx(HW, 1.44, 0.261, 0.858, -0.395, 0.48, s1, sH, 'front-back');
      bx(HW, 1.50, 0.861, 1.458, -0.402, 0.51, s2, sH, 'front-back');
      bx(HW, 1.43, 1.461, 2.058, -0.395, 0.48, s1, sH, 'front-back');
      bx(HW, 1.54, 2.061, HY - 0.002, -0.415, 0.53, sH, sH, 'top', 0.024);
      bx(1.02, 1.22, 1.48, 1.61, 0.50, 0.63, kA, sH, 'none');
      bx(1.255, 1.48, HY + 0.003, 2.74, -0.38, 0.42, sD, s2, 'top', 0.020);
      if (hasHingeStile) bx(0.885, 0.955, 0.28, 2.04, -0.476, -0.420, tD, t1, 'none');
    }
    const rO = 1.24;
    ([[0.004, 0.606], [0.614, 1.215], [Math.PI - 1.215, Math.PI - 0.614], [Math.PI - 0.606, Math.PI - 0.004]] as const).forEach(([a0, a1], idx) => {
      const zF = idx % 2 === 0 ? 0.49 : 0.46, zB = idx % 2 === 0 ? -0.400 : -0.386, R = idx % 2 === 0 ? rO : rO + 0.04;
      const x0 = HW * Math.cos(a0), y0 = HY + HW * Math.sin(a0), x1 = HW * Math.cos(a1), y1 = HY + HW * Math.sin(a1);
      const X0 = R * Math.cos(a0), Y0 = HY + R * Math.sin(a0), X1 = R * Math.cos(a1), Y1 = HY + R * Math.sin(a1);
      bd.hexa([[x1, y1, zF], [x0, y0, zF], [x0, y0, zB], [x1, y1, zB]], [[X1, Y1, zF], [X0, Y0, zF], [X0, Y0, zB], [X1, Y1, zB]], idx % 2 === 0 ? s2 : s1, sD, sH, 'front-back', 0.024, 0.014);
    });
    const ka = 1.222, kIx = HW * Math.cos(ka), kIy = HY + HW * Math.sin(ka) - 0.02, kOx = (rO + 0.12) * Math.cos(1.14), kOy = HY + rO + 0.12;
    bd.hexa(qZ(-kIx, kIx, kIy, 0.55, -0.42), qZ(-kOx, kOx, kOy, 0.56, -0.43), kA, sD, sH, 'front-back', 0.028, 0.018, 1.05);
    if (includeDoors) addDoors(bd, pal, state, variant, -0.46);
  } else if (variant === 'trapezoid-cliff-portal') {
    bd.box(-0.796, 0.796, 0, SY, -0.455, 0.54, s2, sD, sH, 'top', 0.024, 0.006);
    for (const s of [-1, 1] as const) {
      const tr = (iB: number, oB: number, iT: number, oT: number, y0: number, y1: number, zFB: number, zBB: number, zFT: number, zBT: number, cM: string, md: CutMode) =>
        bd.hexa(qZ(Math.min(s * iB, s * oB), Math.max(s * iB, s * oB), y0, zFB, zBB), qZ(Math.min(s * iT, s * oT), Math.max(s * iT, s * oT), y1, zFT, zBT), cM, sD, sH, md, 0.026, 0.015);
      tr(HW, 1.56, HW, 1.50, 0, 0.298, 0.60, -0.455, 0.57, -0.445, sD, 'top');
      tr(HW, 1.48, HW, 1.38, 0.301, 1.278, 0.55, -0.435, 0.51, -0.425, s1, 'front-back');
      tr(HW, 1.36, HW, 1.26, 1.281, HY - 0.002, 0.50, -0.420, 0.47, -0.410, s2, 'front-back');
      tr(1.565, 1.84, 1.27, 1.48, 0, 1.56, 0.44, -0.36, 0.36, -0.30, sD, 'top');
      tr(HW, 1.25, 0.56, 1.20, HY + 0.002, 2.382, 0.46, -0.40, 0.45, -0.39, s1, 'none');
      if (hasHingeStile) bd.box(Math.min(s * 0.885, s * 0.955), Math.max(s * 0.885, s * 0.955), 0.28, 2.04, -0.516, -0.460, tD, tD, t1, 'none');
    }
    bd.hexa(qZ(-1.24, 1.24, 2.385, 0.49, -0.41), qZ(-1.06, 1.06, 2.818, 0.45, -0.39), s2, sD, sH, 'front-back', 0.028, 0.016);
    bd.hexa(qZ(-0.32, 0.32, 2.34, 0.55, -0.435), qZ(-0.44, 0.44, 2.94, 0.53, -0.425), kA, sD, sH, 'front-back', 0.026, 0.017, 1.04);
    bd.box(-0.88, 0.88, 2.821, 2.98, -0.36, 0.40, s1, sD, sH, 'top', 0.024, 0.01);
    if (includeDoors) addDoors(bd, pal, state, variant, -0.50);
  } else {
    bd.box(-0.796, 0.796, 0, SY, -0.200, 0.32, t1, tD, sH, 'top', 0.02, 0.006);
    for (const s of [-1, 1] as const) {
      bd.box(Math.min(s * HW, s * 1.16), Math.max(s * HW, s * 1.16), 0, 0.22, -0.205, 0.34, s2, sD, sH, 'top', 0.022, 0.008);
      bd.box(Math.min(s * HW, s * 1.08), Math.max(s * HW, s * 1.08), 0.223, 2.197, -0.192, 0.228, t1, tD, t1, 'front-back', 0.022, 0.011);
      bd.box(Math.min(s * 0.96, s * 1.24), Math.max(s * 0.96, s * 1.24), 1.54, 1.66, 0.244, 0.42, tD, tD, sH, 'none');
      bd.hexa(qZ(Math.min(s * 1.083, s * 1.12), Math.max(s * 1.083, s * 1.12), 1.94, 0.15, -0.14), qZ(Math.min(s * 1.083, s * 1.34), Math.max(s * 1.083, s * 1.34), 2.197, 0.15, -0.14), tD, tD, t1, 'none');
      if (hasHingeStile) bd.box(Math.min(s * 0.885, s * 0.950), Math.max(s * 0.885, s * 0.950), 0.28, 2.04, -0.266, -0.210, tD, tD, t1, 'none');
    }
    bd.box(-1.38, 1.38, HY, 2.457, -0.22, 0.28, t1, tD, sH, 'front-back', 0.024, 0.014);
    bd.hexa(qZ(-1.44, 1.44, 2.460, 0.33, -0.24), qZ(-1.38, 1.38, 2.58, 0.26, -0.20), sH, tD, sH, 'top', 0.024, 0.01);
    bd.box(-0.22, 0.22, 2.18, 2.50, -0.25, 0.32, kA, tD, sH, 'top', 0.018, 0.008, 1.04);
    if (includeDoors) addDoors(bd, pal, state, variant, -0.25);
  }
  return bd.build();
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
export function createDoorwayFrameMaterials(state: DoorwayFrameState = 'open'): [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial] {
  const sM = new THREE.MeshStandardMaterial({
    name: 'ripple-doorway-frame-paper-surface', vertexColors: true, flatShading: true, side: THREE.FrontSide,
    roughness: state === 'sealed' ? 0.80 : 0.85, metalness: 0.03,
  });
  injectPaperAmbientFloor(sM, 0.30);
  sM.customProgramCacheKey = () => 'ripple-a073-doorway-surface-v2';
  const cM = new THREE.MeshStandardMaterial({
    name: 'ripple-doorway-frame-paper-cut-edge', color: new THREE.Color(PW), vertexColors: true, flatShading: true, side: THREE.FrontSide,
    roughness: 0.73, metalness: 0.01, emissive: new THREE.Color(PW), emissiveIntensity: state === 'sealed' ? 0.11 : 0.07,
  });
  injectPaperAmbientFloor(cM, 0.42);
  cM.customProgramCacheKey = () => 'ripple-a073-doorway-cutedge-v2';
  return [sM, cM];
}
export class DoorwayFrameModule {
  readonly root: THREE.Group;
  readonly mesh: THREE.Mesh;
  readonly materials: readonly [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
  private v: DoorwayFrameVariant;
  private th: IslandId;
  private st: DoorwayFrameState;
  private readonly inc: boolean;
  private m: Omit<DoorwayBuildResult, 'geometry'>;
  private dead = false;
  constructor(opt: DoorwayFrameOptions = {}) {
    this.v = opt.variant ?? 'arched-stone-portal'; this.th = opt.theme ?? 'purple-bell';
    this.st = opt.state ?? 'open'; this.inc = opt.includeDoors ?? true;
    this.materials = createDoorwayFrameMaterials(this.st);
    const b = buildDoorwayFrameGeometry(this.v, this.th, this.st, this.inc);
    this.m = b;
    this.mesh = new THREE.Mesh(b.geometry, [this.materials[0], this.materials[1]]);
    this.mesh.name = `doorway-frame-mesh-${this.v}`; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
    this.root = new THREE.Group(); this.root.name = `A073-E09-doorway-frame-${this.v}`; this.root.add(this.mesh);
  }
  private reb(): void {
    if (this.dead) return;
    const prev = this.mesh.geometry, b = buildDoorwayFrameGeometry(this.v, this.th, this.st, this.inc);
    this.mesh.geometry = b.geometry; this.mesh.name = `doorway-frame-mesh-${this.v}`; this.m = b; prev.dispose();
  }
  setTheme(id: IslandId): void { if (this.th !== id) { this.th = id; this.reb(); } }
  getTheme(): IslandId { return this.th; }
  setState(st: DoorwayFrameState): void {
    this.materials[0].roughness = st === 'sealed' ? 0.80 : 0.85;
    this.materials[1].emissiveIntensity = st === 'sealed' ? 0.11 : 0.07;
    if (this.st !== st) { this.st = st; this.reb(); }
  }
  getState(): DoorwayFrameState { return this.st; }
  setVariant(v: DoorwayFrameVariant): void { if (this.v !== v) { this.v = v; this.root.name = `A073-E09-doorway-frame-${v}`; this.reb(); } }
  getVariant(): DoorwayFrameVariant { return this.v; }
  getAnchors(): Readonly<Record<DoorwayFrameAnchorName, Vec3Tuple>> {
    if (this.v === 'timber-workshop-frame') return { thresholdEntry: [0, SY, 0.32], thresholdExit: [0, SY, -0.25], archKeystone: [0, 2.34, 0.32], jambSconceL: [-1.10, 1.60, 0.42], jambSconceR: [1.10, 1.60, 0.42] };
    if (this.v === 'trapezoid-cliff-portal') return { thresholdEntry: [0, SY, 0.54], thresholdExit: [0, SY, -0.50], archKeystone: [0, 2.64, 0.55], jambSconceL: [-1.18, 1.56, 0.52], jambSconceR: [1.18, 1.56, 0.52] };
    return { thresholdEntry: [0, SY, 0.50], thresholdExit: [0, SY, -0.46], archKeystone: [0, 2.86, 0.56], jambSconceL: [-1.12, 1.58, 0.63], jambSconceR: [1.12, 1.58, 0.63] };
  }
  getAnchorWorldPosition(name: DoorwayFrameAnchorName, target = new THREE.Vector3()): THREE.Vector3 {
    const a = this.getAnchors()[name]; target.set(a[0], a[1], a[2]);
    this.root.updateWorldMatrix(true, false); return target.applyMatrix4(this.root.matrixWorld);
  }
  getNavCollisionProxy(): Readonly<DoorwayFrameNavCollisionProxy> {
    const oX = this.v === 'trapezoid-cliff-portal' ? 1.84 : this.v === 'arched-stone-portal' ? 1.54 : 1.38;
    const zF = this.v === 'timber-workshop-frame' ? 0.34 : this.v === 'trapezoid-cliff-portal' ? 0.60 : 0.54;
    const zB = this.v === 'timber-workshop-frame' ? -0.205 : this.v === 'trapezoid-cliff-portal' ? -0.455 : -0.416;
    const tY = this.m.maxY;
    const obs: DoorwayObstacleBox[] = [
      { id: 'jamb-pillar-left', min: [-oX, 0, zB], max: [-HW, tY, zF], tag: 'jamb-left', blocksMovement: true, blocksLineOfSight: true },
      { id: 'jamb-pillar-right', min: [HW, 0, zB], max: [oX, tY, zF], tag: 'jamb-right', blocksMovement: true, blocksLineOfSight: true },
    ];
    if (this.st === 'sealed') {
      const sZ = this.v === 'timber-workshop-frame' ? 0.33 : 0.21;
      obs.push({ id: 'portal-central-seal', min: [-HW, 0, -0.21], max: [HW, HY, sZ], tag: 'portal-seal', blocksMovement: true, blocksLineOfSight: true });
      return { walkable: false, passageState: 'sealed', walkablePolygons: [], obstacleBoxes: obs, clearWidthM: 0, clearHeightM: 0, thresholdSurfaceHeightM: SY };
    }
    if (this.st === 'ajar') {
      const hZ = this.v === 'timber-workshop-frame' ? -0.25 : this.v === 'trapezoid-cliff-portal' ? -0.50 : -0.46;
      obs.push(
        { id: 'door-leaf-ajar-left', min: [-0.85, SY, hZ - 0.48], max: [-0.14, 2.18, hZ + 0.03], tag: 'door-leaf-ajar', blocksMovement: true, blocksLineOfSight: false },
        { id: 'door-leaf-ajar-right', min: [0.08, SY, hZ - 0.36], max: [0.85, 2.18, hZ + 0.03], tag: 'door-leaf-ajar', blocksMovement: true, blocksLineOfSight: false }
      );
      return { walkable: false, passageState: 'ajar', walkablePolygons: [], obstacleBoxes: obs, clearWidthM: 0.22, clearHeightM: 2.15, thresholdSurfaceHeightM: SY };
    }
    return {
      walkable: true, passageState: 'open', walkablePolygons: [[[-HW, zB], [HW, zB], [HW, zF], [-HW, zF]]],
      obstacleBoxes: obs, clearWidthM: 1.60, clearHeightM: 2.15, thresholdSurfaceHeightM: SY,
    };
  }
  getBudgetStats(): DoorwayFrameBudgetStats {
    const tris = this.m.surfaceTriangles + this.m.cutEdgeTriangles, [lo, hi] = BUDGETS[this.v], pos = this.mesh.geometry.getAttribute('position');
    return {
      assetId: 'A073', code: 'E09', variant: this.v, theme: this.th, state: this.st, triangles: tris,
      surfaceTriangles: this.m.surfaceTriangles, cutEdgeTriangles: this.m.cutEdgeTriangles,
      vertices: pos ? pos.count : 0, bones: 0, materials: 2, meshes: 1, drawCalls: 2,
      degenerateTriangles: this.m.degenerateTriangles, flippedTriangles: this.m.flippedTriangles, minY: this.m.minY, maxY: this.m.maxY,
      withinBudget: tris >= lo && tris <= hi && Math.abs(this.m.minY) < 1e-4 && this.m.degenerateTriangles === 0 && this.m.flippedTriangles === 0,
    };
  }
  dispose(): void {
    if (!this.dead) { this.dead = true; this.mesh.geometry.dispose(); this.materials[0].dispose(); this.materials[1].dispose(); this.root.remove(this.mesh); }
  }
}
export function createDoorwayFrame(options?: DoorwayFrameOptions): DoorwayFrameModule { return new DoorwayFrameModule(options); }
export function createDoorwayFrameBatch(placements: readonly DoorwayFramePlacement[], opt: DoorwayFrameBatchOptions = {}): DoorwayFrameBatch {
  const variant = opt.variant ?? 'arched-stone-portal', inc = opt.includeDoors ?? true;
  let theme = opt.theme ?? 'purple-bell', state = opt.state ?? 'open';
  const mats = createDoorwayFrameMaterials(state);
  let built = buildDoorwayFrameGeometry(variant, theme, state, inc);
  const im = new THREE.InstancedMesh(built.geometry, [mats[0], mats[1]], Math.max(1, placements.length));
  im.name = `A073-E09-doorway-batch-${variant}-${placements.length}`; im.castShadow = true; im.receiveShadow = true;
  const dm = new THREE.Object3D();
  placements.forEach((p, i) => {
    const sc = p.scale ?? 1; dm.position.set(p.x, p.y ?? 0, p.z); dm.rotation.set(0, p.yawRad ?? 0, 0);
    dm.scale.set(sc, sc, sc); dm.updateMatrix(); im.setMatrixAt(i, dm.matrix);
  });
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
  const root = new THREE.Group(); root.name = 'A073-E09-doorway-batch-root'; root.add(im);
  let dead = false;
  const reb = () => { if (!dead) { const old = im.geometry; built = buildDoorwayFrameGeometry(variant, theme, state, inc); im.geometry = built.geometry; old.dispose(); } };
  return {
    root, instancedMesh: im, materials: mats,
    setTheme(next: IslandId) { if (theme !== next) { theme = next; reb(); } },
    getTheme: () => theme,
    setState(next: DoorwayFrameState) {
      mats[0].roughness = next === 'sealed' ? 0.80 : 0.85; mats[1].emissiveIntensity = next === 'sealed' ? 0.11 : 0.07;
      if (state !== next) { state = next; reb(); }
    },
    getState: () => state,
    getBudgetStats: () => {
      const tris = built.surfaceTriangles + built.cutEdgeTriangles;
      return { assetId: 'A073', code: 'E09', variant, theme, state, instanceCount: placements.length, trianglesPerInstance: tris, totalRenderedTriangles: tris * placements.length, bones: 0, materials: 2, instancedMeshes: 1, drawCalls: 2 };
    },
    dispose() { if (!dead) { dead = true; im.geometry.dispose(); mats[0].dispose(); mats[1].dispose(); im.dispose(); root.remove(im); } },
  };
}
