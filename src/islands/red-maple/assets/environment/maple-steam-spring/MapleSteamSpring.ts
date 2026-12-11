import * as THREE from 'three';

export const MAPLE_STEAM_SPRING_STATES = ['steaming', 'wind-parted'] as const;
export type MapleSteamSpringState = (typeof MAPLE_STEAM_SPRING_STATES)[number];

export const MAPLE_STEAM_SLICE_CAPACITY = 8;
export const MAPLE_STEAM_MAX_OPACITY = 0.38;

export interface MapleSteamDiagnostics {
  readonly capacity: number;
  activeCount: number;
  cloudOpacity: number;
  maxSliceOpacity: number;
  maxOpacity: number;
  restBlend: number;
  reducedMotion: boolean;
  readonly sliceAlphas: Float32Array;
  readonly cloudMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  readonly wispMesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
}

export interface SpringCollider {
  readonly id: string;
  readonly kind: 'box' | 'cylinder';
  readonly center: readonly [number, number, number];
  readonly size?: readonly [number, number, number];
  readonly radius?: number;
  readonly height?: number;
  readonly solid: boolean;
}

export interface SpringWalkableSurface {
  readonly id: string;
  readonly y: number;
  readonly minXZ: readonly [number, number];
  readonly maxXZ: readonly [number, number];
  readonly material: 'stone' | 'shallows';
}

export interface SpringAnchor {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly yaw: number;
}

export interface MapleSteamSpringNavigationMeta {
  readonly assetId: 'A088';
  readonly code: 'E24';
  readonly state: MapleSteamSpringState;
  readonly blocked: boolean;
  readonly entryGapMetres: number;
  readonly colliders: SpringCollider[];
  readonly walkableSurfaces: SpringWalkableSurface[];
  readonly anchors: SpringAnchor[];
}

export interface MapleSteamSpringAsset {
  readonly id: 'A088';
  readonly code: 'E24';
  readonly name: string;
  readonly root: THREE.Group;
  readonly states: readonly MapleSteamSpringState[];
  getState(): MapleSteamSpringState;
  setState(state: MapleSteamSpringState, blend?: number): void;
  setResting(resting: boolean): void;
  setReducedMotion(reduced: boolean): void;
  getSteamDiagnostics(): MapleSteamDiagnostics;
  update(dt: number, elapsed: number): void;
  getNavigationMeta(): MapleSteamSpringNavigationMeta;
  dispose(): void;
}

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

function hexRgb(hex: string): RGB {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function vLerp(a: V3, b: V3, t: number): V3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function centroid(pts: readonly V3[]): V3 {
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const p of pts) {
    sx += p[0];
    sy += p[1];
    sz += p[2];
  }
  const inv = 1 / Math.max(1, pts.length);
  return [sx * inv, sy * inv, sz * inv];
}

class SolidGeoBuilder {
  readonly pos: number[] = [];
  readonly col: number[] = [];

  get vertexCount(): number {
    return this.pos.length / 3;
  }

  triOut(a: V3, b: V3, c: V3, inside: V3, color: RGB): void {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const mx = (a[0] + b[0] + c[0]) / 3 - inside[0];
    const my = (a[1] + b[1] + c[1]) / 3 - inside[1];
    const mz = (a[2] + b[2] + c[2]) / 3 - inside[2];
    const dot = nx * mx + ny * my + nz * mz;
    const p1 = dot < 0 ? c : b;
    const p2 = dot < 0 ? b : c;
    this.pos.push(a[0], a[1], a[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    this.col.push(color[0], color[1], color[2], color[0], color[1], color[2], color[0], color[1], color[2]);
  }

  quadOut(a: V3, b: V3, c: V3, d: V3, inside: V3, color: RGB): void {
    this.triOut(a, b, c, inside, color);
    this.triOut(a, c, d, inside, color);
  }

  addFrustum(bot: readonly V3[], top: readonly V3[], sideCol: RGB, topCol: RGB, botCol: RGB): void {
    const n = bot.length;
    const mid = centroid([...bot, ...top]);
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      this.quadOut(bot[i], bot[ni], top[ni], top[i], mid, sideCol);
    }
    for (let i = 1; i < n - 1; i++) {
      this.triOut(top[0], top[i], top[i + 1], mid, topCol);
      this.triOut(bot[0], bot[i + 1], bot[i], mid, botCol);
    }
  }

  addOrientedBox(
    center: V3,
    uLat: readonly [number, number],
    uFwd: readonly [number, number],
    halfLat: number,
    halfY: number,
    halfFwd: number,
    sideCol: RGB,
    topCol: RGB,
  ): void {
    const pt = (sl: number, sy: number, sf: number): V3 => [
      center[0] + uLat[0] * sl + uFwd[0] * sf,
      center[1] + sy,
      center[2] + uLat[1] * sl + uFwd[1] * sf,
    ];
    const bot: V3[] = [
      pt(-halfLat, -halfY, -halfFwd),
      pt(halfLat, -halfY, -halfFwd),
      pt(halfLat, -halfY, halfFwd),
      pt(-halfLat, -halfY, halfFwd),
    ];
    const top: V3[] = [
      pt(-halfLat, halfY, -halfFwd),
      pt(halfLat, halfY, -halfFwd),
      pt(halfLat, halfY, halfFwd),
      pt(-halfLat, halfY, halfFwd),
    ];
    this.addFrustum(bot, top, sideCol, topCol, sideCol);
  }

  addFacetedBoulder(
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    y0: number,
    y1: number,
    yaw: number,
    sides: 3 | 4,
    bodyCol: RGB,
    crownCol: RGB,
    edgeCol: RGB,
    tiltX = 0,
  ): void {
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const rot = (lx: number, lz: number): [number, number] => [cx + lx * cy - lz * sy, cz + lx * sy + lz * cy];
    const baseAngles =
      sides === 4
        ? [0.22 * Math.PI, 0.76 * Math.PI, 1.24 * Math.PI, 1.78 * Math.PI]
        : [0.15 * Math.PI, 0.82 * Math.PI, 1.48 * Math.PI];

    const ym = y1 - 0.036;
    const bot: V3[] = [];
    const mid: V3[] = [];
    const top: V3[] = [];
    for (let i = 0; i < baseAngles.length; i++) {
      const a = baseAngles[i];
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const [bx, bz] = rot(ca * rx, sa * rz);
      const [mx, mz] = rot(ca * rx * 0.90, sa * rz * 0.90);
      const [tx, tz] = rot(ca * rx * 0.72, sa * rz * 0.72);
      const slope = ca * tiltX;
      bot.push([bx, y0, bz]);
      mid.push([mx, ym + slope, mz]);
      top.push([tx, y1 + slope, tz]);
    }
    const inside: V3 = [cx, (y0 + y1) * 0.5, cz];
    const n = baseAngles.length;
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      this.quadOut(bot[i], bot[ni], mid[ni], mid[i], inside, bodyCol);
      this.quadOut(mid[i], mid[ni], top[ni], top[i], inside, edgeCol);
    }
    for (let i = 1; i < n - 1; i++) {
      this.triOut(top[0], top[i], top[i + 1], inside, crownCol);
      this.triOut(bot[0], bot[i + 1], bot[i], inside, bodyCol);
    }
  }

