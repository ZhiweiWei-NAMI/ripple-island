/**
 * A012 苔跳王·大团子 (Moss King) — Morning Moss Island Boss
 * 100% original procedural 3D folded-paper SkinnedMesh rig & engine ActorAdapter.
 *
 * Coordinate frame: metres, +Y up, +Z forward (S yaw = 0), ground anchor at (0, 0, 0).
 * Standing height: ~2.41 m (royal leaf plume apex), chubby boulder width ~2.45 m (arms) / ~1.90 m (torso).
 * Strictly 3 MeshStandardMaterials (all THREE.FrontSide with verified outward CCW winding),
 * batched into 3 real weighted THREE.SkinnedMesh draw calls sharing 1 THREE.Skeleton
 * (27 bones: 1 ground origin root bone + 26 active deforming skin bones).
 */
import * as THREE from 'three';
import {
  ACTOR_ADAPTER_ABI,
  defineActor,
  type ActorAdapter,
  type AuthoredActor,
} from '../../../../actors/assetAdapter';
import type { Ability, GameState, Pawn } from '../../../../game/contract';

export type Vec3Tuple = readonly [number, number, number];

export const MOSS_KING_BONE_NAMES = [
  'ground',
  'pelvis',
  'spine',
  'belly',
  'chest',
  'head',
  'crown',
  'weak_core',
  'plume_center',
  'plume_l',
  'plume_r',
  'mantle_front',
  'mantle_l',
  'mantle_r',
  'mantle_back',
  'shoulder_l',
  'forearm_l',
  'fist_l',
  'shoulder_r',
  'forearm_r',
  'fist_r',
  'thigh_l',
  'shin_l',
  'foot_l',
  'thigh_r',
  'shin_r',
  'foot_r',
] as const;

export type MossKingBoneName = (typeof MOSS_KING_BONE_NAMES)[number];

export const MOSS_KING_CLIP_NAMES = [
  'idle',
  'move',
  'turn',
  'chargeLeap',
  'attackLeap',
  'chargeSweep',
  'attackSweep',
  'hit',
  'guardBreak',
  'recover',
  'defeat',
] as const;

export type MossKingClipName = (typeof MOSS_KING_CLIP_NAMES)[number];

export const MOSS_KING_SOCKET_NAMES = [
  'ground',
  'soleL',
  'soleR',
  'palmL',
  'palmR',
  'strike',
  'weak',
  'head',
  'crownTop',
  'bellyCenter',
] as const;

export type MossKingSocketName = (typeof MOSS_KING_SOCKET_NAMES)[number];

export type CompassDirection = 'S' | 'SE' | 'E' | 'NE' | 'N' | 'NW' | 'W' | 'SW';

export const COMPASS_YAW_RAD: Readonly<Record<CompassDirection, number>> = {
  S: 0,
  SE: Math.PI * 0.25,
  E: Math.PI * 0.5,
  NE: Math.PI * 0.75,
  N: Math.PI,
  NW: -Math.PI * 0.75,
  W: -Math.PI * 0.5,
  SW: -Math.PI * 0.25,
};

export const MOSS_KING_CLIP_META: Readonly<
  Record<MossKingClipName, { readonly durationSec: number; readonly loop: boolean }>
> = {
  idle: { durationSec: 2.2, loop: true },
  move: { durationSec: 1.08, loop: true },
  turn: { durationSec: 0.76, loop: false },
  chargeLeap: { durationSec: 0.76, loop: false },
  attackLeap: { durationSec: 0.96, loop: false },
  chargeSweep: { durationSec: 0.6, loop: false },
  attackSweep: { durationSec: 0.72, loop: false },
  hit: { durationSec: 0.48, loop: false },
  guardBreak: { durationSec: 1.1, loop: false },
  recover: { durationSec: 0.88, loop: false },
  defeat: { durationSec: 1.35, loop: false },
};

export interface MossKingSurfaceFeedback {
  readonly telegraph?: number;
  readonly hitFlash?: number;
  readonly guardBreak?: number;
}

export interface MossKingPlayOptions {
  readonly loop?: boolean;
  readonly fadeSec?: number;
  readonly speed?: number;
  readonly restart?: boolean;
  readonly sweepDirection?: 1 | -1;
  readonly turnSign?: 1 | -1;
}

export interface MossKingBudgetStats {
  readonly triangles: number;
  readonly vertices: number;
  readonly bones: number;
  readonly deformingBones: number;
  readonly materials: number;
  readonly drawCalls: number;
  readonly skinnedMeshes: number;
  readonly clips: readonly MossKingClipName[];
  readonly sockets: readonly MossKingSocketName[];
}

export interface MossKingRigOptions {
  readonly entityId?: string;
}

/** Approved Morning Moss Boss papercraft palette */
export const MOSS_KING_PALETTE = {
  mossTop: '#53764C',
  mossTopAlt: '#4C6E45',
  mossMid: '#44633F',
  mossMidAlt: '#3D5B39',
  mossShadow: '#324C2F',
  mossDeep: '#283E25',
  bellyHighlight: '#EAB95E',
  bellyUpperSide: '#E0AF55',
  bellyMid: '#D8A34B',
  bellyLowerSide: '#CA933E',
  bellyBase: '#BD8838',
  cutEdge: '#FAF6EE',
  cutEdgeShade: '#EFE7D8',
  eyeCream: '#FFF6DE',
  eyeIvory: '#FAF6EE',
  leafUpperA: '#9EBD57',
  leafUpperB: '#A8C760',
  leafMidA: '#85A545',
  leafMidB: '#8FAF4E',
  leafLowerA: '#6D8C37',
  leafLowerB: '#77973E',
  leafUnderA: '#648332',
  leafUnderB: '#536F2A',
  plumeLight: '#8FB14E',
  plumeMid: '#74963D',
  plumeBackA: '#70923A',
  plumeBackB: '#5D7C2E',
  crownOuterA: '#E9BA55',
  crownOuterB: '#DDA943',
  crownInner: '#CCA03D',
  crownRimGold: '#F3C96C',
  gemLight: '#8EC479',
  gemMid: '#6FA86E',
  gemDark: '#558D56',
  coreAmber: '#FFE074',
  coreGold: '#FFF3B8',
  coreSprout: '#9BE06C',
  coreEmerald: '#78C652',
  armStoneTop: '#4C6E44',
  armStoneMid: '#3E5E38',
  fistTop: '#7C974B',
  fistMid: '#6A843E',
  fistSide: '#556C30',
  footTop: '#809949',
  footTopLight: '#8CA653',
  footSide: '#657C38',
  footShadow: '#50642A',
  footSole: '#3B4C20',
  telegraphOrange: '#FF8826',
  hitFlashWhite: '#FFFDF7',
} as const;

type WeightSpec = MossKingBoneName | ReadonlyArray<readonly [MossKingBoneName, number]>;

interface WeightedVertex {
  readonly p: Vec3Tuple;
  readonly w: WeightSpec;
}

interface SkinAccumulator {
  readonly pos: number[];
  readonly col: number[];
  readonly idx: number[];
  readonly wgt: number[];
}

interface BoneRestSpec {
  readonly name: MossKingBoneName;
  readonly parent: MossKingBoneName | null;
  readonly worldPos: Vec3Tuple;
}

const BONE_SPECS: readonly BoneRestSpec[] = [
  { name: 'ground', parent: null, worldPos: [0, 0, 0] },
  { name: 'pelvis', parent: 'ground', worldPos: [0, 0.58, 0] },
  { name: 'spine', parent: 'pelvis', worldPos: [0, 0.92, 0] },
  { name: 'belly', parent: 'spine', worldPos: [0, 0.7, 0.56] },
  { name: 'chest', parent: 'spine', worldPos: [0, 1.25, 0.02] },
  { name: 'head', parent: 'chest', worldPos: [0, 1.52, 0.04] },
  { name: 'crown', parent: 'head', worldPos: [0, 1.7, 0.06] },
  { name: 'weak_core', parent: 'head', worldPos: [0, 1.55, 0.04] },
  { name: 'plume_center', parent: 'crown', worldPos: [0, 1.83, -0.02] },
  { name: 'plume_l', parent: 'crown', worldPos: [0.11, 1.83, 0.01] },
  { name: 'plume_r', parent: 'crown', worldPos: [-0.11, 1.83, 0.01] },
  { name: 'mantle_front', parent: 'head', worldPos: [0, 1.58, 0.45] },
  { name: 'mantle_l', parent: 'head', worldPos: [0.54, 1.48, 0.02] },
  { name: 'mantle_r', parent: 'head', worldPos: [-0.54, 1.48, 0.02] },
  { name: 'mantle_back', parent: 'chest', worldPos: [0, 1.44, -0.5] },
  { name: 'shoulder_l', parent: 'chest', worldPos: [0.9, 1.06, 0.06] },
  { name: 'forearm_l', parent: 'shoulder_l', worldPos: [1.06, 0.78, 0.16] },
  { name: 'fist_l', parent: 'forearm_l', worldPos: [1.1, 0.46, 0.25] },
  { name: 'shoulder_r', parent: 'chest', worldPos: [-0.9, 1.06, 0.06] },
  { name: 'forearm_r', parent: 'shoulder_r', worldPos: [-1.06, 0.78, 0.16] },
  { name: 'fist_r', parent: 'forearm_r', worldPos: [-1.1, 0.46, 0.25] },
  { name: 'thigh_l', parent: 'pelvis', worldPos: [0.49, 0.46, 0.16] },
  { name: 'shin_l', parent: 'thigh_l', worldPos: [0.51, 0.25, 0.22] },
  { name: 'foot_l', parent: 'shin_l', worldPos: [0.53, 0.09, 0.26] },
  { name: 'thigh_r', parent: 'pelvis', worldPos: [-0.49, 0.46, 0.16] },
  { name: 'shin_r', parent: 'thigh_r', worldPos: [-0.51, 0.25, 0.22] },
  { name: 'foot_r', parent: 'shin_r', worldPos: [-0.53, 0.09, 0.26] },
];

const BONE_WORLD_MAP: Readonly<Record<MossKingBoneName, Vec3Tuple>> = Object.freeze(
  Object.fromEntries(BONE_SPECS.map((s) => [s.name, s.worldPos])) as Record<
    MossKingBoneName,
    Vec3Tuple
  >,
);

const SOCKET_SPECS: Readonly<
  Record<MossKingSocketName, { readonly bone: MossKingBoneName; readonly worldPos: Vec3Tuple }>
> = {
  ground: { bone: 'ground', worldPos: [0, 0, 0] },
  soleL: { bone: 'foot_l', worldPos: [0.53, 0, 0.28] },
  soleR: { bone: 'foot_r', worldPos: [-0.53, 0, 0.28] },
  palmL: { bone: 'fist_l', worldPos: [1.11, 0.34, 0.39] },
  palmR: { bone: 'fist_r', worldPos: [-1.11, 0.34, 0.39] },
  strike: { bone: 'fist_l', worldPos: [1.11, 0.34, 0.41] },
  weak: { bone: 'weak_core', worldPos: [0, 1.64, 0.04] },
  head: { bone: 'head', worldPos: [0, 1.62, 0.28] },
  crownTop: { bone: 'crown', worldPos: [0, 2.06, 0.18] },
  bellyCenter: { bone: 'belly', worldPos: [0, 0.69, 0.89] },
};

const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const smooth01 = (v: number): number => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const add3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale3 = (a: Vec3Tuple, s: number): Vec3Tuple => [a[0] * s, a[1] * s, a[2] * s];
const mix3 = (a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const dot3 = (a: Vec3Tuple, b: Vec3Tuple): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: Vec3Tuple, b: Vec3Tuple): Vec3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const len3 = (a: Vec3Tuple): number => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a: Vec3Tuple): Vec3Tuple => {
  const l = len3(a);
  return l > 1e-8 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
const bezier3 = (a: Vec3Tuple, b: Vec3Tuple, c: Vec3Tuple, t: number): Vec3Tuple => {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
    u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
    u * u * a[2] + 2 * u * t * b[2] + t * t * c[2],
  ];
};

const wv = (p: Vec3Tuple, w: WeightSpec): WeightedVertex => ({ p, w });
const bw2 = (a: MossKingBoneName, b: MossKingBoneName, t: number): WeightSpec => {
  const k = clamp(t, 0, 1);
  if (k <= 0.001) return a;
  if (k >= 0.999) return b;
  return [
    [a, 1 - k],
    [b, k],
  ];
};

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

class SkinBuilder {
  readonly surface: SkinAccumulator = { pos: [], col: [], idx: [], wgt: [] };
  readonly cutEdge: SkinAccumulator = { pos: [], col: [], idx: [], wgt: [] };
  readonly weakCore: SkinAccumulator = { pos: [], col: [], idx: [], wgt: [] };
  private readonly boneIndex: Readonly<Record<MossKingBoneName, number>>;

  constructor(boneIndex: Readonly<Record<MossKingBoneName, number>>) {
    this.boneIndex = boneIndex;
  }

  private pushVertex(bucket: SkinAccumulator, v: WeightedVertex, rgb: Vec3Tuple, tint: number): void {
    bucket.pos.push(v.p[0], v.p[1], v.p[2]);
    bucket.col.push(
      clamp(rgb[0] * tint, 0, 1.5),
      clamp(rgb[1] * tint, 0, 1.5),
      clamp(rgb[2] * tint, 0, 1.5),
    );
    if (typeof v.w === 'string') {
      const bi = this.boneIndex[v.w];
      bucket.idx.push(bi, 0, 0, 0);
      bucket.wgt.push(1, 0, 0, 0);
    } else {
      let sum = 0;
      for (let i = 0; i < Math.min(4, v.w.length); i++) sum += Math.max(0, v.w[i][1]);
      if (sum <= 1e-6) sum = 1;
      for (let i = 0; i < 4; i++) {
        const entry = v.w[i];
        if (entry && entry[1] > 0) {
          bucket.idx.push(this.boneIndex[entry[0]]);
          bucket.wgt.push(entry[1] / sum);
        } else {
          bucket.idx.push(0);
          bucket.wgt.push(0);
        }
      }
    }
  }

  triOriented(
    bucket: SkinAccumulator,
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    hex: string,
    outwardRef: Vec3Tuple,
    tint = 1,
  ): void {
    const ab = sub3(b.p, a.p);
    const ac = sub3(c.p, a.p);
    const n = cross3(ab, ac);
    if (len3(n) < 1e-9) return;
    const rgb = linearRgb(hex);
    if (dot3(n, outwardRef) >= 0) {
      this.pushVertex(bucket, a, rgb, tint);
      this.pushVertex(bucket, b, rgb, tint);
      this.pushVertex(bucket, c, rgb, tint);
    } else {
      this.pushVertex(bucket, a, rgb, tint);
      this.pushVertex(bucket, c, rgb, tint);
      this.pushVertex(bucket, b, rgb, tint);
    }
  }

  quadOriented(
    bucket: SkinAccumulator,
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    d: WeightedVertex,
    hex: string,
    outwardRef: Vec3Tuple,
    tint = 1,
  ): void {
    // Delaunay shorter-diagonal split avoids narrow long-diagonal triangle pairs
    if (len3(sub3(c.p, a.p)) <= len3(sub3(d.p, b.p))) {
      this.triOriented(bucket, a, b, c, hex, outwardRef, tint);
      this.triOriented(bucket, a, c, d, hex, outwardRef, tint * 0.988);
    } else {
      this.triOriented(bucket, a, b, d, hex, outwardRef, tint);
      this.triOriented(bucket, b, c, d, hex, outwardRef, tint * 0.988);
    }
  }

  toGeometry(bucket: SkinAccumulator, smoothBevelNormals = false): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bucket.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(bucket.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bucket.idx, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bucket.wgt, 4));
    g.computeVertexNormals();

    if (smoothBevelNormals) {
      const posAttr = g.getAttribute('position');
      const normAttr = g.getAttribute('normal');
      const count = posAttr.count;
      const faceNormals = new Float32Array(count * 3);
      for (let i = 0; i < count * 3; i++) {
        faceNormals[i] = normAttr.array[i];
      }

      const groups = new Map<string, number[]>();
      for (let i = 0; i < count; i++) {
        const kx = Math.round(posAttr.getX(i) * 2000);
        const ky = Math.round(posAttr.getY(i) * 2000);
        const kz = Math.round(posAttr.getZ(i) * 2000);
        const key = `${kx},${ky},${kz}`;
        let list = groups.get(key);
        if (!list) {
          list = [];
          groups.set(key, list);
        }
        list.push(i);
      }

      for (const list of groups.values()) {
        if (list.length < 2) continue;
        for (const i of list) {
          const fnx = faceNormals[i * 3];
          const fny = faceNormals[i * 3 + 1];
          const fnz = faceNormals[i * 3 + 2];
          let sx = fnx;
          let sy = fny;
          let sz = fnz;
          for (const j of list) {
            if (i === j) continue;
            const jnx = faceNormals[j * 3];
            const jny = faceNormals[j * 3 + 1];
            const jnz = faceNormals[j * 3 + 2];
            const d = fnx * jnx + fny * jny + fnz * jnz;
            if (d > 0.15 && d < 0.9999) {
              sx += jnx * 0.75;
              sy += jny * 0.75;
              sz += jnz * 0.75;
            }
          }
          const px = posAttr.getX(i);
          const pz = posAttr.getZ(i);
          const rLen = Math.hypot(px, pz);
          if (rLen > 1e-3) {
            const rx = (px / rLen) * 0.14;
            const rz = (pz / rLen) * 0.14;
            if (fnx * (sx + rx) + fny * sy + fnz * (sz + rz) > 0.25) {
              sx += rx;
              sz += rz;
            }
          }
          const l = Math.hypot(sx, sy, sz);
          if (l > 1e-6) {
            const nx = sx / l;
            const ny = sy / l;
            const nz = sz / l;
            if (nx * fnx + ny * fny + nz * fnz > 0.2) {
              normAttr.setXYZ(i, nx, ny, nz);
            }
          }
        }
      }
      normAttr.needsUpdate = true;
    }

    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  }
}

