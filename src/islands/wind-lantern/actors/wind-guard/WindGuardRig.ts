/**
 * A011 巡风卫 (Wind Guard) — 100% Procedural Origami Skinned Character Rig & ActorAdapter
 * Island: Wind Lantern Island (风灯岛 · 逆风走廊)
 *
 * Coordinate contract:
 * - Metric units (m), +Y up, +Z forward (Compass 'S' at yaw = 0), ground anchor strictly at (0, 0, 0).
 * - Standing height ~1.15 m (broad crescent origami plume peak ~1.148 m, wide diamond helmet ~1.018 m).
 * - Strict budget: 400–1,200 tris (target 820–1,080), 17 bones (1 ground root + 16 deform skinned bones),
 *   exact 2 FrontSide materials (surfaceMaterial flatShading:true, cutEdgeMaterial flatShading:false),
 *   exact 2 batched THREE.SkinnedMesh draw calls bound to one shared THREE.Skeleton.
 * - Zero world translation inside rig clips, zero auto-triggered telegraph/hitFlash inside rig clips,
 *   zero combat damage/collision/ground-indicator logic inside rig, zero inter-part mesh penetration.
 */

import * as THREE from 'three';
import {
  ACTOR_ADAPTER_ABI,
  defineActor,
  type ActorAdapter,
  type AuthoredActor,
} from '../../../../actors/assetAdapter';
import type { GameState, Pawn } from '../../../../game/contract';

export type Vec3Tuple = [number, number, number];

export const WIND_GUARD_BONE_NAMES = [
  'root_ground',
  'pelvis',
  'torso',
  'head',
  'crest_plume',
  'cape_l',
  'cape_r',
  'shoulder_l',
  'forearm_l',
  'shield_l',
  'shoulder_r',
  'forearm_r',
  'blade_r',
  'thigh_l',
  'foot_l',
  'thigh_r',
  'foot_r',
] as const;

export type WindGuardBoneName = (typeof WIND_GUARD_BONE_NAMES)[number];

export const WIND_GUARD_CLIP_NAMES = [
  'idle',
  'move',
  'turn',
  'charge',
  'attack',
  'hit',
  'recover',
  'defeat',
] as const;

export type WindGuardClipName = (typeof WIND_GUARD_CLIP_NAMES)[number];

export const WIND_GUARD_SOCKET_NAMES = [
  'ground',
  'soleL',
  'soleR',
  'strike',
  'weak',
  'head',
  'shieldFace',
  'bladeTip',
] as const;

export type WindGuardSocketName = (typeof WIND_GUARD_SOCKET_NAMES)[number];

export const COMPASS_DIRECTIONS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'] as const;
export type CompassDirection = (typeof COMPASS_DIRECTIONS)[number];

export const COMPASS_YAW_RAD: Readonly<Record<CompassDirection, number>> = {
  S: 0,
  SE: Math.PI * 0.25,
  E: Math.PI * 0.5,
  NE: Math.PI * 0.75,
  N: Math.PI,
  NW: Math.PI * 1.25,
  W: Math.PI * 1.5,
  SW: Math.PI * 1.75,
};

export interface WindGuardClipSpec {
  readonly name: WindGuardClipName;
  readonly durationSec: number;
  readonly loop: boolean;
}

export const WIND_GUARD_CLIP_SPECS: Readonly<Record<WindGuardClipName, WindGuardClipSpec>> = {
  idle: { name: 'idle', durationSec: 1.6, loop: true },
  move: { name: 'move', durationSec: 0.8, loop: true },
  turn: { name: 'turn', durationSec: 0.55, loop: false },
  charge: { name: 'charge', durationSec: 0.65, loop: false },
  attack: { name: 'attack', durationSec: 0.75, loop: false },
  hit: { name: 'hit', durationSec: 0.45, loop: false },
  recover: { name: 'recover', durationSec: 0.65, loop: false },
  defeat: { name: 'defeat', durationSec: 1.1, loop: false },
};

export interface WindGuardPlayOptions {
  loop?: boolean;
  speed?: number;
  blendSec?: number;
  startNormalized?: number;
}

export interface WindGuardSurfaceFeedback {
  telegraph?: number;
  hitFlash?: number;
}

export interface WindGuardBudgetStats {
  triangles: number;
  surfaceTriangles: number;
  cutEdgeTriangles: number;
  vertices: number;
  bones: number;
  deformBones: number;
  materials: number;
  drawCalls: number;
  clips: WindGuardClipName[];
  sockets: WindGuardSocketName[];
}

export interface WindGuardRigOptions {
  entityId?: string;
  initialClip?: WindGuardClipName;
}

const PALETTE = {
  helmTop: '#EAE1CF',
  helmMid: '#DDD2BE',
  helmLow: '#C8BCA6',
  visorDark: '#322B2C',
  visorDeep: '#262021',
  eyeGlow: '#FFF4D2',
  cutEdge: '#FAF6EE',
  scarfDeep: '#3F7E8B',
  scarfBright: '#5596A3',
  capeDeep: '#43818E',
  capeLight: '#78B3BF',
  armorLight: '#E5DCC9',
  armorMid: '#D8CCB6',
  skirtMain: '#E2D7C3',
  skirtShade: '#CFC2AC',
  underHem: '#46838F',
  bootUpper: '#594745',
  bootSole: '#433534',
  shieldFrame: '#ECD7A6',
  shieldRim: '#D9C089',
  shieldTeal: '#357584',
  shieldCyan: '#7EB8C3',
  shieldBack: '#C8B796',
  strapBrown: '#6A534B',
  bladeBody: '#F5EFE2',
  bladeSpine: '#7EB8C3',
  bladeGold: '#D6AF6A',
} as const;

type WeightSpec = WindGuardBoneName | ReadonlyArray<readonly [WindGuardBoneName, number]>;

interface WeightedVertex {
  p: Vec3Tuple;
  w: WeightSpec;
}

interface RawBatch {
  pos: number[];
  col: number[];
  skinIdx: number[];
  skinWgt: number[];
  faceNormals: number[];
}

function makeBatch(): RawBatch {
  return { pos: [], col: [], skinIdx: [], skinWgt: [], faceNormals: [] };
}

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const smooth01 = (v: number): number => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};

const vAdd = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vSub = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vScale = (a: Vec3Tuple, s: number): Vec3Tuple => [a[0] * s, a[1] * s, a[2] * s];
const vMix = (a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const vCross = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vDot = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vLen = (a: Vec3Tuple): number => Math.hypot(a[0], a[1], a[2]);
const vNorm = (a: Vec3Tuple): Vec3Tuple => {
  const l = vLen(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
const vCentroid = (pts: ReadonlyArray<Vec3Tuple>): Vec3Tuple => {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  const inv = pts.length > 0 ? 1 / pts.length : 1;
  return [x * inv, y * inv, z * inv];
};

const wv = (p: Vec3Tuple, w: WeightSpec): WeightedVertex => ({ p, w });
const bw = (
  a: WindGuardBoneName,
  b: WindGuardBoneName,
  t: number
): ReadonlyArray<readonly [WindGuardBoneName, number]> => [
  [a, 1 - t],
  [b, t],
];

const colorCache = new Map<string, Vec3Tuple>();
const scratchColor = new THREE.Color();
function linearRgb(hex: string): Vec3Tuple {
  let c = colorCache.get(hex);
  if (!c) {
    scratchColor.set(hex);
    c = [scratchColor.r, scratchColor.g, scratchColor.b];
    colorCache.set(hex, c);
  }
  return c;
}

/** 2D convex polygon half-plane clipper: keeps points where nx*x + ny*y - offset >= 0 */
function clipPoly2D(
  poly: ReadonlyArray<readonly [number, number]>,
  nx: number,
  ny: number,
  offset: number
): [number, number][] {
  const out: [number, number][] = [];
  const n = poly.length;
  if (n === 0) return out;
  for (let i = 0; i < n; i++) {
    const cur = poly[i];
    const nxt = poly[(i + 1) % n];
    const dCur = nx * cur[0] + ny * cur[1] - offset;
    const dNxt = nx * nxt[0] + ny * nxt[1] - offset;
    const inCur = dCur >= -1e-7;
    const inNxt = dNxt >= -1e-7;
    if (inCur && inNxt) {
      out.push([nxt[0], nxt[1]]);
    } else if (inCur && !inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + (nxt[0] - cur[0]) * t, cur[1] + (nxt[1] - cur[1]) * t]);
    } else if (!inCur && inNxt) {
      const t = dCur / (dCur - dNxt);
      out.push([cur[0] + (nxt[0] - cur[0]) * t, cur[1] + (nxt[1] - cur[1]) * t]);
      out.push([nxt[0], nxt[1]]);
    }
  }
  const cleaned: [number, number][] = [];
  for (const pt of out) {
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) > 1e-4) {
      cleaned.push(pt);
    }
  }
  if (
    cleaned.length > 1 &&
    Math.hypot(
      cleaned[0][0] - cleaned[cleaned.length - 1][0],
      cleaned[0][1] - cleaned[cleaned.length - 1][1]
    ) <= 1e-4
  ) {
    cleaned.pop();
  }
  return cleaned;
}

interface BoneRestSpec {
  name: WindGuardBoneName;
  parent: WindGuardBoneName | null;
  pos: Vec3Tuple;
}

/**
 * 17 bones total: 1 ground root anchor (`root_ground`) + 16 active deform skinned bones.
 * Note: `forearm_l` & `shield_l` are positioned cleanly forward (+Z) & outward (+X) so the kite shield
 * sits securely on the left forearm with zero 3D intersection against helmet/visor/scarf across all 8 clips.
 */
const BONE_REST_SPECS: ReadonlyArray<BoneRestSpec> = [
  { name: 'root_ground', parent: null, pos: [0.0, 0.0, 0.0] },
  { name: 'pelvis', parent: 'root_ground', pos: [0.0, 0.28, 0.0] },
  { name: 'torso', parent: 'pelvis', pos: [0.0, 0.42, 0.0] },
  { name: 'head', parent: 'torso', pos: [0.0, 0.585, 0.01] },
  { name: 'crest_plume', parent: 'head', pos: [0.025, 0.975, 0.005] },
  { name: 'cape_l', parent: 'torso', pos: [0.068, 0.542, -0.15] },
  { name: 'cape_r', parent: 'torso', pos: [-0.068, 0.542, -0.15] },
  { name: 'shoulder_l', parent: 'torso', pos: [0.19, 0.522, 0.02] },
  { name: 'forearm_l', parent: 'shoulder_l', pos: [0.258, 0.388, 0.122] },
  { name: 'shield_l', parent: 'forearm_l', pos: [0.292, 0.372, 0.284] },
  { name: 'shoulder_r', parent: 'torso', pos: [-0.19, 0.522, 0.005] },
  { name: 'forearm_r', parent: 'shoulder_r', pos: [-0.268, 0.388, 0.042] },
  { name: 'blade_r', parent: 'forearm_r', pos: [-0.29, 0.348, 0.092] },
  { name: 'thigh_l', parent: 'pelvis', pos: [0.15, 0.255, 0.0] },
  { name: 'foot_l', parent: 'thigh_l', pos: [0.15, 0.085, 0.015] },
  { name: 'thigh_r', parent: 'pelvis', pos: [-0.15, 0.255, 0.0] },
  { name: 'foot_r', parent: 'thigh_r', pos: [-0.15, 0.085, 0.015] },
];

const SOCKET_REST_SPECS: Readonly<
  Record<WindGuardSocketName, { bone: WindGuardBoneName; worldPos: Vec3Tuple }>
> = {
  ground: { bone: 'root_ground', worldPos: [0.0, 0.0, 0.0] },
  soleL: { bone: 'foot_l', worldPos: [0.15, 0.0, 0.025] },
  soleR: { bone: 'foot_r', worldPos: [-0.15, 0.0, 0.025] },
  strike: { bone: 'blade_r', worldPos: [-0.29, 0.378, 0.345] },
  weak: { bone: 'torso', worldPos: [-0.04, 0.465, -0.145] },
  head: { bone: 'head', worldPos: [0.0, 0.82, 0.04] },
  shieldFace: { bone: 'shield_l', worldPos: [0.33, 0.378, 0.328] },
  bladeTip: { bone: 'blade_r', worldPos: [-0.29, 0.435, 0.455] },
};

class OrigamiGeometryBuilder {
  readonly surface = makeBatch();
  readonly cutEdge = makeBatch();
  private readonly boneIndex: Record<WindGuardBoneName, number>;

  constructor(boneIndex: Record<WindGuardBoneName, number>) {
    this.boneIndex = boneIndex;
  }

  private pushVertex(batch: RawBatch, v: WeightedVertex, rgb: Vec3Tuple, fn: Vec3Tuple): void {
    batch.pos.push(v.p[0], v.p[1], v.p[2]);
    batch.col.push(rgb[0], rgb[1], rgb[2]);
    batch.faceNormals.push(fn[0], fn[1], fn[2]);

    if (typeof v.w === 'string') {
      const idx = this.boneIndex[v.w];
      batch.skinIdx.push(idx, 0, 0, 0);
      batch.skinWgt.push(1, 0, 0, 0);
    } else {
      let sum = 0;
      for (const item of v.w) sum += item[1];
      const inv = sum > 1e-8 ? 1 / sum : 1;
      for (let k = 0; k < 4; k++) {
        const entry = v.w[k];
        if (entry) {
          batch.skinIdx.push(this.boneIndex[entry[0]]);
          batch.skinWgt.push(entry[1] * inv);
        } else {
          batch.skinIdx.push(0);
          batch.skinWgt.push(0);
        }
      }
    }
  }

