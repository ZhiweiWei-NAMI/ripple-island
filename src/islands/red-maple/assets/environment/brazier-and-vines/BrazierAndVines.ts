import * as THREE from 'three';

export const BRAZIER_AND_VINES_STATES = ['unlit-blocked', 'lit-cleared'] as const;
/** Calibrated paper-vine burn-to-ash duration (seconds), strictly within 0.8s-1.2s. */
export const BRAZIER_VINE_BURN_SECONDS = 1.0;
export type BrazierAndVinesState = (typeof BRAZIER_AND_VINES_STATES)[number];

export interface NavigationCollider {
  readonly id: string;
  readonly kind: 'box' | 'cylinder';
  readonly center: readonly [number, number, number];
  readonly size?: readonly [number, number, number];
  readonly radius?: number;
  readonly height?: number;
  readonly solid: boolean;
}

export interface WalkableSurface {
  readonly id: string;
  readonly y: number;
  readonly minXZ: readonly [number, number];
  readonly maxXZ: readonly [number, number];
  readonly material: 'stone' | 'earth';
}

export interface AssetAnchor {
  readonly id: string;
  readonly position: readonly [number, number, number];
  readonly yaw: number;
}

export interface BrazierNavigationMeta {
  readonly assetId: 'A087';
  readonly code: 'E23';
  readonly state: BrazierAndVinesState;
  readonly blocked: boolean;
  readonly colliders: NavigationCollider[];
  readonly walkableSurfaces: WalkableSurface[];
  readonly anchors: AssetAnchor[];
}

export interface BrazierAndVinesAsset {
  readonly id: 'A087';
  readonly code: 'E23';
  readonly name: string;
  readonly root: THREE.Group;
  readonly states: readonly BrazierAndVinesState[];
  getState(): BrazierAndVinesState;
  setState(state: BrazierAndVinesState, blend?: number): void;
  update(dt: number, elapsed: number): void;
  getNavigationMeta(): BrazierNavigationMeta;
  dispose(): void;
}

type V3 = readonly [number, number, number];
type RGB = readonly [number, number, number];

function hexRgb(hex: string): RGB {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
}

