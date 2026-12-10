import * as THREE from 'three';

export const HARBOR_LOOKOUT_STATES = ['quiet-harbor', 'finale-fleet'] as const;
export type HarborLookoutState = (typeof HARBOR_LOOKOUT_STATES)[number];

export interface BoxColliderMeta {
  readonly id: string;
  readonly kind: 'box';
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly solid: boolean;
}

export interface CylinderColliderMeta {
  readonly id: string;
  readonly kind: 'cylinder';
  readonly center: readonly [number, number, number];
  readonly radius: number;
  readonly height: number;
  readonly solid: boolean;
}

export interface WalkableSurfaceMeta {
  readonly id: string;
  readonly material: 'wood' | 'stone' | 'sand';
  readonly yMin: number;
  readonly yMax: number;
  readonly polygonXZ: ReadonlyArray<readonly [number, number]>;
}

export interface AnchorMeta {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly forward: readonly [number, number, number];
}

export interface HarborLookoutNavigationMeta {
  readonly assetId: 'A093';
  readonly code: 'E29';
  readonly state: HarborLookoutState;
  readonly blend: number;
  readonly mooredBoatCount: number;
  readonly colliders: ReadonlyArray<BoxColliderMeta | CylinderColliderMeta>;
  readonly walkableSurfaces: ReadonlyArray<WalkableSurfaceMeta>;
  readonly anchors: ReadonlyArray<AnchorMeta>;
}

