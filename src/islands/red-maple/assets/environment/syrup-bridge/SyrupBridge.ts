import * as THREE from 'three';

export const ASSET_ID = 'A086' as const;
export const ASSET_STATES = ['dry', 'syrup'] as const;
export type SyrupBridgeState = (typeof ASSET_STATES)[number];
export type SyrupBridgeDeckMaterial = 'timber' | 'sugar';

export interface SyrupBridgeCollider {
  readonly id: string;
  readonly shape: 'box';
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly active: boolean;
}

export interface SyrupBridgeWalkableSurface {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly archApexY: number;
  readonly archEndY: number;
  readonly material: SyrupBridgeDeckMaterial;
}

export interface SyrupBridgeAnchor {
  readonly id: string;
  readonly role: 'entry-west' | 'entry-east' | 'crown' | 'syrup-hazard';
  readonly position: readonly [number, number, number];
}

export interface SyrupBridgeNavigationMeta {
  readonly assetId: typeof ASSET_ID;
  readonly island: 'red-maple';
  readonly code: 'E22';
  readonly state: SyrupBridgeState;
  readonly deckMaterial: SyrupBridgeDeckMaterial;
  readonly moveSpeedScale: number;
  readonly colliders: SyrupBridgeCollider[];
  readonly walkableSurfaces: SyrupBridgeWalkableSurface[];
  readonly anchors: SyrupBridgeAnchor[];
}

export interface SyrupBridgeInstance {
  readonly id: typeof ASSET_ID;
  readonly root: THREE.Group;
  readonly states: readonly SyrupBridgeState[];
  getState(): SyrupBridgeState;
  setState(state: SyrupBridgeState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): SyrupBridgeNavigationMeta;
  dispose(): void;
}

export const NAVIGATION_META: SyrupBridgeNavigationMeta = {
  assetId: ASSET_ID,
  island: 'red-maple',
  code: 'E22',
  state: 'dry',
  deckMaterial: 'timber',
  moveSpeedScale: 1.0,
  colliders: [
    { id: 'north-arch-railing', shape: 'box', center: [0, 0.58, -0.79], size: [3.04, 0.86, 0.16], active: true },
    { id: 'south-arch-railing', shape: 'box', center: [0, 0.58, 0.79], size: [3.04, 0.86, 0.16], active: true },
    { id: 'abutment-rock-nw', shape: 'box', center: [-1.62, 0.20, -0.80], size: [0.34, 0.40, 0.28], active: true },
    { id: 'abutment-rock-sw', shape: 'box', center: [-1.62, 0.20, 0.80], size: [0.34, 0.40, 0.28], active: true },
    { id: 'abutment-rock-ne', shape: 'box', center: [1.62, 0.20, -0.80], size: [0.34, 0.40, 0.28], active: true },
    { id: 'abutment-rock-se', shape: 'box', center: [1.62, 0.20, 0.80], size: [0.34, 0.40, 0.28], active: true },
  ],
  walkableSurfaces: [
    {
      id: 'arched-bridge-deck',
      minX: -1.70,
      maxX: 1.70,
      minZ: -0.68,
      maxZ: 0.68,
      archApexY: 0.62,
      archEndY: 0.24,
      material: 'timber',
    },
  ],
  anchors: [
    { id: 'bridge-entry-west', role: 'entry-west', position: [-1.62, 0.24, 0.0] },
    { id: 'bridge-entry-east', role: 'entry-east', position: [1.62, 0.24, 0.0] },
    { id: 'bridge-arch-crown', role: 'crown', position: [0.0, 0.62, 0.0] },
    { id: 'syrup-flow-tongue', role: 'syrup-hazard', position: [-0.96, 0.46, 0.22] },
  ],
};

const PAL = {
  plankLight: '#DFB97A',
  plankWarm: '#C89D62',
  plankShadow: '#A67C46',
  paperWhite: '#FAF6EE',
  railRed: '#C85A48',
  railLight: '#DC705C',
  railDark: '#9F4133',
  rockWarm: '#B85E45',
  rockDark: '#934532',
  rockSlate: '#8A7882',
  leafRed: '#D95038',
  leafOrange: '#E57A44',
  leafGold: '#E4A54A',
  syrupMid: '#9B4DCA',
  syrupBright: '#B468E0',
  syrupDeep: '#7633A3',
  swirlLilac: '#F4E6FF',
} as const;

type V3 = readonly [number, number, number];

