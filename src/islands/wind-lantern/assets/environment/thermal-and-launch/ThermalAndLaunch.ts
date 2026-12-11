import * as THREE from 'three';

export const THERMAL_LAUNCH_STATES = ['dormant', 'active-updraft'] as const;
export type ThermalLaunchState = (typeof THERMAL_LAUNCH_STATES)[number];

export interface Vec3Tuple {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BoxColliderMeta {
  readonly id: string;
  readonly kind: 'box';
  readonly center: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly solid: boolean;
}

export interface CylinderTriggerMeta {
  readonly id: string;
  readonly kind: 'cylinder-trigger';
  readonly center: readonly [number, number, number];
  readonly radius: number;
  readonly height: number;
  readonly active: boolean;
  readonly boostVelocityY: number;
}

export interface WalkableSurfaceMeta {
  readonly id: string;
  readonly material: 'stone' | 'timber';
  readonly yMin: number;
  readonly yMax: number;
  readonly polygonXZ: ReadonlyArray<readonly [number, number]>;
}

export interface AnchorMeta {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly forward: readonly [number, number, number];
}

export interface ThermalLaunchNavigationMeta {
  readonly assetId: 'A091';
  readonly code: 'E27';
  readonly state: ThermalLaunchState;
  readonly blend: number;
  readonly colliders: ReadonlyArray<BoxColliderMeta | CylinderTriggerMeta>;
  readonly walkableSurfaces: ReadonlyArray<WalkableSurfaceMeta>;
  readonly anchors: ReadonlyArray<AnchorMeta>;
}

export interface ThermalAndLaunchAsset {
  readonly id: 'A091';
  readonly root: THREE.Group;
  readonly states: readonly ThermalLaunchState[];
  getState(): ThermalLaunchState;
  setState(state: ThermalLaunchState, blend?: number): void;
  update(dt: number, elapsed?: number): void;
  getNavigationMeta(): ThermalLaunchNavigationMeta;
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