function vAdd(a: V3, b: V3): V3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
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
  private readonly pos: number[] = [];
  private readonly col: number[] = [];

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

  addBox(cx: number, cz: number, wx: number, wz: number, y0: number, y1: number, sideCol: RGB, topCol: RGB): void {
    const hx = wx * 0.5;
    const hz = wz * 0.5;
    const bot: V3[] = [
      [cx - hx, y0, cz - hz],
      [cx + hx, y0, cz - hz],
      [cx + hx, y0, cz + hz],
      [cx - hx, y0, cz + hz],
    ];
    const top: V3[] = [
      [cx - hx, y1, cz - hz],
      [cx + hx, y1, cz - hz],
      [cx + hx, y1, cz + hz],
      [cx - hx, y1, cz + hz],
    ];
    this.addFrustum(bot, top, sideCol, topCol, sideCol);
  }

  /** Closed 2-tier stone/plinth with crisp #FAF6EE top cut-edge bevel collar (20 tris). */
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
    bevel = 0.020,
  ): void {
    const hx = wx * 0.5;
    const hz = wz * 0.5;
    const ym = Math.max(y0 + (y1 - y0) * 0.55, y1 - bevel);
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

  /** Closed multi-section tube/ribbon with per-side colors (e.g. paper front/back + #FAF6EE cut-edge). */
  addSegmentedPrismBySide(rings: readonly (readonly V3[])[], sideColors: readonly RGB[], capCol: RGB): void {
    const m = rings.length;
    if (m < 2) return;
    const n = rings[0].length;
    for (let s = 0; s < m - 1; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      const mid = centroid([...r0, ...r1]);
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        const col = sideColors[i % sideColors.length];
        this.quadOut(r0[i], r0[ni], r1[ni], r1[i], mid, col);
      }
      if (s === 0) {
        for (let i = 1; i < n - 1; i++) {
          this.triOut(r0[0], r0[i + 1], r0[i], mid, capCol);
        }
      }
      if (s === m - 2) {
        for (let i = 1; i < n - 1; i++) {
          this.triOut(r1[0], r1[i], r1[i + 1], mid, capCol);
        }
      }
    }
  }

  addClosedHoop(
    cx: number,
    cz: number,
    y0: number,
    y1: number,
    rIn: number,
    rOut: number,
    segs: number,
    rotOffset: number,
    outerCol: RGB,
    topCol: RGB,
  ): void {
    for (let i = 0; i < segs; i++) {
      const a0 = rotOffset + (i / segs) * Math.PI * 2;
      const a1 = rotOffset + ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      const ib0: V3 = [cx + rIn * c0, y0, cz + rIn * s0];
      const ib1: V3 = [cx + rIn * c1, y0, cz + rIn * s1];
      const ob0: V3 = [cx + rOut * c0, y0, cz + rOut * s0];
      const ob1: V3 = [cx + rOut * c1, y0, cz + rOut * s1];
      const it0: V3 = [cx + rIn * c0, y1, cz + rIn * s0];
      const it1: V3 = [cx + rIn * c1, y1, cz + rIn * s1];
      const ot0: V3 = [cx + rOut * c0, y1, cz + rOut * s0];
      const ot1: V3 = [cx + rOut * c1, y1, cz + rOut * s1];
      const inside = centroid([ib0, ib1, ob0, ob1, it0, it1, ot0, ot1]);
      this.quadOut(ob0, ob1, ot1, ot0, inside, outerCol);
      this.quadOut(ib1, ib0, it0, it1, inside, outerCol);
      this.quadOut(it0, it1, ot1, ot0, inside, topCol);
      this.quadOut(ib1, ob1, ob0, ib0, inside, outerCol);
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
    const apexFront = xf(0, 0.008, 0.016);
    const apexBack = xf(0, 0.008, -0.016);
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

export function createBrazierAndVines(): BrazierAndVinesAsset {
  const root = new THREE.Group();
  root.name = 'A087_E23_BrazierAndVines';

  const C_EDGE = hexRgb('#FAF6EE');
  const C_SAND_HI = hexRgb('#DFC7AE');
  const C_SAND_MID = hexRgb('#CFAF90');
  const C_SAND_LO = hexRgb('#BA9677');
  const C_PLINTH_TOP = hexRgb('#C86554');
  const C_PLINTH_SIDE = hexRgb('#A84B3C');
  const C_PAD_TOP = hexRgb('#C6BDB3');
  const C_PAD_SIDE = hexRgb('#9E958C');
  const C_WOOD_HI = hexRgb('#945E40');
  const C_WOOD_LO = hexRgb('#76472E');
  const C_IRON = hexRgb('#3E3B40');
  const C_IRON_HI = hexRgb('#524E55');
  const C_BOWL_OUT = hexRgb('#A64E3E');
  const C_BOWL_IN = hexRgb('#743126');
  const C_COAL = hexRgb('#2E292B');
  const C_MAPLE_A = hexRgb('#C84937');
  const C_MAPLE_B = hexRgb('#DF6342');
  const C_MAPLE_C = hexRgb('#E68245');
  const C_BARK = hexRgb('#5E3B2E');
  const C_VINE_HI = hexRgb('#D8C49A');
  const C_VINE_LO = hexRgb('#B99E6F');
  const C_CHAR_DARK = hexRgb('#8C4A32');
  const C_CHAR_AMBER = hexRgb('#E08A4E');
  const C_FLAME_RED = hexRgb('#C85A48');
  const C_FLAME_ORG = hexRgb('#EE964B');
  const C_FLAME_GOLD = hexRgb('#FFD678');

  // ---------------------------------------------------------------------------
  // 1. Static Scene Mesh: Sandstone Archway + Stepped Flagstones + Plinth + Brazier
  // ---------------------------------------------------------------------------
  const staticB = new SolidGeoBuilder();

  // 1a. Left-front Red Plinth (top strictly at y0 = 0.068) + 0.60 x 0.60 m Pad Stone
  const BX = -0.96;
  const BZ = 0.52;
  const Y0_PLINTH = 0.068;
  staticB.addTrimmedBlock(BX, BZ, 1.02, 1.02, 0.0, Y0_PLINTH, C_PLINTH_SIDE, C_PLINTH_TOP, C_EDGE, 0.014);

  const Y_PAD_TOP = 0.128;
  staticB.addTrimmedBlock(BX, BZ, 0.60, 0.60, Y0_PLINTH, Y_PAD_TOP, C_PAD_SIDE, C_PAD_TOP, C_EDGE, 0.016);

  // 1b. Three Progressive Non-Overlapping Stepped Flagstones through Archway
  const AX = 0.24;
  const AZ = -0.38;
  staticB.addTrimmedBlock(AX, 0.58, 1.02, 0.52, 0.0, 0.056, C_SAND_LO, C_SAND_MID, C_EDGE, 0.014);
  staticB.addTrimmedBlock(AX, AZ, 1.32, 0.62, 0.0, 0.124, C_SAND_MID, C_SAND_HI, C_EDGE, 0.016);
  staticB.addTrimmedBlock(AX, -0.98, 1.02, 0.46, 0.0, 0.078, C_SAND_LO, C_SAND_MID, C_EDGE, 0.014);

  // 1c. Multi-layer Warm Ochre Sandstone Archway (#DFC7AE / #CFAF90 / #BA9677 + #FAF6EE trims)
  const Y_SPRING = 1.18;
  const R_IN = 0.66;
  const R_OUT = 1.02;
  const Z_BACK = AZ - 0.26;
  const Z_FRONT = AZ + 0.26;

  for (const side of [-1, 1] as const) {
    const px = AX + side * 0.84;
    staticB.addBox(px, AZ, 0.36, 0.52, 0.0, Y_SPRING - 0.08, C_SAND_LO, C_SAND_MID);
    staticB.addBox(px + side * 0.17, AZ, 0.11, 0.38, 0.0, 0.86, C_SAND_MID, C_SAND_HI);
    staticB.addTrimmedBlock(px, AZ, 0.44, 0.58, Y_SPRING - 0.08, Y_SPRING, C_SAND_MID, C_SAND_HI, C_EDGE, 0.018);
  }

  // Crisp #FAF6EE Inner & Outer Arch Cut-Edge Bevel Strips (proud in Z so all 7 sandstone tops stay visible!)
  const N_VOUSSOIR = 7;
  const innerTrimRings: V3[][] = [];
  const outerFrontTrimRings: V3[][] = [];
  const outerBackTrimRings: V3[][] = [];

  for (let i = 0; i <= N_VOUSSOIR; i++) {
    const th = (i / N_VOUSSOIR) * Math.PI;
    const ct = Math.cos(th);
    const st = Math.sin(th);
    innerTrimRings.push([
      [AX + (R_IN - 0.018) * ct, Y_SPRING + (R_IN - 0.018) * st, AZ],
      [AX + (R_IN + 0.022) * ct, Y_SPRING + (R_IN + 0.022) * st, Z_FRONT + 0.018],
      [AX + (R_IN + 0.022) * ct, Y_SPRING + (R_IN + 0.022) * st, Z_BACK - 0.018],
    ]);
    outerFrontTrimRings.push([
      [AX + (R_OUT + 0.018) * ct, Y_SPRING + (R_OUT + 0.018) * st, Z_FRONT + 0.020],
      [AX + (R_OUT - 0.020) * ct, Y_SPRING + (R_OUT - 0.020) * st, Z_FRONT + 0.020],
      [AX + (R_OUT - 0.008) * ct, Y_SPRING + (R_OUT - 0.008) * st, Z_FRONT - 0.024],
    ]);
    outerBackTrimRings.push([
      [AX + (R_OUT - 0.020) * ct, Y_SPRING + (R_OUT - 0.020) * st, Z_BACK - 0.020],
      [AX + (R_OUT + 0.018) * ct, Y_SPRING + (R_OUT + 0.018) * st, Z_BACK - 0.020],
      [AX + (R_OUT - 0.008) * ct, Y_SPRING + (R_OUT - 0.008) * st, Z_BACK + 0.024],
    ]);
  }
  staticB.addSegmentedPrismBySide(innerTrimRings, [C_EDGE], C_EDGE);
  staticB.addSegmentedPrismBySide(outerFrontTrimRings, [C_EDGE], C_EDGE);
  staticB.addSegmentedPrismBySide(outerBackTrimRings, [C_EDGE], C_EDGE);

  // 7 Wedge Voussoirs (index 3 = proud Apex Keystone 拱顶锁石)
  for (let i = 0; i < N_VOUSSOIR; i++) {
    const isKey = i === 3;
    const th0 = (i / N_VOUSSOIR) * Math.PI + 0.008;
    const th1 = ((i + 1) / N_VOUSSOIR) * Math.PI - 0.008;
    const r0 = isKey ? R_IN - 0.032 : R_IN;
    const r1 = isKey ? R_OUT + 0.095 : R_OUT + (i % 2 === 1 ? 0.022 : 0.0);
    const zf = isKey ? Z_FRONT + 0.038 : Z_FRONT + (i % 2 === 1 ? 0.012 : 0.0);
    const zb = isKey ? Z_BACK - 0.038 : Z_BACK - (i % 2 === 1 ? 0.012 : 0.0);
    const c0 = Math.cos(th0);
    const s0 = Math.sin(th0);
    const c1 = Math.cos(th1);
    const s1 = Math.sin(th1);

    const frontLoop: V3[] = [
      [AX + r0 * c0, Y_SPRING + r0 * s0, zf],
      [AX + r1 * c0, Y_SPRING + r1 * s0, zf],
      [AX + r1 * c1, Y_SPRING + r1 * s1, zf],
      [AX + r0 * c1, Y_SPRING + r0 * s1, zf],
    ];
    const backLoop: V3[] = [
      [AX + r0 * c0, Y_SPRING + r0 * s0, zb],
      [AX + r1 * c0, Y_SPRING + r1 * s0, zb],
      [AX + r1 * c1, Y_SPRING + r1 * s1, zb],
      [AX + r0 * c1, Y_SPRING + r0 * s1, zb],
    ];
    const faceCol = isKey ? C_SAND_HI : i % 2 === 0 ? C_SAND_LO : C_SAND_MID;
    const topCol = isKey ? C_EDGE : i % 2 === 0 ? C_SAND_MID : C_SAND_HI;
    staticB.addFrustum(backLoop, frontLoop, topCol, faceCol, faceCol);
  }

  // 1d. Crooked Red-Maple Twigs & Double-Sided Closed Maple Leaves from outer arch joints
  const addArchTwig = (thJoint: number, dirSign: number, zOff: number): V3 => {
    const rStart = R_OUT - 0.01;
    const p0: V3 = [AX + rStart * Math.cos(thJoint), Y_SPRING + rStart * Math.sin(thJoint), AZ + zOff];
    const p1: V3 = [p0[0] + dirSign * 0.16, p0[1] + 0.14, p0[2] + 0.05];
    const p2: V3 = [p1[0] + dirSign * 0.15, p1[1] + 0.09, p1[2] - 0.04];
    const mkTriRing = (c: V3, r: number): V3[] => [
      [c[0], c[1] + r, c[2]],
      [c[0] - r * 0.86, c[1] - r * 0.5, c[2] + r * 0.6],
      [c[0] + r * 0.86, c[1] - r * 0.5, c[2] - r * 0.6],
    ];
    staticB.addSegmentedPrismBySide([mkTriRing(p0, 0.024), mkTriRing(p1, 0.018), mkTriRing(p2, 0.011)], [C_BARK], C_BARK);
    return p2;
  };

  const tipR1 = addArchTwig((2 / 7) * Math.PI, 1, 0.06);
  staticB.addMapleLeaf(tipR1, 0.35, -0.25, -0.35, 1.38, C_MAPLE_A, C_MAPLE_B);
  staticB.addMapleLeaf(vAdd(tipR1, [-0.11, 0.06, 0.05]), 0.15, 0.18, 0.25, 1.12, C_MAPLE_B, C_MAPLE_C);

  const tipL1 = addArchTwig((5 / 7) * Math.PI, -1, 0.05);
  staticB.addMapleLeaf(tipL1, -0.32, -0.22, 0.38, 1.34, C_MAPLE_B, C_MAPLE_A);

  const tipR2 = addArchTwig((1 / 7) * Math.PI, 1, -0.04);
  staticB.addMapleLeaf(tipR2, 0.52, -0.15, -0.48, 1.20, C_MAPLE_A, C_MAPLE_C);

  // 1e. Tripod Wood-and-Iron Openwork Paper Brazier on the 0.60 x 0.60 m Pad Stone
  staticB.addClosedHoop(BX, BZ, 0.335, 0.382, 0.142, 0.264, 6, Math.PI / 6, C_IRON, C_IRON_HI);
  staticB.addClosedHoop(BX, BZ, 0.545, 0.592, 0.202, 0.282, 6, Math.PI / 6, C_IRON, C_IRON_HI);

  // Three Wooden Legs: twist strictly 0.25 * Math.PI, flared radially outside terracotta bowl
  const TWIST = 0.25 * Math.PI;
  const R_FOOT = 0.250;
  const R_MID = 0.268;
  const R_HEAD = 0.286;
  const mkLegSection = (ang: number, rad: number, y: number, hw: number, ht: number): V3[] => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const tx = -sa;
    const tz = ca;
    const cx = BX + rad * ca;
    const cz = BZ + rad * sa;
    return [
      [cx - ca * hw - tx * ht, y, cz - sa * hw - tz * ht],
      [cx + ca * hw - tx * ht, y, cz + sa * hw - tz * ht],
      [cx + ca * hw + tx * ht, y, cz + sa * hw + tz * ht],
      [cx - ca * hw + tx * ht, y, cz - sa * hw + tz * ht],
    ];
  };
  for (let k = 0; k < 3; k++) {
    const a0 = 0.22 + (k * Math.PI * 2) / 3;
    const s0 = mkLegSection(a0, R_FOOT, Y_PAD_TOP, 0.022, 0.025);
    const s1 = mkLegSection(a0 + TWIST * 0.5, R_MID, 0.362, 0.021, 0.024);
    const s2 = mkLegSection(a0 + TWIST, R_HEAD, 0.598, 0.020, 0.023);
    staticB.addSegmentedPrismBySide([s0, s1, s2], [C_WOOD_LO, C_WOOD_HI, C_WOOD_HI, C_WOOD_LO], C_EDGE);
  }

  // Watertight Hexagonal Terracotta Inner Bowl (#A64E3E + bottom cap + #FAF6EE mouth rim, 60 tris)
  const Y_BOWL_BOT = 0.358;
  const Y_BOWL_FLR = 0.408;
  const Y_RIM_LOW = 0.634;
  const Y_RIM_TOP = 0.664;
  const R_BOT_OUT = 0.140;
  const R_RIM_OUT = 0.220;
  const R_LIP_OUT = 0.228;
  const R_RIM_IN = 0.184;
  const R_FLR_IN = 0.112;

  for (let i = 0; i < 6; i++) {
    const a0 = Math.PI / 6 + (i / 6) * Math.PI * 2;
    const a1 = Math.PI / 6 + ((i + 1) / 6) * Math.PI * 2;
    const pt = (r: number, y: number, a: number): V3 => [BX + r * Math.cos(a), y, BZ + r * Math.sin(a)];

    const cBot0: V3 = [BX, Y_BOWL_BOT, BZ];
    const cFlr0: V3 = [BX, Y_BOWL_FLR, BZ];
    const bOut0 = pt(R_BOT_OUT, Y_BOWL_BOT, a0);
    const bOut1 = pt(R_BOT_OUT, Y_BOWL_BOT, a1);
    const fIn0 = pt(R_FLR_IN, Y_BOWL_FLR, a0);
    const fIn1 = pt(R_FLR_IN, Y_BOWL_FLR, a1);
    const rLowOut0 = pt(R_RIM_OUT, Y_RIM_LOW, a0);
    const rLowOut1 = pt(R_RIM_OUT, Y_RIM_LOW, a1);
    const rTopOut0 = pt(R_LIP_OUT, Y_RIM_TOP, a0);
    const rTopOut1 = pt(R_LIP_OUT, Y_RIM_TOP, a1);
    const rTopIn0 = pt(R_RIM_IN, Y_RIM_TOP, a0);
    const rTopIn1 = pt(R_RIM_IN, Y_RIM_TOP, a1);

    const baseMid: V3 = [BX, (Y_BOWL_BOT + Y_BOWL_FLR) * 0.5, BZ];
    staticB.triOut(cBot0, bOut1, bOut0, baseMid, C_BOWL_IN);
    staticB.triOut(cFlr0, fIn0, fIn1, baseMid, C_COAL);

    const wallMid = centroid([bOut0, bOut1, fIn0, fIn1, rTopOut0, rTopOut1, rTopIn0, rTopIn1]);
    staticB.quadOut(bOut0, bOut1, rLowOut1, rLowOut0, wallMid, C_BOWL_OUT);
    staticB.quadOut(rLowOut0, rLowOut1, rTopOut1, rTopOut0, wallMid, C_EDGE);
    staticB.quadOut(rTopIn0, rTopIn1, rTopOut1, rTopOut0, wallMid, C_EDGE);
    staticB.quadOut(fIn1, fIn0, rTopIn0, rTopIn1, wallMid, C_BOWL_IN);
  }

  // Dark Charcoal Bed inside Terracotta Bowl
  for (const [ox, oy, oz, rad] of [
    [-0.042, 0.436, -0.020, 0.056],
    [0.044, 0.440, 0.028, 0.054],
  ] as const) {
    const cx = BX + ox;
    const cz = BZ + oz;
    staticB.addBipyramid(
      [cx, oy + rad * 0.70, cz],
      [cx, oy - rad * 0.50, cz],
      [
        [cx - rad, oy, cz],
        [cx, oy + 0.005, cz + rad],
        [cx + rad, oy, cz],
        [cx, oy - 0.005, cz - rad],
      ],
      C_COAL,
      C_IRON,
    );
  }

  const staticGeo = staticB.build();
  const paperMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.04,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const staticMesh = new THREE.Mesh(staticGeo, paperMat);
  staticMesh.name = 'StaticArchAndBrazier';
  root.add(staticMesh);

  // ---------------------------------------------------------------------------
  // 2. State 'unlit-blocked': Unlit Paper Fuse + Double-Sided Dry Vine Curtain
  // ---------------------------------------------------------------------------
  const unlitB = new SolidGeoBuilder();
  const mkVineTri = (x: number, y: number, z: number, rx: number, rz: number): V3[] => [
    [x, y, z + rz],
    [x - rx, y, z - rz],
    [x + rx, y, z - rz],
  ];

  // Twisted Cream Paper Fuse Wick inside Bowl
  unlitB.addSegmentedPrismBySide(
    [
      mkVineTri(BX, 0.45, BZ, 0.022, 0.020),
      mkVineTri(BX + 0.015, 0.56, BZ + 0.012, 0.017, 0.016),
      mkVineTri(BX - 0.008, 0.675, BZ + 0.018, 0.010, 0.010),
    ],
    [C_EDGE, C_VINE_HI, C_EDGE],
    C_EDGE,
  );

  // Double-Sided Closed Dry Paper Vine Curtain & Dry Leaf Clusters (#D8C49A / #B99E6F + #FAF6EE cut-edge)
  const vineSpecs: readonly { xTop: number; xMid: number; xBot: number; yTop: number; yBot: number; zOff: number }[] = [
    { xTop: AX - 0.40, xMid: AX - 0.32, xBot: AX - 0.38, yTop: 1.71, yBot: 0.16, zOff: 0.03 },
    { xTop: AX - 0.02, xMid: AX + 0.05, xBot: AX - 0.04, yTop: 1.84, yBot: 0.15, zOff: -0.02 },
    { xTop: AX + 0.38, xMid: AX + 0.30, xBot: AX + 0.36, yTop: 1.72, yBot: 0.16, zOff: 0.03 },
  ];

  for (let vi = 0; vi < vineSpecs.length; vi++) {
    const v = vineSpecs[vi];
    const ym = (v.yTop + v.yBot) * 0.52;
    unlitB.addSegmentedPrismBySide(
      [
        mkVineTri(v.xTop, v.yTop, AZ + v.zOff, 0.042, 0.025),
        mkVineTri(v.xMid, ym, AZ + v.zOff + 0.03, 0.036, 0.022),
        mkVineTri(v.xBot, v.yBot, AZ + v.zOff, 0.020, 0.016),
      ],
      [C_VINE_HI, C_EDGE, C_VINE_LO],
      C_EDGE,
    );

    const lx = v.xMid + (vi % 2 === 0 ? 0.055 : -0.055);
    const ly = ym + (vi === 1 ? -0.18 : 0.16);
    const lz = AZ + v.zOff + 0.032;
    unlitB.addBipyramid(
      [lx, ly, lz + 0.020],
      [lx, ly, lz - 0.020],
      [
        [lx, ly + 0.12, lz],
        [lx + 0.075, ly, lz],
        [lx, ly - 0.13, lz],
        [lx - 0.075, ly, lz],
      ],
      C_VINE_HI,
      C_VINE_LO,
    );
  }

  // Two Cross-Tangled Dry Vines sealing the Archway Opening
  unlitB.addSegmentedPrismBySide(
    [
      mkVineTri(AX - 0.56, 1.42, AZ + 0.04, 0.032, 0.020),
      mkVineTri(AX + 0.02, 1.02, AZ + 0.06, 0.028, 0.018),
      mkVineTri(AX + 0.58, 0.68, AZ + 0.03, 0.022, 0.016),
    ],
    [C_VINE_HI, C_EDGE, C_VINE_LO],
    C_EDGE,
  );
  unlitB.addSegmentedPrismBySide(
    [
      mkVineTri(AX + 0.54, 1.46, AZ - 0.03, 0.030, 0.020),
      mkVineTri(AX - 0.04, 0.88, AZ - 0.05, 0.026, 0.018),
      mkVineTri(AX - 0.56, 0.54, AZ - 0.02, 0.020, 0.015),
    ],
    [C_VINE_LO, C_EDGE, C_VINE_HI],
    C_EDGE,
  );

  const unlitGeo = unlitB.build();
  const unlitBasePos = new Float32Array(unlitGeo.attributes.position.array as Float32Array);
  const unlitBaseCol = new Float32Array(unlitGeo.attributes.color.array as Float32Array);
  const unlitMat = paperMat.clone();
  const unlitMesh = new THREE.Mesh(unlitGeo, unlitMat);
  unlitMesh.name = 'UnlitDryVineCurtain';
  root.add(unlitMesh);

  // ---------------------------------------------------------------------------
  // 3. State 'lit-cleared': Anchored Charred Amber Vine Tips + Origami Flames + Embers
  // ---------------------------------------------------------------------------
  const charredB = new SolidGeoBuilder();
  for (const side of [-1, 1] as const) {
    // Upper corner charred vine rooted directly into inner arch intrados at theta = pi/2 - side * 0.95
    const thAnchor = Math.PI * 0.5 - side * 0.96;
    const xRoot = AX + (R_IN + 0.01) * Math.cos(thAnchor);
    const yRoot = Y_SPRING + (R_IN + 0.01) * Math.sin(thAnchor);
    charredB.addSegmentedPrismBySide(
      [
        mkVineTri(xRoot, yRoot, AZ + 0.02, 0.038, 0.024),
        mkVineTri(xRoot - side * 0.08, yRoot - 0.22, AZ + 0.06, 0.030, 0.020),
        mkVineTri(xRoot + side * 0.02, yRoot - 0.14, AZ + 0.12, 0.018, 0.015),
      ],
      [C_CHAR_DARK, C_CHAR_AMBER, C_CHAR_DARK],
      C_CHAR_AMBER,
    );
    // Lower pier-side curled amber vine tip rooted directly into inner pier face (AX + side * 0.66)
    const xPier = AX + side * 0.66;
    charredB.addSegmentedPrismBySide(
      [
        mkVineTri(xPier, 1.12, AZ - 0.02, 0.034, 0.022),
        mkVineTri(xPier - side * 0.09, 0.92, AZ + 0.04, 0.024, 0.018),
        mkVineTri(xPier - side * 0.02, 0.99, AZ + 0.10, 0.015, 0.014),
      ],
      [C_CHAR_AMBER, C_CHAR_DARK, C_CHAR_AMBER],
      C_CHAR_AMBER,
    );
  }
  const charredGeo = charredB.build();
  const charredMesh = new THREE.Mesh(charredGeo, paperMat);
  charredMesh.name = 'CharredAmberVineTips';
  root.add(charredMesh);

  // Double-Sided Closed Origami Flame Cluster (#C85A48 / #EE964B / #FFD678)
  const flameB = new SolidGeoBuilder();
  const addFlameTongue = (ox: number, oz: number, yBase: number, h: number, w: number, colFront: RGB, colBack: RGB) => {
    const cx = BX + ox;
    const cz = BZ + oz;
    const ym = yBase + h * 0.34;
    flameB.addBipyramid(
      [cx + ox * 0.25, yBase + h, cz + oz * 0.25],
      [cx, yBase, cz],
      [
        [cx - w, ym, cz],
        [cx, ym + 0.02, cz + w],
        [cx + w, ym, cz],
        [cx, ym - 0.01, cz - w],
      ],
      colFront,
      colBack,
    );
  };
  addFlameTongue(0.0, 0.0, 0.45, 0.56, 0.106, C_FLAME_GOLD, C_FLAME_ORG);
  addFlameTongue(-0.074, 0.042, 0.46, 0.40, 0.076, C_FLAME_RED, C_FLAME_ORG);
  addFlameTongue(0.076, 0.036, 0.46, 0.42, 0.078, C_FLAME_ORG, C_FLAME_RED);
  addFlameTongue(0.012, -0.076, 0.46, 0.38, 0.074, C_FLAME_RED, C_FLAME_GOLD);

  const flameGeo = flameB.build();
  const flameBasePos = new Float32Array(flameGeo.attributes.position.array as Float32Array);
  const flameMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.0,
    emissive: new THREE.Color('#8A3318'),
    emissiveIntensity: 0.55,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.name = 'OrigamiFlameCluster';
  root.add(flameMesh);

  // Spiraling Ember Red-Maple Leaves above Lit Brazier
  const emberB = new SolidGeoBuilder();
  emberB.addMapleLeaf([0.16, 0.96, 0.04], 0.4, 0.35, -0.25, 0.74, C_MAPLE_B, C_FLAME_GOLD);
  emberB.addMapleLeaf([-0.14, 1.16, -0.06], -1.2, -0.28, 0.35, 0.66, C_FLAME_GOLD, C_MAPLE_A);
  emberB.addMapleLeaf([0.05, 1.34, 0.12], 2.1, 0.22, 0.40, 0.58, C_MAPLE_C, C_EDGE);
  const emberGeo = emberB.build();
  const emberMesh = new THREE.Mesh(emberGeo, flameMat);
  emberMesh.position.set(BX, 0, BZ);
  emberMesh.name = 'SwirlingEmberLeaves';
  root.add(emberMesh);

  // ---------------------------------------------------------------------------
  // 4. State Machine, Dynamic Animation (with computeVertexNormals) & Navigation
  // ---------------------------------------------------------------------------
  let currentState: BrazierAndVinesState = 'unlit-blocked';
  let litBlend = 0;
  let disposed = false;

  const smooth01 = (v: number): number => {
    const u = Math.max(0, Math.min(1, v));
    return u * u * (3 - 2 * u);
  };

  const deformBurningVines = (p: number, elapsed: number): void => {
    const posAttr = unlitGeo.attributes.position as THREE.BufferAttribute;
    const colAttr = unlitGeo.attributes.color as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const carr = colAttr.array as Float32Array;
    const q = smooth01(p);
    const shrink = 1 - q;
    const glow = Math.sin(Math.PI * Math.min(1, p / 0.42)) * (1 - smooth01((p - 0.30) / 0.18));
    const charMix = smooth01((p - 0.10) / 0.50);

    for (let i = 0; i < arr.length; i += 3) {
      const bx0 = unlitBasePos[i];
      const by0 = unlitBasePos[i + 1];
      const bz0 = unlitBasePos[i + 2];
      if (bz0 < 0.1) {
        const hangFactor = Math.max(0, (1.72 - by0) / 1.55);
        const sway = Math.sin(elapsed * 2.1 + bx0 * 3.5) * 0.022 * hangFactor * hangFactor * shrink;
        const anchorX = AX + (bx0 - AX) * 0.35;
        const anchorY = 1.48;
        arr[i] = anchorX + (bx0 - anchorX) * shrink + sway * 0.6 + (bx0 - AX) * 0.16 * q;
        arr[i + 1] = anchorY + (by0 - anchorY) * shrink + 0.24 * q;
        arr[i + 2] = AZ + (bz0 - AZ) * shrink + sway + 0.10 * q;
      } else {
        arr[i] = BX + (bx0 - BX) * shrink;
        arr[i + 1] = 0.46 + (by0 - 0.46) * shrink;
        arr[i + 2] = BZ + (bz0 - BZ) * shrink;
      }
      for (let d = 0; d < 3; d++) {
        const baseC = unlitBaseCol[i + d];
        const charred = baseC + (C_COAL[d] - baseC) * charMix;
        carr[i + d] = charred + (C_FLAME_ORG[d] - charred) * glow;
      }
    }
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    unlitGeo.computeVertexNormals();
  };

  const applyVisibilityAndScale = (b: number, elapsed = 0) => {
    const clamped = Math.max(0, Math.min(1, b));
    litBlend = clamped;
    const q = smooth01(clamped);
    const vineOpacity = clamped <= 0 ? 1 : clamped >= 1 ? 0 : 1 - (0.12 * q + 0.88 * smooth01((clamped - 0.18) / 0.82));
    const burning = clamped > 0 && clamped < 1;
    if (unlitMat.transparent !== burning) {
      unlitMat.transparent = burning;
      unlitMat.needsUpdate = true;
    }
    unlitMat.depthWrite = clamped < 0.55;
    unlitMat.opacity = vineOpacity;
    unlitMesh.visible = clamped < 1;
    unlitMesh.scale.set(1, 1, 1);
    if (unlitMesh.visible) {
      deformBurningVines(clamped, elapsed);
    }

    const showLit = clamped > 0 || currentState === 'lit-cleared';
    charredMesh.visible = showLit;
    flameMesh.visible = showLit;
    emberMesh.visible = showLit;

    const stubScale = smooth01((clamped - 0.20) / 0.80);
    charredMesh.scale.setScalar(Math.max(0.001, stubScale));
    const flameScale = currentState === 'lit-cleared' ? 1 : Math.max(0.001, q);
    flameMesh.scale.set(1, flameScale, 1);
    emberMesh.scale.setScalar(flameScale);
  };

  const setState = (state: BrazierAndVinesState, blend = 1): void => {
    if (disposed) return;
    if (!BRAZIER_AND_VINES_STATES.includes(state)) return;
    currentState = state;
    const target = state === 'lit-cleared' ? 1 : 0;
    const b = Math.max(0, Math.min(1, blend));
    applyVisibilityAndScale(target === 1 ? b : 1 - b);
  };

  const update = (dt: number, elapsed: number): void => {
    if (disposed) return;

    if (currentState === 'lit-cleared' && litBlend < 1 && dt > 0) {
      applyVisibilityAndScale(Math.min(1, litBlend + dt / BRAZIER_VINE_BURN_SECONDS), elapsed);
    } else if (unlitMesh.visible) {
      deformBurningVines(litBlend, elapsed);
    }

    if (flameMesh.visible) {
      const fAttr = flameGeo.attributes.position as THREE.BufferAttribute;
      const fArr = fAttr.array as Float32Array;
      for (let i = 0; i < fArr.length; i += 3) {
        const x0 = flameBasePos[i];
        const y0 = flameBasePos[i + 1];
        const z0 = flameBasePos[i + 2];
        const hNorm = Math.max(0, (y0 - 0.45) / 0.56);
        const waveX = Math.sin(elapsed * 7.2 + y0 * 11.0 + z0 * 9.0) * 0.024 * hNorm;
        const waveZ = Math.cos(elapsed * 6.4 + y0 * 10.0 + x0 * 8.0) * 0.022 * hNorm;
        const pulseY = Math.sin(elapsed * 9.5 + (x0 - BX) * 14.0) * 0.026 * hNorm;
        fArr[i] = x0 + waveX;
        fArr[i + 1] = y0 + pulseY;
        fArr[i + 2] = z0 + waveZ;
      }
      fAttr.needsUpdate = true;
      flameGeo.computeVertexNormals();

      emberMesh.rotation.y = elapsed * 1.35;
      emberMesh.position.set(BX, Math.sin(elapsed * 3.2) * 0.045 * litBlend, BZ);
    }
  };

  setState('unlit-blocked', 1);

  const getNavigationMeta = (): BrazierNavigationMeta => {
    const blocked = currentState === 'unlit-blocked' || litBlend < 1;
    const colliders: NavigationCollider[] = [
      {
        id: 'brazier-tripod-and-pad',
        kind: 'cylinder',
        center: [BX, 0.36, BZ],
        radius: 0.34,
        height: 0.72,
        solid: true,
      },
      {
        id: 'arch-pier-left',
        kind: 'box',
        center: [AX - 0.86, 0.62, AZ],
        size: [0.46, 1.24, 0.60],
        solid: true,
      },
      {
        id: 'arch-pier-right',
        kind: 'box',
        center: [AX + 0.86, 0.62, AZ],
        size: [0.46, 1.24, 0.60],
        solid: true,
      },
    ];
    if (blocked) {
      colliders.push({
        id: 'dry-vine-curtain-blocker',
        kind: 'box',
        center: [AX, 0.98, AZ],
        size: [1.30, 1.72, 0.28],
        solid: true,
      });
    }

    const walkableSurfaces: WalkableSurface[] = [
      { id: 'red-plinth-terrace', y: Y0_PLINTH, minXZ: [BX - 0.51, BZ - 0.51], maxXZ: [BX + 0.51, BZ + 0.51], material: 'earth' },
      { id: 'step-front', y: 0.056, minXZ: [AX - 0.51, 0.32], maxXZ: [AX + 0.51, 0.84], material: 'stone' },
      { id: 'step-arch-sill', y: 0.124, minXZ: [AX - 0.66, AZ - 0.31], maxXZ: [AX + 0.66, AZ + 0.31], material: 'stone' },
      { id: 'step-rear-exit', y: 0.078, minXZ: [AX - 0.51, -1.21], maxXZ: [AX + 0.51, -0.75], material: 'stone' },
    ];

    const anchors: AssetAnchor[] = [
      { id: 'brazier-ignite-socket', position: [BX, 0.664, BZ], yaw: 0 },
      { id: 'arch-front-approach', position: [AX, 0.056, 0.62], yaw: Math.PI },
      { id: 'arch-rear-passage', position: [AX, 0.078, -0.98], yaw: 0 },
    ];

    return {
      assetId: 'A087',
      code: 'E23',
      state: currentState,
      blocked,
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
    unlitGeo.dispose();
    charredGeo.dispose();
    flameGeo.dispose();
    emberGeo.dispose();
    paperMat.dispose();
    unlitMat.dispose();
    flameMat.dispose();
    root.clear();
  };

  return {
    id: 'A087',
    code: 'E23',
    name: 'Red Brazier & Dry Vines (Two-State)',
    root,
    states: BRAZIER_AND_VINES_STATES,
    getState: () => currentState,
    setState,
    update,
    getNavigationMeta,
    dispose,
  };
}

export const createEnvironmentAsset = createBrazierAndVines;