interface LeafOptions {
  readonly base: Vec3Tuple;
  readonly tip: Vec3Tuple;
  readonly ctrl: Vec3Tuple;
  readonly sideDir: Vec3Tuple;
  readonly upDir: Vec3Tuple;
  readonly halfWidth: number;
  readonly ridgeHeight: number;
  readonly thickness: number;
  readonly cutRimWidth: number;
  readonly colorLeft: string;
  readonly colorRight: string;
  readonly colorUnderLeft?: string;
  readonly colorUnderRight?: string;
  readonly doubleSidedCutRim?: boolean;
  readonly weightAt: (u: number) => WeightSpec;
  readonly targetBucket?: SkinAccumulator;
}

function addFoldedPaperLeaf(sb: SkinBuilder, opts: LeafOptions): void {
  const bucket = opts.targetBucket ?? sb.surface;
  const side = norm3(opts.sideDir);
  const up = norm3(opts.upDir);
  const stations = [0, 0.3, 0.66, 1.0];
  const widthProfile = [0.24, 0.94, 0.86, 0.0];
  const underL = opts.colorUnderLeft ?? MOSS_KING_PALETTE.leafUnderA;
  const underR = opts.colorUnderRight ?? MOSS_KING_PALETTE.leafUnderB;

  interface StationPts {
    readonly leftOuter: WeightedVertex;
    readonly leftTop: WeightedVertex;
    readonly leftBot: WeightedVertex;
    readonly topRidge: WeightedVertex;
    readonly botRidge: WeightedVertex;
    readonly rightTop: WeightedVertex;
    readonly rightBot: WeightedVertex;
    readonly rightOuter: WeightedVertex;
  }

  const rows: StationPts[] = stations.map((u, idx) => {
    const p = bezier3(opts.base, opts.ctrl, opts.tip, u);
    const wf = widthProfile[idx];
    const w = opts.weightAt(u);
    const arch = Math.sin(Math.PI * u);
    const ridgeH = opts.ridgeHeight * (0.3 + 0.7 * arch);
    const thick = opts.thickness * (0.18 + 0.82 * arch);
    const innerHW = Math.max(0.002, opts.halfWidth * wf);
    const outerHW = idx === stations.length - 1 ? 0 : innerHW + opts.cutRimWidth * (0.72 + 0.28 * wf);
    const droop = -0.008 * wf - (idx === 1 ? 0.007 : 0);
    const edgeDrop = -(0.0045 + opts.cutRimWidth * 0.85);

    return {
      topRidge: wv(add3(p, scale3(up, ridgeH)), w),
      botRidge: wv(add3(p, scale3(up, -thick)), w),
      leftTop: wv(add3(add3(p, scale3(side, -innerHW)), scale3(up, droop + 0.003)), w),
      leftBot: wv(add3(add3(p, scale3(side, -innerHW)), scale3(up, droop - 0.0055)), w),
      rightTop: wv(add3(add3(p, scale3(side, innerHW)), scale3(up, droop + 0.003)), w),
      rightBot: wv(add3(add3(p, scale3(side, innerHW)), scale3(up, droop - 0.0055)), w),
      leftOuter: wv(add3(add3(p, scale3(side, -outerHW)), scale3(up, droop + edgeDrop)), w),
      rightOuter: wv(add3(add3(p, scale3(side, outerHW)), scale3(up, droop + edgeDrop)), w),
    };
  });

  const tipW = opts.weightAt(1);
  const tipInner = wv(opts.tip, tipW);
  const fwdDir = norm3(sub3(opts.tip, opts.base));
  const tipOuter = wv(add3(opts.tip, scale3(fwdDir, opts.cutRimWidth * 1.4)), tipW);

  const r0 = rows[0];
  const backDir = scale3(fwdDir, -1);
  sb.triOriented(bucket, r0.topRidge, r0.leftTop, r0.botRidge, underL, backDir, 0.92);
  sb.triOriented(bucket, r0.topRidge, r0.botRidge, r0.rightTop, underR, backDir, 0.92);

  const topLeftOut = norm3(add3(up, scale3(side, -0.36)));
  const topRightOut = norm3(add3(up, scale3(side, 0.36)));
  const botLeftOut = norm3(add3(scale3(up, -1), scale3(side, -0.32)));
  const botRightOut = norm3(add3(scale3(up, -1), scale3(side, 0.32)));

  for (let i = 0; i < rows.length - 2; i++) {
    const a = rows[i];
    const b = rows[i + 1];
    const tint = 0.98 + i * 0.025;

    sb.quadOriented(bucket, a.leftTop, b.leftTop, b.topRidge, a.topRidge, opts.colorLeft, topLeftOut, tint);
    sb.quadOriented(bucket, a.topRidge, b.topRidge, b.rightTop, a.rightTop, opts.colorRight, topRightOut, tint);
    sb.quadOriented(bucket, a.leftBot, a.botRidge, b.botRidge, b.leftBot, underL, botLeftOut, tint * 0.96);
    sb.quadOriented(bucket, a.botRidge, a.rightBot, b.rightBot, b.botRidge, underR, botRightOut, tint * 0.96);

    sb.quadOriented(
      sb.cutEdge,
      a.leftOuter,
      b.leftOuter,
      b.leftTop,
      a.leftTop,
      MOSS_KING_PALETTE.cutEdge,
      add3(up, scale3(side, -0.65)),
    );
    sb.quadOriented(
      sb.cutEdge,
      a.rightTop,
      b.rightTop,
      b.rightOuter,
      a.rightOuter,
      MOSS_KING_PALETTE.cutEdge,
      add3(up, scale3(side, 0.65)),
    );

    if (opts.doubleSidedCutRim) {
      sb.quadOriented(
        sb.cutEdge,
        a.leftOuter,
        a.leftBot,
        b.leftBot,
        b.leftOuter,
        MOSS_KING_PALETTE.cutEdgeShade,
        add3(scale3(up, -1), scale3(side, -0.65)),
      );
      sb.quadOriented(
        sb.cutEdge,
        a.rightBot,
        a.rightOuter,
        b.rightOuter,
        b.rightBot,
        MOSS_KING_PALETTE.cutEdgeShade,
        add3(scale3(up, -1), scale3(side, 0.65)),
      );
    }
  }

  const last = rows[rows.length - 2];
  sb.triOriented(bucket, last.leftTop, tipInner, last.topRidge, opts.colorLeft, topLeftOut, 1.03);
  sb.triOriented(bucket, last.topRidge, tipInner, last.rightTop, opts.colorRight, topRightOut, 1.03);
  sb.triOriented(bucket, last.leftBot, last.botRidge, tipInner, underL, botLeftOut, 0.98);
  sb.triOriented(bucket, last.botRidge, last.rightBot, tipInner, underR, botRightOut, 0.98);

  sb.quadOriented(
    sb.cutEdge,
    last.leftOuter,
    tipOuter,
    tipInner,
    last.leftTop,
    MOSS_KING_PALETTE.cutEdge,
    add3(up, scale3(side, -0.55)),
  );
  sb.quadOriented(
    sb.cutEdge,
    last.rightTop,
    tipInner,
    tipOuter,
    last.rightOuter,
    MOSS_KING_PALETTE.cutEdge,
    add3(up, scale3(side, 0.55)),
  );

  if (opts.doubleSidedCutRim) {
    sb.quadOriented(
      sb.cutEdge,
      last.leftOuter,
      last.leftBot,
      tipInner,
      tipOuter,
      MOSS_KING_PALETTE.cutEdgeShade,
      add3(scale3(up, -1), scale3(side, -0.55)),
    );
    sb.quadOriented(
      sb.cutEdge,
      last.rightBot,
      last.rightOuter,
      tipOuter,
      tipInner,
      MOSS_KING_PALETTE.cutEdgeShade,
      add3(scale3(up, -1), scale3(side, 0.55)),
    );
  }
}

interface TubeStation {
  readonly c: Vec3Tuple;
  readonly rx: number;
  readonly rz: number;
  readonly w: WeightSpec;
  readonly phase?: number;
  readonly radialFn?: (i: number, ang: number) => readonly [number, number];
}

function addFacetedTube(
  sb: SkinBuilder,
  bucket: SkinAccumulator,
  rows: readonly TubeStation[],
  sides: number,
  palette: readonly string[],
  refSide: Vec3Tuple = [1, 0, 0],
  stagger = true,
): void {
  const rings: WeightedVertex[][] = rows.map((r, j) => {
    const next = rows[Math.min(rows.length - 1, j + 1)].c;
    const prev = rows[Math.max(0, j - 1)].c;
    const axis = norm3(sub3(next, prev));
    let v = cross3(axis, refSide);
    if (len3(v) < 1e-4) v = cross3(axis, [0, 0, 1]);
    v = norm3(v);
    const u = norm3(cross3(v, axis));
    const ph = (r.phase ?? 0) + (stagger && j % 2 === 1 ? Math.PI / sides : 0);

    return Array.from({ length: sides }, (_, i) => {
      const ang = (i * 2 * Math.PI) / sides + ph;
      const [mulU, mulV] = r.radialFn ? r.radialFn(i, ang) : [1, 1];
      const wobble = 1 + 0.028 * Math.sin(i * 2.7 + j * 1.9);
      const offset = add3(
        scale3(u, r.rx * mulU * wobble * Math.cos(ang)),
        scale3(v, r.rz * mulV * wobble * Math.sin(ang)),
      );
      return wv(add3(r.c, offset), r.w);
    });
  });

  for (let j = 0; j < rows.length - 1; j++) {
    const rA = rings[j];
    const rB = rings[j + 1];
    const midAxis = mix3(rows[j].c, rows[j + 1].c, 0.5);
    for (let i = 0; i < sides; i++) {
      const m = (i + 1) % sides;
      const c1 = palette[(i + j * 2) % palette.length];
      const c2 = palette[(i + j * 2 + 1) % palette.length];
      const tint1 = 0.96 + ((i + j) % 3) * 0.025;
      const tint2 = 0.95 + ((i * 2 + j) % 3) * 0.025;
      if (stagger && j % 2 === 0) {
        const triMid1 = scale3(add3(add3(rA[i].p, rA[m].p), rB[i].p), 1 / 3);
        const triMid2 = scale3(add3(add3(rA[m].p, rB[m].p), rB[i].p), 1 / 3);
        sb.triOriented(bucket, rA[i], rA[m], rB[i], c1, sub3(triMid1, midAxis), tint1);
        sb.triOriented(bucket, rA[m], rB[m], rB[i], c2, sub3(triMid2, midAxis), tint2);
      } else {
        const triMid1 = scale3(add3(add3(rA[i].p, rA[m].p), rB[m].p), 1 / 3);
        const triMid2 = scale3(add3(add3(rA[i].p, rB[m].p), rB[i].p), 1 / 3);
        sb.triOriented(bucket, rA[i], rA[m], rB[m], c1, sub3(triMid1, midAxis), tint1);
        sb.triOriented(bucket, rA[i], rB[m], rB[i], c2, sub3(triMid2, midAxis), tint2);
      }
    }
  }

  // Conical end caps (protruding 0.025m along axis so N>=9 cap slices have distinct non-coplanar facet normals!)
  const startOut = norm3(sub3(rows[0].c, rows[1].c));
  const startCenter = wv(add3(rows[0].c, scale3(startOut, 0.025)), rows[0].w);
  for (let i = 0; i < sides; i++) {
    sb.triOriented(
      bucket,
      startCenter,
      rings[0][i],
      rings[0][(i + 1) % sides],
      palette[palette.length - 1],
      startOut,
      0.88,
    );
  }
  const endIdx = rows.length - 1;
  const endOut = norm3(sub3(rows[endIdx].c, rows[endIdx - 1].c));
  const endCenter = wv(add3(rows[endIdx].c, scale3(endOut, 0.025)), rows[endIdx].w);
  for (let i = 0; i < sides; i++) {
    sb.triOriented(
      bucket,
      endCenter,
      rings[endIdx][i],
      rings[endIdx][(i + 1) % sides],
      palette[0],
      endOut,
      1.04,
    );
  }
}

/**
 * Wider, rounder "大团子" boulder surface evaluator (`rx = 0.91 m`, `rz = 0.84/0.86 m`, `y = 0.24..1.77 m`)
 */
function bodySurfaceAt(x: number, y: number, frontSign = 1): Vec3Tuple {
  const cy = 0.96;
  const ry = 0.79;
  const rx = 0.91;
  const rz = frontSign >= 0 ? 0.84 : 0.86;
  const ny = clamp((y - cy) / ry, -0.95, 0.95);
  const ringScale = Math.sqrt(Math.max(0.05, 1 - ny * ny));
  const pear = 1 + 0.085 * (1 - (ny + 0.32) * (ny + 0.32)) - 0.05 * Math.max(0, ny);
  const effRx = rx * ringScale * pear;
  const effRz = rz * ringScale * pear;
  const nx = clamp(x / Math.max(0.08, effRx), -0.95, 0.95);
  const nz = Math.sqrt(Math.max(0.02, 1 - nx * nx));
  return [x, y, -0.02 + frontSign * effRz * nz];
}

function mantlePointOutsideBody(az: number, y: number, clearance: number): Vec3Tuple {
  const cy = 0.96;
  const ry = 0.79;
  const ny = clamp((y - cy) / ry, -0.94, 0.94);
  const ringScale = Math.sqrt(Math.max(0.06, 1 - ny * ny));
  const pear = 1 + 0.085 * (1 - (ny + 0.32) * (ny + 0.32)) - 0.05 * Math.max(0, ny);
  const sinA = Math.sin(az);
  const cosA = Math.cos(az);
  const torsoRx = 0.93 * ringScale * pear + clearance;
  const torsoRz = (cosA >= 0 ? 0.86 : 0.88) * ringScale * pear + clearance;
  return [torsoRx * sinA, y, -0.02 + torsoRz * cosA];
}