  addBox(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    bodyRgb: RGB,
    rx = 0,
    ry = 0,
    rz = 0,
    endCapRgb?: RGB,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'XYZ'));
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, cz),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    const p = (x: number, y: number, z: number): V3 => xform([x, y, z], m);
    const dir = (x: number, y: number, z: number): V3 => {
      const v = new THREE.Vector3(x, y, z).applyQuaternion(q);
      return [v.x, v.y, v.z];
    };
    const capCol = endCapRgb ?? bodyRgb;

    this.quadOut(p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(-hx, hy, hz), dir(0, 1, 0), bodyRgb);
    this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, -hy, -hz), p(-hx, -hy, -hz), dir(0, -1, 0), capCol);
    this.quadOut(p(-hx, -hy, hz), p(hx, -hy, hz), p(hx, hy, hz), p(-hx, hy, hz), dir(0, 0, 1), bodyRgb);
    this.quadOut(p(hx, -hy, -hz), p(-hx, -hy, -hz), p(-hx, hy, -hz), p(hx, hy, -hz), dir(0, 0, -1), bodyRgb);
    this.quadOut(p(hx, -hy, hz), p(hx, -hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), dir(1, 0, 0), capCol);
    this.quadOut(p(-hx, -hy, -hz), p(-hx, -hy, hz), p(-hx, hy, hz), p(-hx, hy, -hz), dir(-1, 0, 0), capCol);
  }

  addStrut(a: V3, b: V3, thickness: number, rgb: RGB): void {
    const va = new THREE.Vector3(a[0], a[1], a[2]);
    const vb = new THREE.Vector3(b[0], b[1], b[2]);
    const dirVec = new THREE.Vector3().subVectors(vb, va);
    const len = dirVec.length();
    if (len < 1e-4) return;
    const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dirVec.normalize(),
    );
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    this.addBox(mid.x, mid.y, mid.z, thickness, len, thickness, rgb, e.x, e.y, e.z);
  }

  addTetraBlade(cx: number, yBase: number, cz: number, r: number, h: number, yaw: number, tilt: number, rgb: RGB): void {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, yaw, tilt * 0.5, 'XYZ'));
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
      y1 + 0.015,
      cz + (pz - cz) * (topScale * 0.94),
    ]);
    const rimOut: V3[] = ptsXZ.map(([px, pz]) => [
      cx + (px - cx) * (topScale * 1.008),
      y1 + 0.015,
      cz + (pz - cz) * (topScale * 1.008),
    ]);

    const topCenter: V3 = [cx, y1, cz];
    const botCenter: V3 = [cx, y0, cz];

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      this.triOut(topCenter, top[i], top[j], [0, 1, 0], topRgb);
      if (capBottom) {
        this.triOut(botCenter, bot[j], bot[i], [0, -1, 0], sideShadeRgb);
      }

      const mx = 0.5 * (bot[i][0] + bot[j][0]) - cx;
      const mz = 0.5 * (bot[i][2] + bot[j][2]) - cz;
      const outDir: V3 = [mx, 0.14, mz];
      const shade = mx + mz * 0.55 >= 0 ? sideLightRgb : sideShadeRgb;
      this.quadOut(bot[i], bot[j], top[j], top[i], outDir, shade);

      if (cutRimRgb) {
        this.quadOut(top[i], top[j], rimOut[j], rimOut[i], outDir, cutRimRgb);
        this.quadOut(rimOut[i], rimOut[j], rimIn[j], rimIn[i], [0, 1, 0], cutRimRgb);
        this.quadOut(rimIn[i], rimIn[j], top[j], top[i], [-mx, 0.5, -mz], cutRimRgb);
      }
    }
  }

  addMiteredChevronZ(
    cx: number,
    cy: number,
    cz: number,
    halfSpanX: number,
    sweepZ: number,
    barW: number,
    barH: number,
    pitchX: number,
    rgb: RGB,
  ): void {
    // Crisp 6-vertex mitered V-chevron prism pointing +Z (14 triangles, zero overlap!)
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchX);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(cx, cy, cz),
      q,
      new THREE.Vector3(1, 1, 1),
    );
    const poly2D: ReadonlyArray<readonly [number, number]> = [
      [-halfSpanX, -sweepZ * 0.5],
      [0, sweepZ * 0.5],
      [halfSpanX, -sweepZ * 0.5],
      [halfSpanX - barW * 0.7, -sweepZ * 0.5 - barW * 0.85],
      [0, sweepZ * 0.5 - barW * 1.15],
      [-halfSpanX + barW * 0.7, -sweepZ * 0.5 - barW * 0.85],
    ];
    const lo = poly2D.map(([x, z]) => xform([x, 0.001, z], m));
    const hi = poly2D.map(([x, z]) => xform([x, barH, z], m));
    const upVec = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
    const upDir: V3 = [upVec.x, upVec.y, upVec.z];

    // Top 2 quads (left wing + right wing meeting cleanly along center miter line 1-4)
    this.quadOut(hi[0], hi[1], hi[4], hi[5], upDir, rgb);
    this.quadOut(hi[1], hi[2], hi[3], hi[4], upDir, rgb);

    // 6 perimeter side walls
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      const dx = poly2D[j][0] - poly2D[i][0];
      const dz = poly2D[j][1] - poly2D[i][1];
      // 2D polygon is CW in (X, Z) from (-X,-Z)->(0,+Z)->(+X,-Z), outward normal in XZ is (-dz, dx)
      const nLocal = new THREE.Vector3(-dz, 0.15, dx).applyQuaternion(q);
      this.quadOut(lo[i], lo[j], hi[j], hi[i], [nLocal.x, nLocal.y, nLocal.z], rgb);
    }
  }

  addClosedFrustum(
    cx: number,
    y0: number,
    cz: number,
    r0: number,
    r1: number,
    h: number,
    sides: number,
    rgb: RGB,
    capTop = true,
  ): void {
    const bot: V3[] = [];
    const top: V3[] = [];
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      bot.push([cx + ca * r0, y0, cz + sa * r0]);
      top.push([cx + ca * r1, y0 + h, cz + sa * r1]);
    }
    const topC: V3 = [cx, y0 + h, cz];
    for (let k = 0; k < sides; k++) {
      const kn = (k + 1) % sides;
      const am = ((k + 0.5) / sides) * Math.PI * 2;
      this.quadOut(bot[k], bot[kn], top[kn], top[k], [Math.cos(am), 0.1, Math.sin(am)], rgb);
      if (capTop) {
        this.triOut(topC, top[k], top[kn], [0, 1, 0], rgb);
      }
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

const PALETTE = {
  cliffUpper: hexRgb('#EAE2D0'),
  cliffLower: hexRgb('#D5CBB8'),
  cliffShadow: hexRgb('#C2B6A1'),
  paperWhite: hexRgb('#FAF6EE'),
  grass: hexRgb('#6FA86E'),
  grassDeep: hexRgb('#538854'),
  sandTop: hexRgb('#DFD2B7'),
  sandSide: hexRgb('#C2B092'),
  woodLight: hexRgb('#C89B6B'),
  woodMid: hexRgb('#B88A5B'),
  woodDark: hexRgb('#9E754E'),
  sockRed: hexRgb('#C85A48'),
  gold: hexRgb('#E9C477'),
  updraftCyan: hexRgb('#9BD4D0'),
} as const;

function buildStaticCliffAndDeck(): THREE.BufferGeometry {
  const b = new MeshBuilder();

  // 1. Dual-layer origami sea-cliff strata (#EAE2D0 / #D5CBB8) with #FAF6EE mitered cut-edge rims
  const lowerCliffPoly: ReadonlyArray<readonly [number, number]> = [
    [-1.54, -2.10],
    [0.0, -2.24],
    [1.50, -2.06],
    [1.60, -0.96],
    [1.32, -0.32],
    [-1.34, -0.32],
    [-1.62, -0.98],
  ];
  b.addExtrudedPolygon(
    lowerCliffPoly,
    0.0,
    0.62,
    0.95,
    PALETTE.cliffLower,
    PALETTE.cliffLower,
    PALETTE.cliffShadow,
    true,
    PALETTE.paperWhite,
  );

  const upperCliffPoly: ReadonlyArray<readonly [number, number]> = [
    [-1.34, -1.98],
    [0.0, -2.10],
    [1.30, -1.94],
    [1.38, -0.98],
    [1.14, -0.40],
    [-1.18, -0.40],
    [-1.42, -1.00],
  ];
  b.addExtrudedPolygon(
    upperCliffPoly,
    0.62,
    1.18,
    0.95,
    PALETTE.cliffUpper,
    PALETTE.cliffUpper,
    PALETTE.cliffLower,
    false,
    PALETTE.paperWhite,
  );

  // Left rock shoulder pedestal for windsock mast & balanced right origami outcrop
  const leftShoulderPoly: ReadonlyArray<readonly [number, number]> = [
    [-1.36, -1.12],
    [-0.86, -1.14],
    [-0.78, -0.60],
    [-1.12, -0.48],
    [-1.38, -0.66],
  ];
  b.addExtrudedPolygon(
    leftShoulderPoly,
    1.18,
    1.35,
    0.93,
    PALETTE.cliffUpper,
    PALETTE.cliffLower,
    PALETTE.cliffShadow,
    false,
    PALETTE.paperWhite,
  );

  const rightOutcropPoly: ReadonlyArray<readonly [number, number]> = [
    [0.88, -1.14],
    [1.32, -1.08],
    [1.32, -0.64],
    [0.92, -0.58],
  ];
  b.addExtrudedPolygon(
    rightOutcropPoly,
    1.18,
    1.30,
    0.92,
    PALETTE.cliffUpper,
    PALETTE.cliffLower,
    PALETTE.cliffShadow,
    false,
    PALETTE.paperWhite,
  );

  // 2. 3D triangular pyramid green grass clusters (#6FA86E)
  const grassClusters: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.76, 1.18, -1.38, 1.0],
    [-1.26, 1.35, -1.00, 0.86],
    [0.78, 1.18, -1.42, 1.04],
    [1.08, 1.30, -0.84, 0.90],
    [-0.72, 1.18, -0.58, 0.90],
  ];
  for (let ci = 0; ci < grassClusters.length; ci++) {
    const [gx, gy, gz, sc] = grassClusters[ci];
    b.addTetraBlade(gx, gy, gz, 0.072 * sc, 0.23 * sc, ci * 1.1, 0.10, PALETTE.grass);
    b.addTetraBlade(
      gx - 0.07 * sc,
      gy,
      gz + 0.04 * sc,
      0.062 * sc,
      0.18 * sc,
      ci * 1.1 + 2.1,
      -0.16,
      PALETTE.grassDeep,
    );
    b.addTetraBlade(
      gx + 0.07 * sc,
      gy,
      gz - 0.03 * sc,
      0.064 * sc,
      0.19 * sc,
      ci * 1.1 + 4.2,
      0.18,
      PALETTE.grass,
    );
  }

  // 3. Wind-Lantern unified warm sandstone run-up stepping stones (#DFD2B7 / #C2B092 + #FAF6EE V-feather chevrons)
  const stones: ReadonlyArray<readonly [number, number, number, number]> = [
    [-0.04, 1.18, -1.68, 0.36],
    [0.03, 1.18, -1.21, 0.38],
    [-0.01, 1.18, -0.74, 0.40],
  ];
  for (let si = 0; si < stones.length; si++) {
    const [sx, sy, sz, rad] = stones[si];
    const topY = sy + 0.055 + si * 0.008;
    const pts: Array<readonly [number, number]> = [];
    for (let k = 0; k < 6; k++) {
      const ang = (k / 6) * Math.PI * 2 + Math.PI / 6;
      pts.push([sx + Math.cos(ang) * rad * 1.14, sz + Math.sin(ang) * rad * 0.86]);
    }
    b.addExtrudedPolygon(pts, sy, topY, 0.92, PALETTE.sandTop, PALETTE.sandSide, PALETTE.sandSide, false);
    b.addMiteredChevronZ(sx, topY, sz + 0.01, rad * 0.54, rad * 0.44, 0.055, 0.016, 0, PALETTE.paperWhite);
  }

  // 4. Cantilevered launch deck: 2 longitudinal beams + 4 cliff-embedded diagonal struts + 8 thick warm-wood planks
  for (const sign of [-1, 1] as const) {
    // Dual longitudinal stringer beams (#9E754E)
    b.addBox(sign * 0.54, 1.12, 0.16, 0.11, 0.11, 1.56, PALETTE.woodDark, -0.03, 0, 0);
    // 4 cliff-embedded diagonal struts (outer pair + inner pair)
    b.addStrut([sign * 0.56, 0.34, -0.34], [sign * 0.54, 1.10, 0.62], 0.092, PALETTE.woodDark);
    b.addStrut([sign * 0.22, 0.38, -0.34], [sign * 0.24, 1.11, 0.72], 0.088, PALETTE.woodDark);
  }
  // 2 transverse cross-ties under deck
  b.addBox(0, 1.07, 0.18, 1.38, 0.085, 0.095, PALETTE.woodDark);
  b.addBox(0, 1.10, 0.68, 1.34, 0.085, 0.095, PALETTE.woodDark);

  // 8 staggered thick warm-wood planks (#C89B6B / #9E754E) with upturned front lip
  const plankSpecs: ReadonlyArray<readonly [number, number, number, number, number, RGB]> = [
    [-0.40, 1.212, 1.64, -0.02, 0.0, PALETTE.woodLight],
    [-0.21, 1.216, 1.74, 0.02, 0.0, PALETTE.woodMid],
    [-0.02, 1.220, 1.68, -0.03, 0.0, PALETTE.woodLight],
    [0.17, 1.225, 1.78, 0.02, -0.02, PALETTE.woodMid],
    [0.36, 1.232, 1.70, -0.01, -0.04, PALETTE.woodLight],
    [0.55, 1.244, 1.76, 0.02, -0.08, PALETTE.woodMid],
    [0.74, 1.274, 1.72, -0.01, -0.17, PALETTE.woodLight],
    [0.92, 1.324, 1.66, 0.0, -0.28, PALETTE.woodLight],
  ];
  const plankThick = 0.054;
  const plankDepth = 0.172;
  for (let pi = 0; pi < plankSpecs.length; pi++) {
    const [pz, py, pw, pxOff, pitch, col] = plankSpecs[pi];
    b.addBox(pxOff, py, pz, pw, plankThick, plankDepth, col, pitch, 0, 0, PALETTE.woodDark);
  }
  // Crisp #FAF6EE paper cut-edge trim on upturned front lip
  b.addBox(0, 1.366, 1.002, 1.64, 0.018, 0.024, PALETTE.paperWhite, -0.28, 0, 0);

  // 3 raised 3D V-shaped papercraft direction guide chevrons fitted onto upturned front planks/lip
  const chevronIndices = [5, 6, 7] as const;
  for (let ci = 0; ci < chevronIndices.length; ci++) {
    const [pz, py, , pxOff, pitch] = plankSpecs[chevronIndices[ci]];
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const topHalf = plankThick * 0.5;
    const surfY = py + topHalf * cosP;
    const surfZ = pz + topHalf * sinP;
    b.addMiteredChevronZ(
      pxOff,
      surfY,
      surfZ,
      0.32 + ci * 0.05,
      0.115,
      0.052,
      0.020,
      pitch,
      ci === 1 ? PALETTE.gold : PALETTE.paperWhite,
    );
  }

  // 5. Left rock shoulder windsock wooden pole & pivot hardware (-1.12, 1.35, -0.82)
  b.addClosedFrustum(-1.12, 1.35, -0.82, 0.115, 0.088, 0.09, 6, PALETTE.sandSide, true);
  b.addClosedFrustum(-1.12, 1.44, -0.82, 0.038, 0.028, 1.13, 6, PALETTE.woodDark, true);
  b.addBox(-1.12, 2.57, -0.77, 0.05, 0.048, 0.14, PALETTE.gold);

  return b.build();
}