export interface HarborAndLookoutAsset {
  readonly id: 'A093';
  readonly root: THREE.Group;
  readonly harborGroup: THREE.Group;
  readonly lookoutGroup: THREE.Group;
  readonly states: readonly HarborLookoutState[];
  getState(): HarborLookoutState;
  setState(state: HarborLookoutState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): HarborLookoutNavigationMeta;
  dispose(): void;
}

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 1;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hexRgb(hex: string): RGB {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function xform(p: V3, m: THREE.Matrix4): V3 {
  const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(m);
  return [v.x, v.y, v.z];
}

class MeshBuilder {
  private readonly pos: number[] = [];
  private readonly col: number[] = [];

  triOut(a: V3, b: V3, c: V3, outDir: V3, rgb: RGB): void {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const abz = b[2] - a[2];
    const acx = c[0] - a[0];
    const acy = c[1] - a[1];
    const acz = c[2] - a[2];
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const dot = nx * outDir[0] + ny * outDir[1] + nz * outDir[2];
    if (dot >= 0) {
      this.pushVert(a, rgb);
      this.pushVert(b, rgb);
      this.pushVert(c, rgb);
    } else {
      this.pushVert(a, rgb);
      this.pushVert(c, rgb);
      this.pushVert(b, rgb);
    }
  }

  quadOut(a: V3, b: V3, c: V3, d: V3, outDir: V3, rgb: RGB): void {
    this.triOut(a, b, c, outDir, rgb);
    this.triOut(a, c, d, outDir, rgb);
  }

  fanCap(ring: ReadonlyArray<V3>, outDir: V3, rgb: RGB): void {
    for (let i = 1; i < ring.length - 1; i++) {
      this.triOut(ring[0], ring[i], ring[i + 1], outDir, rgb);
    }
  }

  addBoxMatrix(
    sx: number,
    sy: number,
    sz: number,
    m: THREE.Matrix4,
    q: THREE.Quaternion,
    topRgb: RGB,
    frontRgb: RGB,
    sideRgb: RGB,
    capBottom = true,
    capEndsZ = true,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const p = (x: number, y: number, z: number): V3 => xform([x, y, z], m);
    const dir = (x: number, y: number, z: number): V3 => {
      const v = new THREE.Vector3(x, y, z).applyQuaternion(q);
      return [v.x, v.y, v.z];
    };
    this.quadOut(p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(-hx, hy, hz), dir(0, 1, 0), topRgb);
    if (capBottom) {
      this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, -hy, -hz), p(-hx, -hy, -hz), dir(0, -1, 0), sideRgb);
    }
    if (capEndsZ) {
      this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz), dir(0, 0, 1), frontRgb);
      this.quadOut(p(hx, -hy, -hz), p(-hx, -hy, -hz), p(-hx, hy, -hz), p(hx, hy, -hz), dir(0, 0, -1), sideRgb);
    }
    this.quadOut(p(hx, -hy, hz), p(hx, -hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), dir(1, 0, 0), sideRgb);
    this.quadOut(p(-hx, -hy, -hz), p(-hx, -hy, hz), p(-hx, hy, hz), p(-hx, hy, -hz), dir(-1, 0, 0), sideRgb);
  }

  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    topRgb: RGB,
    frontRgb?: RGB,
    sideRgb?: RGB,
    rx = 0,
    ry = 0,
    rz = 0,
    capBottom = true,
    capEndsZ = true,
  ): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    const fCol = frontRgb ?? topRgb;
    const sCol = sideRgb ?? fCol;
    this.addBoxMatrix(sx, sy, sz, m, q, topRgb, fCol, sCol, capBottom, capEndsZ);
  }

  addBarBetween(
    a: V3,
    b: V3,
    width: number,
    height: number,
    topRgb: RGB,
    sideRgb?: RGB,
    capEnds = true,
  ): void {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const d = new THREE.Vector3().subVectors(vb, va);
    const len = d.length();
    if (len < 1e-4) return;
    const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
    const yaw = Math.atan2(d.x, d.z);
    const pitch = -Math.asin(THREE.MathUtils.clamp(d.y / len, -1, 1));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    const sRgb = sideRgb ?? topRgb;
    this.addBoxMatrix(width, height, len, m, q, topRgb, sRgb, sRgb, true, capEnds);
  }

  addExtrudedPolygon(
    ptsXZ: ReadonlyArray<readonly [number, number]>,
    y0: number,
    y1: number,
    topScale: number,
    topRgb: RGB,
    sideLightRgb: RGB,
    sideShadeRgb: RGB,
    capBottom: boolean,
    cutRimRgb?: RGB,
  ): void {
    const n = ptsXZ.length;
    let cx = 0;
    let cz = 0;
    for (const [px, pz] of ptsXZ) {
      cx += px;
      cz += pz;
    }
    cx /= n;
    cz /= n;

    const bot: V3[] = ptsXZ.map(([px, pz]) => [px, y0, pz]);
    const top: V3[] = ptsXZ.map(([px, pz]) => [
      cx + (px - cx) * topScale,
      y1,
      cz + (pz - cz) * topScale,
    ]);
    const rimIn: V3[] = ptsXZ.map(([px, pz]) => [
      cx + (px - cx) * (topScale * 0.942),
      y1,
      cz + (pz - cz) * (topScale * 0.942),
    ]);

    const innerLoop = cutRimRgb ? rimIn : top;
    this.fanCap(innerLoop, [0, 1, 0], topRgb);
    if (capBottom) {
      this.fanCap(bot, [0, -1, 0], sideShadeRgb);
    }

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ex = bot[j][0] - bot[i][0];
      const ez = bot[j][2] - bot[i][2];
      let nx = -ez;
      let nz = ex;
      const mx = 0.5 * (bot[i][0] + bot[j][0]) - cx;
      const mz = 0.5 * (bot[i][2] + bot[j][2]) - cz;
      if (nx * mx + nz * mz < 0) {
        nx = -nx;
        nz = -nz;
      }
      const outDir: V3 = [nx, 0.12 * Math.hypot(nx, nz), nz];
      const shade = nx * 0.45 + nz * 0.72 >= 0 ? sideLightRgb : sideShadeRgb;
      this.quadOut(bot[i], bot[j], top[j], top[i], outDir, shade);

      if (cutRimRgb) {
        this.quadOut(top[i], top[j], rimIn[j], rimIn[i], [0, 1, 0], cutRimRgb);
      }
    }
  }

  ringVertsAt(cx: number, cz: number, sides: number, radius: number, y: number, phaseOffset = -0.5): V3[] {
    const out: V3[] = [];
    for (let k = 0; k < sides; k++) {
      const th = ((k + phaseOffset) / sides) * Math.PI * 2;
      out.push([cx + Math.sin(th) * radius, y, cz + Math.cos(th) * radius]);
    }
    return out;
  }

  connectRingsAt(
    cx: number,
    cz: number,
    ringA: ReadonlyArray<V3>,
    ringB: ReadonlyArray<V3>,
    outYBias: number,
    evenRgb: RGB,
    oddRgb?: RGB,
  ): void {
    const n = ringA.length;
    const alt = oddRgb ?? evenRgb;
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      const mx = 0.25 * (ringA[k][0] + ringA[kn][0] + ringB[k][0] + ringB[kn][0]) - cx;
      const mz = 0.25 * (ringA[k][2] + ringA[kn][2] + ringB[k][2] + ringB[kn][2]) - cz;
      const len = Math.max(1e-5, Math.hypot(mx, mz));
      const outDir: V3 = [mx / len, outYBias, mz / len];
      this.quadOut(ringA[k], ringA[kn], ringB[kn], ringB[k], outDir, k % 2 === 0 ? evenRgb : alt);
    }
  }

  connectAnnulus(
    outerRing: ReadonlyArray<V3>,
    innerRing: ReadonlyArray<V3>,
    normalY: 1 | -1,
    rgb: RGB,
  ): void {
    const n = outerRing.length;
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      this.quadOut(outerRing[k], outerRing[kn], innerRing[kn], innerRing[k], [0, normalY, 0], rgb);
    }
  }

  capRingAt(cx: number, cz: number, ring: ReadonlyArray<V3>, centerY: number, normalY: 1 | -1, evenRgb: RGB, oddRgb?: RGB): void {
    if (!oddRgb) {
      this.fanCap(ring, [0, normalY, 0], evenRgb);
      return;
    }
    const n = ring.length;
    const c: V3 = [cx, centerY, cz];
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      this.triOut(c, ring[k], ring[kn], [0, normalY, 0], k % 2 === 0 ? evenRgb : oddRgb);
    }
  }

  addCornerRidgeRibAt(
    cx: number,
    cz: number,
    th: number,
    y0: number,
    r0: number,
    y1: number,
    r1: number,
    halfW: number,
    protrude: number,
    rgb: RGB,
  ): void {
    const sx = Math.sin(th);
    const sz = Math.cos(th);
    const tx = Math.cos(th);
    const tz = -Math.sin(th);

    const apex0: V3 = [cx + sx * (r0 + protrude), y0, cz + sz * (r0 + protrude)];
    const apex1: V3 = [cx + sx * (r1 + protrude), y1, cz + sz * (r1 + protrude)];
    const left0: V3 = [cx + sx * (r0 - 0.004) - tx * halfW, y0, cz + sz * (r0 - 0.004) - tz * halfW];
    const left1: V3 = [cx + sx * (r1 - 0.004) - tx * halfW, y1, cz + sz * (r1 - 0.004) - tz * halfW];
    const right0: V3 = [cx + sx * (r0 - 0.004) + tx * halfW, y0, cz + sz * (r0 - 0.004) + tz * halfW];
    const right1: V3 = [cx + sx * (r1 - 0.004) + tx * halfW, y1, cz + sz * (r1 - 0.004) + tz * halfW];

    this.quadOut(left0, apex0, apex1, left1, [sx - tx * 0.6, 0.05, sz - tz * 0.6], rgb);
    this.quadOut(apex0, right0, right1, apex1, [sx + tx * 0.6, 0.05, sz + tz * 0.6], rgb);
  }

  addStitchedTriTube(pts: ReadonlyArray<V3>, radius: number, topRgb: RGB, shadeRgb: RGB): void {
    if (pts.length < 2) return;
    const rings: V3[][] = [];
    for (let i = 0; i < pts.length; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(pts.length - 1, i + 1)];
      const tan = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
      const upRef = Math.abs(tan.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
      const side = new THREE.Vector3().crossVectors(upRef, tan).normalize();
      const binorm = new THREE.Vector3().crossVectors(tan, side).normalize();
      const p = pts[i];
      const r: V3[] = [];
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + Math.PI * 0.5;
        const ox = side.x * Math.cos(ang) + binorm.x * Math.sin(ang);
        const oy = side.y * Math.cos(ang) + binorm.y * Math.sin(ang);
        const oz = side.z * Math.cos(ang) + binorm.z * Math.sin(ang);
        r.push([p[0] + ox * radius, p[1] + oy * radius, p[2] + oz * radius]);
      }
      rings.push(r);
    }

    for (let s = 0; s < rings.length - 1; s++) {
      const rA = rings[s];
      const rB = rings[s + 1];
      const mid: V3 = [
        0.5 * (pts[s][0] + pts[s + 1][0]),
        0.5 * (pts[s][1] + pts[s + 1][1]),
        0.5 * (pts[s][2] + pts[s + 1][2]),
      ];
      for (let k = 0; k < 3; k++) {
        const kn = (k + 1) % 3;
        const fc: V3 = [
          0.25 * (rA[k][0] + rA[kn][0] + rB[k][0] + rB[kn][0]) - mid[0],
          0.25 * (rA[k][1] + rA[kn][1] + rB[k][1] + rB[kn][1]) - mid[1],
          0.25 * (rA[k][2] + rA[kn][2] + rB[k][2] + rB[kn][2]) - mid[2],
        ];
        this.quadOut(rA[k], rA[kn], rB[kn], rB[k], fc, k === 0 ? topRgb : shadeRgb);
      }
    }
    const d0: V3 = [pts[0][0] - pts[1][0], pts[0][1] - pts[1][1], pts[0][2] - pts[1][2]];
    const nLast = pts.length - 1;
    const d1: V3 = [
      pts[nLast][0] - pts[nLast - 1][0],
      pts[nLast][1] - pts[nLast - 1][1],
      pts[nLast][2] - pts[nLast - 1][2],
    ];
    this.triOut(rings[0][0], rings[0][1], rings[0][2], d0, shadeRgb);
    this.triOut(rings[nLast][0], rings[nLast][1], rings[nLast][2], d1, shadeRgb);
  }

  addTetraBlade(cx: number, yBase: number, cz: number, r: number, h: number, yaw: number, tilt: number, rgb: RGB): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.35, 'XYZ'));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, yBase, cz), q, new THREE.Vector3(1, 1, 1));
    const apex = xform([0, h, 0], m);
    const b0 = xform([r, 0, 0], m);
    const b1 = xform([-0.5 * r, 0, 0.866 * r], m);
    const b2 = xform([-0.5 * r, 0, -0.866 * r], m);
    const center: V3 = [
      (apex[0] + b0[0] + b1[0] + b2[0]) * 0.25,
      (apex[1] + b0[1] + b1[1] + b2[1]) * 0.25,
      (apex[2] + b0[2] + b1[2] + b2[2]) * 0.25,
    ];
    const outFrom = (p0: V3, p1: V3, p2: V3): V3 => [
      (p0[0] + p1[0] + p2[0]) / 3 - center[0],
      (p0[1] + p1[1] + p2[1]) / 3 - center[1],
      (p0[2] + p1[2] + p2[2]) / 3 - center[2],
    ];
    this.triOut(b0, b1, apex, outFrom(b0, b1, apex), rgb);
    this.triOut(b1, b2, apex, outFrom(b1, b2, apex), rgb);
    this.triOut(b2, b0, apex, outFrom(b2, b0, apex), rgb);
    this.triOut(b0, b2, b1, outFrom(b0, b2, b1), rgb);
  }

  addOrigamiFlower(cx: number, cy: number, cz: number, scale: number, petalRgb: RGB, coreRgb: RGB): void {
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + 0.35;
      this.addTetraBlade(
        cx + Math.cos(ang) * 0.052 * scale,
        cy,
        cz + Math.sin(ang) * 0.052 * scale,
        0.048 * scale,
        0.026 * scale,
        ang,
        0.32,
        petalRgb,
      );
    }
    this.addTetraBlade(cx, cy + 0.008 * scale, cz, 0.034 * scale, 0.030 * scale, 0.2, 0, coreRgb);
  }

  private pushVert(v: V3, rgb: RGB): void {
    this.pos.push(v[0], v[1], v[2]);
    this.col.push(rgb[0], rgb[1], rgb[2]);
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }
}

