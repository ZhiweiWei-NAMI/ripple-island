import * as THREE from 'three';

export const ENDING_PROPS_STATES = [
  'bottle-and-blank-boat',
  'postcard-moss-hopper',
  'finale-fireworks',
] as const;
export type EndingPropsState = (typeof ENDING_PROPS_STATES)[number];

export interface BoxColliderMeta {
  readonly id: string;
  readonly kind: 'box';
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly solid: boolean;
}

export interface WalkableSurfaceMeta {
  readonly id: string;
  readonly material: 'wood';
  readonly yMin: number;
  readonly yMax: number;
  readonly polygonXZ: ReadonlyArray<readonly [number, number]>;
}

export interface AnchorMeta {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly forward: readonly [number, number, number];
}

export interface EndingPaperPropsNavigationMeta {
  readonly assetId: 'A094';
  readonly code: 'E30';
  readonly state: EndingPropsState;
  readonly blend: number;
  readonly colliders: ReadonlyArray<BoxColliderMeta>;
  readonly walkableSurfaces: ReadonlyArray<WalkableSurfaceMeta>;
  readonly anchors: ReadonlyArray<AnchorMeta>;
}

export interface EndingPaperPropsAsset {
  readonly id: 'A094';
  readonly root: THREE.Group;
  readonly bottleGroup: THREE.Group;
  readonly postcardGroup: THREE.Group;
  readonly fireworksGroup: THREE.Group;
  readonly states: readonly EndingPropsState[];
  getState(): EndingPropsState;
  setState(state: EndingPropsState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): EndingPaperPropsNavigationMeta;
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
  readonly pos: number[] = [];
  readonly col: number[] = [];

  get vertCount(): number {
    return this.pos.length / 3;
  }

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

  addTetra(v0: V3, v1: V3, v2: V3, v3: V3, rgbA: RGB, rgbB?: RGB): void {
    const bCol = rgbB ?? rgbA;
    const cx = (v0[0] + v1[0] + v2[0] + v3[0]) * 0.25;
    const cy = (v0[1] + v1[1] + v2[1] + v3[1]) * 0.25;
    const cz = (v0[2] + v1[2] + v2[2] + v3[2]) * 0.25;
    const out = (a: V3, b: V3, c: V3): V3 => [
      (a[0] + b[0] + c[0]) / 3 - cx,
      (a[1] + b[1] + c[1]) / 3 - cy,
      (a[2] + b[2] + c[2]) / 3 - cz,
    ];
    this.triOut(v0, v1, v2, out(v0, v1, v2), rgbA);
    this.triOut(v0, v2, v3, out(v0, v2, v3), bCol);
    this.triOut(v0, v3, v1, out(v0, v3, v1), rgbA);
    this.triOut(v1, v3, v2, out(v1, v3, v2), bCol);
  }