  /**
   * Emits a single FrontSide-verified triangle. Automatically orders (b, c) so
   * cross(b - a, c - a) aligns with outHint, guaranteeing 100% outward CCW normals.
   */
  tri(
    isCutEdge: boolean,
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    hex: string,
    outHint: Vec3Tuple,
    tint = 1
  ): void {
    const ab = vSub(b.p, a.p);
    const ac = vSub(c.p, a.p);
    const rawN = vCross(ab, ac);
    const len = vLen(rawN);
    if (len < 1e-8) return;

    let vB = b;
    let vC = c;
    let fn: Vec3Tuple = [rawN[0] / len, rawN[1] / len, rawN[2] / len];
    if (vDot(fn, outHint) < 0) {
      vB = c;
      vC = b;
      fn = [-fn[0], -fn[1], -fn[2]];
    }

    const base = linearRgb(hex);
    const rgb: Vec3Tuple = [
      clamp(base[0] * tint, 0, 1),
      clamp(base[1] * tint, 0, 1),
      clamp(base[2] * tint, 0, 1),
    ];
    const batch = isCutEdge ? this.cutEdge : this.surface;
    this.pushVertex(batch, a, rgb, fn);
    this.pushVertex(batch, vB, rgb, fn);
    this.pushVertex(batch, vC, rgb, fn);
  }

  quad(
    isCutEdge: boolean,
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    d: WeightedVertex,
    hex: string,
    outHint: Vec3Tuple,
    tint = 1
  ): void {
    if (vLen(vSub(c.p, a.p)) <= vLen(vSub(d.p, b.p))) {
      this.tri(isCutEdge, a, b, c, hex, outHint, tint);
      this.tri(isCutEdge, a, c, d, hex, outHint, tint);
    } else {
      this.tri(isCutEdge, b, c, d, hex, outHint, tint);
      this.tri(isCutEdge, b, d, a, hex, outHint, tint);
    }
  }

  /** Closed convex/star loft along ordered cross-section rings with optional endcaps. */
  loftRings(
    isCutEdge: boolean,
    rings: ReadonlyArray<ReadonlyArray<WeightedVertex>>,
    colors: ReadonlyArray<string>,
    capStart = true,
    capEnd = true
  ): void {
    const rCount = rings.length;
    if (rCount < 2) return;
    const segs = rings[0].length;
    const centers = rings.map((r) => vCentroid(r.map((v) => v.p)));

    for (let j = 0; j < rCount - 1; j++) {
      const r0 = rings[j];
      const r1 = rings[j + 1];
      const midCenter = vMix(centers[j], centers[j + 1], 0.5);
      const col = colors[Math.min(j, colors.length - 1)];
      for (let i = 0; i < segs; i++) {
        const ni = (i + 1) % segs;
        const qCenter = vCentroid([r0[i].p, r0[ni].p, r1[ni].p, r1[i].p]);
        const out = vNorm(vSub(qCenter, midCenter));
        const tint = 0.97 + ((i + j) % 3) * 0.022;
        this.quad(isCutEdge, r0[i], r0[ni], r1[ni], r1[i], col, out, tint);
      }
    }

    if (capStart) {
      const r0 = rings[0];
      const axisOut = vNorm(vSub(centers[0], centers[1]));
      const c0 = wv(centers[0], r0[0].w);
      for (let i = 0; i < segs; i++) {
        this.tri(isCutEdge, c0, r0[i], r0[(i + 1) % segs], colors[0], axisOut, 0.92);
      }
    }

    if (capEnd) {
      const rLast = rings[rCount - 1];
      const axisOut = vNorm(vSub(centers[rCount - 1], centers[rCount - 2]));
      const cEnd = wv(centers[rCount - 1], rLast[0].w);
      const colEnd = colors[colors.length - 1];
      for (let i = 0; i < segs; i++) {
        this.tri(isCutEdge, cEnd, rLast[i], rLast[(i + 1) % segs], colEnd, axisOut, 1.03);
      }
    }
  }

  /**
   * Extrudes a tangent-orthogonal mitered 2-facet chevron 3D paper cut-edge ridge along an
   * open or closed path. Computes true lateral normal `cross(edgeTangent, nOut)` per segment
   * and miter bisectors at joints so every edge (horizontal, diagonal, or vertical) maintains
   * uniform crisp width with zero collapse and zero coplanar self-overlap!
   */
  cutEdgeStrip(
    path: ReadonlyArray<WeightedVertex>,
    outDir: Vec3Tuple,
    halfWidth: number,
    thickness: number,
    hex: string = PALETTE.cutEdge,
    closed = false
  ): void {
    const n = path.length;
    if (n < 2) return;
    const nOut = vNorm(outDir);

    // Compute per-segment lateral vector perpendicular to both segment tangent and nOut
    const segCount = closed ? n : n - 1;
    const segLat: Vec3Tuple[] = [];
    for (let i = 0; i < segCount; i++) {
      const p0 = path[i].p;
      const p1 = path[(i + 1) % n].p;
      const tang = vNorm(vSub(p1, p0));
      let lat = vCross(tang, nOut);
      if (vLen(lat) < 1e-5) {
        lat = Math.abs(nOut[1]) < 0.9 ? vCross([0, 1, 0], nOut) : vCross([1, 0, 0], nOut);
      }
      segLat.push(vNorm(lat));
    }

    // Compute mitered lateral offset vector at each vertex
    const sections = path.map((node, i) => {
      let miter: Vec3Tuple;
      let refLat: Vec3Tuple;
      if (closed) {
        const lPrev = segLat[(i - 1 + n) % n];
        const lNext = segLat[i];
        refLat = lNext;
        const sum = vAdd(lPrev, lNext);
        miter = vLen(sum) > 1e-4 ? vNorm(sum) : lNext;
      } else if (i === 0) {
        miter = segLat[0];
        refLat = segLat[0];
      } else if (i === n - 1) {
        miter = segLat[segCount - 1];
        refLat = segLat[segCount - 1];
      } else {
        const lPrev = segLat[i - 1];
        const lNext = segLat[i];
        refLat = lNext;
        const sum = vAdd(lPrev, lNext);
        miter = vLen(sum) > 1e-4 ? vNorm(sum) : lNext;
      }

      const miterScale = 1 / Math.max(0.62, Math.abs(vDot(miter, refLat)));
      const wLat = vScale(miter, halfWidth * miterScale);
      const p = node.p;
      return {
        left: wv(vAdd(p, vAdd(vScale(wLat, -1), vScale(nOut, 0.0018))), node.w),
        crest: wv(vAdd(p, vScale(nOut, thickness + 0.002)), node.w),
        right: wv(vAdd(p, vAdd(wLat, vScale(nOut, 0.0018))), node.w),
      };
    });

    for (let i = 0; i < segCount; i++) {
      const a = sections[i];
      const b = sections[(i + 1) % n];
      const lat = segLat[i];
      const outLeft = vNorm(vAdd(nOut, vScale(lat, -0.78)));
      const outRight = vNorm(vAdd(nOut, vScale(lat, 0.78)));
      this.quad(true, a.left, b.left, b.crest, a.crest, hex, outLeft);
      this.quad(true, a.crest, b.crest, b.right, a.right, hex, outRight);
    }
  }

  /** Builds a closed thickened two-sided origami plate from front & back perimeter loops. */
  thickPlate(
    isCutEdge: boolean,
    frontLoop: ReadonlyArray<WeightedVertex>,
    backLoop: ReadonlyArray<WeightedVertex>,
    frontOut: Vec3Tuple,
    frontHex: string,
    backHex: string,
    rimHex: string,
    frontApex?: WeightedVertex
  ): void {
    const n = frontLoop.length;
    if (n < 3) return;
    const fCenter = frontApex ?? wv(vCentroid(frontLoop.map((v) => v.p)), frontLoop[0].w);
    const bCenter = wv(vCentroid(backLoop.map((v) => v.p)), backLoop[0].w);
    const backOut = vScale(frontOut, -1);
    const plateCenter = vMix(fCenter.p, bCenter.p, 0.5);

    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      const tint = 0.975 + (i % 3) * 0.02;
      this.tri(isCutEdge, fCenter, frontLoop[i], frontLoop[ni], frontHex, frontOut, tint);
      this.tri(isCutEdge, bCenter, backLoop[i], backLoop[ni], backHex, backOut, 0.94);
      const wallMid = vCentroid([
        frontLoop[i].p,
        frontLoop[ni].p,
        backLoop[ni].p,
        backLoop[i].p,
      ]);
      const wallOut = vNorm(vSub(wallMid, plateCenter));
      this.quad(
        isCutEdge,
        frontLoop[i],
        frontLoop[ni],
        backLoop[ni],
        backLoop[i],
        rimHex,
        wallOut,
        0.95
      );
    }
  }

  static toBufferGeometry(batch: RawBatch, angleCosThreshold: number): THREE.BufferGeometry {
    const geom = new THREE.BufferGeometry();
    const vertCount = batch.pos.length / 3;

    const buckets = new Map<string, number[]>();
    for (let i = 0; i < vertCount; i++) {
      const kx = Math.round(batch.pos[i * 3] * 2000);
      const ky = Math.round(batch.pos[i * 3 + 1] * 2000);
      const kz = Math.round(batch.pos[i * 3 + 2] * 2000);
      const key = `${kx},${ky},${kz}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(i);
    }

    const normals = new Float32Array(batch.pos.length);
    for (let i = 0; i < vertCount; i++) {
      const fnx = batch.faceNormals[i * 3];
      const fny = batch.faceNormals[i * 3 + 1];
      const fnz = batch.faceNormals[i * 3 + 2];

      const kx = Math.round(batch.pos[i * 3] * 2000);
      const ky = Math.round(batch.pos[i * 3 + 1] * 2000);
      const kz = Math.round(batch.pos[i * 3 + 2] * 2000);
      const peers = buckets.get(`${kx},${ky},${kz}`) ?? [i];

      let sx = 0;
      let sy = 0;
      let sz = 0;
      for (const j of peers) {
        const pnx = batch.faceNormals[j * 3];
        const pny = batch.faceNormals[j * 3 + 1];
        const pnz = batch.faceNormals[j * 3 + 2];
        if (fnx * pnx + fny * pny + fnz * pnz >= angleCosThreshold) {
          sx += pnx;
          sy += pny;
          sz += pnz;
        }
      }
      const len = Math.hypot(sx, sy, sz);
      if (len > 1e-6) {
        normals[i * 3] = sx / len;
        normals[i * 3 + 1] = sy / len;
        normals[i * 3 + 2] = sz / len;
      } else {
        normals[i * 3] = fnx;
        normals[i * 3 + 1] = fny;
        normals[i * 3 + 2] = fnz;
      }
    }

    geom.setAttribute('position', new THREE.Float32BufferAttribute(batch.pos, 3));
    geom.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(batch.col, 3));
    geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(batch.skinIdx, 4));
    geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(batch.skinWgt, 4));
    geom.computeBoundingBox();
    geom.computeBoundingSphere();
    return geom;
  }
}

let nextWindGuardMaterialUid = 1;

function injectFeedbackShader(
  material: THREE.MeshStandardMaterial,
  uTelegraph: { value: number },
  uHitFlash: { value: number },
  cachePrefix: string
): void {
  const uniqueKey = `${cachePrefix}-${nextWindGuardMaterialUid++}`;
  material.customProgramCacheKey = () => uniqueKey;
  material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms) => {
    shader.uniforms.uTelegraph = uTelegraph;
    shader.uniforms.uHitFlash = uHitFlash;

    shader.vertexShader = 'varying vec3 vWgRimNormal;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <defaultnormal_vertex>',
      '#include <defaultnormal_vertex>\n\tvWgRimNormal = normalize( transformedNormal );'
    );

    shader.fragmentShader =
      'varying vec3 vWgRimNormal;\nuniform float uTelegraph;\nuniform float uHitFlash;\n' +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float wgNdotVSmooth = saturate( dot( normalize( vWgRimNormal ), geometryViewDir ) );
      float wgNdotVFacet = saturate( dot( geometryNormal, geometryViewDir ) );
      float wgFresnel = max( pow( 1.0 - wgNdotVSmooth, 2.05 ), pow( 1.0 - wgNdotVFacet, 2.45 ) * 0.65 );
      float wgTele = clamp( uTelegraph, 0.0, 1.0 );
      vec3 wgTeleColor = vec3( 1.0, 0.2462, 0.0194 ); // #FF8826 in linear sRGB
      outgoingLight = mix( outgoingLight, wgTeleColor * 1.32, wgTele * clamp( wgFresnel * 1.18 + 0.07, 0.0, 0.92 ) );
      float wgFlash = clamp( uHitFlash, 0.0, 1.0 );
      vec3 wgFlashColor = vec3( 1.0, 0.9823, 0.9301 ); // #FFFDF7 in linear sRGB
      outgoingLight = mix( outgoingLight, wgFlashColor * 1.08 + outgoingLight * 0.12, wgFlash * 0.82 );
      #include <opaque_fragment>`
    );
  };
}