const PAL = {
  seaDeep: hexRgb('#2E7D8F'),
  seaDeepShade: hexRgb('#236473'),
  seaMid: hexRgb('#58B4C4'),
  seaMidShade: hexRgb('#4498A8'),
  seaShallow: hexRgb('#7ECBD6'),
  seaShallowShade: hexRgb('#64B3BF'),
  paperWhite: hexRgb('#FAF6EE'),
  paperCream: hexRgb('#EFE5D2'),
  paperShade: hexRgb('#DFD2BC'),
  sandstone: hexRgb('#DFC9A3'),
  sandstoneShade: hexRgb('#C5AE86'),
  reefSlate: hexRgb('#7E758A'),
  reefShade: hexRgb('#655C70'),
  drumStone: hexRgb('#8C9BA3'),
  drumStoneShade: hexRgb('#728189'),
  grass: hexRgb('#6FA86E'),
  grassShade: hexRgb('#548A55'),
  woodLight: hexRgb('#C89B6B'),
  woodMid: hexRgb('#AD7F52'),
  woodDark: hexRgb('#7B5843'),
  woodDeep: hexRgb('#614432'),
  ropeHemp: hexRgb('#E4D0AE'),
  sailBrick: hexRgb('#C85A48'),
  sailBrickShade: hexRgb('#AC4939'),
  buoyGreen: hexRgb('#589A67'),
  buoyGreenShade: hexRgb('#447E52'),
  gold: hexRgb('#E9C477'),
  breezeAqua: hexRgb('#CBEAF0'),
} as const;

const LOOKOUT_CX = 0.0;
const LOOKOUT_CZ = -0.98;

interface MooredBoatSpec {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly baseY: number;
  readonly phase: number;
}

const MOORED_BOATS: ReadonlyArray<MooredBoatSpec> = [
  { x: -1.36, z: 2.12, yaw: 0.44, baseY: 0.0805, phase: 0.0 },
  { x: -2.06, z: 1.40, yaw: 0.72, baseY: 0.0805, phase: 1.2 },
  { x: -1.52, z: 0.56, yaw: 0.96, baseY: 0.0805, phase: 2.4 },
  { x: 1.38, z: 2.10, yaw: -0.46, baseY: 0.0805, phase: 3.6 },
  { x: 2.06, z: 1.28, yaw: -0.78, baseY: 0.0805, phase: 4.8 },
];

export function buildOrigamiPaperAirplaneGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const t = 0.005;

  const keelNoseBot: V3 = [0.0, 0.002, 0.148];
  const keelTailBot: V3 = [0.0, 0.0, -0.140];
  const noseTipTop: V3 = [0.0, 0.030, 0.162];
  const noseTipLow: V3 = [0.0, 0.030 - t, 0.156];

  const rootLTop: V3 = [-0.014, 0.034, -0.138];
  const rootLLow: V3 = [-0.012, 0.034 - t, -0.138];
  const rootRTop: V3 = [0.014, 0.034, -0.138];
  const rootRLow: V3 = [0.012, 0.034 - t, -0.138];
  const valleyMidTop: V3 = [0.0, 0.025, -0.138];

  const tipLTop: V3 = [-0.112, 0.044, -0.126];
  const tipLLow: V3 = [-0.112, 0.044 - t, -0.126];
  const midLTop: V3 = [-0.064, 0.038, 0.015];
  const midLLow: V3 = [-0.064, 0.038 - t, 0.015];

  const tipRTop: V3 = [0.112, 0.044, -0.126];
  const tipRLow: V3 = [0.112, 0.044 - t, -0.126];
  const midRTop: V3 = [0.064, 0.038, 0.015];
  const midRLow: V3 = [0.064, 0.038 - t, 0.015];

  b.quadOut(keelTailBot, keelNoseBot, noseTipLow, rootLLow, [-1, -0.25, 0], PAL.paperCream);
  b.quadOut(keelNoseBot, keelTailBot, rootRLow, noseTipLow, [1, -0.25, 0], PAL.paperShade);
  b.triOut(keelTailBot, rootLLow, valleyMidTop, [0, 0, -1], PAL.paperShade);
  b.triOut(keelTailBot, valleyMidTop, rootRLow, [0, 0, -1], PAL.paperShade);
  b.triOut(keelNoseBot, noseTipTop, noseTipLow, [0, -0.2, 1], PAL.paperWhite);

  b.triOut(valleyMidTop, rootLTop, noseTipTop, [0.35, 1, 0], PAL.paperCream);
  b.triOut(valleyMidTop, noseTipTop, rootRTop, [-0.35, 1, 0], PAL.paperCream);
  b.triOut(valleyMidTop, rootLLow, rootLTop, [0, 0, -1], PAL.paperWhite);
  b.triOut(valleyMidTop, rootRTop, rootRLow, [0, 0, -1], PAL.paperWhite);

  b.triOut(noseTipTop, rootLTop, midLTop, [0.1, 1, 0], PAL.paperWhite);
  b.triOut(rootLTop, tipLTop, midLTop, [0.1, 1, 0], PAL.sailBrick);
  b.triOut(noseTipLow, midLLow, rootLLow, [-0.1, -1, 0], PAL.paperCream);
  b.triOut(rootLLow, midLLow, tipLLow, [-0.1, -1, 0], PAL.paperCream);
  b.quadOut(noseTipLow, noseTipTop, midLTop, midLLow, [-0.8, 0.1, 0.6], PAL.paperWhite);
  b.quadOut(midLLow, midLTop, tipLTop, tipLLow, [-0.85, 0.1, 0.5], PAL.paperWhite);
  b.quadOut(tipLLow, tipLTop, rootLTop, rootLLow, [-0.1, 0, -1], PAL.sailBrick);

  b.triOut(noseTipTop, midRTop, rootRTop, [-0.1, 1, 0], PAL.paperWhite);
  b.triOut(rootRTop, midRTop, tipRTop, [-0.1, 1, 0], PAL.sailBrick);
  b.triOut(noseTipLow, rootRLow, midRLow, [0.1, -1, 0], PAL.paperCream);
  b.triOut(rootRLow, tipRLow, midRLow, [0.1, -1, 0], PAL.paperCream);
  b.quadOut(noseTipTop, noseTipLow, midRLow, midRTop, [0.8, 0.1, 0.6], PAL.paperWhite);
  b.quadOut(midRTop, midRLow, tipRLow, tipRTop, [0.85, 0.1, 0.5], PAL.paperWhite);
  b.quadOut(rootRLow, rootRTop, tipRTop, tipRLow, [0.1, 0, -1], PAL.sailBrick);

  return b.build();
}

function buildNeighborOrigamiBoatGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  const kBow: V3 = [0, 0.0, 0.175];
  const kFL: V3 = [-0.082, 0.0, 0.084];
  const kFR: V3 = [0.082, 0.0, 0.084];
  const kAL: V3 = [-0.082, 0.0, -0.084];
  const kAR: V3 = [0.082, 0.0, -0.084];
  const kStern: V3 = [0, 0.0, -0.175];

  b.fanCap([kBow, kFR, kAR, kStern, kAL, kFL], [0, -1, 0], PAL.paperShade);

  const gBow: V3 = [0, 0.184, 0.245];
  const gFL: V3 = [-0.134, 0.140, 0.105];
  const gFR: V3 = [0.134, 0.140, 0.105];
  const gAL: V3 = [-0.134, 0.140, -0.105];
  const gAR: V3 = [0.134, 0.140, -0.105];
  const gStern: V3 = [0, 0.180, -0.242];

  b.quadOut(kBow, kFL, gFL, gBow, [-0.7, -0.35, 0.6], PAL.paperWhite);
  b.quadOut(kFL, kAL, gAL, gFL, [-1, -0.35, 0], PAL.paperCream);
  b.quadOut(kAL, kStern, gStern, gAL, [-0.7, -0.35, -0.6], PAL.paperWhite);
  b.quadOut(kStern, kAR, gAR, gStern, [0.7, -0.35, -0.6], PAL.paperCream);
  b.quadOut(kAR, kFR, gFR, gAR, [1, -0.35, 0], PAL.paperWhite);
  b.quadOut(kFR, kBow, gBow, gFR, [0.7, -0.35, 0.6], PAL.paperCream);

  const fBow: V3 = [0, 0.056, 0.145];
  const fFL: V3 = [-0.076, 0.056, 0.072];
  const fFR: V3 = [0.076, 0.056, 0.072];
  const fAL: V3 = [-0.076, 0.056, -0.072];
  const fAR: V3 = [0.076, 0.056, -0.072];
  const fStern: V3 = [0, 0.056, -0.145];

  b.quadOut(gBow, gFL, fFL, fBow, [0.5, 0.6, -0.4], PAL.paperShade);
  b.quadOut(gFL, gAL, fAL, fFL, [0.7, 0.6, 0], PAL.paperCream);
  b.quadOut(gAL, gStern, fStern, fAL, [0.5, 0.6, 0.4], PAL.paperShade);
  b.quadOut(gStern, gAR, fAR, gStern, [-0.5, 0.6, 0.4], PAL.paperCream);
  b.quadOut(gAR, gFR, fFR, gAR, [-0.7, 0.6, 0], PAL.paperShade);
  b.quadOut(gFR, gBow, fBow, gFR, [-0.5, 0.6, -0.4], PAL.paperCream);

  b.triOut(fBow, fFL, fFR, [0, 1, 0], PAL.paperCream);
  b.triOut(fStern, fAR, fAL, [0, 1, 0], PAL.paperCream);
  const foldPeak: V3 = [0, 0.122, 0.0];
  b.triOut(fFL, fAL, foldPeak, [-0.7, 0.7, 0], PAL.paperWhite);
  b.triOut(fAL, fAR, foldPeak, [0, 0.7, -0.7], PAL.paperCream);
  b.triOut(fAR, fFR, foldPeak, [0.7, 0.7, 0], PAL.paperWhite);
  b.triOut(fFR, fFL, foldPeak, [0, 0.7, 0.7], PAL.paperCream);

  const mastZ = 0.036;
  const mastBot = b.ringVertsAt(0, mastZ, 5, 0.013, 0.085);
  const mastTop = b.ringVertsAt(0, mastZ, 5, 0.010, 0.500);
  b.connectRingsAt(0, mastZ, mastBot, mastTop, 0.04, PAL.woodDark, PAL.woodDeep);
  b.fanCap(mastBot, [0, -1, 0], PAL.woodDeep);
  b.fanCap(mastTop, [0, 1, 0], PAL.paperWhite);

  const hx = 0.003;
  const sFootMast = [0.148, 0.020] as const;
  const sHead = [0.482, 0.020] as const;
  const sLuffMidFoot = [0.150, 0.000] as const;
  const sLuffMidHead = [0.452, 0.000] as const;
  const sClew = [0.164, -0.205] as const;

  for (const sign of [1, -1] as const) {
    const sx = sign * hx;
    const nDir: V3 = [sign, 0, 0];
    b.quadOut(
      [sx, sFootMast[0], sFootMast[1]],
      [sx, sHead[0], sHead[1]],
      [sx, sLuffMidHead[0], sLuffMidHead[1]],
      [sx, sLuffMidFoot[0], sLuffMidFoot[1]],
      nDir,
      PAL.paperWhite,
    );
    b.triOut(
      [sx, sLuffMidFoot[0], sLuffMidFoot[1]],
      [sx, sLuffMidHead[0], sLuffMidHead[1]],
      [sx, sClew[0], sClew[1]],
      nDir,
      sign > 0 ? PAL.sailBrick : PAL.sailBrickShade,
    );
  }

  const sailPerim: ReadonlyArray<readonly [number, number, RGB]> = [
    [sFootMast[0], sFootMast[1], PAL.paperWhite],
    [sHead[0], sHead[1], PAL.paperWhite],
    [sLuffMidHead[0], sLuffMidHead[1], PAL.sailBrick],
    [sClew[0], sClew[1], PAL.sailBrick],
    [sLuffMidFoot[0], sLuffMidFoot[1], PAL.paperWhite],
  ];
  for (let i = 0; i < sailPerim.length; i++) {
    const a = sailPerim[i];
    const c = sailPerim[(i + 1) % sailPerim.length];
    const dy = c[0] - a[0];
    const dz = c[1] - a[1];
    let ny = -dz;
    let nz = dy;
    const my = 0.5 * (a[0] + c[0]) - 0.25;
    const mz = 0.5 * (a[1] + c[1]) - -0.05;
    if (ny * my + nz * mz < 0) {
      ny = -ny;
      nz = -nz;
    }
    b.quadOut([hx, a[0], a[1]], [hx, c[0], c[1]], [-hx, c[0], c[1]], [-hx, a[0], a[1]], [0, ny, nz], a[2]);
  }

  return b.build();
}

function addChannelBuoy(b: MeshBuilder, cx: number, cz: number, mainRgb: RGB, shadeRgb: RGB): void {
  const r0 = b.ringVertsAt(cx, cz, 6, 0.075, 0.042);
  const r1 = b.ringVertsAt(cx, cz, 6, 0.122, 0.110);
  const r2 = b.ringVertsAt(cx, cz, 6, 0.108, 0.165);
  const r3 = b.ringVertsAt(cx, cz, 6, 0.092, 0.205);
  const r4 = b.ringVertsAt(cx, cz, 6, 0.026, 0.345);

  b.fanCap(r0, [0, -1, 0], shadeRgb);
  b.connectRingsAt(cx, cz, r0, r1, -0.35, mainRgb, shadeRgb);
  b.connectRingsAt(cx, cz, r1, r2, 0.2, mainRgb, shadeRgb);
  b.connectRingsAt(cx, cz, r2, r3, 0.25, PAL.paperWhite);
  b.connectRingsAt(cx, cz, r3, r4, 0.45, mainRgb, shadeRgb);
  b.fanCap(r4, [0, 1, 0], PAL.gold);
}

