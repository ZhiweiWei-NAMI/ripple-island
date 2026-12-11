import * as THREE from 'three';

export const ASSET_ID = 'A085' as const;
export const ASSET_STATES = ['dormant', 'resonating'] as const;
export type BellForgeState = (typeof ASSET_STATES)[number];

export interface BellForgeCollider {
  readonly id: string;
  readonly shape: 'box';
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly active: boolean;
}

export interface BellForgeWalkableSurface {
  readonly id: string;
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly elevationY: number;
  readonly material: 'stone';
  readonly active: boolean;
}

export interface BellForgeAnchor {
  readonly id: string;
  readonly role: 'interaction' | 'resonance' | 'shortcut-top' | 'shortcut-bottom' | 'prop';
  readonly position: readonly [number, number, number];
}

export interface BellForgeNavigationMeta {
  readonly assetId: typeof ASSET_ID;
  readonly island: 'purple-bell';
  readonly code: 'E21';
  readonly state: BellForgeState;
  readonly shortcutUnlocked: boolean;
  readonly colliders: BellForgeCollider[];
  readonly walkableSurfaces: BellForgeWalkableSurface[];
  readonly anchors: BellForgeAnchor[];
}

export interface BellForgeInstance {
  readonly id: typeof ASSET_ID;
  readonly root: THREE.Group;
  readonly states: readonly BellForgeState[];
  getState(): BellForgeState;
  setState(state: BellForgeState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): BellForgeNavigationMeta;
  dispose(): void;
}

export const NAVIGATION_META: BellForgeNavigationMeta = {
  assetId: ASSET_ID,
  island: 'purple-bell',
  code: 'E21',
  state: 'dormant',
  shortcutUnlocked: false,
  colliders: [
    { id: 'pedestal-core', shape: 'box', center: [0, 0.24, 0.05], size: [2.72, 0.48, 1.88], active: true },
    { id: 'bell-rack-west', shape: 'box', center: [-1.14, 1.36, -0.08], size: [0.32, 1.76, 0.32], active: true },
    { id: 'bell-rack-east', shape: 'box', center: [1.14, 1.36, -0.08], size: [0.32, 1.76, 0.32], active: true },
    { id: 'rear-arch-latch', shape: 'box', center: [0, 1.12, -0.68], size: [1.32, 0.96, 0.28], active: true },
  ],
  walkableSurfaces: [
    { id: 'forge-lower-terrace', minX: -1.36, maxX: 1.36, minZ: -0.82, maxZ: 0.96, elevationY: 0.22, material: 'stone', active: true },
    { id: 'forge-upper-deck', minX: -1.16, maxX: 1.16, minZ: -0.78, maxZ: 0.80, elevationY: 0.48, material: 'stone', active: true },
    { id: 'rear-shortcut-steps', minX: -0.52, maxX: 0.52, minZ: -1.80, maxZ: -0.82, elevationY: 0.0, material: 'stone', active: false },
  ],
  anchors: [
    { id: 'tuning-handwheel', role: 'interaction', position: [-0.14, 0.90, 0.56] },
    { id: 'mallet-rack', role: 'prop', position: [-0.80, 0.58, 0.50] },
    { id: 'crystal-cluster', role: 'resonance', position: [0.80, 0.62, 0.50] },
    { id: 'three-bells-focus', role: 'resonance', position: [0, 1.54, -0.08] },
    { id: 'shortcut-top', role: 'shortcut-top', position: [0, 0.48, -0.82] },
    { id: 'shortcut-bottom', role: 'shortcut-bottom', position: [0, 0.0, -1.78] },
  ],
};

const PAL = {
  stoneMid: '#7C688A',
  stoneDark: '#624D7D',
  stoneLight: '#9C849C',
  paperWhite: '#FAF6EE',
  walnut: '#6B4C38',
  walnutDark: '#523828',
  bronzeDeep: '#9E7035',
  bronzeCavity: '#69461C',
  brassBright: '#E9C477',
  brassWarm: '#D4A95E',
  waveAmber: '#FFD598',
  malletRed: '#C85A48',
  crystalMid: '#9B6EE2',
  crystalLight: '#C59EFF',
  crystalDark: '#6D45AD',
} as const;