  addBipyramid(apexA: V3, apexB: V3, e0: V3, e1: V3, e2: V3, rgbA: RGB, rgbB: RGB, rgbTip?: RGB): void {
    const tip = rgbTip ?? rgbA;
    const cx = (apexA[0] + apexB[0] + e0[0] + e1[0] + e2[0]) * 0.2;
    const cy = (apexA[1] + apexB[1] + e0[1] + e1[1] + e2[1]) * 0.2;
    const cz = (apexA[2] + apexB[2] + e0[2] + e1[2] + e2[2]) * 0.2;
    const out = (a: V3, b: V3, c: V3): V3 => [
      (a[0] + b[0] + c[0]) / 3 - cx,
      (a[1] + b[1] + c[1]) / 3 - cy,
      (a[2] + b[2] + c[2]) / 3 - cz,
    ];
    this.triOut(e0, e1, apexA, out(e0, e1, apexA), rgbA);
    this.triOut(e1, e2, apexA, out(e1, e2, apexA), tip);
    this.triOut(e2, e0, apexA, out(e2, e0, apexA), rgbA);
    this.triOut(e0, apexB, e1, out(e0, apexB, e1), rgbB);
    this.triOut(e1, apexB, e2, out(e1, apexB, e2), tip);
    this.triOut(e2, apexB, e0, out(e2, apexB, e0), rgbB);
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
    this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, -hy, -hz), p(-hx, -hy, -hz), dir(0, -1, 0), sideRgb);
    this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz), dir(0, 0, 1), frontRgb);
    this.quadOut(p(hx, -hy, -hz), p(-hx, -hy, -hz), p(-hx, hy, -hz), p(hx, hy, -hz), dir(0, 0, -1), sideRgb);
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
  ): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), q, new THREE.Vector3(1, 1, 1));
    const fCol = frontRgb ?? topRgb;
    const sCol = sideRgb ?? fCol;
    this.addBoxMatrix(sx, sy, sz, m, q, topRgb, fCol, sCol);
  }

  // Closed 8-triangle 3-sided triangular prism between two parallel triangular end caps
  addTriPrism(a0: V3, a1: V3, a2: V3, b0: V3, b1: V3, b2: V3, rgbTop: RGB, rgbSide: RGB): void {
    const cx = (a0[0] + a1[0] + a2[0] + b0[0] + b1[0] + b2[0]) / 6;
    const cy = (a0[1] + a1[1] + a2[1] + b0[1] + b1[1] + b2[1]) / 6;
    const cz = (a0[2] + a1[2] + a2[2] + b0[2] + b1[2] + b2[2]) / 6;
    const out = (p0: V3, p1: V3, p2: V3): V3 => [
      (p0[0] + p1[0] + p2[0]) / 3 - cx,
      (p0[1] + p1[1] + p2[1]) / 3 - cy,
      (p0[2] + p1[2] + p2[2]) / 3 - cz,
    ];
    this.triOut(a0, a1, a2, out(a0, a1, a2), rgbSide);
    this.triOut(b0, b2, b1, out(b0, b2, b1), rgbSide);
    this.quadOut(a0, a1, b1, b0, out(a0, a1, b1), rgbSide);
    this.quadOut(a1, a2, b2, b1, out(a1, a2, b2), rgbTop);
    this.quadOut(a2, a0, b0, b2, out(a2, a0, b0), rgbTop);
  }

  addRidgeBarMatrix(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    zBase: number,
    zPeak: number,
    m: THREE.Matrix4,
    rgbTop: RGB,
    rgbSide: RGB,
  ): void {
    const p = (x: number, y: number, z: number): V3 => xform([x, y, z], m);
    const b00 = p(x0, y0, zBase);
    const b10 = p(x1, y0, zBase);
    const b11 = p(x1, y1, zBase);
    const b01 = p(x0, y1, zBase);
    const cx = 0.5 * (x0 + x1);
    const cy = 0.5 * (y0 + y1);
    const isHoriz = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    const r0 = isHoriz ? p(x0 + 0.002, cy, zPeak) : p(cx, y0 + 0.002, zPeak);
    const r1 = isHoriz ? p(x1 - 0.002, cy, zPeak) : p(cx, y1 - 0.002, zPeak);

    const mid = p(cx, cy, 0.5 * (zBase + zPeak));
    const out = (a: V3, b: V3, c: V3): V3 => [
      (a[0] + b[0] + c[0]) / 3 - mid[0],
      (a[1] + b[1] + c[1]) / 3 - mid[1],
      (a[2] + b[2] + c[2]) / 3 - mid[2],
    ];
    this.quadOut(b00, b10, b11, b01, out(b00, b10, b11), rgbSide);
    if (isHoriz) {
      this.quadOut(b00, b10, r1, r0, out(b00, b10, r1), rgbTop);
      this.quadOut(b11, b01, r0, r1, out(b11, b01, r0), rgbSide);
      this.triOut(b01, b00, r0, out(b01, b00, r0), rgbTop);
      this.triOut(b10, b11, r1, out(b10, b11, r1), rgbTop);
    } else {
      this.quadOut(b10, b11, r1, r0, out(b10, b11, r1), rgbTop);
      this.quadOut(b01, b00, r0, r1, out(b01, b00, r0), rgbSide);
      this.triOut(b00, b10, r0, out(b00, b10, r0), rgbTop);
      this.triOut(b11, b01, r1, out(b11, b01, r1), rgbTop);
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
      this.quadOut(ringA[k], ringA[kn], ringB[kn], ringB[k], [mx / len, outYBias, mz / len], k % 2 === 0 ? evenRgb : alt);
    }
  }

  addStitchedTriRope(pts: ReadonlyArray<V3>, radius: number, topRgb: RGB, shadeRgb: RGB): void {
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
    const nl = pts.length - 1;
    const d1: V3 = [pts[nl][0] - pts[nl - 1][0], pts[nl][1] - pts[nl - 1][1], pts[nl][2] - pts[nl - 1][2]];
    this.triOut(rings[0][0], rings[0][1], rings[0][2], d0, shadeRgb);
    this.triOut(rings[nl][0], rings[nl][1], rings[nl][2], d1, shadeRgb);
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
  seaDeepShade: hexRgb('#215D6B'),
  seaMid: hexRgb('#58B4C4'),
  seaShallow: hexRgb('#7ECBD6'),
  paperWhite: hexRgb('#FAF6EE'),
  paperCream: hexRgb('#EFE4CE'),
  paperShade: hexRgb('#DBCDB4'),
  vellumIce: hexRgb('#D8EDF2'),
  vellumShade: hexRgb('#B9DCE5'),
  woodLight: hexRgb('#B6845B'),
  woodMid: hexRgb('#9C6C47'),
  woodDark: hexRgb('#7A543B'),
  woodDeep: hexRgb('#5F402C'),
  cork: hexRgb('#BE895B'),
  ropeHemp: hexRgb('#E7D4B2'),
  waxBrick: hexRgb('#C85A48'),
  waxShade: hexRgb('#A84637'),
  saucerGold: hexRgb('#E9C477'),
  saucerShade: hexRgb('#CFA758'),
  lemonTea: hexRgb('#F3B43E'),
  mossGreen: hexRgb('#6FA86E'),
  mossShade: hexRgb('#538754'),
  inkEye: hexRgb('#2A2B2E'),
  frameGold: hexRgb('#FFE18D'),
  frameGoldShade: hexRgb('#E6BC63'),
  lanternGold: hexRgb('#FFE49C'),
  lanternAmber: hexRgb('#FFBE6B'),
  lanternCoral: hexRgb('#FF9674'),
  petalRose: hexRgb('#E9897E'),
} as const;

const DOCK_TOP_Y = 0.244;

function addWaterPad6(
  b: MeshBuilder,
  cx: number,
  cz: number,
  rx: number,
  rz: number,
  y0: number,
  y1: number,
  topRgb: RGB,
  sideRgb: RGB,
): void {
  const n = 6;
  const bot: V3[] = [];
  const cutOut: V3[] = [];
  const topIn: V3[] = [];
  for (let i = 0; i < n; i++) {
    const th = (i / n) * Math.PI * 2 + 0.28;
    const px = cx + Math.cos(th) * rx;
    const pz = cz + Math.sin(th) * rz;
    bot.push([px, y0, pz]);
    cutOut.push([cx + (px - cx) * 0.99, y1, cz + (pz - cz) * 0.99]);
    topIn.push([cx + (px - cx) * 0.93, y1, cz + (pz - cz) * 0.93]);
  }
  b.fanCap(bot, [0, -1, 0], sideRgb);
  b.fanCap(topIn, [0, 1, 0], topRgb);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = 0.5 * (bot[i][0] + bot[j][0]) - cx;
    const mz = 0.5 * (bot[i][2] + bot[j][2]) - cz;
    b.quadOut(bot[i], bot[j], cutOut[j], cutOut[i], [mx, 0.15, mz], sideRgb);
    b.quadOut(cutOut[i], cutOut[j], topIn[j], topIn[i], [0, 1, 0], PAL.paperWhite);
  }
}

function buildDockAndTeaGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // 1. Two-tier shallow sea paper ripple tray (#2E7D8F outer y=0..0.038 + #58B4C4/#7ECBD6 inner y=0.038..0.076 + #FAF6EE foam rims)
  addWaterPad6(b, -0.14, 0.14, 1.62, 1.24, 0.0, 0.038, PAL.seaDeep, PAL.seaDeepShade);
  addWaterPad6(b, -0.18, 0.16, 1.42, 1.06, 0.038, 0.076, PAL.seaMid, PAL.seaShallow);

  // 2. Warm-wood dock corner — plank top surface strictly horizontal at y = 0.244 m!
  b.addBox(0.24, 0.1255, 0.08, 1.46, 0.161, 1.04, PAL.woodDark, PAL.woodDark, PAL.woodDeep);
  // 2 wide warm-wood planks: y = 0.206 .. 0.244 m (exact top y = 0.244 m!)
  b.addBox(0.24, 0.225, -0.19, 1.54, 0.038, 0.52, PAL.woodLight, PAL.paperWhite, PAL.woodMid);
  b.addBox(0.24, 0.225, 0.35, 1.54, 0.038, 0.52, PAL.woodMid, PAL.paperWhite, PAL.woodDark);

  // 3. Front & Back Twin Mooring Timber Bollards + 4-segment natural catenary hanging rope
  const bollardCoords: ReadonlyArray<readonly [number, number]> = [
    [-0.56, 0.44],  // front mooring post
    [-0.56, -0.34], // back mooring post
  ];
  for (const [bx, bz] of bollardCoords) {
    const r0 = b.ringVertsAt(bx, bz, 5, 0.076, 0.022);
    const r1 = b.ringVertsAt(bx, bz, 5, 0.074, 0.420);
    const r2 = b.ringVertsAt(bx, bz, 5, 0.086, 0.470);
    const r3 = b.ringVertsAt(bx, bz, 5, 0.072, 0.550);
    b.fanCap(r0, [0, -1, 0], PAL.woodDeep);
    b.connectRingsAt(bx, bz, r0, r1, 0.02, PAL.woodDark, PAL.woodDeep);
    b.connectRingsAt(bx, bz, r1, r2, 0.08, PAL.paperWhite, PAL.ropeHemp);
    b.connectRingsAt(bx, bz, r2, r3, 0.15, PAL.woodDark, PAL.woodMid);
    b.fanCap(r3, [0, 1, 0], PAL.paperWhite);
  }

  // Exact 4-segment natural catenary hanging hemp rope between front & back bollards
  const ropePts: V3[] = [];
  const zStart = -0.27;
  const zEnd = 0.37;
  for (let s = 0; s <= 4; s++) {
    const u = s / 4;
    const sag = 4 * u * (1 - u) * 0.125;
    ropePts.push([-0.56, 0.448 - sag, zStart + (zEnd - zStart) * u]);
  }
  b.addStitchedTriRope(ropePts, 0.020, PAL.paperWhite, PAL.ropeHemp);

  // 4. Honey-gold tea saucer, warm-white lemon teacup & green leaf seated flush on y = 0.244 m dock planks
  const tx = -0.22;
  const tz = 0.36;
  const sBot = b.ringVertsAt(tx, tz, 5, 0.072, DOCK_TOP_Y);
  const sTop = b.ringVertsAt(tx, tz, 5, 0.118, DOCK_TOP_Y + 0.022);
  b.fanCap(sBot, [0, -1, 0], PAL.saucerShade);
  b.connectRingsAt(tx, tz, sBot, sTop, -0.45, PAL.saucerGold, PAL.saucerShade);
  b.fanCap(sTop, [0, 1, 0], PAL.saucerGold);

  const cBot = b.ringVertsAt(tx, tz, 5, 0.056, DOCK_TOP_Y + 0.022);
  const cTop = b.ringVertsAt(tx, tz, 5, 0.074, DOCK_TOP_Y + 0.118);
  b.fanCap(cBot, [0, -1, 0], PAL.paperShade);
  b.connectRingsAt(tx, tz, cBot, cTop, -0.15, PAL.paperWhite, PAL.paperCream);
  b.fanCap(cTop, [0, 1, 0], PAL.lemonTea);

  b.addStitchedTriRope(
    [
      [tx + 0.064, DOCK_TOP_Y + 0.100, tz],
      [tx + 0.104, DOCK_TOP_Y + 0.074, tz],
      [tx + 0.058, DOCK_TOP_Y + 0.044, tz],
    ],
    0.011,
    PAL.paperWhite,
    PAL.paperCream,
  );
  b.addTetra(
    [tx - 0.032, DOCK_TOP_Y + 0.118, tz - 0.018],
    [tx + 0.032, DOCK_TOP_Y + 0.118, tz - 0.014],
    [tx + 0.004, DOCK_TOP_Y + 0.118, tz + 0.036],
    [tx, DOCK_TOP_Y + 0.128, tz + 0.002],
    PAL.paperWhite,
    PAL.saucerGold,
  );
  b.addTetra(
    [tx + 0.046, DOCK_TOP_Y + 0.022, tz + 0.045],
    [tx + 0.112, DOCK_TOP_Y + 0.034, tz + 0.062],
    [tx + 0.076, DOCK_TOP_Y + 0.024, tz + 0.095],
    [tx + 0.078, DOCK_TOP_Y + 0.040, tz + 0.068],
    PAL.mossGreen,
    PAL.mossShade,
  );

  return b.build();
}

