import * as THREE from 'three';

export type WindmillState = 'braked' | 'spinning' | 'gale-spin';

export interface ColliderProxy {
  id: string;
  type: 'box' | 'cylinder';
  center: [number, number, number];
  size: [number, number, number];
  solid: boolean;
}

export interface WalkableSurface {
  id: string;
  shape: 'disk' | 'rect';
  center: [number, number, number];
  radius?: number;
  size?: [number, number];
  minY: number;
  maxY: number;
}

export interface NavigationAnchor {
  id: string;
  position: [number, number, number];
  forward: [number, number, number];
}

export interface WindmillNavigationMeta {
  assetId: 'A090';
  code: 'E26';
  state: WindmillState;
  rotorAngularSpeedRadPerSec: number;
  bladePitchRad: number;
  hubPositionMetres: [number, number, number];
  minTowerClearanceMetres: number;
  colliders: ColliderProxy[];
  walkableSurfaces: WalkableSurface[];
  anchors: NavigationAnchor[];
}

export interface WindmillAsset {
  readonly id: 'A090';
  readonly name: 'windmill';
  readonly root: THREE.Group;
  readonly states: readonly WindmillState[];
  getState(): WindmillState;
  setState(state: WindmillState, blend?: number): void;
  update(dt: number, elapsed: number): void;
  getNavigationMeta(): WindmillNavigationMeta;
  dispose(): void;
}

type Vec3 = [number, number, number];