type V3 = readonly [number, number, number];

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

  revolveClosed(
    cx: number,
    cz: number,
    sides: number,
    rotOffset: number,
    scaleX: number,
    scaleZ: number,
    pts: readonly { r: number; y: number }[],
    segColors: readonly string[],
    altSegColors?: readonly string[],
  ): void {
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[k];
      const p1 = pts[k + 1];
      const dr = p1.r - p0.r;
      const dy = p1.y - p0.y;
      if (Math.abs(dr) < 1e-9 && Math.abs(dy) < 1e-9) continue;

      for (let i = 0; i < sides; i++) {
        const a0 = rotOffset + (i / sides) * Math.PI * 2;
        const a1 = rotOffset + ((i + 1) / sides) * Math.PI * 2;
        const am = (a0 + a1) * 0.5;
        const c0 = Math.cos(a0);
        const s0 = Math.sin(a0);
        const c1 = Math.cos(a1);
        const s1 = Math.sin(a1);
        const cm = Math.cos(am);
        const sm = Math.sin(am);
        const radialLen = -dy;
        const hint: V3 = [(cm * radialLen) / scaleX, dr, (sm * radialLen) / scaleZ];
        const col = (altSegColors && i % 2 === 1 ? altSegColors[k] : undefined) ?? segColors[k];

        if (p0.r <= 1e-6) {
          const topCenter: V3 = [cx, p0.y, cz];
          const v0: V3 = [cx + c0 * p1.r * scaleX, p1.y, cz + s0 * p1.r * scaleZ];
          const v1: V3 = [cx + c1 * p1.r * scaleX, p1.y, cz + s1 * p1.r * scaleZ];
          this.tri(topCenter, v0, v1, col, hint);
        } else if (p1.r <= 1e-6) {
          const v0: V3 = [cx + c0 * p0.r * scaleX, p0.y, cz + s0 * p0.r * scaleZ];
          const v1: V3 = [cx + c1 * p0.r * scaleX, p0.y, cz + s1 * p0.r * scaleZ];
          const botCenter: V3 = [cx, p1.y, cz];
          this.tri(v0, botCenter, v1, col, hint);
        } else {
          const u0: V3 = [cx + c0 * p0.r * scaleX, p0.y, cz + s0 * p0.r * scaleZ];
          const u1: V3 = [cx + c1 * p0.r * scaleX, p0.y, cz + s1 * p0.r * scaleZ];
          const v1: V3 = [cx + c1 * p1.r * scaleX, p1.y, cz + s1 * p1.r * scaleZ];
          const v0: V3 = [cx + c0 * p1.r * scaleX, p1.y, cz + s0 * p1.r * scaleZ];
          this.quad(u0, v0, v1, u1, col, hint);
        }
      }
    }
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

function addHexTierWithCutEdge(
  b: MeshBuilder,
  cx: number,
  cz: number,
  yBot: number,
  stoneH: number,
  trimH: number,
  rBot: number,
  rTop: number,
  scaleX: number,
  scaleZ: number,
  topDeckCol: string,
): void {
  const yTrim = yBot + stoneH;
  const yTop = yTrim + trimH;
  const sides = 6;
  const botPts: V3[] = [];
  const midPts: V3[] = [];
  const topPts: V3[] = [];

  for (let i = 0; i < sides; i++) {
    const a = Math.PI / 6 + (i / sides) * Math.PI * 2;
    const ca = Math.cos(a) * scaleX;
    const sa = Math.sin(a) * scaleZ;
    botPts.push([cx + ca * rBot, yBot, cz + sa * rBot]);
    midPts.push([cx + ca * rTop, yTrim, cz + sa * rTop]);
    topPts.push([cx + ca * rTop, yTop, cz + sa * rTop]);
  }

  for (let i = 1; i < sides - 1; i++) {
    b.tri(botPts[0], botPts[i + 1], botPts[i], PAL.stoneDark, [0, -1, 0]);
    b.tri(topPts[0], topPts[i], topPts[i + 1], topDeckCol, [0, 1, 0]);
  }
  for (let i = 0; i < sides; i++) {
    const ni = (i + 1) % sides;
    const mx = (topPts[i][0] + topPts[ni][0]) * 0.5 - cx;
    const mz = (topPts[i][2] + topPts[ni][2]) * 0.5 - cz;
    const stoneCol = i % 2 === 0 ? PAL.stoneMid : PAL.stoneDark;
    b.quad(botPts[i], midPts[i], midPts[ni], botPts[ni], stoneCol, [mx, 0.1, mz]);
    b.quad(midPts[i], topPts[i], topPts[ni], midPts[ni], PAL.paperWhite, [mx, 0, mz]);
  }
}