function buildDriftBottleGeometries(): {
  vellumGeo: THREE.BufferGeometry;
  innerOpaqueGeo: THREE.BufferGeometry;
} {
  const vb = new MeshBuilder();
  const ob = new MeshBuilder();

  const makeOctRing = (z: number, r: number): V3[] => {
    const out: V3[] = [];
    for (let k = 0; k < 8; k++) {
      const th = ((k + 0.5) / 8) * Math.PI * 2;
      out.push([Math.cos(th) * r, Math.sin(th) * r, z]);
    }
    return out;
  };

  const zBase = -0.175;
  const zBody = 0.065;
  const zNeck0 = 0.125;
  const zMouth = 0.180;
  const rBody = 0.086;
  const rNeck = 0.037;

  const ringBase = makeOctRing(zBase, rBody * 0.94);
  const ringBodyA = makeOctRing(zBase + 0.020, rBody);
  const ringBodyB = makeOctRing(zBody, rBody);
  const ringMouth = makeOctRing(zMouth, rNeck);

  vb.fanCap(ringBase, [0, 0, -1], PAL.vellumShade);
  for (let k = 0; k < 8; k++) {
    const kn = (k + 1) % 8;
    const thMid = ((k + 1) / 8) * Math.PI * 2;
    const nx = Math.cos(thMid);
    const ny = Math.sin(thMid);
    const col = k % 2 === 0 ? PAL.vellumIce : PAL.vellumShade;
    vb.quadOut(ringBase[k], ringBase[kn], ringBodyA[kn], ringBodyA[k], [nx, ny, -0.4], col);
    vb.quadOut(ringBodyA[k], ringBodyA[kn], ringBodyB[kn], ringBodyB[k], [nx, ny, 0], col);
    vb.quadOut(ringBodyB[k], ringBodyB[kn], ringMouth[kn], ringMouth[k], [nx, ny, 0.38], col);
  }

  // 4 major double-sided closed 3D #FAF6EE paper crease ridge fins leaving clear viewing windows into scroll & wax seal!
  for (let k = 0; k < 4; k++) {
    const th = ((k * 2 + 0.5) / 8) * Math.PI * 2;
    const cx = Math.cos(th);
    const cy = Math.sin(th);
    const tx = -cy;
    const ty = cx;
    const rIn = rBody - 0.002;
    const rOut = rBody + 0.008;
    const hw = 0.0036;
    ob.addTetra(
      [cx * rIn - tx * hw, cy * rIn - ty * hw, zBase + 0.028],
      [cx * rIn + tx * hw, cy * rIn + ty * hw, zBase + 0.028],
      [cx * rOut, cy * rOut, 0.5 * (zBase + zBody)],
      [cx * rIn, cy * rIn, zBody - 0.008],
      PAL.paperWhite,
      PAL.paperCream,
    );
  }

  const makePentRingZ = (z: number, r: number): V3[] => {
    const out: V3[] = [];
    for (let k = 0; k < 5; k++) {
      const th = (k / 5) * Math.PI * 2;
      out.push([Math.cos(th) * r, Math.sin(th) * r, z]);
    }
    return out;
  };
  const corkIn = makePentRingZ(zNeck0 + 0.022, 0.029);
  const corkOut = makePentRingZ(zMouth + 0.036, 0.034);
  ob.fanCap(corkIn, [0, 0, -1], PAL.woodDark);
  ob.fanCap(corkOut, [0, 0, 1], PAL.cork);
  for (let k = 0; k < 5; k++) {
    const kn = (k + 1) % 5;
    const th = ((k + 0.5) / 5) * Math.PI * 2;
    ob.quadOut(corkIn[k], corkIn[kn], corkOut[kn], corkOut[k], [Math.cos(th), Math.sin(th), 0.1], PAL.cork);
  }

  // Airtight #FAF6EE rolled letter scroll inside bottle
  const scrA = makePentRingZ(-0.130, 0.036);
  const scrB = makePentRingZ(0.052, 0.036);
  ob.fanCap(scrA, [0, 0, -1], PAL.paperCream);
  ob.fanCap(scrB, [0, 0, 1], PAL.paperCream);
  for (let k = 0; k < 5; k++) {
    const kn = (k + 1) % 5;
    const th = ((k + 0.5) / 5) * Math.PI * 2;
    ob.quadOut(
      scrA[k],
      scrA[kn],
      scrB[kn],
      scrB[k],
      [Math.cos(th), Math.sin(th), 0],
      k % 2 === 0 ? PAL.paperWhite : PAL.paperCream,
    );
  }

  // Vivid #C85A48 brick-red wax seal badge on top of the scroll waist
  ob.addBipyramid(
    [0, 0.056, -0.038],
    [0, 0.018, -0.038],
    [-0.028, 0.036, -0.038],
    [0.016, 0.036, -0.012],
    [0.016, 0.036, -0.064],
    PAL.waxBrick,
    PAL.waxShade,
    PAL.waxBrick,
  );

  return {
    vellumGeo: vb.build(),
    innerOpaqueGeo: ob.build(),
  };
}