const PALETTE = {
  islandTop: '#EAE0CA',
  islandMid: '#DFD2B7',
  islandShadow: '#D7C8AE',
  cutEdge: '#FAF6EE',
  terracottaLight: '#B4604B',
  terracottaDark: '#8C5A45',
  towerCream: '#EAE0CA',
  towerShade: '#E2D5BC',
  fenceWood: '#C9A77A',
  fenceRail: '#D7B98E',
  darkWood: '#7A5E46',
  darkWoodShadow: '#614935',
  roofRed: '#C85A48',
  roofRedShade: '#AD4A3A',
  sailWhite: '#FAF6EE',
  sailCream: '#EFE3C8',
  sailRed: '#C85A48',
  windowGlow: '#FFE29A',
  reedGreen: '#8FA26E',
  reedOlive: '#A9B67F',
  reedGold: '#D6C289',
  vaneGold: '#E9C477',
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

  public addTransformBox(
    mat: THREE.Matrix4,
    sx: number,
    sy: number,
    sz: number,
    sideHex: string,
    topHex = sideHex,
    frontHex = sideHex,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const xf = (x: number, y: number, z: number): Vec3 => {
      const v = new THREE.Vector3(x, y, z).applyMatrix4(mat);
      return [v.x, v.y, v.z];
    };
    const ins = xf(0, 0, 0);
    const v000 = xf(-hx, -hy, -hz);
    const v100 = xf(hx, -hy, -hz);
    const v101 = xf(hx, -hy, hz);
    const v001 = xf(-hx, -hy, hz);
    const v010 = xf(-hx, hy, -hz);
    const v110 = xf(hx, hy, -hz);
    const v111 = xf(hx, hy, hz);
    const v011 = xf(-hx, hy, hz);

    this.quadOut(v010, v110, v111, v011, ins, topHex);
    this.quadOut(v000, v100, v101, v001, ins, sideHex, 0.90);
    this.quadOut(v001, v101, v111, v011, ins, frontHex);
    this.quadOut(v000, v100, v110, v010, ins, sideHex, 0.94);
    this.quadOut(v100, v101, v111, v110, ins, sideHex, 0.97);
    this.quadOut(v000, v001, v011, v010, ins, sideHex, 0.95);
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
    this.quadOut(a[0], a[1], a[2], a[3], ins, sideHex, 0.93);
    this.quadOut(b[0], b[1], b[2], b[3], ins, sideHex, 0.93);
    this.quadOut(a[0], a[1], b[1], b[0], ins, sideHex, 0.90);
    this.quadOut(a[1], a[2], b[2], b[1], ins, sideHex, 0.97);
    this.quadOut(a[2], a[3], b[3], b[2], ins, topHex);
    this.quadOut(a[3], a[0], b[0], b[3], ins, sideHex, 0.95);
  }

  public addClosedLayeredDrum(
    sides: number,
    rotOffset: number,
    ys: number[],
    radii: number[],
    bandColors: string[][],
    topHex: string,
    botHex: string,
  ): void {
    const rings: Vec3[][] = ys.map((y, ri) =>
      Array.from({ length: sides }, (_, i): Vec3 => {
        const a = rotOffset + (i * Math.PI * 2) / sides;
        return [Math.sin(a) * radii[ri], y, Math.cos(a) * radii[ri]];
      }),
    );
    const ins: Vec3 = [0, (ys[0] + ys[ys.length - 1]) * 0.5, 0];

    const bot = rings[0];
    for (let i = 1; i < sides - 1; i++) {
      this.triDir(bot[0], bot[i], bot[i + 1], [0, -1, 0], botHex, 0.90);
    }
    for (let bi = 0; bi < rings.length - 1; bi++) {
      const rA = rings[bi];
      const rB = rings[bi + 1];
      const pal = bandColors[bi % bandColors.length];
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quadOut(rA[i], rA[j], rB[j], rB[i], ins, pal[i % pal.length]);
      }
    }
    const top = rings[rings.length - 1];
    if (radii[radii.length - 1] > 1e-4) {
      for (let i = 1; i < sides - 1; i++) {
        this.triDir(top[0], top[i], top[i + 1], [0, 1, 0], topHex);
      }
    }
  }

  public addClosedConeCap(
    sides: number,
    rotOffset: number,
    yBase: number,
    yApex: number,
    rBase: number,
    sidePalette: string[],
    undersideHex: string,
  ): void {
    const rim: Vec3[] = Array.from({ length: sides }, (_, i): Vec3 => {
      const a = rotOffset + (i * Math.PI * 2) / sides;
      return [Math.sin(a) * rBase, yBase, Math.cos(a) * rBase];
    });
    const apex: Vec3 = [0, yApex, 0];
    const ins: Vec3 = [0, yBase + (yApex - yBase) * 0.3, 0];

    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      this.triOut(apex, rim[i], rim[j], ins, sidePalette[i % sidePalette.length]);
    }
    for (let i = 1; i < sides - 1; i++) {
      this.triDir(rim[0], rim[i], rim[i + 1], [0, -1, 0], undersideHex, 0.95);
    }
  }

  public addClosedTetrahedron(p0: Vec3, p1: Vec3, p2: Vec3, apex: Vec3, sideHex: string, baseHex = sideHex): void {
    const ins: Vec3 = [
      (p0[0] + p1[0] + p2[0] + apex[0]) * 0.25,
      (p0[1] + p1[1] + p2[1] + apex[1]) * 0.25,
      (p0[2] + p1[2] + p2[2] + apex[2]) * 0.25,
    ];
    this.triOut(p0, p1, apex, ins, sideHex);
    this.triOut(p1, p2, apex, ins, sideHex, 0.94);
    this.triOut(p2, p0, apex, ins, sideHex, 1.04);
    this.triOut(p0, p1, p2, ins, baseHex, 0.88);
  }

  public addClosedPrism4(
    frontQuad: [Vec3, Vec3, Vec3, Vec3],
    backQuad: [Vec3, Vec3, Vec3, Vec3],
    frontHex: string,
    backHex: string,
    edgeHex: string,
  ): void {
    const ins: Vec3 = [0, 0, 0];
    for (let i = 0; i < 4; i++) {
      ins[0] += (frontQuad[i][0] + backQuad[i][0]) * 0.125;
      ins[1] += (frontQuad[i][1] + backQuad[i][1]) * 0.125;
      ins[2] += (frontQuad[i][2] + backQuad[i][2]) * 0.125;
    }
    this.quadOut(frontQuad[0], frontQuad[1], frontQuad[2], frontQuad[3], ins, frontHex);
    this.quadOut(backQuad[0], backQuad[1], backQuad[2], backQuad[3], ins, backHex, 0.96);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quadOut(frontQuad[i], frontQuad[j], backQuad[j], backQuad[i], ins, edgeHex, 0.98);
    }
  }

  public addClosedPrism3(
    frontTri: [Vec3, Vec3, Vec3],
    backTri: [Vec3, Vec3, Vec3],
    frontHex: string,
    backHex: string,
    edgeHex: string,
  ): void {
    const ins: Vec3 = [
      (frontTri[0][0] + frontTri[1][0] + frontTri[2][0] + backTri[0][0] + backTri[1][0] + backTri[2][0]) / 6,
      (frontTri[0][1] + frontTri[1][1] + frontTri[2][1] + backTri[0][1] + backTri[1][1] + backTri[2][1]) / 6,
      (frontTri[0][2] + frontTri[1][2] + frontTri[2][2] + backTri[0][2] + backTri[1][2] + backTri[2][2]) / 6,
    ];
    this.triOut(frontTri[0], frontTri[1], frontTri[2], ins, frontHex);
    this.triOut(backTri[0], backTri[1], backTri[2], ins, backHex, 0.96);
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      this.quadOut(frontTri[i], frontTri[j], backTri[j], backTri[i], ins, edgeHex, 0.98);
    }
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