function buildMossKingGeometry(sb: SkinBuilder): void {
  const P = MOSS_KING_PALETTE;

  // =========================================================================
  // 1. WIDER CHUBBY DEEP-MOSS BOULDER TORSO ("大团子" rx=0.91m)
  // =========================================================================
  const bodyCenter: Vec3Tuple = [0, 0.96, -0.02];
  const latLevels = [
    { y: 0.29, rScale: 0.44 },
    { y: 0.42, rScale: 0.78 },
    { y: 0.62, rScale: 0.98 },
    { y: 0.86, rScale: 1.05 },
    { y: 1.11, rScale: 0.98 },
    { y: 1.34, rScale: 0.83 },
    { y: 1.53, rScale: 0.61 },
    { y: 1.67, rScale: 0.36 },
    { y: 1.74, rScale: 0.16 },
  ];
  const N = 16;

  const torsoWeightForY = (y: number, z: number): WeightSpec => {
    if (y < 0.48) return 'pelvis';
    if (y < 0.74) return bw2('pelvis', 'spine', (y - 0.48) / 0.26);
    if (y < 1.08) return z > 0.38 ? bw2('spine', 'belly', 0.34) : 'spine';
    if (y < 1.35) return bw2('spine', 'chest', (y - 1.08) / 0.27);
    if (y < 1.52) return bw2('chest', 'head', (y - 1.35) / 0.17);
    return 'head';
  };

  const torsoRings: WeightedVertex[][] = latLevels.map((lvl, j) => {
    const phase = j % 2 === 1 ? Math.PI / N : 0;
    return Array.from({ length: N }, (_, i) => {
      const a = (i * 2 * Math.PI) / N + phase;
      const sinA = Math.sin(a);
      const cosA = Math.cos(a);
      const facetJitter = 1 + 0.016 * Math.sin(i * 3.1 + j * 2.3);
      const rx = 0.91 * lvl.rScale * facetJitter;
      const rz = (cosA >= 0 ? 0.84 : 0.86) * lvl.rScale * facetJitter;
      const px = rx * sinA;
      const pz = -0.02 + rz * cosA;
      return wv([px, lvl.y, pz], torsoWeightForY(lvl.y, pz));
    });
  });

  const mossColorFor = (y: number, z: number, alt: boolean): string => {
    if (y > 1.24 && z > -0.45) return alt ? P.mossTop : P.mossTopAlt;
    if (y > 0.58) return alt ? P.mossMid : P.mossMidAlt;
    return P.mossShadow;
  };

  for (let j = 0; j < torsoRings.length - 1; j++) {
    const rA = torsoRings[j];
    const rB = torsoRings[j + 1];
    for (let i = 0; i < N; i++) {
      const m = (i + 1) % N;
      if (j % 2 === 0) {
        const mid1 = scale3(add3(add3(rA[i].p, rA[m].p), rB[i].p), 1 / 3);
        const mid2 = scale3(add3(add3(rA[m].p, rB[m].p), rB[i].p), 1 / 3);
        sb.triOriented(
          sb.surface,
          rA[i],
          rA[m],
          rB[i],
          mossColorFor(mid1[1], mid1[2], (i + j) % 2 === 0),
          sub3(mid1, bodyCenter),
          0.97 + (i % 3) * 0.02,
        );
        sb.triOriented(
          sb.surface,
          rA[m],
          rB[m],
          rB[i],
          mossColorFor(mid2[1], mid2[2], (i + j) % 2 === 1),
          sub3(mid2, bodyCenter),
          0.98 + ((i + 1) % 3) * 0.02,
        );
      } else {
        const mid1 = scale3(add3(add3(rA[i].p, rA[m].p), rB[m].p), 1 / 3);
        const mid2 = scale3(add3(add3(rA[i].p, rB[m].p), rB[i].p), 1 / 3);
        sb.triOriented(
          sb.surface,
          rA[i],
          rA[m],
          rB[m],
          mossColorFor(mid1[1], mid1[2], (i + j) % 2 === 0),
          sub3(mid1, bodyCenter),
          0.97 + (i % 3) * 0.02,
        );
        sb.triOriented(
          sb.surface,
          rA[i],
          rB[m],
          rB[i],
          mossColorFor(mid2[1], mid2[2], (i + j) % 2 === 1),
          sub3(mid2, bodyCenter),
          0.98 + ((i + 1) % 3) * 0.02,
        );
      }
    }
  }

  // Conical boulder caps (`y=0.22` and `y=1.80` -> distinct faceted angles, zero coplanar fan overlap!)
  const botCap = wv([0, 0.22, -0.02], 'pelvis');
  for (let i = 0; i < N; i++) {
    sb.triOriented(
      sb.surface,
      botCap,
      torsoRings[0][i],
      torsoRings[0][(i + 1) % N],
      P.mossShadow,
      [0, -1, 0],
      0.88,
    );
  }
  const topIdx = torsoRings.length - 1;
  const topCap = wv([0, 1.8, -0.01], 'head');
  for (let i = 0; i < N; i++) {
    sb.triOriented(
      sb.surface,
      topCap,
      torsoRings[topIdx][i],
      torsoRings[topIdx][(i + 1) % N],
      P.mossTop,
      [0, 1, 0],
      1.02,
    );
  }

  // =========================================================================
  // 2. ENLARGED 7-FACET HONEY-GOLD BELLY PLATE (+Z FRONT ONLY, ~51% FRONT HEIGHT)
  // =========================================================================
  const bellyPoint = (x: number, y: number, extrude: number, bellyAmt = 0.76): WeightedVertex => {
    const base = bodySurfaceAt(x, y, 1);
    const outDir = norm3(sub3(base, [0, 0.78, 0.02]));
    const p = add3(base, scale3(outDir, extrude));
    const baseBone: MossKingBoneName = y < 0.48 ? 'pelvis' : y > 1.02 ? 'chest' : 'spine';
    return wv(p, bw2(baseBone, 'belly', bellyAmt));
  };

  const bellyOuterXY: readonly [number, number][] = [
    [0.0, 1.155],
    [0.32, 1.1],
    [0.56, 0.87],
    [0.6, 0.55],
    [0.38, 0.32],
    [0.0, 0.27],
    [-0.38, 0.32],
    [-0.6, 0.55],
    [-0.56, 0.87],
    [-0.32, 1.1],
  ];

  const goldEdge = bellyOuterXY.map(([x, y]) => bellyPoint(x, y, 0.046, 0.72));
  const cutRimOuter = bellyOuterXY.map(([x, y]) =>
    bellyPoint(x * 1.024, y + (y - 0.71) * 0.024, 0.026, 0.58),
  );
  const cutRimBase = bellyOuterXY.map(([x, y]) =>
    bellyPoint(x * 1.031, y + (y - 0.71) * 0.031, -0.008, 0.45),
  );

  const bMidL = bellyPoint(0.25, 0.73, 0.088, 0.92);
  const bMidR = bellyPoint(-0.25, 0.73, 0.088, 0.92);
  const bLowL = bellyPoint(0.24, 0.46, 0.072, 0.84);
  const bLowR = bellyPoint(-0.24, 0.46, 0.072, 0.84);

  const bellyRef = (v: WeightedVertex): Vec3Tuple => sub3(v.p, [0, 0.75, 0.05]);

  sb.triOriented(sb.surface, goldEdge[0], goldEdge[1], bMidL, P.bellyHighlight, bellyRef(bMidL), 1.02);
  sb.triOriented(sb.surface, goldEdge[0], bMidL, bMidR, P.bellyHighlight, [0, 0.2, 1], 1.03);
  sb.triOriented(sb.surface, goldEdge[0], bMidR, goldEdge[9], P.bellyHighlight, bellyRef(bMidR), 1.01);

  sb.triOriented(sb.surface, goldEdge[1], goldEdge[2], bMidL, P.bellyUpperSide, bellyRef(bMidL), 0.99);
  sb.triOriented(sb.surface, goldEdge[9], bMidR, goldEdge[8], P.bellyUpperSide, bellyRef(bMidR), 0.98);

  sb.quadOriented(sb.surface, bMidR, bMidL, bLowL, bLowR, P.bellyMid, [0, 0, 1], 1.0);

  sb.quadOriented(sb.surface, bMidL, goldEdge[2], goldEdge[3], bLowL, P.bellyLowerSide, bellyRef(bLowL), 0.98);
  sb.quadOriented(sb.surface, goldEdge[8], bMidR, bLowR, goldEdge[7], P.bellyLowerSide, bellyRef(bLowR), 0.96);

  sb.triOriented(sb.surface, bLowL, goldEdge[3], goldEdge[4], P.bellyBase, bellyRef(goldEdge[4]), 0.97);
  sb.triOriented(sb.surface, bLowL, goldEdge[4], goldEdge[5], P.bellyBase, bellyRef(goldEdge[5]), 0.98);
  sb.triOriented(sb.surface, bLowR, bLowL, goldEdge[5], P.bellyBase, [0, -0.25, 1], 0.99);
  sb.triOriented(sb.surface, bLowR, goldEdge[5], goldEdge[6], P.bellyBase, bellyRef(goldEdge[5]), 0.97);
  sb.triOriented(sb.surface, bLowR, goldEdge[6], goldEdge[7], P.bellyBase, bellyRef(goldEdge[6]), 0.95);

  for (let i = 0; i < goldEdge.length; i++) {
    const m = (i + 1) % goldEdge.length;
    const outDir = add3(bellyRef(goldEdge[i]), bellyRef(goldEdge[m]));
    sb.quadOriented(sb.cutEdge, goldEdge[i], goldEdge[m], cutRimOuter[m], cutRimOuter[i], P.cutEdge, outDir);
    sb.quadOriented(
      sb.cutEdge,
      cutRimOuter[i],
      cutRimOuter[m],
      cutRimBase[m],
      cutRimBase[i],
      P.cutEdgeShade,
      outDir,
    );
  }

  // =========================================================================
  // 3. FACE: UNOBSTRUCTED CREAM CRESCENT EYES (︵ ︵ on cutEdge, ZERO weakCore!)
  //    & OUTER CHEEK SPROUT LEAVES
  // =========================================================================
  for (const sideSign of [1, -1] as const) {
    const segs = 6;
    const upperFront: WeightedVertex[] = [];
    const lowerFront: WeightedVertex[] = [];
    const upperBase: WeightedVertex[] = [];
    const lowerBase: WeightedVertex[] = [];

    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = sideSign * lerp(0.115, 0.365, u);
      const arch = Math.sin(Math.PI * Math.pow(u, 0.8));
      const centerLineY = lerp(1.235, 1.265, u) + 0.068 * arch;
      const halfThick = 0.005 + 0.03 * Math.sin(Math.PI * Math.pow(u, 0.74));

      const pUpSurf = bodySurfaceAt(x, centerLineY + halfThick, 1);
      const pLoSurf = bodySurfaceAt(x, centerLineY - halfThick * 0.65, 1);
      const nUp = norm3(sub3(pUpSurf, [0, 1.22, 0]));
      const nLo = norm3(sub3(pLoSurf, [0, 1.22, 0]));

      upperFront.push(wv(add3(pUpSurf, scale3(nUp, 0.028)), 'head'));
      lowerFront.push(wv(add3(pLoSurf, scale3(nLo, 0.028)), 'head'));
      upperBase.push(wv(add3(pUpSurf, scale3(nUp, 0.006)), 'head'));
      lowerBase.push(wv(add3(pLoSurf, scale3(nLo, 0.006)), 'head'));
    }

    for (let i = 0; i < segs; i++) {
      const faceOut: Vec3Tuple = [sideSign * 0.22, 0.28, 1];
      sb.quadOriented(
        sb.cutEdge,
        upperFront[i],
        upperFront[i + 1],
        lowerFront[i + 1],
        lowerFront[i],
        P.eyeCream,
        faceOut,
      );
      sb.quadOriented(
        sb.cutEdge,
        upperBase[i],
        upperBase[i + 1],
        upperFront[i + 1],
        upperFront[i],
        P.cutEdge,
        [sideSign * 0.15, 0.85, 0.5],
      );
      sb.quadOriented(
        sb.cutEdge,
        lowerFront[i],
        lowerFront[i + 1],
        lowerBase[i + 1],
        lowerBase[i],
        P.cutEdgeShade,
        [sideSign * 0.15, -0.85, 0.5],
      );
    }
  }

  const cheekSurf = (x: number, y: number, lift: number): Vec3Tuple => {
    const s = bodySurfaceAt(x, y, 1);
    const n = norm3(sub3(s, [0, 0.96, 0]));
    return add3(s, scale3(n, lift));
  };

  addFoldedPaperLeaf(sb, {
    base: cheekSurf(-0.38, 1.15, 0.044),
    ctrl: cheekSurf(-0.41, 1.05, 0.068),
    tip: cheekSurf(-0.39, 0.93, 0.078),
    sideDir: [0.88, 0.14, 0.44],
    upDir: [-0.42, 0.24, 0.87],
    halfWidth: 0.058,
    ridgeHeight: 0.017,
    thickness: 0.008,
    cutRimWidth: 0.006,
    colorLeft: P.leafUpperA,
    colorRight: P.leafMidB,
    weightAt: () => bw2('head', 'chest', 0.45),
  });
  addFoldedPaperLeaf(sb, {
    base: cheekSurf(-0.58, 1.06, 0.038),
    ctrl: cheekSurf(-0.65, 0.94, 0.06),
    tip: cheekSurf(-0.67, 0.8, 0.068),
    sideDir: [0.54, 0.2, 0.81],
    upDir: [-0.72, 0.22, 0.66],
    halfWidth: 0.064,
    ridgeHeight: 0.018,
    thickness: 0.009,
    cutRimWidth: 0.0065,
    colorLeft: P.leafUpperA,
    colorRight: P.leafMidA,
    weightAt: () => bw2('chest', 'spine', 0.45),
  });
  addFoldedPaperLeaf(sb, {
    base: cheekSurf(-0.53, 1.08, 0.072),
    ctrl: cheekSurf(-0.56, 0.98, 0.098),
    tip: cheekSurf(-0.54, 0.87, 0.108),
    sideDir: [0.7, 0.14, 0.7],
    upDir: [-0.62, 0.24, 0.75],
    halfWidth: 0.048,
    ridgeHeight: 0.015,
    thickness: 0.008,
    cutRimWidth: 0.006,
    colorLeft: P.leafUpperB,
    colorRight: P.leafMidB,
    weightAt: () => bw2('chest', 'spine', 0.45),
  });
  addFoldedPaperLeaf(sb, {
    base: cheekSurf(0.58, 1.02, 0.04),
    ctrl: cheekSurf(0.65, 0.9, 0.062),
    tip: cheekSurf(0.66, 0.78, 0.07),
    sideDir: [-0.52, 0.2, 0.83],
    upDir: [0.74, 0.22, 0.64],
    halfWidth: 0.056,
    ridgeHeight: 0.017,
    thickness: 0.008,
    cutRimWidth: 0.006,
    colorLeft: P.leafMidB,
    colorRight: P.leafUpperA,
    weightAt: () => bw2('chest', 'spine', 0.45),
  });

  // =========================================================================
  // 4. THREE-TIER OVERLAPPING OLIVE PAPER LEAF MANTLE
  // =========================================================================
  const mantleBoneForAngle = (az: number): MossKingBoneName => {
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    if (cosA > 0.52) return 'mantle_front';
    if (cosA < -0.45) return 'mantle_back';
    return sinA >= 0 ? 'mantle_l' : 'mantle_r';
  };

  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const az = (66 + t * 228) * (Math.PI / 180);
    const sinA = Math.sin(az);
    const cosA = Math.cos(az);
    const baseY = 1.4;
    const armZone = Math.max(0, Math.abs(sinA) - 0.55) / 0.45;
    const tipY = 0.85 + 0.26 * armZone - 0.05 * Math.max(0, -cosA);
    const midY = lerp(baseY, tipY, 0.46);

    const basePt = mantlePointOutsideBody(az, baseY, 0.036);
    const ctrlPt = mantlePointOutsideBody(az, midY, 0.075);
    const tipPt = mantlePointOutsideBody(az, tipY, 0.092);

    const targetBone = mantleBoneForAngle(az);
    addFoldedPaperLeaf(sb, {
      base: basePt,
      ctrl: ctrlPt,
      tip: tipPt,
      sideDir: norm3([cosA, 0, -sinA]),
      upDir: norm3([sinA, 0.44, cosA]),
      halfWidth: 0.19,
      ridgeHeight: 0.032,
      thickness: 0.014,
      cutRimWidth: 0.0078,
      colorLeft: i % 2 === 0 ? P.leafLowerA : P.leafLowerB,
      colorRight: i % 2 === 0 ? P.leafLowerB : P.leafLowerA,
      weightAt: (u) => bw2('chest', targetBone, clamp(u * 1.15, 0, 1)),
    });
  }

  for (let i = 0; i < 10; i++) {
    const az = (i * 2 * Math.PI) / 10 + Math.PI / 10;
    const sinA = Math.sin(az);
    const cosA = Math.cos(az);
    const frontMask = Math.max(0, cosA);
    const baseY = 1.55;
    const drop = lerp(0.44, 0.11, Math.pow(frontMask, 1.15));
    const tipY = baseY - drop;
    const midY = lerp(baseY, tipY, 0.45);

    const basePt = mantlePointOutsideBody(az, baseY, 0.066);
    const ctrlPt = mantlePointOutsideBody(az, midY, 0.112);
    const tipPt = mantlePointOutsideBody(az, tipY, 0.132);
    const targetBone = mantleBoneForAngle(az);

    addFoldedPaperLeaf(sb, {
      base: basePt,
      ctrl: ctrlPt,
      tip: tipPt,
      sideDir: norm3([cosA, 0, -sinA]),
      upDir: norm3([sinA, 0.54, cosA]),
      halfWidth: 0.18 * (cosA > 0.45 ? 0.88 : 1.05),
      ridgeHeight: 0.03,
      thickness: 0.013,
      cutRimWidth: 0.0075,
      colorLeft: i % 2 === 0 ? P.leafMidA : P.leafMidB,
      colorRight: i % 2 === 0 ? P.leafMidB : P.leafMidA,
      weightAt: (u) => bw2('head', targetBone, clamp(u * 1.15, 0, 1)),
    });
  }

  for (let i = 0; i < 9; i++) {
    const az = (i * 2 * Math.PI) / 9;
    const sinA = Math.sin(az);
    const cosA = Math.cos(az);
    const frontMask = Math.max(0, cosA);
    const baseY = 1.645;
    const drop = lerp(0.35, 0.175, Math.pow(frontMask, 1.15));
    const tipY = baseY - drop;
    const midY = lerp(baseY, tipY, 0.44);

    const basePt = mantlePointOutsideBody(az, baseY, 0.095);
    const ctrlPt = mantlePointOutsideBody(az, midY, 0.148);
    const tipPt = mantlePointOutsideBody(az, tipY, 0.168);
    const targetBone = mantleBoneForAngle(az);

    addFoldedPaperLeaf(sb, {
      base: basePt,
      ctrl: ctrlPt,
      tip: tipPt,
      sideDir: norm3([cosA, 0, -sinA]),
      upDir: norm3([sinA, 0.62, cosA]),
      halfWidth: 0.168 * (cosA > 0.45 ? 0.92 : 1.04),
      ridgeHeight: 0.028,
      thickness: 0.013,
      cutRimWidth: 0.0075,
      colorLeft: i % 2 === 0 ? P.leafUpperA : P.leafUpperB,
      colorRight: i % 2 === 0 ? P.leafUpperB : P.leafUpperA,
      weightAt: (u) => bw2('head', targetBone, clamp(u * 1.15, 0, 1)),
    });
  }

  // =========================================================================
  // 5. 5-PEAK GOLDEN ORIGAMI CROWN + EMERALD DIAMOND GEM
  //    + ZERO-INTERSECTION 3D-ARCED 5 ROYAL PLUMES + CONCEALED WEAK_CORE
  // =========================================================================
  const crownCenter: Vec3Tuple = [0, 1.76, 0.06];
  const crownStations = 10;
  const crownBaseY = 1.695;
  const outerBase: WeightedVertex[] = [];
  const innerBase: WeightedVertex[] = [];
  const outerTop: WeightedVertex[] = [];
  const innerTop: WeightedVertex[] = [];

  for (let i = 0; i < crownStations; i++) {
    const az = (i * 2 * Math.PI) / crownStations;
    const sinA = Math.sin(az);
    const cosA = Math.cos(az);
    const isPeak = i % 2 === 0;
    const isFrontMain = i === 0;
    const isSideFront = i === 2 || i === 8;

    const baseROut = 0.295;
    const baseRIn = 0.258;
    const topROut = isPeak ? (isFrontMain ? 0.37 : isSideFront ? 0.36 : 0.34) : 0.3;
    const topRIn = topROut - 0.036;
    const topY = isPeak ? (isFrontMain ? 2.08 : isSideFront ? 1.98 : 1.94) : 1.81;

    outerBase.push(
      wv([crownCenter[0] + baseROut * sinA, crownBaseY, crownCenter[2] + baseROut * cosA], 'crown'),
    );
    innerBase.push(
      wv([crownCenter[0] + baseRIn * sinA, crownBaseY, crownCenter[2] + baseRIn * cosA], 'crown'),
    );
    outerTop.push(
      wv([crownCenter[0] + topROut * sinA, topY, crownCenter[2] + topROut * cosA], 'crown'),
    );
    innerTop.push(
      wv([crownCenter[0] + topRIn * sinA, topY - 0.008, crownCenter[2] + topRIn * cosA], 'crown'),
    );
  }

  for (let i = 0; i < crownStations; i++) {
    const m = (i + 1) % crownStations;
    const midAz = ((i + 0.5) * 2 * Math.PI) / crownStations;
    const radialOut: Vec3Tuple = [Math.sin(midAz), 0.08, Math.cos(midAz)];
    const radialIn: Vec3Tuple = [-Math.sin(midAz), 0.12, -Math.cos(midAz)];

    sb.quadOriented(
      sb.surface,
      outerBase[i],
      outerBase[m],
      outerTop[m],
      outerTop[i],
      i % 2 === 0 ? P.crownOuterA : P.crownOuterB,
      radialOut,
    );
    sb.quadOriented(
      sb.surface,
      innerBase[i],
      innerTop[i],
      innerTop[m],
      innerBase[m],
      P.crownInner,
      radialIn,
      0.95,
    );
    sb.quadOriented(
      sb.cutEdge,
      outerTop[i],
      outerTop[m],
      innerTop[m],
      innerTop[i],
      P.cutEdge,
      [Math.sin(midAz) * 0.25, 1, Math.cos(midAz) * 0.25],
    );
    sb.quadOriented(
      sb.cutEdge,
      outerBase[i],
      innerBase[i],
      innerBase[m],
      outerBase[m],
      P.cutEdgeShade,
      [0, -1, 0],
    );
  }

  const gemCenterZ = crownCenter[2] + 0.352;
  const gemCenterY = 1.87;
  const bezelPts: WeightedVertex[] = [
    wv([0, gemCenterY + 0.138, gemCenterZ + 0.012], 'crown'),
    wv([0.104, gemCenterY, gemCenterZ + 0.004], 'crown'),
    wv([0, gemCenterY - 0.128, gemCenterZ - 0.012], 'crown'),
    wv([-0.104, gemCenterY, gemCenterZ + 0.004], 'crown'),
  ];
  const cutBezelPts: WeightedVertex[] = [
    wv([0, gemCenterY + 0.106, gemCenterZ + 0.022], 'crown'),
    wv([0.078, gemCenterY, gemCenterZ + 0.016], 'crown'),
    wv([0, gemCenterY - 0.1, gemCenterZ + 0.004], 'crown'),
    wv([-0.078, gemCenterY, gemCenterZ + 0.016], 'crown'),
  ];
  const gemInnerPts: WeightedVertex[] = [
    wv([0, gemCenterY + 0.088, gemCenterZ + 0.038], 'crown'),
    wv([0.062, gemCenterY, gemCenterZ + 0.034], 'crown'),
    wv([0, gemCenterY - 0.082, gemCenterZ + 0.024], 'crown'),
    wv([-0.062, gemCenterY, gemCenterZ + 0.034], 'crown'),
  ];
  const gemApex = wv([0, gemCenterY + 0.004, gemCenterZ + 0.062], 'crown');
  const gemCols = [P.gemLight, P.gemMid, P.gemDark, P.gemLight];

  for (let i = 0; i < 4; i++) {
    const m = (i + 1) % 4;
    sb.quadOriented(sb.surface, bezelPts[i], bezelPts[m], cutBezelPts[m], cutBezelPts[i], P.crownRimGold, [0, 0, 1]);
    sb.quadOriented(sb.cutEdge, cutBezelPts[i], cutBezelPts[m], gemInnerPts[m], gemInnerPts[i], P.cutEdge, [0, 0, 1]);
    sb.triOriented(sb.surface, gemApex, gemInnerPts[i], gemInnerPts[m], gemCols[i], [0, 0.05, 1]);
  }

  // 5 Royal Plumes rising cleanly above the side crown peaks (`ctrl y = 2.13m` inside `r <= 0.15m`)
  // before fanning outward across `z = -0.24m..+0.03m` -> 0 crown intersections + full 3D side depth!
  const plumes: readonly {
    readonly base: Vec3Tuple;
    readonly ctrl: Vec3Tuple;
    readonly tip: Vec3Tuple;
    readonly side: Vec3Tuple;
    readonly up: Vec3Tuple;
    readonly hw: number;
    readonly weight: (u: number) => WeightSpec;
  }[] = [
    // 1. Center tall plume (arches rearward to z = -0.24m, apex y = 2.41m)
    {
      base: [0, 1.85, -0.02],
      ctrl: [0, 2.14, -0.1],
      tip: [0.01, 2.41, -0.24],
      side: [1, 0, 0],
      up: [0, 0.36, 0.93],
      hw: 0.126,
      weight: () => 'plume_center',
    },
    // 2. Inner-left (+X, viewer-right) plume
    {
      base: [0.055, 1.85, 0.0],
      ctrl: [0.12, 2.14, -0.04],
      tip: [0.27, 2.34, -0.11],
      side: [0.91, -0.22, 0.34],
      up: [-0.3, 0.28, 0.91],
      hw: 0.12,
      weight: (u) => bw2('plume_center', 'plume_l', clamp(0.4 + u * 0.6, 0, 1)),
    },
    // 3. Inner-right (-X, viewer-left) slightly taller asymmetric plume
    {
      base: [-0.055, 1.85, 0.0],
      ctrl: [-0.125, 2.15, -0.03],
      tip: [-0.28, 2.37, -0.09],
      side: [0.91, 0.22, -0.34],
      up: [0.3, 0.28, 0.91],
      hw: 0.124,
      weight: (u) => bw2('plume_center', 'plume_r', clamp(0.4 + u * 0.6, 0, 1)),
    },
    // 4. Outer-left (+X, viewer-right) forward-flank plume (rises cleanly inside crown bowl then flares over side valley!)
    {
      base: [0.08, 1.87, 0.02],
      ctrl: [0.145, 2.13, 0.04],
      tip: [0.49, 2.22, 0.03],
      side: [0.58, -0.62, 0.52],
      up: [-0.46, 0.42, 0.78],
      hw: 0.122,
      weight: () => 'plume_l',
    },
    // 5. Outer-right (-X, viewer-left) grand asymmetric royal leaf matching concept_moss_king_crop.png!
    {
      base: [-0.08, 1.87, 0.02],
      ctrl: [-0.15, 2.15, 0.045],
      tip: [-0.56, 2.29, 0.035],
      side: [0.58, 0.62, -0.52],
      up: [0.46, 0.42, 0.78],
      hw: 0.134,
      weight: () => 'plume_r',
    },
  ];

  for (const pl of plumes) {
    addFoldedPaperLeaf(sb, {
      base: pl.base,
      ctrl: pl.ctrl,
      tip: pl.tip,
      sideDir: pl.side,
      upDir: pl.up,
      halfWidth: pl.hw,
      ridgeHeight: 0.035,
      thickness: 0.022,
      cutRimWidth: 0.0085,
      colorLeft: P.plumeLight,
      colorRight: P.plumeMid,
      colorUnderLeft: P.plumeBackA,
      colorUnderRight: P.plumeBackB,
      doubleSidedCutRim: true,
      weightAt: pl.weight,
    });
  }

  // Boss Weak-Point Origami Core (`weak_core` — 100% exclusive owner of `sb.weakCore`, concealed at rest!)
  const coreCenter: Vec3Tuple = [0, 1.56, 0.04];
  const coreN = 6;
  const coreBaseRing: WeightedVertex[] = [];
  const coreMidRing: WeightedVertex[] = [];
  for (let i = 0; i < coreN; i++) {
    const a = (i * 2 * Math.PI) / coreN + Math.PI / 6;
    coreBaseRing.push(
      wv([coreCenter[0] + 0.085 * Math.sin(a), 1.48, coreCenter[2] + 0.085 * Math.cos(a)], 'weak_core'),
    );
    coreMidRing.push(
      wv([coreCenter[0] + 0.115 * Math.sin(a), 1.57, coreCenter[2] + 0.115 * Math.cos(a)], 'weak_core'),
    );
  }
  const coreBot = wv([coreCenter[0], 1.43, coreCenter[2]], 'weak_core');
  const coreApex = wv([coreCenter[0], 1.67, coreCenter[2]], 'weak_core');

  for (let i = 0; i < coreN; i++) {
    const m = (i + 1) % coreN;
    const midA = ((i + 0.5) * 2 * Math.PI) / coreN + Math.PI / 6;
    const outRef: Vec3Tuple = [Math.sin(midA), 0.25, Math.cos(midA)];
    sb.triOriented(sb.weakCore, coreBot, coreBaseRing[i], coreBaseRing[m], P.coreEmerald, [0, -1, 0]);
    sb.quadOriented(
      sb.weakCore,
      coreBaseRing[i],
      coreBaseRing[m],
      coreMidRing[m],
      coreMidRing[i],
      i % 2 === 0 ? P.coreAmber : P.coreSprout,
      outRef,
    );
    sb.triOriented(
      sb.weakCore,
      coreApex,
      coreMidRing[i],
      coreMidRing[m],
      i % 2 === 0 ? P.coreGold : P.coreAmber,
      [Math.sin(midA), 0.55, Math.cos(midA)],
    );
  }

  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const sx = Math.sin(a);
    const cz = Math.cos(a);
    addFoldedPaperLeaf(sb, {
      base: [0.05 * sx, 1.49, 0.04 + 0.05 * cz],
      ctrl: [0.135 * sx, 1.57, 0.04 + 0.135 * cz],
      tip: [0.16 * sx, 1.66, 0.04 + 0.16 * cz],
      sideDir: [cz, 0, -sx],
      upDir: [sx * 0.85, 0.4, cz * 0.85],
      halfWidth: 0.048,
      ridgeHeight: 0.016,
      thickness: 0.008,
      cutRimWidth: 0.006,
      colorLeft: P.coreSprout,
      colorRight: P.coreAmber,
      colorUnderLeft: P.coreEmerald,
      colorUnderRight: P.coreEmerald,
      weightAt: () => 'weak_core',
      targetBucket: sb.weakCore,
    });
  }

  // =========================================================================
  // 6. COMPACT STOCKY MOSS-STONE ARMS, LEAF BRACERS & UNIFIED GIANT BOULDER FISTS
  // =========================================================================
  for (const side of ['l', 'r'] as const) {
    const s = side === 'l' ? 1 : -1;
    const bShoulder: MossKingBoneName = side === 'l' ? 'shoulder_l' : 'shoulder_r';
    const bForearm: MossKingBoneName = side === 'l' ? 'forearm_l' : 'forearm_r';
    const bFist: MossKingBoneName = side === 'l' ? 'fist_l' : 'fist_r';

    // Positioned cleanly outside the 0.91m chubby boulder equator (`forearm_l <-> spine = 0`!)
    addFacetedTube(
      sb,
      sb.surface,
      [
        { c: [s * 0.89, 1.06, 0.05], rx: 0.15, rz: 0.15, w: bShoulder },
        { c: [s * 0.99, 0.93, 0.1], rx: 0.19, rz: 0.18, w: bShoulder },
        { c: [s * 1.06, 0.78, 0.16], rx: 0.18, rz: 0.18, w: bw2(bShoulder, bForearm, 0.55) },
        { c: [s * 1.09, 0.64, 0.21], rx: 0.205, rz: 0.195, w: bForearm },
        { c: [s * 1.1, 0.51, 0.24], rx: 0.16, rz: 0.16, w: bw2(bForearm, bFist, 0.45) },
      ],
      6,
      [P.armStoneTop, P.armStoneMid, P.mossMid, P.mossShadow],
      [0, 0, 1],
    );

    for (let k = 0; k < 3; k++) {
      const ang = (-0.58 + k * 0.58) * s + (s > 0 ? 0 : Math.PI);
      const lx = Math.cos(ang);
      const lz = Math.sin(ang);
      const wristX = s * 1.09 + 0.175 * lx;
      const wristZ = 0.21 + 0.175 * lz;
      addFoldedPaperLeaf(sb, {
        base: [wristX, 0.69, wristZ],
        ctrl: [wristX + 0.095 * lx, 0.62, wristZ + 0.095 * lz],
        tip: [wristX + 0.14 * lx, 0.52, wristZ + 0.14 * lz],
        sideDir: [-lz, 0, lx],
        upDir: [lx, 0.44, lz],
        halfWidth: 0.078,
        ridgeHeight: 0.019,
        thickness: 0.009,
        cutRimWidth: 0.0065,
        colorLeft: P.leafUpperA,
        colorRight: P.leafMidA,
        weightAt: () => bForearm,
      });
    }

    const fistShapeFn = (_i: number, ang: number): readonly [number, number] => {
      const knuckleWave = Math.sin(ang) > 0.2 ? 1 + 0.16 * Math.cos(ang * 3) : 1;
      const thumbBulge = s * Math.cos(ang) < -0.55 && Math.sin(ang) > -0.25 ? 1.18 : 1.0;
      return [thumbBulge, knuckleWave];
    };

    addFacetedTube(
      sb,
      sb.surface,
      [
        { c: [s * 1.1, 0.53, 0.24], rx: 0.15, rz: 0.15, w: bFist, radialFn: fistShapeFn },
        { c: [s * 1.12, 0.43, 0.27], rx: 0.24, rz: 0.235, w: bFist, radialFn: fistShapeFn },
        { c: [s * 1.11, 0.3, 0.28], rx: 0.22, rz: 0.225, w: bFist, radialFn: fistShapeFn },
        { c: [s * 1.09, 0.24, 0.26], rx: 0.125, rz: 0.135, w: bFist, radialFn: fistShapeFn },
      ],
      8,
      [P.fistTop, P.fistMid, P.fistSide],
      [1, 0, 0],
      false,
    );
  }

  // =========================================================================
  // 7. DARK MOSS LEG CUFFS & WIDE POLYGONAL OLIVE-STONE FEET (FLAT AT y = 0.000m)
  // =========================================================================
  for (const side of ['l', 'r'] as const) {
    const s = side === 'l' ? 1 : -1;
    const bThigh: MossKingBoneName = side === 'l' ? 'thigh_l' : 'thigh_r';
    const bShin: MossKingBoneName = side === 'l' ? 'shin_l' : 'shin_r';
    const bFoot: MossKingBoneName = side === 'l' ? 'foot_l' : 'foot_r';
    const yawOut = s * 0.3;
    const cosY = Math.cos(yawOut);
    const sinY = Math.sin(yawOut);

    const footLocal = (lx: number, ly: number, lz: number): Vec3Tuple => [
      s * 0.53 + lx * cosY + lz * sinY,
      ly,
      0.26 - lx * sinY + lz * cosY,
    ];

    addFacetedTube(
      sb,
      sb.surface,
      [
        { c: footLocal(-s * 0.06, 0.52, -0.1), rx: 0.23, rz: 0.21, w: bThigh },
        { c: footLocal(-s * 0.02, 0.39, -0.05), rx: 0.28, rz: 0.25, w: bw2(bThigh, bShin, 0.55) },
        { c: footLocal(0, 0.24, -0.03), rx: 0.27, rz: 0.24, w: bShin },
        { c: footLocal(0, 0.16, -0.04), rx: 0.21, rz: 0.19, w: bShin },
      ],
      7,
      [P.mossMid, P.mossShadow, P.mossDeep],
      [1, 0, 0],
      false,
    );

    const profile8: readonly [number, number][] = [
      [0.0, 1.06],
      [0.75, 0.85],
      [1.0, 0.14],
      [0.78, -0.74],
      [0.0, -0.92],
      [-0.78, -0.74],
      [-1.0, 0.14],
      [-0.75, 0.85],
    ];

    const ringAt = (
      y: number,
      rx: number,
      rz: number,
      zShift: number,
      w: WeightSpec,
    ): WeightedVertex[] =>
      profile8.map(([px, pz]) => wv(footLocal(px * rx, y, pz * rz + zShift), w));

    const soleRing = ringAt(0.0, 0.28, 0.31, 0.045, bFoot);
    const midBevel = ringAt(0.18, 0.292, 0.32, 0.04, bFoot);
    const upperBevel = ringAt(0.32, 0.202, 0.232, 0.02, bFoot);
    const crownFront = wv(footLocal(0, 0.388, 0.085), bFoot);
    const crownBack = wv(footLocal(0, 0.375, -0.065), bFoot);
    const soleCenter = wv(footLocal(0, 0.0, 0.035), bFoot);
    const footInterior = footLocal(0, 0.15, 0.035);

    const sideColors = [
      P.footSide,
      P.footTop,
      P.footSide,
      P.footShadow,
      P.footShadow,
      P.footShadow,
      P.footSide,
      P.footTop,
    ];
    const topColors = [
      P.footTopLight,
      P.footTop,
      P.footTopLight,
      P.footSide,
      P.footSide,
      P.footSide,
      P.footTop,
      P.footTopLight,
    ];

    for (let i = 0; i < 8; i++) {
      const m = (i + 1) % 8;
      sb.triOriented(sb.surface, soleCenter, soleRing[i], soleRing[m], P.footSole, [0, -1, 0]);

      const midLower = scale3(add3(soleRing[i].p, midBevel[m].p), 0.5);
      sb.quadOriented(
        sb.surface,
        soleRing[i],
        soleRing[m],
        midBevel[m],
        midBevel[i],
        sideColors[i],
        sub3(midLower, footInterior),
      );

      const midUpper = scale3(add3(midBevel[i].p, upperBevel[m].p), 0.5);
      sb.quadOriented(
        sb.surface,
        midBevel[i],
        midBevel[m],
        upperBevel[m],
        upperBevel[i],
        topColors[i],
        add3(sub3(midUpper, footInterior), [0, 0.35, 0]),
      );

      const useFront = i === 0 || i === 1 || i === 6 || i === 7;
      const apex = useFront ? crownFront : crownBack;
      sb.triOriented(
        sb.surface,
        apex,
        upperBevel[i],
        upperBevel[m],
        i % 2 === 0 ? P.footTopLight : P.footTop,
        [0, 1, 0],
      );
    }
    sb.triOriented(
      sb.surface,
      crownFront,
      upperBevel[2],
      crownBack,
      P.footTop,
      add3(footLocal(0.4, 0.8, 0), scale3(footInterior, -1)),
    );
    sb.triOriented(
      sb.surface,
      crownFront,
      crownBack,
      upperBevel[6],
      P.footTopLight,
      add3(footLocal(-0.4, 0.8, 0), scale3(footInterior, -1)),
    );
  }
}