function buildHarborGeometries(): { harborStaticGeo: THREE.BufferGeometry; lanternGlowGeo: THREE.BufferGeometry } {
  const b = new MeshBuilder();
  const glowB = new MeshBuilder();

  const makeSeaContour = (rx: number, rzBack: number, rzFront: number, waveAmp: number, phase: number) => {
    const pts: Array<readonly [number, number]> = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      const th = (i / n) * Math.PI * 2;
      const c = Math.cos(th);
      const s = Math.sin(th);
      const wave = 1.0 + waveAmp * Math.sin(th * 3 + phase);
      const rz = s >= 0 ? rzFront : rzBack;
      pts.push([c * rx * wave, 0.35 + s * rz * wave]);
    }
    return pts;
  };

  b.addExtrudedPolygon(
    makeSeaContour(3.08, 2.66, 2.76, 0.035, 0.3),
    0.0,
    0.030,
    0.992,
    PAL.seaDeep,
    PAL.seaDeep,
    PAL.seaDeepShade,
    true,
    PAL.paperWhite,
  );
  b.addExtrudedPolygon(
    makeSeaContour(2.82, 2.38, 2.54, 0.040, 1.1),
    0.030,
    0.056,
    0.992,
    PAL.seaMid,
    PAL.seaMid,
    PAL.seaMidShade,
    true,
    PAL.paperWhite,
  );
  b.addExtrudedPolygon(
    makeSeaContour(2.58, 1.98, 2.36, 0.032, 2.0),
    0.056,
    0.082,
    0.994,
    PAL.seaShallow,
    PAL.seaShallow,
    PAL.seaShallowShade,
    true,
    PAL.paperWhite,
  );

  b.addExtrudedPolygon(
    [
      [-0.78, 0.64],
      [0.78, 0.64],
      [0.84, 0.96],
      [0.64, 1.05],
      [-0.64, 1.05],
      [-0.84, 0.96],
    ],
    0.056,
    0.340,
    0.965,
    PAL.sandstone,
    PAL.sandstone,
    PAL.sandstoneShade,
    true,
    PAL.paperWhite,
  );

  // Wooden Jetty / Pier — STRICTLY z >= 0.98 m
  for (const sx of [-0.36, 0.36]) {
    b.addBox(sx, 0.285, 1.81, 0.085, 0.065, 1.64, PAL.woodDark, PAL.woodDark, PAL.woodDeep);
  }
  for (let p = 0; p < 8; p++) {
    const pz = 1.080 + p * 0.214; // z_min = 0.988 m >= 0.98 m!
    const topCol = p % 2 === 0 ? PAL.woodLight : PAL.woodMid;
    b.addBox(0, 0.330, pz, 1.04, 0.036, 0.184, topCol, PAL.paperWhite, PAL.woodMid);
  }

  const pilingZs = [1.12, 1.86, 2.56] as const;
  for (const sideSign of [-1, 1] as const) {
    const px = sideSign * 0.545;
    for (let i = 0; i < pilingZs.length; i++) {
      const pz = pilingZs[i];
      const isLanternPost = sideSign === 1 && i === 2;
      const topY = isLanternPost ? 1.24 : 0.62;

      const rBot = b.ringVertsAt(px, pz, 6, 0.066, 0.022);
      const rMid = b.ringVertsAt(px, pz, 6, 0.064, 0.495);
      const rCollar = b.ringVertsAt(px, pz, 6, 0.078, 0.545);
      const rTop = b.ringVertsAt(px, pz, 6, isLanternPost ? 0.052 : 0.060, topY);

      b.fanCap(rBot, [0, -1, 0], PAL.woodDeep);
      b.connectRingsAt(px, pz, rBot, rMid, 0.03, PAL.woodDark, PAL.woodDeep);
      b.connectRingsAt(px, pz, rMid, rCollar, 0.05, PAL.paperWhite, PAL.ropeHemp);
      b.connectRingsAt(px, pz, rCollar, rTop, 0.08, PAL.woodDark, PAL.woodDeep);
      b.fanCap(rTop, [0, 1, 0], PAL.paperWhite);
    }

    for (let s = 0; s < 2; s++) {
      const zA = pilingZs[s] + 0.055;
      const zB = pilingZs[s + 1] - 0.055;
      const ropePts: V3[] = [];
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        const sag = 4 * u * (1 - u) * 0.115;
        ropePts.push([px, 0.525 - sag, zA + (zB - zA) * u]);
      }
      b.addStitchedTriTube(ropePts, 0.020, PAL.paperWhite, PAL.ropeHemp);
    }
  }

  const lanX = 0.34;
  const lanZ = 2.56;
  b.addBox(0.45, 1.18, lanZ, 0.30, 0.048, 0.048, PAL.paperWhite, PAL.woodDark, PAL.woodDeep);
  b.addBarBetween([0.545, 1.02, lanZ], [0.42, 1.16, lanZ], 0.034, 0.034, PAL.woodDark, PAL.woodDeep, true);
  b.addBox(lanX, 1.125, lanZ, 0.024, 0.07, 0.024, PAL.woodDark);

  const capTopA = b.ringVertsAt(lanX, lanZ, 6, 0.128, 1.075);
  const capTopB = b.ringVertsAt(lanX, lanZ, 6, 0.028, 1.135);
  b.fanCap(capTopA, [0, -1, 0], PAL.woodDark);
  b.connectRingsAt(lanX, lanZ, capTopA, capTopB, 0.5, PAL.sailBrick, PAL.sailBrickShade);
  b.fanCap(capTopB, [0, 1, 0], PAL.paperWhite);

  const capBotA = b.ringVertsAt(lanX, lanZ, 6, 0.074, 0.875);
  const capBotB = b.ringVertsAt(lanX, lanZ, 6, 0.030, 0.840);
  b.fanCap(capBotA, [0, 1, 0], PAL.woodDark);
  b.connectRingsAt(lanX, lanZ, capBotA, capBotB, -0.45, PAL.woodDark, PAL.woodDeep);
  b.fanCap(capBotB, [0, -1, 0], PAL.gold);

  const gL0 = glowB.ringVertsAt(lanX, lanZ, 6, 0.070, 0.875);
  const gL1 = glowB.ringVertsAt(lanX, lanZ, 6, 0.112, 0.975);
  const gL2 = glowB.ringVertsAt(lanX, lanZ, 6, 0.102, 1.075);
  glowB.fanCap(gL0, [0, -1, 0], [0.95, 0.92, 0.85]);
  glowB.connectRingsAt(lanX, lanZ, gL0, gL1, -0.25, [1, 1, 1], [0.94, 0.92, 0.88]);
  glowB.connectRingsAt(lanX, lanZ, gL1, gL2, 0.12, [1, 1, 1], [0.94, 0.92, 0.88]);
  glowB.fanCap(gL2, [0, 1, 0], [1, 1, 1]);

  // Papercraft harbor beacon reflection shingles on the bay (echoing 12-lighthouse-finale golden water shimmer!)
  const shimmerStrips: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.86, 1.78, 0.48, 0.16],
    [0.88, 1.72, 0.50, 0.16],
    [0.02, 2.78, 0.62, 0.18],
  ];
  for (const [sx, sz, sw, sd] of shimmerStrips) {
    glowB.addBox(sx, 0.084, sz, sw, 0.006, sd, [1, 1, 1], [0.96, 0.94, 0.88], [0.92, 0.90, 0.82]);
  }

  addChannelBuoy(b, -0.96, 2.78, PAL.sailBrick, PAL.sailBrickShade);
  addChannelBuoy(b, 0.96, 2.78, PAL.buoyGreen, PAL.buoyGreenShade);

  return {
    harborStaticGeo: b.build(),
    lanternGlowGeo: glowB.build(),
  };
}

function buildLookoutGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  b.addExtrudedPolygon(
    [
      [-1.88, -1.68],
      [-0.44, -1.56],
      [-0.44, 0.72],
      [-1.02, 0.78],
      [-1.68, 0.34],
      [-1.98, -0.60],
    ],
    0.056,
    0.88,
    0.93,
    PAL.reefSlate,
    PAL.reefSlate,
    PAL.reefShade,
    true,
    PAL.paperWhite,
  );
  b.addExtrudedPolygon(
    [
      [-1.66, -1.56],
      [-0.45, -1.46],
      [-0.45, 0.40],
      [-1.10, 0.46],
      [-1.58, -0.18],
    ],
    0.86,
    1.18,
    0.94,
    PAL.grass,
    PAL.grass,
    PAL.grassShade,
    true,
    PAL.paperWhite,
  );

  b.addExtrudedPolygon(
    [
      [0.44, -1.52],
      [1.62, -1.58],
      [1.70, -0.45],
      [1.46, 0.42],
      [0.98, 0.74],
      [0.44, 0.70],
    ],
    0.056,
    0.76,
    0.93,
    PAL.reefSlate,
    PAL.reefSlate,
    PAL.reefShade,
    true,
    PAL.paperWhite,
  );
  b.addExtrudedPolygon(
    [
      [0.45, -1.42],
      [1.42, -1.46],
      [1.40, -0.10],
      [1.02, 0.42],
      [0.45, 0.38],
    ],
    0.74,
    1.02,
    0.94,
    PAL.grass,
    PAL.grass,
    PAL.grassShade,
    true,
    PAL.paperWhite,
  );

  b.addExtrudedPolygon(
    [
      [-1.56, -2.14],
      [1.52, -2.14],
      [1.58, -0.92],
      [0.50, -0.04],
      [-0.50, -0.04],
      [-1.58, -0.92],
    ],
    0.056,
    1.06,
    0.94,
    PAL.sandstone,
    PAL.sandstone,
    PAL.sandstoneShade,
    true,
    PAL.paperWhite,
  );

  b.addOrigamiFlower(-1.12, 1.185, 0.08, 1.0, PAL.paperWhite, PAL.gold);
  b.addOrigamiFlower(1.02, 1.025, 0.10, 0.95, PAL.paperWhite, PAL.gold);

  // Ascending Coastal Stone Steps — STRICTLY z <= 0.93 m (decoupled from z >= 0.98 m pier!)
  const stepCount = 6;
  for (let s = 0; s < stepCount; s++) {
    const zFront = 0.918 - s * 0.156;
    const zBack = zFront - 0.186;
    const yTop = 0.58 + s * 0.25;
    const yBot = s === 0 ? 0.32 : yTop - 0.29;
    b.addBox(
      0,
      0.5 * (yBot + yTop),
      0.5 * (zFront + zBack),
      0.74,
      yTop - yBot,
      zFront - zBack,
      PAL.paperWhite,
      PAL.sandstone,
      PAL.sandstoneShade,
    );
  }
  for (const side of [-1, 1] as const) {
    b.addBarBetween(
      [side * 0.415, 0.44, 0.88],
      [side * 0.415, 1.86, 0.02],
      0.09,
      0.24,
      PAL.paperWhite,
      PAL.sandstoneShade,
      true,
    );
  }

  // Decagonal Grey-Blue Stone Drum Pedestal (#8C9BA3) — embedded deep down to y = 0.42 m + closed bottom cap!
  const drumBot = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 1.04, 0.42);
  const drumTop = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 0.97, 1.80);

  b.fanCap(drumBot, [0, -1, 0], PAL.drumStoneShade);
  b.connectRingsAt(LOOKOUT_CX, LOOKOUT_CZ, drumBot, drumTop, 0.05, PAL.drumStone, PAL.drumStoneShade);
  b.fanCap(drumTop, [0, 1, 0], PAL.drumStone);

  for (let k = 0; k < 10; k++) {
    const th = ((k - 0.5) / 10) * Math.PI * 2;
    b.addCornerRidgeRibAt(LOOKOUT_CX, LOOKOUT_CZ, th, 1.04, 1.01, 1.795, 0.97, 0.018, 0.015, PAL.paperWhite);
  }

  // Decagonal Warm-Wood Wind-Lookout Platform (y = 1.80 .. 1.88 m) with sealed bottom soffit annulus!
  const deckInnerBot = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 0.88, 1.80);
  const deckOuterBot = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 1.12, 1.80);
  const deckOuterTop = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 1.12, 1.88);
  const deckTopIn = b.ringVertsAt(LOOKOUT_CX, LOOKOUT_CZ, 10, 1.065, 1.88);

  b.fanCap(deckInnerBot, [0, -1, 0], PAL.woodDeep);
  b.connectAnnulus(deckOuterBot, deckInnerBot, -1, PAL.woodDark);
  b.connectRingsAt(LOOKOUT_CX, LOOKOUT_CZ, deckOuterBot, deckOuterTop, 0.05, PAL.woodMid, PAL.woodDark);
  b.connectAnnulus(deckOuterTop, deckTopIn, 1, PAL.paperWhite);
  b.capRingAt(LOOKOUT_CX, LOOKOUT_CZ, deckTopIn, 1.88, 1, PAL.woodLight, PAL.woodMid);

  const railPostRadius = 1.055;
  const postTops: V3[] = [];
  const postMids: V3[] = [];
  for (let k = 0; k < 10; k++) {
    const th = ((k - 0.5) / 10) * Math.PI * 2;
    const px = LOOKOUT_CX + Math.sin(th) * railPostRadius;
    const pz = LOOKOUT_CZ + Math.cos(th) * railPostRadius;
    b.addBox(px, 1.88 + 0.20, pz, 0.056, 0.40, 0.056, PAL.paperWhite, PAL.woodDark, PAL.woodDeep, 0, th, 0);
    postTops.push([px, 2.22, pz]);
    postMids.push([px, 2.06, pz]);
  }
  for (let k = 0; k < 10; k++) {
    if (k === 0 || k === 2) continue;
    const kn = (k + 1) % 10;
    b.addBarBetween(postTops[k], postTops[kn], 0.038, 0.034, PAL.paperWhite, PAL.paperCream, true);
    b.addBarBetween(postMids[k], postMids[kn], 0.034, 0.030, PAL.paperWhite, PAL.paperCream, true);
  }

  // Right-Side Cantilevered Launch Wooden Platform + Twin Deep-Embedded Closed Diagonal Struts
  const launchYaw = (2 / 10) * Math.PI * 2;
  const ux = Math.sin(launchYaw);
  const uz = Math.cos(launchYaw);
  const tx = Math.cos(launchYaw);
  const tz = -Math.sin(launchYaw);

  const rLaunchCenter = 1.38;
  const lcx = LOOKOUT_CX + ux * rLaunchCenter;
  const lcz = LOOKOUT_CZ + uz * rLaunchCenter;
  b.addBox(lcx, 1.84, lcz, 0.60, 0.080, 0.84, PAL.woodLight, PAL.paperWhite, PAL.woodMid, 0, launchYaw, 0);

  const chevBaseR = 1.36;
  const chevTip: V3 = [LOOKOUT_CX + ux * 1.68, 1.885, LOOKOUT_CZ + uz * 1.68];
  const chevL: V3 = [LOOKOUT_CX + ux * chevBaseR - tx * 0.17, 1.885, LOOKOUT_CZ + uz * chevBaseR - tz * 0.17];
  const chevR: V3 = [LOOKOUT_CX + ux * chevBaseR + tx * 0.17, 1.885, LOOKOUT_CZ + uz * chevBaseR + tz * 0.17];
  b.addBarBetween(chevL, chevTip, 0.045, 0.010, PAL.paperWhite, PAL.paperCream, true);
  b.addBarBetween(chevR, chevTip, 0.045, 0.010, PAL.paperWhite, PAL.paperCream, true);

  for (const lat of [-0.22, 0.22]) {
    const outerPt: V3 = [
      LOOKOUT_CX + ux * 1.64 + tx * lat,
      1.805,
      LOOKOUT_CZ + uz * 1.64 + tz * lat,
    ];
    const embeddedInnerPt: V3 = [
      LOOKOUT_CX + ux * 0.74 + tx * lat,
      1.16,
      LOOKOUT_CZ + uz * 0.74 + tz * lat,
    ];
    b.addBarBetween(embeddedInnerPt, outerPt, 0.068, 0.068, PAL.woodDark, PAL.woodDeep, true);
  }

  // Back-Half Lightweight 4-Post Slightly-Arched Double-Sided Closed Warm-White Origami Cloth Canopy
  const canPostsXZ: ReadonlyArray<readonly [number, number, number]> = [
    [-0.48, -1.78, 2.90],
    [0.48, -1.78, 2.90],
    [-0.48, -1.14, 2.94],
    [0.48, -1.14, 2.94],
  ];
  for (const [px, pz, pyTop] of canPostsXZ) {
    b.addBox(px, 0.5 * (1.88 + pyTop), pz, 0.048, pyTop - 1.88, 0.048, PAL.woodDark, PAL.woodDark, PAL.woodDeep);
  }
  b.addBarBetween([-0.48, 2.88, -1.78], [0.48, 2.88, -1.78], 0.036, 0.036, PAL.woodMid, PAL.woodDark, true);
  b.addBarBetween([-0.48, 2.92, -1.14], [0.48, 2.92, -1.14], 0.036, 0.036, PAL.woodMid, PAL.woodDark, true);
  b.addBarBetween([-0.48, 2.88, -1.78], [-0.48, 2.92, -1.14], 0.036, 0.036, PAL.woodMid, PAL.woodDark, true);
  b.addBarBetween([0.48, 2.88, -1.78], [0.48, 2.92, -1.14], 0.036, 0.036, PAL.woodMid, PAL.woodDark, true);

  const nx = 3;
  const nz = 2;
  const canopyThick = 0.018;
  const topGrid: V3[][] = [];
  const botGrid: V3[][] = [];
  for (let iz = 0; iz <= nz; iz++) {
    const vz = iz / nz;
    const z = -1.86 + vz * 0.80;
    const topRow: V3[] = [];
    const botRow: V3[] = [];
    for (let ix = 0; ix <= nx; ix++) {
      const uxCan = (ix / nx) * 2 - 1;
      const x = uxCan * 0.58;
      const archY = 2.94 + 0.125 * (1 - uxCan * uxCan) + 0.04 * vz - 0.02 * (2 * vz - 1) * (2 * vz - 1);
      topRow.push([x, archY, z]);
      botRow.push([x, archY - canopyThick, z]);
    }
    topGrid.push(topRow);
    botGrid.push(botRow);
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const shadeTop = (ix + iz) % 2 === 0 ? PAL.paperWhite : PAL.paperCream;
      b.quadOut(topGrid[iz][ix], topGrid[iz][ix + 1], topGrid[iz + 1][ix + 1], topGrid[iz + 1][ix], [0, 1, 0], shadeTop);
      b.quadOut(botGrid[iz][ix], botGrid[iz + 1][ix], botGrid[iz + 1][ix + 1], botGrid[iz][ix + 1], [0, -1, 0], PAL.paperShade);
    }
  }
  for (let ix = 0; ix < nx; ix++) {
    b.quadOut(botGrid[0][ix], topGrid[0][ix], topGrid[0][ix + 1], botGrid[0][ix + 1], [0, 0, -1], PAL.paperWhite);
    b.quadOut(botGrid[nz][ix], botGrid[nz][ix + 1], topGrid[nz][ix + 1], topGrid[nz][ix], [0, 0, 1], PAL.paperWhite);
  }
  for (let iz = 0; iz < nz; iz++) {
    b.quadOut(botGrid[iz][0], botGrid[iz + 1][0], topGrid[iz + 1][0], topGrid[iz][0], [-1, 0, 0], PAL.paperWhite);
    b.quadOut(botGrid[iz][nx], topGrid[iz][nx], topGrid[iz + 1][nx], botGrid[iz + 1][nx], [1, 0, 0], PAL.paperWhite);
  }

  // Left Warm-Wood Sea-Viewing Bench (seat top strictly horizontal at y = 2.135 m!)
  const benchX = -0.60;
  const benchZ = -0.58;
  const benchYaw = 0.34;
  const bq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, benchYaw, 0, 'XYZ'));
  const bm = new THREE.Matrix4().compose(new THREE.Vector3(benchX, 1.88, benchZ), bq, new THREE.Vector3(1, 1, 1));
  const addBenchPart = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, topCol: RGB, sideCol: RGB) => {
    const p = xform([lx, ly, lz], bm);
    b.addBox(p[0], p[1], p[2], sx, sy, sz, topCol, PAL.paperWhite, sideCol, 0, benchYaw, 0);
  };
  for (const lx of [-0.21, 0.21]) {
    for (const lz of [-0.085, 0.085]) {
      addBenchPart(lx, 0.1075, lz, 0.044, 0.215, 0.044, PAL.woodDark, PAL.woodDeep);
    }
  }
  addBenchPart(0, 0.235, 0, 0.54, 0.040, 0.24, PAL.woodLight, PAL.woodMid);
  addBenchPart(-0.20, 0.35, -0.105, 0.036, 0.23, 0.036, PAL.woodDark, PAL.woodDeep);
  addBenchPart(0.20, 0.35, -0.105, 0.036, 0.23, 0.036, PAL.woodDark, PAL.woodDeep);
  addBenchPart(0, 0.41, -0.105, 0.52, 0.085, 0.028, PAL.woodLight, PAL.woodMid);

  return b.build();
}

