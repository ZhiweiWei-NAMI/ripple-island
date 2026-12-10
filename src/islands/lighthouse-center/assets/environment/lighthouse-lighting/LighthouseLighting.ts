import * as THREE from 'three';

export const LIGHTHOUSE_STATES = ['unlit', 'lit'] as const;
export type LighthouseState = (typeof LIGHTHOUSE_STATES)[number];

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
  readonly material: 'sand' | 'stone';
  readonly yMin: number;
  readonly yMax: number;
  readonly polygonXZ: ReadonlyArray<readonly [number, number]>;
}

export interface AnchorMeta {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly forward: readonly [number, number, number];
}

export interface LighthouseNavigationMeta {
  readonly assetId: 'A092';
  readonly code: 'E28';
  readonly state: LighthouseState;
  readonly blend: number;
  readonly litLevel: number;
  readonly colliders: ReadonlyArray<BoxColliderMeta | CylinderColliderMeta>;
  readonly walkableSurfaces: ReadonlyArray<WalkableSurfaceMeta>;
  readonly anchors: ReadonlyArray<AnchorMeta>;
}

export interface LighthouseLightingAsset {
  readonly id: 'A092';
  readonly root: THREE.Group;
  readonly states: readonly LighthouseState[];
  getState(): LighthouseState;
  setState(state: LighthouseState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): LighthouseNavigationMeta;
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

  addBarBetween(a: V3, b: V3, width: number, height: number, rgb: RGB, capEnds = false): void {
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
    this.addBoxMatrix(width, height, len, m, q, rgb, rgb, rgb, true, capEnds);
  }

  addCornerRidgeRib(th: number, y0: number, r0: number, y1: number, r1: number, halfW: number, protrude: number, rgb: RGB): void {
    // 2-face origami corner crease ridge strip (4 tris, flush against adjacent tower facets!)
    const sx = Math.sin(th);
    const sz = Math.cos(th);
    const tx = Math.cos(th);
    const tz = -Math.sin(th);

    const apex0: V3 = [sx * (r0 + protrude), y0, sz * (r0 + protrude)];
    const apex1: V3 = [sx * (r1 + protrude), y1, sz * (r1 + protrude)];
    const left0: V3 = [sx * (r0 - 0.004) - tx * halfW, y0, sz * (r0 - 0.004) - tz * halfW];
    const left1: V3 = [sx * (r1 - 0.004) - tx * halfW, y1, sz * (r1 - 0.004) - tz * halfW];
    const right0: V3 = [sx * (r0 - 0.004) + tx * halfW, y0, sz * (r0 - 0.004) + tz * halfW];
    const right1: V3 = [sx * (r1 - 0.004) + tx * halfW, y1, sz * (r1 - 0.004) + tz * halfW];

    this.quadOut(left0, apex0, apex1, left1, [sx - tx * 0.6, 0.08, sz - tz * 0.6], rgb);
    this.quadOut(apex0, right0, right1, apex1, [sx + tx * 0.6, 0.08, sz + tz * 0.6], rgb);
  }