function addPostcardStandAndCard(
  cardB: MeshBuilder,
  goldB: MeshBuilder,
  worldX: number,
  worldZ: number,
  yaw: number,
  cardW: number,
  cardH: number,
  variant: 'moss-hopper' | 'blank-boat',
): void {
  const standQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0, 'XYZ'));
  const standM = new THREE.Matrix4().compose(new THREE.Vector3(worldX, DOCK_TOP_Y, worldZ), standQ, new THREE.Vector3(1, 1, 1));
  const sp = (x: number, y: number, z: number): V3 => xform([x, y, z], standM);

  // 1. Horizontal 3-sided bevel wooden base sill resting strictly at local y = 0.000 m -> world y = 0.244 m!
  const sillHW = cardW * 0.54;
  const sillH = 0.022;
  const sillHZ = 0.026;
  cardB.addTriPrism(
    sp(-sillHW, 0, sillHZ),
    sp(-sillHW, 0, -sillHZ),
    sp(-sillHW, sillH, -0.002),
    sp(sillHW, 0, sillHZ),
    sp(sillHW, 0, -sillHZ),
    sp(sillHW, sillH, -0.002),
    PAL.woodLight,
    PAL.woodDark,
  );

  // 2. Rear twin diagonal wooden support legs (3-sided timber struts with flat horizontal foot on y = 0.000 m -> zero piercing!)
  const tilt = -0.22;
  const legAttachH = cardH * 0.62;
  const legTopZBack = -0.008 + Math.sin(tilt) * legAttachH;
  const legFootZ0 = legTopZBack - 0.088;
  const legFootZ1 = legFootZ0 + 0.032;
  const legHalfW = 0.015;
  for (const lxCenter of [-cardW * 0.30, cardW * 0.30]) {
    const xL = lxCenter - legHalfW;
    const xR = lxCenter + legHalfW;
    cardB.addTriPrism(
      sp(xL, 0, legFootZ1),
      sp(xL, 0, legFootZ0),
      sp(xL, sillH + legAttachH, legTopZBack),
      sp(xR, 0, legFootZ1),
      sp(xR, 0, legFootZ0),
      sp(xR, sillH + legAttachH, legTopZBack),
      PAL.woodMid,
      PAL.woodDark,
    );
  }

  // 3. Thick #FAF6EE cardstock postcard slab resting on top of sill
  const cardThick = 0.012;
  const cardLocalQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, 0, 'XYZ'));
  const cardPivotM = new THREE.Matrix4()
    .copy(standM)
    .multiply(
      new THREE.Matrix4().compose(
        new THREE.Vector3(0, sillH + cardH * 0.5 * Math.cos(tilt) + 0.002, 0.002 + cardH * 0.5 * Math.sin(tilt)),
        cardLocalQ,
        new THREE.Vector3(1, 1, 1),
      ),
    );
  const cardWorldQ = standQ.clone().multiply(cardLocalQ);
  cardB.addBoxMatrix(cardW, cardH, cardThick, cardPivotM, cardWorldQ, PAL.paperWhite, PAL.paperWhite, PAL.paperCream);

  // 4. Warm-gold glowing border frame at z_card in [+0.0066, +0.0092] with exact 2.0 mm (0.002 m) corner gaps!
  const hw = cardW * 0.5 - 0.014;
  const hh = cardH * 0.5 - 0.014;
  const bw = 0.010;
  const cornerGap = 0.002;
  const zFrameBase = 0.0066;
  const zFramePeak = 0.0092;

  const hSpan = hw - bw - cornerGap;
  goldB.addRidgeBarMatrix(-hSpan, hSpan, hh - bw, hh, zFrameBase, zFramePeak, cardPivotM, PAL.frameGold, PAL.frameGoldShade);
  goldB.addRidgeBarMatrix(-hSpan, hSpan, -hh, -hh + bw, zFrameBase, zFramePeak, cardPivotM, PAL.frameGold, PAL.frameGoldShade);
  const vSpan = hh - bw - cornerGap;
  goldB.addRidgeBarMatrix(-hw, -hw + bw, -vSpan, vSpan, zFrameBase, zFramePeak, cardPivotM, PAL.frameGold, PAL.frameGoldShade);
  goldB.addRidgeBarMatrix(hw - bw, hw, -vSpan, vSpan, zFrameBase, zFramePeak, cardPivotM, PAL.frameGold, PAL.frameGoldShade);

  // 5. Top-right #C85A48 postage stamp — front face at z_card = +0.0126 m (>= 3.4 mm staggered ahead of +0.0092 m gold frame!)
  const stampW = cardW * 0.135;
  const stampH = cardH * 0.22;
  const stampX = hw - bw - 0.012 - stampW * 0.5;
  const stampY = hh - bw - 0.012 - stampH * 0.5;
  const stampM = cardPivotM
    .clone()
    .multiply(new THREE.Matrix4().makeTranslation(stampX, stampY, 0.5 * (0.0066 + 0.0126)));
  cardB.addBoxMatrix(stampW, stampH, 0.0060, stampM, cardWorldQ, PAL.paperWhite, PAL.waxBrick, PAL.waxShade);

  const cp = (x: number, y: number, z: number): V3 => xform([x, y, z], cardPivotM);
  const cDir = (x: number, y: number, z: number): V3 => {
    const v = new THREE.Vector3(x, y, z).applyQuaternion(cardWorldQ);
    return [v.x, v.y, v.z];
  };

  if (variant === 'moss-hopper') {
    const cx = -0.022;
    const cy = -0.012;
    const bodyBack: V3[] = [];
    const bodyFront: V3[] = [];
    for (let k = 0; k < 5; k++) {
      const th = (k / 5) * Math.PI * 2 + 0.28;
      const rx = k === 1 ? 0.068 : 0.060;
      const ry = k === 0 ? 0.056 : 0.048;
      bodyBack.push(cp(cx + Math.cos(th) * rx, cy + Math.sin(th) * ry, 0.0068));
      bodyFront.push(cp(cx + Math.cos(th) * rx * 0.84, cy + Math.sin(th) * ry * 0.84, 0.0235));
    }
    cardB.fanCap(bodyBack, cDir(0, 0, -1), PAL.mossShade);
    cardB.fanCap(bodyFront, cDir(0, 0, 1), PAL.mossGreen);
    for (let k = 0; k < 5; k++) {
      const kn = (k + 1) % 5;
      const th = ((k + 0.5) / 5) * Math.PI * 2 + 0.28;
      cardB.quadOut(
        bodyBack[k],
        bodyBack[kn],
        bodyFront[kn],
        bodyFront[k],
        cDir(Math.cos(th), Math.sin(th), 0.3),
        k % 2 === 0 ? PAL.mossGreen : PAL.mossShade,
      );
    }

    cardB.addTetra(
      cp(cx - 0.044, cy + 0.034, 0.007),
      cp(cx - 0.016, cy + 0.040, 0.007),
      cp(cx - 0.068, cy + 0.094, 0.016),
      cp(cx - 0.034, cy + 0.048, 0.025),
      PAL.mossGreen,
      PAL.mossShade,
    );
    cardB.addTetra(
      cp(cx + 0.036, cy + 0.024, 0.007),
      cp(cx + 0.054, cy + 0.004, 0.007),
      cp(cx + 0.092, cy + 0.022, 0.015),
      cp(cx + 0.052, cy + 0.018, 0.024),
      PAL.mossGreen,
      PAL.mossShade,
    );

    cardB.addTetra(
      cp(cx - 0.031, cy + 0.002, 0.0238),
      cp(cx - 0.007, cy + 0.002, 0.0238),
      cp(cx - 0.019, cy + 0.024, 0.0238),
      cp(cx - 0.019, cy + 0.010, 0.0315),
      PAL.inkEye,
    );
    cardB.addTetra(
      cp(cx + 0.014, cy - 0.007, 0.0238),
      cp(cx + 0.029, cy - 0.007, 0.0238),
      cp(cx + 0.0215, cy + 0.007, 0.0238),
      cp(cx + 0.0215, cy - 0.002, 0.0295),
      PAL.inkEye,
    );
  } else {
    const bx = -0.012;
    const by = -0.026;
    cardB.addRidgeBarMatrix(bx - 0.068, bx + 0.068, by - 0.018, by + 0.014, 0.0068, 0.022, cardPivotM, PAL.paperWhite, PAL.paperShade);
    cardB.addTetra(
      cp(bx - 0.042, by + 0.018, 0.0072),
      cp(bx + 0.036, by + 0.018, 0.0072),
      cp(bx - 0.004, by + 0.072, 0.0072),
      cp(bx - 0.004, by + 0.034, 0.0225),
      PAL.paperWhite,
      PAL.paperCream,
    );
  }
}