interface SeaBreezeRibbonsRig {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  updateWave(fleetLevel: number, elapsed: number): void;
}

function createSeaBreezeRibbonsRig(material: THREE.Material): SeaBreezeRibbonsRig {
  const b = new MeshBuilder();

  const benchBreeze: V3[] = [];
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    benchBreeze.push([
      -0.86 + u * 0.72,
      2.22 + Math.sin(u * Math.PI * 1.4) * 0.08 + u * 0.10,
      -0.72 + Math.cos(u * Math.PI * 1.3) * 0.14 + u * 0.28,
    ]);
  }
  b.addStitchedTriTube(benchBreeze, 0.016, PAL.paperWhite, PAL.breezeAqua);

  const launchBreeze: V3[] = [];
  for (let i = 0; i <= 5; i++) {
    const u = i / 5;
    launchBreeze.push([
      0.92 + u * 1.12,
      1.98 + u * 0.42 + Math.sin(u * Math.PI * 1.5) * 0.09,
      -0.74 + u * 0.36 + Math.sin(u * Math.PI * 1.2) * 0.16,
    ]);
  }
  b.addStitchedTriTube(launchBreeze, 0.018, PAL.breezeAqua, PAL.paperWhite);

  const geometry = b.build();
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const basePos = new Float32Array(posAttr.array.length);
  basePos.set(posAttr.array as ArrayLike<number>);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'SeaBreezeStreamlineRibbons';

  const updateWave = (fleetLevel: number, elapsed: number): void => {
    const arr = posAttr.array as Float32Array;
    const amp = THREE.MathUtils.lerp(0.015, 0.052, fleetLevel);
    const spd = THREE.MathUtils.lerp(2.0, 3.8, fleetLevel);
    for (let i = 0; i < basePos.length; i += 3) {
      const bx = basePos[i];
      const by = basePos[i + 1];
      const bz = basePos[i + 2];
      const phase = bx * 2.6;
      arr[i] = bx;
      arr[i + 1] = by + Math.sin(elapsed * spd - phase) * amp;
      arr[i + 2] = bz + Math.cos(elapsed * (spd * 0.85) - phase) * (amp * 0.6);
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };

  return { mesh, geometry, updateWave };
}

