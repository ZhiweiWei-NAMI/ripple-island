import * as THREE from 'three';

export type HeadwindFlagsState = 'calm-breeze' | 'headwind-gale';

export interface ColliderProxy {
  id: string;
  type: 'box' | 'cylinder';
  center: [number, number, number];
  size: [number, number, number];
  solid: boolean;
}

export interface WalkableSurface {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  slopeAxis: 'z' | 'flat';
}

export interface NavigationAnchor {
  id: string;
  position: [number, number, number];
  forward: [number, number, number];
}

export interface HeadwindFlagsNavigationMeta {
  assetId: 'A089';
  code: 'E25';
  state: HeadwindFlagsState;
  windResistanceFactor: number;
  headwindVector: [number, number, number];
  colliders: ColliderProxy[];
  walkableSurfaces: WalkableSurface[];
  anchors: NavigationAnchor[];
}

export interface HeadwindFlagsAsset {
  readonly id: 'A089';
  readonly name: 'headwind-flags';
  readonly root: THREE.Group;
  readonly states: readonly HeadwindFlagsState[];
  getState(): HeadwindFlagsState;
  setState(state: HeadwindFlagsState, blend?: number): void;
  update(dt: number, elapsed: number): void;
  getNavigationMeta(): HeadwindFlagsNavigationMeta;
  dispose(): void;
}

type Vec3 = [number, number, number];

const PALETTE = {
  sandLight: '#EAE0CA',
  sandMid: '#DFD2B7',
  sandShadow: '#D7C8AE',
  cutEdge: '#FAF6EE',
  vermilion: '#B84C3E',
  vermilionDark: '#963A2E',
  slateWall: '#4E6E7A',
  slateDark: '#3B5661',
  lanternCore: '#FFE29A',
  lanternWarm: '#FFF1C2',
  flagWhite: '#FAF6EE',
  flagRed: '#C85A48',
  flagSlate: '#688894',
  flagGold: '#E9C477',
} as const;

const colorCache = new Map<string, THREE.Color>();
function getCol(hex: string): THREE.Color {
  let c = colorCache.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    colorCache.set(hex, c);
  }
  return c;
}

class ManifoldBuilder {
  public readonly pos: number[] = [];
  public readonly norm: number[] = [];
  public readonly col: number[] = [];