interface FireworksRig {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  updatePulse(elapsed: number): void;
}

interface FireworkBloomSpec {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly petals: number;
  readonly rInner: number;
  readonly rOuter: number;
  readonly coreMain: RGB;
  readonly coreWarm: RGB;
  readonly petalFront: RGB;
  readonly petalBack: RGB;
}

const FIREWORK_BLOOMS: ReadonlyArray<FireworkBloomSpec> = [
  {
    cx: -1.32,
    cy: 1.56,
    cz: -0.28,
    petals: 8,
    rInner: 0.088,
    rOuter: 0.200,
    coreMain: PAL.lanternCoral,
    coreWarm: PAL.lanternGold,
    petalFront: PAL.lanternGold,
    petalBack: PAL.petalRose,
  },
  {
    cx: -0.68,
    cy: 1.92,
    cz: -0.36,
    petals: 8,
    rInner: 0.090,
    rOuter: 0.202,
    coreMain: PAL.lanternGold,
    coreWarm: PAL.lanternAmber,
    petalFront: PAL.paperWhite,
    petalBack: PAL.lanternAmber,
  },
  {
    cx: 0.0,
    cy: 2.16,
    cz: -0.42,
    petals: 9,
    rInner: 0.098,
    rOuter: 0.220,
    coreMain: PAL.lanternGold,
    coreWarm: PAL.lanternCoral,
    petalFront: PAL.lanternGold,
    petalBack: PAL.lanternCoral,
  },
  {
    cx: 0.70,
    cy: 1.88,
    cz: -0.34,
    petals: 8,
    rInner: 0.090,
    rOuter: 0.202,
    coreMain: PAL.lanternCoral,
    coreWarm: PAL.lanternGold,
    petalFront: PAL.paperWhite,
    petalBack: PAL.petalRose,
  },
  {
    cx: 1.34,
    cy: 1.52,
    cz: -0.26,
    petals: 8,
    rInner: 0.088,
    rOuter: 0.200,
    coreMain: PAL.lanternAmber,
    coreWarm: PAL.lanternGold,
    petalFront: PAL.lanternGold,
    petalBack: PAL.lanternCoral,
  },
];