interface FeedbackUniforms {
  readonly uTelegraph: { value: number };
  readonly uHitFlash: { value: number };
  readonly uTelegraphColor: { value: THREE.Color };
  readonly uHitFlashColor: { value: THREE.Color };
}

let nextMossKingMaterialInstanceId = 1;

function attachFeedbackShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: FeedbackUniforms,
  cacheKeyPrefix: string,
): void {
  const uniqueKey = `${cacheKeyPrefix}-${nextMossKingMaterialInstanceId++}`;
  mat.customProgramCacheKey = () => uniqueKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uniforms.uTelegraph;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uTelegraphColor = uniforms.uTelegraphColor;
    shader.uniforms.uHitFlashColor = uniforms.uHitFlashColor;

    shader.fragmentShader =
      `uniform float uTelegraph;\nuniform float uHitFlash;\nuniform vec3 uTelegraphColor;\nuniform vec3 uHitFlashColor;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 mkViewDir = normalize(vViewPosition);
      float mkNdotV = clamp(abs(dot(normalize(normal), mkViewDir)), 0.0, 1.0);
      float mkFresnel = pow(1.0 - mkNdotV, 2.05);
      float mkTele = clamp(uTelegraph, 0.0, 1.0);
      float mkRim = mkTele * smoothstep(0.10, 0.84, mkFresnel);
      outgoingLight = mix(outgoingLight, uTelegraphColor * 1.18, clamp(mkRim * 0.93, 0.0, 0.93));
      outgoingLight += uTelegraphColor * (mkTele * 0.16 * mkFresnel);
      float mkFlash = clamp(uHitFlash, 0.0, 1.0);
      vec3 mkFlashTarget = mix(uHitFlashColor * 0.92, uHitFlashColor * 1.14, mkNdotV);
      outgoingLight = mix(outgoingLight, mkFlashTarget, mkFlash * 0.78);
      #include <opaque_fragment>
      `,
    );
  };
}