interface WindsockRig {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly baseLocal: Float32Array;
  updateDeform(progress: number, elapsed: number): void;
}

function createWindsockRig(material: THREE.Material): WindsockRig {
  const b = new MeshBuilder();
  const rings = 5;
  const sides = 6;
  const sStops = [0.0, 0.155, 0.31, 0.465, 0.62, 0.775];
  const rStops = [0.132, 0.118, 0.104, 0.090, 0.077, 0.064];

  const ringVerts: V3[][] = [];
  for (let i = 0; i <= rings; i++) {
    const row: V3[] = [];
    for (let k = 0; k < sides; k++) {
      const th = (k / sides) * Math.PI * 2;
      row.push([Math.cos(th) * rStops[i], Math.sin(th) * rStops[i], sStops[i]]);
    }
    ringVerts.push(row);
  }

  // 5 alternating brick-red (#C85A48) & warm paper-white (#FAF6EE) hexagonal segments
  for (let i = 0; i < rings; i++) {
    const segRgb = i % 2 === 0 ? PALETTE.sockRed : PALETTE.paperWhite;
    for (let k = 0; k < sides; k++) {
      const kNext = (k + 1) % sides;
      const midAngle = ((k + 0.5) / sides) * Math.PI * 2;
      const radialOut: V3 = [Math.cos(midAngle), Math.sin(midAngle), 0.08];
      b.quadOut(
        ringVerts[i][k],
        ringVerts[i][kNext],
        ringVerts[i + 1][kNext],
        ringVerts[i + 1][k],
        radialOut,
        segRgb,
      );
    }
  }

  // Strictly sealed front intake cap (-Z outward) & rear tail cap (+Z outward)
  const frontCenter: V3 = [0, 0, sStops[0] - 0.006];
  const tailCenter: V3 = [0, 0, sStops[rings] + 0.006];
  for (let k = 0; k < sides; k++) {
    const kNext = (k + 1) % sides;
    b.triOut(frontCenter, ringVerts[0][kNext], ringVerts[0][k], [0, 0, -1], PALETTE.woodDark);
    b.triOut(tailCenter, ringVerts[rings][k], ringVerts[rings][kNext], [0, 0, 1], PALETTE.sockRed);
  }

  // Dual swallowtail tail ribbons with strict 3 mm (+1.5 mm / -1.5 mm) front/back normal offset
  const halfOffset = 0.0015;
  const sTail = sStops[rings];
  for (const sideSign of [-1, 1] as const) {
    const cx = sideSign * 0.033;
    const w0 = 0.024;
    const w1 = 0.020;
    const w2 = 0.015;
    const s1 = sTail + 0.14;
    const s2 = sTail + 0.28;
    const sTip = sTail + 0.35;
    const sNotch = sTail + 0.30;

    for (const faceSign of [1, -1] as const) {
      const ny = faceSign * halfOffset;
      const nDir: V3 = [0, faceSign, 0];
      b.quadOut(
        [cx - w0, ny, sTail],
        [cx + w0, ny, sTail],
        [cx + w1, ny, s1],
        [cx - w1, ny, s1],
        nDir,
        PALETTE.sockRed,
      );
      b.quadOut(
        [cx - w1, ny, s1],
        [cx + w1, ny, s1],
        [cx + w2, ny, s2],
        [cx - w2, ny, s2],
        nDir,
        PALETTE.paperWhite,
      );
      const L2: V3 = [cx - w2, ny, s2];
      const M2: V3 = [cx, ny, s2];
      const R2: V3 = [cx + w2, ny, s2];
      const Crotch: V3 = [cx, ny, sNotch];
      const TipL: V3 = [cx - w2 * 1.15, ny, sTip];
      const TipR: V3 = [cx + w2 * 1.15, ny, sTip];
      b.triOut(L2, M2, Crotch, nDir, PALETTE.sockRed);
      b.triOut(M2, R2, Crotch, nDir, PALETTE.sockRed);
      b.triOut(L2, Crotch, TipL, nDir, PALETTE.sockRed);
      b.triOut(Crotch, R2, TipR, nDir, PALETTE.sockRed);
    }
  }

  const geometry = b.build();
  const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
  const baseLocal = new Float32Array(posAttr.array.length);
  baseLocal.set(posAttr.array as ArrayLike<number>);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(-1.12, 2.55, -0.71);
  mesh.rotation.y = 0.24;

  const updateDeform = (progress: number, elapsed: number): void => {
    const arr = posAttr.array as Float32Array;
    const pitch = THREE.MathUtils.lerp(1.16, -0.06, progress);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);
    const waveAmp = THREE.MathUtils.lerp(0.012, 0.048, progress);
    const waveFreq = THREE.MathUtils.lerp(1.6, 6.2, progress);
    const inflate = THREE.MathUtils.lerp(0.76, 1.04, progress);

    for (let i = 0; i < baseLocal.length; i += 3) {
      const bx = baseLocal[i];
      const by = baseLocal[i + 1];
      const bs = baseLocal[i + 2];
      const u = Math.max(0, bs) / 1.12;
      const radialScale = bs <= 0.78 ? THREE.MathUtils.lerp(1.0, inflate, Math.min(1, bs * 3)) : 1.0;

      const lx = bx * radialScale + Math.sin(elapsed * waveFreq - u * 5.2) * waveAmp * u * u;
      const ly =
        by * radialScale +
        Math.cos(elapsed * (waveFreq * 0.85) - u * 4.4) * (waveAmp * 0.55) * u * u -
        (1 - progress) * 0.08 * u * u;
      const ls = bs;

      arr[i] = lx;
      arr[i + 1] = ly * cosP - ls * sinP;
      arr[i + 2] = ly * sinP + ls * cosP;
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  return { mesh, geometry, baseLocal, updateDeform };
}

function buildClosedRippleRingGeometry(
  radius: number,
  halfWidth: number,
  halfHeight: number,
  segments: number,
  rgb: RGB,
): THREE.BufferGeometry {
  // Airtight 3-vertex triangular-cross-section closed origami ring (double-sided manifold)
  const b = new MeshBuilder();
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const am = ((i + 0.5) / segments) * Math.PI * 2;
    const c0 = Math.cos(a0);
    const s0 = Math.sin(a0);
    const c1 = Math.cos(a1);
    const s1 = Math.sin(a1);
    const cm = Math.cos(am);
    const sm = Math.sin(am);

    const out0: V3 = [c0 * (radius + halfWidth), halfHeight * 0.35, s0 * (radius + halfWidth)];
    const out1: V3 = [c1 * (radius + halfWidth), halfHeight * 0.35, s1 * (radius + halfWidth)];
    const in0: V3 = [c0 * (radius - halfWidth), halfHeight * 0.35, s0 * (radius - halfWidth)];
    const in1: V3 = [c1 * (radius - halfWidth), halfHeight * 0.35, s1 * (radius - halfWidth)];
    const keel0: V3 = [c0 * radius, -halfHeight, s0 * radius];
    const keel1: V3 = [c1 * radius, -halfHeight, s1 * radius];

    b.quadOut(in0, in1, out1, out0, [0, 1, 0], rgb);
    b.quadOut(out0, out1, keel1, keel0, [cm, -0.7, sm], rgb);
    b.quadOut(keel0, keel1, in1, in0, [-cm, -0.7, -sm], rgb);
  }
  return b.build();
}