  addTrimmedBlock(
    cx: number,
    cz: number,
    wx: number,
    wz: number,
    y0: number,
    y1: number,
    bodyCol: RGB,
    topCol: RGB,
    edgeCol: RGB,
    bevel = 0.018,
  ): void {
    const hx = wx * 0.5;
    const hz = wz * 0.5;
    const ym = Math.max(y0 + (y1 - y0) * 0.5, y1 - bevel);
    const ix = Math.max(0.02, hx - bevel * 0.85);
    const iz = Math.max(0.02, hz - bevel * 0.85);
    const bot: V3[] = [
      [cx - hx, y0, cz - hz],
      [cx + hx, y0, cz - hz],
      [cx + hx, y0, cz + hz],
      [cx - hx, y0, cz + hz],
    ];
    const mid: V3[] = [
      [cx - hx, ym, cz - hz],
      [cx + hx, ym, cz - hz],
      [cx + hx, ym, cz + hz],
      [cx - hx, ym, cz + hz],
    ];
    const top: V3[] = [
      [cx - ix, y1, cz - iz],
      [cx + ix, y1, cz - iz],
      [cx + ix, y1, cz + iz],
      [cx - ix, y1, cz + iz],
    ];
    const inside: V3 = [cx, (y0 + y1) * 0.5, cz];
    for (let i = 0; i < 4; i++) {
      const ni = (i + 1) % 4;
      this.quadOut(bot[i], bot[ni], mid[ni], mid[i], inside, bodyCol);
      this.quadOut(mid[i], mid[ni], top[ni], top[i], inside, edgeCol);
    }
    this.quadOut(top[0], top[1], top[2], top[3], inside, topCol);
    this.quadOut(bot[0], bot[3], bot[2], bot[1], inside, bodyCol);
  }

  addSegmentedPrism(rings: readonly (readonly V3[])[], segColors: readonly RGB[], capCol?: RGB): void {
    const m = rings.length;
    if (m < 2) return;
    const n = rings[0].length;
    for (let s = 0; s < m - 1; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      const mid = centroid([...r0, ...r1]);
      const col = segColors[Math.min(s, segColors.length - 1)];
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        this.quadOut(r0[i], r0[ni], r1[ni], r1[i], mid, col);
      }
      if (s === 0) {
        const c0 = capCol ?? col;
        for (let i = 1; i < n - 1; i++) {
          this.triOut(r0[0], r0[i + 1], r0[i], mid, c0);
        }
      }
      if (s === m - 2) {
        const c1 = capCol ?? col;
        for (let i = 1; i < n - 1; i++) {
          this.triOut(r1[0], r1[i], r1[i + 1], mid, c1);
        }
      }
    }
  }

  addClosedFoamRing(
    cx: number,
    cz: number,
    yBase: number,
    yCrest: number,
    rIn: number,
    rOut: number,
    segs: number,
    crestCol: RGB,
    baseCol: RGB,
  ): void {
    const rMid = (rIn + rOut) * 0.5;
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const in0: V3 = [cx + rIn * c0, yBase, cz + rIn * s0];
      const in1: V3 = [cx + rIn * c1, yBase, cz + rIn * s1];
      const out0: V3 = [cx + rOut * c0, yBase, cz + rOut * s0];
      const out1: V3 = [cx + rOut * c1, yBase, cz + rOut * s1];
      const top0: V3 = [cx + rMid * c0, yCrest, cz + rMid * s0];
      const top1: V3 = [cx + rMid * c1, yCrest, cz + rMid * s1];
      const inside = centroid([in0, in1, out0, out1, top0, top1]);
      this.quadOut(out0, out1, top1, top0, inside, crestCol);
      this.quadOut(in1, in0, top0, top1, inside, crestCol);
      this.quadOut(in1, out1, out0, in0, inside, baseCol);
    }
  }

  addBipyramid(apexA: V3, apexB: V3, loop: readonly V3[], colA: RGB, colB?: RGB): void {
    const inside = vLerp(apexA, apexB, 0.5);
    const cb = colB ?? colA;
    const n = loop.length;
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      this.triOut(apexA, loop[i], loop[ni], inside, colA);
      this.triOut(apexB, loop[ni], loop[i], inside, cb);
    }
  }

  /** Double-sided closed 3D 3-lobed origami maple leaf (12 triangles, watertight genus-0). */
  addMapleLeaf(
    center: V3,
    yaw: number,
    pitch: number,
    roll: number,
    scale: number,
    frontCol: RGB,
    backCol: RGB,
  ): void {
    const euler = new THREE.Euler(pitch, yaw, roll, 'YXZ');
    const q = new THREE.Quaternion().setFromEuler(euler);
    const xf = (lx: number, ly: number, lz: number): V3 => {
      const v = new THREE.Vector3(lx * scale, ly * scale, lz * scale).applyQuaternion(q);
      return [center[0] + v.x, center[1] + v.y, center[2] + v.z];
    };
    const profile: readonly [number, number][] = [
      [0.0, -0.078],
      [0.126, 0.024],
      [0.044, 0.036],
      [0.0, 0.136],
      [-0.044, 0.036],
      [-0.126, 0.024],
    ];
    const loop: V3[] = profile.map(([px, py]) => xf(px, py, 0));
    const apexFront = xf(0, 0.008, 0.015);
    const apexBack = xf(0, 0.008, -0.015);
    this.addBipyramid(apexFront, apexBack, loop, frontCol, backCol);
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    geo.computeBoundingBox();
    return geo;
  }
}