const ARCH_HALF_SPAN = 1.48;
const ARCH_BASE_Y = 0.24;
const ARCH_RISE_Y = 0.38;

function deckTopY(x: number): number {
  const clamped = Math.max(-ARCH_HALF_SPAN, Math.min(ARCH_HALF_SPAN, x));
  const t = clamped / ARCH_HALF_SPAN;
  return ARCH_BASE_Y + ARCH_RISE_Y * (1 - t * t);
}

function deckSlope(x: number): number {
  const clamped = Math.max(-ARCH_HALF_SPAN, Math.min(ARCH_HALF_SPAN, x));
  return (-2 * ARCH_RISE_Y * clamped) / (ARCH_HALF_SPAN * ARCH_HALF_SPAN);
}

class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly norm: number[] = [];
  private readonly col: number[] = [];
  private readonly colorCache = new Map<string, THREE.Color>();

  private getColor(hex: string): THREE.Color {
    let c = this.colorCache.get(hex);
    if (!c) {
      c = new THREE.Color(hex);
      this.colorCache.set(hex, c);
    }
    return c;
  }

  tri(a: V3, b: V3, c: V3, hex: string, outwardHint?: V3): void {
    let p1 = b;
    let p2 = c;
    const abx = p1[0] - a[0];
    const aby = p1[1] - a[1];
    const abz = p1[2] - a[2];
    const acx = p2[0] - a[0];
    const acy = p2[1] - a[1];
    const acz = p2[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-14) return;
    if (outwardHint) {
      const dot = nx * outwardHint[0] + ny * outwardHint[1] + nz * outwardHint[2];
      if (dot < 0) {
        const tmp = p1;
        p1 = p2;
        p2 = tmp;
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }
    }
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv;
    ny *= inv;
    nz *= inv;
    const col = this.getColor(hex);
    this.pos.push(a[0], a[1], a[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    this.norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    this.col.push(col.r, col.g, col.b, col.r, col.g, col.b, col.r, col.g, col.b);
  }

  quad(a: V3, b: V3, c: V3, d: V3, hex: string, outwardHint: V3): void {
    this.tri(a, b, c, hex, outwardHint);
    this.tri(a, c, d, hex, outwardHint);
  }

  closedBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    colors: { top: string; bottom: string; side: string; altSide?: string },
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const x0 = cx - hx;
    const x1 = cx + hx;
    const y0 = cy - hy;
    const y1 = cy + hy;
    const z0 = cz - hz;
    const z1 = cz + hz;
    const alt = colors.altSide ?? colors.side;

    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], colors.top, [0, 1, 0]);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], colors.bottom, [0, -1, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], colors.side, [0, 0, 1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], colors.side, [0, 0, -1]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], alt, [1, 0, 0]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], alt, [-1, 0, 0]);
  }

  trimTopBox(
    cx: number,
    yBottom: number,
    cz: number,
    sx: number,
    bodyH: number,
    trimH: number,
    sz: number,
    bodyCol: string,
    bodyDark: string,
    trimCol: string,
    topCol?: string,
  ): void {
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    const x0 = cx - hx;
    const x1 = cx + hx;
    const z0 = cz - hz;
    const z1 = cz + hz;
    const y0 = yBottom;
    const y1 = yBottom + bodyH;
    const y2 = y1 + trimH;

    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], bodyDark, [0, -1, 0]);
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], bodyCol, [0, 0, 1]);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], bodyCol, [0, 0, -1]);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], bodyDark, [1, 0, 0]);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], bodyDark, [-1, 0, 0]);

    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y2, z1], [x0, y2, z1], trimCol, [0, 0, 1]);
    this.quad([x1, y1, z0], [x0, y1, z0], [x0, y2, z0], [x1, y2, z0], trimCol, [0, 0, -1]);
    this.quad([x1, y1, z1], [x1, y1, z0], [x1, y2, z0], [x1, y2, z1], trimCol, [1, 0, 0]);
    this.quad([x0, y1, z0], [x0, y1, z1], [x0, y2, z1], [x0, y2, z0], trimCol, [-1, 0, 0]);
    this.quad([x0, y2, z1], [x1, y2, z1], [x1, y2, z0], [x0, y2, z0], topCol ?? trimCol, [0, 1, 0]);
  }

  closedArchBeam(
    xs: readonly number[],
    yTopFn: (x: number) => number,
    height: number,
    z0: number,
    z1: number,
    colors: { top: string; bottom: string; sideZPos: string; sideZNeg: string; endCap: string },
  ): void {
    const n = xs.length;
    for (let i = 0; i < n - 1; i++) {
      const xa = xs[i];
      const xb = xs[i + 1];
      const yaTop = yTopFn(xa);
      const ybTop = yTopFn(xb);
      const yaBot = yaTop - height;
      const ybBot = ybTop - height;

      this.quad([xa, yaTop, z1], [xb, ybTop, z1], [xb, ybTop, z0], [xa, yaTop, z0], colors.top, [0, 1, 0]);
      this.quad([xa, yaBot, z0], [xb, ybBot, z0], [xb, ybBot, z1], [xa, yaBot, z1], colors.bottom, [0, -1, 0]);
      this.quad([xa, yaBot, z1], [xb, ybBot, z1], [xb, ybTop, z1], [xa, yaTop, z1], colors.sideZPos, [0, 0, 1]);
      this.quad([xb, ybBot, z0], [xa, yaBot, z0], [xa, yaTop, z0], [xb, ybTop, z0], colors.sideZNeg, [0, 0, -1]);
    }
    const xStart = xs[0];
    const ysTop = yTopFn(xStart);
    const ysBot = ysTop - height;
    this.quad([xStart, ysBot, z0], [xStart, ysBot, z1], [xStart, ysTop, z1], [xStart, ysTop, z0], colors.endCap, [-1, 0, 0]);

    const xEnd = xs[n - 1];
    const yeTop = yTopFn(xEnd);
    const yeBot = yeTop - height;
    this.quad([xEnd, yeBot, z1], [xEnd, yeBot, z0], [xEnd, yeTop, z0], [xEnd, yeTop, z1], colors.endCap, [1, 0, 0]);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

function buildBridgeStructureGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // 1. Both ends' rocky stone abutments resting at y = 0.000 m with #FAF6EE cut-edge layers
  for (const signX of [-1, 1] as const) {
    const cx = signX * 1.60;
    b.trimTopBox(cx, 0.0, 0.0, 0.36, 0.218, 0.022, 1.76, PAL.rockWarm, PAL.rockDark, PAL.paperWhite, PAL.rockWarm);
    b.closedBox(signX * 1.66, 0.16, -0.82, 0.26, 0.32, 0.24, {
      top: PAL.rockSlate,
      bottom: PAL.rockDark,
      side: PAL.rockSlate,
      altSide: PAL.rockDark,
    });
    b.closedBox(signX * 1.64, 0.14, 0.82, 0.24, 0.28, 0.24, {
      top: PAL.rockWarm,
      bottom: PAL.rockDark,
      side: PAL.rockWarm,
      altSide: PAL.rockDark,
    });
  }

  // 2. Arched segmented honey-wood plank bridge deck (#DFB97A / #C89D62 + #FAF6EE cut-edges)
  const plankCount = 8;
  const xMin = -1.42;
  const xMax = 1.42;
  const stepX = (xMax - xMin) / plankCount;
  const zDeckHalf = 0.725;
  const plankThick = 0.072;

  for (let i = 0; i < plankCount; i++) {
    const xa = xMin + i * stepX + 0.012;
    const xb = xMin + (i + 1) * stepX - 0.012;
    const xm = (xa + xb) * 0.5;
    const ym = deckTopY(xm);
    const slope = deckSlope(xm);
    const dxHalf = (xb - xa) * 0.5;
    const yaTop = ym - slope * dxHalf;
    const ybTop = ym + slope * dxHalf;
    const yaBot = yaTop - plankThick;
    const ybBot = ybTop - plankThick;
    const topCol = i % 2 === 0 ? PAL.plankLight : PAL.plankWarm;

    b.quad([xa, yaTop, zDeckHalf], [xb, ybTop, zDeckHalf], [xb, ybTop, -zDeckHalf], [xa, yaTop, -zDeckHalf], topCol, [-slope, 1, 0]);
    b.quad([xa, yaBot, -zDeckHalf], [xb, ybBot, -zDeckHalf], [xb, ybBot, zDeckHalf], [xa, yaBot, zDeckHalf], PAL.plankShadow, [slope, -1, 0]);
    b.quad([xa, yaBot, zDeckHalf], [xb, ybBot, zDeckHalf], [xb, ybTop, zDeckHalf], [xa, yaTop, zDeckHalf], PAL.paperWhite, [0, 0, 1]);
    b.quad([xb, ybBot, -zDeckHalf], [xa, yaBot, -zDeckHalf], [xa, yaTop, -zDeckHalf], [xb, ybTop, -zDeckHalf], PAL.paperWhite, [0, 0, -1]);
    b.quad([xa, yaBot, -zDeckHalf], [xa, yaBot, zDeckHalf], [xa, yaTop, zDeckHalf], [xa, yaTop, -zDeckHalf], PAL.plankShadow, [-1, 0, 0]);
    b.quad([xb, ybBot, zDeckHalf], [xb, ybBot, -zDeckHalf], [xb, ybTop, -zDeckHalf], [xb, ybTop, zDeckHalf], PAL.plankShadow, [1, 0, 0]);
  }

  // Arched #FAF6EE warm paper-white cut-edge deck curb stringers along z = ±0.712
  const curbXs = [-1.44, -0.72, 0.0, 0.72, 1.44];
  for (const signZ of [-1, 1] as const) {
    const zc0 = signZ > 0 ? 0.695 : -0.730;
    const zc1 = signZ > 0 ? 0.730 : -0.695;
    b.closedArchBeam(
      curbXs,
      (x) => deckTopY(x) + 0.016,
      0.032,
      zc0,
      zc1,
      {
        top: PAL.paperWhite,
        bottom: PAL.plankShadow,
        sideZPos: PAL.paperWhite,
        sideZNeg: PAL.paperWhite,
        endCap: PAL.paperWhite,
      },
    );
  }

  // 3. Both sides' brick-red double-arc arch beams, balusters, and four #FAF6EE square-capped corner posts
  const archXs = [-1.44, -0.86, -0.29, 0.29, 0.86, 1.44];
  for (const signZ of [-1, 1] as const) {
    const zr0 = signZ > 0 ? 0.73 : -0.855;
    const zr1 = signZ > 0 ? 0.855 : -0.73;
    const zMid = (zr0 + zr1) * 0.5;

    b.closedArchBeam(
      archXs,
      (x) => deckTopY(x) + 0.035,
      0.145,
      zr0,
      zr1,
      {
        top: PAL.railLight,
        bottom: PAL.railDark,
        sideZPos: PAL.railRed,
        sideZNeg: PAL.railRed,
        endCap: PAL.railDark,
      },
    );

    b.closedArchBeam(
      archXs,
      (x) => deckTopY(x) + 0.39,
      0.095,
      zr0,
      zr1,
      {
        top: PAL.railLight,
        bottom: PAL.railDark,
        sideZPos: PAL.railRed,
        sideZNeg: PAL.railRed,
        endCap: PAL.railDark,
      },
    );

    for (const bx of [-0.74, 0.0, 0.74]) {
      const yLow = deckTopY(bx) + 0.02;
      const yHigh = deckTopY(bx) + 0.31;
      b.closedBox(bx, (yLow + yHigh) * 0.5, zMid, 0.095, yHigh - yLow, 0.095, {
        top: PAL.railDark,
        bottom: PAL.railDark,
        side: PAL.railRed,
        altSide: PAL.railDark,
      });
    }

    for (const signX of [-1, 1] as const) {
      const px = signX * 1.44;
      b.closedBox(px, 0.37, zMid, 0.175, 0.74, 0.175, {
        top: PAL.railLight,
        bottom: PAL.railDark,
        side: PAL.railRed,
        altSide: PAL.railDark,
      });
      b.closedBox(px, 0.768, zMid, 0.205, 0.056, 0.205, {
        top: PAL.paperWhite,
        bottom: PAL.railDark,
        side: PAL.paperWhite,
        altSide: PAL.paperWhite,
      });
    }
  }

  return b.build();
}