interface BoneTransform {
  readonly pos: THREE.Vector3;
  readonly rot: THREE.Quaternion;
  readonly scl: THREE.Vector3;
}

type PoseBuffer = Record<MossKingBoneName, BoneTransform>;

function createPoseBuffer(restPositions: Readonly<Record<MossKingBoneName, THREE.Vector3>>): PoseBuffer {
  const out = {} as Record<MossKingBoneName, BoneTransform>;
  for (const name of MOSS_KING_BONE_NAMES) {
    out[name] = {
      pos: restPositions[name].clone(),
      rot: new THREE.Quaternion(),
      scl: new THREE.Vector3(1, 1, 1),
    };
  }
  return out;
}

function resetPoseBuffer(
  pose: PoseBuffer,
  restPositions: Readonly<Record<MossKingBoneName, THREE.Vector3>>,
): void {
  for (const name of MOSS_KING_BONE_NAMES) {
    pose[name].pos.copy(restPositions[name]);
    pose[name].rot.identity();
    pose[name].scl.set(1, 1, 1);
  }
}

function copyPoseBuffer(dst: PoseBuffer, src: PoseBuffer): void {
  for (const name of MOSS_KING_BONE_NAMES) {
    dst[name].pos.copy(src[name].pos);
    dst[name].rot.copy(src[name].rot);
    dst[name].scl.copy(src[name].scl);
  }
}

function blendPoseBuffers(out: PoseBuffer, a: PoseBuffer, b: PoseBuffer, alpha: number): void {
  const t = clamp(alpha, 0, 1);
  for (const name of MOSS_KING_BONE_NAMES) {
    out[name].pos.lerpVectors(a[name].pos, b[name].pos, t);
    out[name].rot.slerpQuaternions(a[name].rot, b[name].rot, t);
    out[name].scl.lerpVectors(a[name].scl, b[name].scl, t);
  }
}

const scratchEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const scratchQuat = new THREE.Quaternion();

function rotBone(pose: PoseBuffer, name: MossKingBoneName, rx = 0, ry = 0, rz = 0): void {
  scratchEuler.set(rx, ry, rz, 'YXZ');
  scratchQuat.setFromEuler(scratchEuler);
  pose[name].rot.multiply(scratchQuat);
}

function offsetBone(pose: PoseBuffer, name: MossKingBoneName, dx = 0, dy = 0, dz = 0): void {
  pose[name].pos.x += dx;
  pose[name].pos.y += dy;
  pose[name].pos.z += dz;
}

function scaleBone(pose: PoseBuffer, name: MossKingBoneName, sx = 1, sy = 1, sz = 1): void {
  pose[name].scl.x *= sx;
  pose[name].scl.y *= sy;
  pose[name].scl.z *= sz;
}

interface FootTarget {
  readonly dx?: number;
  readonly liftY?: number;
  readonly dz?: number;
  readonly yaw?: number;
  readonly pitch?: number;
  readonly roll?: number;
}

const ikHipWorld = new THREE.Vector3();
const ikFootWorld = new THREE.Vector3();
const ikShinWorld = new THREE.Vector3();
const ikRestThighDir = new THREE.Vector3();
const ikRestShinDir = new THREE.Vector3();
const ikCurDir = new THREE.Vector3();
const ikQPelvisInv = new THREE.Quaternion();
const ikQThighWorld = new THREE.Quaternion();
const ikQThighInv = new THREE.Quaternion();
const ikQShinWorld = new THREE.Quaternion();
const ikQShinInv = new THREE.Quaternion();
const ikQFootWorld = new THREE.Quaternion();
const ikYawQuat = new THREE.Quaternion();
const ikEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function solveGroundedLegs(pose: PoseBuffer, left: FootTarget = {}, right: FootTarget = {}): void {
  const qPelvis = pose.pelvis.rot;
  const pPelvis = pose.pelvis.pos;
  ikQPelvisInv.copy(qPelvis).invert();

  for (const side of ['l', 'r'] as const) {
    const t = side === 'l' ? left : right;
    const bThigh: MossKingBoneName = side === 'l' ? 'thigh_l' : 'thigh_r';
    const bShin: MossKingBoneName = side === 'l' ? 'shin_l' : 'shin_r';
    const bFoot: MossKingBoneName = side === 'l' ? 'foot_l' : 'foot_r';

    const restThighW = BONE_WORLD_MAP[bThigh];
    const restShinW = BONE_WORLD_MAP[bShin];
    const restFootW = BONE_WORLD_MAP[bFoot];

    const pitch = t.pitch ?? 0;
    const yaw = t.yaw ?? 0;
    const roll = t.roll ?? 0;
    const tiltLift = Math.abs(Math.sin(pitch)) * 0.34 + Math.abs(Math.sin(roll)) * 0.31;
    const safeLiftY = Math.max(tiltLift, t.liftY ?? 0);

    ikFootWorld.set(
      restFootW[0] + (t.dx ?? 0),
      restFootW[1] + safeLiftY,
      restFootW[2] + (t.dz ?? 0),
    );
    ikEuler.set(pitch, yaw, roll, 'YXZ');
    ikQFootWorld.setFromEuler(ikEuler);
    ikEuler.set(0, yaw, 0, 'YXZ');
    ikYawQuat.setFromEuler(ikEuler);

    ikHipWorld
      .copy(pose[bThigh].pos)
      .applyQuaternion(qPelvis)
      .add(pPelvis);

    ikShinWorld.lerpVectors(ikHipWorld, ikFootWorld, 0.54);
    ikShinWorld.z += 0.035;
    ikShinWorld.y = Math.max(0.22 + safeLiftY * 0.5, ikShinWorld.y);

    ikRestThighDir
      .set(
        restShinW[0] - restThighW[0],
        restShinW[1] - restThighW[1],
        restShinW[2] - restThighW[2],
      )
      .normalize();
    ikCurDir.subVectors(ikShinWorld, ikHipWorld).normalize();
    ikQThighWorld.setFromUnitVectors(ikRestThighDir, ikCurDir).multiply(ikYawQuat);
    pose[bThigh].rot.copy(ikQPelvisInv).multiply(ikQThighWorld);

    ikQThighInv.copy(ikQThighWorld).invert();
    pose[bShin].pos.subVectors(ikShinWorld, ikHipWorld).applyQuaternion(ikQThighInv);

    ikRestShinDir
      .set(
        restFootW[0] - restShinW[0],
        restFootW[1] - restShinW[1],
        restFootW[2] - restShinW[2],
      )
      .normalize();
    ikCurDir.subVectors(ikFootWorld, ikShinWorld).normalize();
    ikQShinWorld.setFromUnitVectors(ikRestShinDir, ikCurDir).multiply(ikYawQuat);
    pose[bShin].rot.copy(ikQThighInv).multiply(ikQShinWorld);

    ikQShinInv.copy(ikQShinWorld).invert();
    pose[bFoot].pos.subVectors(ikFootWorld, ikShinWorld).applyQuaternion(ikQShinInv);
    pose[bFoot].rot.copy(ikQShinInv).multiply(ikQFootWorld);
  }
}

interface ClipEvalContext {
  readonly airborneScale: number;
  readonly sweepDir: 1 | -1;
  readonly turnSign: 1 | -1;
}