function buildSpiralWindRibbonsGeometry(): THREE.BufferGeometry {
  const b = new MeshBuilder();
  const strandCount = 3;
  const steps = 7;
  for (let st = 0; st < strandCount; st++) {
    const basePhase = (st / strandCount) * Math.PI * 2;
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps;
      const t1 = (i + 1) / steps;
      const y0 = 0.20 + t0 * 1.98;
      const y1 = 0.20 + t1 * 1.98;
      const r0 = 0.46 + Math.sin(t0 * Math.PI) * 0.22;
      const r1 = 0.46 + Math.sin(t1 * Math.PI) * 0.22;
      const th0 = basePhase + t0 * Math.PI * 2.35;
      const th1 = basePhase + t1 * Math.PI * 2.35;
      const w0 = 0.054 * (1 - 0.35 * Math.abs(t0 - 0.5));
      const w1 = 0.054 * (1 - 0.35 * Math.abs(t1 - 0.5));

      const p0a: V3 = [Math.cos(th0) * r0, y0 - w0, Math.sin(th0) * r0];
      const p0b: V3 = [Math.cos(th0) * (r0 + 0.018), y0 + w0, Math.sin(th0) * (r0 + 0.018)];
      const p1b: V3 = [Math.cos(th1) * (r1 + 0.018), y1 + w1, Math.sin(th1) * (r1 + 0.018)];
      const p1a: V3 = [Math.cos(th1) * r1, y1 - w1, Math.sin(th1) * r1];

      const outDir: V3 = [Math.cos(0.5 * (th0 + th1)), 0.15, Math.sin(0.5 * (th0 + th1))];
      const col = i < 2 ? PALETTE.updraftCyan : PALETTE.paperWhite;
      b.quadOut(p0a, p0b, p1b, p1a, outDir, col);
    }
  }
  return b.build();
}