  addTetraBlade(cx: number, yBase: number, cz: number, r: number, h: number, yaw: number, tilt: number, rgb: RGB): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.4, 'XYZ'));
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
      const px = cx + Math.cos(ang) * 0.055 * scale;
      const pz = cz + Math.sin(ang) * 0.055 * scale;
      this.addTetraBlade(px, cy, pz, 0.052 * scale, 0.028 * scale, ang, 0.35, petalRgb);
    }
    this.addTetraBlade(cx, cy + 0.008 * scale, cz, 0.036 * scale, 0.034 * scale, 0.2, 0, coreRgb);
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
      cx + (px - cx) * (topScale * 0.94),
      y1,
      cz + (pz - cz) * (topScale * 0.94),
    ]);
    const rimCrest: V3[] = ptsXZ.map(([px, pz]) => [
      cx + (px - cx) * (topScale * 1.006),
      y1 + 0.016,
      cz + (pz - cz) * (topScale * 1.006),
    ]);

    const topCenter: V3 = [cx, y1, cz];
    const botCenter: V3 = [cx, y0, cz];

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const innerLoop = cutRimRgb ? rimIn : top;
      this.triOut(topCenter, innerLoop[i], innerLoop[j], [0, 1, 0], topRgb);
      if (capBottom) {
        this.triOut(botCenter, bot[j], bot[i], [0, -1, 0], sideShadeRgb);
      }

      const mx = 0.5 * (bot[i][0] + bot[j][0]) - cx;
      const mz = 0.5 * (bot[i][2] + bot[j][2]) - cz;
      const outDir: V3 = [mx, 0.14, mz];
      const shade = mx * 0.5 + mz * 0.7 >= 0 ? sideLightRgb : sideShadeRgb;
      this.quadOut(bot[i], bot[j], top[j], top[i], outDir, shade);

      if (cutRimRgb) {
        // Airtight 2-quad bevelled paper cut-edge rim (zero overlap, manifold stitched to rimIn!)
        this.quadOut(top[i], top[j], rimCrest[j], rimCrest[i], outDir, cutRimRgb);
        this.quadOut(rimCrest[i], rimCrest[j], rimIn[j], rimIn[i], [0, 1, 0], cutRimRgb);
      }
    }
  }

  ringVerts(sides: number, radius: number, y: number): V3[] {
    const out: V3[] = [];
    for (let k = 0; k < sides; k++) {
      const th = ((k - 0.5) / sides) * Math.PI * 2;
      out.push([Math.sin(th) * radius, y, Math.cos(th) * radius]);
    }
    return out;
  }

  connectRings(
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
      const thMid = (k / n) * Math.PI * 2;
      const outDir: V3 = [Math.sin(thMid), outYBias, Math.cos(thMid)];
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

  capRing(ring: ReadonlyArray<V3>, centerY: number, normalY: 1 | -1, evenRgb: RGB, oddRgb?: RGB): void {
    const n = ring.length;
    const c: V3 = [0, centerY, 0];
    const alt = oddRgb ?? evenRgb;
    for (let k = 0; k < n; k++) {
      const kn = (k + 1) % n;
      this.triOut(c, ring[k], ring[kn], [0, normalY, 0], k % 2 === 0 ? evenRgb : alt);
    }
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
  sandApron: hexRgb('#E9C477'),
  sandShade: hexRgb('#D3AE64'),
  reefLight: hexRgb('#7C6E88'),
  reefShade: hexRgb('#645771'),
  grass: hexRgb('#6FA86E'),
  grassShade: hexRgb('#528754'),
  paperWhite: hexRgb('#FAF6EE'),
  plinth: hexRgb('#DFC9A3'),
  plinthShade: hexRgb('#C6AE86'),
  towerLight: hexRgb('#EFE6D4'),
  towerShade: hexRgb('#DECDB2'),
  railBrown: hexRgb('#7B6858'),
  railShade: hexRgb('#635244'),
  roofBrickA: hexRgb('#A65A4A'),
  roofBrickB: hexRgb('#8B5148'),
  flagRed: hexRgb('#C85A48'),
  gold: hexRgb('#E9C477'),
  pedestalWood: hexRgb('#C89B6B'),
} as const;

const TOWER_Y0 = 1.38;
const TOWER_Y1 = 4.10;
const TOWER_R0 = 0.96;
const TOWER_R1 = 0.72;
const DEC_COS = Math.cos(Math.PI / 10);

function towerRadiusAt(y: number): number {
  const t = (y - TOWER_Y0) / (TOWER_Y1 - TOWER_Y0);
  return TOWER_R0 + (TOWER_R1 - TOWER_R0) * t;
}

interface SlopedArchWindowSpec {
  readonly faceIndex: number;
  readonly yBottom: number;
  readonly rectH: number;
  readonly halfW: number;
  readonly frameW: number;
}

// Strict net vertical clearance >= 12.5 cm (>= 0.125 m >> 0.045 m!) from all horizontal bands:
// Band 0: [1.380, 1.460] | Waist Band 1: [2.340, 2.420] | Waist Band 2: [3.260, 3.340] | Corbel: 4.100
const ARCH_WINDOWS: ReadonlyArray<SlopedArchWindowSpec> = [
  { faceIndex: 2, yBottom: 1.65, rectH: 0.30, halfW: 0.115, frameW: 0.055 },
  { faceIndex: 8, yBottom: 1.65, rectH: 0.30, halfW: 0.115, frameW: 0.055 },
  { faceIndex: 0, yBottom: 2.61, rectH: 0.29, halfW: 0.110, frameW: 0.055 },
  { faceIndex: 5, yBottom: 2.61, rectH: 0.29, halfW: 0.110, frameW: 0.055 },
  { faceIndex: 0, yBottom: 3.52, rectH: 0.24, halfW: 0.100, frameW: 0.055 },
];

function addSlopedArchPortal(
  frameBuilder: MeshBuilder,
  glowBuilder: MeshBuilder,
  faceIndex: number,
  yBottom: number,
  rectH: number,
  halfW: number,
  frameW: number,
  protrude: number,
  isDoorway: boolean,
): void {
  const archSegs = 4;
  const totalInnerH = rectH + halfW;
  const yMid = yBottom + totalInnerH * 0.5;
  const apothemMid = towerRadiusAt(yMid) * DEC_COS;
  const slopeAngle = Math.atan2((TOWER_R0 - TOWER_R1) * DEC_COS, TOWER_Y1 - TOWER_Y0);
  const yaw = (faceIndex / 10) * Math.PI * 2;

  const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const qSlope = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -slopeAngle);
  const q = qYaw.clone().multiply(qSlope);
  const origin = new THREE.Vector3(Math.sin(yaw) * apothemMid, yMid, Math.cos(yaw) * apothemMid);
  const mat = new THREE.Matrix4().compose(origin, q, new THREE.Vector3(1, 1, 1));

  const toWorld = (lx: number, ly: number, lz: number): V3 => xform([lx, ly, lz], mat);
  const dirWorld = (lx: number, ly: number, lz: number): V3 => {
    const v = new THREE.Vector3(lx, ly, lz).applyQuaternion(q);
    return [v.x, v.y, v.z];
  };

  const y0 = -totalInnerH * 0.5;
  const ySpring = y0 + rectH;

  const inPts: Array<readonly [number, number]> = [[-halfW, y0]];
  const outPts: Array<readonly [number, number]> = [[-(halfW + frameW), y0 - (isDoorway ? 0 : frameW)]];

  for (let i = 0; i <= archSegs; i++) {
    const ang = Math.PI - (i / archSegs) * Math.PI;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    inPts.push([ca * halfW, ySpring + sa * halfW]);
    outPts.push([ca * (halfW + frameW), ySpring + sa * (halfW + frameW)]);
  }
  inPts.push([halfW, y0]);
  outPts.push([halfW + frameW, y0 - (isDoorway ? 0 : frameW)]);

  const zBack = -0.008;
  const zPane = 0.010;
  const zFront = protrude;
  const nFront = dirWorld(0, 0, 1);

  for (let i = 0; i < inPts.length - 1; i++) {
    const [ix0, iy0] = inPts[i];
    const [ix1, iy1] = inPts[i + 1];
    const [ox0, oy0] = outPts[i];
    const [ox1, oy1] = outPts[i + 1];

    frameBuilder.quadOut(
      toWorld(ix0, iy0, zFront),
      toWorld(ox0, oy0, zFront),
      toWorld(ox1, oy1, zFront),
      toWorld(ix1, iy1, zFront),
      nFront,
      PAL.plinth,
    );

    const odx = ox1 - ox0;
    const ody = oy1 - oy0;
    frameBuilder.quadOut(
      toWorld(ox0, oy0, zBack),
      toWorld(ox1, oy1, zBack),
      toWorld(ox1, oy1, zFront),
      toWorld(ox0, oy0, zFront),
      dirWorld(ody, -odx, 0.15),
      PAL.plinthShade,
    );

    const idx = ix1 - ix0;
    const idy = iy1 - iy0;
    frameBuilder.quadOut(
      toWorld(ix0, iy0, zFront),
      toWorld(ix1, iy1, zFront),
      toWorld(ix1, iy1, zPane),
      toWorld(ix0, iy0, zPane),
      dirWorld(-idy, idx, 0.15),
      PAL.plinthShade,
    );
  }

  if (!isDoorway) {
    const ixL = inPts[0][0];
    const iyL = inPts[0][1];
    const ixR = inPts[inPts.length - 1][0];
    const iyR = inPts[inPts.length - 1][1];
    const oxL = outPts[0][0];
    const oyL = outPts[0][1];
    const oxR = outPts[outPts.length - 1][0];
    const oyR = outPts[outPts.length - 1][1];

    frameBuilder.quadOut(
      toWorld(oxL, oyL, zFront),
      toWorld(oxR, oyR, zFront),
      toWorld(ixR, iyR, zFront),
      toWorld(ixL, iyL, zFront),
      nFront,
      PAL.paperWhite,
    );
    frameBuilder.quadOut(
      toWorld(oxL, oyL, zBack),
      toWorld(oxR, oyR, zBack),
      toWorld(oxR, oyR, zFront),
      toWorld(oxL, oyL, zFront),
      dirWorld(0, -1, 0.1),
      PAL.plinthShade,
    );
    frameBuilder.quadOut(
      toWorld(ixL, iyL, zPane),
      toWorld(ixR, iyR, zPane),
      toWorld(ixR, iyR, zFront),
      toWorld(ixL, iyL, zFront),
      dirWorld(0, 1, 0.2),
      PAL.paperWhite,
    );

    glowBuilder.quadOut(
      toWorld(-halfW, y0, zPane),
      toWorld(halfW, y0, zPane),
      toWorld(halfW, ySpring, zPane),
      toWorld(-halfW, ySpring, zPane),
      nFront,
      [1, 1, 1],
    );
    const springCenter = toWorld(0, ySpring, zPane);
    for (let i = 1; i <= archSegs; i++) {
      const [ax, ay] = inPts[i];
      const [bx, by] = inPts[i + 1];
      glowBuilder.triOut(springCenter, toWorld(ax, ay, zPane), toWorld(bx, by, zPane), nFront, [1, 1, 1]);
    }
  } else {
    const seamHalf = 0.022;
    frameBuilder.quadOut(
      toWorld(-halfW, y0, zPane),
      toWorld(-seamHalf, y0, zPane),
      toWorld(-seamHalf, ySpring, zPane),
      toWorld(-halfW, ySpring, zPane),
      nFront,
      PAL.railBrown,
    );
    frameBuilder.quadOut(
      toWorld(seamHalf, y0, zPane),
      toWorld(halfW, y0, zPane),
      toWorld(halfW, ySpring, zPane),
      toWorld(seamHalf, ySpring, zPane),
      nFront,
      PAL.railShade,
    );
    glowBuilder.quadOut(
      toWorld(-seamHalf, y0, zPane + 0.002),
      toWorld(seamHalf, y0, zPane + 0.002),
      toWorld(seamHalf, ySpring, zPane + 0.002),
      toWorld(-seamHalf, ySpring, zPane + 0.002),
      nFront,
      [1, 1, 1],
    );
    const springCenter = toWorld(0, ySpring, zPane + 0.002);
    for (let i = 1; i <= archSegs; i++) {
      const [ax, ay] = inPts[i];
      const [bx, by] = inPts[i + 1];
      glowBuilder.triOut(
        springCenter,
        toWorld(ax, ay, zPane + 0.002),
        toWorld(bx, by, zPane + 0.002),
        nFront,
        [1, 1, 1],
      );
    }
  }
}