function addClosedPaperMapleLeaf(
  b: MeshBuilder,
  cx: number,
  cy: number,
  cz: number,
  scale: number,
  yaw: number,
  tiltX: number,
  hex: string,
): void {
  const local2D: readonly [number, number][] = [
    [0.0, 0.14],
    [0.11, 0.05],
    [0.07, -0.09],
    [0.0, -0.05],
    [-0.07, -0.09],
    [-0.11, 0.05],
  ];
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  const halfH = 0.011;

  const topPts: V3[] = [];
  const botPts: V3[] = [];
  for (const [lx, lz] of local2D) {
    const sx = lx * scale;
    const sz = lz * scale;
    const rx = sx * cosY - sz * sinY;
    const rz = sx * sinY + sz * cosY;
    const lift = sz * Math.sin(tiltX);
    topPts.push([cx + rx, cy + lift + halfH, cz + rz]);
    botPts.push([cx + rx, cy + lift - halfH, cz + rz]);
  }

  for (let i = 1; i < topPts.length - 1; i++) {
    b.tri(topPts[0], topPts[i], topPts[i + 1], hex, [0, 1, 0]);
    b.tri(botPts[0], botPts[i + 1], botPts[i], PAL.rockDark, [0, -1, 0]);
  }
  for (let i = 0; i < topPts.length; i++) {
    const ni = (i + 1) % topPts.length;
    const mx = (topPts[i][0] + topPts[ni][0]) * 0.5 - cx;
    const mz = (topPts[i][2] + topPts[ni][2]) * 0.5 - cz;
    b.quad(botPts[i], botPts[ni], topPts[ni], topPts[i], PAL.paperWhite, [mx, 0, mz]);
  }
}

function buildMapleLeavesGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  addClosedPaperMapleLeaf(b, -1.58, 0.254, -0.46, 1.05, 0.45, 0.06, PAL.leafRed);
  addClosedPaperMapleLeaf(b, -1.54, 0.254, 0.50, 0.92, -0.75, -0.05, PAL.leafOrange);
  addClosedPaperMapleLeaf(b, 1.56, 0.254, 0.44, 1.08, 1.15, 0.05, PAL.leafRed);
  addClosedPaperMapleLeaf(b, 1.54, 0.254, -0.48, 0.88, -0.35, 0.04, PAL.leafGold);
  return b.build();
}

function syrupCenterZ(x: number): number {
  if (x < -0.45) {
    // Curves organically toward +Z as the viscous tongue flows down the slope toward the droplet at (-1.33, +0.26)
    const u = Math.min(1, (-0.45 - x) / 0.78);
    return -0.06 + 0.30 * (u * u * (3 - 2 * u));
  }
  return 0.13 * Math.sin(x * 2.2 + 0.55);
}

function syrupHalfWidth(x: number): number {
  if (x > 0.72) {
    const u = Math.max(0, Math.min(1, (1.08 - x) / 0.36));
    return 0.10 + 0.36 * Math.sqrt(u);
  }
  if (x >= -0.32) {
    return 0.44 + 0.04 * Math.cos(x * 3.0);
  }
  // Pinched neck transitioning seamlessly into a rounded bulbous 3D syrup tongue down to x = -1.20
  const u = Math.max(0, Math.min(1, (-0.32 - x) / 0.88)); // 0 at neck start, 1 at tongue tip
  const neckAndBulb = 0.44 * Math.pow(1 - u, 1.35) + 0.19 * Math.sin(u * Math.PI) + 0.07 * (1 - u * 0.5);
  return Math.max(0.065, Math.min(0.45, neckAndBulb));
}