  public triRaw(a: Vec3, b: Vec3, c: Vec3, hex: string, gain = 1): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-9) return;
    nx /= len;
    ny /= len;
    nz /= len;
    const co = getCol(hex);
    const cr = Math.min(1, co.r * gain);
    const cg = Math.min(1, co.g * gain);
    const cb = Math.min(1, co.b * gain);
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.norm.push(nx, ny, nz);
      this.col.push(cr, cg, cb);
    }
  }

  public triDir(a: Vec3, b: Vec3, c: Vec3, outDir: Vec3, hex: string, gain = 1): void {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx * outDir[0] + ny * outDir[1] + nz * outDir[2] >= 0) {
      this.triRaw(a, b, c, hex, gain);
    } else {
      this.triRaw(a, c, b, hex, gain);
    }
  }

  public quadDir(a: Vec3, b: Vec3, c: Vec3, d: Vec3, outDir: Vec3, hex: string, gain = 1): void {
    this.triDir(a, b, c, outDir, hex, gain);
    this.triDir(a, c, d, outDir, hex, gain);
  }

  public triOut(a: Vec3, b: Vec3, c: Vec3, insidePt: Vec3, hex: string, gain = 1): void {
    const mx = (a[0] + b[0] + c[0]) / 3 - insidePt[0];
    const my = (a[1] + b[1] + c[1]) / 3 - insidePt[1];
    const mz = (a[2] + b[2] + c[2]) / 3 - insidePt[2];
    this.triDir(a, b, c, [mx, my, mz], hex, gain);
  }

  public quadOut(a: Vec3, b: Vec3, c: Vec3, d: Vec3, insidePt: Vec3, hex: string, gain = 1): void {
    this.triOut(a, b, c, insidePt, hex, gain);
    this.triOut(a, c, d, insidePt, hex, gain);
  }

  public addClosedBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    sideHex: string,
    topHex = sideHex,
    botHex = sideHex,
    frontHex = sideHex,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const ins: Vec3 = [cx, cy, cz];
    const v000: Vec3 = [cx - hx, cy - hy, cz - hz];
    const v100: Vec3 = [cx + hx, cy - hy, cz - hz];
    const v101: Vec3 = [cx + hx, cy - hy, cz + hz];
    const v001: Vec3 = [cx - hx, cy - hy, cz + hz];
    const v010: Vec3 = [cx - hx, cy + hy, cz - hz];
    const v110: Vec3 = [cx + hx, cy + hy, cz - hz];
    const v111: Vec3 = [cx + hx, cy + hy, cz + hz];
    const v011: Vec3 = [cx - hx, cy + hy, cz + hz];

    this.quadOut(v010, v110, v111, v011, ins, topHex);
    this.quadOut(v000, v100, v101, v001, ins, botHex, 0.92);
    this.quadOut(v001, v101, v111, v011, ins, frontHex);
    this.quadOut(v000, v100, v110, v010, ins, sideHex, 0.95);
    this.quadOut(v100, v101, v111, v110, ins, sideHex, 0.97);
    this.quadOut(v000, v001, v011, v010, ins, sideHex, 0.94);
  }

  public addClosedTriPrismX(
    x0: number,
    x1: number,
    yz0: [number, number],
    yz1: [number, number],
    yz2: [number, number],
    hex: string,
  ): void {
    const ins: Vec3 = [
      (x0 + x1) * 0.5,
      (yz0[0] + yz1[0] + yz2[0]) / 3,
      (yz0[1] + yz1[1] + yz2[1]) / 3,
    ];
    const a: [Vec3, Vec3, Vec3] = [
      [x0, yz0[0], yz0[1]],
      [x0, yz1[0], yz1[1]],
      [x0, yz2[0], yz2[1]],
    ];
    const b: [Vec3, Vec3, Vec3] = [
      [x1, yz0[0], yz0[1]],
      [x1, yz1[0], yz1[1]],
      [x1, yz2[0], yz2[1]],
    ];
    this.triOut(a[0], a[1], a[2], ins, hex);
    this.triOut(b[0], b[1], b[2], ins, hex);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      this.quadOut(a[i], a[j], b[j], b[i], ins, hex);
    }
  }

  public addClosedTriMastY(
    cx: number,
    y0: number,
    y1: number,
    cz: number,
    r: number,
    sideHex: string,
    capHex: string,
  ): void {
    const ins: Vec3 = [cx, (y0 + y1) * 0.5, cz];
    const ring = (y: number): [Vec3, Vec3, Vec3] => [
      [cx, y, cz + r],
      [cx + r * 0.866, y, cz - r * 0.5],
      [cx - r * 0.866, y, cz - r * 0.5],
    ];
    const bot = ring(y0);
    const top = ring(y1);
    this.triOut(bot[0], bot[1], bot[2], ins, sideHex, 0.9);
    this.triOut(top[0], top[1], top[2], ins, capHex);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      this.quadOut(bot[i], bot[j], top[j], top[i], ins, sideHex);
    }
  }

  public addOrientedBeam(
    p0: Vec3,
    p1: Vec3,
    halfW: number,
    halfH: number,
    sideHex: string,
    topHex = sideHex,
  ): void {
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-6) return;
    const fx = dx / len;
    const fy = dy / len;
    const fz = dz / len;
    let ux = 0;
    let uy = 1;
    let uz = 0;
    if (Math.abs(fy) > 0.95) {
      uy = 0;
      uz = 1;
    }
    let rx = uy * fz - uz * fy;
    let ry = uz * fx - ux * fz;
    let rz = ux * fy - uy * fx;
    const rl = Math.hypot(rx, ry, rz) || 1;
    rx /= rl;
    ry /= rl;
    rz /= rl;
    const tx = fy * rz - fz * ry;
    const ty = fz * rx - fx * rz;
    const tz = fx * ry - fy * rx;

    const ins: Vec3 = [
      (p0[0] + p1[0]) * 0.5,
      (p0[1] + p1[1]) * 0.5,
      (p0[2] + p1[2]) * 0.5,
    ];
    const ring = (p: Vec3): [Vec3, Vec3, Vec3, Vec3] => [
      [p[0] - rx * halfW - tx * halfH, p[1] - ry * halfW - ty * halfH, p[2] - rz * halfW - tz * halfH],
      [p[0] + rx * halfW - tx * halfH, p[1] + ry * halfW - ty * halfH, p[2] + rz * halfW - tz * halfH],
      [p[0] + rx * halfW + tx * halfH, p[1] + ry * halfW + ty * halfH, p[2] + rz * halfW + tz * halfH],
      [p[0] - rx * halfW + tx * halfH, p[1] - ry * halfW + ty * halfH, p[2] - rz * halfW + tz * halfH],
    ];
    const a = ring(p0);
    const b = ring(p1);
    this.quadOut(a[0], a[1], a[2], a[3], ins, sideHex, 0.94);
    this.quadOut(b[0], b[1], b[2], b[3], ins, sideHex, 0.94);
    this.quadOut(a[0], a[1], b[1], b[0], ins, sideHex, 0.90);
    this.quadOut(a[1], a[2], b[2], b[1], ins, sideHex, 0.97);
    this.quadOut(a[2], a[3], b[3], b[2], ins, topHex);
    this.quadOut(a[3], a[0], b[0], b[3], ins, sideHex, 0.95);
  }

  public toGeometry(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

interface FlagSpec {
  anchor: Vec3;
  halfWidth: number;
  length: number;
  mainHex: string;
  accentHex: string;
  phase: number;
  yawBias: number;
}

function addExtrudedSteppedStairs(
  b: ManifoldBuilder,
  xL: number,
  xR: number,
  stepZFronts: number[],
  zBack: number,
  stepTopYs: number[],
): void {
  const n = stepTopYs.length;
  const zBounds = [...stepZFronts, zBack];
  for (let i = 0; i < n; i++) {
    const zF = zBounds[i];
    const zB = zBounds[i + 1];
    const yT = stepTopYs[i];
    const prevY = i === 0 ? 0 : stepTopYs[i - 1];
    const sideTone = i % 2 === 0 ? PALETTE.sandMid : PALETTE.sandShadow;

    b.quadDir([xL, 0, zB], [xL, 0, zF], [xL, yT, zF], [xL, yT, zB], [-1, 0, 0], sideTone);
    b.quadDir([xR, 0, zB], [xR, 0, zF], [xR, yT, zF], [xR, yT, zB], [1, 0, 0], sideTone, 0.97);
    b.quadDir([xL, yT, zB], [xR, yT, zB], [xR, yT, zF], [xL, yT, zF], [0, 1, 0], PALETTE.sandLight);
    if (yT > prevY + 1e-4) {
      b.quadDir([xL, prevY, zF], [xR, prevY, zF], [xR, yT, zF], [xL, yT, zF], [0, 0, 1], PALETTE.sandShadow);
    }
  }
  const zFirst = zBounds[0];
  const yLast = stepTopYs[n - 1];
  b.quadDir([xL, 0, zBack], [xR, 0, zBack], [xR, 0, zFirst], [xL, 0, zFirst], [0, -1, 0], PALETTE.sandShadow);
  b.quadDir([xL, 0, zBack], [xR, 0, zBack], [xR, yLast, zBack], [xL, yLast, zBack], [0, 0, -1], PALETTE.sandMid);
}

function addPentagonalWindowWall(
  b: ManifoldBuilder,
  xCenter: number,
  halfThickX: number,
  z0: number,
  z1: number,
  yBot: number,
  yTop: number,
): void {
  const xL = xCenter - halfThickX;
  const xR = xCenter + halfThickX;
  const zMid = (z0 + z1) * 0.5;
  const yMid = yTop - 0.39;

  const outZY: [number, number][] = [
    [z0, yBot],
    [z1, yBot],
    [z1, yTop],
    [z0, yTop],
  ];
  const inZY: [number, number][] = [
    [zMid - 0.19, yMid - 0.16],
    [zMid + 0.19, yMid - 0.16],
    [zMid + 0.25, yMid + 0.03],
    [zMid, yMid + 0.21],
    [zMid - 0.25, yMid + 0.03],
  ];

  type LoopRef = ['o' | 'i', number];
  const tris: [LoopRef, LoopRef, LoopRef][] = [
    [['o', 0], ['o', 1], ['i', 1]],
    [['o', 0], ['i', 1], ['i', 0]],
    [['o', 1], ['o', 2], ['i', 2]],
    [['o', 1], ['i', 2], ['i', 1]],
    [['o', 2], ['i', 3], ['i', 2]],
    [['o', 2], ['o', 3], ['i', 3]],
    [['o', 3], ['i', 4], ['i', 3]],
    [['o', 3], ['o', 0], ['i', 4]],
    [['o', 0], ['i', 0], ['i', 4]],
  ];

  const ptAt = (x: number, ref: LoopRef): Vec3 => {
    const zy = ref[0] === 'o' ? outZY[ref[1]] : inZY[ref[1]];
    return [x, zy[1], zy[0]];
  };

  for (const [r0, r1, r2] of tris) {
    b.triDir(ptAt(xL, r0), ptAt(xL, r1), ptAt(xL, r2), [-1, 0, 0], PALETTE.slateWall);
    b.triDir(ptAt(xR, r0), ptAt(xR, r1), ptAt(xR, r2), [1, 0, 0], PALETTE.slateWall, 0.96);
  }

  // Explicit closed bottom cap (闭合底封板)
  b.quadDir([xL, yBot, z0], [xR, yBot, z0], [xR, yBot, z1], [xL, yBot, z1], [0, -1, 0], PALETTE.slateDark);

  // Inner pentagonal window reveal tunnel faces (#FAF6EE paper cut-edge)
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5;
    const aL: Vec3 = [xL, inZY[i][1], inZY[i][0]];
    const bL: Vec3 = [xL, inZY[j][1], inZY[j][0]];
    const bR: Vec3 = [xR, inZY[j][1], inZY[j][0]];
    const aR: Vec3 = [xR, inZY[i][1], inZY[i][0]];
    const midZ = (inZY[i][0] + inZY[j][0]) * 0.5;
    const midY = (inZY[i][1] + inZY[j][1]) * 0.5;
    b.quadDir(aL, bL, bR, aR, [0, yMid - midY, zMid - midZ], PALETTE.cutEdge);
  }
}