function evaluateClipPose(
  clip: MossKingClipName,
  uRaw: number,
  pose: PoseBuffer,
  restPositions: Readonly<Record<MossKingBoneName, THREE.Vector3>>,
  ctx: ClipEvalContext,
): void {
  resetPoseBuffer(pose, restPositions);
  const u = clamp(uRaw, 0, 1);
  const tau = Math.PI * 2;
  const swDir = ctx.sweepDir;
  const tSign = ctx.turnSign;

  switch (clip) {
    case 'idle': {
      const ph = u * tau;
      const breath = Math.sin(ph);
      const secondary = Math.sin(ph * 2 - 0.6);

      offsetBone(pose, 'pelvis', 0, 0.022 * breath, 0);
      scaleBone(pose, 'spine', 1 + 0.018 * breath, 1 - 0.014 * breath, 1 + 0.018 * breath);
      offsetBone(pose, 'belly', 0, 0.008 * breath, 0.02 * breath);
      scaleBone(pose, 'belly', 1 + 0.024 * breath, 1 + 0.018 * breath, 1 + 0.032 * breath);
      rotBone(pose, 'head', -0.032 * breath, 0.024 * Math.sin(ph), 0.016 * Math.cos(ph));
      rotBone(pose, 'crown', 0.025 * secondary, 0, -0.018 * Math.cos(ph));

      rotBone(pose, 'mantle_front', -0.04 * breath, 0, 0);
      rotBone(pose, 'mantle_back', 0.05 * secondary, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, -0.045 * breath);
      rotBone(pose, 'mantle_r', 0, 0, 0.045 * breath);
      rotBone(pose, 'plume_center', 0.04 * secondary, 0, 0);
      rotBone(pose, 'plume_l', 0.028 * breath, 0, -0.04 * secondary);
      rotBone(pose, 'plume_r', 0.028 * breath, 0, 0.04 * secondary);

      rotBone(pose, 'shoulder_l', -0.06 + 0.035 * breath, 0.08, 0.04 + 0.025 * breath);
      rotBone(pose, 'forearm_l', -0.2 + 0.03 * secondary, 0, 0.04);
      rotBone(pose, 'shoulder_r', -0.06 + 0.035 * breath, -0.08, -0.04 - 0.025 * breath);
      rotBone(pose, 'forearm_r', -0.2 + 0.03 * secondary, 0, -0.04);

      solveGroundedLegs(pose, { liftY: 0 }, { liftY: 0 });
      break;
    }

    case 'move': {
      const ph = u * tau;
      const strideL = Math.sin(ph);
      const strideR = Math.sin(ph + Math.PI);
      const liftL = Math.max(0, Math.sin(ph));
      const liftR = Math.max(0, Math.sin(ph + Math.PI));
      const bob = Math.abs(Math.cos(ph));

      offsetBone(pose, 'pelvis', -0.06 * strideL, 0.04 * bob - 0.015, 0);
      rotBone(pose, 'pelvis', 0.06, -0.11 * strideL, -0.075 * strideL);
      rotBone(pose, 'spine', 0.045 * bob, 0.06 * strideL, 0.045 * strideL);
      offsetBone(pose, 'belly', 0, -0.012 * bob, 0.018 * bob);
      rotBone(pose, 'head', -0.05, -0.08 * strideL, -0.04 * strideL);
      rotBone(pose, 'crown', 0.07 * Math.sin(ph * 2), 0, 0.055 * strideL);

      rotBone(pose, 'shoulder_l', 0.34 * strideL - 0.08, 0.1, 0.12 + 0.06 * liftR);
      rotBone(pose, 'forearm_l', -0.28 + 0.14 * strideL, 0, 0);
      rotBone(pose, 'shoulder_r', 0.34 * strideR - 0.08, -0.1, -0.12 - 0.06 * liftL);
      rotBone(pose, 'forearm_r', -0.28 + 0.14 * strideR, 0, 0);

      const flap = Math.sin(ph * 2 - 0.5);
      rotBone(pose, 'mantle_front', -0.05 + 0.05 * flap, 0, 0);
      rotBone(pose, 'mantle_back', 0.09 + 0.07 * flap, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, -0.07 * (1 + flap));
      rotBone(pose, 'mantle_r', 0, 0, 0.07 * (1 + flap));
      rotBone(pose, 'plume_center', 0.08 * flap, 0, -0.05 * strideL);

      solveGroundedLegs(
        pose,
        { dz: 0.17 * strideL, liftY: 0.15 * liftL, pitch: -0.12 * liftL },
        { dz: 0.17 * strideR, liftY: 0.15 * liftR, pitch: -0.12 * liftR },
      );
      break;
    }

    case 'turn': {
      // Strictly sequential stance transfer (`[0..0.5]` left steps while right is planted; `[0.5..1]` right steps while left is planted!)
      const stepA = u < 0.5 ? Math.sin(Math.PI * (u / 0.5)) : 0;
      const stepB = u >= 0.5 ? Math.sin(Math.PI * ((u - 0.5) / 0.5)) : 0;
      const twist = Math.sin(Math.PI * u);

      offsetBone(pose, 'pelvis', 0.045 * tSign * (stepA - stepB), -0.035 * twist, 0);
      rotBone(
        pose,
        'pelvis',
        0.05 * twist,
        0.3 * tSign * Math.sin(u * Math.PI * 1.4),
        -0.05 * tSign * (stepA - stepB),
      );
      rotBone(pose, 'chest', 0, 0.2 * tSign * twist, 0);
      rotBone(pose, 'head', -0.04 * twist, 0.14 * tSign * twist, 0);

      rotBone(pose, 'shoulder_l', -0.2 * twist, 0.18 * tSign * twist, 0.2 * twist);
      rotBone(pose, 'shoulder_r', 0.14 * twist, 0.18 * tSign * twist, -0.2 * twist);
      rotBone(pose, 'mantle_back', 0.1 * twist, -0.16 * tSign * twist, 0);
      rotBone(pose, 'plume_l', 0, -0.12 * tSign * twist, -0.12 * twist);
      rotBone(pose, 'plume_r', 0, -0.12 * tSign * twist, 0.12 * twist);

      solveGroundedLegs(
        pose,
        { dz: 0.06 * stepA, liftY: 0.12 * stepA, yaw: 0.18 * tSign * clamp(u * 2, 0, 1) },
        { dz: -0.05 * stepB, liftY: 0.12 * stepB, yaw: 0.18 * tSign * clamp((u - 0.5) * 2, 0, 1) },
      );
      break;
    }

    case 'chargeLeap': {
      const c = smooth01(u);
      const tremor = u > 0.55 ? Math.sin((u - 0.55) * 65) * 0.016 * ((u - 0.55) / 0.45) : 0;

      offsetBone(pose, 'pelvis', tremor, -0.16 * c, -0.04 * c);
      rotBone(pose, 'pelvis', 0.14 * c, 0, 0);
      scaleBone(pose, 'spine', 1 + 0.13 * c, 1 - 0.15 * c, 1 + 0.11 * c);
      offsetBone(pose, 'belly', 0, -0.02 * c, 0.045 * c);
      scaleBone(pose, 'belly', 1 + 0.08 * c, 1 - 0.07 * c, 1 + 0.08 * c);

      rotBone(pose, 'shoulder_l', 0.18 * c, -0.16 * c, 0.28 * c);
      rotBone(pose, 'forearm_l', -0.34 * c, 0, 0.1 * c);
      rotBone(pose, 'fist_l', 0.18 * c, 0, 0);

      rotBone(pose, 'shoulder_r', 0.18 * c, 0.16 * c, -0.28 * c);
      rotBone(pose, 'forearm_r', -0.34 * c, 0, -0.1 * c);
      rotBone(pose, 'fist_r', 0.18 * c, 0, 0);

      rotBone(pose, 'head', 0.1 * c, 0, 0);
      rotBone(pose, 'mantle_front', -0.16 * c, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, 0.2 * c);
      rotBone(pose, 'mantle_r', 0, 0, -0.2 * c);
      rotBone(pose, 'mantle_back', 0.2 * c, 0, 0);
      rotBone(pose, 'crown', -0.1 * c, 0, 0);
      rotBone(pose, 'plume_center', -0.2 * c, 0, 0);
      rotBone(pose, 'plume_l', -0.16 * c, 0, -0.16 * c);
      rotBone(pose, 'plume_r', -0.16 * c, 0, 0.16 * c);

      solveGroundedLegs(
        pose,
        { dx: 0.04 * c, dz: 0.03 * c, liftY: 0, yaw: 0.06 * c },
        { dx: -0.04 * c, dz: 0.03 * c, liftY: 0, yaw: -0.06 * c },
      );
      break;
    }

    case 'attackLeap': {
      const impactU = 18 / 26;
      if (u < impactU) {
        const airU = u / impactU;
        const arc = Math.sin(Math.PI * airU);
        const launch = 1 - smooth01(airU / 0.18);
        const descend = smooth01((airU - 0.62) / 0.38);

        const jumpHeight = 0.88 * arc * ctx.airborneScale;
        offsetBone(pose, 'pelvis', 0, jumpHeight - 0.14 * launch, 0.04 * arc);
        rotBone(pose, 'pelvis', 0.12 * launch - 0.15 * arc + 0.2 * descend, 0, 0);
        scaleBone(
          pose,
          'spine',
          1 + 0.08 * launch - 0.05 * arc + 0.06 * descend,
          1 - 0.1 * launch + 0.08 * arc - 0.06 * descend,
          1 + 0.06 * launch - 0.04 * arc,
        );
        offsetBone(pose, 'belly', 0, 0.02 * arc, 0.04 * arc);

        const spread = Math.sin(Math.PI * Math.pow(airU, 0.78));
        rotBone(
          pose,
          'shoulder_l',
          -0.38 * spread - 0.42 * descend,
          0.22 * spread,
          0.66 * spread - 0.18 * descend,
        );
        rotBone(pose, 'forearm_l', -0.24 * spread - 0.2 * descend, 0, 0.18 * spread);

        rotBone(
          pose,
          'shoulder_r',
          -0.38 * spread - 0.42 * descend,
          -0.22 * spread,
          -0.66 * spread + 0.18 * descend,
        );
        rotBone(pose, 'forearm_r', -0.24 * spread - 0.2 * descend, 0, -0.18 * spread);

        const billow = airU < 0.5 ? -0.22 * arc : 0.32 * descend;
        rotBone(pose, 'mantle_front', -0.14 * arc - 0.18 * descend, 0, 0);
        rotBone(pose, 'mantle_l', 0, 0, 0.26 * arc + 0.16 * descend);
        rotBone(pose, 'mantle_r', 0, 0, -0.26 * arc - 0.16 * descend);
        rotBone(pose, 'mantle_back', 0.26 * arc + 0.2 * descend, 0, 0);
        rotBone(pose, 'crown', billow * 0.42, 0, 0);
        rotBone(pose, 'plume_center', billow, 0, 0);
        rotBone(pose, 'plume_l', billow * 0.8, 0, -0.24 * arc);
        rotBone(pose, 'plume_r', billow * 0.8, 0, 0.24 * arc);

        const footAirLift = jumpHeight * 0.86;
        solveGroundedLegs(
          pose,
          {
            dx: 0.1 * arc,
            dz: 0.08 * arc,
            liftY: footAirLift,
            pitch: 0.24 * arc * ctx.airborneScale,
            roll: -0.18 * arc * ctx.airborneScale,
            yaw: 0.14 * arc,
          },
          {
            dx: -0.1 * arc,
            dz: 0.08 * arc,
            liftY: footAirLift,
            pitch: 0.24 * arc * ctx.airborneScale,
            roll: 0.18 * arc * ctx.airborneScale,
            yaw: -0.14 * arc,
          },
        );
      } else {
        const v = (u - impactU) / (1 - impactU);
        const slam = Math.sin(Math.PI * clamp(v / 0.55));
        const rebound = v > 0.5 ? Math.sin(Math.PI * ((v - 0.5) / 0.5)) * 0.35 : 0;
        const sq = slam - rebound;

        offsetBone(pose, 'pelvis', 0, -0.165 * slam + 0.055 * rebound, 0.035 * slam);
        rotBone(pose, 'pelvis', 0.15 * slam, 0, 0);
        scaleBone(pose, 'spine', 1 + 0.15 * sq, 1 - 0.16 * sq, 1 + 0.13 * sq);
        scaleBone(pose, 'belly', 1 + 0.11 * sq, 1 - 0.09 * sq, 1 + 0.13 * sq);

        rotBone(pose, 'shoulder_l', -0.46 * slam, -0.16 * slam, 0.24 * slam);
        rotBone(pose, 'forearm_l', -0.22 * slam, 0, -0.08 * slam);
        rotBone(pose, 'shoulder_r', -0.46 * slam, 0.16 * slam, -0.24 * slam);
        rotBone(pose, 'forearm_r', -0.22 * slam, 0, 0.08 * slam);

        rotBone(pose, 'mantle_front', -0.24 * slam + 0.15 * rebound, 0, 0);
        rotBone(pose, 'mantle_l', 0, 0, 0.3 * slam);
        rotBone(pose, 'mantle_r', 0, 0, -0.3 * slam);
        rotBone(pose, 'mantle_back', 0.28 * slam, 0, 0);
        rotBone(pose, 'crown', 0.2 * slam - 0.12 * rebound, 0, 0);
        rotBone(pose, 'plume_center', 0.26 * slam - 0.18 * rebound, 0, 0);

        solveGroundedLegs(
          pose,
          { dx: 0.05 * slam, liftY: 0, yaw: 0.08 * slam },
          { dx: -0.05 * slam, liftY: 0, yaw: -0.08 * slam },
        );
      }
      break;
    }

    case 'chargeSweep': {
      const c = smooth01(u);
      const tremor = u > 0.6 ? Math.sin((u - 0.6) * 60) * 0.014 : 0;

      offsetBone(pose, 'pelvis', 0.08 * swDir * c + tremor, -0.1 * c, -0.04 * c);
      rotBone(pose, 'pelvis', 0.08 * c, 0.36 * swDir * c, -0.07 * swDir * c);
      rotBone(pose, 'spine', 0.05 * c, 0.24 * swDir * c, -0.05 * swDir * c);
      rotBone(pose, 'chest', 0.06 * c, 0.22 * swDir * c, 0);
      rotBone(pose, 'head', 0.05 * c, -0.32 * swDir * c, 0.07 * swDir * c);

      if (swDir < 0) {
        rotBone(pose, 'shoulder_r', -0.56 * c, -0.44 * c, -0.76 * c);
        rotBone(pose, 'forearm_r', -0.48 * c, 0, -0.2 * c);
        rotBone(pose, 'shoulder_l', -0.28 * c, -0.36 * c, 0.34 * c);
        rotBone(pose, 'forearm_l', -0.44 * c, 0, 0.16 * c);
      } else {
        rotBone(pose, 'shoulder_l', -0.56 * c, 0.44 * c, 0.76 * c);
        rotBone(pose, 'forearm_l', -0.48 * c, 0, 0.2 * c);
        rotBone(pose, 'shoulder_r', -0.28 * c, 0.36 * c, -0.34 * c);
        rotBone(pose, 'forearm_r', -0.44 * c, 0, -0.16 * c);
      }

      rotBone(pose, 'mantle_l', 0, 0.14 * swDir * c, 0.22 * c);
      rotBone(pose, 'mantle_r', 0, 0.14 * swDir * c, -0.22 * c);
      rotBone(pose, 'crown', -0.08 * c, 0.12 * swDir * c, -0.09 * swDir * c);
      rotBone(pose, 'plume_l', -0.15 * c, 0, -0.22 * c);
      rotBone(pose, 'plume_r', -0.15 * c, 0, 0.22 * c);

      solveGroundedLegs(
        pose,
        { dz: -0.06 * swDir * c, liftY: 0 },
        { dz: 0.06 * swDir * c, liftY: 0 },
      );
      break;
    }

    case 'attackSweep': {
      const whip = smooth01(clamp(u / 0.58));
      const settle = u > 0.58 ? smooth01((u - 0.58) / 0.42) : 0;
      const yawSwing = -swDir * lerp(-0.76, 0.74, whip) * (1 - 0.35 * settle);
      const lunge = Math.sin(Math.PI * clamp(u / 0.85));

      offsetBone(pose, 'pelvis', -0.08 * swDir * Math.sin(Math.PI * whip), -0.12 * lunge, 0.12 * lunge);
      rotBone(pose, 'pelvis', 0.16 * lunge, yawSwing * 0.55, 0.07 * swDir * whip);
      rotBone(pose, 'spine', 0.11 * lunge, yawSwing * 0.35, 0);
      rotBone(pose, 'chest', 0.1 * lunge, yawSwing * 0.3, 0);
      rotBone(pose, 'head', -0.08 * lunge, -yawSwing * 0.32, 0);

      const sweepArc = Math.sin(Math.PI * clamp(u / 0.78));
      const followW = smooth01(clamp((u - 0.12) / 0.58));

      if (swDir < 0) {
        rotBone(
          pose,
          'shoulder_r',
          -0.78 * sweepArc - 0.16 * settle,
          lerp(-0.55, 0.66, whip),
          -0.52 * (1 - whip) - 0.24 * sweepArc,
        );
        rotBone(pose, 'forearm_r', -0.22 * (1 - sweepArc), 0.24 * whip, 0);
        rotBone(
          pose,
          'shoulder_l',
          -0.68 * sweepArc - 0.14 * settle,
          lerp(-0.46, 0.5, followW),
          0.44 * sweepArc,
        );
        rotBone(pose, 'forearm_l', -0.24 * (1 - sweepArc), 0.2 * followW, 0);
      } else {
        rotBone(
          pose,
          'shoulder_l',
          -0.78 * sweepArc - 0.16 * settle,
          -lerp(-0.55, 0.66, whip),
          0.52 * (1 - whip) + 0.24 * sweepArc,
        );
        rotBone(pose, 'forearm_l', -0.22 * (1 - sweepArc), -0.24 * whip, 0);
        rotBone(
          pose,
          'shoulder_r',
          -0.68 * sweepArc - 0.14 * settle,
          -lerp(-0.46, 0.5, followW),
          -0.44 * sweepArc,
        );
        rotBone(pose, 'forearm_r', -0.24 * (1 - sweepArc), -0.2 * followW, 0);
      }

      rotBone(pose, 'mantle_front', -0.2 * sweepArc, 0, 0);
      rotBone(pose, 'mantle_back', 0.26 * sweepArc, -yawSwing * 0.25, 0);
      rotBone(pose, 'mantle_l', 0, 0, 0.26 * sweepArc);
      rotBone(pose, 'mantle_r', 0, 0, -0.26 * sweepArc);
      rotBone(pose, 'crown', 0.15 * sweepArc, -yawSwing * 0.18, 0.1 * swDir * whip);
      rotBone(pose, 'plume_center', 0.2 * sweepArc, 0, 0.16 * swDir * whip);
      rotBone(pose, 'plume_l', 0.14 * sweepArc, 0, -0.24 * sweepArc);
      rotBone(pose, 'plume_r', 0.14 * sweepArc, 0, 0.24 * sweepArc);

      solveGroundedLegs(
        pose,
        { dx: 0.04 * lunge, dz: 0.05 * swDir * lunge, liftY: 0 },
        { dx: -0.04 * lunge, dz: -0.05 * swDir * lunge, liftY: 0 },
      );
      break;
    }

    case 'hit': {
      const jolt = Math.sin(Math.PI * Math.pow(u, 0.62));
      const shake = Math.sin(u * Math.PI * 6) * (1 - u);

      offsetBone(pose, 'pelvis', 0.04 * shake, -0.06 * jolt, -0.08 * jolt);
      rotBone(pose, 'pelvis', -0.16 * jolt, 0.12 * shake, 0.07 * jolt);
      rotBone(pose, 'spine', -0.12 * jolt, 0.1 * shake, 0);
      scaleBone(pose, 'belly', 1 - 0.06 * jolt, 1 + 0.05 * jolt, 1 - 0.09 * jolt);

      rotBone(pose, 'head', -0.22 * jolt, 0.16 * shake, 0.09 * jolt);
      rotBone(pose, 'crown', -0.2 * jolt, 0, 0.16 * shake);
      rotBone(pose, 'plume_center', -0.25 * jolt, 0, 0.18 * shake);
      rotBone(pose, 'plume_l', -0.18 * jolt, 0, -0.28 * jolt);
      rotBone(pose, 'plume_r', -0.18 * jolt, 0, 0.28 * jolt);

      rotBone(pose, 'shoulder_l', -0.38 * jolt, 0.15 * jolt, 0.42 * jolt);
      rotBone(pose, 'forearm_l', -0.4 * jolt, 0, 0);
      rotBone(pose, 'shoulder_r', -0.38 * jolt, -0.15 * jolt, -0.42 * jolt);
      rotBone(pose, 'forearm_r', -0.4 * jolt, 0, 0);

      rotBone(pose, 'mantle_front', 0.2 * jolt, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, 0.25 * jolt);
      rotBone(pose, 'mantle_r', 0, 0, -0.25 * jolt);
      rotBone(pose, 'mantle_back', 0.24 * jolt, 0, 0);

      solveGroundedLegs(pose, { liftY: 0 }, { liftY: 0 });
      break;
    }

    case 'guardBreak': {
      const open =
        u < 0.22 ? smooth01(u / 0.22) : u > 0.86 ? smooth01((1 - u) / 0.14) * 0.35 + 0.65 : 1;
      const daze = Math.sin(u * tau * 2);
      const pulse = 1 + 0.1 * Math.sin(u * tau * 3);

      offsetBone(pose, 'pelvis', 0.025 * daze * open, -0.175 * open, -0.05 * open);
      rotBone(pose, 'pelvis', 0.14 * open, 0.05 * daze * open, 0.04 * daze * open);
      scaleBone(pose, 'spine', 1 + 0.11 * open, 1 - 0.12 * open, 1 + 0.08 * open);

      rotBone(pose, 'shoulder_l', 0.08 * open, 0.14 * open, 0.34 * open);
      rotBone(pose, 'forearm_l', -0.14 * open, 0, 0.14 * open);
      rotBone(pose, 'shoulder_r', 0.08 * open, -0.14 * open, -0.34 * open);
      rotBone(pose, 'forearm_r', -0.14 * open, 0, -0.14 * open);

      rotBone(pose, 'head', 0.34 * open, 0.05 * daze * open, 0.04 * daze * open);
      rotBone(pose, 'mantle_front', -0.18 * open, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, 0.28 * open);
      rotBone(pose, 'mantle_r', 0, 0, -0.28 * open);
      rotBone(pose, 'mantle_back', 0.26 * open, 0, 0);

      offsetBone(pose, 'crown', 0.09 * open, -0.05 * open, 0.06 * open);
      rotBone(pose, 'crown', 0.28 * open, 0.12 * open, -0.36 * open);
      rotBone(pose, 'plume_center', -0.92 * open, 0, 0);
      rotBone(pose, 'plume_l', -0.6 * open, 0.22 * open, -0.82 * open);
      rotBone(pose, 'plume_r', -0.6 * open, -0.22 * open, 0.82 * open);

      offsetBone(pose, 'weak_core', -0.04 * open, 0.43 * open, 0.1 * open);
      scaleBone(
        pose,
        'weak_core',
        1 + 0.42 * open * pulse,
        1 + 0.48 * open * pulse,
        1 + 0.42 * open * pulse,
      );
      rotBone(pose, 'weak_core', 0.16 * open, u * tau, 0);

      solveGroundedLegs(
        pose,
        { dx: 0.12 * open, dz: 0.18 * open, liftY: 0, yaw: 0.24 * open },
        { dx: -0.12 * open, dz: 0.18 * open, liftY: 0, yaw: -0.24 * open },
      );
      break;
    }

    case 'recover': {
      const push = 1 - smooth01(clamp(u / 0.45));
      const shakeEnv = u > 0.32 && u < 0.88 ? Math.sin(Math.PI * ((u - 0.32) / 0.56)) : 0;
      const shake = Math.sin((u - 0.32) * tau * 3.5) * shakeEnv;

      offsetBone(pose, 'pelvis', 0.03 * shake, -0.13 * push + 0.035 * shakeEnv, 0);
      rotBone(pose, 'pelvis', 0.12 * push, 0.14 * shake, 0.05 * shake);

      rotBone(pose, 'shoulder_l', -0.3 * push, 0.1 * shake, 0.16 + 0.15 * shakeEnv);
      rotBone(pose, 'forearm_l', -0.24, 0, 0.12 * shake);
      rotBone(pose, 'shoulder_r', -0.3 * push, 0.1 * shake, -0.16 - 0.15 * shakeEnv);
      rotBone(pose, 'forearm_r', -0.24, 0, 0.12 * shake);

      rotBone(pose, 'head', 0.16 * push - 0.05 * shakeEnv, 0.22 * shake, 0.11 * shake);
      rotBone(pose, 'crown', 0.14 * push, 0.12 * shake, -0.2 * push + 0.15 * shake);
      rotBone(pose, 'plume_center', -0.36 * push, 0, 0.2 * shake);
      rotBone(pose, 'plume_l', -0.22 * push, 0, -0.38 * push - 0.18 * shakeEnv);
      rotBone(pose, 'plume_r', -0.22 * push, 0, 0.38 * push + 0.18 * shakeEnv);

      rotBone(pose, 'mantle_front', -0.14 * shakeEnv * Math.abs(shake), 0, 0.09 * shake);
      rotBone(pose, 'mantle_l', 0, 0, 0.24 * shakeEnv + 0.12 * shake);
      rotBone(pose, 'mantle_r', 0, 0, -0.24 * shakeEnv + 0.12 * shake);
      rotBone(pose, 'mantle_back', 0.22 * shakeEnv, 0.12 * shake, 0);

      solveGroundedLegs(
        pose,
        { dx: 0.06 * push, dz: 0.08 * push, liftY: 0, yaw: 0.12 * push },
        { dx: -0.06 * push, dz: 0.08 * push, liftY: 0, yaw: -0.12 * push },
      );
      break;
    }

    case 'defeat': {
      const stagger = u < 0.3 ? Math.sin((u / 0.3) * Math.PI) : 0;
      const fall = smooth01(clamp((u - 0.18) / 0.68));
      const settle = u > 0.82 ? Math.sin(((u - 0.82) / 0.18) * Math.PI) * 0.025 : 0;

      offsetBone(
        pose,
        'pelvis',
        0.045 * stagger,
        -0.195 * fall + settle,
        -0.04 * stagger + 0.04 * fall,
      );
      rotBone(pose, 'pelvis', 0.14 * fall - 0.12 * stagger, 0.1 * fall, 0.08 * fall);
      scaleBone(pose, 'spine', 1 + 0.23 * fall, 1 - 0.27 * fall, 1 + 0.18 * fall);
      offsetBone(pose, 'belly', 0, 0.04 * fall, 0.03 * fall);
      scaleBone(pose, 'belly', 1 + 0.14 * fall, 1 - 0.18 * fall, 1 + 0.1 * fall);

      rotBone(pose, 'shoulder_l', -0.28 * fall, 0.22 * fall, 0.54 * fall);
      rotBone(pose, 'forearm_l', -0.12 * fall, 0, 0.24 * fall);
      rotBone(pose, 'shoulder_r', -0.26 * fall, -0.2 * fall, -0.52 * fall);
      rotBone(pose, 'forearm_r', -0.12 * fall, 0, -0.24 * fall);

      rotBone(pose, 'head', 0.22 * fall, -0.12 * fall, 0.15 * fall);
      offsetBone(pose, 'crown', 0.05 * fall, -0.05 * fall, 0.06 * fall);
      rotBone(pose, 'crown', 0.32 * fall, -0.16 * fall, 0.26 * fall);
      rotBone(pose, 'plume_center', -0.48 * fall, 0, 0.16 * fall);
      rotBone(pose, 'plume_l', -0.34 * fall, 0, -0.6 * fall);
      rotBone(pose, 'plume_r', -0.34 * fall, 0, 0.6 * fall);
      rotBone(pose, 'mantle_front', -0.2 * fall, 0, 0);
      rotBone(pose, 'mantle_l', 0, 0, 0.32 * fall);
      rotBone(pose, 'mantle_r', 0, 0, -0.32 * fall);
      rotBone(pose, 'mantle_back', 0.28 * fall, 0, 0);

      solveGroundedLegs(
        pose,
        { dx: 0.19 * fall, dz: 0.14 * fall, liftY: 0, yaw: 0.35 * fall },
        { dx: -0.19 * fall, dz: 0.12 * fall, liftY: 0, yaw: -0.35 * fall },
      );
      break;
    }
  }
}