export function createMapleSteamSpring(): MapleSteamSpringAsset {
  const root = new THREE.Group();
  root.name = 'A088_E24_MapleSteamSpring';

  const C_EDGE = hexRgb('#FAF6EE');
  const C_WHITE = hexRgb('#FFFFFF');
  const C_STEAM_WARM = hexRgb('#F6EFE2');
  const C_STEAM_EDGE = hexRgb('#EAE0CE');
  const C_TERRACE_TOP = hexRgb('#C86856');
  const C_TERRACE_SIDE = hexRgb('#A34B3D');
  const C_ROCK_BLUE = hexRgb('#848C9B');
  const C_ROCK_BLUE_HI = hexRgb('#9AA1AE');
  const C_ROCK_WARM = hexRgb('#9A9590');
  const C_ROCK_WARM_HI = hexRgb('#AFA9A2');
  const C_PED_SIDE = hexRgb('#8E8A86');
  const C_PED_TOP = hexRgb('#B2ACA4');
  const C_PEBBLE_A = hexRgb('#DEC4A2');
  const C_PEBBLE_B = hexRgb('#C9A882');
  const C_WATER_DEEP = hexRgb('#5C9DA5');
  const C_WATER_L1 = hexRgb('#7BC0C6');
  const C_WATER_L2 = hexRgb('#9ED8DA');
  const C_WATER_L3 = hexRgb('#DFF4F2');
  const C_TIMBER_LO = hexRgb('#7E5233');
  const C_TIMBER_HI = hexRgb('#9D6B44');
  const C_SPOUT_GOLD = hexRgb('#D6A860');
  const C_SPOUT_SHADE = hexRgb('#B5863E');
  const C_MAPLE_RED = hexRgb('#C84A37');
  const C_MAPLE_ORG = hexRgb('#DF6A3E');
  const C_MAPLE_GOLD = hexRgb('#EA9E45');

  // ---------------------------------------------------------------------------
  // 1. Static Basin, 12 Perimeter Boulders (>=1.15m front gap), 3 Steps & Spout Rig
  // ---------------------------------------------------------------------------
  const staticB = new SolidGeoBuilder();

  // Organic 10-gon Red-Maple Diorama Island Plinth with #FAF6EE bevel & deep-teal inner floor
  {
    const N_BASE = 10;
    const baseBot: V3[] = [];
    const baseMid: V3[] = [];
    const baseTop: V3[] = [];
    const floorBot: V3[] = [];
    const floorTop: V3[] = [];
    for (let i = 0; i < N_BASE; i++) {
      const a = (i / N_BASE) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // Flatten front (+Z, sa > 0.7) slightly so the 3 entry stepping stones lead cleanly onto it
      const frontPull = sa > 0.55 ? 0.84 : 1.0;
      const rx = 1.84 * ca;
      const rz = -0.06 + 1.78 * sa * frontPull;
      baseBot.push([rx * 1.02, 0.0, rz * 1.02]);
      baseMid.push([rx * 1.01, 0.092, rz * 1.01]);
      baseTop.push([rx * 0.99, 0.110, rz * 0.99]);
      floorBot.push([1.34 * ca, 0.105, -0.06 + 1.26 * sa]);
      floorTop.push([1.32 * ca, 0.118, -0.06 + 1.24 * sa]);
    }
    const baseIn: V3 = [0, 0.055, -0.06];
    for (let i = 0; i < N_BASE; i++) {
      const ni = (i + 1) % N_BASE;
      staticB.quadOut(baseBot[i], baseBot[ni], baseMid[ni], baseMid[i], baseIn, C_TERRACE_SIDE);
      staticB.quadOut(baseMid[i], baseMid[ni], baseTop[ni], baseTop[i], baseIn, C_EDGE);
    }
    for (let i = 1; i < N_BASE - 1; i++) {
      staticB.triOut(baseTop[0], baseTop[i], baseTop[i + 1], baseIn, C_TERRACE_TOP);
      staticB.triOut(baseBot[0], baseBot[i + 1], baseBot[i], baseIn, C_TERRACE_SIDE);
    }
    staticB.addFrustum(floorBot, floorTop, C_WATER_DEEP, C_WATER_DEEP, C_TERRACE_TOP);
  }

  // 12 Multi-Faceted Blue-Grey / Warm-Grey Perimeter Boulders with #FAF6EE Top Cut-Edges
  // Front-left (-38 deg) inner X = -0.97 + 0.31 = -0.66 m;
  // Front-right (+38 deg) inner X = +0.97 - 0.31 = +0.66 m -> net clear front gap = 1.32 m (>= 1.15 m!)
  // Right-rear gap between +102 deg and +167 deg leaves crisp clearance around the flat-topped pedestal!
  const rockSpecs: readonly {
    deg: number;
    rad: number;
    rx: number;
    rz: number;
    h: number;
    sides: 3 | 4;
    warm: boolean;
    yaw: number;
  }[] = [
    { deg: -38, rad: 1.58, rx: 0.31, rz: 0.28, h: 0.46, sides: 4, warm: false, yaw: 0.25 },
    { deg: -63, rad: 1.56, rx: 0.33, rz: 0.29, h: 0.54, sides: 3, warm: true, yaw: 0.72 },
    { deg: -88, rad: 1.55, rx: 0.33, rz: 0.30, h: 0.50, sides: 4, warm: false, yaw: 1.15 },
    { deg: -113, rad: 1.57, rx: 0.34, rz: 0.30, h: 0.62, sides: 3, warm: false, yaw: 1.68 },
    { deg: -138, rad: 1.57, rx: 0.34, rz: 0.29, h: 0.65, sides: 4, warm: true, yaw: 2.12 },
    { deg: -162, rad: 1.56, rx: 0.32, rz: 0.28, h: 0.58, sides: 3, warm: false, yaw: 2.65 },
    { deg: 176, rad: 1.56, rx: 0.31, rz: 0.28, h: 0.60, sides: 3, warm: true, yaw: 3.05 },
    { deg: 165, rad: 1.60, rx: 0.25, rz: 0.24, h: 0.51, sides: 3, warm: false, yaw: 0.45 },
    { deg: 102, rad: 1.60, rx: 0.26, rz: 0.24, h: 0.50, sides: 3, warm: true, yaw: 1.48 },
    { deg: 80, rad: 1.56, rx: 0.32, rz: 0.29, h: 0.54, sides: 3, warm: false, yaw: 1.85 },
    { deg: 59, rad: 1.56, rx: 0.31, rz: 0.28, h: 0.48, sides: 3, warm: true, yaw: 2.35 },
    { deg: 38, rad: 1.58, rx: 0.31, rz: 0.28, h: 0.45, sides: 4, warm: false, yaw: -0.28 },
  ];

  for (const rk of rockSpecs) {
    const phi = (rk.deg * Math.PI) / 180;
    const cx = rk.rad * Math.sin(phi);
    const cz = -0.06 + rk.rad * Math.cos(phi);
    staticB.addFacetedBoulder(
      cx,
      cz,
      rk.rx,
      rk.rz,
      0.10,
      rk.h,
      rk.yaw,
      rk.sides,
      rk.warm ? C_ROCK_WARM : C_ROCK_BLUE,
      rk.warm ? C_ROCK_WARM_HI : C_ROCK_BLUE_HI,
      C_EDGE,
      -0.014,
    );
  }

  // Three Progressive Non-Overlapping Entry Stepping Stones in the 1.32 m Front Gap
  staticB.addTrimmedBlock(0.0, 1.78, 0.72, 0.28, 0.0, 0.075, C_ROCK_BLUE, C_ROCK_BLUE_HI, C_EDGE, 0.015);
  staticB.addTrimmedBlock(0.0, 1.40, 0.68, 0.28, 0.0, 0.140, C_ROCK_WARM, C_ROCK_WARM_HI, C_EDGE, 0.016);
  staticB.addTrimmedBlock(0.0, 1.02, 0.64, 0.28, 0.0, 0.205, C_ROCK_BLUE, C_PED_TOP, C_EDGE, 0.016);

  // Decorative Red-Maple Leaves perched on Front Shore Boulders
  staticB.addMapleLeaf([-0.92, 0.47, 1.18], 0.42, -1.48, 0.08, 0.92, C_MAPLE_RED, C_MAPLE_ORG);
  staticB.addMapleLeaf([0.94, 0.46, 1.16], -0.55, -1.50, -0.06, 0.88, C_MAPLE_ORG, C_MAPLE_RED);

  // Pool Floor Warm Pebbles
  const pebbles: readonly [number, number, number][] = [
    [-0.58, 0.48, 0.076],
    [0.54, 0.42, 0.068],
    [-0.72, -0.22, 0.074],
    [-0.32, -0.68, 0.068],
  ];
  for (let pi = 0; pi < pebbles.length; pi++) {
    const [px, pz, pr] = pebbles[pi];
    staticB.addBipyramid(
      [px, 0.155, pz],
      [px, 0.105, pz],
      [
        [px - pr, 0.13, pz],
        [px, 0.13, pz + pr * 0.85],
        [px + pr, 0.13, pz],
        [px, 0.13, pz - pr * 0.85],
      ],
      pi % 2 === 0 ? C_PEBBLE_A : C_PEBBLE_B,
      C_PEBBLE_B,
    );
  }

  // Dedicated Flat-Topped Pedestal Stone in Right-Rear Rock Gap (deg +134.5, zero neighbor overlap!)
  const PHI_PED = (134.5 * Math.PI) / 180;
  const PX = 1.54 * Math.sin(PHI_PED);
  const PZ = -0.06 + 1.54 * Math.cos(PHI_PED);
  const SX = 0.46;
  const SZ = -0.44;
  const dx = SX - PX;
  const dz = SZ - PZ;
  const dLen = Math.hypot(dx, dz);
  const uFwd: readonly [number, number] = [dx / dLen, dz / dLen];
  const uLat: readonly [number, number] = [uFwd[1], -uFwd[0]]; // right-front sunlit normal direction!

  const pedPt = (sl: number, y: number, sf: number): V3 => [
    PX + uLat[0] * sl + uFwd[0] * sf,
    y,
    PZ + uLat[1] * sl + uFwd[1] * sf,
  ];

  const Y_PED_TOP = 0.41;
  const pedBot: V3[] = [pedPt(-0.29, 0.10, -0.22), pedPt(0.29, 0.10, -0.22), pedPt(0.29, 0.10, 0.22), pedPt(-0.29, 0.10, 0.22)];
  const pedMid: V3[] = [pedPt(-0.28, 0.382, -0.21), pedPt(0.28, 0.382, -0.21), pedPt(0.28, 0.382, 0.21), pedPt(-0.28, 0.382, 0.21)];
  const pedTop: V3[] = [pedPt(-0.26, Y_PED_TOP, -0.19), pedPt(0.26, Y_PED_TOP, -0.19), pedPt(0.26, Y_PED_TOP, 0.19), pedPt(-0.26, Y_PED_TOP, 0.19)];
  const pedInside: V3 = [PX, 0.25, PZ];
  for (let i = 0; i < 4; i++) {
    const ni = (i + 1) % 4;
    staticB.quadOut(pedBot[i], pedBot[ni], pedMid[ni], pedMid[i], pedInside, C_PED_SIDE);
    staticB.quadOut(pedMid[i], pedMid[ni], pedTop[ni], pedTop[i], pedInside, C_EDGE);
  }
  staticB.quadOut(pedTop[0], pedTop[1], pedTop[2], pedTop[3], pedInside, C_PED_TOP);
  staticB.quadOut(pedBot[0], pedBot[3], pedBot[2], pedBot[1], pedInside, C_PED_SIDE);

  // Symmetric Dual-Post Timber Portal Frame + Cantilever Diagonal Braces (100% on pedestal top!)
  const POST_LAT = 0.175;
  for (const sgn of [-1, 1] as const) {
    staticB.addOrientedBox(
      pedPt(sgn * POST_LAT, 0.70, -0.02),
      uLat,
      uFwd,
      0.042,
      0.29,
      0.042,
      C_TIMBER_LO,
      C_TIMBER_HI,
    );

    const b0: V3[] = [
      pedPt(sgn * POST_LAT - 0.030, 0.51, 0.01),
      pedPt(sgn * POST_LAT + 0.030, 0.51, 0.01),
      pedPt(sgn * POST_LAT + 0.030, 0.57, 0.01),
      pedPt(sgn * POST_LAT - 0.030, 0.57, 0.01),
    ];
    const b1: V3[] = [
      pedPt(sgn * 0.085 - 0.028, 0.81, 0.28),
      pedPt(sgn * 0.085 + 0.028, 0.81, 0.28),
      pedPt(sgn * 0.085 + 0.028, 0.86, 0.28),
      pedPt(sgn * 0.085 - 0.028, 0.86, 0.28),
    ];
    staticB.addFrustum(b0, b1, C_TIMBER_LO, C_TIMBER_HI, C_TIMBER_LO);
  }

  staticB.addOrientedBox(pedPt(0, 0.845, -0.02), uLat, uFwd, 0.25, 0.035, 0.046, C_TIMBER_LO, C_TIMBER_HI);
  staticB.addOrientedBox(pedPt(0, 1.022, -0.02), uLat, uFwd, 0.265, 0.032, 0.050, C_TIMBER_HI, C_EDGE);

  // Honey-Gold U-Shaped Bamboo/Wood Trough (#D6A860, sealed at both front & rear ends!)
  const SF_BACK = -0.18;
  const SF_FRONT = 0.50;
  const Y_TR_BACK = 0.91;
  const Y_TR_FRONT = 0.84;

  const troughSliceBox = (lat0: number, lat1: number, dy0: number, dy1: number, sf0: number, sf1: number, topC: RGB) => {
    const t0 = (sf0 - SF_BACK) / (SF_FRONT - SF_BACK);
    const t1 = (sf1 - SF_BACK) / (SF_FRONT - SF_BACK);
    const yb0 = Y_TR_BACK + (Y_TR_FRONT - Y_TR_BACK) * t0;
    const yb1 = Y_TR_BACK + (Y_TR_FRONT - Y_TR_BACK) * t1;
    const rearLoop: V3[] = [
      pedPt(lat0, yb0 + dy0, sf0),
      pedPt(lat1, yb0 + dy0, sf0),
      pedPt(lat1, yb0 + dy1, sf0),
      pedPt(lat0, yb0 + dy1, sf0),
    ];
    const frontLoop: V3[] = [
      pedPt(lat0, yb1 + dy0, sf1),
      pedPt(lat1, yb1 + dy0, sf1),
      pedPt(lat1, yb1 + dy1, sf1),
      pedPt(lat0, yb1 + dy1, sf1),
    ];
    staticB.addFrustum(rearLoop, frontLoop, C_SPOUT_GOLD, topC, C_SPOUT_SHADE);
  };

  troughSliceBox(-0.112, 0.112, 0.0, 0.032, SF_BACK, SF_FRONT, C_SPOUT_SHADE);
  troughSliceBox(-0.112, -0.080, 0.032, 0.118, SF_BACK, SF_FRONT, C_EDGE);
  troughSliceBox(0.080, 0.112, 0.032, 0.118, SF_BACK, SF_FRONT, C_EDGE);
  // Sealed rear bulkhead end-cap (首封口)
  troughSliceBox(-0.080, 0.080, 0.032, 0.116, SF_BACK, SF_BACK + 0.034, C_SPOUT_GOLD);
  // Sealed front submerged weir end-cap sill (尾封口, water crests cleanly over dy = 0.045!)
  troughSliceBox(-0.080, 0.080, 0.032, 0.044, SF_FRONT - 0.028, SF_FRONT, C_SPOUT_GOLD);

  const staticGeo = staticB.build();
  const paperMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.85,
    metalness: 0.04,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const staticMesh = new THREE.Mesh(staticGeo, paperMat);
  staticMesh.name = 'SpringRockeryAndSpoutPortal';
  root.add(staticMesh);

  // ---------------------------------------------------------------------------
  // 2. Three Concentric Stepped Spring Water Layers + Concentric White Splash Rings
  // ---------------------------------------------------------------------------
  const waterB = new SolidGeoBuilder();
  const addWaterTerrace = (
    cx: number,
    cz: number,
    rx: number,
    rz: number,
    y0: number,
    y1: number,
    bevelW: number,
    waterCol: RGB,
  ) => {
    const N = 8;
    const bot: V3[] = [];
    const top: V3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + 0.18;
      const wob = 1 + 0.05 * Math.sin(i * 2.3);
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      bot.push([cx + ca * (rx + bevelW) * wob, y0, cz + sa * (rz + bevelW) * wob]);
      top.push([cx + ca * rx * wob, y1, cz + sa * rz * wob]);
    }
    waterB.addFrustum(bot, top, C_EDGE, waterCol, waterCol);
  };

  addWaterTerrace(0.0, -0.05, 1.12, 1.04, 0.118, 0.164, 0.052, C_WATER_L1);
  addWaterTerrace(0.06, -0.10, 0.78, 0.72, 0.164, 0.198, 0.046, C_WATER_L2);
  addWaterTerrace(0.20, -0.22, 0.44, 0.40, 0.198, 0.226, 0.040, C_WATER_L3);

  waterB.addClosedFoamRing(SX, SZ, 0.224, 0.260, 0.10, 0.175, 6, C_WHITE, C_EDGE);
  waterB.addClosedFoamRing(SX, SZ, 0.222, 0.246, 0.23, 0.295, 6, C_EDGE, C_WATER_L3);

  const waterGeo = waterB.build();
  const waterMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.48,
    metalness: 0.06,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.name = 'LayeredPapercraftWater';
  root.add(waterMesh);

  // ---------------------------------------------------------------------------
  // 3. Five Floating Double-Sided Closed Brick-Red / Orange-Gold Paper Maple Leaves
  // ---------------------------------------------------------------------------
  const leavesB = new SolidGeoBuilder();
  const floatingLeafCoords: readonly { pos: V3; yaw: number; scale: number; c1: RGB; c2: RGB }[] = [
    { pos: [-0.46, 0.238, 0.22], yaw: 0.4, scale: 0.94, c1: C_MAPLE_RED, c2: C_MAPLE_ORG },
    { pos: [-0.22, 0.240, -0.34], yaw: 1.8, scale: 0.88, c1: C_MAPLE_GOLD, c2: C_MAPLE_ORG },
    { pos: [0.34, 0.238, 0.30], yaw: -0.9, scale: 0.92, c1: C_MAPLE_ORG, c2: C_MAPLE_RED },
    { pos: [-0.58, 0.236, -0.18], yaw: 2.6, scale: 0.80, c1: C_MAPLE_RED, c2: C_MAPLE_GOLD },
    { pos: [0.06, 0.240, 0.48], yaw: -2.1, scale: 0.86, c1: C_MAPLE_GOLD, c2: C_MAPLE_RED },
  ];
  for (const lf of floatingLeafCoords) {
    leavesB.addMapleLeaf(lf.pos, lf.yaw, -Math.PI * 0.5, 0.03, lf.scale, lf.c1, lf.c2);
  }
  const leavesGeo = leavesB.build();
  const leavesMesh = new THREE.Mesh(leavesGeo, paperMat);
  leavesMesh.name = 'FloatingMapleLeaves';
  root.add(leavesMesh);

  // ---------------------------------------------------------------------------
  // 4. Pouring Origami Waterfall Ribbon (outward normals facing right-front sunlit side!)
  // ---------------------------------------------------------------------------
  const streamB = new SolidGeoBuilder();
  const streamStations: readonly { sf: number; y: number; halfW: number; crestBulge: number }[] = [
    { sf: 0.28, y: 0.902, halfW: 0.072, crestBulge: 0.022 },
    { sf: 0.51, y: 0.888, halfW: 0.074, crestBulge: 0.032 },
    { sf: 0.69, y: 0.725, halfW: 0.082, crestBulge: 0.046 },
    { sf: 0.84, y: 0.485, halfW: 0.094, crestBulge: 0.052 },
    { sf: 0.94, y: 0.226, halfW: 0.108, crestBulge: 0.056 },
  ];
  const streamRings: V3[][] = streamStations.map((st) => [
    pedPt(-st.halfW, st.y, st.sf),
    pedPt(st.halfW * 0.42, st.y + 0.018, st.sf + st.crestBulge),
    pedPt(st.halfW, st.y, st.sf - 0.006),
    pedPt(0.0, st.y - 0.024, st.sf - 0.034),
  ]);
  streamB.addSegmentedPrism(streamRings, [C_WATER_L3, C_WHITE, C_WATER_L2, C_EDGE], C_WHITE);
  const streamGeo = streamB.build();
  const streamBasePos = new Float32Array(streamGeo.attributes.position.array as Float32Array);
  const streamMesh = new THREE.Mesh(streamGeo, waterMat);
  streamMesh.name = 'OrigamiWaterfallStream';
  root.add(streamMesh);

  // ---------------------------------------------------------------------------
  // 5. Merged Single-DrawCall Closed Semi-Transparent Steam Clouds & S-Ribbons
  //    (Draw Calls = 5 <= 8, morphed smoothly between 'steaming' and 'wind-parted')
  // ---------------------------------------------------------------------------
  const steamBuildA = new SolidGeoBuilder(); // 'steaming' vertex positions
  const steamBuildB = new SolidGeoBuilder(); // 'wind-parted' vertex positions
  const plumePhases: number[] = [];

  const appendTransformedPlume = (
    localBuilderFn: (b: SolidGeoBuilder) => void,
    posA: V3,
    rotA: V3,
    sclA: V3,
    posB: V3,
    rotB: V3,
    sclB: V3,
    phase: number,
  ) => {
    const tmp = new SolidGeoBuilder();
    localBuilderFn(tmp);
    const mA = new THREE.Matrix4().compose(
      new THREE.Vector3(posA[0], posA[1], posA[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotA[0], rotA[1], rotA[2], 'YXZ')),
      new THREE.Vector3(sclA[0], sclA[1], sclA[2]),
    );
    const mB = new THREE.Matrix4().compose(
      new THREE.Vector3(posB[0], posB[1], posB[2]),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rotB[0], rotB[1], rotB[2], 'YXZ')),
      new THREE.Vector3(sclB[0], sclB[1], sclB[2]),
    );
    const v = new THREE.Vector3();
    for (let i = 0; i < tmp.pos.length; i += 3) {
      v.set(tmp.pos[i], tmp.pos[i + 1], tmp.pos[i + 2]).applyMatrix4(mA);
      steamBuildA.pos.push(v.x, v.y, v.z);
      steamBuildA.col.push(tmp.col[i], tmp.col[i + 1], tmp.col[i + 2]);

      v.set(tmp.pos[i], tmp.pos[i + 1], tmp.pos[i + 2]).applyMatrix4(mB);
      steamBuildB.pos.push(v.x, v.y, v.z);
      steamBuildB.col.push(tmp.col[i], tmp.col[i + 1], tmp.col[i + 2]);
      plumePhases.push(phase);
    }
  };

  const makeCurledSRibbon = (height: number, width: number, sAmp: number) => (b: SolidGeoBuilder) => {
    const rings: V3[][] = [];
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const y = t * height;
      const sx = Math.sin(t * Math.PI * 1.55) * sAmp + (t > 0.7 ? 0.08 : 0);
      const sz = Math.cos(t * Math.PI * 1.25) * sAmp * 0.55;
      const w = width * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + t * 0.65)));
      const th = 0.032 + 0.018 * Math.sin(Math.PI * t);
      rings.push([
        [sx - w, y, sz],
        [sx, y + 0.012, sz + th],
        [sx + w, y, sz],
        [sx, y - 0.012, sz - th],
      ]);
    }
    b.addSegmentedPrism(rings, [C_STEAM_EDGE, C_STEAM_WARM, C_STEAM_EDGE], C_STEAM_WARM);
  };

  const makeSteamCloudCluster = (rad: number) => (b: SolidGeoBuilder) => {
    const addLobe = (ox: number, oy: number, oz: number, r: number, col: RGB) => {
      b.addBipyramid(
        [ox, oy + r * 0.72, oz],
        [ox, oy - r * 0.58, oz],
        [
          [ox - r, oy, oz],
          [ox, oy + 0.014, oz + r * 0.88],
          [ox + r, oy, oz],
          [ox, oy - 0.014, oz - r * 0.88],
        ],
        col,
        C_STEAM_EDGE,
      );
    };
    addLobe(0, 0, 0, rad, C_STEAM_WARM);
    addLobe(rad * 0.60, rad * 0.22, rad * 0.16, rad * 0.74, C_STEAM_EDGE);
  };

  // 3 S-shaped curling mist ribbons + 3 origami steam cloud puffs
  appendTransformedPlume(
    makeCurledSRibbon(1.06, 0.18, 0.15),
    [-0.08, 0.28, -0.05],
    [0.04, 0.25, -0.06],
    [1.05, 1.05, 1.05],
    [-1.12, 0.52, -0.16],
    [0.10, 0.55, 0.36],
    [0.62, 0.52, 0.62],
    0.0,
  );
  appendTransformedPlume(
    makeCurledSRibbon(1.12, 0.20, 0.16),
    [0.34, 0.28, -0.34],
    [-0.05, -0.40, 0.06],
    [1.08, 1.08, 1.08],
    [1.10, 0.54, 0.34],
    [0.12, -0.75, -0.38],
    [0.60, 0.50, 0.60],
    1.7,
  );
  appendTransformedPlume(
    makeCurledSRibbon(0.96, 0.16, 0.13),
    [-0.24, 0.30, 0.18],
    [0.06, 1.05, 0.04],
    [1.0, 1.0, 1.0],
    [-0.76, 0.54, -1.04],
    [-0.28, 1.35, 0.30],
    [0.58, 0.48, 0.58],
    3.3,
  );
  appendTransformedPlume(
    makeSteamCloudCluster(0.27),
    [0.06, 0.64, -0.10],
    [0.0, 0.2, 0.0],
    [1.12, 1.04, 1.12],
    [-1.08, 0.68, 0.56],
    [0.14, 0.6, 0.24],
    [0.64, 0.48, 0.64],
    0.9,
  );
  appendTransformedPlume(
    makeSteamCloudCluster(0.25),
    [0.36, 0.84, -0.32],
    [0.0, -0.5, 0.0],
    [1.08, 1.02, 1.08],
    [1.06, 0.72, -0.52],
    [-0.16, -0.8, -0.22],
    [0.62, 0.48, 0.62],
    2.4,
  );
  appendTransformedPlume(
    makeSteamCloudCluster(0.23),
    [-0.16, 1.04, -0.02],
    [0.0, 0.8, 0.0],
    [1.04, 1.0, 1.04],
    [0.16, 0.76, -1.18],
    [-0.28, 1.1, 0.14],
    [0.58, 0.46, 0.58],
    4.1,
  );

  const steamGeo = steamBuildA.build();
  const steamGeoB = steamBuildB.build();
  const steamPosA = new Float32Array(steamBuildA.pos);
  const steamPosB = new Float32Array(steamBuildB.pos);
  const steamNormA = new Float32Array((steamGeo.attributes.normal as THREE.BufferAttribute).array as Float32Array);
  const steamNormB = new Float32Array((steamGeoB.attributes.normal as THREE.BufferAttribute).array as Float32Array);
  steamGeoB.dispose();
  const plumePhasesF32 = new Float32Array(plumePhases);

  const steamMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.21,
    depthWrite: false,
    roughness: 0.82,
    metalness: 0.0,
    emissive: new THREE.Color('#F5ECE0'),
    emissiveIntensity: 0.08,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const steamMesh = new THREE.Mesh(steamGeo, steamMat);
  steamMesh.name = 'WarmPaperSteamClouds';
  steamMesh.castShadow = false;
  steamMesh.receiveShadow = false;
  steamMesh.renderOrder = 1;
  root.add(steamMesh);

  // ---------------------------------------------------------------------------
  // 5b. Fixed-Capacity Pooled Instanced Rising Paper-Mist Slices (0 per-frame alloc)
  // ---------------------------------------------------------------------------
  const wispGeo = new THREE.InstancedBufferGeometry();
  wispGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  wispGeo.setIndex([0, 1, 2, 0, 2, 3]);
  const wispPosScale = new Float32Array(MAPLE_STEAM_SLICE_CAPACITY * 4);
  const wispStyle = new Float32Array(MAPLE_STEAM_SLICE_CAPACITY * 4);
  const wispPosAttr = new THREE.InstancedBufferAttribute(wispPosScale, 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  const wispStyleAttr = new THREE.InstancedBufferAttribute(wispStyle, 4).setUsage(
    THREE.DynamicDrawUsage,
  );
  wispGeo.setAttribute('aWispPosScale', wispPosAttr);
  wispGeo.setAttribute('aWispStyle', wispStyleAttr);
  wispGeo.instanceCount = MAPLE_STEAM_SLICE_CAPACITY;

  const seedPhase = new Float32Array([0.0, 0.135, 0.27, 0.405, 0.52, 0.655, 0.78, 0.905]);
  const seedTheta = new Float32Array([0.15, 0.98, 1.82, 2.64, 3.45, 4.28, 5.06, 5.79]);
  const seedRadius = new Float32Array([0.24, 0.46, 0.34, 0.56, 0.28, 0.50, 0.38, 0.44]);
  const seedScale = new Float32Array([0.24, 0.29, 0.22, 0.27, 0.25, 0.30, 0.23, 0.26]);

  const wispMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    uniforms: {
      uWarm: { value: new THREE.Color('#F8EFE0') },
      uEdge: { value: new THREE.Color('#E3D3BA') },
    },
    vertexShader: `
      attribute vec4 aWispPosScale;
      attribute vec4 aWispStyle;
      varying vec2 vPaper;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(aWispPosScale.xyz, 1.0);
        float c = cos(aWispStyle.z);
        float s = sin(aWispStyle.z);
        vec2 quad = vec2(position.x * c - position.y * s, position.x * s + position.y * c);
        mv.xy += quad * aWispPosScale.w * vec2(1.0, aWispStyle.y);
        gl_Position = projectionMatrix * mv;
        vPaper = position.xy * vec2(aWispStyle.w, 1.0);
        vAlpha = aWispStyle.x;
      }
    `,
    fragmentShader: `
      varying vec2 vPaper;
      varying float vAlpha;
      uniform vec3 uWarm;
      uniform vec3 uEdge;
      void main() {
        vec2 p = vPaper;
        float d = min(
          length((p - vec2(-0.42, -0.10)) * vec2(0.94, 1.15)) - 0.42,
          min(
            length((p - vec2(0.04, 0.12)) * vec2(1.0, 1.10)) - 0.56,
            length((p - vec2(0.48, -0.08)) * vec2(0.96, 1.22)) - 0.40
          )
        );
        float aa = 0.08;
        float mask = 1.0 - smoothstep(-aa, aa, d);
        float alpha = vAlpha * mask;
        if (alpha < 0.008) discard;
        float inner = (1.0 - smoothstep(-0.26, -0.04, d)) * smoothstep(-0.85, 0.45, p.y);
        gl_FragColor = vec4(mix(uEdge, uWarm, 0.42 + 0.58 * inner), alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const wispMesh = new THREE.Mesh(wispGeo, wispMat);
  wispMesh.name = 'WarmPaperSteamWisps';
  wispMesh.frustumCulled = false;
  wispMesh.castShadow = false;
  wispMesh.receiveShadow = false;
  wispMesh.renderOrder = 2;
  root.add(wispMesh);

  // ---------------------------------------------------------------------------
  // 6. State Machine, Dynamic Waterfall & Pooled Steam Animation, Navigation & Dispose
  // ---------------------------------------------------------------------------
  let currentState: MapleSteamSpringState = 'steaming';
  let partedBlend = 0;
  let restingTarget = 0;
  let restBlend = 0;
  let reducedMotion = false;
  let lastElapsed: number | undefined;
  let springElapsed = 0;
  let wispPhase = 0;
  let disposed = false;

  const sliceAlphas = new Float32Array(MAPLE_STEAM_SLICE_CAPACITY);
  const diagnostics: MapleSteamDiagnostics = {
    capacity: MAPLE_STEAM_SLICE_CAPACITY,
    activeCount: MAPLE_STEAM_SLICE_CAPACITY,
    cloudOpacity: steamMat.opacity,
    maxSliceOpacity: 0,
    maxOpacity: steamMat.opacity,
    restBlend: 0,
    reducedMotion: false,
    sliceAlphas,
    cloudMesh: steamMesh,
    wispMesh,
  };

  const updateStreamFlatNormalsInPlace = (sArr: Float32Array, nArr: Float32Array) => {
    for (let i = 0; i < sArr.length; i += 9) {
      const ax = sArr[i];
      const ay = sArr[i + 1];
      const az = sArr[i + 2];
      const abx = sArr[i + 3] - ax;
      const aby = sArr[i + 4] - ay;
      const abz = sArr[i + 5] - az;
      const acx = sArr[i + 6] - ax;
      const acy = sArr[i + 7] - ay;
      const acz = sArr[i + 8] - az;
      let nx = aby * acz - abz * acy;
      let ny = abz * acx - abx * acz;
      let nz = abx * acy - aby * acx;
      const inv = 1 / (Math.hypot(nx, ny, nz) || 1);
      nx *= inv;
      ny *= inv;
      nz *= inv;
      nArr[i] = nArr[i + 3] = nArr[i + 6] = nx;
      nArr[i + 1] = nArr[i + 4] = nArr[i + 7] = ny;
      nArr[i + 2] = nArr[i + 5] = nArr[i + 8] = nz;
    }
  };

  const syncSteam = (stepDt: number, elapsed: number) => {
    const rate = restingTarget > restBlend ? 3.2 : 2.2;
    restBlend += (restingTarget - restBlend) * (1 - Math.exp(-stepDt * rate));
    if (Math.abs(restingTarget - restBlend) < 1e-4) restBlend = restingTarget;

    const posAttr = steamGeo.attributes.position as THREE.BufferAttribute;
    const normAttr = steamGeo.attributes.normal as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const nArr = normAttr.array as Float32Array;
    const b = partedBlend;
    const inv = 1 - b;
    const motionScale = reducedMotion ? 0.35 : 1.0;
    const riseLift = restBlend * 0.045 * (reducedMotion ? 0.5 : 1.0);

    for (let vi = 0, i = 0; i < arr.length; vi++, i += 3) {
      const ph = plumePhasesF32[vi];
      const bx = steamPosA[i] * inv + steamPosB[i] * b;
      const by = steamPosA[i + 1] * inv + steamPosB[i + 1] * b;
      const bz = steamPosA[i + 2] * inv + steamPosB[i + 2] * b;
      const hFac = Math.max(0, (by - 0.26) * 0.72) * motionScale;
      arr[i] = bx + Math.sin(elapsed * 1.45 + ph + by * 2.1) * 0.024 * hFac;
      arr[i + 1] = by + riseLift * hFac + Math.sin(elapsed * 1.75 + ph) * 0.026 * motionScale * (1 - b * 0.4);
      arr[i + 2] = bz + Math.cos(elapsed * 1.35 + ph + bx * 1.9) * 0.020 * hFac;

      let nx = steamNormA[i] * inv + steamNormB[i] * b;
      let ny = steamNormA[i + 1] * inv + steamNormB[i + 1] * b;
      let nz = steamNormA[i + 2] * inv + steamNormB[i + 2] * b;
      const nInv = 1 / (Math.hypot(nx, ny, nz) || 1);
      nArr[i] = nx * nInv;
      nArr[i + 1] = ny * nInv;
      nArr[i + 2] = nz * nInv;
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    const rawCloudOpacity =
      (0.20 + 0.11 * restBlend) * (1 - 0.44 * b) * (reducedMotion ? 0.72 : 1.0);
    const cloudOpacity = Math.min(MAPLE_STEAM_MAX_OPACITY, Math.max(0, rawCloudOpacity));
    steamMat.opacity = cloudOpacity;

    const activeCount = reducedMotion ? 4 : MAPLE_STEAM_SLICE_CAPACITY;
    const cycleRate = reducedMotion ? 0.13 : 0.24 + 0.08 * restBlend;
    // Changing the rate changes the next increment, not all the elapsed time.
    wispPhase = (wispPhase + stepDt * cycleRate) % 1;
    let maxSliceOpacity = 0;

    for (let k = 0; k < MAPLE_STEAM_SLICE_CAPACITY; k++) {
      if (k >= activeCount) {
        sliceAlphas[k] = 0;
        wispStyle[k * 4] = 0;
        continue;
      }
      const u = (wispPhase + seedPhase[k]) % 1;
      const s = Math.sin(Math.PI * u);
      const env = s * Math.sqrt(s);
      const peak =
        (0.21 + 0.14 * restBlend) *
        (1 - 0.45 * b) *
        (reducedMotion ? 0.72 : 1.0) *
        (0.86 + 0.07 * (k % 3));
      const alpha = Math.min(MAPLE_STEAM_MAX_OPACITY, Math.max(0, env * peak));
      sliceAlphas[k] = alpha;
      if (alpha > maxSliceOpacity) maxSliceOpacity = alpha;

      const spread = 1 + (0.24 + 0.16 * restBlend) * u + b * 0.52 * u;
      const ang = seedTheta[k] + Math.sin(elapsed * 0.78 + k * 1.17) * 0.16 * motionScale;
      const rad = seedRadius[k] * spread;
      const pBase = k * 4;
      wispPosScale[pBase] = Math.cos(ang) * rad + b * (k % 2 === 0 ? -0.40 : 0.40) * u;
      wispPosScale[pBase + 1] =
        0.24 + (0.64 + 0.24 * restBlend) * (reducedMotion ? 0.56 : 1.0) * u;
      wispPosScale[pBase + 2] = -0.06 + Math.sin(ang) * rad * 0.92;
      wispPosScale[pBase + 3] =
        seedScale[k] * (0.72 + 0.44 * u + 0.12 * restBlend) * (reducedMotion ? 0.88 : 1.0);

      wispStyle[pBase] = alpha;
      wispStyle[pBase + 1] = 0.66 + 0.10 * u;
      wispStyle[pBase + 2] = Math.sin(elapsed * 0.65 + k * 0.9) * 0.14 * motionScale;
      wispStyle[pBase + 3] = k % 2 === 0 ? 1 : -1;
    }

    wispGeo.instanceCount = activeCount;
    wispPosAttr.needsUpdate = true;
    wispStyleAttr.needsUpdate = true;

    diagnostics.activeCount = activeCount;
    diagnostics.cloudOpacity = cloudOpacity;
    diagnostics.maxSliceOpacity = maxSliceOpacity;
    diagnostics.maxOpacity = cloudOpacity > maxSliceOpacity ? cloudOpacity : maxSliceOpacity;
    diagnostics.restBlend = restBlend;
    diagnostics.reducedMotion = reducedMotion;
  };

  const setState = (state: MapleSteamSpringState, blend = 1): void => {
    if (disposed) return;
    if (!MAPLE_STEAM_SPRING_STATES.includes(state)) return;
    currentState = state;
    const b = Math.max(0, Math.min(1, blend));
    partedBlend = state === 'wind-parted' ? b : 1 - b;
    syncSteam(0, springElapsed);
  };

  const setResting = (resting: boolean): void => {
    if (disposed) return;
    restingTarget = resting ? 1 : 0;
  };

  const setReducedMotion = (reduced: boolean): void => {
    if (disposed) return;
    if (reducedMotion === reduced) return;
    reducedMotion = reduced;
    syncSteam(0, springElapsed);
  };

  const getSteamDiagnostics = (): MapleSteamDiagnostics => diagnostics;

  const update = (_renderDt: number, simulationElapsed: number): void => {
    if (disposed || !Number.isFinite(simulationElapsed) || simulationElapsed === lastElapsed)
      return;
    const step = lastElapsed === undefined ? 0 : Math.min(.10, Math.max(0, simulationElapsed - lastElapsed));
    lastElapsed = simulationElapsed;
    // Paused renders never advance steam or mark its GPU buffers dirty. After a
    // view excursion or a cold clock reset, resume locally without a catch-up jump.
    const elapsed = springElapsed += step;

    // Dynamic Origami Waterfall Stream Ripple with zero-allocation in-place normals
    const sAttr = streamGeo.attributes.position as THREE.BufferAttribute;
    const nAttr = streamGeo.attributes.normal as THREE.BufferAttribute;
    const sArr = sAttr.array as Float32Array;
    const nArr = nAttr.array as Float32Array;
    const rippleAmp = reducedMotion ? 0.005 : 0.014;
    for (let i = 0; i < sArr.length; i += 3) {
      const x0 = streamBasePos[i];
      const y0 = streamBasePos[i + 1];
      const z0 = streamBasePos[i + 2];
      const span = Math.sin(Math.max(0, Math.min(1, (0.89 - y0) / 0.66)) * Math.PI);
      const ripple = Math.sin(elapsed * 8.5 - y0 * 14.0) * rippleAmp * span;
      sArr[i] = x0 + uLat[0] * ripple * 0.65 + uFwd[0] * ripple;
      sArr[i + 1] = y0;
      sArr[i + 2] = z0 + uLat[1] * ripple * 0.65 + uFwd[1] * ripple;
    }
    updateStreamFlatNormalsInPlace(sArr, nArr);
    sAttr.needsUpdate = true;
    nAttr.needsUpdate = true;

    const leafMotion = reducedMotion ? 0.35 : 1.0;
    leavesMesh.position.y = Math.sin(elapsed * 2.2) * 0.006 * leafMotion;
    leavesMesh.rotation.y = Math.sin(elapsed * 0.75) * 0.04 * leafMotion;

    syncSteam(step, elapsed);
  };

  setState('steaming', 1);

  const getNavigationMeta = (): MapleSteamSpringNavigationMeta => {
    const colliders: SpringCollider[] = [
      {
        id: 'left-shore-boulders',
        kind: 'box',
        center: [-1.30, 0.34, 0.02],
        size: [1.28, 0.68, 2.56],
        solid: true,
      },
      {
        id: 'right-shore-boulders-and-spout-portal',
        kind: 'box',
        center: [1.30, 0.54, -0.04],
        size: [1.28, 1.08, 2.64],
        solid: true,
      },
      {
        id: 'rear-shore-boulders',
        kind: 'box',
        center: [0.0, 0.36, -1.48],
        size: [2.44, 0.72, 0.84],
        solid: true,
      },
      {
        id: 'spring-core-deep-pool',
        kind: 'cylinder',
        center: [0.0, 0.22, -0.10],
        radius: 0.74,
        height: 0.44,
        solid: true,
      },
    ];

    const walkableSurfaces: SpringWalkableSurface[] = [
      { id: 'front-entry-step-1', y: 0.075, minXZ: [-0.36, 1.64], maxXZ: [0.36, 1.92], material: 'stone' },
      { id: 'front-entry-step-2', y: 0.140, minXZ: [-0.34, 1.26], maxXZ: [0.34, 1.54], material: 'stone' },
      { id: 'front-entry-step-3', y: 0.205, minXZ: [-0.32, 0.88], maxXZ: [0.32, 1.16], material: 'stone' },
      { id: 'front-shallow-soak-ledge', y: 0.164, minXZ: [-0.42, 0.66], maxXZ: [0.42, 0.88], material: 'shallows' },
    ];

    const anchors: SpringAnchor[] = [
      { id: 'front-steps-entry', position: [0.0, 0.075, 1.78], yaw: Math.PI },
      { id: 'spring-soak-threshold', position: [0.0, 0.205, 1.02], yaw: Math.PI },
      { id: 'bamboo-spout-splash', position: [SX, 0.23, SZ], yaw: Math.atan2(uFwd[0], uFwd[1]) },
    ];

    return {
      assetId: 'A088',
      code: 'E24',
      state: currentState,
      blocked: false,
      entryGapMetres: 1.32,
      colliders: colliders.map((c) => ({
        ...c,
        center: [c.center[0], c.center[1], c.center[2]],
        ...(c.size ? { size: [c.size[0], c.size[1], c.size[2]] } : {}),
      })),
      walkableSurfaces: walkableSurfaces.map((w) => ({
        ...w,
        minXZ: [w.minXZ[0], w.minXZ[1]],
        maxXZ: [w.maxXZ[0], w.maxXZ[1]],
      })),
      anchors: anchors.map((a) => ({
        ...a,
        position: [a.position[0], a.position[1], a.position[2]],
      })),
    };
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    staticGeo.dispose();
    waterGeo.dispose();
    leavesGeo.dispose();
    streamGeo.dispose();
    steamGeo.dispose();
    wispGeo.dispose();
    paperMat.dispose();
    waterMat.dispose();
    steamMat.dispose();
    wispMat.dispose();
    root.clear();
  };

  return {
    id: 'A088',
    code: 'E24',
    name: 'Maple Steam Spring',
    root,
    states: MAPLE_STEAM_SPRING_STATES,
    getState: () => currentState,
    setState,
    setResting,
    setReducedMotion,
    getSteamDiagnostics,
    update,
    getNavigationMeta,
    dispose,
  };
}

export const createEnvironmentAsset = createMapleSteamSpring;