function buildStaticBaseArchAndRack(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // Two-tier smoky-purple hexagonal polyhedral stone pedestal with 2.2 cm (0.022 m) #FAF6EE cut-edge layers
  addHexTierWithCutEdge(b, 0, 0.06, 0.0, 0.198, 0.022, 1.04, 1.0, 1.56, 1.01, PAL.paperWhite);
  addHexTierWithCutEdge(b, 0, 0.06, 0.22, 0.238, 0.022, 0.87, 0.85, 1.56, 1.01, PAL.stoneLight);

  // Front approach stone step (+Z) resting at y = 0.000 m with #FAF6EE top cut-edge
  b.closedBox(0, 0.07, 1.02, 1.08, 0.14, 0.28, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });

  // Rear smoky-purple stone dungeon arch (#7C688A / #624D7D / #9C849C)
  b.closedBox(-0.84, 1.18, -0.68, 0.32, 1.40, 0.28, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });
  b.closedBox(0.84, 1.18, -0.68, 0.32, 1.40, 0.28, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });

  // Closed 8-vertex arch lintel with integrated #FAF6EE central keystone bay
  const zF = -0.54;
  const zB = -0.82;
  const archPoly: readonly [number, number][] = [
    [-1.00, 1.88],
    [-0.66, 1.88],
    [-0.24, 2.12],
    [0.24, 2.12],
    [0.66, 1.88],
    [1.00, 1.88],
    [0.42, 2.46],
    [-0.42, 2.46],
  ];
  const archQuads: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]][] = [
    [archPoly[0], archPoly[1], archPoly[2], archPoly[7]],
    [archPoly[7], archPoly[2], archPoly[3], archPoly[6]],
    [archPoly[6], archPoly[3], archPoly[4], archPoly[5]],
  ];
  for (let qi = 0; qi < archQuads.length; qi++) {
    const [q0, q1, q2, q3] = archQuads[qi];
    const fCol = qi === 1 ? PAL.paperWhite : PAL.stoneMid;
    const bCol = qi === 1 ? PAL.paperWhite : PAL.stoneDark;
    b.quad([q0[0], q0[1], zF], [q1[0], q1[1], zF], [q2[0], q2[1], zF], [q3[0], q3[1], zF], fCol, [0, 0, 1]);
    b.quad([q3[0], q3[1], zB], [q2[0], q2[1], zB], [q1[0], q1[1], zB], [q0[0], q0[1], zB], bCol, [0, 0, -1]);
  }
  for (let ei = 0; ei < archPoly.length; ei++) {
    const pA = archPoly[ei];
    const pB = archPoly[(ei + 1) % archPoly.length];
    const dx = pB[0] - pA[0];
    const dy = pB[1] - pA[1];
    const col = ei === 6 ? PAL.paperWhite : ei >= 5 ? PAL.stoneLight : ei >= 1 && ei <= 3 ? PAL.stoneDark : PAL.stoneMid;
    b.quad([pA[0], pA[1], zF], [pA[0], pA[1], zB], [pB[0], pB[1], zB], [pB[0], pB[1], zF], col, [dy, -dx, 0]);
  }

  // Walnut & aged-bronze bell rack
  b.closedBox(-1.14, 0.60, -0.08, 0.34, 0.24, 0.34, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });
  b.closedBox(1.14, 0.60, -0.08, 0.34, 0.24, 0.34, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });
  b.closedBox(-1.14, 1.50, -0.08, 0.19, 1.56, 0.19, {
    top: PAL.bronzeDeep,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.walnutDark,
  });
  b.closedBox(1.14, 1.50, -0.08, 0.19, 1.56, 0.19, {
    top: PAL.bronzeDeep,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.walnutDark,
  });
  b.closedBox(0, 2.21, -0.08, 2.62, 0.18, 0.22, {
    top: PAL.paperWhite,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.bronzeDeep,
  });

  // Front tuning winch plinth & bronze axle bracket
  b.closedBox(-0.14, 0.59, 0.56, 0.38, 0.22, 0.36, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });
  b.closedBox(-0.14, 0.82, 0.56, 0.10, 0.24, 0.16, {
    top: PAL.bronzeDeep,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.bronzeDeep,
  });

  // Mallet rack & red-white striped bell striker mallet (#FAF6EE | #C85A48 | #FAF6EE)
  b.closedBox(-0.80, 0.54, 0.48, 0.30, 0.12, 0.18, {
    top: PAL.stoneLight,
    bottom: PAL.stoneDark,
    side: PAL.walnut,
    altSide: PAL.walnutDark,
  });
  b.closedBox(-0.74, 0.62, 0.48, 0.34, 0.048, 0.048, {
    top: PAL.walnut,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.walnutDark,
  });
  const mx0 = -0.975;
  const mx1 = -0.865;
  const my0 = 0.575;
  const my1 = 0.685;
  const zs = [0.39, 0.44, 0.52, 0.57];
  const mCols = [PAL.paperWhite, PAL.malletRed, PAL.paperWhite];
  b.quad([mx0, my0, zs[0]], [mx0, my1, zs[0]], [mx1, my1, zs[0]], [mx1, my0, zs[0]], PAL.paperWhite, [0, 0, -1]);
  b.quad([mx0, my0, zs[3]], [mx1, my0, zs[3]], [mx1, my1, zs[3]], [mx0, my1, zs[3]], PAL.paperWhite, [0, 0, 1]);
  for (let bi = 0; bi < 3; bi++) {
    const za = zs[bi];
    const zb = zs[bi + 1];
    const mc = mCols[bi];
    b.quad([mx0, my1, zb], [mx1, my1, zb], [mx1, my1, za], [mx0, my1, za], mc, [0, 1, 0]);
    b.quad([mx0, my0, za], [mx1, my0, za], [mx1, my0, zb], [mx0, my0, zb], mc, [0, -1, 0]);
    b.quad([mx1, my0, zb], [mx1, my0, za], [mx1, my1, za], [mx1, my1, zb], mc, [1, 0, 0]);
    b.quad([mx0, my0, za], [mx0, my0, zb], [mx0, my1, zb], [mx0, my1, za], mc, [-1, 0, 0]);
  }

  return b.build();
}

function buildOctagonalBellGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // Closed triangular-prism aged-bronze suspension clevis at pivot (0, 0, 0)
  const cZ0 = -0.036;
  const cZ1 = 0.036;
  const pTop: V3 = [0, 0.01, cZ0];
  const pBL: V3 = [-0.045, -0.105, cZ0];
  const pBR: V3 = [0.045, -0.105, cZ0];
  const qTop: V3 = [0, 0.01, cZ1];
  const qBL: V3 = [-0.045, -0.105, cZ1];
  const qBR: V3 = [0.045, -0.105, cZ1];
  b.tri(pTop, pBR, pBL, PAL.bronzeDeep, [0, 0, -1]);
  b.tri(qTop, qBL, qBR, PAL.bronzeDeep, [0, 0, 1]);
  b.quad(pTop, qTop, qBL, pBL, PAL.bronzeDeep, [-1, 0.4, 0]);
  b.quad(pTop, pBR, qBR, qTop, PAL.bronzeDeep, [1, 0.4, 0]);
  b.quad(pBL, qBL, qBR, pBR, PAL.bronzeDeep, [0, -1, 0]);

  // Watertight 8-sided (octagonal) warm golden-brass bell (#E9C477 / #D4A95E):
  // Includes #9E7035 deep-bronze hoop band, closed inward-turned #FAF6EE mouth ring,
  // and sealed #69461C deep-bronze inner cavity ceiling!
  b.revolveClosed(
    0,
    0,
    8,
    Math.PI / 8,
    1,
    1,
    [
      { r: 0.0, y: -0.095 },
      { r: 0.152, y: -0.155 }, // octagonal #9E7035 / #D4A95E bronze-gold crown collar
      { r: 0.196, y: -0.405 }, // warm golden-brass octagonal waist
      { r: 0.218, y: -0.458 }, // protruding #9E7035 deep-bronze hoop band
      { r: 0.292, y: -0.592 }, // flared golden-brass octagonal sound-bow
      { r: 0.218, y: -0.618 }, // #FAF6EE closed inward-turned mouth bottom ring
      { r: 0.0, y: -0.40 },    // closed #69461C deep-bronze inner cavity ceiling
    ],
    [
      PAL.bronzeDeep,
      PAL.brassBright,
      PAL.bronzeDeep,
      PAL.brassBright,
      PAL.paperWhite,
      PAL.bronzeCavity,
    ],
    [
      PAL.brassWarm,
      PAL.brassWarm,
      PAL.bronzeDeep,
      PAL.brassWarm,
      PAL.paperWhite,
      PAL.bronzeCavity,
    ],
  );

  // Closed golden brass clapper peeking below the bell mouth
  b.revolveClosed(
    0,
    0,
    3,
    Math.PI / 6,
    1,
    1,
    [
      { r: 0.0, y: -0.52 },
      { r: 0.065, y: -0.635 },
      { r: 0.0, y: -0.695 },
    ],
    [PAL.brassWarm, PAL.brassBright],
  );

  return b.build();
}

function buildClosedHandwheelGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  const sides = 5;
  const rOut = 0.235;
  const rIn = 0.158;
  const xL = -0.032;
  const xR = 0.032;

  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2 - Math.PI * 0.5;
    const a1 = ((i + 1) / sides) * Math.PI * 2 - Math.PI * 0.5;
    const am = (a0 + a1) * 0.5;
    const cy0 = Math.cos(a0);
    const sz0 = Math.sin(a0);
    const cy1 = Math.cos(a1);
    const sz1 = Math.sin(a1);
    const cym = Math.cos(am);
    const szm = Math.sin(am);

    const outL0: V3 = [xL, cy0 * rOut, sz0 * rOut];
    const outL1: V3 = [xL, cy1 * rOut, sz1 * rOut];
    const outR0: V3 = [xR, cy0 * rOut, sz0 * rOut];
    const outR1: V3 = [xR, cy1 * rOut, sz1 * rOut];

    const inL0: V3 = [xL, cy0 * rIn, sz0 * rIn];
    const inL1: V3 = [xL, cy1 * rIn, sz1 * rIn];
    const inR0: V3 = [xR, cy0 * rIn, sz0 * rIn];
    const inR1: V3 = [xR, cy1 * rIn, sz1 * rIn];

    b.quad(outL0, outR0, outR1, outL1, i % 2 === 0 ? PAL.brassBright : PAL.brassWarm, [0, cym, szm]);
    b.quad(inL0, inL1, inR1, inR0, PAL.bronzeDeep, [0, -cym, -szm]);
    b.quad(inR0, outR0, outR1, inR1, PAL.brassBright, [1, 0, 0]);
    b.quad(inL0, inL1, outL1, outL0, PAL.brassWarm, [-1, 0, 0]);
  }

  b.closedBox(0, 0, 0, 0.044, 0.35, 0.044, {
    top: PAL.brassBright,
    bottom: PAL.brassWarm,
    side: PAL.bronzeDeep,
    altSide: PAL.brassWarm,
  });
  b.closedBox(0, 0, 0, 0.044, 0.044, 0.35, {
    top: PAL.brassBright,
    bottom: PAL.brassWarm,
    side: PAL.bronzeDeep,
    altSide: PAL.brassWarm,
  });
  b.closedBox(0, 0, 0, 0.16, 0.088, 0.088, {
    top: PAL.bronzeDeep,
    bottom: PAL.bronzeDeep,
    side: PAL.bronzeDeep,
    altSide: PAL.paperWhite,
  });
  b.closedBox(0.064, 0.155, 0, 0.068, 0.072, 0.062, {
    top: PAL.brassBright,
    bottom: PAL.bronzeDeep,
    side: PAL.brassWarm,
    altSide: PAL.brassBright,
  });
  b.closedBox(0.145, 0.155, 0, 0.15, 0.052, 0.052, {
    top: PAL.walnut,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.paperWhite,
  });

  return b.build();
}

function buildCrystalClusterGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  b.closedBox(0, 0.045, 0, 0.32, 0.09, 0.32, {
    top: PAL.paperWhite,
    bottom: PAL.stoneDark,
    side: PAL.stoneMid,
    altSide: PAL.stoneDark,
  });

  const specs: readonly { x: number; z: number; r: number; h: number; tiltX: number; tiltZ: number }[] = [
    { x: 0.0, z: 0.0, r: 0.082, h: 0.35, tiltX: 0.04, tiltZ: -0.05 },
    { x: -0.085, z: 0.055, r: 0.060, h: 0.25, tiltX: -0.18, tiltZ: 0.14 },
    { x: 0.085, z: -0.045, r: 0.058, h: 0.27, tiltX: 0.16, tiltZ: -0.12 },
  ];
  for (const s of specs) {
    const baseY = 0.085;
    const midY = baseY + s.h * 0.68;
    const tipY = baseY + s.h;
    const dxMid = s.tiltX * 0.68;
    const dzMid = s.tiltZ * 0.68;
    const basePts: V3[] = [];
    const midPts: V3[] = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      basePts.push([s.x + Math.cos(a) * s.r, baseY, s.z + Math.sin(a) * s.r]);
      midPts.push([s.x + dxMid + Math.cos(a) * s.r * 0.86, midY, s.z + dzMid + Math.sin(a) * s.r * 0.86]);
    }
    const tip: V3 = [s.x + s.tiltX, tipY, s.z + s.tiltZ];
    b.tri(basePts[0], basePts[1], basePts[2], PAL.crystalDark, [0, -1, 0]);
    for (let i = 0; i < 3; i++) {
      const ni = (i + 1) % 3;
      const mx = (basePts[i][0] + basePts[ni][0]) * 0.5 - s.x;
      const mz = (basePts[i][2] + basePts[ni][2]) * 0.5 - s.z;
      b.quad(basePts[i], midPts[i], midPts[ni], basePts[ni], i % 2 === 0 ? PAL.crystalMid : PAL.crystalDark, [mx, 0.1, mz]);
      b.tri(midPts[i], tip, midPts[ni], i === 0 ? PAL.paperWhite : PAL.crystalLight, [mx, 0.5, mz]);
    }
  }
  return b.build();
}

function buildLatchGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  b.closedBox(0, 0, 0, 1.38, 0.11, 0.11, {
    top: PAL.paperWhite,
    bottom: PAL.walnutDark,
    side: PAL.walnut,
    altSide: PAL.bronzeDeep,
  });
  return b.build();
}

function buildShortcutStepGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const x0 = -0.52;
  const x1 = 0.52;
  const zFront = -0.14;
  const zNosing = -0.09;
  const zBack = 0.14;
  const y0 = 0.0;
  const yTrim = 0.098;
  const yTop = 0.12;

  b.quad([x0, y0, zBack], [x1, y0, zBack], [x1, y0, zFront], [x0, y0, zFront], PAL.stoneDark, [0, -1, 0]);
  b.quad([x0, y0, zBack], [x1, y0, zBack], [x1, yTop, zBack], [x0, yTop, zBack], PAL.stoneDark, [0, 0, 1]);
  b.quad([x1, y0, zFront], [x0, y0, zFront], [x0, yTrim, zFront], [x1, yTrim, zFront], PAL.stoneMid, [0, 0, -1]);
  b.quad([x1, yTrim, zFront], [x0, yTrim, zFront], [x0, yTop, zFront], [x1, yTop, zFront], PAL.paperWhite, [0, 0, -1]);
  b.quad([x0, yTop, zFront], [x1, yTop, zFront], [x1, yTop, zNosing], [x0, yTop, zNosing], PAL.paperWhite, [0, 1, 0]);
  b.quad([x0, yTop, zNosing], [x1, yTop, zNosing], [x1, yTop, zBack], [x0, yTop, zBack], PAL.stoneLight, [0, 1, 0]);
  b.quad([x1, y0, zBack], [x1, y0, zFront], [x1, yTop, zFront], [x1, yTop, zBack], PAL.stoneMid, [1, 0, 0]);
  b.quad([x0, y0, zFront], [x0, y0, zBack], [x0, yTop, zBack], [x0, yTop, zFront], PAL.stoneMid, [-1, 0, 0]);

  return b.build();
}

function addClosedTriRing(
  b: MeshBuilder,
  cx: number,
  yBase: number,
  cz: number,
  rInner: number,
  rOuter: number,
  height: number,
  sides: number,
  rotOffset: number,
  hex: string,
): void {
  const rMid = (rInner + rOuter) * 0.5;
  const yTop = yBase + height;
  for (let i = 0; i < sides; i++) {
    const a0 = rotOffset + (i / sides) * Math.PI * 2;
    const a1 = rotOffset + ((i + 1) / sides) * Math.PI * 2;
    const am = (a0 + a1) * 0.5;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const cm = Math.cos(am);
    const sm = Math.sin(am);

    const in0: V3 = [cx + c0 * rInner, yBase, cz + s0 * rInner];
    const in1: V3 = [cx + c1 * rInner, yBase, cz + s1 * rInner];
    const out0: V3 = [cx + c0 * rOuter, yBase, cz + s0 * rOuter];
    const out1: V3 = [cx + c1 * rOuter, yBase, cz + s1 * rOuter];
    const top0: V3 = [cx + c0 * rMid, yTop, cz + s0 * rMid];
    const top1: V3 = [cx + c1 * rMid, yTop, cz + s1 * rMid];

    b.quad(out0, top0, top1, out1, hex, [cm * 0.5, 1, sm * 0.5]);
    b.quad(in0, in1, top1, top0, hex, [-cm * 0.5, 1, -sm * 0.5]);
    b.quad(in0, out0, out1, in1, hex, [0, -1, 0]);
  }
}

function buildResonanceRingsGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const ringSpecs: readonly { x: number; r1: number; r2: number; r3: number; r4: number }[] = [
    { x: -0.68, r1: 0.08, r2: 0.13, r3: 0.165, r4: 0.215 },
    { x: -0.06, r1: 0.10, r2: 0.155, r3: 0.195, r4: 0.25 },
    { x: 0.64, r1: 0.125, r2: 0.19, r3: 0.235, r4: 0.305 },
  ];
  for (const s of ringSpecs) {
    addClosedTriRing(b, s.x, 0.505, -0.08, s.r1, s.r2, 0.028, 4, Math.PI / 4, PAL.paperWhite);
    addClosedTriRing(b, s.x, 0.495, -0.08, s.r3, s.r4, 0.032, 5, 0.0, PAL.waveAmber);
  }
  return b.build();
}

export function createBellForge(): BellForgeInstance {
  const root = new THREE.Group();
  root.name = 'A085-bell-forge';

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

  const matteMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.40,
      metalness: 0.16,
      emissive: new THREE.Color('#2E1E06'),
      emissiveIntensity: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const crystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.10,
      emissive: new THREE.Color('#2A1448'),
      emissiveIntensity: 0.16,
      side: THREE.DoubleSide,
    }),
  );

  const waveMat = trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.35,
      metalness: 0.06,
      emissive: new THREE.Color('#FFE5B4'),
      emissiveIntensity: 0.38,
      side: THREE.DoubleSide,
    }),
  );

  const staticMesh = new THREE.Mesh(trackGeo(buildStaticBaseArchAndRack()), matteMat);
  staticMesh.name = 'forge-pedestal-arch-rack';
  root.add(staticMesh);

  const bellSpecs: readonly { x: number; scaleXZ: number; scaleY: number; freq: number; amp: number; phase: number }[] = [
    { x: -0.68, scaleXZ: 0.72, scaleY: 0.78, freq: 4.6, amp: 0.16, phase: 0.0 },
    { x: -0.06, scaleXZ: 0.92, scaleY: 1.00, freq: 3.4, amp: 0.14, phase: 1.15 },
    { x: 0.64, scaleXZ: 1.14, scaleY: 1.24, freq: 2.5, amp: 0.12, phase: 2.35 },
  ];
  const bellsInstanced = new THREE.InstancedMesh(trackGeo(buildOctagonalBellGeometry()), brassMat, 3);
  bellsInstanced.name = 'three-octagonal-bells';
  root.add(bellsInstanced);

  const handwheelMesh = new THREE.Mesh(trackGeo(buildClosedHandwheelGeometry()), brassMat);
  handwheelMesh.name = 'tuning-winch-handwheel';
  handwheelMesh.position.set(-0.14, 0.90, 0.56);
  root.add(handwheelMesh);

  const crystalMesh = new THREE.Mesh(trackGeo(buildCrystalClusterGeometry()), crystalMat);
  crystalMesh.name = 'tuning-crystal-cluster';
  crystalMesh.position.set(0.80, 0.48, 0.48);
  root.add(crystalMesh);

  const latchMesh = new THREE.Mesh(trackGeo(buildLatchGeometry()), matteMat);
  latchMesh.name = 'rear-arch-latch';
  latchMesh.position.set(0, 1.12, -0.68);
  root.add(latchMesh);

  const rearStepsInstanced = new THREE.InstancedMesh(trackGeo(buildShortcutStepGeometry()), matteMat, 4);
  rearStepsInstanced.name = 'rear-shortcut-steps';
  root.add(rearStepsInstanced);

  const resonanceRingsMesh = new THREE.Mesh(trackGeo(buildResonanceRingsGeometry()), waveMat);
  resonanceRingsMesh.name = 'dual-color-soundwave-rings';
  root.add(resonanceRingsMesh);

  let currentState: BellForgeState = 'dormant';
  let currentBlend = 0;
  let simTime = 0;
  let disposed = false;

  const tmpMat = new THREE.Matrix4();
  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler();
  const tmpScale = new THREE.Vector3();

  function applyPose(): void {
    if (disposed) return;
    const activeBlend = currentState === 'resonating' ? currentBlend : 1 - currentBlend;
    const b = Math.max(0, Math.min(1, activeBlend));

    for (let i = 0; i < bellSpecs.length; i++) {
      const sp = bellSpecs[i];
      const swingX = b * sp.amp * Math.sin(simTime * sp.freq + sp.phase);
      const swingZ = b * (sp.amp * 0.25) * Math.cos(simTime * sp.freq * 0.5 + sp.phase);
      tmpPos.set(sp.x, 2.13, -0.08);
      tmpEuler.set(swingX, 0, swingZ);
      tmpQuat.setFromEuler(tmpEuler);
      tmpScale.set(sp.scaleXZ, sp.scaleY, sp.scaleXZ);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      bellsInstanced.setMatrixAt(i, tmpMat);
    }
    bellsInstanced.instanceMatrix.needsUpdate = true;
    bellsInstanced.computeBoundingBox();
    bellsInstanced.computeBoundingSphere();

    handwheelMesh.rotation.set(b * (1.35 + simTime * 2.2), 0, 0);

    crystalMat.emissive.set(b > 0.4 ? '#9F68F0' : '#2A1448');
    crystalMat.emissiveIntensity = 0.16 + b * (0.64 + 0.18 * Math.sin(simTime * 4.2));

    latchMesh.position.set(0, 1.12 + b * 0.56, -0.68);

    rearStepsInstanced.visible = b > 0.03;
    for (let i = 0; i < 4; i++) {
      const targetY = (3 - i) * 0.12;
      const stowedY = 0.18;
      const y = Math.max(0, stowedY + (targetY - stowedY) * b);
      const targetZ = -0.96 - i * 0.24;
      const stowedZ = -0.28;
      const z = stowedZ + (targetZ - stowedZ) * b;
      const sc = 0.65 + 0.35 * b;
      tmpPos.set(0, y, z);
      tmpQuat.identity();
      tmpScale.set(sc, 1, sc);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      rearStepsInstanced.setMatrixAt(i, tmpMat);
    }
    rearStepsInstanced.instanceMatrix.needsUpdate = true;
    rearStepsInstanced.computeBoundingBox();
    rearStepsInstanced.computeBoundingSphere();

    resonanceRingsMesh.visible = b > 0.05;
    const pulse = 1 + 0.035 * Math.sin(simTime * 5.0);
    resonanceRingsMesh.position.set(0, 0.015 * Math.sin(simTime * 3.6) * b, 0);
    resonanceRingsMesh.scale.set(pulse, 1, pulse);
    waveMat.emissiveIntensity = 0.22 + 0.32 * b * (0.75 + 0.25 * Math.sin(simTime * 5.0));
  }

  applyPose();

  return {
    id: ASSET_ID,
    root,
    states: ASSET_STATES,
    getState(): BellForgeState {
      return currentState;
    },
    setState(state: BellForgeState, blend = 1): void {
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
    getNavigationMeta(): BellForgeNavigationMeta {
      const unlocked = currentState === 'resonating';
      return {
        assetId: ASSET_ID,
        island: 'purple-bell',
        code: 'E21',
        state: currentState,
        shortcutUnlocked: unlocked,
        colliders: NAVIGATION_META.colliders.map((c) => ({
          id: c.id,
          shape: c.shape,
          center: [c.center[0], c.center[1], c.center[2]],
          size: [c.size[0], c.size[1], c.size[2]],
          active: c.id === 'rear-arch-latch' ? !unlocked : c.active,
        })),
        walkableSurfaces: NAVIGATION_META.walkableSurfaces.map((w) => ({
          id: w.id,
          minX: w.minX,
          maxX: w.maxX,
          minZ: w.minZ,
          maxZ: w.maxZ,
          elevationY: w.elevationY,
          material: w.material,
          active: w.id === 'rear-shortcut-steps' ? unlocked : w.active,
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