function applyGuardBreakOverlay(pose: PoseBuffer, weight: number, activeClip: MossKingClipName): void {
  const w = activeClip === 'guardBreak' ? 0 : clamp(weight, 0, 1);
  if (w <= 0.001) return;
  rotBone(pose, 'head', 0.22 * w, 0, 0);
  offsetBone(pose, 'crown', 0.08 * w, -0.05 * w, 0.05 * w);
  rotBone(pose, 'crown', 0.26 * w, 0.1 * w, -0.34 * w);
  rotBone(pose, 'plume_center', -0.84 * w, 0, 0);
  rotBone(pose, 'plume_l', -0.54 * w, 0.2 * w, -0.76 * w);
  rotBone(pose, 'plume_r', -0.54 * w, -0.2 * w, 0.76 * w);
  offsetBone(pose, 'weak_core', -0.03 * w, 0.41 * w, 0.09 * w);
  scaleBone(pose, 'weak_core', 1 + 0.38 * w, 1 + 0.44 * w, 1 + 0.38 * w);
}

export class MossKingRig {
  readonly group: THREE.Group;
  readonly world: THREE.Group;
  readonly skeleton: THREE.Skeleton;
  readonly bones: Readonly<Record<MossKingBoneName, THREE.Bone>>;
  readonly meshes: readonly [THREE.SkinnedMesh, THREE.SkinnedMesh, THREE.SkinnedMesh];
  readonly materials: readonly [
    THREE.MeshStandardMaterial,
    THREE.MeshStandardMaterial,
    THREE.MeshStandardMaterial,
  ];
  readonly sockets: Readonly<Record<MossKingSocketName, THREE.Object3D>>;
  readonly engineSockets: Readonly<Record<'strike' | 'weak' | 'head' | 'ground', THREE.Object3D>>;

  private readonly restPositions: Readonly<Record<MossKingBoneName, THREE.Vector3>>;
  private readonly currentPose: PoseBuffer;
  private readonly targetPose: PoseBuffer;
  private readonly fromPose: PoseBuffer;

  private readonly uniforms: FeedbackUniforms = {
    uTelegraph: { value: 0 },
    uHitFlash: { value: 0 },
    uTelegraphColor: { value: new THREE.Color(MOSS_KING_PALETTE.telegraphOrange) },
    uHitFlashColor: { value: new THREE.Color(MOSS_KING_PALETTE.hitFlashWhite) },
  };

  private activeClip: MossKingClipName = 'idle';
  private activeTimeSec = 0;
  private activeLoop = true;
  private activeSpeed = 1;
  private fadeElapsedSec = 1;
  private fadeDurationSec = 0;
  private guardBreakWeight = 0;
  private externalAirborneScale = 1;
  private sweepDirection: 1 | -1 = -1;
  private turnSign: 1 | -1 = 1;
  private readonly triangleCount: number;
  private readonly vertexCount: number;

  constructor(options: MossKingRigOptions = {}) {
    const entityId = options.entityId ?? 'moss-king';
    this.group = new THREE.Group();
    this.group.name = `moss.boss.${entityId}`;
    this.world = this.group;

    const boneMap = {} as Record<MossKingBoneName, THREE.Bone>;
    const boneIdx = {} as Record<MossKingBoneName, number>;
    const worldStation = {} as Record<MossKingBoneName, Vec3Tuple>;
    const restPosMap = {} as Record<MossKingBoneName, THREE.Vector3>;
    const boneList: THREE.Bone[] = [];

    for (let i = 0; i < BONE_SPECS.length; i++) {
      const spec = BONE_SPECS[i];
      const bone = new THREE.Bone();
      bone.name = `moss-king.${spec.name}`;
      boneIdx[spec.name] = i;
      worldStation[spec.name] = spec.worldPos;
      boneMap[spec.name] = bone;
      boneList.push(bone);

      if (spec.parent) {
        const rel = sub3(spec.worldPos, worldStation[spec.parent]);
        bone.position.set(rel[0], rel[1], rel[2]);
        boneMap[spec.parent].add(bone);
      } else {
        bone.position.set(spec.worldPos[0], spec.worldPos[1], spec.worldPos[2]);
      }
      restPosMap[spec.name] = bone.position.clone();
    }

    this.bones = Object.freeze(boneMap);
    this.restPositions = Object.freeze(restPosMap);
    this.currentPose = createPoseBuffer(this.restPositions);
    this.targetPose = createPoseBuffer(this.restPositions);
    this.fromPose = createPoseBuffer(this.restPositions);

    const socketMap = {} as Record<MossKingSocketName, THREE.Object3D>;
    for (const sockName of MOSS_KING_SOCKET_NAMES) {
      const spec = SOCKET_SPECS[sockName];
      const anchor = new THREE.Object3D();
      anchor.name = `moss-king.socket.${sockName}`;
      const rel = sub3(spec.worldPos, worldStation[spec.bone]);
      anchor.position.set(rel[0], rel[1], rel[2]);
      boneMap[spec.bone].add(anchor);
      socketMap[sockName] = anchor;
    }
    this.sockets = Object.freeze(socketMap);

    const mountEngineAnchor = (
      key: 'strike' | 'weak' | 'head' | 'ground',
      sourceSock: MossKingSocketName,
    ): THREE.Object3D => {
      const spec = SOCKET_SPECS[sourceSock];
      const obj = new THREE.Object3D();
      obj.name = `moss.foe.${entityId}.${key}`;
      const rel = sub3(spec.worldPos, worldStation[spec.bone]);
      obj.position.set(rel[0], rel[1], rel[2]);
      boneMap[spec.bone].add(obj);
      return obj;
    };

    this.engineSockets = Object.freeze({
      strike: mountEngineAnchor('strike', 'strike'),
      weak: mountEngineAnchor('weak', 'weak'),
      head: mountEngineAnchor('head', 'head'),
      ground: mountEngineAnchor('ground', 'ground'),
    });

    const sb = new SkinBuilder(boneIdx);
    buildMossKingGeometry(sb);

    const surfaceGeo = sb.toGeometry(sb.surface, false);
    const cutEdgeGeo = sb.toGeometry(sb.cutEdge, true);
    const weakCoreGeo = sb.toGeometry(sb.weakCore, false);

    this.triangleCount =
      (surfaceGeo.getAttribute('position').count +
        cutEdgeGeo.getAttribute('position').count +
        weakCoreGeo.getAttribute('position').count) /
      3;
    this.vertexCount =
      surfaceGeo.getAttribute('position').count +
      cutEdgeGeo.getAttribute('position').count +
      weakCoreGeo.getAttribute('position').count;

    const surfaceMaterial = new THREE.MeshStandardMaterial({
      name: 'moss-king.surface',
      vertexColors: true,
      flatShading: true,
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.FrontSide,
    });
    attachFeedbackShader(surfaceMaterial, this.uniforms, 'moss-king-surface-v2');

    const cutEdgeMaterial = new THREE.MeshStandardMaterial({
      name: 'moss-king.cut-edge',
      vertexColors: true,
      flatShading: false,
      roughness: 0.82,
      metalness: 0.0,
      emissive: new THREE.Color(MOSS_KING_PALETTE.cutEdge),
      emissiveIntensity: 0.14,
      side: THREE.FrontSide,
    });
    attachFeedbackShader(cutEdgeMaterial, this.uniforms, 'moss-king-cutedge-v2');

    const weakCoreMaterial = new THREE.MeshStandardMaterial({
      name: 'moss-king.weak-core',
      vertexColors: true,
      flatShading: true,
      roughness: 0.5,
      metalness: 0.04,
      emissive: new THREE.Color(MOSS_KING_PALETTE.coreAmber),
      emissiveIntensity: 0.24,
      side: THREE.FrontSide,
    });
    attachFeedbackShader(weakCoreMaterial, this.uniforms, 'moss-king-weakcore-v2');

    this.materials = Object.freeze([surfaceMaterial, cutEdgeMaterial, weakCoreMaterial]);

    const surfaceMesh = new THREE.SkinnedMesh(surfaceGeo, surfaceMaterial);
    surfaceMesh.name = 'moss-king.mesh.surface';
    surfaceMesh.castShadow = true;
    surfaceMesh.receiveShadow = true;
    surfaceMesh.frustumCulled = false;

    const cutEdgeMesh = new THREE.SkinnedMesh(cutEdgeGeo, cutEdgeMaterial);
    cutEdgeMesh.name = 'moss-king.mesh.cut-edge';
    cutEdgeMesh.castShadow = true;
    cutEdgeMesh.receiveShadow = true;
    cutEdgeMesh.frustumCulled = false;

    const weakCoreMesh = new THREE.SkinnedMesh(weakCoreGeo, weakCoreMaterial);
    weakCoreMesh.name = 'moss-king.mesh.weak-core';
    weakCoreMesh.castShadow = true;
    weakCoreMesh.receiveShadow = true;
    weakCoreMesh.frustumCulled = false;

    surfaceMesh.add(boneMap.ground);
    this.group.add(surfaceMesh, cutEdgeMesh, weakCoreMesh);
    this.group.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(boneList);
    surfaceMesh.bind(this.skeleton);
    cutEdgeMesh.bind(this.skeleton, surfaceMesh.bindMatrix);
    weakCoreMesh.bind(this.skeleton, surfaceMesh.bindMatrix);

    this.meshes = Object.freeze([surfaceMesh, cutEdgeMesh, weakCoreMesh]);

    this.group.userData = {
      id: 'A012',
      look: 'moss-king',
      triangles: this.triangleCount,
      bones: boneList.length,
      deformingBones: boneList.length - 1,
      materials: this.materials.length,
      drawCalls: this.meshes.length,
    };

    this.sampleClip('idle', 0);
  }