function createFireworksRig(material: THREE.Material): FireworksRig {
  const b = new MeshBuilder();
  const vertBloomIdx: number[] = [];
  const vertRole: number[] = [];

  const tagSince = (startVert: number, bi: number, role: number): void => {
    const endVert = b.vertCount;
    for (let v = startVert; v < endVert; v++) {
      vertBloomIdx.push(bi);
      vertRole.push(role);
    }
  };

  for (let bi = 0; bi < FIREWORK_BLOOMS.length; bi++) {
    const fl = FIREWORK_BLOOMS[bi];

    // 1. Glowing polyhedral Kongming sky-lantern core (4-sided flared square Kongming lantern + pyramidal crown = 14 tris closed)
    let sv = b.vertCount;
    const coreBot = b.ringVertsAt(fl.cx, fl.cz, 4, 0.038, fl.cy - 0.056);
    const coreBelly = b.ringVertsAt(fl.cx, fl.cz, 4, 0.068, fl.cy + 0.022);
    const coreApex: V3 = [fl.cx, fl.cy + 0.070, fl.cz];
    b.fanCap(coreBot, [0, -1, 0], fl.coreMain);
    b.connectRingsAt(fl.cx, fl.cz, coreBot, coreBelly, -0.22, fl.coreWarm, fl.coreMain);
    for (let k = 0; k < 4; k++) {
      const kn = (k + 1) % 4;
      const mx = 0.5 * (coreBelly[k][0] + coreBelly[kn][0]) - fl.cx;
      const mz = 0.5 * (coreBelly[k][2] + coreBelly[kn][2]) - fl.cz;
      b.triOut(coreBelly[k], coreBelly[kn], coreApex, [mx, 0.8, mz], k % 2 === 0 ? PAL.paperWhite : fl.coreWarm);
    }
    tagSince(sv, bi, 0);

    // 2. Airtight 3D hanging lantern pendant below the Kongming core (6-tri closed bipyramid)
    sv = b.vertCount;
    const pyTop: V3 = [fl.cx, fl.cy - 0.060, fl.cz];
    const pyBot: V3 = [fl.cx, fl.cy - 0.114, fl.cz];
    const pyMidY = fl.cy - 0.086;
    b.addBipyramid(
      pyTop,
      pyBot,
      [fl.cx - 0.020, pyMidY, fl.cz + 0.012],
      [fl.cx + 0.020, pyMidY, fl.cz + 0.012],
      [fl.cx, pyMidY, fl.cz - 0.022],
      fl.coreWarm,
      fl.coreMain,
      PAL.paperWhite,
    );
    tagSince(sv, bi, 1);

    // 3. 8–9 airtight 3D double-wedge bipyramid origami petals (FrontSide 0% backface loss!)
    for (let p = 0; p < fl.petals; p++) {
      sv = b.vertCount;
      const ang = (p / fl.petals) * Math.PI * 2 + 0.18;
      const ux = Math.cos(ang);
      const uy = Math.sin(ang);
      const tx = -uy;
      const ty = ux;

      const rMid = 0.35 * fl.rInner + 0.65 * fl.rOuter;
      const halfTipW = 0.024;
      const halfDepthZ = 0.019;

      const pIn: V3 = [fl.cx + ux * fl.rInner, fl.cy + uy * fl.rInner, fl.cz];
      const pOutL: V3 = [fl.cx + ux * fl.rOuter - tx * halfTipW, fl.cy + uy * fl.rOuter - ty * halfTipW, fl.cz];
      const pOutR: V3 = [fl.cx + ux * fl.rOuter + tx * halfTipW, fl.cy + uy * fl.rOuter + ty * halfTipW, fl.cz];
      const pFront: V3 = [fl.cx + ux * rMid, fl.cy + uy * rMid, fl.cz + halfDepthZ];
      const pBack: V3 = [fl.cx + ux * rMid, fl.cy + uy * rMid, fl.cz - halfDepthZ];

      const fCol = p % 2 === 0 ? fl.petalFront : fl.coreWarm;
      b.addBipyramid(pFront, pBack, pIn, pOutL, pOutR, fCol, fl.petalBack, PAL.paperWhite);
      tagSince(sv, bi, 2);
    }
  }

  const geometry = b.build();
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const basePos = new Float32Array(posAttr.array.length);
  basePos.set(posAttr.array as ArrayLike<number>);
  const bloomIdxArr = new Uint8Array(vertBloomIdx);
  const roleArr = new Uint8Array(vertRole);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'KongmingLanternFireworks';

  const updatePulse = (elapsed: number): void => {
    const arr = posAttr.array as Float32Array;
    const nVerts = bloomIdxArr.length;
    for (let v = 0; v < nVerts; v++) {
      const bi = bloomIdxArr[v];
      const role = roleArr[v];
      const fl = FIREWORK_BLOOMS[bi];
      const i3 = v * 3;
      const dx = basePos[i3] - fl.cx;
      const dy = basePos[i3 + 1] - fl.cy;
      const dz = basePos[i3 + 2] - fl.cz;

      const floatY = Math.sin(elapsed * 1.7 + bi * 1.1) * 0.018;
      const radialScale = role === 2 ? 1.0 + 0.055 * Math.sin(elapsed * 2.6 + bi * 1.25) : 1.0;
      const pendantSwayX = role === 1 ? Math.sin(elapsed * 2.3 + bi * 1.4) * 0.008 : 0.0;

      arr[i3] = fl.cx + dx * radialScale + pendantSwayX;
      arr[i3 + 1] = fl.cy + dy * radialScale + floatY;
      arr[i3 + 2] = fl.cz + dz * radialScale;
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
  };

  return { mesh, geometry, updatePulse };
}

export function createEnvironmentAsset(): EndingPaperPropsAsset {
  const root = new THREE.Group();
  root.name = 'A094_E30_EndingPaperProps';

  const bottleGroup = new THREE.Group();
  bottleGroup.name = 'bottleGroup';
  const postcardGroup = new THREE.Group();
  postcardGroup.name = 'postcardGroup';
  const fireworksGroup = new THREE.Group();
  fireworksGroup.name = 'fireworksGroup';
  root.add(bottleGroup, postcardGroup, fireworksGroup);

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const staticMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    flatShading: true,
    roughness: 0.84,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(staticMat);

  // --- 1. bottleGroup ---
  const dockAndTeaGeo = buildDockAndTeaGeometry();
  ownedGeometries.push(dockAndTeaGeo);
  const dockAndTeaMesh = new THREE.Mesh(dockAndTeaGeo, staticMat);
  dockAndTeaMesh.name = 'ShallowSeaDockBollardsAndLemonTea';
  bottleGroup.add(dockAndTeaMesh);

  // Positioned out in front-left open inner water so all 4 views showcase the translucent bottle, scroll & wax seal unobstructed!
  const bottlePivot = new THREE.Group();
  bottlePivot.name = 'FloatingVellumBottlePivot';
  bottlePivot.position.set(-0.92, 0.144, 0.56);
  bottlePivot.rotation.set(-0.08, 0.54, 0.04, 'YXZ');
  bottleGroup.add(bottlePivot);

  const { vellumGeo, innerOpaqueGeo } = buildDriftBottleGeometries();
  ownedGeometries.push(vellumGeo, innerOpaqueGeo);

  const bottleInnerMesh = new THREE.Mesh(innerOpaqueGeo, staticMat);
  bottleInnerMesh.name = 'BottleScrollWaxSealCorkAndRidgeFins';
  bottlePivot.add(bottleInnerMesh);

  const vellumMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#BCE2EC'),
    emissiveIntensity: 0.14,
    flatShading: true,
    roughness: 0.34,
    metalness: 0.02,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(vellumMat);
  const bottleVellumMesh = new THREE.Mesh(vellumGeo, vellumMat);
  bottleVellumMesh.name = 'OctagonalVellumDriftBottle';
  bottleVellumMesh.renderOrder = 2;
  bottlePivot.add(bottleVellumMesh);

  // --- 2. postcardGroup ---
  const goldFrameMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#FFCF6E'),
    emissiveIntensity: 0.55,
    flatShading: true,
    roughness: 0.42,
    metalness: 0.08,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(goldFrameMat);

  // Secondary Card ("空白折船" Blank Folded Boat — unified 1-mesh draw call with warm-gold frame!)
  const secondaryCardB = new MeshBuilder();
  addPostcardStandAndCard(secondaryCardB, secondaryCardB, 0.66, -0.06, -0.44, 0.27, 0.195, 'blank-boat');
  const secondaryCardGeo = secondaryCardB.build();
  ownedGeometries.push(secondaryCardGeo);

  const secondaryCardRig = new THREE.Group();
  secondaryCardRig.name = 'BlankBoatPostcardStand';
  secondaryCardRig.add(new THREE.Mesh(secondaryCardGeo, staticMat));
  postcardGroup.add(secondaryCardRig);

  // Main Card ("画歪苔跳怪" Wonky Moss-Hopper — revealed in postcard-moss-hopper & finale-fireworks with glowing warm-gold frame!)
  const mainCardB = new MeshBuilder();
  const mainGoldB = new MeshBuilder();
  addPostcardStandAndCard(mainCardB, mainGoldB, 0.20, 0.08, -0.18, 0.36, 0.255, 'moss-hopper');
  const mainCardGeo = mainCardB.build();
  const mainGoldGeo = mainGoldB.build();
  ownedGeometries.push(mainCardGeo, mainGoldGeo);

  const mainCardRig = new THREE.Group();
  mainCardRig.name = 'MossHopperPostcardStand';
  mainCardRig.add(new THREE.Mesh(mainCardGeo, staticMat), new THREE.Mesh(mainGoldGeo, goldFrameMat));
  postcardGroup.add(mainCardRig);

  // --- 3. fireworksGroup ---
  const fireworksMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#FFB86C'),
    emissiveIntensity: 0.92,
    flatShading: true,
    roughness: 0.52,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(fireworksMat);

  const fireworksRig = createFireworksRig(fireworksMat);
  ownedGeometries.push(fireworksRig.geometry);
  fireworksGroup.add(fireworksRig.mesh);

  let currentState: EndingPropsState = 'bottle-and-blank-boat';
  let currentBlend = 1;
  let simTime = 0;
  let disposed = false;

  const applyVisualState = (t: number): void => {
    // Gentle drift bottle bobbing: center y in [0.142, 0.146] -> min vertex y >= +0.044 m >> 0.000 m bottom water pad!
    bottlePivot.position.y = 0.144 + Math.sin(t * 1.9) * 0.0024;
    bottlePivot.rotation.set(
      -0.08 + Math.sin(t * 1.5) * 0.015,
      0.54 + Math.cos(t * 1.1) * 0.02,
      0.04 + Math.sin(t * 1.7) * 0.02,
      'YXZ',
    );

    const showMossHopper =
      currentState === 'postcard-moss-hopper' || currentState === 'finale-fireworks' || currentBlend < 0.5;
    const showFireworks = currentState === 'finale-fireworks' && currentBlend > 0.05;

    secondaryCardRig.visible = true;
    mainCardRig.visible = currentState === 'bottle-and-blank-boat' ? false : showMossHopper;
    fireworksGroup.visible = showFireworks;

    const frameGlowBase =
      currentState === 'finale-fireworks' ? 1.02 : currentState === 'postcard-moss-hopper' ? 0.78 : 0.36;
    goldFrameMat.emissiveIntensity = frameGlowBase * (1.0 + 0.08 * Math.sin(t * 2.8));

    fireworksMat.emissiveIntensity = (0.88 + 0.14 * Math.sin(t * 3.0)) * currentBlend;
    fireworksRig.updatePulse(t);
  };

  applyVisualState(0);

  return {
    id: 'A094',
    root,
    bottleGroup,
    postcardGroup,
    fireworksGroup,
    states: ENDING_PROPS_STATES,

    getState(): EndingPropsState {
      return currentState;
    },

    setState(state: EndingPropsState, blend = 1): void {
      if (disposed) return;
      const validState: EndingPropsState = (ENDING_PROPS_STATES as readonly string[]).includes(state)
        ? state
        : 'bottle-and-blank-boat';
      currentState = validState;
      currentBlend = clamp01(blend);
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

    getNavigationMeta(): EndingPaperPropsNavigationMeta {
      // Dock subframe collider strictly has yMax = 0.230 m <= 0.235 m (below 0.244 m plank walkable surface -> zero blockage!)
      return {
        assetId: 'A094',
        code: 'E30',
        state: currentState,
        blend: currentBlend,
        colliders: [
          {
            id: 'dock-corner-subframe',
            kind: 'box',
            center: [0.24, 0.115, 0.08],
            size: [1.50, 0.230, 1.04],
            solid: true,
          },
        ],
        walkableSurfaces: [
          {
            id: 'dock-corner-planks',
            material: 'wood',
            yMin: 0.240,
            yMax: 0.248,
            polygonXZ: [
              [-0.44, -0.42],
              [0.96, -0.42],
              [0.96, 0.60],
              [-0.44, 0.60],
            ],
          },
        ],
        anchors: [
          {
            id: 'drift-bottle-water-pickup',
            position: [-0.92, 0.144, 0.56],
            forward: [0.86, 0, -0.51],
          },
          {
            id: 'lemon-teacup-rest',
            position: [-0.22, 0.244, 0.36],
            forward: [-0.45, 0, 0.89],
          },
          {
            id: 'postcard-moss-hopper-view',
            position: [0.20, 0.38, 0.08],
            forward: [-0.18, 0, 0.98],
          },
          {
            id: 'postcard-blank-boat-view',
            position: [0.66, 0.35, -0.06],
            forward: [-0.43, 0, 0.90],
          },
          {
            id: 'finale-fireworks-sky-crown',
            position: [0.0, 2.16, -0.42],
            forward: [0, 0, 1],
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
      bottlePivot.clear();
      secondaryCardRig.clear();
      mainCardRig.clear();
      bottleGroup.clear();
      postcardGroup.clear();
      fireworksGroup.clear();
      root.clear();
    },
  };
}