function authorWindGuardGeometry(builder: OrigamiGeometryBuilder): void {
  // =========================================================================
  // 1. BOOTS & THIGHS (foot_l, foot_r, thigh_l, thigh_r) — flat soles y = 0
  // =========================================================================
  for (const side of [1, -1] as const) {
    const footBone: WindGuardBoneName = side > 0 ? 'foot_l' : 'foot_r';
    const thighBone: WindGuardBoneName = side > 0 ? 'thigh_l' : 'thigh_r';
    const ankleBlend = bw(footBone, thighBone, 0.45);
    const hipBlend = bw(thighBone, 'pelvis', 0.4);
    const cx = side * 0.15;

    const bootProfile = (y: number, scaleXZ: number, zShift: number, w: WeightSpec): WeightedVertex[] => {
      const pts: Vec3Tuple[] = [
        [cx, y, 0.145 * scaleXZ + zShift],
        [cx + 0.078 * scaleXZ, y, 0.072 * scaleXZ + zShift],
        [cx + 0.074 * scaleXZ, y, -0.045 * scaleXZ + zShift * 0.3],
        [cx, y, -0.092 * scaleXZ],
        [cx - 0.074 * scaleXZ, y, -0.045 * scaleXZ + zShift * 0.3],
        [cx - 0.078 * scaleXZ, y, 0.072 * scaleXZ + zShift],
      ];
      return pts.map((p) => wv(p, w));
    };

    const rSole0 = bootProfile(0.0, 1.0, 0.0, footBone);
    const rSole1 = bootProfile(0.038, 1.03, 0.004, footBone);
    const rUpper = bootProfile(0.112, 0.88, -0.014, footBone);
    const rAnkle = bootProfile(0.175, 0.72, -0.022, ankleBlend);
    builder.loftRings(
      false,
      [rSole0, rSole1, rUpper, rAnkle],
      [PALETTE.bootSole, PALETTE.bootUpper, PALETTE.bootUpper],
      true,
      true
    );

    const thighRing = (y: number, r: number, w: WeightSpec): WeightedVertex[] =>
      Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2;
        return wv([cx + Math.sin(a) * r, y, Math.cos(a) * r * 1.05 - 0.01], w);
      });
    builder.loftRings(
      false,
      [
        thighRing(0.16, 0.052, ankleBlend),
        thighRing(0.235, 0.058, thighBone),
        thighRing(0.305, 0.062, hipBlend),
      ],
      [PALETTE.bootSole, PALETTE.skirtShade],
      true,
      true
    );
  }

  // =========================================================================
  // 2. TEAL INNER TUNIC UNDER-HEM & THICKENED SPLIT ORIGAMI TASSETS + CUIRASS
  // =========================================================================
  const hemRing = (y: number, rx: number, rz: number, w: WeightSpec): WeightedVertex[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5) / 8) * Math.PI * 2;
      return wv([Math.sin(a) * rx, y, Math.cos(a) * rz], w);
    });
  builder.loftRings(
    false,
    [
      hemRing(0.205, 0.144, 0.128, 'pelvis'),
      hemRing(0.295, 0.134, 0.118, 'pelvis'),
      hemRing(0.385, 0.128, 0.112, bw('pelvis', 'torso', 0.5)),
    ],
    [PALETTE.underHem, PALETTE.underHem],
    true,
    false
  );

  builder.loftRings(
    false,
    [
      hemRing(0.375, 0.144, 0.122, bw('pelvis', 'torso', 0.65)),
      hemRing(0.465, 0.168, 0.138, 'torso'),
      hemRing(0.555, 0.152, 0.126, 'torso'),
    ],
    [PALETTE.armorMid, PALETTE.armorLight],
    false,
    true
  );

  // Chunky 3.8cm-thick Origami Tasset Armor Skirt Plates (eliminating thin-plate shadow acne!)
  const wSkirtTop = bw('pelvis', 'torso', 0.45);
  for (const side of [1, -1] as const) {
    const wSkirtLow = bw('pelvis', side > 0 ? 'thigh_l' : 'thigh_r', 0.2);
    const fOuter: WeightedVertex[] = [
      wv([side * 0.048, 0.404, 0.136], wSkirtTop),
      wv([side * 0.164, 0.402, 0.086], wSkirtTop),
      wv([side * 0.246, 0.224, 0.066], wSkirtLow),
      wv([side * 0.172, 0.214, 0.162], wSkirtLow),
      wv([side * 0.072, 0.226, 0.168], wSkirtLow),
    ];
    const fNorm = vNorm([side * 0.55, 0.18, 0.82]);
    const fInner = fOuter.map((v) =>
      wv(vAdd(v.p, vScale(fNorm, -0.034)), v.w)
    );
    builder.thickPlate(
      false,
      fOuter,
      fInner,
      fNorm,
      PALETTE.skirtMain,
      PALETTE.skirtShade,
      PALETTE.armorLight
    );
    builder.cutEdgeStrip(
      [fOuter[2], fOuter[3], fOuter[4]],
      [side * 0.42, -0.35, 0.84],
      0.008,
      0.0085
    );

    const bOuter: WeightedVertex[] = [
      wv([side * 0.158, 0.402, 0.068], wSkirtTop),
      wv([side * 0.152, 0.4, -0.092], wSkirtTop),
      wv([side * 0.052, 0.398, -0.128], wSkirtTop),
      wv([side * 0.076, 0.228, -0.156], wSkirtLow),
      wv([side * 0.228, 0.224, -0.106], wSkirtLow),
      wv([side * 0.244, 0.224, 0.05], wSkirtLow),
    ];
    const bNorm = vNorm([side * 0.78, 0.18, -0.58]);
    const bInner = bOuter.map((v) =>
      wv(vAdd(v.p, vScale(bNorm, -0.034)), v.w)
    );
    builder.thickPlate(
      false,
      bOuter,
      bInner,
      bNorm,
      PALETTE.skirtMain,
      PALETTE.skirtShade,
      PALETTE.armorMid
    );
    builder.cutEdgeStrip(
      [bOuter[3], bOuter[4], bOuter[5]],
      [side * 0.72, -0.35, -0.6],
      0.008,
      0.0085
    );
  }

  // =========================================================================
  // 3. TEAL ORIGAMI NECK SCARF & NATURALLY DRAPED TWIN SWALLOWTAIL CAPE
  // =========================================================================
  const wScarf = bw('torso', 'head', 0.25);
  const scarfRing = (y: number, rx: number, rz: number, zOff: number): WeightedVertex[] =>
    Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      const frontBump = Math.cos(a) > 0.5 ? 0.02 : 0;
      return wv([Math.sin(a) * rx, y, Math.cos(a) * rz + zOff + frontBump], wScarf);
    });
  const sR0 = scarfRing(0.512, 0.172, 0.148, 0.008);
  const sR1 = scarfRing(0.558, 0.198, 0.172, 0.012);
  const sR2 = scarfRing(0.6, 0.174, 0.152, 0.008);
  builder.loftRings(
    false,
    [sR0, sR1, sR2],
    [PALETTE.scarfDeep, PALETTE.scarfBright],
    true,
    true
  );
  builder.cutEdgeStrip([sR1[7], sR1[0], sR1[1]], [0, -0.18, 1], 0.007, 0.008);

  // Twin Swallowtail Wind-Cape Ribbons (cape_l, cape_r) on -Z back:
  // Converged laterally to x ~ +/-0.16..0.20m so they drape naturally diagonally down-back
  // behind the shoulders/arms (like concept_wind_guard_crop.png) without sticking out horizontally!
  for (const side of [1, -1] as const) {
    const capeBone: WindGuardBoneName = side > 0 ? 'cape_l' : 'cape_r';
    const wKnot = bw('torso', capeBone, 0.78);

    const pStart: Vec3Tuple = [side * 0.062, 0.542, -0.152];
    const pEnd: Vec3Tuple = [side * 0.152, 0.228, -0.352];
    const axis = vNorm(vSub(pEnd, pStart));
    const latVec = vNorm(vCross(axis, [0, 1, 0]));
    const sideDir = vDot(latVec, [side, 0, 0]) >= 0 ? latVec : vScale(latVec, -1);
    const rawUp = vNorm(vCross(sideDir, axis));
    const upDir = rawUp[1] >= 0 ? rawUp : vScale(rawUp, -1);

    const makeRibbonRing = (u: number, halfW: number, halfThick: number, w: WeightSpec): WeightedVertex[] => {
      const c = vMix(pStart, pEnd, u);
      return [
        wv(vAdd(c, vScale(upDir, halfThick)), w),
        wv(vAdd(c, vScale(sideDir, halfW)), w),
        wv(vAdd(c, vScale(upDir, -halfThick)), w),
        wv(vAdd(c, vScale(sideDir, -halfW)), w),
      ];
    };

    const st0 = makeRibbonRing(0.0, 0.046, 0.017, wKnot);
    const st1 = makeRibbonRing(0.36, 0.072, 0.019, capeBone);
    const st2 = makeRibbonRing(0.7, 0.09, 0.017, capeBone);
    const st3 = makeRibbonRing(1.0, 0.098, 0.014, capeBone);

    const rings = [st0, st1, st2, st3];
    const segColors = [PALETTE.capeDeep, PALETTE.capeLight, PALETTE.capeDeep];
    const facetHints: Vec3Tuple[] = [
      vNorm(vAdd(upDir, vScale(sideDir, 0.35))),
      vNorm(vAdd(vScale(upDir, -1), vScale(sideDir, 0.35))),
      vNorm(vAdd(vScale(upDir, -1), vScale(sideDir, -0.35))),
      vNorm(vAdd(upDir, vScale(sideDir, -0.35))),
    ];

    for (let j = 0; j < 3; j++) {
      const r0 = rings[j];
      const r1 = rings[j + 1];
      const col = segColors[j];
      for (let i = 0; i < 4; i++) {
        const ni = (i + 1) % 4;
        const tint = i === 0 || i === 3 ? 1.02 : 0.92;
        builder.quad(false, r0[i], r0[ni], r1[ni], r1[i], col, facetHints[i], tint);
      }
    }
    builder.quad(false, st0[0], st0[3], st0[2], st0[1], PALETTE.capeDeep, vScale(axis, -1));

    // Swallowtail chevron tips (outer tip x ~ +/-0.205m, y ~ 0.155m)
    const notchCenter = wv(vAdd(pEnd, vScale(axis, 0.032)), capeBone);
    const outerTip = wv(vAdd(vAdd(pEnd, vScale(axis, 0.088)), vScale(sideDir, 0.082)), capeBone);
    const innerTip = wv(vAdd(vAdd(pEnd, vScale(axis, 0.088)), vScale(sideDir, -0.082)), capeBone);

    builder.tri(false, st3[0], st3[1], outerTip, PALETTE.capeLight, upDir, 1.02);
    builder.tri(false, st3[0], outerTip, notchCenter, PALETTE.capeLight, upDir, 1.0);
    builder.tri(false, st3[2], outerTip, st3[1], PALETTE.capeLight, vScale(upDir, -1), 0.92);
    builder.tri(false, st3[2], notchCenter, outerTip, PALETTE.capeLight, vScale(upDir, -1), 0.92);

    builder.tri(false, st3[0], notchCenter, innerTip, PALETTE.capeLight, upDir, 1.0);
    builder.tri(false, st3[0], innerTip, st3[3], PALETTE.capeLight, upDir, 1.02);
    builder.tri(false, st3[2], innerTip, notchCenter, PALETTE.capeLight, vScale(upDir, -1), 0.92);
    builder.tri(false, st3[2], st3[3], innerTip, PALETTE.capeLight, vScale(upDir, -1), 0.92);

    builder.cutEdgeStrip([st0[1], st1[1], st2[1], st3[1], outerTip], sideDir, 0.0065, 0.0075);
  }

  // =========================================================================
  // 4. WIDE DIAMOND/HEXAGONAL ORIGAMI HELMET-HOOD, RECESSED +Z VISOR,
  //    GLOWING ALMOND EYES (+0.011m ANTI-Z-FIGHT) & BROAD CRESCENT PLUME
  // =========================================================================
  const H: WindGuardBoneName = 'head';

  const crownApex = wv([0.0, 1.012, 0.005], H);
  const browCenter = wv([0.0, 0.784, 0.256], H);
  const browArchL = wv([0.168, 0.848, 0.204], H);
  const browArchR = wv([-0.168, 0.848, 0.204], H);
  const crownSideL = wv([0.205, 0.926, 0.025], H);
  const crownSideR = wv([-0.205, 0.926, 0.025], H);
  const crownBackL = wv([0.155, 0.924, -0.145], H);
  const crownBackR = wv([-0.155, 0.924, -0.145], H);
  const crownBackMid = wv([0.0, 0.94, -0.188], H);

  const cheekPeakL = wv([0.346, 0.728, 0.028], H);
  const cheekPeakR = wv([-0.346, 0.728, 0.028], H);
  const visorCornerL = wv([0.224, 0.732, 0.168], H);
  const visorCornerR = wv([-0.224, 0.732, 0.168], H);
  const visorLowL = wv([0.14, 0.654, 0.202], H);
  const visorLowR = wv([-0.14, 0.654, 0.202], H);
  const visorChinBridge = wv([0.0, 0.648, 0.22], H);

  const chinTip = wv([0.0, 0.568, 0.205], H);
  const jawLowL = wv([0.186, 0.59, 0.072], H);
  const jawLowR = wv([-0.186, 0.59, 0.072], H);
  const backMidL = wv([0.238, 0.735, -0.162], H);
  const backMidR = wv([-0.238, 0.735, -0.162], H);
  const backSpineMid = wv([0.0, 0.742, -0.238], H);
  const napeL = wv([0.152, 0.598, -0.138], H);
  const napeR = wv([-0.152, 0.598, -0.138], H);
  const napeCenter = wv([0.0, 0.595, -0.185], H);
  const neckUnderCenter = wv([0.0, 0.585, 0.01], H);

  builder.tri(false, crownApex, browCenter, browArchL, PALETTE.helmTop, [0.22, 0.62, 0.75]);
  builder.tri(false, crownApex, browArchR, browCenter, PALETTE.helmTop, [-0.22, 0.62, 0.75]);
  builder.tri(false, crownApex, browArchL, crownSideL, PALETTE.helmTop, [0.55, 0.68, 0.45]);
  builder.tri(false, crownApex, crownSideR, browArchR, PALETTE.helmTop, [-0.55, 0.68, 0.45]);
  builder.tri(false, crownApex, crownSideL, crownBackL, PALETTE.helmTop, [0.68, 0.65, -0.25]);
  builder.tri(false, crownApex, crownBackR, crownSideR, PALETTE.helmTop, [-0.68, 0.65, -0.25]);
  builder.tri(false, crownApex, crownBackL, crownBackMid, PALETTE.helmTop, [0.25, 0.68, -0.68]);
  builder.tri(false, crownApex, crownBackMid, crownBackR, PALETTE.helmTop, [-0.25, 0.68, -0.68]);

  builder.tri(false, browArchL, visorCornerL, cheekPeakL, PALETTE.helmMid, [0.68, 0.35, 0.62]);
  builder.tri(false, browArchL, cheekPeakL, crownSideL, PALETTE.helmMid, [0.78, 0.48, 0.35]);
  builder.tri(false, browArchR, cheekPeakR, visorCornerR, PALETTE.helmMid, [-0.68, 0.35, 0.62]);
  builder.tri(false, browArchR, crownSideR, cheekPeakR, PALETTE.helmMid, [-0.78, 0.48, 0.35]);

  builder.quad(false, crownSideL, cheekPeakL, backMidL, crownBackL, PALETTE.helmMid, [0.85, 0.25, -0.35]);
  builder.quad(false, crownSideR, crownBackR, backMidR, cheekPeakR, PALETTE.helmMid, [-0.85, 0.25, -0.35]);

  builder.quad(false, crownBackL, backMidL, backSpineMid, crownBackMid, PALETTE.helmMid, [0.35, 0.22, -0.9]);
  builder.quad(false, crownBackMid, backSpineMid, backMidR, crownBackR, PALETTE.helmMid, [-0.35, 0.22, -0.9]);
  builder.quad(false, backMidL, jawLowL, napeL, backSpineMid, PALETTE.helmLow, [0.58, -0.42, -0.68]);
  builder.tri(false, backSpineMid, napeL, napeCenter, PALETTE.helmLow, [0.22, -0.45, -0.85]);
  builder.quad(false, backSpineMid, napeR, jawLowR, backMidR, PALETTE.helmLow, [-0.58, -0.42, -0.68]);
  builder.tri(false, backSpineMid, napeCenter, napeR, PALETTE.helmLow, [-0.22, -0.45, -0.85]);

  builder.tri(false, visorCornerL, visorLowL, cheekPeakL, PALETTE.helmMid, [0.58, -0.25, 0.75]);
  builder.tri(false, cheekPeakL, visorLowL, jawLowL, PALETTE.helmLow, [0.68, -0.58, 0.45]);
  builder.tri(false, cheekPeakL, jawLowL, backMidL, PALETTE.helmLow, [0.82, -0.52, -0.15]);
  builder.tri(false, visorLowL, visorChinBridge, chinTip, PALETTE.helmLow, [0.28, -0.38, 0.88]);
  builder.tri(false, visorLowL, chinTip, jawLowL, PALETTE.helmLow, [0.48, -0.62, 0.62]);

  builder.tri(false, visorCornerR, cheekPeakR, visorLowR, PALETTE.helmMid, [-0.58, -0.25, 0.75]);
  builder.tri(false, cheekPeakR, jawLowR, visorLowR, PALETTE.helmLow, [-0.68, -0.58, 0.45]);
  builder.tri(false, cheekPeakR, backMidR, jawLowR, PALETTE.helmLow, [-0.82, -0.52, -0.15]);
  builder.tri(false, visorLowR, chinTip, visorChinBridge, PALETTE.helmLow, [-0.28, -0.38, 0.88]);
  builder.tri(false, visorLowR, jawLowR, chinTip, PALETTE.helmLow, [-0.48, -0.62, 0.62]);

  const neckRim = [chinTip, jawLowL, napeL, napeCenter, napeR, jawLowR];
  for (let i = 0; i < neckRim.length; i++) {
    builder.tri(
      false,
      neckUnderCenter,
      neckRim[i],
      neckRim[(i + 1) % neckRim.length],
      PALETTE.helmLow,
      [0, -1, 0],
      0.88
    );
  }

  const visorOuterLoop = [
    browCenter,
    browArchR,
    visorCornerR,
    visorLowR,
    visorChinBridge,
    visorLowL,
    visorCornerL,
    browArchL,
  ];
  const visorInnerPts: Vec3Tuple[] = [
    [0.0, 0.774, 0.205],
    [-0.148, 0.824, 0.168],
    [-0.194, 0.734, 0.146],
    [-0.125, 0.672, 0.172],
    [0.0, 0.668, 0.186],
    [0.125, 0.672, 0.172],
    [0.194, 0.734, 0.146],
    [0.148, 0.824, 0.168],
  ];
  const visorInnerLoop = visorInnerPts.map((p) => wv(p, H));
  const visorFloorCenter = wv([0.0, 0.738, 0.182], H);

  for (let i = 0; i < visorOuterLoop.length; i++) {
    const ni = (i + 1) % visorOuterLoop.length;
    const wallMid = vCentroid([
      visorOuterLoop[i].p,
      visorOuterLoop[ni].p,
      visorInnerLoop[ni].p,
      visorInnerLoop[i].p,
    ]);
    const inwardHint = vNorm(vAdd(vSub([0, 0.735, 0.28], wallMid), [0, 0, 0.35]));
    builder.quad(
      false,
      visorOuterLoop[i],
      visorOuterLoop[ni],
      visorInnerLoop[ni],
      visorInnerLoop[i],
      PALETTE.visorDeep,
      inwardHint
    );
    builder.tri(
      false,
      visorFloorCenter,
      visorInnerLoop[i],
      visorInnerLoop[ni],
      PALETTE.visorDark,
      [0, 0, 1]
    );
  }

  const visorSurfaceZ = (x: number, y: number): number =>
    0.185 - Math.abs(x) * 0.145 + (y - 0.735) * 0.05;

  for (const side of [1, -1] as const) {
    const ex = side * 0.088;
    const ey = 0.736;
    const tilt = -side * 0.36;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);

    const localAlmond: [number, number][] = [
      [-0.048, 0.0],
      [-0.018, 0.022],
      [0.02, 0.021],
      [0.048, 0.003],
      [0.018, -0.02],
      [-0.02, -0.021],
    ];

    const eyeFront: WeightedVertex[] = [];
    const eyeBase: WeightedVertex[] = [];
    for (const [lx, ly] of localAlmond) {
      const wx = ex + lx * cosT - ly * sinT;
      const wy = ey + lx * sinT + ly * cosT;
      const fz = visorSurfaceZ(wx, wy);
      eyeFront.push(wv([wx, wy, fz + 0.011], H));
      eyeBase.push(wv([wx, wy, fz + 0.002], H));
    }

    const eyeCenter = wv([ex, ey, visorSurfaceZ(ex, ey) + 0.0125], H);
    for (let i = 0; i < eyeFront.length; i++) {
      const ni = (i + 1) % eyeFront.length;
      builder.tri(true, eyeCenter, eyeFront[i], eyeFront[ni], PALETTE.eyeGlow, [0, 0, 1]);
      const rimOut = vNorm(vAdd(vSub(eyeFront[i].p, [ex, ey, eyeBase[i].p[2]]), [0, 0, 0.02]));
      builder.quad(
        true,
        eyeFront[i],
        eyeFront[ni],
        eyeBase[ni],
        eyeBase[i],
        PALETTE.eyeGlow,
        rimOut
      );
    }
  }

  builder.cutEdgeStrip(
    [visorCornerR, browArchR, browCenter, browArchL, visorCornerL],
    [0, 0.25, 1],
    0.0075,
    0.0085
  );
  builder.cutEdgeStrip(
    [crownApex, crownSideL, cheekPeakL, jawLowL, chinTip],
    [0.82, 0.15, 0.55],
    0.0075,
    0.008
  );
  builder.cutEdgeStrip(
    [crownApex, crownSideR, cheekPeakR, jawLowR, chinTip],
    [-0.82, 0.15, 0.55],
    0.0075,
    0.008
  );
  builder.cutEdgeStrip(
    [crownApex, crownBackMid, backSpineMid, napeCenter],
    [0, 0.15, -1],
    0.007,
    0.0075
  );

  // --- Broad Curved Crescent Origami Crown Plume (crest_plume bone) ---
  // Matches concept_wind_guard_crop.png: wide ~0.12m mid-chord crescent fin arching
  // smoothly sideways & backward to peak y ~ 1.145m (never a thin vertical spike!).
  const P: WindGuardBoneName = 'crest_plume';
  const wPlumeBase = bw('head', P, 0.72);
  // 4-point diamond cross-section: [convexUpperEdge, frontCrease, concaveLowerEdge, backCrease]
  const crescentSection = (
    upper: Vec3Tuple,
    lower: Vec3Tuple,
    halfThick: number,
    w: WeightSpec
  ): WeightedVertex[] => {
    const mid = vMix(upper, lower, 0.46);
    // Perpendicular thickness normal facing front-right (+Z, +X) vs back-left (-Z, -X)
    const nFront: Vec3Tuple = vNorm([0.38, 0.12, 0.92]);
    return [
      wv(upper, w),
      wv(vAdd(mid, vScale(nFront, halfThick)), w),
      wv(lower, w),
      wv(vAdd(mid, vScale(nFront, -halfThick)), w),
    ];
  };

  const cS0 = crescentSection([0.072, 1.005, 0.022], [-0.018, 0.978, -0.015], 0.036, wPlumeBase);
  const cS1 = crescentSection([0.068, 1.112, -0.005], [-0.042, 1.012, -0.042], 0.046, P); // ~0.148m wide diagonal chord!
  const cS2 = crescentSection([-0.048, 1.146, -0.048], [-0.118, 1.042, -0.078], 0.038, P); // peak y = 1.146m, chord ~0.126m!
  const cS3 = crescentSection([-0.155, 1.132, -0.095], [-0.188, 1.068, -0.116], 0.024, P);
  const pTip = wv([-0.242, 1.088, -0.148], P);

  builder.loftRings(
    false,
    [cS0, cS1, cS2, cS3],
    [PALETTE.helmMid, PALETTE.helmTop, PALETTE.helmTop],
    true,
    false
  );
  for (let i = 0; i < 4; i++) {
    const ni = (i + 1) % 4;
    const fMid = vCentroid([cS3[i].p, cS3[ni].p, pTip.p]);
    const out = vNorm(vSub(fMid, [-0.17, 1.098, -0.106]));
    builder.tri(false, cS3[i], cS3[ni], pTip, PALETTE.helmTop, out);
  }
  builder.cutEdgeStrip(
    [cS0[0], cS1[0], cS2[0], cS3[0], pTip],
    [0.18, 0.85, 0.48],
    0.007,
    0.008
  );

  // =========================================================================
  // 5. LAYERED PAULDRONS & FOREARMS/HANDS (shoulder_l/r, forearm_l/r)
  // =========================================================================
  for (const side of [1, -1] as const) {
    const shBone: WindGuardBoneName = side > 0 ? 'shoulder_l' : 'shoulder_r';
    const faBone: WindGuardBoneName = side > 0 ? 'forearm_l' : 'forearm_r';
    const wShRoot = bw('torso', shBone, 0.75);
    const wElbow = bw(shBone, faBone, 0.5);

    const pOuter: WeightedVertex[] = [
      wv([side * 0.148, 0.56, 0.058], wShRoot),
      wv([side * 0.148, 0.556, -0.062], wShRoot),
      wv([side * 0.268, 0.452, -0.075], shBone),
      wv([side * 0.298, 0.43, 0.015], shBone),
      wv([side * 0.264, 0.456, 0.095], shBone),
    ];
    const pNorm = vNorm([side * 0.85, 0.48, 0.12]);
    const pInner = pOuter.map((v) => wv(vAdd(v.p, vScale(pNorm, -0.03)), v.w));
    builder.thickPlate(
      false,
      pOuter,
      pInner,
      pNorm,
      PALETTE.armorLight,
      PALETTE.armorMid,
      PALETTE.skirtMain
    );
    builder.cutEdgeStrip(
      [pOuter[2], pOuter[3], pOuter[4]],
      [side * 0.88, -0.25, 0.15],
      0.0075,
      0.008
    );

    // Left forearm reaches forward to z=0.222 to grip the moved-forward shield;
    // Right forearm sits slightly wider at x=-0.285 so sword hilt never touches right tasset!
    const zElbow = side > 0 ? 0.118 : 0.042;
    const zHand = side > 0 ? 0.222 : 0.092;
    const yHand = side > 0 ? 0.376 : 0.348;
    const xHand = side > 0 ? 0.268 : -0.286;

    const armRing = (c: Vec3Tuple, r: number, w: WeightSpec): WeightedVertex[] =>
      Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return wv([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + Math.sin(a) * r * 0.35], w);
      });

    builder.loftRings(
      false,
      [
        armRing([side * 0.2, 0.502, 0.015], 0.044, shBone),
        armRing([side * 0.258, 0.392, zElbow], 0.048, wElbow),
        armRing([xHand, yHand + 0.014, zHand - 0.034], 0.051, faBone),
        armRing([xHand, yHand, zHand + 0.022], 0.044, faBone),
      ],
      [PALETTE.armorMid, PALETTE.armorLight, PALETTE.bootUpper],
      true,
      true
    );
  }

  // =========================================================================
  // 6. LEFT-ARM LARGE HEXAGONAL KITE SHIELD WITH 5 DIAGONAL STRIPES (shield_l)
  //    Moved +0.08m forward (+Z), +0.035m outward (+X), -0.04m lower (-Y):
  //    ZERO intersection with helmet/visor/scarf, uniform 6-edge mitered cut-edge!
  // =========================================================================
  {
    const S: WindGuardBoneName = 'shield_l';
    const origin: Vec3Tuple = [0.292, 0.372, 0.292];
    const yaw = 0.34;
    const pitch = -0.05;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch);
    const sinP = Math.sin(pitch);

    const uX: Vec3Tuple = [cosY, 0, -sinY];
    const uY: Vec3Tuple = [sinY * sinP, cosP, cosY * sinP];
    const uZ: Vec3Tuple = [sinY * cosP, -sinP, cosY * cosP];

    const toShieldWorld = (sx: number, sy: number, sz: number): Vec3Tuple =>
      vAdd(origin, vAdd(vScale(uX, sx), vAdd(vScale(uY, sy), vScale(uZ, sz))));

    const hexOuter2D: [number, number][] = [
      [0.0, 0.285],
      [0.205, 0.165],
      [0.168, -0.138],
      [0.0, -0.285],
      [-0.168, -0.138],
      [-0.205, 0.165],
    ];

    const hexInner2D: [number, number][] = hexOuter2D.map(([x, y]) => [x * 0.815, y * 0.83]);

    const ridgeZ = (sx: number, baseZ: number): number =>
      baseZ + (1 - Math.min(1, Math.abs(sx) / 0.205)) * 0.018;

    const outerFront = hexOuter2D.map(([x, y]) => wv(toShieldWorld(x, y, ridgeZ(x, 0.018)), S));
    const outerBack = hexOuter2D.map(([x, y]) => wv(toShieldWorld(x, y, ridgeZ(x, -0.022)), S));
    const innerFront = hexInner2D.map(([x, y]) => wv(toShieldWorld(x, y, ridgeZ(x, 0.022)), S));
    const innerBack = hexInner2D.map(([x, y]) => wv(toShieldWorld(x, y, ridgeZ(x, -0.016)), S));
    const backCenter = wv(toShieldWorld(0, -0.01, ridgeZ(0, -0.015)), S);

    for (let i = 0; i < 6; i++) {
      const ni = (i + 1) % 6;
      builder.quad(
        false,
        innerFront[i],
        outerFront[i],
        outerFront[ni],
        innerFront[ni],
        PALETTE.shieldFrame,
        uZ,
        0.98 + (i % 2) * 0.03
      );
      const edgeMid = toShieldWorld(
        (hexOuter2D[i][0] + hexOuter2D[ni][0]) * 0.5,
        (hexOuter2D[i][1] + hexOuter2D[ni][1]) * 0.5,
        0
      );
      const edgeOut = vNorm(vSub(edgeMid, origin));
      builder.quad(
        false,
        outerFront[i],
        outerBack[i],
        outerBack[ni],
        outerFront[ni],
        PALETTE.shieldRim,
        edgeOut
      );
      const backNormal = vScale(uZ, -1);
      builder.quad(
        false,
        outerBack[i],
        innerBack[i],
        innerBack[ni],
        outerBack[ni],
        PALETTE.shieldRim,
        backNormal,
        0.95
      );
      builder.tri(false, backCenter, innerBack[i], innerBack[ni], PALETTE.shieldBack, backNormal);
    }

    // Mitered tangent-orthogonal closed hexagonal cut-edge: equal width on ALL 6 sides!
    builder.cutEdgeStrip(outerFront, uZ, 0.0085, 0.0085, PALETTE.cutEdge, true);

    const leftHalf2D: [number, number][] = [
      hexInner2D[0],
      hexInner2D[3],
      hexInner2D[4],
      hexInner2D[5],
    ];
    const rightHalf2D: [number, number][] = [
      hexInner2D[0],
      hexInner2D[1],
      hexInner2D[2],
      hexInner2D[3],
    ];

    const dnx = -0.615;
    const dny = 0.7885;
    const bandBounds = [-0.4, -0.138, -0.04, 0.058, 0.155, 0.4];
    const stripeColors = [
      PALETTE.shieldTeal,
      PALETTE.shieldCyan,
      PALETTE.shieldTeal,
      PALETTE.shieldCyan,
      PALETTE.shieldTeal,
    ];

    for (const [halfIdx, halfPoly] of [leftHalf2D, rightHalf2D].entries()) {
      const halfOut = vNorm(vAdd(uZ, vScale(uX, halfIdx === 0 ? -0.16 : 0.16)));
      for (let b = 0; b < 5; b++) {
        let bandPoly = clipPoly2D(halfPoly, dnx, dny, bandBounds[b]);
        bandPoly = clipPoly2D(bandPoly, -dnx, -dny, -bandBounds[b + 1]);
        if (bandPoly.length < 3) continue;

        const verts3D = bandPoly.map(([sx, sy]) =>
          wv(toShieldWorld(sx, sy, ridgeZ(sx, 0.02)), S)
        );
        const col = stripeColors[4 - b];
        const tint = halfIdx === 0 ? 1.02 : 0.965;
        if (verts3D.length === 3) {
          builder.tri(false, verts3D[0], verts3D[1], verts3D[2], col, halfOut, tint);
        } else if (verts3D.length === 4) {
          builder.quad(false, verts3D[0], verts3D[1], verts3D[2], verts3D[3], col, halfOut, tint);
        } else {
          const cPt = wv(vCentroid(verts3D.map((v) => v.p)), S);
          for (let k = 0; k < verts3D.length; k++) {
            builder.tri(false, cPt, verts3D[k], verts3D[(k + 1) % verts3D.length], col, halfOut, tint);
          }
        }
      }
    }

    // Two 3D Forearm Grip Straps tightly embracing the moved-forward left hand/bracer
    const wStrap = bw(S, 'forearm_l', 0.45);
    for (const syOff of [0.042, -0.048]) {
      const sLoop0 = [
        wv(toShieldWorld(-0.075, syOff + 0.022, -0.015), S),
        wv(toShieldWorld(0.055, syOff + 0.022, -0.015), S),
        wv(toShieldWorld(0.055, syOff - 0.022, -0.015), S),
        wv(toShieldWorld(-0.075, syOff - 0.022, -0.015), S),
      ];
      const sLoop1 = [
        wv(toShieldWorld(-0.062, syOff + 0.02, -0.088), wStrap),
        wv(toShieldWorld(0.042, syOff + 0.02, -0.088), wStrap),
        wv(toShieldWorld(0.042, syOff - 0.02, -0.088), wStrap),
        wv(toShieldWorld(-0.062, syOff - 0.02, -0.088), wStrap),
      ];
      builder.loftRings(false, [sLoop0, sLoop1], [PALETTE.strapBrown], false, true);
    }
  }

  // =========================================================================
  // 7. RIGHT-HAND ORIGAMI WIND-BLADE SHORT SCIMITAR (blade_r)
  //    Compact pommel (-0.052m) + wider grip clearance -> ZERO tasset penetration!
  // =========================================================================
  {
    const B: WindGuardBoneName = 'blade_r';
    const hx = -0.288;
    const hy = 0.348;
    const hz = 0.092;

    const hiltRing = (zOff: number, rx: number, ry: number): WeightedVertex[] => [
      wv([hx, hy + ry, hz + zOff], B),
      wv([hx + rx, hy, hz + zOff], B),
      wv([hx, hy - ry, hz + zOff], B),
      wv([hx - rx, hy, hz + zOff], B),
    ];

    builder.loftRings(
      false,
      [
        hiltRing(-0.054, 0.021, 0.024),
        hiltRing(-0.034, 0.016, 0.019),
        hiltRing(0.052, 0.018, 0.022),
      ],
      [PALETTE.bladeGold, PALETTE.bootUpper],
      true,
      false
    );

    builder.loftRings(
      false,
      [
        hiltRing(0.048, 0.024, 0.03),
        hiltRing(0.068, 0.044, 0.058),
        hiltRing(0.088, 0.022, 0.032),
      ],
      [PALETTE.bladeGold, PALETTE.bladeGold],
      true,
      true
    );

    const bladeSection = (zOff: number, yCurve: number, halfThick: number, chordH: number) => {
      const cy = hy + yCurve;
      const cz = hz + zOff;
      return {
        spine: wv([hx, cy + chordH * 0.55, cz], B),
        ridgeL: wv([hx + halfThick, cy + chordH * 0.1, cz], B),
        edge: wv([hx, cy - chordH * 0.55, cz + 0.012], B),
        ridgeR: wv([hx - halfThick, cy + chordH * 0.1, cz], B),
      };
    };

    const bs0 = bladeSection(0.084, 0.002, 0.018, 0.056);
    const bs1 = bladeSection(0.182, 0.012, 0.017, 0.066);
    const bs2 = bladeSection(0.28, 0.036, 0.014, 0.062);
    const bs3 = bladeSection(0.352, 0.066, 0.009, 0.044);
    const bTip = wv([hx, hy + 0.095, hz + 0.412], B);

    const secs = [bs0, bs1, bs2, bs3];
    for (let j = 0; j < secs.length - 1; j++) {
      const a = secs[j];
      const b = secs[j + 1];
      builder.quad(false, a.spine, b.spine, b.ridgeL, a.ridgeL, PALETTE.bladeSpine, [0.75, 0.65, 0]);
      builder.quad(false, a.spine, a.ridgeR, b.ridgeR, b.spine, PALETTE.bladeSpine, [-0.75, 0.65, 0]);
      builder.quad(false, a.ridgeL, b.ridgeL, b.edge, a.edge, PALETTE.bladeBody, [0.8, -0.55, 0.1]);
      builder.quad(false, a.ridgeR, a.edge, b.edge, b.ridgeR, PALETTE.bladeBody, [-0.8, -0.55, 0.1]);
    }
    const last = secs[secs.length - 1];
    builder.tri(false, last.spine, bTip, last.ridgeL, PALETTE.bladeSpine, [0.7, 0.6, 0.3]);
    builder.tri(false, last.spine, last.ridgeR, bTip, PALETTE.bladeSpine, [-0.7, 0.6, 0.3]);
    builder.tri(false, last.ridgeL, bTip, last.edge, PALETTE.bladeBody, [0.75, -0.5, 0.3]);
    builder.tri(false, last.ridgeR, last.edge, bTip, PALETTE.bladeBody, [-0.75, -0.5, 0.3]);

    builder.cutEdgeStrip(
      [bs0.edge, bs1.edge, bs2.edge, bs3.edge, bTip],
      [0, -0.82, 0.55],
      0.0055,
      0.007
    );
  }
}