function buildStaticAndGlowGeometries(): {
  readonly staticGeo: THREE.BufferGeometry;
  readonly windowGlowGeo: THREE.BufferGeometry;
  readonly stairGeo: THREE.BufferGeometry;
  readonly lensGeo: THREE.BufferGeometry;
} {
  const b = new MeshBuilder();
  const glowB = new MeshBuilder();
  const stairB = new MeshBuilder();

  // 1. Bottom warm sandbar apron skirt (#E9C477) with #FAF6EE bevelled cut-edge shoreline foam
  const sandPts: Array<readonly [number, number]> = [];
  for (let k = 0; k < 10; k++) {
    const a = ((k - 0.5) / 10) * Math.PI * 2;
    const rad = 2.40 + (k % 2 === 0 ? 0.08 : -0.05);
    sandPts.push([Math.sin(a) * rad, Math.cos(a) * rad]);
  }
  b.addExtrudedPolygon(
    sandPts,
    0.0,
    0.14,
    0.96,
    PAL.sandApron,
    PAL.sandApron,
    PAL.sandShade,
    true,
    PAL.paperWhite,
  );

  // 2. Dual-tier smoky-purple origami coastal reefs (#7C6E88)
  // Split cleanly into Left, Right, and Rear clusters so front +Z stairs are 100% clear!
  const reefLowerLeft: ReadonlyArray<readonly [number, number]> = [
    [-2.16, 0.72],
    [-1.44, 1.62],
    [-0.64, 1.54],
    [-0.62, 0.42],
    [-1.08, -0.78],
    [-2.14, -0.52],
  ];
  const reefLowerRight: ReadonlyArray<readonly [number, number]> = [
    [0.62, 0.42],
    [0.64, 1.54],
    [1.46, 1.60],
    [2.16, 0.70],
    [2.12, -0.54],
    [1.08, -0.78],
  ];
  const reefLowerBack: ReadonlyArray<readonly [number, number]> = [
    [-1.78, -0.46],
    [1.78, -0.46],
    [1.96, -1.42],
    [0.76, -2.14],
    [-0.78, -2.14],
    [-1.96, -1.40],
  ];
  b.addExtrudedPolygon(reefLowerLeft, 0.14, 0.52, 0.91, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);
  b.addExtrudedPolygon(reefLowerRight, 0.14, 0.52, 0.91, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);
  b.addExtrudedPolygon(reefLowerBack, 0.14, 0.52, 0.91, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);

  const upperLeftReef: ReadonlyArray<readonly [number, number]> = [
    [-1.88, 0.54],
    [-1.28, 1.32],
    [-0.66, 1.24],
    [-0.72, -0.48],
    [-1.84, -0.34],
  ];
  const upperRightReef: ReadonlyArray<readonly [number, number]> = [
    [0.72, -0.48],
    [0.66, 1.24],
    [1.28, 1.32],
    [1.88, 0.52],
    [1.84, -0.34],
  ];
  const upperBackReef: ReadonlyArray<readonly [number, number]> = [
    [-1.52, -0.44],
    [1.52, -0.44],
    [1.62, -1.26],
    [0.62, -1.84],
    [-0.62, -1.84],
    [-1.62, -1.26],
  ];
  b.addExtrudedPolygon(upperLeftReef, 0.52, 0.80, 0.92, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);
  b.addExtrudedPolygon(upperRightReef, 0.52, 0.80, 0.92, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);
  b.addExtrudedPolygon(upperBackReef, 0.52, 0.80, 0.92, PAL.reefLight, PAL.reefLight, PAL.reefShade, false);

  // Green grass slope terraces (#6FA86E) & white origami paper flowers (#FAF6EE)
  const grassLeft: ReadonlyArray<readonly [number, number]> = [
    [-1.70, 0.44],
    [-1.18, 1.18],
    [-0.68, 1.10],
    [-0.74, -0.46],
    [-1.66, -0.26],
  ];
  const grassRight: ReadonlyArray<readonly [number, number]> = [
    [0.74, -0.46],
    [0.68, 1.10],
    [1.18, 1.18],
    [1.70, 0.44],
    [1.66, -0.26],
  ];
  const grassBack: ReadonlyArray<readonly [number, number]> = [
    [-1.38, -0.50],
    [1.38, -0.50],
    [1.42, -1.18],
    [0.54, -1.66],
    [-0.54, -1.66],
    [-1.42, -1.18],
  ];
  b.addExtrudedPolygon(grassLeft, 0.80, 0.94, 0.93, PAL.grass, PAL.grass, PAL.grassShade, false, PAL.paperWhite);
  b.addExtrudedPolygon(grassRight, 0.80, 0.94, 0.93, PAL.grass, PAL.grass, PAL.grassShade, false, PAL.paperWhite);
  b.addExtrudedPolygon(grassBack, 0.80, 0.94, 0.93, PAL.grass, PAL.grass, PAL.grassShade, false, PAL.paperWhite);

  const flowerSpots: ReadonlyArray<readonly [number, number, number, number]> = [
    [-1.02, 0.95, 0.96, 1.15],
    [-1.38, 0.95, 0.34, 0.95],
    [1.04, 0.95, 0.94, 1.15],
    [1.36, 0.95, 0.28, 0.95],
    [-0.92, 0.95, -1.32, 1.05],
    [0.94, 0.95, -1.28, 1.05],
  ];
  for (let fi = 0; fi < flowerSpots.length; fi++) {
    const [fx, fy, fz, fsc] = flowerSpots[fi];
    b.addOrigamiFlower(fx, fy, fz, fsc, PAL.paperWhite, PAL.gold);
    b.addTetraBlade(fx + 0.12, fy - 0.01, fz - 0.06, 0.068, 0.22, fi * 1.3, 0.14, PAL.grass);
    b.addTetraBlade(fx - 0.11, fy - 0.01, fz + 0.05, 0.058, 0.18, fi * 1.3 + 2.0, -0.16, PAL.grassShade);
  }

  // 3. Decagonal warm-sandstone plinth (#DFC9A3, y = 0.88..1.38 m)
  // Annular top (R = 1.15 -> 0.96) so zero buried coplanar cap under tower!
  const plinthBot = b.ringVerts(10, 1.30, 0.88);
  const plinthTop = b.ringVerts(10, 1.15, 1.38);
  const plinthRimCrest = b.ringVerts(10, 1.16, 1.396);
  const plinthRimInner = b.ringVerts(10, 1.105, 1.38);
  const towerBaseRing = b.ringVerts(10, TOWER_R0, TOWER_Y0);
  b.connectRings(plinthBot, plinthTop, 0.18, PAL.plinth, PAL.plinthShade);
  b.connectRings(plinthTop, plinthRimCrest, 0.3, PAL.paperWhite);
  b.connectAnnulus(plinthRimCrest, plinthRimInner, 1, PAL.paperWhite);
  b.connectAnnulus(plinthRimInner, towerBaseRing, 1, PAL.plinth);

  // 4. Front 4-step #FAF6EE staircase (z = 2.18 -> 1.12 m, y = 0.14 -> 1.38 m) & sandstone cheek walls
  const stepZ0 = 1.12;
  const stepDepth = 0.265;
  const stepRise = (1.38 - 0.14) / 4;
  for (let s = 0; s < 4; s++) {
    const yTop = 1.38 - s * stepRise;
    const zCenter = stepZ0 + (s + 0.5) * stepDepth;
    const h = yTop - 0.14;
    stairB.addBox(0, 0.14 + h * 0.5, zCenter, 0.86, h, stepDepth + 0.01, [1, 1, 1], [0.95, 0.93, 0.89], [0.90, 0.88, 0.84], 0, 0, 0, false, true);
    for (const side of [-1, 1] as const) {
      const chH = h + 0.09;
      b.addBox(side * 0.485, 0.14 + chH * 0.5, zCenter, 0.11, chH, stepDepth + 0.012, PAL.paperWhite, PAL.plinth, PAL.plinthShade, 0, 0, 0, false, true);
    }
  }
  stairB.addBox(0, 1.392, 1.02, 0.86, 0.024, 0.22, [1, 1, 1], [0.95, 0.93, 0.89], [0.90, 0.88, 0.84], 0, 0, 0, false, true);

  // 5. Continuous Single-Skin Decagonal Tower Shaft + Flared Gallery Corbel + Annular Gallery Deck
  // ZERO internal coplanar cap between upper tower top and gallery overhang bottom!
  const shaftBot = towerBaseRing;
  const shaftTop = b.ringVerts(10, TOWER_R1, TOWER_Y1);
  b.connectRings(shaftBot, shaftTop, 0.09, PAL.towerLight, PAL.towerShade);

  // Horizontal collar/waist hoop bands strictly bounding the 3 clear window zones
  const bands: ReadonlyArray<readonly [number, number]> = [
    [1.38, 1.46],
    [2.34, 2.42],
    [3.26, 3.34],
  ];
  for (const [by0, by1] of bands) {
    const r0In = towerRadiusAt(by0) - 0.005;
    const r0Out = towerRadiusAt(by0) + 0.028;
    const r1Out = towerRadiusAt(by1) + 0.028;
    const r1In = towerRadiusAt(by1) - 0.005;
    const ring0In = b.ringVerts(10, r0In, by0);
    const ring0Out = b.ringVerts(10, r0Out, by0);
    const ring1Out = b.ringVerts(10, r1Out, by1);
    const ring1In = b.ringVerts(10, r1In, by1);
    b.connectAnnulus(ring0Out, ring0In, -1, PAL.plinthShade);
    b.connectRings(ring0Out, ring1Out, 0.08, PAL.plinth, PAL.plinthShade);
    b.connectAnnulus(ring1Out, ring1In, 1, PAL.paperWhite);
  }

  // 10 vertical #FAF6EE origami corner crease ribs, segmented cleanly between horizontal bands
  const ribSpans: ReadonlyArray<readonly [number, number]> = [
    [1.462, 2.338],
    [2.422, 3.258],
    [3.342, 4.098],
  ];
  for (let k = 0; k < 10; k++) {
    const th = ((k - 0.5) / 10) * Math.PI * 2;
    for (const [ry0, ry1] of ribSpans) {
      b.addCornerRidgeRib(th, ry0, towerRadiusAt(ry0), ry1, towerRadiusAt(ry1), 0.020, 0.018, PAL.paperWhite);
    }
  }

  // Front sandstone archway door on Face 0 (y = 1.38..2.13 m -> 21.0 cm clear below Band 1!)
  addSlopedArchPortal(b, glowB, 0, 1.38, 0.45, 0.21, 0.075, 0.052, true);

  // 5 sloped recessed sandstone arch windows strictly inside clear zones (>= 12.5 cm net clearance!)
  for (const w of ARCH_WINDOWS) {
    addSlopedArchPortal(b, glowB, w.faceIndex, w.yBottom, w.rectH, w.halfW, w.frameW, 0.036, false);
  }

  // Flared Gallery Corbel Overhang -> Fascia -> Annular Gallery Floor -> Lantern Wainscot (single-skin, zero internal cap!)
  const corbelMid = b.ringVerts(10, 0.90, 4.22);
  const corbelOut = b.ringVerts(10, 1.04, 4.32);
  const deckRim = b.ringVerts(10, 1.05, 4.44);
  const deckCutCrest = b.ringVerts(10, 1.06, 4.458);
  const deckFloorOuter = b.ringVerts(10, 1.00, 4.44);
  const lanternBaseDec = b.ringVerts(10, 0.60, 4.44);

  b.connectRings(shaftTop, corbelMid, -0.65, PAL.plinthShade, PAL.towerShade);
  b.connectRings(corbelMid, corbelOut, -0.65, PAL.plinth, PAL.plinthShade);
  b.connectRings(corbelOut, deckRim, 0.08, PAL.plinth, PAL.plinthShade);
  b.connectRings(deckRim, deckCutCrest, 0.2, PAL.paperWhite);
  b.connectAnnulus(deckCutCrest, deckFloorOuter, 1, PAL.paperWhite);
  b.connectAnnulus(deckFloorOuter, lanternBaseDec, 1, PAL.towerShade);

  // 6. Upper decagonal observation gallery posts & dual railings (#7B6858 / #FAF6EE)
  const postRadius = 0.965;
  const railTopPts: V3[] = [];
  const railMidPts: V3[] = [];
  for (let k = 0; k < 10; k++) {
    const th = ((k - 0.5) / 10) * Math.PI * 2;
    const px = Math.sin(th) * postRadius;
    const pz = Math.cos(th) * postRadius;
    b.addBox(px, 4.44 + 0.20, pz, 0.056, 0.40, 0.056, PAL.paperWhite, PAL.railBrown, PAL.railShade, 0, th, 0, false, true);
    railTopPts.push([px, 4.77, pz]);
    railMidPts.push([px, 4.61, pz]);
  }
  for (let k = 0; k < 10; k++) {
    const kn = (k + 1) % 10;
    b.addBarBetween(railTopPts[k], railTopPts[kn], 0.038, 0.034, PAL.paperWhite, false);
    b.addBarBetween(railMidPts[k], railMidPts[kn], 0.032, 0.028, PAL.railBrown, false);
  }

  // 7. Lantern room wainscot & 8-pillar openwork lantern cage + polyhedral lens pedestal
  const wainscotTopDec = b.ringVerts(10, 0.58, 4.70);
  b.connectRings(lanternBaseDec, wainscotTopDec, 0.08, PAL.plinth, PAL.plinthShade);
  b.capRing(wainscotTopDec, 4.70, 1, PAL.paperWhite);

  const pedBot = b.ringVerts(8, 0.30, 4.70);
  const pedTop = b.ringVerts(8, 0.23, 4.82);
  b.connectRings(pedBot, pedTop, 0.2, PAL.pedestalWood, PAL.railBrown);
  b.capRing(pedTop, 4.82, 1, PAL.gold);

  // 8 openwork lantern pillars with crisp #FAF6EE outer face + mid astragal ring
  const lanternAstragal: V3[] = [];
  for (let k = 0; k < 8; k++) {
    const th = ((k + 0.5) / 8) * Math.PI * 2;
    const lx = Math.sin(th) * 0.515;
    const lz = Math.cos(th) * 0.515;
    b.addBox(lx, 5.11, lz, 0.052, 0.82, 0.056, PAL.railBrown, PAL.paperWhite, PAL.railBrown, 0, th, 0, false, true);
    lanternAstragal.push([lx, 5.10, lz]);
  }
  for (let k = 0; k < 8; k++) {
    const kn = (k + 1) % 8;
    b.addBarBetween(lanternAstragal[k], lanternAstragal[kn], 0.026, 0.024, PAL.railBrown, false);
  }

  const glowFloorOut = glowB.ringVerts(8, 0.45, 4.712);
  const glowFloorIn = glowB.ringVerts(8, 0.29, 4.712);
  glowB.connectAnnulus(glowFloorOut, glowFloorIn, 1, [1, 1, 1]);

  // 8. Warm brick-red neighboring-shade origami spire roof (#A65A4A / #8B5148 — zero dead-black facets!)
  const roofSoffitIn = b.ringVerts(8, 0.48, 5.52);
  const roofEaveBot = b.ringVerts(8, 0.75, 5.52);
  const roofEaveCut = b.ringVerts(8, 0.765, 5.56);
  const roofEaveTop = b.ringVerts(8, 0.74, 5.60);
  const roofMidBreak = b.ringVerts(8, 0.43, 5.90);
  const roofApexRing = b.ringVerts(8, 0.055, 6.27);

  b.capRing(roofSoffitIn, 5.52, -1, PAL.towerLight);
  b.connectAnnulus(roofEaveBot, roofSoffitIn, -1, PAL.roofBrickB);
  b.connectRings(roofEaveBot, roofEaveCut, 0.1, PAL.paperWhite);
  b.connectRings(roofEaveCut, roofEaveTop, 0.3, PAL.paperWhite);
  b.connectRings(roofEaveTop, roofMidBreak, 0.58, PAL.roofBrickA, PAL.roofBrickB);
  b.connectRings(roofMidBreak, roofApexRing, 0.65, PAL.roofBrickA, PAL.roofBrickB);

  const finialMid = b.ringVerts(6, 0.095, 6.33);
  const finialTop = b.ringVerts(6, 0.032, 6.40);
  b.connectRings(b.ringVerts(6, 0.055, 6.27), finialMid, 0.2, PAL.gold);
  b.connectRings(finialMid, finialTop, 0.4, PAL.gold);
  const poleBot = b.ringVerts(6, 0.026, 6.39);
  const poleTop = b.ringVerts(6, 0.020, 6.78);
  b.connectRings(poleBot, poleTop, 0.05, PAL.railBrown);
  b.capRing(poleTop, 6.78, 1, PAL.gold);

  // 9. Polyhedral Fresnel lens core geometry (8-sided multi-tier faceted crystal jewel)
  const lensB = new MeshBuilder();
  const l0 = lensB.ringVerts(8, 0.21, 4.82);
  const l1 = lensB.ringVerts(8, 0.33, 4.98);
  const l2 = lensB.ringVerts(8, 0.36, 5.11);
  const l3 = lensB.ringVerts(8, 0.33, 5.24);
  const l4 = lensB.ringVerts(8, 0.16, 5.42);
  lensB.connectRings(l0, l1, -0.35, [1, 1, 1], [0.93, 0.93, 0.93]);
  lensB.connectRings(l1, l2, 0.05, [1, 1, 1], [0.95, 0.95, 0.95]);
  lensB.connectRings(l2, l3, 0.05, [1, 1, 1], [0.95, 0.95, 0.95]);
  lensB.connectRings(l3, l4, 0.45, [1, 1, 1], [0.93, 0.93, 0.93]);
  lensB.capRing(l4, 5.44, 1, [1, 1, 1]);
  lensB.capRing(l0, 4.82, -1, [0.9, 0.9, 0.9]);

  return {
    staticGeo: b.build(),
    windowGlowGeo: glowB.build(),
    stairGeo: stairB.build(),
    lensGeo: lensB.build(),
  };
}