function addDoublePitchedTileEave(
  b: ManifoldBuilder,
  xCenter: number,
  halfSpanX: number,
  z0: number,
  z1: number,
  yBase: number,
  ridgeH: number,
): void {
  const ins: Vec3 = [xCenter, yBase + ridgeH * 0.33, (z0 + z1) * 0.5];
  const l0: Vec3 = [xCenter - halfSpanX, yBase, z0];
  const r0: Vec3 = [xCenter + halfSpanX, yBase, z0];
  const t0: Vec3 = [xCenter, yBase + ridgeH, z0];
  const l1: Vec3 = [xCenter - halfSpanX, yBase, z1];
  const r1: Vec3 = [xCenter + halfSpanX, yBase, z1];
  const t1: Vec3 = [xCenter, yBase + ridgeH, z1];

  b.quadOut(l0, r0, r1, l1, ins, PALETTE.slateDark);
  b.quadOut(l0, t0, t1, l1, ins, PALETTE.slateWall, 1.03);
  b.quadOut(r0, t0, t1, r1, ins, PALETTE.slateWall, 0.96);
  b.triOut(l0, r0, t0, ins, PALETTE.cutEdge);
  b.triOut(l1, r1, t1, ins, PALETTE.cutEdge);
}

function addClosedOctagonalLantern(
  staticB: ManifoldBuilder,
  glowB: ManifoldBuilder,
  cx: number,
  yHangTop: number,
  cz: number,
): void {
  const N = 8;
  const ring = (r: number, y: number): Vec3[] =>
    Array.from({ length: N }, (_, i): Vec3 => {
      const a = (i + 0.5) * ((Math.PI * 2) / N);
      return [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    });

  // 1) Closed octagonal origami roof cap (8 cone + 6 bottom soffit = 14 tris)
  const yCapApex = yHangTop + 0.005;
  const yCapRim = yHangTop - 0.075;
  const capRim = ring(0.118, yCapRim);
  const capApex: Vec3 = [cx, yCapApex, cz];
  const capIns: Vec3 = [cx, yCapRim + 0.02, cz];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    staticB.triOut(capApex, capRim[i], capRim[j], capIns, i % 2 === 0 ? PALETTE.vermilion : PALETTE.slateDark);
  }
  // Explicit downward-facing roof cap soffit (顶盖底檐面)
  for (let i = 1; i < N - 1; i++) {
    staticB.triDir(capRim[0], capRim[i], capRim[i + 1], [0, -1, 0], PALETTE.cutEdge);
  }

  // 2) Octagonal origami paper drum seated 4mm inside roof soffit + conical closed bottom seal
  //    terminating in the protruding #FFE29A warm light core wick (16 + 8 = 24 tris)
  const yTop = yCapRim + 0.004;
  const yBot = yCapRim - 0.19;
  const rTop = ring(0.094, yTop);
  const rBot = ring(0.080, yBot);
  const wickApex: Vec3 = [cx, yBot - 0.052, cz];
  const bodyIns: Vec3 = [cx, (yTop + yBot) * 0.5, cz];

  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    glowB.quadOut(rTop[i], rTop[j], rBot[j], rBot[i], bodyIns, i % 2 === 0 ? PALETTE.lanternCore : PALETTE.lanternWarm);
    // Closed octagonal bottom seal & #FFE29A warm light core apex (底部封口与暖光灯芯)
    glowB.triOut(wickApex, rBot[j], rBot[i], bodyIns, PALETTE.lanternCore);
  }
}