interface PoseTarget {
  rot: Partial<Record<WindGuardBoneName, Vec3Tuple>>;
  pelvisOffset?: Vec3Tuple;
  soleLiftL?: number;
  soleLiftR?: number;
  footPitchL?: number;
  footPitchR?: number;
  /** Blend factor [0..1] from upright ground-pinned feet (0) to free articulated collapse (1) */
  freeFeetBlend?: number;
}

function evaluateClipPose(clip: WindGuardClipName, uRaw: number): PoseTarget {
  const u = clamp(uRaw, 0, 1);
  const tau = u * Math.PI * 2;

  // Idle tucked-blade orientation: slight outward shoulder clearance (rz = -0.08) so hilt & blade
  // sweep cleanly backward (-Z) outside the right tasset with ZERO mesh penetration!
  const IDLE_SH_R: Vec3Tuple = [0.12, 0.06, -0.08];
  const IDLE_FA_R: Vec3Tuple = [-0.14, 0.12, -0.04];
  const IDLE_BL_R: Vec3Tuple = [-0.22, -2.78, 0.1];

  // Idle shield guard orientation: poised cleanly forward-left with >6cm clearance from visor/scarf
  const IDLE_SH_L: Vec3Tuple = [-0.08, 0.12, 0.1];
  const IDLE_FA_L: Vec3Tuple = [-0.12, -0.1, -0.04];
  const IDLE_SD_L: Vec3Tuple = [0.02, -0.06, 0.02];

  switch (clip) {
    case 'idle': {
      const breath = Math.sin(tau);
      const breezeA = Math.sin(tau + 0.7);
      const breezeB = Math.sin(tau - 0.5);
      return {
        pelvisOffset: [0, 0.007 * breath, 0],
        soleLiftL: 0,
        soleLiftR: 0,
        rot: {
          pelvis: [0, -0.06 + 0.018 * breath, 0],
          torso: [0.02 + 0.018 * breath, -0.07 + 0.02 * breath, 0.012 * breezeA],
          head: [-0.02 - 0.016 * breath, 0.08 - 0.02 * breath, -0.015 * breezeA],
          crest_plume: [-0.04 * breezeA, 0, 0.03 * breezeB],
          // Gentle downward-draping cape sway (no upward wing flare!)
          cape_l: [-0.03 + 0.045 * breezeA, 0.03 * breezeB, 0.025 * breezeA],
          cape_r: [-0.02 + 0.045 * breezeB, -0.03 * breezeA, -0.025 * breezeB],
          shoulder_l: [IDLE_SH_L[0] + 0.02 * breath, IDLE_SH_L[1], IDLE_SH_L[2]],
          forearm_l: [IDLE_FA_L[0] + 0.015 * breath, IDLE_FA_L[1], IDLE_FA_L[2]],
          shield_l: IDLE_SD_L,
          shoulder_r: [IDLE_SH_R[0] - 0.02 * breath, IDLE_SH_R[1], IDLE_SH_R[2]],
          forearm_r: IDLE_FA_R,
          blade_r: IDLE_BL_R,
          thigh_l: [-0.03, 0, 0.02],
          thigh_r: [0.03, 0, -0.02],
        },
      };
    }

    case 'move': {
      const s = Math.sin(tau);
      const c2 = Math.cos(tau * 2);
      const liftL = Math.max(0, s) * 0.064;
      const liftR = Math.max(0, -s) * 0.064;
      return {
        pelvisOffset: [0.014 * s, -0.008 + 0.012 * Math.abs(s), 0],
        soleLiftL: liftL,
        soleLiftR: liftR,
        footPitchL: liftL > 0.02 ? -0.06 * (liftL / 0.064) : 0,
        footPitchR: liftR > 0.02 ? -0.06 * (liftR / 0.064) : 0,
        rot: {
          pelvis: [0.04, -0.08 * s, -0.035 * s],
          torso: [0.08 + 0.025 * c2, 0.1 * s, 0.03 * s],
          head: [-0.05, -0.05 * s, -0.02 * s],
          crest_plume: [-0.08 - 0.06 * c2, 0, -0.05 * s],
          cape_l: [0.1 + 0.07 * Math.sin(tau - 0.5), 0.05 * s, 0.04],
          cape_r: [0.1 + 0.07 * Math.sin(tau + 2.4), 0.05 * s, -0.04],
          shoulder_l: [-0.12 + 0.06 * s, 0.16, 0.12],
          forearm_l: [-0.15, -0.1, -0.04],
          shield_l: [0.02, -0.08, 0.02],
          shoulder_r: [IDLE_SH_R[0] - 0.14 * s, IDLE_SH_R[1], IDLE_SH_R[2] - 0.03],
          forearm_r: IDLE_FA_R,
          blade_r: [-0.2, -2.72, 0.1],
          thigh_l: [-0.42 * s, 0, 0.02],
          thigh_r: [0.42 * s, 0, -0.02],
        },
      };
    }

    case 'turn': {
      // Strictly non-overlapping left/right foot pivot lifts with double-stance transfer at u in [0.46, 0.54]
      // Guarantees min(soleL.y, soleR.y) === 0.00000m across 100% of frames!
      const coil = Math.sin(clamp(u / 0.35) * Math.PI * 0.5) * (1 - smooth01((u - 0.35) / 0.35));
      const snap = smooth01((u - 0.22) / 0.45) * (1 - smooth01((u - 0.68) / 0.32));
      const liftL = u < 0.46 ? Math.sin((u / 0.46) * Math.PI) * 0.042 : 0;
      const liftR = u > 0.54 ? Math.sin(((u - 0.54) / 0.46) * Math.PI) * 0.036 : 0;
      const twist = -0.26 * coil + 0.42 * snap;
      return {
        pelvisOffset: [0, -0.012 * (coil + snap * 0.6), 0],
        soleLiftL: liftL,
        soleLiftR: liftR,
        rot: {
          pelvis: [0.03, twist * 0.55, 0.03 * snap],
          torso: [0.04, twist * 0.76, -0.04 * snap],
          head: [-0.03, twist * 0.36, 0.02 * snap],
          crest_plume: [-0.06 * snap, -twist * 0.4, 0.12 * snap],
          cape_l: [0.06 + 0.1 * snap, -twist * 0.55, 0.1 * snap],
          cape_r: [0.06 + 0.09 * snap, -twist * 0.55, -0.08 * snap],
          shoulder_l: [-0.12 - 0.08 * snap, 0.16 + 0.2 * snap, 0.14],
          forearm_l: [-0.15, -0.1, -0.04],
          shield_l: [0.02, -0.06, 0.02],
          shoulder_r: [IDLE_SH_R[0] - 0.12 * snap, IDLE_SH_R[1], IDLE_SH_R[2] - 0.04],
          forearm_r: IDLE_FA_R,
          blade_r: [-0.22, -2.68, 0.1],
          thigh_l: [-0.14 * liftL * 8, 0.1 * twist, 0.02],
          thigh_r: [-0.14 * liftR * 8, 0.1 * twist, -0.02],
        },
      };
    }

    case 'charge': {
      const w = smooth01(u / 0.78);
      const tremor = u > 0.65 ? Math.sin((u - 0.65) * 48) * 0.024 : 0;
      return {
        pelvisOffset: [-0.015 * w, -0.018 * w, -0.018 * w],
        soleLiftL: 0,
        soleLiftR: 0,
        rot: {
          pelvis: [0.05 * w, -0.25 * w - 0.06 * (1 - w), -0.03 * w],
          torso: [0.06 * w, -0.36 * w - 0.07 * (1 - w) + tremor, -0.05 * w],
          head: [-0.05 * w, 0.44 * w + 0.08 * (1 - w), 0.04 * w],
          crest_plume: [-0.14 * w, 0.1 * w, -0.08 * w],
          cape_l: [0.1 * w - 0.03 * (1 - w), 0.14 * w, 0.08 * w],
          cape_r: [0.12 * w - 0.02 * (1 - w), 0.08 * w, -0.12 * w],
          // Shield pulls outward (+X) & forward to open the slash lane cleanly
          shoulder_l: [
            -0.22 * w + IDLE_SH_L[0] * (1 - w),
            0.46 * w + IDLE_SH_L[1] * (1 - w),
            0.34 * w + IDLE_SH_L[2] * (1 - w),
          ],
          forearm_l: [
            -0.22 * w + IDLE_FA_L[0] * (1 - w),
            -0.08 * w + IDLE_FA_L[1] * (1 - w),
            -0.06,
          ],
          shield_l: [-0.04 * w + 0.02, 0.22 * w - 0.06 * (1 - w), 0.08 * w + 0.02],
          // Right arm swings outward-upward so hilt clears tasset & blade hoists high above right shoulder!
          shoulder_r: [
            -1.82 * w + IDLE_SH_R[0] * (1 - w),
            -0.24 * w + IDLE_SH_R[1] * (1 - w),
            -0.42 * w + IDLE_SH_R[2] * (1 - w),
          ],
          forearm_r: [
            -0.26 * w + IDLE_FA_R[0] * (1 - w),
            0.05 * w + IDLE_FA_R[1] * (1 - w),
            -0.08 * w + IDLE_FA_R[2] * (1 - w),
          ],
          blade_r: [
            0.18 * w + IDLE_BL_R[0] * (1 - w) + tremor,
            0.05 * w + IDLE_BL_R[1] * (1 - w),
            -0.12 * w + IDLE_BL_R[2] * (1 - w),
          ],
          thigh_l: [-0.14 * w, 0.06 * w, 0.04 * w],
          thigh_r: [0.1 * w, 0.04 * w, -0.04 * w],
        },
      };
    }

    case 'attack': {
      const windup = 1 - smooth01(u / 0.16);
      const strike = smooth01((u - 0.1) / 0.28) * (1 - smooth01((u - 0.64) / 0.36));
      const settle = smooth01((u - 0.64) / 0.36);

      return {
        pelvisOffset: [
          -0.015 * windup + 0.025 * strike,
          -0.018 * windup - 0.016 * strike,
          -0.018 * windup + 0.052 * strike,
        ],
        soleLiftL: 0,
        soleLiftR: 0,
        rot: {
          pelvis: [
            0.05 * windup + 0.14 * strike,
            -0.25 * windup + 0.36 * strike - 0.06 * settle,
            0.04 * strike,
          ],
          torso: [
            0.06 * windup + 0.18 * strike + 0.02 * settle,
            -0.36 * windup + 0.58 * strike - 0.07 * settle,
            0.08 * strike,
          ],
          head: [
            -0.05 * windup - 0.1 * strike - 0.02 * settle,
            0.44 * windup - 0.56 * strike + 0.08 * settle,
            -0.05 * strike,
          ],
          crest_plume: [-0.14 * windup + 0.16 * strike, -0.16 * strike, -0.12 * strike],
          cape_l: [0.1 * windup + 0.06 * strike - 0.03 * settle, -0.22 * strike, 0.14 * strike],
          cape_r: [0.12 * windup + 0.08 * strike - 0.02 * settle, -0.26 * strike, -0.14 * strike],
          // Left shield swings wide outward (+X) & stays clear of helmet/torso throughout!
          shoulder_l: [
            -0.22 * windup - 0.06 * strike + IDLE_SH_L[0] * settle,
            0.46 * windup + 0.68 * strike + IDLE_SH_L[1] * settle,
            0.34 * windup + 0.52 * strike + IDLE_SH_L[2] * settle,
          ],
          forearm_l: [
            -0.22 * windup - 0.16 * strike + IDLE_FA_L[0] * settle,
            -0.08 * windup - 0.06 * strike + IDLE_FA_L[1] * settle,
            -0.05,
          ],
          shield_l: [
            -0.04 * windup + 0.02 * settle,
            0.22 * windup + 0.28 * strike - 0.06 * settle,
            0.08 * windup + 0.1 * strike + 0.02 * settle,
          ],
          // Right arm cleaves curved wind-blade broadly across +Z front strike lane, then tucks cleanly outside hip!
          shoulder_r: [
            -1.82 * windup - 0.88 * strike + IDLE_SH_R[0] * settle,
            -0.24 * windup + 0.08 * strike + IDLE_SH_R[1] * settle,
            -0.42 * windup - 0.26 * strike + IDLE_SH_R[2] * settle,
          ],
          forearm_r: [
            -0.26 * windup - 0.18 * strike + IDLE_FA_R[0] * settle,
            0.05 * windup + 0.08 * strike + IDLE_FA_R[1] * settle,
            -0.08 * windup + 0.08 * strike + IDLE_FA_R[2] * settle,
          ],
          blade_r: [
            0.18 * windup + 0.62 * strike + IDLE_BL_R[0] * settle,
            0.05 * windup - 0.12 * strike + IDLE_BL_R[1] * settle,
            -0.12 * windup - 1.28 * strike + IDLE_BL_R[2] * settle,
          ],
          thigh_l: [-0.14 * windup - 0.22 * strike, 0, 0.04],
          thigh_r: [0.1 * windup + 0.2 * strike, 0, -0.04],
        },
      };
    }

    case 'hit': {
      // Backward stagger recoil while bracing shield forward-upward (staying clear of visor!)
      const impact = Math.sin(Math.pow(u, 0.58) * Math.PI);
      return {
        pelvisOffset: [0, -0.015 * impact, -0.034 * impact],
        soleLiftL: u < 0.45 ? Math.sin((u / 0.45) * Math.PI) * 0.025 : 0,
        soleLiftR: 0,
        rot: {
          pelvis: [-0.15 * impact, 0.12 * impact - 0.06 * (1 - impact), -0.05 * impact],
          torso: [-0.24 * impact, 0.16 * impact - 0.07 * (1 - impact), -0.07 * impact],
          head: [-0.18 * impact, -0.1 * impact + 0.08 * (1 - impact), 0.07 * impact],
          crest_plume: [-0.24 * impact, 0, 0.12 * impact],
          cape_l: [0.24 * impact - 0.03, 0.08 * impact, 0.1 * impact],
          cape_r: [0.26 * impact - 0.02, -0.06 * impact, -0.12 * impact],
          // Shield lifts defensively forward-inward without pulling -Z into visor
          shoulder_l: [
            -0.22 * impact + IDLE_SH_L[0],
            -0.08 * impact + IDLE_SH_L[1],
            0.12 * impact + IDLE_SH_L[2],
          ],
          forearm_l: [
            -0.18 * impact + IDLE_FA_L[0],
            -0.12 * impact + IDLE_FA_L[1],
            IDLE_FA_L[2],
          ],
          shield_l: [0.08 * impact + 0.02, -0.12 * impact - 0.06, 0.04],
          shoulder_r: [
            IDLE_SH_R[0] + 0.16 * impact,
            IDLE_SH_R[1] - 0.2 * impact,
            IDLE_SH_R[2] - 0.32 * impact,
          ],
          forearm_r: IDLE_FA_R,
          blade_r: [IDLE_BL_R[0], IDLE_BL_R[1] + 0.25 * impact, IDLE_BL_R[2]],
          thigh_l: [0.15 * impact, 0, 0.03],
          thigh_r: [0.12 * impact, 0, -0.03],
        },
      };
    }

    case 'recover': {
      const k = 1 - smooth01(u);
      const breath = Math.sin(u * Math.PI) * 0.012;
      return {
        pelvisOffset: [0.018 * k, -0.014 * k + breath, 0.034 * k],
        soleLiftL: 0,
        soleLiftR: 0,
        rot: {
          pelvis: [0.12 * k, 0.26 * k - 0.06 * (1 - k), 0.03 * k],
          torso: [0.16 * k + 0.02 * (1 - k), 0.38 * k - 0.07 * (1 - k), 0.05 * k],
          head: [0.08 * k - 0.02 * (1 - k), -0.32 * k + 0.08 * (1 - k), 0],
          crest_plume: [0.12 * k, 0, -0.08 * k],
          cape_l: [0.04 * k - 0.03, -0.14 * k, 0.08 * k],
          cape_r: [0.06 * k - 0.02, -0.16 * k, -0.08 * k],
          shoulder_l: [
            -0.08 * k + IDLE_SH_L[0] * (1 - k),
            0.52 * k + IDLE_SH_L[1] * (1 - k),
            0.38 * k + IDLE_SH_L[2] * (1 - k),
          ],
          forearm_l: [-0.16 * k + IDLE_FA_L[0] * (1 - k), -0.08 * k + IDLE_FA_L[1] * (1 - k), -0.04],
          shield_l: [0.02, 0.2 * k - 0.06 * (1 - k), 0.08 * k + 0.02],
          shoulder_r: [
            -0.55 * k + IDLE_SH_R[0] * (1 - k),
            0.12 * k + IDLE_SH_R[1] * (1 - k),
            -0.24 * k + IDLE_SH_R[2] * (1 - k),
          ],
          forearm_r: [
            -0.18 * k + IDLE_FA_R[0] * (1 - k),
            0.12 * k + IDLE_FA_R[1] * (1 - k),
            0.05 * k + IDLE_FA_R[2] * (1 - k),
          ],
          blade_r: [
            0.35 * k + IDLE_BL_R[0] * (1 - k),
            -0.1 * k + IDLE_BL_R[1] * (1 - k),
            -1.05 * k + IDLE_BL_R[2] * (1 - k),
          ],
          thigh_l: [-0.14 * k - 0.03 * (1 - k), 0, 0.03],
          thigh_r: [0.12 * k + 0.03 * (1 - k), 0, -0.03],
        },
      };
    }

    case 'defeat': {
      // True kneeling-into-side-slumped origami collapse!
      // Knees fold & boots tilt naturally onto the floor (`freeFeetBlend`), torso slumps low,
      // left shield swings OUTWARD (+X, ry > 0!) completely clear of helmet and rests above y >= 0.01m!
      const buckle = smooth01(u / 0.42);
      const topple = smooth01((u - 0.28) / 0.72);
      return {
        freeFeetBlend: buckle,
        pelvisOffset: [
          -0.025 * topple,
          -0.072 * buckle - 0.048 * topple,
          -0.02 * buckle + 0.02 * topple,
        ],
        soleLiftL: 0,
        soleLiftR: 0,
        rot: {
          pelvis: [
            0.34 * buckle + 0.32 * topple,
            -0.08 * buckle - 0.08 * topple,
            0.2 * topple,
          ],
          torso: [
            0.16 * buckle + 0.22 * topple,
            -0.08 * topple,
            0.08 * topple,
          ],
          head: [
            -0.04 * buckle - 0.08 * topple,
            0.22 * buckle + 0.18 * topple,
            0.12 * topple,
          ],
          crest_plume: [0.14 * topple, 0, 0.14 * topple],
          cape_l: [-0.22 * buckle - 0.22 * topple, 0.06 * topple, 0.1 * topple],
          cape_r: [-0.22 * buckle - 0.22 * topple, -0.06 * topple, -0.1 * topple],
          // Swing shield arm cleanly outward (+X) & rest shield angled flat above floor (0 head/floor hits!)
          shoulder_l: [
            -0.16 * buckle - 0.12 * topple,
            0.52 * buckle + 0.34 * topple,
            0.56 * buckle + 0.42 * topple,
          ],
          forearm_l: [-0.14 * buckle - 0.08 * topple, -0.06, 0.18 * topple],
          shield_l: [-0.18 * topple, 0.24 * topple, 0.56 * topple],
          // Right sword arm splays outward to rest wind-blade cleanly above floor beside right flank
          shoulder_r: [
            -0.38 * buckle - 0.44 * topple,
            -0.1 * topple,
            -0.46 * buckle - 0.36 * topple,
          ],
          forearm_r: [-0.18 * topple, 0.08, -0.12 * topple],
          blade_r: [
            0.16 * topple - 0.22 * (1 - topple),
            -0.55 * topple - 2.78 * (1 - topple),
            -0.78 * topple + 0.1 * (1 - topple),
          ],
          // Knees buckle & splay outward into genuine kneeling collapse while boots tilt onto ground
          thigh_l: [
            -0.22 * buckle - 0.18 * topple,
            0.22 * topple,
            0.38 * buckle + 0.28 * topple,
          ],
          foot_l: [
            0.22 * buckle + 0.16 * topple,
            0,
            0.22 * topple,
          ],
          thigh_r: [
            -0.2 * buckle - 0.16 * topple,
            -0.22 * topple,
            -0.36 * buckle - 0.26 * topple,
          ],
          foot_r: [
            0.22 * buckle + 0.18 * topple,
            0,
            -0.22 * topple,
          ],
        },
      };
    }
  }
}