interface TopFlagRig {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  updateDeform(litLevel: number, elapsed: number): void;
}

function createTopFlagRig(material: THREE.Material): TopFlagRig {
  const b = new MeshBuilder();
  const halfZ = 0.0022;

  const pts2D: ReadonlyArray<readonly [number, number]> = [
    [0.0, 0.125],
    [0.0, 0.0],
    [0.0, -0.125],
    [0.055, 0.123],
    [0.055, 0.0],
    [0.055, -0.123],
    [0.20, 0.118],
    [0.20, 0.0],
    [0.20, -0.118],
    [0.35, 0.112],
    [0.35, 0.054],
    [0.35, 0.0],
    [0.35, -0.054],
    [0.35, -0.112],
    [0.53, 0.106],
    [0.57, 0.0],
    [0.53, -0.106],
  ];

  // Topologically complete 3-pronged swallowtail triangulation (includes all base-connecting triangles, zero >< holes!)
  const tris2D: ReadonlyArray<readonly [number, number, number, boolean]> = [
    [0, 3, 4, true],
    [0, 4, 1, true],
    [1, 4, 5, true],
    [1, 5, 2, true],
    [3, 6, 7, false],
    [3, 7, 4, false],
    [4, 7, 8, false],
    [4, 8, 5, false],
    [6, 9, 10, false],
    [6, 10, 7, false],
    [7, 10, 11, false],
    [7, 11, 12, false],
    [7, 12, 8, false],
    [8, 12, 13, false],
    [9, 14, 10, false],
    [10, 15, 11, false],
    [11, 15, 12, false],
    [12, 16, 13, false],
  ];

  for (const sign of [1, -1] as const) {
    const zOff = sign * halfZ;
    const nDir: V3 = [0, 0, sign];
    for (const [ia, ib, ic, isTrim] of tris2D) {
      const pa: V3 = [pts2D[ia][0], pts2D[ia][1], zOff];
      const pb: V3 = [pts2D[ib][0], pts2D[ib][1], zOff];
      const pc: V3 = [pts2D[ic][0], pts2D[ic][1], zOff];
      b.triOut(pa, pb, pc, nDir, isTrim ? PAL.paperWhite : PAL.flagRed);
    }
  }

  const perimeter: ReadonlyArray<number> = [0, 3, 6, 9, 14, 10, 15, 12, 16, 13, 8, 5, 2, 1];
  for (let i = 0; i < perimeter.length; i++) {
    const i0 = perimeter[i];
    const i1 = perimeter[(i + 1) % perimeter.length];
    const [x0, y0] = pts2D[i0];
    const [x1, y1] = pts2D[i1];
    const outDir: V3 = [-(y1 - y0), x1 - x0, 0];
    const isTrimEdge = x0 <= 0.056 && x1 <= 0.056;
    b.quadOut(
      [x0, y0, halfZ],
      [x1, y1, halfZ],
      [x1, y1, -halfZ],
      [x0, y0, -halfZ],
      outDir,
      isTrimEdge ? PAL.paperWhite : PAL.flagRed,
    );
  }

  const geometry = b.build();
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const baseLocal = new Float32Array(posAttr.array.length);
  baseLocal.set(posAttr.array as ArrayLike<number>);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(0, 6.60, 0);
  mesh.rotation.y = -0.25;

  const updateDeform = (litLevel: number, elapsed: number): void => {
    const arr = posAttr.array as Float32Array;
    const droop = THREE.MathUtils.lerp(0.14, 0.012, litLevel);
    const waveAmp = THREE.MathUtils.lerp(0.014, 0.045, litLevel);
    const waveSpeed = THREE.MathUtils.lerp(1.5, 4.8, litLevel);

    for (let i = 0; i < baseLocal.length; i += 3) {
      const bu = baseLocal[i];
      const bv = baseLocal[i + 1];
      const bz = baseLocal[i + 2];
      const uNorm = Math.max(0, bu) / 0.57;

      arr[i] = bu * THREE.MathUtils.lerp(0.92, 1.0, litLevel);
      arr[i + 1] =
        bv - droop * uNorm * uNorm + Math.cos(elapsed * (waveSpeed * 0.7) - uNorm * 3.6) * 0.012 * uNorm;
      arr[i + 2] = bz + Math.sin(elapsed * waveSpeed - uNorm * 4.8) * waveAmp * uNorm * uNorm;
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  return { mesh, geometry, updateDeform };
}

function buildDualBeamConesGeometry(
  xStart: number,
  xEnd: number,
  rStart: number,
  rEnd: number,
  tiltDownY: number,
  sides: number,
  rgb: RGB,
): THREE.BufferGeometry {
  const b = new MeshBuilder();
  for (const sign of [-1, 1] as const) {
    const innerRing: V3[] = [];
    const outerRing: V3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + Math.PI / sides;
      const cy = Math.sin(a);
      const cz = Math.cos(a);
      innerRing.push([sign * xStart, cy * rStart, cz * rStart]);
      outerRing.push([sign * xEnd, tiltDownY + cy * rEnd, cz * rEnd]);
    }
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      const am = ((k + 0.5) / sides) * Math.PI * 2 + Math.PI / sides;
      const outDir: V3 = [sign * 0.25, Math.sin(am), Math.cos(am)];
      b.quadOut(innerRing[k], innerRing[kn], outerRing[kn], outerRing[k], outDir, rgb);
    }
  }
  return b.build();
}