function syrupCrownHeight(x: number): number {
  if (x > 0.82) return 0.036 + 0.022 * ((1.08 - x) / 0.26);
  if (x < -0.60) return 0.040 + 0.016 * Math.sin(((x + 1.20) / 0.60) * Math.PI * 0.75);
  return 0.058;
}

function addPentagonalSyrupDroplet(
  b: MeshBuilder,
  cx: number,
  cz: number,
  radius: number,
  height: number,
  rotOffset: number,
): void {
  const sides = 5;
  const botRing: V3[] = [];
  const midRing: V3[] = [];
  const topRing: V3[] = [];

  for (let i = 0; i < sides; i++) {
    const a = rotOffset + (i / sides) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const xOut = cx + ca * radius;
    const zOut = Math.max(-0.66, Math.min(0.66, cz + sa * radius));
    const yDeck = deckTopY(xOut);
    botRing.push([xOut, yDeck - 0.005, zOut]);

    const xMid = cx + ca * radius * 0.88;
    const zMid = Math.max(-0.66, Math.min(0.66, cz + sa * radius * 0.88));
    midRing.push([xMid, deckTopY(xMid) + height * 0.62, zMid]);

    const xTop = cx + ca * radius * 0.44;
    const zTop = Math.max(-0.66, Math.min(0.66, cz + sa * radius * 0.44));
    topRing.push([xTop, deckTopY(xTop) + height * 0.94, zTop]);
  }

  const botCenter: V3 = [cx, deckTopY(cx) - 0.005, cz];
  const crownApex: V3 = [cx, deckTopY(cx) + height, cz];

  for (let i = 0; i < sides; i++) {
    const ni = (i + 1) % sides;
    const rx = (botRing[i][0] + botRing[ni][0]) * 0.5 - cx;
    const rz = (botRing[i][2] + botRing[ni][2]) * 0.5 - cz;
    b.tri(botCenter, botRing[ni], botRing[i], PAL.syrupDeep, [0, -1, 0]);
    b.quad(botRing[i], botRing[ni], midRing[ni], midRing[i], PAL.syrupDeep, [rx, 0.35, rz]);
    b.quad(midRing[i], midRing[ni], topRing[ni], topRing[i], PAL.syrupMid, [rx * 0.5, 0.85, rz * 0.5]);
    b.tri(topRing[i], topRing[ni], crownApex, PAL.syrupBright, [0, 1, 0]);
  }
}

function buildSyrupLayerGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // Strictly inside |z| <= 0.64 <= 0.68 m; hugs curved planks seamlessly down into the flowing 3D tongue!
  const xs = [-1.20, -1.04, -0.84, -0.60, -0.34, -0.06, 0.24, 0.56, 0.86, 1.06];
  const sections: V3[][] = [];

  for (const x of xs) {
    const zc = syrupCenterZ(x);
    const w = syrupHalfWidth(x);
    const h = syrupCrownHeight(x);
    const zL = Math.max(-0.64, zc - w);
    const zLS = Math.max(-0.64, zc - w * 0.72);
    const zM = Math.max(-0.64, Math.min(0.64, zc));
    const zRS = Math.min(0.64, zc + w * 0.72);
    const zR = Math.min(0.64, zc + w);
    const yDeck = deckTopY(x);

    sections.push([
      [x, yDeck - 0.005, zL],
      [x, yDeck + h * 0.72, zLS],
      [x, yDeck + h, zM],
      [x, yDeck + h * 0.72, zRS],
      [x, yDeck - 0.005, zR],
    ]);
  }

  for (let i = 0; i < sections.length - 1; i++) {
    const sA = sections[i];
    const sB = sections[i + 1];
    b.quad(sA[0], sB[0], sB[1], sA[1], PAL.syrupDeep, [0, 0.45, -1]);
    b.quad(sA[1], sB[1], sB[2], sA[2], i % 2 === 0 ? PAL.syrupMid : PAL.syrupBright, [0, 1, -0.25]);
    b.quad(sA[2], sB[2], sB[3], sA[3], i % 2 === 0 ? PAL.syrupBright : PAL.syrupMid, [0, 1, 0.25]);
    b.quad(sA[3], sB[3], sB[4], sA[4], PAL.syrupDeep, [0, 0.45, 1]);
    b.quad(sA[0], sA[4], sB[4], sB[0], PAL.syrupDeep, [0, -1, 0]);
  }

  const tip = sections[0];
  b.tri(tip[0], tip[1], tip[2], PAL.syrupMid, [-1, 0.3, 0]);
  b.tri(tip[0], tip[2], tip[4], PAL.syrupDeep, [-1, 0.2, 0]);
  b.tri(tip[2], tip[3], tip[4], PAL.syrupMid, [-1, 0.3, 0]);

  const tail = sections[sections.length - 1];
  b.tri(tail[0], tail[2], tail[1], PAL.syrupMid, [1, 0.3, 0]);
  b.tri(tail[0], tail[4], tail[2], PAL.syrupDeep, [1, 0.2, 0]);
  b.tri(tail[2], tail[4], tail[3], PAL.syrupMid, [1, 0.3, 0]);

  // Independent rounded pentagonal (5-sided) syrup droplet puddles inside |z| <= 0.42
  addPentagonalSyrupDroplet(b, -1.33, 0.27, 0.128, 0.046, 0.2);
  addPentagonalSyrupDroplet(b, 1.20, -0.20, 0.092, 0.036, 0.8);

  return b.build();
}