export class WindGuardRig {
  readonly root = new THREE.Group();
  readonly bones: Record<WindGuardBoneName, THREE.Bone>;
  readonly skeleton: THREE.Skeleton;
  readonly surfaceMaterial: THREE.MeshStandardMaterial;
  readonly cutEdgeMaterial: THREE.MeshStandardMaterial;
  readonly surfaceMesh: THREE.SkinnedMesh;
  readonly cutEdgeMesh: THREE.SkinnedMesh;
  readonly sockets: Record<WindGuardSocketName, THREE.Object3D>;

  private readonly boneList: THREE.Bone[] = [];
  private readonly restPositions = new Map<WindGuardBoneName, THREE.Vector3>();
  private readonly uTelegraph = { value: 0 };
  private readonly uHitFlash = { value: 0 };

  private activeClip: WindGuardClipName = 'idle';
  private activeLoop = true;
  private activeSpeed = 1;
  private clipTimeSec = 0;

  private blendDurationSec = 0;
  private blendElapsedSec = 0;
  private readonly blendFromPos = new Map<WindGuardBoneName, THREE.Vector3>();
  private readonly blendFromQuat = new Map<WindGuardBoneName, THREE.Quaternion>();

  private readonly surfaceTriCount: number;
  private readonly cutEdgeTriCount: number;
  private readonly totalVertCount: number;