export function createWindmill(): WindmillAsset {
  const root = new THREE.Group();
  root.name = 'A090-windmill';

  const states: readonly WindmillState[] = ['braked', 'spinning', 'gale-spin'] as const;
  let currentState: WindmillState = 'braked';
  let disposed = false;

  const staticB = new ManifoldBuilder();
  const glowB = new ManifoldBuilder();

  const OCT_ROT = Math.PI / 8;

  // 1. Decagonal Island Platform Base (十角岛台基底 + #FAF6EE 切边)
  staticB.addClosedLayeredDrum(
    10,
    Math.PI / 10,
    [0.0, 0.138, 0.162],
    [1.24, 1.195, 1.175],
    [
      [PALETTE.islandMid, PALETTE.islandShadow],
      [PALETTE.cutEdge, PALETTE.cutEdge],
    ],
    PALETTE.islandTop,
    PALETTE.islandShadow,
  );

  // 2. Octagonal Terracotta Masonry Plinth (#B4604B / #8C5A45) & Front 2-Step Stair
  staticB.addClosedLayeredDrum(
    8,
    OCT_ROT,
    [0.16, 0.535, 0.562],
    [0.62, 0.558, 0.532],
    [
      [PALETTE.terracottaLight, PALETTE.terracottaDark],
      [PALETTE.cutEdge, PALETTE.cutEdge],
    ],
    PALETTE.islandTop,
    PALETTE.terracottaDark,
  );

  staticB.addClosedBox(0, 0.23, 0.695, 0.48, 0.14, 0.31, PALETTE.terracottaLight, PALETTE.islandTop, PALETTE.terracottaDark);
  staticB.addClosedTriPrismX(-0.242, 0.242, [0.304, 0.854], [0.304, 0.818], [0.276, 0.854], PALETTE.cutEdge);
  staticB.addClosedBox(0, 0.37, 0.595, 0.44, 0.14, 0.21, PALETTE.terracottaDark, PALETTE.islandTop, PALETTE.terracottaDark);
  staticB.addClosedTriPrismX(-0.222, 0.222, [0.444, 0.704], [0.444, 0.668], [0.416, 0.704], PALETTE.cutEdge);

  staticB.addClosedBox(0, 0.675, 0.485, 0.24, 0.47, 0.048, PALETTE.darkWood, PALETTE.cutEdge, PALETTE.darkWoodShadow, PALETTE.terracottaDark);

  // 3. Rear Half-Circle All-6-Face Closed Light-Wood Fence with Warm-White Tops (r = 0.78 m)
  const FENCE_R = 0.78;
  const fenceAnglesDeg = [-66, -123, 180, 123, 66];
  const fencePostXZ: [number, number][] = fenceAnglesDeg.map((deg) => {
    const rad = (deg * Math.PI) / 180;
    return [Math.sin(rad) * FENCE_R, Math.cos(rad) * FENCE_R];
  });

  for (let i = 0; i < fencePostXZ.length; i++) {
    const [px, pz] = fencePostXZ[i];
    staticB.addClosedBox(px, 0.295, pz, 0.056, 0.27, 0.056, PALETTE.fenceWood, PALETTE.fenceWood, PALETTE.darkWood);
    staticB.addClosedBox(px, 0.446, pz, 0.074, 0.034, 0.074, PALETTE.cutEdge, PALETTE.cutEdge, PALETTE.islandMid);

    if (i < fencePostXZ.length - 1) {
      const [nx, nz] = fencePostXZ[i + 1];
      staticB.addOrientedBeam([px, 0.375, pz], [nx, 0.375, nz], 0.020, 0.022, PALETTE.fenceRail, PALETTE.cutEdge);
      staticB.addOrientedBeam([px, 0.255, pz], [nx, 0.255, nz], 0.018, 0.020, PALETTE.fenceWood, PALETTE.fenceRail);
    }
  }

  // 4. Outer Ring (r >= 0.88 m) Outward-Normal Closed 3D Triangular-Pyramid Reeds
  const reedTufts: { angleDeg: number; radius: number }[] = [
    { angleDeg: -40, radius: 0.96 },
    { angleDeg: -86, radius: 0.98 },
    { angleDeg: -136, radius: 0.97 },
    { angleDeg: 176, radius: 0.99 },
    { angleDeg: 128, radius: 0.96 },
    { angleDeg: 42, radius: 0.95 },
  ];
  const reedColors = [PALETTE.reedGreen, PALETTE.reedOlive, PALETTE.reedGold];
  for (let ti = 0; ti < reedTufts.length; ti++) {
    const tuft = reedTufts[ti];
    const baseRad = (tuft.angleDeg * Math.PI) / 180;
    const cx = Math.sin(baseRad) * tuft.radius;
    const cz = Math.cos(baseRad) * tuft.radius;
    for (let bi = 0; bi < 2; bi++) {
      const localAng = baseRad + (bi === 0 ? -0.45 : 0.52);
      const bx = cx + Math.sin(localAng) * 0.045;
      const bz = cz + Math.cos(localAng) * 0.045;
      const s = 0.038;
      const h = bi === 0 ? 0.29 : 0.23;
      const lean = 0.055;
      const p0: Vec3 = [bx + Math.cos(localAng) * s, 0.16, bz - Math.sin(localAng) * s];
      const p1: Vec3 = [bx - Math.cos(localAng) * s, 0.16, bz + Math.sin(localAng) * s];
      const p2: Vec3 = [bx + Math.sin(localAng) * s * 1.1, 0.16, bz + Math.cos(localAng) * s * 1.1];
      const apex: Vec3 = [bx + Math.sin(baseRad) * lean, 0.16 + h, bz + Math.cos(baseRad) * lean];
      staticB.addClosedTetrahedron(p0, p1, p2, apex, reedColors[(ti + bi) % reedColors.length]);
    }
  }

  // 5. Octagonal Tapered Warm Cream-White Cardstock Tower Body (#EAE0CA, ~0.087 rad)
  const TOWER_Y0 = 0.56;
  const TOWER_Y1 = 2.16;
  const TOWER_R0 = 0.520;
  const TOWER_R1 = 0.369;
  const WALL_SLOPE_RAD = Math.atan2(
    (TOWER_R0 - TOWER_R1) * Math.cos(OCT_ROT),
    TOWER_Y1 - TOWER_Y0,
  ); // 0.0870 rad

  staticB.addClosedLayeredDrum(
    8,
    OCT_ROT,
    [TOWER_Y0, TOWER_Y1],
    [TOWER_R0, TOWER_R1],
    [[PALETTE.towerCream, PALETTE.towerShade]],
    PALETTE.towerCream,
    PALETTE.towerShade,
  );

  const towerRAt = (y: number): number => {
    const t = (y - TOWER_Y0) / (TOWER_Y1 - TOWER_Y0);
    return TOWER_R0 + (TOWER_R1 - TOWER_R0) * t;
  };

  staticB.addClosedLayeredDrum(
    8,
    OCT_ROT,
    [1.22, 1.27],
    [towerRAt(1.22) + 0.018, towerRAt(1.27) + 0.018],
    [[PALETTE.terracottaLight, PALETTE.terracottaDark]],
    PALETTE.cutEdge,
    PALETTE.terracottaDark,
  );

  for (let k = 0; k < 8; k++) {
    const ang = OCT_ROT + (k * Math.PI * 2) / 8;
    const ux = Math.sin(ang);
    const uz = Math.cos(ang);
    const tx = Math.cos(ang);
    const tz = -Math.sin(ang);

    const ribRing = (y: number): [Vec3, Vec3, Vec3] => {
      const rBase = towerRAt(y);
      const rOut = rBase + 0.020;
      const rIn = rBase - 0.008;
      const wHalf = 0.017;
      return [
        [ux * rOut, y, uz * rOut],
        [ux * rIn - tx * wHalf, y, uz * rIn - tz * wHalf],
        [ux * rIn + tx * wHalf, y, uz * rIn + tz * wHalf],
      ];
    };

    const bot = ribRing(TOWER_Y0 + 0.004);
    const top = ribRing(TOWER_Y1 - 0.015);
    const rMid = towerRAt((TOWER_Y0 + TOWER_Y1) * 0.5) + 0.004;
    const ins: Vec3 = [ux * rMid, (TOWER_Y0 + TOWER_Y1) * 0.5, uz * rMid];

    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      staticB.quadOut(bot[i], bot[j], top[j], top[i], ins, PALETTE.cutEdge);
    }
    staticB.triDir(bot[0], bot[1], bot[2], [0, -1, 0], PALETTE.cutEdge);
    staticB.triDir(top[0], top[1], top[2], [0, 1, 0], PALETTE.cutEdge);
  }

  const windowSpecs: { facetIdx: number; yCenter: number }[] = [
    { facetIdx: 1, yCenter: 1.54 },
    { facetIdx: 7, yCenter: 0.92 },
    { facetIdx: 5, yCenter: 1.54 },
  ];

  for (const ws of windowSpecs) {
    const facetYaw = (ws.facetIdx * Math.PI) / 4;
    const apothem = towerRAt(ws.yCenter) * Math.cos(OCT_ROT);
    const nx = Math.sin(facetYaw);
    const nz = Math.cos(facetYaw);

    const frameMat = new THREE.Matrix4();
    const rotY = new THREE.Matrix4().makeRotationY(facetYaw);
    const tiltX = new THREE.Matrix4().makeRotationX(-WALL_SLOPE_RAD);
    frameMat.multiplyMatrices(rotY, tiltX);
    frameMat.setPosition(nx * (apothem + 0.008), ws.yCenter, nz * (apothem + 0.008));
    staticB.addTransformBox(frameMat, 0.145, 0.21, 0.026, PALETTE.darkWood, PALETTE.cutEdge, PALETTE.darkWood);

    const paneMat = frameMat.clone();
    paneMat.setPosition(nx * (apothem + 0.015), ws.yCenter, nz * (apothem + 0.015));
    glowB.addTransformBox(paneMat, 0.096, 0.155, 0.018, PALETTE.windowGlow, PALETTE.windowGlow, PALETTE.windowGlow);
  }

  // 6. Double-Tier Brick-Red Conical Origami Tile Roof Cap (#C85A48) & Front Hub Beam
  staticB.addClosedLayeredDrum(
    8,
    OCT_ROT,
    [2.13, 2.46],
    [0.470, 0.220],
    [[PALETTE.roofRed, PALETTE.roofRedShade]],
    PALETTE.roofRed,
    PALETTE.cutEdge,
  );
  staticB.addClosedConeCap(
    8,
    OCT_ROT,
    2.43,
    2.77,
    0.305,
    [PALETTE.roofRed, PALETTE.roofRedShade],
    PALETTE.cutEdge,
  );

  const HUB_Y = 1.86;
  const HUB_Z = 0.665;
  staticB.addClosedBox(0, HUB_Y, 0.47, 0.11, 0.11, 0.36, PALETTE.darkWood, PALETTE.cutEdge, PALETTE.darkWoodShadow);

  const staticMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const staticMesh = new THREE.Mesh(staticB.toGeometry(), staticMat);
  staticMesh.name = 'windmill-island-tower-and-roof';
  root.add(staticMesh);

  const glowMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    emissive: new THREE.Color(PALETTE.windowGlow),
    emissiveIntensity: 0.78,
    roughness: 0.4,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  const glowMesh = new THREE.Mesh(glowB.toGeometry(), glowMat);
  glowMesh.name = 'windmill-warm-windows';
  root.add(glowMesh);

  // 7. Named 3D Double-Sided Closed Tail-Fin Weathervane
  const weathervaneGroup = new THREE.Group();
  weathervaneGroup.name = 'tail-fin-weathervane';
  weathervaneGroup.position.set(0, 2.76, 0);

  const vaneB = new ManifoldBuilder();
  vaneB.addClosedTriMastY(0, 0.0, 0.22, 0, 0.016, PALETTE.darkWood, PALETTE.cutEdge);
  vaneB.addClosedBox(0, 0.19, 0.01, 0.018, 0.020, 0.34, PALETTE.darkWood, PALETTE.vaneGold);
  vaneB.addClosedTetrahedron(
    [-0.028, 0.19, 0.16],
    [0.028, 0.19, 0.16],
    [0, 0.225, 0.16],
    [0, 0.195, 0.24],
    PALETTE.vaneGold,
    PALETTE.cutEdge,
  );
  vaneB.addClosedPrism4(
    [
      [0.003, 0.175, -0.08],
      [0.003, 0.155, -0.22],
      [0.003, 0.255, -0.25],
      [0.003, 0.225, -0.09],
    ],
    [
      [-0.003, 0.175, -0.08],
      [-0.003, 0.155, -0.22],
      [-0.003, 0.255, -0.25],
      [-0.003, 0.225, -0.09],
    ],
    PALETTE.roofRed,
    PALETTE.roofRed,
    PALETTE.cutEdge,
  );

  const vaneMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.76,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const vaneMesh = new THREE.Mesh(vaneB.toGeometry(), vaneMat);
  vaneMesh.name = 'weathervane-mesh';
  weathervaneGroup.add(vaneMesh);
  root.add(weathervaneGroup);

  // 8. Front-Protruding Rotor Hub at z = 0.665 m + 4 Blades
  const rotorGroup = new THREE.Group();
  rotorGroup.name = 'windmill-rotor-hub';
  rotorGroup.position.set(0, HUB_Y, HUB_Z);
  root.add(rotorGroup);

  const hubBuilder = new ManifoldBuilder();
  const hubRim: Vec3[] = Array.from({ length: 8 }, (_, i): Vec3 => {
    const a = (i * Math.PI * 2) / 8;
    return [Math.cos(a) * 0.082, Math.sin(a) * 0.082, -0.022];
  });
  const hubNose: Vec3 = [0, 0, 0.092];
  const hubIns: Vec3 = [0, 0, 0.01];
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    hubBuilder.triOut(hubNose, hubRim[i], hubRim[j], hubIns, i % 2 === 0 ? PALETTE.roofRed : PALETTE.cutEdge);
  }
  for (let i = 1; i < 7; i++) {
    hubBuilder.triDir(hubRim[0], hubRim[i], hubRim[i + 1], [0, 0, -1], PALETTE.darkWood);
  }

  const bladeTemplate = new ManifoldBuilder();
  bladeTemplate.addClosedBox(0, 0.475, 0, 0.032, 0.83, 0.028, PALETTE.darkWood, PALETTE.darkWood, PALETTE.darkWoodShadow);
  bladeTemplate.addClosedBox(0.082, 0.54, 0, 0.175, 0.024, 0.022, PALETTE.darkWood, PALETTE.darkWoodShadow);
  bladeTemplate.addClosedPrism4(
    [
      [0.016, 0.21, 0.0022],
      [0.145, 0.30, 0.008],
      [0.210, 0.87, 0.014],
      [0.016, 0.89, 0.0022],
    ],
    [
      [0.016, 0.21, -0.0022],
      [0.145, 0.30, 0.0036],
      [0.210, 0.87, 0.0096],
      [0.016, 0.89, -0.0022],
    ],
    PALETTE.sailWhite,
    PALETTE.sailCream,
    PALETTE.sailWhite,
  );
  bladeTemplate.addClosedPrism3(
    [
      [0.018, 0.22, 0.005],
      [0.185, 0.57, 0.032],
      [0.018, 0.66, 0.006],
    ],
    [
      [0.018, 0.22, 0.0006],
      [0.185, 0.57, 0.0276],
      [0.018, 0.66, 0.0016],
    ],
    PALETTE.sailRed,
    PALETTE.roofRedShade,
    PALETTE.cutEdge,
  );

  const hubVertCount = hubBuilder.pos.length / 3;
  const bladeVertCount = bladeTemplate.pos.length / 3;
  const totalRotorVerts = hubVertCount + 4 * bladeVertCount;

  const rotorPositions = new Float32Array(totalRotorVerts * 3);
  const rotorNormals = new Float32Array(totalRotorVerts * 3);
  const rotorColors = new Float32Array(totalRotorVerts * 3);

  rotorPositions.set(hubBuilder.pos, 0);
  rotorNormals.set(hubBuilder.norm, 0);
  rotorColors.set(hubBuilder.col, 0);
  for (let k = 0; k < 4; k++) {
    rotorColors.set(bladeTemplate.col, (hubVertCount + k * bladeVertCount) * 3);
  }

  const rotorGeo = new THREE.BufferGeometry();
  const rotorPosAttr = new THREE.BufferAttribute(rotorPositions, 3);
  const rotorNormAttr = new THREE.BufferAttribute(rotorNormals, 3);
  rotorPosAttr.setUsage(THREE.DynamicDrawUsage);
  rotorNormAttr.setUsage(THREE.DynamicDrawUsage);
  rotorGeo.setAttribute('position', rotorPosAttr);
  rotorGeo.setAttribute('normal', rotorNormAttr);
  rotorGeo.setAttribute('color', new THREE.BufferAttribute(rotorColors, 3));

  const rotorMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const rotorMesh = new THREE.Mesh(rotorGeo, rotorMat);
  rotorMesh.name = 'windmill-blades-and-hub';
  rotorGroup.add(rotorMesh);

  let appliedPitch = -999;
  function updateBladePitchGeometry(pitchRad: number): void {
    if (Math.abs(pitchRad - appliedPitch) < 1e-4) return;
    appliedPitch = pitchRad;
    const cp = Math.cos(pitchRad);
    const sp = Math.sin(pitchRad);

    for (let k = 0; k < 4; k++) {
      const ang = (k * Math.PI) / 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const outBase = (hubVertCount + k * bladeVertCount) * 3;

      for (let vi = 0; vi < bladeVertCount; vi++) {
        const src = vi * 3;
        const bx = bladeTemplate.pos[src + 0];
        const by = bladeTemplate.pos[src + 1];
        const bz = bladeTemplate.pos[src + 2];

        const px = bx * cp - bz * sp;
        const py = by;
        const pz = bx * sp + bz * cp;

        rotorPositions[outBase + src + 0] = px * ca - py * sa;
        rotorPositions[outBase + src + 1] = px * sa + py * ca;
        rotorPositions[outBase + src + 2] = pz;

        const nx0 = bladeTemplate.norm[src + 0];
        const ny0 = bladeTemplate.norm[src + 1];
        const nz0 = bladeTemplate.norm[src + 2];

        const npx = nx0 * cp - nz0 * sp;
        const npy = ny0;
        const npz = nx0 * sp + nz0 * cp;

        rotorNormals[outBase + src + 0] = npx * ca - npy * sa;
        rotorNormals[outBase + src + 1] = npx * sa + npy * ca;
        rotorNormals[outBase + src + 2] = npz;
      }
    }

    rotorPosAttr.needsUpdate = true;
    rotorNormAttr.needsUpdate = true;
    rotorGeo.computeBoundingBox();
    rotorGeo.computeBoundingSphere();
  }

  // 9. Gale Ring Wind Trails (环形风痕, 24 tris)
  const windRingB = new ManifoldBuilder();
  const RING_ARCS: { radius: number; startAng: number; sweepAng: number; zOff: number; halfW: number }[] = [
    { radius: 0.78, startAng: 0.15, sweepAng: 1.55, zOff: 0.055, halfW: 0.024 },
    { radius: 0.88, startAng: 2.35, sweepAng: 1.65, zOff: 0.070, halfW: 0.022 },
    { radius: 0.64, startAng: 4.25, sweepAng: 1.45, zOff: 0.048, halfW: 0.020 },
  ];
  for (const arc of RING_ARCS) {
    const segs = 4;
    for (let s = 0; s < segs; s++) {
      const u0 = s / segs;
      const u1 = (s + 1) / segs;
      const a0 = arc.startAng + u0 * arc.sweepAng;
      const a1 = arc.startAng + u1 * arc.sweepAng;
      const w0 = arc.halfW * Math.sin(Math.PI * (0.12 + 0.76 * u0));
      const w1 = arc.halfW * Math.sin(Math.PI * (0.12 + 0.76 * u1));
      const p0In: Vec3 = [Math.cos(a0) * (arc.radius - w0), Math.sin(a0) * (arc.radius - w0), arc.zOff];
      const p0Out: Vec3 = [Math.cos(a0) * (arc.radius + w0), Math.sin(a0) * (arc.radius + w0), arc.zOff];
      const p1Out: Vec3 = [Math.cos(a1) * (arc.radius + w1), Math.sin(a1) * (arc.radius + w1), arc.zOff];
      const p1In: Vec3 = [Math.cos(a1) * (arc.radius - w1), Math.sin(a1) * (arc.radius - w1), arc.zOff];
      windRingB.triDir(p0In, p0Out, p1Out, [0, 0, 1], PALETTE.cutEdge);
      windRingB.triDir(p0In, p1Out, p1In, [0, 0, 1], PALETTE.cutEdge);
    }
  }
  const windRingGeo = windRingB.toGeometry();
  const windRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(PALETTE.cutEdge),
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const windRingMesh = new THREE.Mesh(windRingGeo, windRingMat);
  windRingMesh.name = 'gale-ring-wind-trails';
  windRingMesh.position.set(0, HUB_Y, HUB_Z);
  windRingMesh.visible = false;
  root.add(windRingMesh);

  const BRAKED_ANGLE = Math.PI / 4;
  let rotorAngle = BRAKED_ANGLE;
  let currentPitch = 0.08;
  let galeRingOpacity = 0;
  let lastElapsed = -1;

  updateBladePitchGeometry(currentPitch);
  rotorGroup.rotation.z = rotorAngle;

  const baseColliders: ColliderProxy[] = [
    { id: 'windmill-tower-plinth', type: 'cylinder', center: [0, 1.38, 0], size: [0.58, 2.44, 0.58], solid: true },
    { id: 'fence-left', type: 'box', center: [-0.73, 0.31, -0.08], size: [0.12, 0.32, 0.84], solid: true },
    { id: 'fence-right', type: 'box', center: [0.73, 0.31, -0.08], size: [0.12, 0.32, 0.84], solid: true },
    { id: 'fence-back', type: 'box', center: [0.0, 0.31, -0.73], size: [0.92, 0.32, 0.12], solid: true },
  ];

  const baseWalkable: WalkableSurface[] = [
    { id: 'island-platform-deck', shape: 'disk', center: [0, 0.162, 0], radius: 1.15, minY: 0.162, maxY: 0.162 },
    { id: 'front-entrance-steps', shape: 'rect', center: [0, 0.30, 0.68], size: [0.48, 0.36], minY: 0.162, maxY: 0.44 },
  ];

  const baseAnchors: NavigationAnchor[] = [
    { id: 'front-door-step', position: [0, 0.162, 0.96], forward: [0, 0, -1] },
    { id: 'rotor-hub-center', position: [0, HUB_Y, HUB_Z], forward: [0, 0, 1] },
    { id: 'weathervane-apex', position: [0, 2.96, 0], forward: [0, 0, 1] },
  ];

  function targetSpeedFor(st: WindmillState): number {
    if (st === 'gale-spin') return 2.4;
    if (st === 'spinning') return 0.85;
    return 0.0;
  }

  function targetPitchFor(st: WindmillState): number {
    if (st === 'gale-spin') return 0.38;
    if (st === 'spinning') return 0.14;
    return 0.08;
  }

  return {
    id: 'A090',
    name: 'windmill',
    root,
    states,
    getState(): WindmillState {
      return currentState;
    },
    setState(state: WindmillState, blend = 1): void {
      if (disposed) return;
      if (state !== 'braked' && state !== 'spinning' && state !== 'gale-spin') return;
      const changed = state !== currentState;
      currentState = state;
      const b = Math.max(0, Math.min(1, blend));
      const tp = targetPitchFor(state);
      currentPitch = currentPitch + (tp - currentPitch) * b;
      updateBladePitchGeometry(currentPitch);

      const tRing = state === 'gale-spin' ? 0.54 : 0.0;
      galeRingOpacity = galeRingOpacity + (tRing - galeRingOpacity) * b;
      windRingMat.opacity = galeRingOpacity;
      windRingMesh.visible = galeRingOpacity > 0.02;

      if (state === 'braked' && b >= 0.99) {
        rotorAngle = BRAKED_ANGLE;
        rotorGroup.rotation.z = rotorAngle;
      } else if (changed && b >= 0.99) {
        lastElapsed = -1;
      }
    },
    update(dt: number, elapsed: number): void {
      if (disposed) return;
      const lerpT = Math.min(1, Math.max(0, dt * 6.0));
      const tp = targetPitchFor(currentState);
      currentPitch += (tp - currentPitch) * lerpT;
      updateBladePitchGeometry(currentPitch);

      const omega = targetSpeedFor(currentState);
      if (currentState === 'braked') {
        const diff = ((BRAKED_ANGLE - (rotorAngle % (Math.PI / 2)) + Math.PI * 0.75) % (Math.PI / 2)) - Math.PI * 0.25;
        rotorAngle += diff * Math.min(1, dt * 10.0);
      } else {
        const isDiscontinuousJump = lastElapsed < 0 || Math.abs(elapsed - lastElapsed - dt) > 0.06;
        if (isDiscontinuousJump) {
          const phaseOffset = currentState === 'spinning' ? 0.36 : 0.35;
          rotorAngle = BRAKED_ANGLE + phaseOffset + omega * elapsed;
        } else {
          rotorAngle += omega * dt;
        }
      }
      lastElapsed = elapsed;
      rotorGroup.rotation.z = rotorAngle;

      const targetOp = currentState === 'gale-spin' ? 0.52 + 0.08 * Math.sin(elapsed * 7.5) : 0.0;
      galeRingOpacity += (targetOp - galeRingOpacity) * Math.min(1, dt * 8.0);
      windRingMat.opacity = galeRingOpacity;
      windRingMesh.visible = galeRingOpacity > 0.02;
      if (windRingMesh.visible) {
        windRingMesh.rotation.z = elapsed * 3.1;
      }

      if (currentState === 'gale-spin') {
        weathervaneGroup.rotation.y = 0.28 + 0.16 * Math.sin(elapsed * 6.4) + 0.06 * Math.cos(elapsed * 11.2);
      } else if (currentState === 'spinning') {
        weathervaneGroup.rotation.y = 0.14 + 0.06 * Math.sin(elapsed * 2.6);
      } else {
        weathervaneGroup.rotation.y = 0.04 * Math.sin(elapsed * 1.1);
      }

      glowMat.emissiveIntensity = 0.74 + (currentState === 'gale-spin' ? 0.16 : 0.06) * Math.sin(elapsed * 3.2);
    },
    getNavigationMeta(): WindmillNavigationMeta {
      return {
        assetId: 'A090',
        code: 'E26',
        state: currentState,
        rotorAngularSpeedRadPerSec: targetSpeedFor(currentState),
        bladePitchRad: Number(currentPitch.toFixed(4)),
        hubPositionMetres: [0, HUB_Y, HUB_Z],
        minTowerClearanceMetres: 0.162,
        colliders: baseColliders.map((c) => ({
          id: c.id,
          type: c.type,
          center: [c.center[0], c.center[1], c.center[2]],
          size: [c.size[0], c.size[1], c.size[2]],
          solid: c.solid,
        })),
        walkableSurfaces: baseWalkable.map((w) => ({
          id: w.id,
          shape: w.shape,
          center: [w.center[0], w.center[1], w.center[2]],
          ...(w.radius !== undefined ? { radius: w.radius } : {}),
          ...(w.size !== undefined ? { size: [w.size[0], w.size[1]] as [number, number] } : {}),
          minY: w.minY,
          maxY: w.maxY,
        })),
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
      vaneMesh.geometry.dispose();
      vaneMat.dispose();
      rotorGeo.dispose();
      rotorMat.dispose();
      windRingGeo.dispose();
      windRingMat.dispose();
      weathervaneGroup.clear();
      rotorGroup.clear();
      root.clear();
    },
  };
}