export function createEnvironmentAsset(): ThermalAndLaunchAsset {
  const root = new THREE.Group();
  root.name = 'A091_E27_ThermalAndLaunch';

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];

  const staticMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    flatShading: true,
    roughness: 0.88,
    metalness: 0.02,
    side: THREE.FrontSide,
  });
  ownedMaterials.push(staticMat);

  const staticGeo = buildStaticCliffAndDeck();
  ownedGeometries.push(staticGeo);
  const staticMesh = new THREE.Mesh(staticGeo, staticMat);
  staticMesh.name = 'CliffAndLaunchDeck';
  root.add(staticMesh);

  const windsockRig = createWindsockRig(staticMat);
  ownedGeometries.push(windsockRig.geometry);
  windsockRig.mesh.name = 'OrigamiWindsock';
  root.add(windsockRig.mesh);

  // Forward updraft thermal column at z = 2.08 m (clear jump air-gap ahead of z = 1.02 m lip!)
  const thermalGroup = new THREE.Group();
  thermalGroup.name = 'UpdraftThermalColumn';
  thermalGroup.position.set(0, 0, 2.08);
  root.add(thermalGroup);

  const ringConfigs: ReadonlyArray<{
    readonly hex: string;
    readonly radius: number;
    readonly yBase: number;
    readonly halfW: number;
    readonly halfH: number;
    readonly speed: number;
  }> = [
    { hex: '#9BD4D0', radius: 0.68, yBase: 0.24, halfW: 0.058, halfH: 0.036, speed: 0.85 },
    { hex: '#FAF6EE', radius: 0.56, yBase: 0.96, halfW: 0.050, halfH: 0.034, speed: -1.15 },
    { hex: '#E9C477', radius: 0.76, yBase: 1.68, halfW: 0.056, halfH: 0.038, speed: 0.95 },
  ];

  const ringMeshes: THREE.Mesh[] = [];
  const ringMats: THREE.MeshStandardMaterial[] = [];
  for (let ri = 0; ri < ringConfigs.length; ri++) {
    const cfg = ringConfigs[ri];
    const rGeo = buildClosedRippleRingGeometry(cfg.radius, cfg.halfW, cfg.halfH, 8, hexRgb(cfg.hex));
    const rMat = new THREE.MeshStandardMaterial({
      color: '#FFFFFF',
      vertexColors: true,
      emissive: new THREE.Color(cfg.hex),
      emissiveIntensity: 0.22,
      flatShading: true,
      roughness: 0.65,
      metalness: 0.0,
      transparent: true,
      opacity: ri === 0 ? 0.34 : 0.0,
      side: THREE.FrontSide,
    });
    ownedGeometries.push(rGeo);
    ownedMaterials.push(rMat);
    const m = new THREE.Mesh(rGeo, rMat);
    m.name = `UpdraftRippleRing_${ri}`;
    m.position.y = cfg.yBase;
    thermalGroup.add(m);
    ringMeshes.push(m);
    ringMats.push(rMat);
  }

  const spiralGeo = buildSpiralWindRibbonsGeometry();
  const spiralMat = new THREE.MeshStandardMaterial({
    color: '#FFFFFF',
    vertexColors: true,
    emissive: new THREE.Color('#FAF6EE'),
    emissiveIntensity: 0.32,
    flatShading: true,
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  ownedGeometries.push(spiralGeo);
  ownedMaterials.push(spiralMat);
  const spiralMesh = new THREE.Mesh(spiralGeo, spiralMat);
  spiralMesh.name = 'SpiralWindRibbons';
  thermalGroup.add(spiralMesh);

  let currentState: ThermalLaunchState = 'dormant';
  let currentBlend = 1;
  let activeLevel = 0;
  let simTime = 0;
  let disposed = false;

  const applyVisualState = (t: number): void => {
    windsockRig.updateDeform(activeLevel, t);

    // Dormant leaves only the faint bottom single ripple ring
    const r0Mat = ringMats[0];
    const r0Mesh = ringMeshes[0];
    r0Mesh.visible = true;
    r0Mat.opacity = THREE.MathUtils.lerp(0.32, 0.90, activeLevel);
    r0Mat.emissiveIntensity = THREE.MathUtils.lerp(0.08, 0.34, activeLevel);
    const s0 = THREE.MathUtils.lerp(0.84, 1.0 + Math.sin(t * 2.4) * 0.04, activeLevel);
    r0Mesh.scale.set(s0, THREE.MathUtils.lerp(0.75, 1.0, activeLevel), s0);
    r0Mesh.position.y =
      THREE.MathUtils.lerp(0.12, ringConfigs[0].yBase, activeLevel) +
      Math.sin(t * 2.2) * 0.045 * activeLevel;
    r0Mesh.rotation.y = t * ringConfigs[0].speed * THREE.MathUtils.lerp(0.25, 1.0, activeLevel);

    for (let ri = 1; ri < ringMeshes.length; ri++) {
      const cfg = ringConfigs[ri];
      const mesh = ringMeshes[ri];
      const mat = ringMats[ri];
      const show = activeLevel > 0.015;
      mesh.visible = show;
      mat.opacity = 0.88 * activeLevel;
      mat.emissiveIntensity = 0.30 * activeLevel;
      const sc = THREE.MathUtils.lerp(0.45, 1.0 + Math.sin(t * 2.6 + ri * 1.7) * 0.045, activeLevel);
      mesh.scale.set(sc, Math.max(0.2, activeLevel), sc);
      mesh.position.y = cfg.yBase + Math.sin(t * 2.3 + ri * 1.9) * 0.065 * activeLevel;
      mesh.rotation.y = t * cfg.speed;
      mesh.rotation.x = Math.sin(t * 1.5 + ri) * 0.045 * activeLevel;
    }

    spiralMesh.visible = activeLevel > 0.015;
    spiralMat.opacity = 0.58 * activeLevel;
    spiralMesh.rotation.y = t * 1.55;
    spiralMesh.position.y = Math.sin(t * 2.5) * 0.07 * activeLevel;
    const spScale = THREE.MathUtils.lerp(0.55, 1.0, activeLevel);
    spiralMesh.scale.set(spScale, THREE.MathUtils.lerp(0.4, 1.0, activeLevel), spScale);
  };

  applyVisualState(0);

  return {
    id: 'A091',
    root,
    states: THERMAL_LAUNCH_STATES,

    getState(): ThermalLaunchState {
      return currentState;
    },

    setState(state: ThermalLaunchState, blend = 1): void {
      if (disposed) return;
      const validState: ThermalLaunchState =
        state === 'active-updraft' ? 'active-updraft' : 'dormant';
      currentState = validState;
      currentBlend = clamp01(blend);
      activeLevel = validState === 'active-updraft' ? currentBlend : 1 - currentBlend;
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

    getNavigationMeta(): ThermalLaunchNavigationMeta {
      return {
        assetId: 'A091',
        code: 'E27',
        state: currentState,
        blend: currentBlend,
        colliders: [
          {
            id: 'cliff-strata-base',
            kind: 'box',
            center: [0, 0.59, -1.24],
            size: [2.84, 1.18, 1.76],
            solid: true,
          },
          {
            id: 'launch-deck-platform',
            kind: 'box',
            center: [0, 1.20, 0.28],
            size: [1.72, 0.22, 1.48],
            solid: true,
          },
          {
            id: 'windsock-mast',
            kind: 'box',
            center: [-1.12, 1.96, -0.82],
            size: [0.22, 1.24, 0.22],
            solid: true,
          },
          {
            id: 'updraft-thermal-column',
            kind: 'cylinder-trigger',
            center: [0, 1.15, 2.08],
            radius: 0.80,
            height: 2.30,
            active: activeLevel >= 0.5,
            boostVelocityY: Number((6.4 * activeLevel).toFixed(3)),
          },
        ],
        walkableSurfaces: [
          {
            id: 'cliff-runup-terrace',
            material: 'stone',
            yMin: 1.18,
            yMax: 1.26,
            polygonXZ: [
              [-0.84, -1.96],
              [0.84, -1.96],
              [0.88, -0.42],
              [-0.88, -0.42],
            ],
          },
          {
            id: 'cantilever-launch-deck',
            material: 'timber',
            yMin: 1.21,
            yMax: 1.36,
            polygonXZ: [
              [-0.82, -0.44],
              [0.82, -0.44],
              [0.82, 1.01],
              [-0.82, 1.01],
            ],
          },
        ],
        anchors: [
          {
            id: 'runup-entry',
            position: [0, 1.23, -1.68],
            forward: [0, 0, 1],
          },
          {
            id: 'launch-lip-takeoff',
            position: [0, 1.35, 0.96],
            forward: [0, 0.26, 0.966],
          },
          {
            id: 'updraft-core',
            position: [0, 1.05, 2.08],
            forward: [0, 1, 0],
          },
          {
            id: 'windsock-top',
            position: [-1.12, 2.55, -0.71],
            forward: [0.238, 0, 0.971],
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