  // Pre-allocated scratch math objects (zero per-frame heap allocations!)
  private readonly tmpEuler = new THREE.Euler();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpQuat2 = new THREE.Quaternion();
  private readonly tmpQuat3 = new THREE.Quaternion();
  private readonly tmpQuat4 = new THREE.Quaternion();
  private readonly tmpQuat5 = new THREE.Quaternion();
  private readonly tmpQuatFreeL = new THREE.Quaternion();
  private readonly tmpQuatFreeR = new THREE.Quaternion();
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();

  constructor(options: WindGuardRigOptions = {}) {
    this.root.name = options.entityId ? `wind-guard.${options.entityId}` : 'wind-guard.rig';

    const boneMap = {} as Record<WindGuardBoneName, THREE.Bone>;
    const boneIdx = {} as Record<WindGuardBoneName, number>;
    const worldRest = {} as Record<WindGuardBoneName, Vec3Tuple>;

    for (const spec of BONE_REST_SPECS) {
      const bone = new THREE.Bone();
      bone.name = spec.name;
      boneIdx[spec.name] = this.boneList.length;
      this.boneList.push(bone);
      boneMap[spec.name] = bone;
      worldRest[spec.name] = spec.pos;

      if (spec.parent) {
        const rel = vSub(spec.pos, worldRest[spec.parent]);
        bone.position.set(rel[0], rel[1], rel[2]);
        boneMap[spec.parent].add(bone);
      } else {
        bone.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      }
      this.restPositions.set(spec.name, bone.position.clone());
    }
    this.bones = boneMap;

    const socketMap = {} as Record<WindGuardSocketName, THREE.Object3D>;
    for (const sName of WIND_GUARD_SOCKET_NAMES) {
      const spec = SOCKET_REST_SPECS[sName];
      const obj = new THREE.Object3D();
      obj.name = `socket.${sName}`;
      const rel = vSub(spec.worldPos, worldRest[spec.bone]);
      obj.position.set(rel[0], rel[1], rel[2]);
      this.bones[spec.bone].add(obj);
      socketMap[sName] = obj;
    }
    this.sockets = socketMap;

    if (options.entityId) {
      this.attachFoeAnchors(options.entityId);
    }

    const builder = new OrigamiGeometryBuilder(boneIdx);
    authorWindGuardGeometry(builder);

    const surfaceGeom = OrigamiGeometryBuilder.toBufferGeometry(builder.surface, -0.15);
    // Smooth outward vertex normals across cut-edge ridge & miter joints (threshold 0.05 > 0 keeps all fn.dot(vn) > 0)
    const cutEdgeGeom = OrigamiGeometryBuilder.toBufferGeometry(builder.cutEdge, 0.05);

    this.surfaceTriCount = builder.surface.pos.length / 9;
    this.cutEdgeTriCount = builder.cutEdge.pos.length / 9;
    this.totalVertCount = (builder.surface.pos.length + builder.cutEdge.pos.length) / 3;

    this.surfaceMaterial = new THREE.MeshStandardMaterial({
      name: 'wind-guard.surface',
      vertexColors: true,
      flatShading: true,
      side: THREE.FrontSide,
      roughness: 0.9,
      metalness: 0.02,
    });
    injectFeedbackShader(
      this.surfaceMaterial,
      this.uTelegraph,
      this.uHitFlash,
      'wind-guard-surface'
    );

    this.cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: 'wind-guard.cut-edge',
      vertexColors: true,
      flatShading: false,
      side: THREE.FrontSide,
      roughness: 0.68,
      metalness: 0.0,
      emissive: new THREE.Color(PALETTE.cutEdge),
      emissiveIntensity: 0.16,
    });
    injectFeedbackShader(
      this.cutEdgeMaterial,
      this.uTelegraph,
      this.uHitFlash,
      'wind-guard-cutedge'
    );

    this.surfaceMesh = new THREE.SkinnedMesh(surfaceGeom, this.surfaceMaterial);
    this.surfaceMesh.name = 'wind-guard.surface-mesh';
    this.surfaceMesh.castShadow = true;
    this.surfaceMesh.receiveShadow = true;
    this.surfaceMesh.frustumCulled = false;

    this.cutEdgeMesh = new THREE.SkinnedMesh(cutEdgeGeom, this.cutEdgeMaterial);
    this.cutEdgeMesh.name = 'wind-guard.cut-edge-mesh';
    this.cutEdgeMesh.castShadow = true;
    this.cutEdgeMesh.receiveShadow = true;
    this.cutEdgeMesh.frustumCulled = false;

    this.surfaceMesh.add(this.bones.root_ground);
    this.root.add(this.surfaceMesh, this.cutEdgeMesh);
    this.root.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(this.boneList);
    this.surfaceMesh.bind(this.skeleton);
    this.cutEdgeMesh.bind(this.skeleton, new THREE.Matrix4());

    for (const bName of WIND_GUARD_BONE_NAMES) {
      this.blendFromPos.set(bName, this.bones[bName].position.clone());
      this.blendFromQuat.set(bName, this.bones[bName].quaternion.clone());
    }

    const startClip = options.initialClip ?? 'idle';
    this.playClip(startClip, { blendSec: 0 });
    this.sampleClip(startClip, 0);
  }

  /** Attaches engine-required `moss.foe.<entityId>.{strike,weak,head,ground}` anchors to real bones. */
  attachFoeAnchors(entityId: string): void {
    const mapping: ReadonlyArray<readonly [string, WindGuardSocketName]> = [
      ['strike', 'strike'],
      ['weak', 'weak'],
      ['head', 'head'],
      ['ground', 'ground'],
    ];
    for (const [suffix, socketKey] of mapping) {
      const fullName = `moss.foe.${entityId}.${suffix}`;
      if (this.root.getObjectByName(fullName)) continue;
      const srcSocket = this.sockets[socketKey];
      const anchor = new THREE.Object3D();
      anchor.name = fullName;
      anchor.position.copy(srcSocket.position);
      srcSocket.parent?.add(anchor);
    }
  }

  playClip(name: WindGuardClipName, options: WindGuardPlayOptions = {}): void {
    const spec = WIND_GUARD_CLIP_SPECS[name];
    const blendSec = options.blendSec ?? 0.12;
    if (blendSec > 0) {
      for (const bName of WIND_GUARD_BONE_NAMES) {
        this.blendFromPos.get(bName)!.copy(this.bones[bName].position);
        this.blendFromQuat.get(bName)!.copy(this.bones[bName].quaternion);
      }
      this.blendDurationSec = blendSec;
      this.blendElapsedSec = 0;
    } else {
      this.blendDurationSec = 0;
      this.blendElapsedSec = 0;
    }

    this.activeClip = name;
    this.activeLoop = options.loop ?? spec.loop;
    this.activeSpeed = options.speed ?? 1;
    const startNorm = clamp(options.startNormalized ?? 0, 0, 1);
    this.clipTimeSec = startNorm * spec.durationSec;
  }

  /** Direct deterministic normalized-time pose evaluation (`u in [0, 1]`, no active crossfade). */
  sampleClip(name: WindGuardClipName, normalizedTime: number): void {
    const spec = WIND_GUARD_CLIP_SPECS[name];
    this.activeClip = name;
    this.activeLoop = spec.loop;
    const u = this.resolveNormalizedTime(spec, normalizedTime);
    this.clipTimeSec = u * spec.durationSec;
    this.blendDurationSec = 0;
    this.applyPoseTarget(evaluateClipPose(name, u), 1);
  }

  /**
   * External phase-driven sampling compatible with active `playClip(..., { blendSec })` crossfades!
   * Advances active crossfade timer by `dtSec` and smoothly blends from snapshot pose to target `(name, normalizedTime)`.
   */
  sampleClipBlended(name: WindGuardClipName, normalizedTime: number, dtSec: number): void {
    const spec = WIND_GUARD_CLIP_SPECS[name];
    this.activeClip = name;
    this.activeLoop = spec.loop;
    const u = this.resolveNormalizedTime(spec, normalizedTime);
    this.clipTimeSec = u * spec.durationSec;

    let blendAlpha = 1;
    if (this.blendDurationSec > 0) {
      this.blendElapsedSec += Math.max(0, dtSec);
      blendAlpha = smooth01(this.blendElapsedSec / this.blendDurationSec);
      if (blendAlpha >= 1) {
        this.blendDurationSec = 0;
      }
    }
    this.applyPoseTarget(evaluateClipPose(name, u), blendAlpha);
  }

  private resolveNormalizedTime(spec: WindGuardClipSpec, normalizedTime: number): number {
    if (normalizedTime >= 0 && normalizedTime <= 1) {
      return normalizedTime;
    }
    if (spec.loop) {
      return ((normalizedTime % 1) + 1) % 1;
    }
    return clamp(normalizedTime, 0, 1);
  }

  update(dtSec: number): void {
    const dt = Math.max(0, dtSec);
    const spec = WIND_GUARD_CLIP_SPECS[this.activeClip];
    this.clipTimeSec += dt * this.activeSpeed;

    let u: number;
    if (this.activeLoop) {
      u = (((this.clipTimeSec / spec.durationSec) % 1) + 1) % 1;
    } else {
      u = clamp(this.clipTimeSec / spec.durationSec, 0, 1);
    }

    let blendAlpha = 1;
    if (this.blendDurationSec > 0) {
      this.blendElapsedSec += dt;
      blendAlpha = smooth01(this.blendElapsedSec / this.blendDurationSec);
      if (blendAlpha >= 1) {
        this.blendDurationSec = 0;
      }
    }

    this.applyPoseTarget(evaluateClipPose(this.activeClip, u), blendAlpha);
  }

  private applyPoseTarget(pose: PoseTarget, blendAlpha: number): void {
    for (const bName of WIND_GUARD_BONE_NAMES) {
      const bone = this.bones[bName];
      const restPos = this.restPositions.get(bName)!;
      bone.position.copy(restPos);

      const e = pose.rot[bName];
      if (e) {
        this.tmpEuler.set(e[0], e[1], e[2], 'XYZ');
        bone.quaternion.setFromEuler(this.tmpEuler);
      } else {
        bone.quaternion.identity();
      }
    }

    if (pose.pelvisOffset) {
      const restP = this.restPositions.get('pelvis')!;
      this.bones.pelvis.position.set(
        restP.x + pose.pelvisOffset[0],
        restP.y + pose.pelvisOffset[1],
        restP.z + pose.pelvisOffset[2]
      );
    }

    const freeW = clamp(pose.freeFeetBlend ?? 0, 0, 1);
    this.tmpQuatFreeL.copy(this.bones.foot_l.quaternion);
    this.tmpQuatFreeR.copy(this.bones.foot_r.quaternion);

    // Analytical zero-allocation foot-grounding solver in root_ground local space
    this.bones.root_ground.updateWorldMatrix(true, true);
    const rootWorldQuat = this.bones.root_ground.getWorldQuaternion(this.tmpQuat2);
    const rootInvQuat = this.tmpQuat3.copy(rootWorldQuat).invert();

    const solveFoot = (
      thighName: 'thigh_l' | 'thigh_r',
      footName: 'foot_l' | 'foot_r',
      soleName: 'soleL' | 'soleR',
      targetLift: number,
      footPitch: number,
      freeFootQuat: THREE.Quaternion
    ) => {
      const thigh = this.bones[thighName];
      const foot = this.bones[footName];
      const sole = this.sockets[soleName];

      if (freeW < 1) {
        thigh.getWorldQuaternion(this.tmpQuat);
        const pelvisYaw = pose.rot.pelvis?.[1] ?? 0;
        this.tmpEuler.set(footPitch, pelvisYaw, 0, 'YXZ');
        this.tmpQuat5.setFromEuler(this.tmpEuler);
        this.tmpQuat4.copy(rootWorldQuat).multiply(this.tmpQuat5);
        foot.quaternion.copy(this.tmpQuat).invert().multiply(this.tmpQuat4);
        if (freeW > 0) {
          foot.quaternion.slerp(freeFootQuat, freeW);
        }
      } else {
        foot.quaternion.copy(freeFootQuat);
      }
      foot.updateMatrixWorld(true);

      let dyRoot = 0;
      if (freeW === 0) {
        sole.getWorldPosition(this.tmpVecA);
        this.root.worldToLocal(this.tmpVecA);
        dyRoot = Math.max(0, targetLift) - this.tmpVecA.y;
      } else {
        // Check exact lowest Y of all 6 boot sole perimeter corners + ankle ring in root space
        // (foot local origin is at [+/-0.15, 0.085, 0.015], so sole bottom is at local y = -0.085)
        let minCornerY = Infinity;
        const corners: ReadonlyArray<Vec3Tuple> = [
          [0, -0.085, 0.13],
          [0.08, -0.085, 0.057],
          [0.076, -0.085, -0.06],
          [0, -0.085, -0.107],
          [-0.076, -0.085, -0.06],
          [-0.08, -0.085, 0.057],
          [0, -0.047, 0.135],
          [0, -0.047, -0.11],
        ];
        for (const c of corners) {
          this.tmpVecA.set(c[0], c[1], c[2]).applyMatrix4(foot.matrixWorld);
          this.root.worldToLocal(this.tmpVecA);
          if (this.tmpVecA.y < minCornerY) minCornerY = this.tmpVecA.y;
        }
        // Rest lowest tilted boot edge right on y = 0.001m floor!
        dyRoot = 0.001 * freeW + Math.max(0, targetLift) * (1 - freeW) - minCornerY;
      }

      if (Math.abs(dyRoot) > 1e-5) {
        const thighInRootQuat = thigh.getWorldQuaternion(this.tmpQuat).premultiply(rootInvQuat);
        this.tmpVecB.set(0, dyRoot, 0).applyQuaternion(thighInRootQuat.invert());
        foot.position.add(this.tmpVecB);
      }
    };

    solveFoot(
      'thigh_l',
      'foot_l',
      'soleL',
      pose.soleLiftL ?? 0,
      pose.footPitchL ?? 0,
      this.tmpQuatFreeL
    );
    solveFoot(
      'thigh_r',
      'foot_r',
      'soleR',
      pose.soleLiftR ?? 0,
      pose.footPitchR ?? 0,
      this.tmpQuatFreeR
    );

    if (blendAlpha < 1) {
      for (const bName of WIND_GUARD_BONE_NAMES) {
        if (bName === 'root_ground') continue;
        const bone = this.bones[bName];
        bone.position.lerpVectors(this.blendFromPos.get(bName)!, bone.position, blendAlpha);
        this.tmpQuat.copy(bone.quaternion);
        bone.quaternion.slerpQuaternions(
          this.blendFromQuat.get(bName)!,
          this.tmpQuat,
          blendAlpha
        );
      }
    }

    this.root.updateMatrixWorld(true);
  }

  setFacingYaw(yawRad: number): void {
    this.root.rotation.y = yawRad;
    this.root.updateMatrixWorld(true);
  }

  setCompassDirection(dir: CompassDirection): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  setTelegraph(weight: number): void {
    this.uTelegraph.value = clamp(weight, 0, 1);
  }

  setHitFlash(weight: number): void {
    this.uHitFlash.value = clamp(weight, 0, 1);
  }

  setSurfaceFeedback(feedback: WindGuardSurfaceFeedback): void {
    if (feedback.telegraph !== undefined) {
      this.setTelegraph(feedback.telegraph);
    }
    if (feedback.hitFlash !== undefined) {
      this.setHitFlash(feedback.hitFlash);
    }
  }

  getTelegraph(): number {
    return this.uTelegraph.value;
  }

  getHitFlash(): number {
    return this.uHitFlash.value;
  }

  getSocketWorldPosition(
    socket: WindGuardSocketName,
    target: THREE.Vector3 = new THREE.Vector3()
  ): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.sockets[socket].getWorldPosition(target);
  }

  getBudgetStats(): WindGuardBudgetStats {
    return {
      triangles: this.surfaceTriCount + this.cutEdgeTriCount,
      surfaceTriangles: this.surfaceTriCount,
      cutEdgeTriangles: this.cutEdgeTriCount,
      vertices: this.totalVertCount,
      bones: this.boneList.length,
      deformBones: this.boneList.length - 1,
      materials: 2,
      drawCalls: 2,
      clips: [...WIND_GUARD_CLIP_NAMES],
      sockets: [...WIND_GUARD_SOCKET_NAMES],
    };
  }

  dispose(): void {
    this.surfaceMesh.geometry.dispose();
    this.cutEdgeMesh.geometry.dispose();
    this.surfaceMaterial.dispose();
    this.cutEdgeMaterial.dispose();
    this.skeleton.dispose();
  }
}