export function createEnvironmentAsset(): HarborAndLookoutAsset {
  const root = new THREE.Group();
  root.name = 'A093_E29_HarborAndLookout';

  const harborGroup = new THREE.Group();
  harborGroup.name = 'harborGroup';
  const lookoutGroup = new THREE.Group();
  lookoutGroup.name = 'lookoutGroup';
  root.add(harborGroup, lookoutGroup);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const staticMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    flatShading: true,
    roughness: 0.86,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(staticMat);

  const { harborStaticGeo, lanternGlowGeo } = buildHarborGeometries();
  ownedGeometries.push(harborStaticGeo, lanternGlowGeo);

  const harborStaticMesh = new THREE.Mesh(harborStaticGeo, staticMat);
  harborStaticMesh.name = 'HarborWaterPierAndBuoys';
  harborGroup.add(harborStaticMesh);

  const lanternGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#7ECBD6'),
    vertexColors: true,
    emissive: new THREE.Color('#FFCA69'),
    emissiveIntensity: 0.0,
    flatShading: true,
    roughness: 0.48,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(lanternGlowMat);
  const lanternGlowMesh = new THREE.Mesh(lanternGlowGeo, lanternGlowMat);
  lanternGlowMesh.name = 'GuidingPaperLanternAndHarborShimmer';
  harborGroup.add(lanternGlowMesh);

  const boatGeo = buildNeighborOrigamiBoatGeometry();
  ownedGeometries.push(boatGeo);
  const boatsMesh = new THREE.InstancedMesh(boatGeo, staticMat, MOORED_BOATS.length);
  boatsMesh.name = 'NeighborOrigamiBoats';
  boatsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  harborGroup.add(boatsMesh);

  const lookoutStaticGeo = buildLookoutGeometry();
  ownedGeometries.push(lookoutStaticGeo);
  const lookoutStaticMesh = new THREE.Mesh(lookoutStaticGeo, staticMat);
  lookoutStaticMesh.name = 'LookoutDrumDeckCanopyAndBench';
  lookoutGroup.add(lookoutStaticMesh);

  const airplaneGeo = buildOrigamiPaperAirplaneGeometry();
  ownedGeometries.push(airplaneGeo);
  const airplaneMesh = new THREE.Mesh(airplaneGeo, staticMat);
  airplaneMesh.name = 'OrigamiPaperAirplane';
  airplaneMesh.position.set(-0.58, 2.136, -0.55);
  airplaneMesh.rotation.set(0, 0.72, 0);
  lookoutGroup.add(airplaneMesh);

  const breezeMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#DFF4F8'),
    emissiveIntensity: 0.12,
    flatShading: true,
    roughness: 0.72,
    metalness: 0.0,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(breezeMat);
  const breezeRig = createSeaBreezeRibbonsRig(breezeMat);
  ownedGeometries.push(breezeRig.geometry);
  lookoutGroup.add(breezeRig.mesh);

  const tmpPos = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3(1, 1, 1);
  const tmpMat = new THREE.Matrix4();

  const colLanternCalm = new THREE.Color('#7ECBD6');
  const colLanternLit = new THREE.Color('#FFE59D');

  let currentState: HarborLookoutState = 'quiet-harbor';
  let currentBlend = 1;
  let fleetLevel = 0;
  let activeBoatCount = 0;
  let simTime = 0;
  let disposed = false;

  const updateBoatInstances = (t: number): void => {
    // quiet-harbor: calm open bay (0 neighbor boats); finale-fleet: all 5 brick-red-sail neighbor origami boats fanned across the bay!
    activeBoatCount = Math.max(0, Math.min(MOORED_BOATS.length, Math.round(fleetLevel * MOORED_BOATS.length)));
    boatsMesh.count = activeBoatCount;

    for (let i = 0; i < MOORED_BOATS.length; i++) {
      const sp = MOORED_BOATS[i];
      // Strict draft inside y = 0.078 .. 0.084 m (submerged 0.5..3.0 mm below y = 0.082 m water top -> zero floating!)
      const bobY = sp.baseY + Math.sin(t * 2.1 + sp.phase) * 0.0014;
      const rollZ = Math.sin(t * 1.7 + sp.phase) * 0.025;
      const pitchX = Math.cos(t * 1.9 + sp.phase) * 0.018;
      const swayYaw = sp.yaw + Math.sin(t * 1.1 + sp.phase) * 0.03;

      tmpPos.set(sp.x, bobY, sp.z);
      tmpEuler.set(pitchX, swayYaw, rollZ, 'YXZ');
      tmpQuat.setFromEuler(tmpEuler);
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      boatsMesh.setMatrixAt(i, tmpMat);
    }
    boatsMesh.instanceMatrix.needsUpdate = true;
    boatsMesh.computeBoundingBox();
    boatsMesh.computeBoundingSphere();
  };

  const applyVisualState = (t: number): void => {
    updateBoatInstances(t);

    const pulse = 1.0 + Math.sin(t * 2.8) * 0.05;
    lanternGlowMat.color.copy(colLanternCalm).lerp(colLanternLit, fleetLevel);
    lanternGlowMat.emissiveIntensity = THREE.MathUtils.lerp(0.0, 1.28, fleetLevel) * pulse;

    breezeMat.emissiveIntensity = THREE.MathUtils.lerp(0.04, 0.40, fleetLevel);
    breezeRig.updateWave(fleetLevel, t);

    const lift = fleetLevel * (0.002 + 0.0025 * (0.5 + 0.5 * Math.sin(t * 3.1)));
    airplaneMesh.position.set(-0.58, 2.136 + lift, -0.55);
    airplaneMesh.rotation.set(0, 0.72 + Math.sin(t * 2.0) * 0.04 * fleetLevel, Math.sin(t * 2.6) * 0.03 * fleetLevel);
  };

  applyVisualState(0);

  return {
    id: 'A093',
    root,
    harborGroup,
    lookoutGroup,
    states: HARBOR_LOOKOUT_STATES,

    getState(): HarborLookoutState {
      return currentState;
    },

    setState(state: HarborLookoutState, blend = 1): void {
      if (disposed) return;
      const validState: HarborLookoutState = state === 'finale-fleet' ? 'finale-fleet' : 'quiet-harbor';
      currentState = validState;
      currentBlend = clamp01(blend);
      fleetLevel = validState === 'finale-fleet' ? currentBlend : 1 - currentBlend;
      applyVisualState(simTime);
    },

    update(dt: number, elapsed?: number): void {
      if (disposed) return;
      if (typeof elapsed === 'number' && Number.isFinite(elapsed)) {
        simTime = elapsed;
      } else if (Number.isFinite(dt) && dt > 0) {
        simTime += dt;
      }
      applyVisualState(simTime);
    },

    getNavigationMeta(): HarborLookoutNavigationMeta {
      return {
        assetId: 'A093',
        code: 'E29',
        state: currentState,
        blend: currentBlend,
        mooredBoatCount: activeBoatCount,
        colliders: [
          {
            id: 'coastal-reef-left',
            kind: 'box',
            center: [-1.24, 0.62, -0.45],
            size: [1.32, 1.14, 2.24],
            solid: true,
          },
          {
            id: 'coastal-reef-right',
            kind: 'box',
            center: [1.14, 0.54, -0.45],
            size: [1.12, 0.96, 2.04],
            solid: true,
          },
          {
            id: 'lookout-sea-bench',
            kind: 'box',
            center: [-0.60, 2.08, -0.58],
            size: [0.54, 0.40, 0.26],
            solid: true,
          },
          {
            id: 'jetty-lantern-piling',
            kind: 'cylinder',
            center: [0.545, 0.64, 2.56],
            radius: 0.08,
            height: 1.20,
            solid: true,
          },
        ],
        walkableSurfaces: [
          {
            id: 'wooden-harbor-jetty',
            material: 'wood',
            yMin: 0.33,
            yMax: 0.36,
            polygonXZ: [
              [-0.46, 0.988],
              [0.46, 0.988],
              [0.46, 2.64],
              [-0.46, 2.64],
            ],
          },
          {
            id: 'shore-sandstone-landing',
            material: 'sand',
            yMin: 0.33,
            yMax: 0.36,
            polygonXZ: [
              [-0.62, 0.66],
              [0.62, 0.66],
              [0.62, 1.02],
              [-0.62, 1.02],
            ],
          },
          {
            id: 'coastal-stone-staircase',
            material: 'stone',
            yMin: 0.34,
            yMax: 1.86,
            polygonXZ: [
              [-0.36, -0.06],
              [0.36, -0.06],
              [0.36, 0.92],
              [-0.36, 0.92],
            ],
          },
          {
            id: 'upper-lookout-wood-deck',
            material: 'wood',
            yMin: 1.87,
            yMax: 1.90,
            polygonXZ: [
              [-0.92, -1.78],
              [0.92, -1.78],
              [0.98, -0.82],
              [0.42, -0.02],
              [-0.42, -0.02],
              [-0.98, -0.82],
            ],
          },
          {
            id: 'cantilever-launch-platform',
            material: 'wood',
            yMin: 1.87,
            yMax: 1.90,
            polygonXZ: [
              [0.92, -0.94],
              [1.70, -0.69],
              [1.52, -0.13],
              [0.74, -0.38],
            ],
          },
        ],
        anchors: [
          {
            id: 'jetty-seaward-berth',
            position: [0, 0.35, 2.52],
            forward: [0, 0, 1],
          },
          {
            id: 'stair-foot-landing',
            position: [0, 0.35, 0.96],
            forward: [0, 0, -1],
          },
          {
            id: 'lookout-bench-rest',
            position: [-0.42, 1.88, -0.48],
            forward: [0.33, 0, 0.94],
          },
          {
            id: 'paper-airplane-pickup',
            position: [-0.58, 2.14, -0.55],
            forward: [0.66, 0, 0.75],
          },
          {
            id: 'cantilever-glide-launch',
            position: [1.48, 1.89, -0.50],
            forward: [0.951, 0, 0.309],
          },
        ],
      };
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      for (const g of ownedGeometries) g.dispose();
      for (const m of ownedMaterials) m.dispose();
      ownedGeometries.length = 0;
      ownedMaterials.length = 0;
      harborGroup.clear();
      lookoutGroup.clear();
      root.clear();
    },
  };
}