export function createHeadwindFlags(): HeadwindFlagsAsset {
  const root = new THREE.Group();
  root.name = 'A089-headwind-flags';

  const states: readonly HeadwindFlagsState[] = ['calm-breeze', 'headwind-gale'] as const;
  let currentState: HeadwindFlagsState = 'calm-breeze';
  let windBlend = 0;
  let targetBlend = 0;
  let disposed = false;

  const staticB = new ManifoldBuilder();
  const glowB = new ManifoldBuilder();

  // 1. Warm Beige Sandstone Layered Stepped Stairs & 3-Tier Side Terraces
  //    (#EAE0CA / #DFD2B7 / #D7C8AE + #FAF6EE cut edges)
  const stairFronts = [2.12, 1.34, 0.56, -0.22, -1.00];
  const stairTopYs = [0.14, 0.285, 0.43, 0.575, 0.72];
  addExtrudedSteppedStairs(staticB, -0.78, 0.78, stairFronts, -2.12, stairTopYs);

  for (let i = 0; i < stairFronts.length; i++) {
    const zF = stairFronts[i];
    const yT = stairTopYs[i];
    staticB.addClosedTriPrismX(
      -0.77,
      0.77,
      [yT + 0.004, zF + 0.014],
      [yT + 0.004, zF - 0.036],
      [yT - 0.028, zF + 0.014],
      PALETTE.cutEdge,
    );
  }

  const sideFronts = [2.12, 0.71, -0.71];
  const sideTopYs = [0.22, 0.47, 0.72];
  addExtrudedSteppedStairs(staticB, -1.44, -0.78, sideFronts, -2.12, sideTopYs);
  addExtrudedSteppedStairs(staticB, 0.78, 1.44, sideFronts, -2.12, sideTopYs);

  // 2. 6 Vermilion Pillars + All-6-Face Closed Lintels, Top Eaves, Inner Cantilever Arms,
  //    4 Perforated Pentagonal-Window Blue-Slate Low Walls & 6 Closed Octagonal Lanterns
  const pillarRows: { z: number; yBase: number; yTop: number }[] = [
    { z: 1.42, yBase: 0.22, yTop: 2.14 },
    { z: 0.00, yBase: 0.47, yTop: 2.39 },
    { z: -1.42, yBase: 0.72, yTop: 2.64 },
  ];

  for (const side of [-1, 1] as const) {
    const px = side * 0.96;
    for (const row of pillarRows) {
      const shaftH = row.yTop - row.yBase;
      staticB.addClosedBox(
        px,
        row.yBase + shaftH * 0.5,
        row.z,
        0.135,
        shaftH,
        0.135,
        PALETTE.vermilion,
        PALETTE.cutEdge,
        PALETTE.vermilionDark,
      );

      const yArm = row.yTop - 0.18;
      staticB.addClosedBox(
        side * 0.61,
        yArm,
        row.z,
        0.58,
        0.076,
        0.078,
        PALETTE.vermilion,
        PALETTE.cutEdge,
        PALETTE.vermilionDark,
      );

      addClosedOctagonalLantern(staticB, glowB, side * 0.67, yArm - 0.038, row.z);
    }

    staticB.addOrientedBeam(
      [px, 2.16, 1.64],
      [px, 2.70, -1.64],
      0.105,
      0.055,
      PALETTE.vermilion,
      PALETTE.cutEdge,
    );

    addPentagonalWindowWall(staticB, px, 0.058, 0.065, 1.355, 0.22, 1.23);
    addDoublePitchedTileEave(staticB, px, 0.125, 0.05, 1.37, 1.23, 0.115);

    addPentagonalWindowWall(staticB, px, 0.058, -1.355, -0.065, 0.47, 1.48);
    addDoublePitchedTileEave(staticB, px, 0.125, -1.37, -0.05, 1.48, 0.115);

    for (const [zOut, yBaseOut, yTopOut] of [
      [0.72, 0.22, 2.16],
      [-0.72, 0.47, 2.42],
    ] as const) {
      staticB.addClosedTriMastY(side * 1.33, yBaseOut, yTopOut, zOut, 0.042, PALETTE.vermilion, PALETTE.cutEdge);
    }
  }

  for (const [zp, yp] of [
    [1.42, 2.23],
    [-1.42, 2.73],
  ] as const) {
    staticB.addClosedBox(0, yp, zp, 2.24, 0.096, 0.12, PALETTE.vermilion, PALETTE.cutEdge, PALETTE.vermilionDark);
  }

  const staticMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const staticMesh = new THREE.Mesh(staticB.toGeometry(), staticMat);
  staticMesh.name = 'corridor-sandstone-and-colonnade';
  root.add(staticMesh);

  const glowMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(PALETTE.lanternCore),
    emissiveIntensity: 0.72,
    roughness: 0.42,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const glowMesh = new THREE.Mesh(glowB.toGeometry(), glowMat);
  glowMesh.name = 'origami-lanterns-glow';
  root.add(glowMesh);

  // 3. 11 Watertight ±1.6 mm Double-Sided Closed Swallowtail Headwind Flags
  //    Anchors strictly at |x| <= 0.42 m (0.00 m & ±0.35 m, staggered from
  //    |x| = 0.67 m lanterns) OR |x| >= 1.22 m (±1.30 m outer poles)!
  const flagSpecs: FlagSpec[] = [
    { anchor: [-0.35, 1.92, 1.42], halfWidth: 0.070, length: 0.74, mainHex: PALETTE.flagRed, accentHex: PALETTE.flagWhite, phase: 0.1, yawBias: -0.04 },
    { anchor: [0.35, 1.92, 1.42], halfWidth: 0.070, length: 0.74, mainHex: PALETTE.flagWhite, accentHex: PALETTE.flagRed, phase: 0.9, yawBias: 0.04 },
    { anchor: [-0.35, 2.17, 0.00], halfWidth: 0.070, length: 0.78, mainHex: PALETTE.flagSlate, accentHex: PALETTE.flagGold, phase: 1.7, yawBias: -0.04 },
    { anchor: [0.35, 2.17, 0.00], halfWidth: 0.070, length: 0.78, mainHex: PALETTE.flagGold, accentHex: PALETTE.flagWhite, phase: 2.4, yawBias: 0.04 },
    { anchor: [-0.35, 2.42, -1.42], halfWidth: 0.070, length: 0.78, mainHex: PALETTE.flagWhite, accentHex: PALETTE.flagSlate, phase: 3.2, yawBias: -0.04 },
    { anchor: [0.35, 2.42, -1.42], halfWidth: 0.070, length: 0.78, mainHex: PALETTE.flagRed, accentHex: PALETTE.flagGold, phase: 4.0, yawBias: 0.04 },
    { anchor: [-1.30, 2.08, 0.72], halfWidth: 0.076, length: 0.88, mainHex: PALETTE.flagGold, accentHex: PALETTE.flagRed, phase: 0.6, yawBias: -0.05 },
    { anchor: [1.30, 2.08, 0.72], halfWidth: 0.076, length: 0.88, mainHex: PALETTE.flagSlate, accentHex: PALETTE.flagWhite, phase: 1.4, yawBias: 0.05 },
    { anchor: [-1.30, 2.34, -0.72], halfWidth: 0.076, length: 0.90, mainHex: PALETTE.flagRed, accentHex: PALETTE.flagWhite, phase: 2.8, yawBias: -0.05 },
    { anchor: [1.30, 2.34, -0.72], halfWidth: 0.076, length: 0.90, mainHex: PALETTE.flagWhite, accentHex: PALETTE.flagGold, phase: 3.7, yawBias: 0.05 },
    { anchor: [0.00, 2.18, 1.42], halfWidth: 0.086, length: 0.68, mainHex: PALETTE.flagRed, accentHex: PALETTE.flagGold, phase: 1.9, yawBias: 0.0 },
  ];

  const TRIS_PER_FLAG = 16;
  const VERTS_PER_FLAG = TRIS_PER_FLAG * 3;
  const flagPositions = new Float32Array(flagSpecs.length * VERTS_PER_FLAG * 3);
  const flagColors = new Float32Array(flagSpecs.length * VERTS_PER_FLAG * 3);

  const flagTriTable: [number, number, number, boolean][] = [
    [0, 2, 3, false],
    [0, 3, 1, false],
    [2, 4, 3, false],
    [2, 8, 4, true],
    [4, 9, 3, true],
    [0, 6, 5, false],
    [0, 1, 6, false],
    [5, 6, 7, false],
    [5, 7, 8, true],
    [7, 6, 9, true],
    [0, 5, 2, false],
    [2, 5, 8, true],
    [1, 3, 6, false],
    [3, 9, 6, true],
    [8, 7, 4, true],
    [4, 7, 9, true],
  ];

  for (let fi = 0; fi < flagSpecs.length; fi++) {
    const spec = flagSpecs[fi];
    const cMain = getCol(spec.mainHex);
    const cAcc = getCol(spec.accentHex);
    const baseVert = fi * VERTS_PER_FLAG;
    for (let ti = 0; ti < TRIS_PER_FLAG; ti++) {
      const co = flagTriTable[ti][3] ? cAcc : cMain;
      for (let k = 0; k < 3; k++) {
        const idx = (baseVert + ti * 3 + k) * 3;
        flagColors[idx + 0] = co.r;
        flagColors[idx + 1] = co.g;
        flagColors[idx + 2] = co.b;
      }
    }
  }

  const flagGeo = new THREE.BufferGeometry();
  const flagPosAttr = new THREE.BufferAttribute(flagPositions, 3);
  flagPosAttr.setUsage(THREE.DynamicDrawUsage);
  flagGeo.setAttribute('position', flagPosAttr);
  flagGeo.setAttribute('color', new THREE.BufferAttribute(flagColors, 3));

  const flagMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const flagMesh = new THREE.Mesh(flagGeo, flagMat);
  flagMesh.name = 'headwind-swallowtail-flags';
  root.add(flagMesh);

  // 4. Semi-Transparent Warm-White Paper Wind-Stream Ribbons (3 * 2 * 2 = 12 tris)
  const STREAM_COUNT = 3;
  const STREAM_SEGS = 2;
  const streamVertCount = STREAM_COUNT * (STREAM_SEGS + 1) * 2;
  const streamPositions = new Float32Array(streamVertCount * 3);
  const streamIndices: number[] = [];
  for (let si = 0; si < STREAM_COUNT; si++) {
    const base = si * (STREAM_SEGS + 1) * 2;
    for (let k = 0; k < STREAM_SEGS; k++) {
      const a = base + k * 2;
      streamIndices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const streamGeo = new THREE.BufferGeometry();
  const streamPosAttr = new THREE.BufferAttribute(streamPositions, 3);
  streamPosAttr.setUsage(THREE.DynamicDrawUsage);
  streamGeo.setAttribute('position', streamPosAttr);
  streamGeo.setIndex(streamIndices);

  const streamMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(PALETTE.cutEdge),
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const streamMesh = new THREE.Mesh(streamGeo, streamMat);
  streamMesh.name = 'headwind-paper-streamlines';
  root.add(streamMesh);

  const HALF_THICK = 0.0016;

  function deformFlagsAndStreams(time: number, gale: number): void {
    const pitchAngle = 0.22 + gale * 0.88;
    const waveSpeed = 2.4 + gale * 5.8;
    const zWaveAmp = 0.025 + gale * 0.068;
    const yWaveAmp = 0.015 + gale * 0.048;
    const xFlutterAmp = 0.012 + gale * 0.028;

    const pts: Vec3[] = new Array(10);

    for (let fi = 0; fi < flagSpecs.length; fi++) {
      const spec = flagSpecs[fi];
      const ax = spec.anchor[0];
      const ay = spec.anchor[1];
      const az = spec.anchor[2];
      const L = spec.length;
      const ph0 = time * waveSpeed + spec.phase;

      const spine = (s: number): Vec3 => {
        const bend = pitchAngle * (0.72 * s + 0.28 * s * s);
        const wave1 = Math.sin(ph0 - s * 4.4);
        const wave2 = Math.cos(ph0 * 1.45 - s * 7.1);
        const dx =
          Math.sin(spec.yawBias) * L * s * 0.24 +
          xFlutterAmp * s * (0.75 * wave1 + 0.25 * wave2);
        const dy = -L * s * Math.cos(bend) + yWaveAmp * s * wave1;
        const dz = L * s * Math.sin(bend) + zWaveAmp * s * (0.8 * wave1 + 0.2 * wave2);
        return [ax + dx, ay + dy, az + dz];
      };

      const p0 = spine(0);
      const pm = spine(0.48);
      const pv = spine(0.76);
      const pt = spine(1.0);

      const normalAt = (pa: Vec3, pb: Vec3): Vec3 => {
        const ty = pb[1] - pa[1];
        const tz = pb[2] - pa[2];
        const nl = Math.hypot(tz, -ty) || 1;
        return [0, tz / nl, -ty / nl];
      };

      const nm = normalAt(p0, pt);
      const nv = normalAt(pm, pt);

      const w0 = spec.halfWidth;
      const wm = spec.halfWidth * 0.92;
      const wt = spec.halfWidth * 0.86;
      const twistM = (0.04 + gale * 0.10) * Math.sin(ph0 - 1.8);
      const twistT = (0.06 + gale * 0.14) * Math.sin(ph0 - 3.2);

      pts[0] = [p0[0] - w0, p0[1], p0[2]];
      pts[1] = [p0[0] + w0, p0[1], p0[2]];

      const lmY = pm[1] - wm * twistM;
      const rmY = pm[1] + wm * twistM;
      pts[2] = [pm[0] - wm, lmY + nm[1] * HALF_THICK, pm[2] + nm[2] * HALF_THICK];
      pts[3] = [pm[0] + wm, rmY + nm[1] * HALF_THICK, pm[2] + nm[2] * HALF_THICK];
      pts[4] = [pv[0], pv[1] + nv[1] * HALF_THICK, pv[2] + nv[2] * HALF_THICK];

      pts[5] = [pm[0] - wm, lmY - nm[1] * HALF_THICK, pm[2] - nm[2] * HALF_THICK];
      pts[6] = [pm[0] + wm, rmY - nm[1] * HALF_THICK, pm[2] - nm[2] * HALF_THICK];
      pts[7] = [pv[0], pv[1] - nv[1] * HALF_THICK, pv[2] - nv[2] * HALF_THICK];

      pts[8] = [pt[0] - wt, pt[1] - wt * twistT, pt[2]];
      pts[9] = [pt[0] + wt, pt[1] + wt * twistT, pt[2]];

      const baseVert = fi * VERTS_PER_FLAG;
      for (let ti = 0; ti < TRIS_PER_FLAG; ti++) {
        const [ia, ib, ic] = flagTriTable[ti];
        const pa = pts[ia];
        const pb = pts[ib];
        const pc = pts[ic];
        const o = (baseVert + ti * 3) * 3;
        flagPositions[o + 0] = pa[0];
        flagPositions[o + 1] = pa[1];
        flagPositions[o + 2] = pa[2];
        flagPositions[o + 3] = pb[0];
        flagPositions[o + 4] = pb[1];
        flagPositions[o + 5] = pb[2];
        flagPositions[o + 6] = pc[0];
        flagPositions[o + 7] = pc[1];
        flagPositions[o + 8] = pc[2];
      }
    }

    flagPosAttr.needsUpdate = true;
    flagGeo.computeVertexNormals();
    flagGeo.computeBoundingBox();
    flagGeo.computeBoundingSphere();

    const streamOffsets: [number, number, number][] = [
      [-0.22, 1.52, -1.55],
      [0.0, 1.38, -0.85],
      [0.22, 1.18, -0.05],
    ];
    const ribbonLen = 1.10 + gale * 0.78;
    const ribbonHalfW = 0.018 + gale * 0.015;
    for (let si = 0; si < STREAM_COUNT; si++) {
      const base = si * (STREAM_SEGS + 1) * 2;
      const [ox, oy, oz] = streamOffsets[si];
      const travel = ((time * (0.55 + gale * 1.45) + si * 0.31) % 1) * 0.55;
      for (let k = 0; k <= STREAM_SEGS; k++) {
        const u = k / STREAM_SEGS;
        const z = oz + travel + u * ribbonLen;
        const y = oy - u * ribbonLen * 0.23 + Math.sin(time * (3.0 + gale * 5.0) + si * 1.7 - u * 4.5) * (0.025 + gale * 0.055);
        const x = ox + Math.cos(time * (2.4 + gale * 4.2) + si * 2.1 - u * 3.8) * (0.03 + gale * 0.05);
        const hw = ribbonHalfW * Math.sin(Math.PI * Math.min(0.95, Math.max(0.12, u)));
        const idxL = (base + k * 2) * 3;
        streamPositions[idxL + 0] = x;
        streamPositions[idxL + 1] = y + hw;
        streamPositions[idxL + 2] = z;
        streamPositions[idxL + 3] = x;
        streamPositions[idxL + 4] = y - hw;
        streamPositions[idxL + 5] = z;
      }
    }
    streamPosAttr.needsUpdate = true;
    streamGeo.computeVertexNormals();
    streamGeo.computeBoundingBox();
    streamGeo.computeBoundingSphere();

    streamMat.opacity = 0.18 + gale * 0.44;
    glowMat.emissiveIntensity = 0.68 + gale * 0.24 + 0.06 * Math.sin(time * (2.5 + gale * 4.0));
  }

  deformFlagsAndStreams(0, 0);

  const baseColliders: ColliderProxy[] = [
    { id: 'colonnade-wall-left', type: 'box', center: [-0.96, 1.32, 0.0], size: [0.28, 2.64, 3.36], solid: true },
    { id: 'colonnade-wall-right', type: 'box', center: [0.96, 1.32, 0.0], size: [0.28, 2.64, 3.36], solid: true },
    { id: 'outrigger-left-front', type: 'box', center: [-1.33, 1.18, 0.72], size: [0.16, 1.96, 0.16], solid: true },
    { id: 'outrigger-right-front', type: 'box', center: [1.33, 1.18, 0.72], size: [0.16, 1.96, 0.16], solid: true },
    { id: 'outrigger-left-upper', type: 'box', center: [-1.33, 1.44, -0.72], size: [0.16, 1.96, 0.16], solid: true },
    { id: 'outrigger-right-upper', type: 'box', center: [1.33, 1.44, -0.72], size: [0.16, 1.96, 0.16], solid: true },
  ];

  const baseWalkable: WalkableSurface[] = [
    { id: 'corridor-lower-landing', minX: -0.76, maxX: 0.76, minZ: 1.34, maxZ: 2.12, minY: 0.14, maxY: 0.14, slopeAxis: 'flat' },
    { id: 'corridor-stone-stairs', minX: -0.76, maxX: 0.76, minZ: -1.00, maxZ: 1.34, minY: 0.14, maxY: 0.72, slopeAxis: 'z' },
    { id: 'corridor-upper-landing', minX: -0.76, maxX: 0.76, minZ: -2.12, maxZ: -1.00, minY: 0.72, maxY: 0.72, slopeAxis: 'flat' },
  ];

  const baseAnchors: NavigationAnchor[] = [
    { id: 'entry-lower', position: [0, 0.14, 1.92], forward: [0, 0.22, -0.975] },
    { id: 'exit-upper', position: [0, 0.72, -1.92], forward: [0, 0, -1] },
    { id: 'wind-emitter-center', position: [0, 1.45, -1.42], forward: [0, -0.21, 0.978] },
  ];

  return {
    id: 'A089',
    name: 'headwind-flags',
    root,
    states,
    getState(): HeadwindFlagsState {
      return currentState;
    },
    setState(state: HeadwindFlagsState, blend = 1): void {
      if (disposed) return;
      if (state !== 'calm-breeze' && state !== 'headwind-gale') return;
      currentState = state;
      targetBlend = state === 'headwind-gale' ? 1 : 0;
      const b = Math.max(0, Math.min(1, blend));
      windBlend = windBlend + (targetBlend - windBlend) * b;
    },
    update(dt: number, elapsed: number): void {
      if (disposed) return;
      const step = Math.min(1, Math.max(0, dt * 4.5));
      windBlend += (targetBlend - windBlend) * step;
      deformFlagsAndStreams(elapsed, windBlend);
    },
    getNavigationMeta(): HeadwindFlagsNavigationMeta {
      const gale = currentState === 'headwind-gale';
      return {
        assetId: 'A089',
        code: 'E25',
        state: currentState,
        windResistanceFactor: gale ? 0.58 : 0.92,
        headwindVector: gale ? [0, -0.22, 1.0] : [0, -0.06, 0.28],
        colliders: baseColliders.map((c) => ({
          id: c.id,
          type: c.type,
          center: [c.center[0], c.center[1], c.center[2]],
          size: [c.size[0], c.size[1], c.size[2]],
          solid: c.solid,
        })),
        walkableSurfaces: baseWalkable.map((w) => ({ ...w })),
        anchors: baseAnchors.map((a) => ({
          id: a.id,
          position: [a.position[0], a.position[1], a.position[2]],
          forward: [a.forward[0], a.forward[1], a.forward[2]],
        })),
      };
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      staticMesh.geometry.dispose();
      staticMat.dispose();
      glowMesh.geometry.dispose();
      glowMat.dispose();
      flagGeo.dispose();
      flagMat.dispose();
      streamGeo.dispose();
      streamMat.dispose();
      root.clear();
    },
  };
}