export function createWindGuardRig(options?: WindGuardRigOptions): WindGuardRig {
  return new WindGuardRig(options);
}

class WindGuardActorInstance implements ActorAdapter {
  readonly rig: WindGuardRig;
  readonly world: THREE.Group;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastPhase = '';
  private prevX = 0;
  private prevZ = 0;
  private currentYaw = 0;
  private gaitCycle = 0;
  private turnTimer = 0;
  private lastEventId = -1;
  private eventHitPulse = 0;

  constructor(private readonly entityId: string) {
    this.rig = new WindGuardRig({ entityId });
    this.world = this.rig.root;
  }

  update(state: GameState, pawn: Pawn): void {
    const reset =
      state.epoch !== this.lastEpoch || this.lastTick < 0 || state.tick < this.lastTick;
    if (reset) {
      this.lastEpoch = state.epoch;
      this.lastTick = -1;
      this.lastPhase = '';
      this.prevX = pawn.x;
      this.prevZ = pawn.z;
      this.currentYaw = pawn.yaw;
      this.gaitCycle = 0;
      this.turnTimer = 0;
      this.lastEventId = -1;
      this.eventHitPulse = 0;
    }

    if (state.tick === this.lastTick) return;
    const dt =
      this.lastTick < 0 ? 1 / 60 : clamp((state.tick - this.lastTick) / 60, 0, 0.12);
    this.lastTick = state.tick;
    this.world.visible = true;

    const travel = Math.hypot(pawn.x - this.prevX, pawn.z - this.prevZ);
    this.prevX = pawn.x;
    this.prevZ = pawn.z;
    this.gaitCycle = (this.gaitCycle + travel / 0.92) % 1;

    const lockedFacing = pawn.phase === 'windup' || pawn.phase === 'active';
    const targetYaw = lockedFacing ? pawn.attackYaw : pawn.yaw;
    const yawDiff = Math.atan2(
      Math.sin(targetYaw - this.currentYaw),
      Math.cos(targetYaw - this.currentYaw)
    );
    this.currentYaw += clamp(yawDiff, -dt * 11, dt * 11);

    if (pawn.phase === 'idle' && Math.abs(yawDiff) > 0.38 && travel < 0.01) {
      this.turnTimer = Math.max(this.turnTimer, 0.45);
    }
    this.turnTimer = Math.max(0, this.turnTimer - dt);

    this.world.position.set(pawn.x, pawn.y, pawn.z);
    this.world.rotation.y = this.currentYaw;

    for (let i = state.events.length - 1; i >= 0; i--) {
      const ev = state.events[i];
      if (ev.id <= this.lastEventId) break;
      const isSelf =
        ev.target === 'boss' &&
        (ev.targetId
          ? ev.targetId === this.entityId || ev.targetId === pawn.look
          : pawn === state.boss);
      if (!isSelf) continue;
      if (
        ev.kind === 'hit' ||
        ev.kind === 'interrupt' ||
        ev.kind === 'wind-contact' ||
        ev.kind === 'ember-contact' ||
        ev.kind === 'reflect-contact' ||
        ev.kind === 'heavy-impact'
      ) {
        this.eventHitPulse = 1;
        break;
      }
    }
    if (state.events.length > 0) {
      this.lastEventId = state.events[state.events.length-1].id;
    }
    this.eventHitPulse = Math.max(0, this.eventHitPulse - dt * 5.5);

    const progress = clamp(pawn.progress || 0, 0, 1);
    let desiredClip: WindGuardClipName = 'idle';
    let sampleU: number | null = null;

    switch (pawn.phase) {
      case 'idle':
      case 'rest':
        if (this.turnTimer > 0) {
          desiredClip = 'turn';
          sampleU = 1 - clamp(this.turnTimer / 0.45, 0, 1);
        } else {
          desiredClip = 'idle';
          sampleU = (state.elapsed * 0.625) % 1;
        }
        break;
      case 'walk':
      case 'dodge':
        desiredClip = 'move';
        sampleU = travel > 1e-4 ? this.gaitCycle : (state.elapsed * 1.15) % 1;
        break;
      case 'windup':
      case 'charge':
        desiredClip = 'charge';
        sampleU = progress;
        break;
      case 'active':
      case 'attack':
        desiredClip = 'attack';
        sampleU = progress;
        break;
      case 'recover':
      case 'guard':
        desiredClip = 'recover';
        sampleU = progress;
        break;
      case 'hurt':
        desiredClip = 'hit';
        sampleU = progress;
        break;
      case 'dead':
        desiredClip = 'defeat';
        sampleU = progress;
        break;
    }

    if (this.lastPhase !== pawn.phase) {
      this.rig.playClip(desiredClip, {
        blendSec: reset ? 0 : 0.08,
        startNormalized: sampleU ?? 0,
      });
      this.lastPhase = pawn.phase;
    }

    if (sampleU !== null) {
      this.rig.sampleClipBlended(desiredClip, sampleU, reset ? 0 : dt);
    } else {
      this.rig.update(dt);
    }

    const telegraphWeight =
      pawn.phase === 'windup' || pawn.phase === 'charge' ? smooth01(progress) * 0.9 : 0;
    const flashWeight = clamp(Math.max(pawn.hitFlash || 0, this.eventHitPulse), 0, 1);
    this.rig.setSurfaceFeedback({
      telegraph: telegraphWeight,
      hitFlash: flashWeight,
    });
  }

  dispose(): void {
    this.rig.dispose();
  }
}

export const windGuardActor: AuthoredActor = defineActor({
  schema: ACTOR_ADAPTER_ABI,
  look: 'wind-guard',
  originalSource:
    'src/islands/wind-lantern/actors/wind-guard/WindGuardRig.ts (100% original procedural Three.js origami SkinnedMesh rig)',
  rights: 'Project-original authored code for ZhiweiWei-NAMI/ripple-island; zero external 3D/texture assets.',
  create: (entityId: string): ActorAdapter => new WindGuardActorInstance(entityId),
});

export default windGuardActor;