function addClosedUpwardRibbon(
  b: MeshBuilder,
  pts: readonly { x: number; z: number; halfW: number }[],
  ySurfaceFn: (x: number) => number,
  hexPrimary: string,
  hexSecondary: string,
): void {
  const leftBot: V3[] = [];
  const rightBot: V3[] = [];
  const crownTop: V3[] = [];

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;

    const xl = p.x + nx * p.halfW;
    const zl = Math.max(-0.64, Math.min(0.64, p.z + nz * p.halfW));
    const xr = p.x - nx * p.halfW;
    const zr = Math.max(-0.64, Math.min(0.64, p.z - nz * p.halfW));

    const yBase = ySurfaceFn(p.x) - 0.002;
    const yPeak = ySurfaceFn(p.x) + 0.015;
    leftBot.push([xl, yBase, zl]);
    rightBot.push([xr, yBase, zr]);
    crownTop.push([p.x, yPeak, Math.max(-0.64, Math.min(0.64, p.z))]);
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const col = i % 2 === 0 ? hexPrimary : hexSecondary;
    b.quad(leftBot[i], leftBot[i + 1], crownTop[i + 1], crownTop[i], col, [0, 1, 0]);
    b.quad(crownTop[i], crownTop[i + 1], rightBot[i + 1], rightBot[i], col, [0, 1, 0]);
    b.quad(leftBot[i], rightBot[i], rightBot[i + 1], leftBot[i + 1], hexSecondary, [0, -1, 0]);
  }
  const last = pts.length - 1;
  b.tri(leftBot[0], crownTop[0], rightBot[0], hexPrimary, [0, 1, 0]);
  b.tri(leftBot[last], rightBot[last], crownTop[last], hexPrimary, [0, 1, 0]);
}

function buildSyrupHighlightGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // 1. Spiral gloss highlight ribbon (#FAF6EE / #F4E6FF) with strictly +Y top normals
  const spiralPts: { x: number; z: number; halfW: number }[] = [];
  const spiralSteps = 8;
  for (let i = 0; i <= spiralSteps; i++) {
    const u = i / spiralSteps;
    const theta = u * Math.PI * 2.35 + 0.35;
    const rad = 0.045 + u * 0.22;
    const x = 0.18 + Math.cos(theta) * rad * 1.25;
    const z = syrupCenterZ(x) + Math.sin(theta) * rad * 0.85;
    const halfW = 0.017 + 0.018 * Math.sin(u * Math.PI);
    spiralPts.push({ x, z, halfW });
  }
  addClosedUpwardRibbon(
    b,
    spiralPts,
    (x) => deckTopY(x) + syrupCrownHeight(x) * 0.94,
    PAL.paperWhite,
    PAL.swirlLilac,
  );

  // 2. Flowing S-curve gloss streak down the slope-hugging 3D syrup tongue
  const tonguePts: { x: number; z: number; halfW: number }[] = [];
  const tongueXs = [-0.42, -0.68, -0.92, -1.12];
  for (let i = 0; i < tongueXs.length; i++) {
    const x = tongueXs[i];
    const u = i / (tongueXs.length - 1);
    const z = syrupCenterZ(x);
    const halfW = 0.015 + 0.014 * Math.sin(u * Math.PI);
    tonguePts.push({ x, z, halfW });
  }
  addClosedUpwardRibbon(
    b,
    tonguePts,
    (x) => deckTopY(x) + syrupCrownHeight(x) * 0.93,
    PAL.swirlLilac,
    PAL.paperWhite,
  );

  // 3. Strictly +Y specular caps on the two pentagonal droplets
  const dropSpecs: readonly { cx: number; cz: number; h: number; r: number }[] = [
    { cx: -1.33, cz: 0.27, h: 0.048, r: 0.038 },
    { cx: 1.20, cz: -0.20, h: 0.038, r: 0.028 },
  ];
  for (const d of dropSpecs) {
    const yBase = deckTopY(d.cx) + d.h - 0.004;
    const yPeak = yBase + 0.011;
    const p0: V3 = [d.cx - d.r, yBase, d.cz - d.r * 0.5];
    const p1: V3 = [d.cx + d.r, yBase, d.cz - d.r * 0.4];
    const p2: V3 = [d.cx + 0.005, yBase, d.cz + d.r];
    const apex: V3 = [d.cx, yPeak, d.cz];
    b.tri(p0, p1, apex, PAL.paperWhite, [0, 1, 0]);
    b.tri(p1, p2, apex, PAL.paperWhite, [0, 1, 0]);
    b.tri(p2, p0, apex, PAL.swirlLilac, [0, 1, 0]);
    b.tri(p0, p2, p1, PAL.swirlLilac, [0, -1, 0]);
  }

  return b.build();
}