  private evalCtx(): ClipEvalContext {
    return {
      airborneScale: this.externalAirborneScale,
      sweepDir: this.sweepDirection,
      turnSign: this.turnSign,
    };
  }

  playClip(name: MossKingClipName, options: MossKingPlayOptions = {}): void {
    if (options.sweepDirection !== undefined) this.sweepDirection = options.sweepDirection;
    if (options.turnSign !== undefined) this.turnSign = options.turnSign;
    const meta = MOSS_KING_CLIP_META[name];
    const restart = options.restart ?? false;
    if (!restart && this.activeClip === name) {
      if (options.speed !== undefined) this.activeSpeed = options.speed;
      if (options.loop !== undefined) this.activeLoop = options.loop;
      return;
    }

    const fadeSec = Math.max(0, options.fadeSec ?? 0.12);
    if (fadeSec > 0) {
      copyPoseBuffer(this.fromPose, this.currentPose);
      this.fadeDurationSec = fadeSec;
      this.fadeElapsedSec = 0;
    } else {
      this.fadeDurationSec = 0;
      this.fadeElapsedSec = 1;
    }

    this.activeClip = name;
    this.activeTimeSec = 0;
    this.activeLoop = options.loop ?? meta.loop;
    this.activeSpeed = options.speed ?? 1;
  }

  sampleClip(
    name: MossKingClipName,
    normalizedTime: number,
    options?: { readonly sweepDirection?: 1 | -1; readonly turnSign?: 1 | -1 },
  ): void {
    if (options?.sweepDirection !== undefined) this.sweepDirection = options.sweepDirection;
    if (options?.turnSign !== undefined) this.turnSign = options.turnSign;
    const u =
      this.activeClip === name && MOSS_KING_CLIP_META[name].loop
        ? ((normalizedTime % 1) + 1) % 1
        : clamp(normalizedTime, 0, 1);
    this.activeClip = name;
    this.activeTimeSec = u * MOSS_KING_CLIP_META[name].durationSec;
    this.fadeDurationSec = 0;
    this.fadeElapsedSec = 1;

    evaluateClipPose(name, u, this.currentPose, this.restPositions, this.evalCtx());
    applyGuardBreakOverlay(this.currentPose, this.guardBreakWeight, name);
    this.applyPoseToBones(this.currentPose);
  }

  update(dtSec: number): void {
    const dt = Math.max(0, Math.min(0.25, dtSec));
    const meta = MOSS_KING_CLIP_META[this.activeClip];
    this.activeTimeSec += dt * this.activeSpeed;

    let u: number;
    if (this.activeLoop) {
      u = (((this.activeTimeSec / meta.durationSec) % 1) + 1) % 1;
    } else {
      u = clamp(this.activeTimeSec / meta.durationSec, 0, 1);
    }

    evaluateClipPose(this.activeClip, u, this.targetPose, this.restPositions, this.evalCtx());
    applyGuardBreakOverlay(this.targetPose, this.guardBreakWeight, this.activeClip);

    if (this.fadeDurationSec > 0 && this.fadeElapsedSec < this.fadeDurationSec) {
      this.fadeElapsedSec = Math.min(this.fadeDurationSec, this.fadeElapsedSec + dt);
      const alpha = smooth01(this.fadeElapsedSec / this.fadeDurationSec);
      blendPoseBuffers(this.currentPose, this.fromPose, this.targetPose, alpha);
    } else {
      copyPoseBuffer(this.currentPose, this.targetPose);
    }

    this.applyPoseToBones(this.currentPose);
  }

  setSweepDirection(dir: 1 | -1): void {
    this.sweepDirection = dir >= 0 ? 1 : -1;
  }

  getSweepDirection(): 1 | -1 {
    return this.sweepDirection;
  }

  setTurnSign(sign: 1 | -1): void {
    this.turnSign = sign >= 0 ? 1 : -1;
  }

  setExternalAirborneCompensation(worldAirborneMeters: number): void {
    this.externalAirborneScale = clamp(1 - worldAirborneMeters / 0.85, 0, 1);
  }

  setFacingYaw(yawRad: number): void {
    this.group.rotation.y = yawRad;
    this.group.updateMatrixWorld(true);
  }

  setCompassDirection(dir: CompassDirection): void {
    this.setFacingYaw(COMPASS_YAW_RAD[dir]);
  }

  setTelegraph(weight: number): void {
    this.uniforms.uTelegraph.value = clamp(weight, 0, 1);
  }

  getTelegraph(): number {
    return this.uniforms.uTelegraph.value;
  }

  setHitFlash(weight: number): void {
    this.uniforms.uHitFlash.value = clamp(weight, 0, 1);
  }

  getHitFlash(): number {
    return this.uniforms.uHitFlash.value;
  }

  setGuardBreak(weight: number): void {
    this.guardBreakWeight = clamp(weight, 0, 1);
    this.materials[2].emissiveIntensity = 0.24 + 0.62 * this.guardBreakWeight;
  }

  getGuardBreak(): number {
    return this.guardBreakWeight;
  }

  setSurfaceFeedback(feedback: MossKingSurfaceFeedback): void {
    if (feedback.telegraph !== undefined) this.setTelegraph(feedback.telegraph);
    if (feedback.hitFlash !== undefined) this.setHitFlash(feedback.hitFlash);
    if (feedback.guardBreak !== undefined) this.setGuardBreak(feedback.guardBreak);
  }

  getSocketWorldPosition(
    socket: MossKingSocketName,
    target = new THREE.Vector3(),
  ): THREE.Vector3 {
    this.group.updateMatrixWorld(true);
    return this.sockets[socket].getWorldPosition(target);
  }

  getBudgetStats(): MossKingBudgetStats {
    return {
      triangles: this.triangleCount,
      vertices: this.vertexCount,
      bones: MOSS_KING_BONE_NAMES.length,
      deformingBones: MOSS_KING_BONE_NAMES.length - 1,
      materials: this.materials.length,
      drawCalls: this.meshes.length,
      skinnedMeshes: this.meshes.length,
      clips: MOSS_KING_CLIP_NAMES,
      sockets: MOSS_KING_SOCKET_NAMES,
    };
  }

  private applyPoseToBones(pose: PoseBuffer): void {
    for (const name of MOSS_KING_BONE_NAMES) {
      const b = this.bones[name];
      const t = pose[name];
      b.position.copy(t.pos);
      b.quaternion.copy(t.rot);
      b.scale.copy(t.scl);
    }
    this.bones.ground.position.set(0, 0, 0);
    this.bones.ground.quaternion.identity();
    this.bones.ground.scale.set(1, 1, 1);
    this.group.updateMatrixWorld(true);
    for (const m of this.meshes) {
      m.skeleton.update();
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose();
    }
    for (const mat of this.materials) {
      mat.dispose();
    }
    this.skeleton.dispose();
  }
}

export function createMossKingRig(options?: MossKingRigOptions): MossKingRig {
  return new MossKingRig(options);
}

class MossKingActorInstance implements ActorAdapter {
  readonly rig: MossKingRig;
  readonly world: THREE.Group;

  private lastEpoch = -1;
  private lastTick = -1;
  private lastEventId = -1;
  private prevX = 0;
  private prevZ = 0;
  private yaw = 0;
  private gait = 0;
  private lastPhase = '';
  private lastMove: Ability = 'slam';
  private lastSweepDir: 1 | -1 = -1;
  private hitPulse = 0;
  private breakPulse = 0;

  private readonly blendFrom: PoseBuffer;
  private readonly blendTo: PoseBuffer;
  private readonly blended: PoseBuffer;
  private readonly hitPose: PoseBuffer;
  private blendT = 1;
  private readonly restMap: Readonly<Record<MossKingBoneName, THREE.Vector3>>;

  constructor(private readonly entityId: string) {
    this.rig = new MossKingRig({ entityId });
    this.world = this.rig.group;

    const rm = {} as Record<MossKingBoneName, THREE.Vector3>;
    for (const n of MOSS_KING_BONE_NAMES) {
      rm[n] = this.rig.bones[n].position.clone();
    }
    this.restMap = rm;
    this.blendFrom = createPoseBuffer(rm);
    this.blendTo = createPoseBuffer(rm);
    this.blended = createPoseBuffer(rm);
    this.hitPose = createPoseBuffer(rm);
  }

  update(state: GameState, pawn: Pawn): void {
    const reset = this.lastEpoch !== state.epoch || this.lastTick < 0 || state.tick < this.lastTick;
    if (reset) {
      this.lastEpoch = state.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.prevX = pawn.x;
      this.prevZ = pawn.z;
      this.yaw = pawn.yaw;
      this.gait = 0;
      this.lastPhase = '';
      this.blendT = 1;
      this.hitPulse = 0;
      this.breakPulse = 0;
    }

    if (state.tick === this.lastTick) return;
    const dt = this.lastTick < 0 ? 1 / 60 : clamp((state.tick - this.lastTick) / 60, 0, 0.15);
    this.lastTick = state.tick;
    this.world.visible = true;

    const travel = Math.hypot(pawn.x - this.prevX, pawn.z - this.prevZ);
    this.prevX = pawn.x;
    this.prevZ = pawn.z;
    this.gait = (this.gait + travel / 1.08) % 1;

    const lockedHeading = pawn.phase === 'windup' || pawn.phase === 'active';
    const targetYaw = lockedHeading ? pawn.attackYaw : pawn.yaw;
    const dyaw = Math.atan2(Math.sin(targetYaw - this.yaw), Math.cos(targetYaw - this.yaw));
    this.yaw += clamp(dyaw, -dt * 11, dt * 11);

    this.world.position.set(pawn.x, pawn.y, pawn.z);
    this.rig.setFacingYaw(this.yaw);

    const currentMove: Ability =
      state.bossMove ?? (state.cue?.kind === 'sweep' ? 'sweep' : this.lastMove);
    this.lastMove = currentMove;

    const sweepDir: 1 | -1 = state.cue?.sweepDirection ?? (pawn.variant ? 1 : -1);
    const turnSign: 1 | -1 = dyaw >= 0 ? 1 : -1;
    this.rig.setSweepDirection(sweepDir);
    this.rig.setTurnSign(turnSign);

    const leadFistBone =
      currentMove === 'sweep' && sweepDir < 0 ? this.rig.bones.fist_r : this.rig.bones.fist_l;
    if (this.rig.engineSockets.strike.parent !== leadFistBone) {
      const signX = leadFistBone === this.rig.bones.fist_l ? 1 : -1;
      leadFistBone.add(this.rig.engineSockets.strike);
      this.rig.engineSockets.strike.position.set(signX * 0.01, -0.12, 0.16);
    }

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
        this.hitPulse = 1;
        break;
      }
      if (ev.kind === 'parry' || ev.kind === 'tide-parry' || ev.kind === 'break') {
        this.breakPulse = 1;
        break;
      }
    }
    if (state.events.length > 0) {
      this.lastEventId = state.events[state.events.length - 1].id;
    }

    const progress = clamp(pawn.progress || 0, 0, 1);
    let clip: MossKingClipName = 'idle';
    let sampleU = 0;

    switch (pawn.phase) {
      case 'idle':
        clip = 'idle';
        sampleU = (state.elapsed / MOSS_KING_CLIP_META.idle.durationSec) % 1;
        break;
      case 'walk':
        clip = Math.abs(dyaw) > 0.35 && travel < 0.01 ? 'turn' : 'move';
        sampleU = clip === 'turn' ? (state.elapsed * 1.3) % 1 : this.gait;
        break;
      case 'windup':
        clip = currentMove === 'sweep' ? 'chargeSweep' : 'chargeLeap';
        sampleU = progress;
        break;
      case 'active':
        clip = currentMove === 'sweep' ? 'attackSweep' : 'attackLeap';
        sampleU = progress;
        break;
      case 'recover':
        clip = 'recover';
        sampleU = progress;
        break;
      case 'hurt':
        clip = 'guardBreak';
        sampleU = progress;
        break;
      case 'dead':
        clip = 'defeat';
        sampleU = progress;
        break;
      default:
        clip = 'idle';
        sampleU = (state.elapsed / MOSS_KING_CLIP_META.idle.durationSec) % 1;
        break;
    }

    const sweepDirFlipped = currentMove === 'sweep' && sweepDir !== this.lastSweepDir;
    this.lastSweepDir = sweepDir;

    if (pawn.phase !== this.lastPhase || sweepDirFlipped) {
      for (const n of MOSS_KING_BONE_NAMES) {
        const b = this.rig.bones[n];
        this.blendFrom[n].pos.copy(b.position);
        this.blendFrom[n].rot.copy(b.quaternion);
        this.blendFrom[n].scl.copy(b.scale);
      }
      this.lastPhase = pawn.phase;
      this.blendT = reset || sweepDirFlipped ? 1 : 0;
    }

    const blendRate = pawn.phase === 'hurt' ? 26 : pawn.phase === 'active' ? 22 : 14;
    this.blendT = Math.min(1, this.blendT + dt * blendRate);

    const airScale = clamp(1 - Math.max(0, pawn.y) / 0.85, 0, 1);
    this.rig.setExternalAirborneCompensation(Math.max(0, pawn.y));
    const evalContext: ClipEvalContext = {
      airborneScale: airScale,
      sweepDir,
      turnSign,
    };
    evaluateClipPose(clip, sampleU, this.blendTo, this.restMap, evalContext);

    if (this.hitPulse > 0.04 && pawn.phase !== 'dead' && pawn.phase !== 'hurt') {
      evaluateClipPose(
        'hit',
        clamp(1 - this.hitPulse * 0.85, 0, 1),
        this.hitPose,
        this.restMap,
        evalContext,
      );
      blendPoseBuffers(this.blendTo, this.blendTo, this.hitPose, this.hitPulse * 0.45);
    }

    blendPoseBuffers(this.blended, this.blendFrom, this.blendTo, smooth01(this.blendT));
    for (const n of MOSS_KING_BONE_NAMES) {
      const b = this.rig.bones[n];
      b.position.copy(this.blended[n].pos);
      b.quaternion.copy(this.blended[n].rot);
      b.scale.copy(this.blended[n].scl);
    }
    this.rig.bones.ground.position.set(0, 0, 0);

    const telegraph =
      pawn.phase === 'windup'
        ? smooth01(state.cue?.progress ?? progress) * 0.92
        : pawn.phase === 'active' && progress < 0.25
          ? (1 - progress / 0.25) * 0.35
          : 0;
    const hitFlash = clamp(Math.max(this.hitPulse, pawn.hitFlash * 4.5), 0, 1);
    const guardBreak =
      pawn.phase === 'hurt'
        ? Math.max(this.breakPulse, Math.sin(Math.PI * clamp(progress * 0.9 + 0.05, 0, 1)))
        : this.breakPulse;

    this.rig.setSurfaceFeedback({ telegraph, hitFlash, guardBreak });
    this.world.updateMatrixWorld(true);
    for (const m of this.rig.meshes) {
      m.skeleton.update();
    }

    this.hitPulse *= Math.exp(-dt * 14);
    this.breakPulse *= Math.exp(-dt * 5.5);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

export const mossKingActor: AuthoredActor = defineActor({
  schema: ACTOR_ADAPTER_ABI,
  look: 'moss-king',
  originalSource: 'src/islands/morning-moss/actors/moss-king/MossKingRig.ts',
  rights: '100% project-original procedural Three.js papercraft source (MIT / Ripple Island)',
  create: (entityId: string): ActorAdapter => new MossKingActorInstance(entityId),
});