export function createEnvironmentAsset(): LighthouseLightingAsset {
  const root = new THREE.Group();
  root.name = 'A092_E28_LighthouseLighting';

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const { staticGeo, windowGlowGeo, stairGeo, lensGeo } = buildStaticAndGlowGeometries();
  ownedGeometries.push(staticGeo, windowGlowGeo, stairGeo, lensGeo);

  const staticMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    flatShading: true,
    roughness: 0.85,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(staticMat);

  const staticMesh = new THREE.Mesh(staticGeo, staticMat);
  staticMesh.name = 'LighthouseIslandStatic';
  root.add(staticMesh);

  const stairMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#FAF6EE'),
    vertexColors: true,
    emissive: new THREE.Color('#FFCA69'),
    emissiveIntensity: 0.0,
    flatShading: true,
    roughness: 0.80,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(stairMat);
  const stairMesh = new THREE.Mesh(stairGeo, stairMat);
  stairMesh.name = 'FrontTowerStaircase';
  root.add(stairMesh);

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5B7073'),
    vertexColors: true,
    emissive: new THREE.Color('#FFCA69'),
    emissiveIntensity: 0.0,
    flatShading: true,
    roughness: 0.52,
    metalness: 0.05,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(windowGlowMat);
  const windowGlowMesh = new THREE.Mesh(windowGlowGeo, windowGlowMat);
  windowGlowMesh.name = 'RecessedArchWindowsAndDoorGlow';
  root.add(windowGlowMesh);

  const lensMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#5B7073'),
    vertexColors: true,
    emissive: new THREE.Color('#FFE59E'),
    emissiveIntensity: 0.0,
    flatShading: true,
    roughness: 0.32,
    metalness: 0.08,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(lensMat);
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.name = 'PolyhedralFresnelLens';
  root.add(lensMesh);

  const flagRig = createTopFlagRig(staticMat);
  ownedGeometries.push(flagRig.geometry);
  flagRig.mesh.name = 'SwallowtailTopFlag';
  root.add(flagRig.mesh);

  const beamPivot = new THREE.Group();
  beamPivot.name = 'RotatingBeaconBeams';
  beamPivot.position.set(0, 5.11, 0);
  root.add(beamPivot);

  const outerBeamGeo = buildDualBeamConesGeometry(
    0.36,
    2.62,
    0.30,
    0.92,
    -0.16,
    8,
    hexRgb('#FFE3A9'),
  );
  const outerBeamMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#FFE3A9'),
    emissiveIntensity: 0.95,
    flatShading: true,
    roughness: 0.4,
    metalness: 0.0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  ownedGeometries.push(outerBeamGeo);
  ownedMaterials.push(outerBeamMat);
  const outerBeamMesh = new THREE.Mesh(outerBeamGeo, outerBeamMat);
  outerBeamMesh.name = 'OuterOrigamiBeamCones';
  beamPivot.add(outerBeamMesh);

  const innerBeamGeo = buildDualBeamConesGeometry(
    0.30,
    2.05,
    0.18,
    0.48,
    -0.11,
    8,
    hexRgb('#FFF8DC'),
  );
  const innerBeamMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#FFE59E'),
    emissiveIntensity: 1.15,
    flatShading: true,
    roughness: 0.3,
    metalness: 0.0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  ownedGeometries.push(innerBeamGeo);
  ownedMaterials.push(innerBeamMat);
  const innerBeamMesh = new THREE.Mesh(innerBeamGeo, innerBeamMat);
  innerBeamMesh.name = 'InnerCoreBeamCones';
  beamPivot.add(innerBeamMesh);

  const colUnlitPane = new THREE.Color('#5B7073');
  const colLitWindow = new THREE.Color('#FFE59E');
  const colLitLens = new THREE.Color('#FFF8DC');
  const colStairUnlit = new THREE.Color('#FAF6EE');
  const colStairLit = new THREE.Color('#FFE8B6');

  let currentState: LighthouseState = 'unlit';
  let currentBlend = 1;
  let litLevel = 0;
  let simTime = 0;
  let disposed = false;

  const applyVisualState = (t: number): void => {
    const pulse = 1.0 + Math.sin(t * 2.6) * 0.04 * litLevel;

    lensMat.color.copy(colUnlitPane).lerp(colLitLens, litLevel);
    lensMat.emissiveIntensity = 1.48 * litLevel * pulse;
    lensMesh.rotation.y = t * 0.62 * litLevel;

    windowGlowMat.color.copy(colUnlitPane).lerp(colLitWindow, litLevel);
    windowGlowMat.emissiveIntensity = 1.16 * litLevel * pulse;

    stairMat.color.copy(colStairUnlit).lerp(colStairLit, litLevel);
    stairMat.emissiveIntensity = 0.30 * litLevel;

    const showBeams = litLevel > 0.015;
    beamPivot.visible = showBeams;
    outerBeamMesh.visible = showBeams;
    innerBeamMesh.visible = showBeams;
    outerBeamMat.opacity = 0.34 * litLevel;
    innerBeamMat.opacity = 0.44 * litLevel;
    beamPivot.rotation.y = -0.36 + t * 0.58;

    flagRig.updateDeform(litLevel, t);
  };

  applyVisualState(0);

  return {
    id: 'A092',
    root,
    states: LIGHTHOUSE_STATES,

    getState(): LighthouseState {
      return currentState;
    },

    setState(state: LighthouseState, blend = 1): void {
      if (disposed) return;
      const validState: LighthouseState = state === 'lit' ? 'lit' : 'unlit';
      currentState = validState;
      currentBlend = clamp01(blend);
      litLevel = validState === 'lit' ? currentBlend : 1 - currentBlend;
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

    getNavigationMeta(): LighthouseNavigationMeta {
      return {
        assetId: 'A092',
        code: 'E28',
        state: currentState,
        blend: currentBlend,
        litLevel: Number(litLevel.toFixed(3)),
        colliders: [
          {
            id: 'reef-left',
            kind: 'box',
            center: [-1.36, 0.54, 0.36],
            size: [1.46, 0.82, 2.36],
            solid: true,
          },
          {
            id: 'reef-right',
            kind: 'box',
            center: [1.36, 0.54, 0.36],
            size: [1.46, 0.82, 2.36],
            solid: true,
          },
          {
            id: 'reef-back',
            kind: 'box',
            center: [0.0, 0.54, -1.32],
            size: [3.62, 0.82, 1.66],
            solid: true,
          },
          {
            id: 'lighthouse-tower-shaft',
            kind: 'cylinder',
            center: [0, 3.45, 0],
            radius: 0.96,
            height: 5.14,
            solid: true,
          },
        ],
        walkableSurfaces: [
          {
            id: 'front-shore-sand-apron',
            material: 'sand',
            yMin: 0.12,
            yMax: 0.16,
            polygonXZ: [
              [-0.64, 1.96],
              [0.64, 1.96],
              [0.72, 2.36],
              [-0.72, 2.36],
            ],
          },
          {
            id: 'front-tower-staircase',
            material: 'stone',
            yMin: 0.14,
            yMax: 1.40,
            polygonXZ: [
              [-0.43, 0.96],
              [0.43, 0.96],
              [0.43, 2.18],
              [-0.43, 2.18],
            ],
          },
        ],
        anchors: [
          {
            id: 'stair-foot-entry',
            position: [0, 0.14, 2.24],
            forward: [0, 0, -1],
          },
          {
            id: 'tower-arch-doorway',
            position: [0, 1.40, 1.02],
            forward: [0, 0, 1],
          },
          {
            id: 'gallery-lookout-front',
            position: [0, 4.45, 0.86],
            forward: [0, 0, 1],
          },
          {
            id: 'beacon-lens-center',
            position: [0, 5.11, 0],
            forward: [1, 0, 0],
          },
          {
            id: 'spire-pennant-top',
            position: [0, 6.60, 0],
            forward: [0.969, 0, 0.247],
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
      root.clear();
    },
  };
}