export function createSyrupBridge(): SyrupBridgeInstance {
  const root = new THREE.Group();
  root.name = 'A086-syrup-bridge';

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const bridgeMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const syrupMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.20,
      metalness: 0.06,
      emissive: new THREE.Color('#3B135C'),
      emissiveIntensity: 0.18,
      side: THREE.DoubleSide,
    }),
  );

  const highlightMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.16,
      metalness: 0.04,
      emissive: new THREE.Color('#EAD6FF'),
      emissiveIntensity: 0.30,
      side: THREE.DoubleSide,
    }),
  );

  const bridgeMesh = new THREE.Mesh(trackGeo(buildBridgeStructureGeometry()), bridgeMat);
  bridgeMesh.name = 'maple-arch-bridge';
  root.add(bridgeMesh);

  const leavesMesh = new THREE.Mesh(trackGeo(buildMapleLeavesGeometry()), bridgeMat);
  leavesMesh.name = 'paper-maple-leaves';
  root.add(leavesMesh);

  const syrupGroup = new THREE.Group();
  syrupGroup.name = 'syrup-state-layer';
  const syrupBodyMesh = new THREE.Mesh(trackGeo(buildSyrupLayerGeometry()), syrupMat);
  syrupBodyMesh.name = 'viscous-purple-syrup';
  const syrupHighlightMesh = new THREE.Mesh(trackGeo(buildSyrupHighlightGeometry()), highlightMat);
  syrupHighlightMesh.name = 'syrup-spiral-highlights';
  syrupGroup.add(syrupBodyMesh, syrupHighlightMesh);
  root.add(syrupGroup);

  let currentState: SyrupBridgeState = 'dry';
  let currentBlend = 0;
  let simTime = 0;
  let disposed = false;

  function applyPose(): void {
    if (disposed) return;
    const syrupBlend = currentState === 'syrup' ? currentBlend : 1 - currentBlend;
    const b = Math.max(0, Math.min(1, syrupBlend));

    syrupGroup.visible = b > 0.03;
    const pulse = 1 + 0.012 * Math.sin(simTime * 2.8) * b;
    syrupGroup.scale.set(0.75 + 0.25 * b, (0.3 + 0.7 * b) * pulse, 0.75 + 0.25 * b);
    syrupGroup.position.set(0, (1 - b) * 0.14, 0);

    syrupMat.emissiveIntensity = 0.12 + 0.12 * b * (0.8 + 0.2 * Math.sin(simTime * 2.8));
    highlightMat.emissiveIntensity = 0.22 + 0.20 * b * (0.75 + 0.25 * Math.cos(simTime * 3.4));
  }

  applyPose();

  return {
    id: ASSET_ID,
    root,
    states: ASSET_STATES,
    getState(): SyrupBridgeState {
      return currentState;
    },
    setState(state: SyrupBridgeState, blend = 1): void {
      if (disposed) return;
      if (!ASSET_STATES.includes(state)) return;
      currentState = state;
      currentBlend = Math.max(0, Math.min(1, blend));
      applyPose();
    },
    update(dt: number, elapsed?: number): void {
      if (disposed) return;
      simTime = typeof elapsed === 'number' ? elapsed : simTime + dt;
      applyPose();
    },
    getNavigationMeta(): SyrupBridgeNavigationMeta {
      const deckMat: SyrupBridgeDeckMaterial = currentState === 'syrup' ? 'sugar' : 'timber';
      return {
        assetId: ASSET_ID,
        island: 'red-maple',
        code: 'E22',
        state: currentState,
        deckMaterial: deckMat,
        moveSpeedScale: currentState === 'syrup' ? 0.58 : 1.0,
        colliders: NAVIGATION_META.colliders.map((c) => ({
          id: c.id,
          shape: c.shape,
          center: [c.center[0], c.center[1], c.center[2]],
          size: [c.size[0], c.size[1], c.size[2]],
          active: c.active,
        })),
        walkableSurfaces: NAVIGATION_META.walkableSurfaces.map((w) => ({
          id: w.id,
          minX: w.minX,
          maxX: w.maxX,
          minZ: w.minZ,
          maxZ: w.maxZ,
          archApexY: w.archApexY,
          archEndY: w.archEndY,
          material: deckMat,
        })),
        anchors: NAVIGATION_META.anchors.map((a) => ({
          id: a.id,
          role: a.role,
          position: [a.position[0], a.position[1], a.position[2]],
        })),
      };
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      geometries.length = 0;
      materials.length = 0;
      root.clear();
    },
  };
}
