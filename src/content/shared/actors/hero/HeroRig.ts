import * as THREE from 'three';
import assetSpecJson from './asset.json';

export const ACTOR_ADAPTER_ABI = 'ripple.actor/v1' as const;
export const HERO_SCALE = 0.788;

export const HERO_CLIP_NAMES = [
  'idle',
  'walk',
  'run',
  'turn',
  'attack',
  'dodge',
  'guard',
  'parry',
  'heavy',
  'hurt',
  'drink',
  'sit',
  'glideStart',
  'glide',
  'glideLand',
  'dead'
] as const;

export type HeroClipName = (typeof HERO_CLIP_NAMES)[number];

export const HERO_BONE_NAMES = [
  'ground',
  'roll',
  'hips',
  'tunicSkirt',
  'spine',
  'chest',
  'head',
  'headSprout',
  'capeShoulder',
  'capeMid',
  'capeTip',
  'capeL',
  'capeR',
  'lapelL',
  'lapelR',
  'thighL',
  'shinL',
  'bootL',
  'thighR',
  'shinR',
  'bootR',
  'armL',
  'elbowL',
  'handL',
  'armR',
  'elbowR',
  'handR',
  'blade',
  'bladeLeaf'
] as const;

export type HeroBoneName = (typeof HERO_BONE_NAMES)[number];

export const HERO_SOCKET_NAMES = [
  'moss.hero.knife.hilt',
  'moss.hero.knife.fold',
  'moss.hero.knife.tip',
  'moss.hero.palm.L',
  'moss.hero.palm.R',
  'moss.hero.sole.L',
  'moss.hero.sole.R',
  'moss.hero.toe.L',
  'moss.hero.toe.R',
  'moss.hero.heel.L',
  'moss.hero.heel.R',
  'moss.hero.travel.helm.L',
  'moss.hero.travel.helm.R',
  'moss.hero.travel.glide.L',
  'moss.hero.travel.glide.R',
  'moss.hero.travel.shoulders',
  'moss.hero.travel.sheath',
  'moss.hero.cape.edge.L',
  'moss.hero.cape.edge.R',
  'moss.hero.gear.hat',
  'moss.hero.gear.mantle',
  'moss.hero.gear.charm',
  'moss.hero.gear.umbrellaBack'
] as const;

export type HeroSocketName = (typeof HERO_SOCKET_NAMES)[number];

export interface CloakPalette {
  readonly id?: string;
  readonly code?: string;
  readonly name?: string;
  readonly primaryHex: string;
  readonly trimHex: string;
}

export const HERO_ARMOR_PALETTES: readonly CloakPalette[] = assetSpecJson.armorCloakPalettes;

export interface HeroPawnLike {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly vx: number;
  readonly vz: number;
  readonly speed: number;
  readonly phase: string;
  readonly phaseT: number;
  readonly phaseDuration: number;
  readonly progress: number;
  readonly variant: number;
  readonly actionId: number;
  readonly hitFlash: number;
  readonly poseHold: number;
  readonly grounded: boolean;
  readonly attackYaw: number;
  readonly drinkTick?: number;
  readonly locomotion?: 'ground' | 'helm' | 'glide';
}

export interface HeroFeedbackLike {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source: 'hero' | 'boss' | 'world';
  readonly target: 'hero' | 'boss' | 'world' | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly variant: number;
}

export interface HeroJourneyLike {
  readonly travel?: string;
  readonly gliding?: boolean;
  readonly region?: string;
}

export interface HeroGameStateLike {
  readonly tick: number;
  readonly elapsed: number;
  readonly epoch: number;
  readonly hero: HeroPawnLike;
  readonly events: readonly HeroFeedbackLike[];
  readonly journey?: HeroJourneyLike;
}

export interface HeroActorAdapter {
  readonly world: THREE.Group;
  update(state: HeroGameStateLike, pawn?: HeroPawnLike): void;
  dispose(): void;
}

export interface AuthoredHeroContract {
  readonly schema: typeof ACTOR_ADAPTER_ABI;
  readonly originalSource: string;
  readonly rights: string;
  readonly create: () => HeroActorAdapter;
}

export interface HeroRigOptions {
  readonly headSproutVisible?: boolean;
  readonly cloakPrimaryHex?: string;
  readonly cloakTrimHex?: string;
}

export interface SampleClipOptions {
  readonly normalized?: boolean;
  readonly variant?: number;
  readonly sipOverlay?: number;
}

export interface HeroRigStats {
  readonly triangles: number;
  readonly bodyTriangles: number;
  readonly trimTriangles: number;
  readonly sproutTriangles: number;
  readonly bones: number;
  readonly materials: number;
  readonly skinnedMeshes: number;
  readonly sockets: number;
}

interface HeroMotionTelemetry {
  phase: string;
  clip: HeroClipName | 'helm';
  gait: number;
  heading: number;
  fold: number;
  seated: number;
  sip: number;
  locomotion: 'ground' | 'helm' | 'glide';
}

type P3 = readonly [number, number, number];
type WeightSpec = HeroBoneName | ReadonlyArray<readonly [HeroBoneName, number]>;
type WeightedVertex = { p: P3; w: WeightSpec };
type CloakTag = 0 | 1 | 2;

interface MeshBucket {
  p: number[];
  c: number[];
  i: number[];
  w: number[];
  role: number[];
  ratio: number[];
}

interface UniqueSkinProbe {
  x: number;
  y: number;
  z: number;
  i0: number;
  i1: number;
  i2: number;
  i3: number;
  w0: number;
  w1: number;
  w2: number;
  w3: number;
  isSprout: boolean;
}

type Side = 'L' | 'R';
const SIDES: readonly Side[] = ['L', 'R'] as const;
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

const clamp = (v: number, lo = 0, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const smooth01 = (v: number): number => {
  const x = clamp(v, 0, 1);
  return x * x * (3 - 2 * x);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mod1 = (p: number, n = 1): number => ((p % n) + n) % n;
const wrapAngle = (a: number, b: number): number => mod1(b - a + Math.PI, TAU) - Math.PI;
const chaseAngle = (a: number, b: number, maxStep: number): number =>
  a + clamp(wrapAngle(a, b), -maxStep, maxStep);

const pt = (x: number, y: number, z: number): P3 => [x, y, z];
const add3 = (a: P3, b: P3): P3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: P3, s: number): P3 => [a[0] * s, a[1] * s, a[2] * s];
const mix3 = (a: P3, b: P3, t: number): P3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
];
const dot3 = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: P3, b: P3): P3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const len3 = (a: P3): number => Math.hypot(a[0], a[1], a[2]);
const norm3 = (a: P3): P3 => {
  const l = len3(a);
  return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 1, 0];
};
const bezier3 = (a: P3, b: P3, c: P3, t: number): P3 => {
  const u = 1 - t;
  return [
    u * u * a[0] + 2 * u * t * b[0] + t * t * c[0],
    u * u * a[1] + 2 * u * t * b[1] + t * t * c[1],
    u * u * a[2] + 2 * u * t * b[2] + t * t * c[2]
  ];
};

const wv = (p: P3, w: WeightSpec): WeightedVertex => ({ p, w });
const bw = (a: HeroBoneName, b: HeroBoneName, t: number): WeightSpec => {
  const u = clamp(t, 0, 1);
  if (u <= 0.001) return a;
  if (u >= 0.999) return b;
  return [
    [a, 1 - u],
    [b, u]
  ];
};
const bw3 = (
  a: HeroBoneName,
  wa: number,
  b: HeroBoneName,
  wb: number,
  c: HeroBoneName,
  wc: number
): WeightSpec => [
  [a, wa],
  [b, wb],
  [c, wc]
];

function keyCurve(keys: readonly (readonly [number, number])[], x: number): number {
  if (x <= keys[0][0]) return keys[0][1];
  for (let j = 1; j < keys.length; j++) {
    if (x <= keys[j][0]) {
      const a = keys[j - 1];
      const b = keys[j];
      return lerp(a[1], b[1], smooth01((x - a[0]) / Math.max(1e-6, b[0] - a[0])));
    }
  }
  return keys[keys.length - 1][1];
}

function evalVecCurve(
  keys: readonly (readonly [number, P3])[],
  x: number,
  out: THREE.Vector3
): THREE.Vector3 {
  const u = clamp(x, keys[0][0], keys[keys.length - 1][0]);
  for (let j = 1; j < keys.length; j++) {
    if (u <= keys[j][0]) {
      const a = keys[j - 1];
      const b = keys[j];
      const t = smooth01((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
      return out.set(
        lerp(a[1][0], b[1][0], t),
        lerp(a[1][1], b[1][1], t),
        lerp(a[1][2], b[1][2], t)
      );
    }
  }
  const last = keys[keys.length - 1][1];
  return out.set(last[0], last[1], last[2]);
}

// Pre-allocated static keyframe curve tables (strictly 0 per-frame allocations)
const CURVE_WALK_STANCE: readonly (readonly [number, number])[] = [
  [0, -12],
  [0.18, 0],
  [0.68, 0],
  [1, 22]
];
const CURVE_RUN_STANCE: readonly (readonly [number, number])[] = [
  [0, -12],
  [0.18, 0],
  [0.68, 0],
  [1, 32]
];
const CURVE_WALK_SWING: readonly (readonly [number, number])[] = [
  [0, 22],
  [0.32, 26],
  [0.72, -8],
  [1, -12]
];
const CURVE_RUN_SWING: readonly (readonly [number, number])[] = [
  [0, 34],
  [0.32, 44],
  [0.72, -8],
  [1, -12]
];
const CURVE_TURN_TWIST: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.32, -42],
  [0.68, 38],
  [1, 0]
];
const CURVE_ATTACK_CUT: readonly (readonly [number, number])[] = [
  [0, -0.25],
  [0.21, -1.0],
  [0.31, -0.08],
  [0.48, 1.0],
  [0.66, 0.84],
  [1, 0]
];
const CURVE_ATTACK_UNFOLD: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.08, 0.15],
  [0.23, 1],
  [0.58, 1],
  [0.84, 0.12],
  [1, 0]
];
const CURVE_ATTACK_LHAND: readonly (readonly [number, P3])[] = [
  [0, [0.32, 0.94, 0.15]],
  [0.22, [0.26, 1.12, 0.24]],
  [0.45, [0.42, 1.0, -0.04]],
  [1, [0.32, 0.85, 0.12]]
];
const CURVE_ATTACK_SWEEP: readonly (readonly [number, number])[] = [
  [0, -0.34],
  [4, -1.16],
  [6, -0.58],
  [11, 0.88],
  [14.5, 1.14],
  [19.5, 0.56],
  [24, -0.44]
];
const CURVE_ATTACK_ELEV: readonly (readonly [number, number])[] = [
  [0, 48],
  [4, 58],
  [6, 6],
  [8.5, 2],
  [11, 5],
  [16, 28],
  [24, 48]
];
const CURVE_ATTACK_BANK: readonly (readonly [number, number])[] = [
  [0, 16],
  [5, 38],
  [8.5, -16],
  [12, -40],
  [24, -12]
];
const CURVE_DODGE_TUCK: readonly (readonly [number, number])[] = [
  [0, 0.08],
  [0.14, 0.65],
  [0.32, 1.0],
  [0.66, 1.0],
  [0.85, 0.48],
  [1, 0.06]
];
const CURVE_DODGE_PITCH: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.1, 14],
  [0.28, 86],
  [0.5, 180],
  [0.72, 276],
  [0.88, 342],
  [1, 360]
];
const CURVE_PARRY_BURST: readonly (readonly [number, number])[] = [
  [0, -0.35],
  [0.18, -0.55],
  [0.36, 1.0],
  [0.62, 0.85],
  [1, 0]
];
const CURVE_PARRY_UNFOLD: readonly (readonly [number, number])[] = [
  [0, 0.3],
  [0.24, 1.0],
  [0.72, 1.0],
  [1, 0.28]
];
const CURVE_PARRY_RHAND: readonly (readonly [number, P3])[] = [
  [0, [-0.14, 1.0, 0.26]],
  [0.18, [-0.04, 0.98, 0.24]],
  [0.38, [-0.38, 1.16, 0.35]],
  [0.65, [-0.34, 1.13, 0.31]],
  [1, [-0.18, 1.02, 0.26]]
];
const CURVE_PARRY_LHAND: readonly (readonly [number, P3])[] = [
  [0, [0.16, 1.08, 0.29]],
  [0.36, [0.34, 1.14, 0.35]],
  [1, [0.16, 1.08, 0.29]]
];
const CURVE_HEAVY_CHARGE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.34, 1],
  [0.48, 0.14],
  [1, 0]
];
const CURVE_HEAVY_CLEAVE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.34, 0],
  [0.52, 1],
  [0.68, 0.9],
  [0.86, 0.24],
  [1, 0]
];
const CURVE_HEAVY_UNFOLD: readonly (readonly [number, number])[] = [
  [0, 0.35],
  [0.14, 1],
  [0.78, 1],
  [1, 0]
];
const CURVE_HEAVY_RHAND: readonly (readonly [number, P3])[] = [
  [0, [-0.2, 1.06, 0.22]],
  [0.34, [-0.22, 1.71, 0.17]],
  [0.52, [0.01, 1.04, 0.41]],
  [0.68, [0.0, 1.02, 0.39]],
  [1, [-0.28, 0.86, 0.16]]
];
const CURVE_HEAVY_ELEV: readonly (readonly [number, number])[] = [
  [0, 56],
  [0.34, 102],
  [0.52, -26],
  [0.68, -18],
  [1, 46]
];
const CURVE_DRINK_SIP: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.24, 0.9],
  [0.4, 1.0],
  [0.7, 1.0],
  [1, 0]
];
const CURVE_LIVE_TEA: readonly (readonly [number, number])[] = [
  [0, 0],
  [6, 0.88],
  [10, 1],
  [16, 1],
  [23, 0]
];
const CURVE_GLIDELAND_CUSHION: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.28, 0.45],
  [0.5, 1.0],
  [0.82, 0.2],
  [1, 0]
];

const colorScratch = new THREE.Color();
const colorCache = new Map<string, P3>();
function parseLinearRgb(hex: string): P3 {
  let c = colorCache.get(hex);
  if (!c) {
    colorScratch.set(hex);
    c = [colorScratch.r, colorScratch.g, colorScratch.b];
    colorCache.set(hex, c);
  }
  return c;
}

const DEFAULT_PRIMARY_RGB = parseLinearRgb(assetSpecJson.palette.cloakHoneyPrimary);
const DEFAULT_TRIM_RGB = parseLinearRgb(assetSpecJson.palette.cloakTrimCreamGold);

function createEmptyBucket(): MeshBucket {
  return { p: [], c: [], i: [], w: [], role: [], ratio: [] };
}

class OrigamiRigBuilder {
  readonly bones: THREE.Bone[] = [];
  readonly boneMap = {} as Record<HeroBoneName, THREE.Bone>;
  readonly boneIndex = {} as Record<HeroBoneName, number>;
  readonly station = {} as Record<HeroBoneName, P3>;
  readonly sockets = {} as Record<HeroSocketName, THREE.Object3D>;
  readonly body = createEmptyBucket();
  readonly trim = createEmptyBucket();
  private target: 'body' | 'trim' = 'body';
  private cloakRole: CloakTag = 0;
  rootBone!: THREE.Bone;

  addBone(name: HeroBoneName, parent: HeroBoneName | null, restPos: P3): THREE.Bone {
    const bone = new THREE.Bone();
    bone.name = `moss.hero.${name}`;
    const idx = this.bones.length;
    this.bones.push(bone);
    this.boneMap[name] = bone;
    this.boneIndex[name] = idx;
    this.station[name] = restPos;
    if (parent) {
      const rel = sub3(restPos, this.station[parent]);
      bone.position.set(rel[0], rel[1], rel[2]);
      this.boneMap[parent].add(bone);
    } else {
      bone.position.set(restPos[0], restPos[1], restPos[2]);
      this.rootBone = bone;
    }
    return bone;
  }

  addSocket(name: HeroSocketName, parentBone: HeroBoneName, restPos: P3, eulerDeg?: P3): THREE.Object3D {
    const obj = new THREE.Object3D();
    obj.name = name;
    const rel = sub3(restPos, this.station[parentBone]);
    obj.position.set(rel[0], rel[1], rel[2]);
    if (eulerDeg) {
      obj.rotation.set(eulerDeg[0] * DEG, eulerDeg[1] * DEG, eulerDeg[2] * DEG, 'YXZ');
    }
    this.boneMap[parentBone].add(obj);
    this.sockets[name] = obj;
    return obj;
  }

  useBucket(which: 'body' | 'trim'): void {
    this.target = which;
  }

  useCloakRole(role: CloakTag): void {
    this.cloakRole = role;
  }

  private pushVertex(bucket: MeshBucket, v: WeightedVertex, rgb: P3): void {
    bucket.p.push(v.p[0], v.p[1], v.p[2]);
    bucket.c.push(rgb[0], rgb[1], rgb[2]);
    bucket.role.push(this.cloakRole);
    if (this.cloakRole === 1) {
      bucket.ratio.push(
        rgb[0] / Math.max(1e-4, DEFAULT_PRIMARY_RGB[0]),
        rgb[1] / Math.max(1e-4, DEFAULT_PRIMARY_RGB[1]),
        rgb[2] / Math.max(1e-4, DEFAULT_PRIMARY_RGB[2])
      );
    } else if (this.cloakRole === 2) {
      bucket.ratio.push(
        rgb[0] / Math.max(1e-4, DEFAULT_TRIM_RGB[0]),
        rgb[1] / Math.max(1e-4, DEFAULT_TRIM_RGB[1]),
        rgb[2] / Math.max(1e-4, DEFAULT_TRIM_RGB[2])
      );
    } else {
      bucket.ratio.push(1, 1, 1);
    }

    if (typeof v.w === 'string') {
      const bi = this.boneIndex[v.w];
      bucket.i.push(bi, 0, 0, 0);
      bucket.w.push(1, 0, 0, 0);
    } else {
      let total = 0;
      for (let k = 0; k < v.w.length && k < 4; k++) total += Math.max(0, v.w[k][1]);
      const inv = total > 1e-6 ? 1 / total : 1;
      for (let k = 0; k < 4; k++) {
        const entry = v.w[k];
        if (entry && entry[1] > 0) {
          bucket.i.push(this.boneIndex[entry[0]]);
          bucket.w.push(entry[1] * inv);
        } else {
          bucket.i.push(0);
          bucket.w.push(0);
        }
      }
    }
  }

  tri(
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    hex: string,
    tint = 1,
    outwardHint?: P3
  ): void {
    const e1 = sub3(b.p, a.p);
    const e2 = sub3(c.p, a.p);
    const n = cross3(e1, e2);
    if (dot3(n, n) < 1e-11) return;

    let v1 = b;
    let v2 = c;
    if (outwardHint && dot3(n, outwardHint) < 0) {
      v1 = c;
      v2 = b;
    }

    const base = parseLinearRgb(hex);
    const rgb: P3 = [
      clamp(base[0] * tint, 0, 1.25),
      clamp(base[1] * tint, 0, 1.25),
      clamp(base[2] * tint, 0, 1.25)
    ];
    const bucket = this.target === 'trim' ? this.trim : this.body;
    this.pushVertex(bucket, a, rgb);
    this.pushVertex(bucket, v1, rgb);
    this.pushVertex(bucket, v2, rgb);
  }

  quad(
    a: WeightedVertex,
    b: WeightedVertex,
    c: WeightedVertex,
    d: WeightedVertex,
    hex: string,
    tint = 1,
    outwardHint?: P3
  ): void {
    this.tri(a, b, c, hex, tint, outwardHint);
    this.tri(a, c, d, hex, tint, outwardHint);
  }

  loftTube(
    rows: readonly {
      c: P3;
      rx: number;
      rz: number;
      w: WeightSpec;
      yaw?: number;
      weightAtPos?: (pos: P3) => WeightSpec;
    }[],
    segments: number,
    palette: readonly string[],
    options?: {
      capStart?: boolean;
      capEnd?: boolean;
      upRef?: P3;
      phaseOffset?: number;
      flatBottomY?: number;
    }
  ): void {
    if (rows.length < 2) return;
    const capStart = options?.capStart ?? true;
    const capEnd = options?.capEnd ?? true;
    const phase = options?.phaseOffset ?? 0.5;
    const upRef = options?.upRef ?? [0, 0, 1];

    const rings: WeightedVertex[][] = [];
    const axes: P3[] = [];

    for (let j = 0; j < rows.length; j++) {
      const prev = rows[Math.max(0, j - 1)].c;
      const next = rows[Math.min(rows.length - 1, j + 1)].c;
      let axis = norm3(sub3(next, prev));
      if (len3(sub3(next, prev)) < 1e-6) axis = [0, 1, 0];
      axes.push(axis);

      let u = cross3(upRef, axis);
      if (len3(u) < 1e-4) u = cross3([1, 0, 0], axis);
      u = norm3(u);
      const v = norm3(cross3(axis, u));

      const row = rows[j];
      const rot = row.yaw ?? 0;
      const ring: WeightedVertex[] = [];
      for (let i = 0; i < segments; i++) {
        const ang = ((i + phase) * TAU) / segments + rot;
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        const offset = add3(mul3(u, row.rx * ca), mul3(v, row.rz * sa));
        const rawPos = add3(row.c, offset);
        const pos: P3 =
          options?.flatBottomY !== undefined && rawPos[1] < options.flatBottomY
            ? [rawPos[0], options.flatBottomY, rawPos[2]]
            : rawPos;
        const vw = row.weightAtPos ? row.weightAtPos(pos) : row.w;
        ring.push(wv(pos, vw));
      }
      rings.push(ring);
    }

    for (let j = 0; j < rows.length - 1; j++) {
      const midCenter = mix3(rows[j].c, rows[j + 1].c, 0.5);
      for (let i = 0; i < segments; i++) {
        const m = (i + 1) % segments;
        const a = rings[j][i];
        const b = rings[j][m];
        const c = rings[j + 1][m];
        const d = rings[j + 1][i];
        const quadMid = mul3(add3(add3(a.p, b.p), add3(c.p, d.p)), 0.25);
        const outward = sub3(quadMid, midCenter);
        const col = palette[(i * 3 + j * 5) % palette.length];
        const tint = 0.96 + ((i + j * 2) % 4) * 0.024;
        this.quad(a, b, c, d, col, tint, outward);
      }
    }

    if (capStart) {
      const c0 = wv(rows[0].c, rows[0].w);
      const nStart = mul3(axes[0], -1);
      for (let i = 0; i < segments; i++) {
        const m = (i + 1) % segments;
        this.tri(c0, rings[0][m], rings[0][i], palette[0], 0.86, nStart);
      }
    }

    if (capEnd) {
      const last = rows.length - 1;
      const c1 = wv(rows[last].c, rows[last].w);
      const nEnd = axes[last];
      for (let i = 0; i < segments; i++) {
        const m = (i + 1) % segments;
        this.tri(c1, rings[last][i], rings[last][m], palette[0], 1.05, nEnd);
      }
    }
  }

  /**
   * Closed watertight tubular ring following a 3D loop of centers (0 boundary edges, 0 non-manifold edges).
   */
  closedLoopTube(
    centers: readonly { c: P3; r: number; w: WeightSpec }[],
    tubeSegs: number,
    palette: readonly string[]
  ): void {
    const n = centers.length;
    if (n < 3) return;
    const rings: WeightedVertex[][] = [];

    for (let j = 0; j < n; j++) {
      const prev = centers[(j - 1 + n) % n].c;
      const next = centers[(j + 1) % n].c;
      const tangent = norm3(sub3(next, prev));
      let u = cross3([0, 0, 1], tangent);
      if (len3(u) < 1e-4) u = cross3([0, 1, 0], tangent);
      u = norm3(u);
      const v = norm3(cross3(tangent, u));

      const item = centers[j];
      const ring: WeightedVertex[] = [];
      for (let i = 0; i < tubeSegs; i++) {
        const ang = ((i + 0.5) * TAU) / tubeSegs;
        const offset = add3(mul3(u, item.r * Math.cos(ang)), mul3(v, item.r * Math.sin(ang)));
        ring.push(wv(add3(item.c, offset), item.w));
      }
      rings.push(ring);
    }

    for (let j = 0; j < n; j++) {
      const nj = (j + 1) % n;
      const midC = mix3(centers[j].c, centers[nj].c, 0.5);
      for (let i = 0; i < tubeSegs; i++) {
        const ni = (i + 1) % tubeSegs;
        const a = rings[j][i];
        const b = rings[j][ni];
        const c = rings[nj][ni];
        const d = rings[nj][i];
        const qMid = mul3(add3(add3(a.p, b.p), add3(c.p, d.p)), 0.25);
        this.quad(a, b, c, d, palette[(i + j) % palette.length], 1.0, sub3(qMid, midC));
      }
    }
  }

  ellipsoid(
    center: P3,
    rx: number,
    ry: number,
    rz: number,
    weight: WeightSpec,
    palette: readonly string[],
    lonSegs = 10,
    latBands = 5
  ): void {
    const southPole = wv([center[0], center[1] - ry, center[2]], weight);
    const northPole = wv([center[0], center[1] + ry, center[2]], weight);
    const rings: WeightedVertex[][] = [];

    for (let j = 1; j < latBands; j++) {
      const phi = -Math.PI * 0.5 + (j * Math.PI) / latBands;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const ring: WeightedVertex[] = [];
      for (let i = 0; i < lonSegs; i++) {
        const th = ((i + 0.5) * TAU) / lonSegs;
        ring.push(
          wv(
            [center[0] + rx * cp * Math.sin(th), center[1] + ry * sp, center[2] + rz * cp * Math.cos(th)],
            weight
          )
        );
      }
      rings.push(ring);
    }

    for (let i = 0; i < lonSegs; i++) {
      const m = (i + 1) % lonSegs;
      const midS = mul3(add3(add3(southPole.p, rings[0][i].p), rings[0][m].p), 1 / 3);
      this.tri(southPole, rings[0][m], rings[0][i], palette[i % palette.length], 0.9, sub3(midS, center));

      const topRing = rings[rings.length - 1];
      const midN = mul3(add3(add3(northPole.p, topRing[i].p), topRing[m].p), 1 / 3);
      this.tri(northPole, topRing[i], topRing[m], palette[(i + 1) % palette.length], 1.05, sub3(midN, center));
    }

    for (let j = 0; j < rings.length - 1; j++) {
      for (let i = 0; i < lonSegs; i++) {
        const m = (i + 1) % lonSegs;
        const a = rings[j][i];
        const b = rings[j][m];
        const c = rings[j + 1][m];
        const d = rings[j + 1][i];
        const qMid = mul3(add3(add3(a.p, b.p), add3(c.p, d.p)), 0.25);
        this.quad(
          a,
          b,
          c,
          d,
          palette[(i * 2 + j * 3) % palette.length],
          0.95 + ((i + j) % 3) * 0.03,
          sub3(qMid, center)
        );
      }
    }
  }

  closedPlate(
    frontLoop: readonly WeightedVertex[],
    thicknessOffset: P3,
    frontHex: string,
    backHex: string,
    rimHex: string,
    frontApex?: WeightedVertex
  ): void {
    const n = frontLoop.length;
    if (n < 3) return;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const v of frontLoop) {
      cx += v.p[0];
      cy += v.p[1];
      cz += v.p[2];
    }
    const frontCenter: P3 = [cx / n, cy / n, cz / n];
    const backLoop = frontLoop.map((v) => wv(add3(v.p, thicknessOffset), v.w));
    const backCenter = add3(frontCenter, thicknessOffset);
    const volumeMid = mix3(frontCenter, backCenter, 0.5);
    const frontNormal = norm3(mul3(thicknessOffset, -1));
    const backNormal = norm3(thicknessOffset);

    const fHub = frontApex ?? wv(frontCenter, frontLoop[0].w);
    const bHub = wv(backCenter, backLoop[0].w);

    for (let i = 0; i < n; i++) {
      const m = (i + 1) % n;
      const tint = 0.96 + (i % 3) * 0.03;
      this.tri(fHub, frontLoop[i], frontLoop[m], frontHex, tint, frontNormal);
      this.tri(bHub, backLoop[m], backLoop[i], backHex, tint * 0.94, backNormal);

      const edgeMid = mul3(
        add3(add3(frontLoop[i].p, frontLoop[m].p), add3(backLoop[m].p, backLoop[i].p)),
        0.25
      );
      const edgeOut = sub3(edgeMid, volumeMid);
      this.quad(frontLoop[i], frontLoop[m], backLoop[m], backLoop[i], rimHex, 0.98, edgeOut);
    }
  }

  foldedLeaf3D(
    a: P3,
    b: P3,
    c: P3,
    sideAxis: P3,
    halfWidth: number,
    ridgeOffset: P3,
    thickness: number,
    palette: readonly [string, string, string],
    weightAt: (u: number) => WeightSpec,
    tipRatio = 0.06
  ): void {
    const us = [0, 0.25, 0.58, 1.0];
    const ws = [0.3, 0.92, 0.88, tipRatio];
    const normalDir = norm3(ridgeOffset);
    const backShift = mul3(normalDir, -thickness);

    const topRows: [WeightedVertex, WeightedVertex, WeightedVertex][] = [];
    const botRows: [WeightedVertex, WeightedVertex, WeightedVertex][] = [];

    for (let k = 0; k < us.length; k++) {
      const u = us[k];
      const base = bezier3(a, b, c, u);
      const w = weightAt(u);
      const hw = Math.max(0.0025, halfWidth * ws[k]);
      const crest = add3(base, mul3(ridgeOffset, (0.35 + 0.65 * Math.sin(Math.PI * u)) * ws[k]));
      const left = add3(base, mul3(sideAxis, -hw));
      const right = add3(base, mul3(sideAxis, hw));

      topRows.push([wv(left, w), wv(crest, w), wv(right, w)]);
      botRows.push([
        wv(add3(left, backShift), w),
        wv(add3(mix3(base, crest, 0.35), backShift), w),
        wv(add3(right, backShift), w)
      ]);
    }

    for (let k = 0; k < us.length - 1; k++) {
      const t0 = topRows[k];
      const t1 = topRows[k + 1];
      const b0 = botRows[k];
      const b1 = botRows[k + 1];

      this.quad(t0[0], t1[0], t1[1], t0[1], palette[0], 0.97 + k * 0.015, normalDir);
      this.quad(t0[1], t1[1], t1[2], t0[2], palette[1], 1.02 + k * 0.012, normalDir);

      const downDir = mul3(normalDir, -1);
      this.quad(b0[0], b0[1], b1[1], b1[0], palette[2], 0.9, downDir);
      this.quad(b0[1], b0[2], b1[2], b1[1], palette[2], 0.92, downDir);

      this.quad(t0[0], b0[0], b1[0], t1[0], palette[1], 0.95, mul3(sideAxis, -1));
      this.quad(t0[2], t1[2], b1[2], b0[2], palette[1], 0.95, sideAxis);
    }

    const rootOut = norm3(sub3(a, b));
    this.quad(topRows[0][0], topRows[0][1], botRows[0][1], botRows[0][0], palette[2], 0.88, rootOut);
    this.quad(topRows[0][1], topRows[0][2], botRows[0][2], botRows[0][1], palette[2], 0.88, rootOut);

    const last = us.length - 1;
    const tipOut = norm3(sub3(c, b));
    this.quad(topRows[last][0], botRows[last][0], botRows[last][1], topRows[last][1], palette[1], 1.0, tipOut);
    this.quad(topRows[last][1], botRows[last][1], botRows[last][2], topRows[last][2], palette[1], 1.0, tipOut);
  }
}

function createPaperMaterial(
  name: string,
  cacheKey: string,
  roughness: number,
  uTelegraph: { value: number },
  uHitFlash: { value: number }
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    side: THREE.FrontSide,
    flatShading: true,
    roughness,
    metalness: 0.01
  });
  mat.name = name;
  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTelegraph = uTelegraph;
    shader.uniforms.uHitFlash = uHitFlash;
    shader.vertexShader =
      'varying vec3 vPaperLocalPos;\nvarying vec3 vPaperWorldNorm;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPaperLocalPos = position;\nvPaperWorldNorm = normalize(mat3(modelMatrix) * objectNormal);'
      );
    shader.fragmentShader =
      'varying vec3 vPaperLocalPos;\nvarying vec3 vPaperWorldNorm;\nuniform float uTelegraph;\nuniform float uHitFlash;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float grain = fract(sin(dot(floor(vPaperLocalPos * 150.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453);
        outgoingLight *= (0.982 + 0.036 * grain);
        if (uTelegraph > 0.0005) {
          float rim = clamp(1.0 - abs(vPaperWorldNorm.z) * 0.6 + max(0.0, vPaperWorldNorm.y) * 0.4, 0.2, 1.0);
          vec3 teleEdge = vec3(0.98, 0.36, 0.08);
          outgoingLight = mix(outgoingLight, outgoingLight * vec3(1.12, 0.72, 0.46) + teleEdge * (0.22 + 0.34 * rim), clamp(uTelegraph, 0.0, 1.0) * 0.76);
        }
        if (uHitFlash > 0.0005) {
          float edgeKeep = clamp(abs(vPaperWorldNorm.z) * 0.55 + 0.45, 0.45, 1.0);
          vec3 flashPaper = mix(vec3(0.76, 0.84, 0.86), vec3(0.99, 0.97, 0.93), edgeKeep);
          outgoingLight = mix(outgoingLight, flashPaper * 0.78 + outgoingLight * 0.32, clamp(uHitFlash, 0.0, 1.0) * 0.82);
        }
        #include <opaque_fragment>
        `
      );
  };
  return mat;
}

function buildSkinnedGeometry(bucket: MeshBucket): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(bucket.p, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(bucket.c, 3));
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bucket.i, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bucket.w, 4));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

function authorHeroSculpture(): {
  builder: OrigamiRigBuilder;
  sproutStartBodyVertex: number;
} {
  const P = assetSpecJson.palette;
  const b = new OrigamiRigBuilder();

  // 1. Skeleton hierarchy (29 bones)
  b.addBone('ground', null, pt(0, 0, 0));
  b.addBone('roll', 'ground', pt(0, 0.88, 0));
  b.addBone('hips', 'roll', pt(0, 0.76, 0));
  b.addBone('tunicSkirt', 'hips', pt(0, 0.73, 0.045));
  b.addBone('spine', 'hips', pt(0, 0.9, 0.002));
  b.addBone('chest', 'spine', pt(0, 1.18, 0.008));
  b.addBone('head', 'chest', pt(0, 1.42, 0.022));
  b.addBone('headSprout', 'head', pt(0, 1.964, 0.012));

  b.addBone('capeShoulder', 'chest', pt(0, 1.305, -0.072));
  b.addBone('capeMid', 'capeShoulder', pt(0, 1.02, -0.185));
  b.addBone('capeTip', 'capeMid', pt(0, 0.7, -0.305));
  b.addBone('capeL', 'capeMid', pt(0.225, 0.85, -0.2));
  b.addBone('capeR', 'capeMid', pt(-0.225, 0.85, -0.2));
  // [P1-2] Front lapels positioned cleanly forward (Z >= 0.195 rig / >= 0.188m world)
  b.addBone('lapelL', 'chest', pt(0.178, 1.255, 0.198));
  b.addBone('lapelR', 'chest', pt(-0.178, 1.255, 0.198));

  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    b.addBone(`thigh${s}`, 'hips', pt(t * 0.132, 0.755, 0));
    b.addBone(`shin${s}`, `thigh${s}`, pt(t * 0.145, 0.435, 0.018));
    b.addBone(`boot${s}`, `shin${s}`, pt(t * 0.15, 0.13, 0.004));
    b.addBone(`arm${s}`, 'chest', pt(t * 0.202, 1.272, 0.01));
    b.addBone(`elbow${s}`, `arm${s}`, pt(t * 0.276, 1.05, 0.024));
    b.addBone(`hand${s}`, `elbow${s}`, pt(t * 0.316, 0.836, 0.092));
  }

  // [P0-1] 50/50 balanced foldRest (z=+0.620 -> ~0.488m folded proximal blade) while tipRest stays 1.498 (1.1814m unfolded!)
  const hiltRest = pt(-0.334, 0.792, 0.13);
  const foldRest = add3(hiltRest, pt(0.018, 0.009, 0.62));
  const tipRest = add3(hiltRest, pt(0.058, 0.018, 1.498));
  b.addBone('blade', 'handR', hiltRest);
  b.addBone('bladeLeaf', 'blade', foldRest);

  // 2. [P1-2] Slimmed Upper Teal Tunic Torso (rx=0.208, rz=0.140 at chest so it never pierces cape/collar)
  b.useBucket('body');
  b.useCloakRole(0);
  b.loftTube(
    [
      { c: pt(0, 0.72, 0), rx: 0.214, rz: 0.15, w: 'hips' },
      { c: pt(0, 0.88, 0.002), rx: 0.198, rz: 0.148, w: 'spine' },
      { c: pt(0, 1.08, 0.006), rx: 0.188, rz: 0.136, w: bw('spine', 'chest', 0.45) },
      { c: pt(0, 1.235, 0.016), rx: 0.184, rz: 0.122, w: 'chest' },
      { c: pt(0, 1.34, 0.02), rx: 0.102, rz: 0.092, w: 'chest' }
    ],
    10,
    [P.tunicTealPrimary, '#36848F', P.tunicTealDark, '#3D8D97']
  );

  b.loftTube(
    [
      { c: pt(0, 1.335, 0.016), rx: 0.08, rz: 0.076, w: 'chest' },
      { c: pt(0, 1.47, 0.024), rx: 0.084, rz: 0.08, w: bw('chest', 'head', 0.65) }
    ],
    8,
    [P.skinShadePeach, P.skinWarmPeach]
  );

  // 3. Lower Split Teal Skirt & Cream-White Pleated Front Tabard (米白前摆)
  b.closedPlate(
    [
      wv(pt(-0.108, 0.765, 0.156), 'hips'),
      wv(pt(0.108, 0.765, 0.156), 'hips'),
      wv(pt(0.152, 0.515, 0.194), bw('tunicSkirt', 'thighL', 0.28)),
      wv(pt(0.0, 0.5, 0.206), 'tunicSkirt'),
      wv(pt(-0.152, 0.515, 0.194), bw('tunicSkirt', 'thighR', 0.28))
    ],
    pt(0, 0, -0.024),
    P.tabardCream,
    P.tabardShade,
    P.paperCutWhite,
    wv(pt(0, 0.635, 0.188), 'tunicSkirt')
  );

  // [P1-3] Split bottom chevron trim into Left & Right independent convex 4-gon closedPlates (nonManifoldEdges === 0!)
  b.useBucket('trim');
  b.closedPlate(
    [
      wv(pt(-0.148, 0.532, 0.196), bw('tunicSkirt', 'thighR', 0.28)),
      wv(pt(-0.002, 0.518, 0.208), 'tunicSkirt'),
      wv(pt(-0.002, 0.498, 0.207), 'tunicSkirt'),
      wv(pt(-0.152, 0.514, 0.195), bw('tunicSkirt', 'thighR', 0.28))
    ],
    pt(0, 0, -0.012),
    P.paperCutWhite,
    P.tabardCream,
    P.paperCutWhite
  );
  b.closedPlate(
    [
      wv(pt(0.002, 0.518, 0.208), 'tunicSkirt'),
      wv(pt(0.148, 0.532, 0.196), bw('tunicSkirt', 'thighL', 0.28)),
      wv(pt(0.152, 0.514, 0.195), bw('tunicSkirt', 'thighL', 0.28)),
      wv(pt(0.002, 0.498, 0.207), 'tunicSkirt')
    ],
    pt(0, 0, -0.012),
    P.paperCutWhite,
    P.tabardCream,
    P.paperCutWhite
  );
  b.useBucket('body');

  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    const th: HeroBoneName = `thigh${s}`;
    b.closedPlate(
      [
        wv(pt(t * 0.095, 0.76, 0.148), 'hips'),
        wv(pt(t * 0.226, 0.75, 0.045), 'hips'),
        wv(pt(t * 0.264, 0.535, 0.055), bw('hips', th, 0.42)),
        wv(pt(t * 0.142, 0.525, 0.178), bw('tunicSkirt', th, 0.35))
      ],
      pt(-t * 0.018, 0, -0.018),
      P.tunicTealPrimary,
      P.tunicTealDark,
      '#3F909A'
    );
    b.closedPlate(
      [
        wv(pt(t * 0.224, 0.75, 0.042), 'hips'),
        wv(pt(t * 0.06, 0.75, -0.148), 'hips'),
        wv(pt(t * 0.08, 0.545, -0.178), bw('hips', th, 0.32)),
        wv(pt(t * 0.26, 0.54, 0.048), bw('hips', th, 0.38))
      ],
      pt(-t * 0.014, 0, 0.018),
      '#2B6E78',
      P.tunicTealDark,
      P.tunicTealPrimary
    );
  }

  // 4. Dark Leather Waist Belt & Faceted Octagonal Gold Buckle
  b.loftTube(
    [
      { c: pt(0, 0.742, 0.004), rx: 0.226, rz: 0.162, w: 'hips' },
      { c: pt(0, 0.822, 0.004), rx: 0.222, rz: 0.16, w: 'hips' }
    ],
    12,
    [P.beltLeather, '#7A5648', '#593D33']
  );

  const buckleCx = 0;
  const buckleCy = 0.783;
  const buckleZ = 0.178;
  const octOuter: WeightedVertex[] = [];
  const octInner: WeightedVertex[] = [];
  for (let i = 0; i < 8; i++) {
    const ang = ((i + 0.5) * TAU) / 8;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    octOuter.push(wv(pt(buckleCx + 0.064 * sa, buckleCy + 0.062 * ca, buckleZ), 'hips'));
    octInner.push(wv(pt(buckleCx + 0.032 * sa, buckleCy + 0.031 * ca, buckleZ + 0.007), 'hips'));
  }
  b.closedPlate(octOuter, pt(0, 0, -0.022), P.buckleGold, '#B88128', '#F9D984');
  b.closedPlate(octInner, pt(0, 0, -0.01), '#4D332B', '#3C2721', '#7A5648');

  // [P0-1] Left Outer-Hip Origami Sheath / Courier Pouch aligned with pt(0.245, 0.82, -0.04)
  b.loftTube(
    [
      { c: pt(0.238, 0.748, -0.046), rx: 0.048, rz: 0.044, w: 'hips' },
      { c: pt(0.252, 0.865, -0.035), rx: 0.054, rz: 0.048, w: 'hips' }
    ],
    7,
    ['#7C523C', '#674331', '#8E6047']
  );

  // 5. Legs & Deep Purple-Brown Folded-Cuff Short Boots
  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    const th: HeroBoneName = `thigh${s}`;
    const sh: HeroBoneName = `shin${s}`;
    const bt: HeroBoneName = `boot${s}`;

    b.loftTube(
      [
        { c: pt(t * 0.132, 0.77, 0), rx: 0.098, rz: 0.1, w: th },
        { c: pt(t * 0.138, 0.6, 0.008), rx: 0.088, rz: 0.086, w: th },
        { c: pt(t * 0.145, 0.438, 0.018), rx: 0.082, rz: 0.078, w: bw(th, sh, 0.5) },
        { c: pt(t * 0.149, 0.275, 0.012), rx: 0.072, rz: 0.069, w: sh }
      ],
      8,
      [P.trouserPlumBrown, '#64484F', '#4A343A']
    );

    b.loftTube(
      [
        { c: pt(t * 0.149, 0.225, 0.012), rx: 0.098, rz: 0.092, w: sh },
        { c: pt(t * 0.149, 0.278, 0.015), rx: 0.104, rz: 0.097, w: sh },
        { c: pt(t * 0.149, 0.322, 0.016), rx: 0.091, rz: 0.086, w: sh }
      ],
      8,
      [P.bootCuffPlum, '#7B5960', '#583E44']
    );

    b.loftTube(
      [
        { c: pt(t * 0.15, 0.115, 0.012), rx: 0.082, rz: 0.086, w: bt },
        { c: pt(t * 0.15, 0.238, 0.011), rx: 0.084, rz: 0.082, w: bw(bt, sh, 0.65) }
      ],
      8,
      [P.bootBodyPlum, '#684A51', '#4D363B']
    );

    b.loftTube(
      [
        { c: pt(t * 0.15, 0.0, 0.052), rx: 0.092, rz: 0.152, w: bt },
        { c: pt(t * 0.15, 0.026, 0.054), rx: 0.095, rz: 0.156, w: bt }
      ],
      8,
      [P.bootSoleDark, '#483136']
    );
    b.loftTube(
      [
        { c: pt(t * 0.15, 0.025, 0.054), rx: 0.094, rz: 0.154, w: bt },
        { c: pt(t * 0.15, 0.078, 0.048), rx: 0.091, rz: 0.142, w: bt },
        { c: pt(t * 0.15, 0.132, 0.014), rx: 0.078, rz: 0.092, w: bt }
      ],
      8,
      [P.bootBodyPlum, '#6A4C53', '#51393E']
    );
  }

  // 6. [P1-2] Compact Shoulder-Root Sleeves + Cream-White Cuffs + Deep-Brown Bracers + Hands
  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    const up: HeroBoneName = `arm${s}`;
    const lo: HeroBoneName = `elbow${s}`;
    const hd: HeroBoneName = `hand${s}`;

    b.loftTube(
      [
        { c: pt(t * 0.194, 1.262, 0.01), rx: 0.07, rz: 0.07, w: up },
        { c: pt(t * 0.242, 1.158, 0.017), rx: 0.079, rz: 0.077, w: up },
        { c: pt(t * 0.275, 1.05, 0.024), rx: 0.076, rz: 0.074, w: bw(up, lo, 0.55) }
      ],
      8,
      [P.tunicTealPrimary, '#398893', P.tunicTealDark]
    );

    b.loftTube(
      [
        { c: pt(t * 0.275, 1.054, 0.024), rx: 0.078, rz: 0.076, w: lo },
        { c: pt(t * 0.29, 0.988, 0.046), rx: 0.091, rz: 0.088, w: lo },
        { c: pt(t * 0.295, 0.966, 0.053), rx: 0.073, rz: 0.071, w: lo }
      ],
      8,
      [P.cuffCream, '#E7D8BC', P.paperCutWhite]
    );

    b.useBucket('trim');
    b.loftTube(
      [
        { c: pt(t * 0.29, 0.992, 0.045), rx: 0.093, rz: 0.09, w: lo },
        { c: pt(t * 0.294, 0.974, 0.051), rx: 0.092, rz: 0.089, w: lo }
      ],
      8,
      [P.paperCutWhite]
    );
    b.useBucket('body');

    b.loftTube(
      [
        { c: pt(t * 0.293, 0.972, 0.051), rx: 0.063, rz: 0.062, w: lo },
        { c: pt(t * 0.306, 0.896, 0.075), rx: 0.057, rz: 0.056, w: lo },
        { c: pt(t * 0.315, 0.84, 0.091), rx: 0.048, rz: 0.046, w: bw(lo, hd, 0.35) }
      ],
      8,
      [P.bracerDeepBrown, '#6D4D49', P.bracerDark]
    );

    b.ellipsoid(
      pt(t * 0.324, 0.804, 0.116),
      0.049,
      0.064,
      0.048,
      hd,
      [P.skinWarmPeach, P.skinShadePeach, '#F7D2B0'],
      8,
      4
    );
    b.ellipsoid(
      pt(t * 0.294, 0.818, 0.151),
      0.023,
      0.036,
      0.022,
      hd,
      [P.skinWarmPeach, P.skinShadePeach],
      6,
      3
    );
  }

  // 7. [P1-2] Expanded Honey-Gold Short Cape (shoulder rx=0.278, rz=0.184), Collar Yoke (rx=0.302..0.316, rz=0.206..0.216) & Forward Lapels
  const capeSegs = 14;
  const capeRows = [0, 0.26, 0.58, 1.0];
  const capeOuterPal = [P.cloakHoneyPrimary, P.cloakHoneyLight, P.cloakHoneyShadow, '#EAA94A', '#DC9C3D'];
  const capeInnerPal = [P.cloakInnerAmber, '#956020', '#B3782D'];

  const sampleCapePoint = (i: number, u: number, innerOffset: number): WeightedVertex => {
    const deg = -114 + (228 * i) / capeSegs;
    const th = deg * DEG;
    const si = Math.sin(th);
    const co = Math.cos(th);
    const g = Math.abs(si);
    const pleat = Math.cos(i * Math.PI);
    const hemWave = 0.024 * Math.cos(i * 1.55) + 0.014 * pleat;
    const radScale = 1 + 0.044 * u * pleat;

    const rx = (0.278 + 0.185 * u - innerOffset) * radScale;
    const rz = (0.184 + 0.24 * u - innerOffset) * radScale;
    const x = si * rx;
    const y = 1.324 - u * (0.695 - 0.11 * g) + hemWave * u * u + innerOffset * 0.22;
    const z = -co * rz - 0.072 * u + innerOffset * co * 0.35;

    const sideBone: HeroBoneName = g > 0.52 ? (si < 0 ? 'capeR' : 'capeL') : 'capeTip';
    const armBone: HeroBoneName = si < 0 ? 'armR' : 'armL';
    const armBlend = (1 - smooth01(u / 0.48)) * 0.28 * smooth01((g - 0.45) / 0.45);

    let weight: WeightSpec;
    if (u <= 0.42) {
      const tMid = u / 0.42;
      weight =
        armBlend > 0.01
          ? bw3('capeShoulder', (1 - tMid) * (1 - armBlend), 'capeMid', tMid * (1 - armBlend), armBone, armBlend)
          : bw('capeShoulder', 'capeMid', tMid);
    } else {
      weight = bw('capeMid', sideBone, clamp((u - 0.42) / 0.52, 0, 1));
    }
    return wv(pt(x, y, z), weight);
  };

  const outerGrid: WeightedVertex[][] = [];
  const innerGrid: WeightedVertex[][] = [];
  for (let j = 0; j < capeRows.length; j++) {
    const oRow: WeightedVertex[] = [];
    const iRow: WeightedVertex[] = [];
    for (let i = 0; i <= capeSegs; i++) {
      oRow.push(sampleCapePoint(i, capeRows[j], 0));
      iRow.push(sampleCapePoint(i, capeRows[j], 0.018));
    }
    outerGrid.push(oRow);
    innerGrid.push(iRow);
  }

  b.useCloakRole(1);
  const capeCenterRef = pt(0, 1.0, 0.02);
  for (let j = 0; j < capeRows.length - 1; j++) {
    for (let i = 0; i < capeSegs; i++) {
      const oa = outerGrid[j][i];
      const ob = outerGrid[j][i + 1];
      const oc = outerGrid[j + 1][i + 1];
      const od = outerGrid[j + 1][i];
      const qMid = mul3(add3(add3(oa.p, ob.p), add3(oc.p, od.p)), 0.25);
      b.quad(
        oa,
        ob,
        oc,
        od,
        capeOuterPal[(i + j * 2) % capeOuterPal.length],
        0.97 + (i % 2) * 0.04,
        sub3(qMid, capeCenterRef)
      );

      const ia = innerGrid[j][i];
      const ib = innerGrid[j][i + 1];
      const ic = innerGrid[j + 1][i + 1];
      const id = innerGrid[j + 1][i];
      const iMid = mul3(add3(add3(ia.p, ib.p), add3(ic.p, id.p)), 0.25);
      b.quad(ia, id, ic, ib, capeInnerPal[(i + j) % capeInnerPal.length], 0.94, sub3(capeCenterRef, iMid));
    }
  }

  b.useCloakRole(2);
  const lastRow = capeRows.length - 1;
  for (let i = 0; i < capeSegs; i++) {
    const bMid = mul3(
      add3(
        add3(outerGrid[lastRow][i].p, outerGrid[lastRow][i + 1].p),
        add3(innerGrid[lastRow][i + 1].p, innerGrid[lastRow][i].p)
      ),
      0.25
    );
    const bInside = mul3(
      add3(
        add3(outerGrid[lastRow - 1][i].p, outerGrid[lastRow - 1][i + 1].p),
        add3(innerGrid[lastRow - 1][i + 1].p, innerGrid[lastRow - 1][i].p)
      ),
      0.25
    );
    b.quad(
      outerGrid[lastRow][i],
      outerGrid[lastRow][i + 1],
      innerGrid[lastRow][i + 1],
      innerGrid[lastRow][i],
      P.cloakTrimCreamGold,
      1.0,
      sub3(bMid, bInside)
    );

    const tMid = mul3(
      add3(
        add3(outerGrid[0][i].p, outerGrid[0][i + 1].p),
        add3(innerGrid[0][i + 1].p, innerGrid[0][i].p)
      ),
      0.25
    );
    const tInside = mul3(
      add3(
        add3(outerGrid[1][i].p, outerGrid[1][i + 1].p),
        add3(innerGrid[1][i + 1].p, innerGrid[1][i].p)
      ),
      0.25
    );
    b.quad(
      outerGrid[0][i],
      innerGrid[0][i],
      innerGrid[0][i + 1],
      outerGrid[0][i + 1],
      P.cloakHoneyLight,
      1.0,
      sub3(tMid, tInside)
    );
  }
  for (let j = 0; j < lastRow; j++) {
    const rMid = mul3(
      add3(
        add3(outerGrid[j][0].p, outerGrid[j + 1][0].p),
        add3(innerGrid[j + 1][0].p, innerGrid[j][0].p)
      ),
      0.25
    );
    const rInside = mul3(
      add3(
        add3(outerGrid[j][1].p, outerGrid[j + 1][1].p),
        add3(innerGrid[j + 1][1].p, innerGrid[j][1].p)
      ),
      0.25
    );
    b.quad(
      outerGrid[j][0],
      outerGrid[j + 1][0],
      innerGrid[j + 1][0],
      innerGrid[j][0],
      P.cloakTrimCreamGold,
      0.98,
      sub3(rMid, rInside)
    );

    const lMid = mul3(
      add3(
        add3(outerGrid[j][capeSegs].p, outerGrid[j + 1][capeSegs].p),
        add3(innerGrid[j + 1][capeSegs].p, innerGrid[j][capeSegs].p)
      ),
      0.25
    );
    const lInside = mul3(
      add3(
        add3(outerGrid[j][capeSegs - 1].p, outerGrid[j + 1][capeSegs - 1].p),
        add3(innerGrid[j + 1][capeSegs - 1].p, innerGrid[j][capeSegs - 1].p)
      ),
      0.25
    );
    b.quad(
      outerGrid[j][capeSegs],
      innerGrid[j][capeSegs],
      innerGrid[j + 1][capeSegs],
      outerGrid[j + 1][capeSegs],
      P.cloakTrimCreamGold,
      0.98,
      sub3(lMid, lInside)
    );
  }

  // [P1-2] Expanded Honey-Gold Collar Yoke with ~0.28 armL/R shoulder weight blending
  const collarWeightAt = (pos: P3): WeightSpec => {
    const ax = Math.abs(pos[0]);
    const armW = 0.28 * smooth01((ax - 0.11) / 0.17);
    if (armW <= 0.01) return 'chest';
    return bw('chest', pos[0] >= 0 ? 'armL' : 'armR', armW);
  };

  b.useCloakRole(1);
  b.loftTube(
    [
      { c: pt(0, 1.198, 0.012), rx: 0.302, rz: 0.206, w: 'chest', weightAtPos: collarWeightAt },
      { c: pt(0, 1.268, 0.016), rx: 0.316, rz: 0.216, w: 'chest', weightAtPos: collarWeightAt },
      { c: pt(0, 1.348, 0.02), rx: 0.184, rz: 0.148, w: 'chest' }
    ],
    12,
    [P.cloakHoneyPrimary, P.cloakHoneyLight, '#D6973A']
  );

  // [P1-2] Front Lapels at Z = 0.242..0.248 rig (= 0.191..0.195m world >= 0.188m)
  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    const lap: HeroBoneName = `lapel${s}`;
    const arm: HeroBoneName = `arm${s}`;
    b.useCloakRole(1);
    b.foldedLeaf3D(
      pt(t * 0.088, 1.288, 0.244),
      pt(t * 0.228, 1.115, 0.248),
      pt(t * 0.258, 0.925, 0.24),
      pt(0.76, 0.15, -t * 0.32),
      0.072,
      pt(t * 0.022, 0.006, 0.03),
      0.018,
      [P.cloakHoneyLight, P.cloakHoneyPrimary, P.cloakInnerAmber],
      (u) => bw3('chest', (1 - u) * 0.78, lap, u * 0.82 + 0.06, arm, 0.16),
      0.34
    );

    b.useBucket('trim');
    b.useCloakRole(0);
    b.ellipsoid(pt(t * 0.162, 1.272, 0.206), 0.013, 0.013, 0.01, collarWeightAt(pt(t * 0.162, 1.272, 0.206)), [P.paperCutWhite], 5, 3);
    b.ellipsoid(pt(t * 0.218, 1.255, 0.178), 0.013, 0.013, 0.01, collarWeightAt(pt(t * 0.218, 1.255, 0.178)), [P.paperCutWhite], 5, 3);
    b.useBucket('body');
  }

  // Central Round Gold Clasp Medallion forward of expanded collar
  b.useCloakRole(2);
  b.loftTube(
    [
      { c: pt(0, 1.255, 0.222), rx: 0.045, rz: 0.045, w: 'chest' },
      { c: pt(0, 1.255, 0.244), rx: 0.039, rz: 0.039, w: 'chest' }
    ],
    8,
    [P.claspGold, P.cloakTrimCreamGold],
    { upRef: [0, 1, 0] }
  );
  b.useBucket('trim');
  b.ellipsoid(pt(0, 1.255, 0.246), 0.022, 0.022, 0.01, 'chest', [P.paperCutWhite, P.cloakTrimCreamGold], 6, 3);
  b.useBucket('body');
  b.useCloakRole(0);

  // 8. [P1-1] Recessed Head/Eyes/Bangs (Δz = -0.028m world = -0.038 rig) + Pointed Origami Hood Visor & Drooping Pointed Tail
  const headCenter = pt(0, 1.636, 0.05);
  b.ellipsoid(
    headCenter,
    0.194,
    0.2,
    0.18,
    'head',
    [P.skinWarmPeach, '#F6CEAA', P.skinShadePeach],
    12,
    6
  );

  b.ellipsoid(pt(0, 1.606, 0.231), 0.017, 0.019, 0.014, 'head', [P.skinShadePeach, P.skinWarmPeach], 5, 3);
  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    b.ellipsoid(pt(t * 0.19, 1.628, 0.042), 0.023, 0.035, 0.021, 'head', [P.skinShadePeach], 5, 3);
    b.ellipsoid(pt(t * 0.083, 1.633, 0.226), 0.023, 0.039, 0.013, 'head', [P.eyeInkDark], 8, 4);
    b.useBucket('trim');
    b.ellipsoid(pt(t * 0.077, 1.649, 0.238), 0.007, 0.009, 0.006, 'head', [P.paperCutWhite], 5, 3);
    b.useBucket('body');
  }

  b.ellipsoid(
    pt(0, 1.722, 0.032),
    0.206,
    0.142,
    0.19,
    'head',
    [P.hairBrownPrimary, P.hairBrownDark, P.hairBrownHighlight],
    10,
    5
  );

  const bangSpecs: readonly { a: P3; m: P3; c: P3; w: number; col: string }[] = [
    { a: pt(-0.108, 1.832, 0.152), m: pt(-0.084, 1.772, 0.226), c: pt(-0.054, 1.698, 0.238), w: 0.045, col: P.hairBrownPrimary },
    { a: pt(-0.028, 1.844, 0.164), m: pt(-0.01, 1.776, 0.236), c: pt(0.018, 1.69, 0.246), w: 0.05, col: P.hairBrownHighlight },
    { a: pt(0.054, 1.838, 0.158), m: pt(0.074, 1.774, 0.232), c: pt(0.096, 1.704, 0.236), w: 0.045, col: P.hairBrownPrimary },
    { a: pt(-0.152, 1.802, 0.128), m: pt(-0.145, 1.742, 0.2), c: pt(-0.13, 1.68, 0.214), w: 0.037, col: P.hairBrownDark },
    { a: pt(0.134, 1.808, 0.134), m: pt(0.14, 1.748, 0.204), c: pt(0.134, 1.688, 0.216), w: 0.037, col: P.hairBrownDark }
  ];
  for (const bg of bangSpecs) {
    b.foldedLeaf3D(
      bg.a,
      bg.m,
      bg.c,
      pt(1, 0, 0),
      bg.w,
      pt(0, 0.007, 0.018),
      0.015,
      [bg.col, P.hairBrownHighlight, P.hairBrownDark],
      () => 'head',
      0.08
    );
  }

  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    b.foldedLeaf3D(
      pt(t * 0.168, 1.78, 0.108),
      pt(t * 0.19, 1.672, 0.172),
      pt(t * 0.17, 1.555, 0.188),
      pt(0.25, 0, -t * 0.95),
      0.042,
      pt(t * 0.02, 0, 0.013),
      0.017,
      [P.hairBrownPrimary, P.hairBrownDark, P.hairBrownDark],
      () => 'head',
      0.14
    );
  }

  // [P1-1] Closed-Volume Teal Hood with Inverted-V Pointed Gable Visor (phi ≈ π/2) & Drooping Tapered Rear Pointed Tail (ct < -0.35)
  const hoodN = 16; // i=4 is exact phi=π/2 top center gable ridge!
  const hoodBands = [0, 0.15, 0.35, 0.57, 0.79, 1.0];
  const hoodOrigin = pt(0, 1.664, 0.024);

  const apertureTheta = (phi: number): number => {
    const sy = Math.sin(phi);
    const ax = Math.abs(Math.cos(phi));
    // Sharp origami inverted-V gable peak at top brow (phi = π/2 -> ax = 0, sy = 1)
    const gableV = Math.max(0, sy) * Math.max(0, 1 - ax * 1.18);
    const botNarrow = Math.max(0, -sy);
    return (54 - 16 * gableV - 10 * botNarrow) * DEG;
  };

  const evalHoodSurface = (theta: number, phi: number, shellExpand: number): P3 => {
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    const cp = Math.cos(phi);
    const sp = Math.sin(phi);

    // Front brow origami gable visor extension (+0.086 rig ≈ +0.068m world at phi = π/2)
    const frontness = smooth01((ct - 0.22) / 0.62);
    const gableRidge = Math.max(0, sp) * Math.pow(Math.max(0, 1 - Math.abs(cp) * 0.92), 1.25);
    const cheekVisor = Math.max(0, 1 - Math.max(0, -sp) * 0.55) * frontness;

    // Rear drooping pointed hood tail for ct < -0.35 (eliminates spherical lightbulb back of head!)
    const tailT = clamp((-ct - 0.35) / 0.65, 0, 1);
    const tailPinch = 1 - 0.72 * Math.pow(tailT, 1.35);
    const tailDropY = -0.145 * Math.pow(tailT, 1.45);
    const tailBackZ = -0.155 * Math.pow(tailT, 1.2);

    const rx = (0.296 + shellExpand) * (1 - 0.08 * Math.max(0, sp)) * tailPinch;
    const ry = (0.298 + shellExpand) * tailPinch;
    const rz = 0.308 + shellExpand;

    const x = rx * st * cp;
    const y =
      hoodOrigin[1] +
      ry * st * sp +
      0.036 * gableRidge * frontness +
      0.022 * Math.max(0, sp) * (1 - tailT) +
      tailDropY;
    const z =
      hoodOrigin[2] +
      rz * ct +
      0.086 * gableRidge * frontness +
      0.026 * cheekVisor +
      tailBackZ;
    return pt(x, y, z);
  };

  const hoodOuter: WeightedVertex[][] = [];
  const hoodInner: WeightedVertex[][] = [];

  for (let j = 0; j < hoodBands.length; j++) {
    const u = hoodBands[j];
    const oRing: WeightedVertex[] = [];
    const iRing: WeightedVertex[] = [];
    for (let i = 0; i < hoodN; i++) {
      const phi = (i * TAU) / hoodN;
      const ap = apertureTheta(phi);
      const th = lerp(ap, Math.PI * 0.96, u);
      oRing.push(wv(evalHoodSurface(th, phi, 0), 'head'));
      iRing.push(wv(evalHoodSurface(th, phi, -0.035), 'head'));
    }
    hoodOuter.push(oRing);
    hoodInner.push(iRing);
  }

  const outerApex = wv(evalHoodSurface(Math.PI, Math.PI * 0.5, 0), 'head');
  const innerApex = wv(evalHoodSurface(Math.PI, Math.PI * 0.5, -0.035), 'head');

  for (let j = 0; j < hoodBands.length - 1; j++) {
    for (let i = 0; i < hoodN; i++) {
      const m = (i + 1) % hoodN;
      const phiMid = ((i + 0.5) * TAU) / hoodN;
      const sp = Math.sin(phiMid);
      const isBrimBand = j === 0;

      const oa = hoodOuter[j][i];
      const ob = hoodOuter[j][m];
      const oc = hoodOuter[j + 1][m];
      const od = hoodOuter[j + 1][i];
      const qMid = mul3(add3(add3(oa.p, ob.p), add3(oc.p, od.p)), 0.25);

      const outerHex = isBrimBand
        ? P.hoodBrimCream
        : sp > 0.38
          ? P.hoodTealLight
          : sp < -0.42
            ? P.hoodTealShadow
            : (i + j) % 2 === 0
              ? P.hoodTealPrimary
              : '#3A8892';
      b.quad(oa, ob, oc, od, outerHex, 0.97 + ((i + j) % 3) * 0.022, sub3(qMid, hoodOrigin));

      const ia = hoodInner[j][i];
      const ib = hoodInner[j][m];
      const ic = hoodInner[j + 1][m];
      const id = hoodInner[j + 1][i];
      const iMid = mul3(add3(add3(ia.p, ib.p), add3(ic.p, id.p)), 0.25);
      b.quad(ia, id, ic, ib, j === 0 ? '#D8CCB4' : P.hoodInnerLining, 0.95, sub3(hoodOrigin, iMid));
    }
  }

  const lastBand = hoodBands.length - 1;
  for (let i = 0; i < hoodN; i++) {
    const m = (i + 1) % hoodN;
    const oTriMid = mul3(add3(add3(outerApex.p, hoodOuter[lastBand][i].p), hoodOuter[lastBand][m].p), 1 / 3);
    b.tri(
      outerApex,
      hoodOuter[lastBand][m],
      hoodOuter[lastBand][i],
      P.hoodTealPrimary,
      0.95,
      sub3(oTriMid, hoodOrigin)
    );
    const iTriMid = mul3(add3(add3(innerApex.p, hoodInner[lastBand][i].p), hoodInner[lastBand][m].p), 1 / 3);
    b.tri(
      innerApex,
      hoodInner[lastBand][i],
      hoodInner[lastBand][m],
      P.hoodInnerLining,
      0.9,
      sub3(hoodOrigin, iTriMid)
    );
  }

  // [P1-3] Seal hoodOuter[0] -> brimFrontLip -> hoodInner[0] in body bucket so primaryMesh is 100% 2-manifold!
  const brimFrontLip: WeightedVertex[] = [];
  const trimPipingCenters: { c: P3; r: number; w: WeightSpec }[] = [];
  for (let i = 0; i < hoodN; i++) {
    const phi = (i * TAU) / hoodN;
    const ap = apertureTheta(phi) - 0.052;
    const lipPt = evalHoodSurface(ap, phi, -0.01);
    brimFrontLip.push(wv(lipPt, 'head'));
    trimPipingCenters.push({
      c: evalHoodSurface(ap + 0.008, phi, 0.003),
      r: 0.011,
      w: 'head'
    });
  }
  for (let i = 0; i < hoodN; i++) {
    const m = (i + 1) % hoodN;
    const wallInside = mul3(
      add3(
        add3(hoodOuter[1][i].p, hoodOuter[1][m].p),
        add3(hoodInner[1][m].p, hoodInner[1][i].p)
      ),
      0.25
    );
    const oQuadMid = mul3(
      add3(add3(hoodOuter[0][i].p, hoodOuter[0][m].p), add3(brimFrontLip[m].p, brimFrontLip[i].p)),
      0.25
    );
    b.quad(
      hoodOuter[0][i],
      hoodOuter[0][m],
      brimFrontLip[m],
      brimFrontLip[i],
      P.hoodBrimCream,
      1.02,
      sub3(oQuadMid, wallInside)
    );
    const iQuadMid = mul3(
      add3(add3(brimFrontLip[i].p, brimFrontLip[m].p), add3(hoodInner[0][m].p, hoodInner[0][i].p)),
      0.25
    );
    b.quad(
      brimFrontLip[i],
      brimFrontLip[m],
      hoodInner[0][m],
      hoodInner[0][i],
      '#E6D8BE',
      0.95,
      sub3(iQuadMid, wallInside)
    );
  }

  // Closed 2-manifold #FAF6EE warm paper-white brim cut-edge piping ring in trim bucket!
  b.useBucket('trim');
  b.closedLoopTube(trimPipingCenters, 4, [P.paperCutWhite]);
  b.useBucket('body');

  // Dorsal origami hood seam crest sweeping from front gable ridge back to drooping tail
  b.foldedLeaf3D(
    pt(0, 1.982, 0.22),
    pt(0, 1.958, -0.08),
    pt(0, 1.545, -0.435),
    pt(1, 0, 0),
    0.02,
    pt(0, 0.018, -0.008),
    0.012,
    [P.hoodTealLight, P.hoodTealPrimary, P.hoodTealShadow],
    () => 'head',
    0.16
  );

  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    b.closedPlate(
      [
        wv(pt(t * 0.135, 1.468, 0.215), 'head'),
        wv(pt(t * 0.052, 1.43, 0.242), 'head'),
        wv(pt(t * 0.048, 1.385, 0.228), 'head'),
        wv(pt(t * 0.142, 1.41, 0.198), 'head')
      ],
      pt(0, 0, -0.022),
      P.hoodTealPrimary,
      P.hoodTealShadow,
      P.hoodTealLight
    );
    b.useBucket('trim');
    b.ellipsoid(pt(t * 0.082, 1.414, 0.238), 0.011, 0.011, 0.008, 'head', [P.paperCutWhite], 5, 3);
    b.useBucket('body');
  }

  // 9. [P0-1] 50/50 Balanced Wooden-Hilt Origami Folded Short-Blade (foldRest = +0.62 -> ~0.488m, unfolded tipRest = +1.498 -> 1.1814m)
  b.loftTube(
    [
      { c: add3(hiltRest, pt(0, 0, -0.146)), rx: 0.039, rz: 0.034, w: 'blade' },
      { c: add3(hiltRest, pt(0, 0, -0.112)), rx: 0.037, rz: 0.033, w: 'blade' }
    ],
    7,
    ['#8E6147', P.hiltWalnut, P.hiltGuardDark],
    { upRef: [0, 1, 0] }
  );
  b.loftTube(
    [
      { c: add3(hiltRest, pt(0, 0, -0.112)), rx: 0.028, rz: 0.025, w: 'blade' },
      { c: add3(hiltRest, pt(0, 0, 0.082)), rx: 0.027, rz: 0.024, w: 'blade' }
    ],
    7,
    [P.hiltWalnut, '#8C5F46', P.hiltGuardDark],
    { upRef: [0, 1, 0] }
  );

  const guardZ0 = 0.076;
  const guardZ1 = 0.116;
  b.closedPlate(
    [
      wv(add3(hiltRest, pt(-0.096, -0.025, guardZ1)), 'blade'),
      wv(add3(hiltRest, pt(0.096, -0.025, guardZ1)), 'blade'),
      wv(add3(hiltRest, pt(0.102, 0.027, guardZ1)), 'blade'),
      wv(add3(hiltRest, pt(-0.102, 0.027, guardZ1)), 'blade')
    ],
    pt(0, 0, -(guardZ1 - guardZ0)),
    P.hiltGuardDark,
    '#573727',
    '#8E6147'
  );

  const buildDiamondBladeSegment = (
    stations: readonly { p: P3; hw: number; ht: number }[],
    boneName: HeroBoneName,
    sharpApex: P3
  ) => {
    const rings = stations.map((st) => ({
      c: st.p,
      L: wv(add3(st.p, pt(-st.hw, 0, 0)), boneName),
      T: wv(add3(st.p, pt(0, st.ht, 0)), boneName),
      R: wv(add3(st.p, pt(st.hw, 0, 0)), boneName),
      B: wv(add3(st.p, pt(0, -st.ht * 0.88, 0)), boneName)
    }));

    for (let k = 0; k < rings.length - 1; k++) {
      const r0 = rings[k];
      const r1 = rings[k + 1];
      b.quad(r0.L, r1.L, r1.T, r0.T, P.bladePaperCream, 1.0, pt(-0.35, 0.9, 0));
      b.quad(r0.T, r1.T, r1.R, r0.R, P.paperCutWhite, 1.02, pt(0.35, 0.9, 0));
      b.quad(r0.R, r1.R, r1.B, r0.B, P.bladePaperShade, 0.95, pt(0.35, -0.9, 0));
      b.quad(r0.B, r1.B, r1.L, r0.L, '#D8C19A', 0.92, pt(-0.35, -0.9, 0));
    }

    const rStart = rings[0];
    b.tri(wv(rStart.c, boneName), rStart.T, rStart.L, P.bladePaperShade, 0.9, pt(0, 0, -1));
    b.tri(wv(rStart.c, boneName), rStart.R, rStart.T, P.bladePaperCream, 0.9, pt(0, 0, -1));
    b.tri(wv(rStart.c, boneName), rStart.B, rStart.R, P.bladePaperShade, 0.88, pt(0, 0, -1));
    b.tri(wv(rStart.c, boneName), rStart.L, rStart.B, P.bladePaperShade, 0.88, pt(0, 0, -1));

    const rLast = rings[rings.length - 1];
    const tipV = wv(sharpApex, boneName);
    b.tri(rLast.L, tipV, rLast.T, P.bladePaperCream, 1.0, pt(-0.3, 0.85, 0.3));
    b.tri(rLast.T, tipV, rLast.R, P.paperCutWhite, 1.03, pt(0.3, 0.85, 0.3));
    b.tri(rLast.R, tipV, rLast.B, P.bladePaperShade, 0.95, pt(0.3, -0.85, 0.3));
    b.tri(rLast.B, tipV, rLast.L, '#D8C19A', 0.92, pt(-0.3, -0.85, 0.3));
  };

  // Proximal blade ending at pointed origami fold nose (~0.488m world length)
  buildDiamondBladeSegment(
    [
      { p: add3(hiltRest, pt(0.002, 0.001, 0.116)), hw: 0.06, ht: 0.024 },
      { p: add3(hiltRest, pt(0.01, 0.005, 0.39)), hw: 0.084, ht: 0.028 },
      { p: add3(foldRest, pt(-0.002, -0.001, -0.05)), hw: 0.066, ht: 0.023 }
    ],
    'blade',
    add3(foldRest, pt(0.002, 0.001, 0.035))
  );

  b.ellipsoid(add3(foldRest, pt(0, 0.001, -0.025)), 0.017, 0.023, 0.017, 'blade', ['#C99C55', P.hiltWalnut], 6, 3);

  // Distal leaf from foldRest (+0.62) to tipRest (+1.498 -> exact 1.1814m unfolded span!)
  buildDiamondBladeSegment(
    [
      { p: add3(foldRest, pt(0.001, 0.002, 0.008)), hw: 0.068, ht: 0.021 },
      { p: mix3(foldRest, tipRest, 0.52), hw: 0.055, ht: 0.018 }
    ],
    'bladeLeaf',
    tipRest
  );

  b.useBucket('trim');
  b.foldedLeaf3D(
    add3(hiltRest, pt(0.002, 0.024, 0.128)),
    add3(hiltRest, pt(0.01, 0.029, 0.39)),
    add3(foldRest, pt(0.001, 0.018, 0.01)),
    pt(1, 0, 0),
    0.01,
    pt(0, 0.005, 0),
    0.004,
    [P.paperCutWhite, P.paperCutWhite, P.bladePaperCream],
    () => 'blade',
    0.35
  );
  b.useBucket('body');

  // 10. Toggleable Crown Two-Leaf Sprout (appended LAST in body bucket for zero-degeneracy drawRange toggle)
  const sproutStartBodyVertex = b.body.p.length / 3;
  const spRoot = b.station.headSprout;
  b.loftTube(
    [
      { c: add3(spRoot, pt(0, -0.012, 0)), rx: 0.012, rz: 0.012, w: 'headSprout' },
      { c: add3(spRoot, pt(0, 0.042, 0.004)), rx: 0.009, rz: 0.009, w: 'headSprout' }
    ],
    6,
    ['#4D7A43', P.sproutMossGreen]
  );
  b.foldedLeaf3D(
    add3(spRoot, pt(0.004, 0.036, 0.004)),
    add3(spRoot, pt(0.088, 0.108, -0.01)),
    add3(spRoot, pt(0.168, 0.078, -0.024)),
    pt(0.15, 0.22, 0.96),
    0.046,
    pt(-0.006, 0.02, 0.006),
    0.01,
    [P.sproutMossGreen, '#6DA362', '#446E3C'],
    () => 'headSprout',
    0.07
  );
  b.foldedLeaf3D(
    add3(spRoot, pt(-0.004, 0.035, 0.005)),
    add3(spRoot, pt(-0.072, 0.092, 0.014)),
    add3(spRoot, pt(-0.138, 0.066, 0.022)),
    pt(-0.14, 0.2, 0.97),
    0.038,
    pt(0.005, 0.017, -0.005),
    0.009,
    [P.sproutLeafBright, '#9CC968', P.sproutMossGreen],
    () => 'headSprout',
    0.08
  );

  // 11. Mount ALL 23 required Object3D sockets
  b.addSocket('moss.hero.knife.hilt', 'blade', hiltRest);
  b.addSocket('moss.hero.knife.fold', 'blade', foldRest);
  b.addSocket('moss.hero.knife.tip', 'bladeLeaf', tipRest);

  for (const s of SIDES) {
    const t = s === 'L' ? 1 : -1;
    const palmPos = pt(t * 0.334, 0.792, 0.13);
    b.addSocket(`moss.hero.palm.${s}`, `hand${s}`, palmPos);
    b.addSocket(`moss.hero.travel.helm.${s}`, `hand${s}`, palmPos);
    b.addSocket(`moss.hero.travel.glide.${s}`, `hand${s}`, palmPos);
    b.addSocket(`moss.hero.cape.edge.${s}`, `cape${s}`, pt(t * 0.385, 0.64, -0.08));
    b.addSocket(`moss.hero.sole.${s}`, `boot${s}`, pt(t * 0.15, 0.0, 0.048));
    b.addSocket(`moss.hero.toe.${s}`, `boot${s}`, pt(t * 0.15, 0.0, 0.2));
    b.addSocket(`moss.hero.heel.${s}`, `boot${s}`, pt(t * 0.15, 0.0, -0.092));
  }

  b.addSocket('moss.hero.travel.shoulders', 'chest', pt(0, 1.32, 0.006));
  // [P0-1] Relocated sheath to outer left hip pt(0.245, 0.82, -0.04)
  b.addSocket('moss.hero.travel.sheath', 'hips', pt(0.245, 0.82, -0.04));
  b.addSocket('moss.hero.gear.hat', 'head', pt(0, 1.958, 0.024));
  b.addSocket('moss.hero.gear.mantle', 'capeShoulder', pt(0, 1.318, -0.072));
  b.addSocket('moss.hero.gear.charm', 'chest', pt(0.052, 1.248, 0.228));
  b.addSocket('moss.hero.gear.umbrellaBack', 'chest', pt(-0.085, 1.24, -0.185), pt(-18, 0, -14));

  return { builder: b, sproutStartBodyVertex };
}

// [P2-2] Module-level static scratch registers — strictly ZERO heap allocations during sampleClip / update!
const qScratchA = new THREE.Quaternion();
const qScratchB = new THREE.Quaternion();
const qScratchC = new THREE.Quaternion();
const qScratchD = new THREE.Quaternion();
const qScratchE = new THREE.Quaternion();
const qScratchF = new THREE.Quaternion();
const qScratchG = new THREE.Quaternion();

const vScratchA = new THREE.Vector3();
const vScratchB = new THREE.Vector3();
const vScratchC = new THREE.Vector3();
const vScratchD = new THREE.Vector3();
const vScratchE = new THREE.Vector3();
const vScratchF = new THREE.Vector3();
const vScratchG = new THREE.Vector3();
const vScratchH = new THREE.Vector3();
const vScratchI = new THREE.Vector3();
const vScratchJ = new THREE.Vector3();
const vScratchK = new THREE.Vector3();
const vScratchL = new THREE.Vector3();
const vScratchM = new THREE.Vector3();
const vScratchN = new THREE.Vector3();
const vScratchO = new THREE.Vector3();
const vScratchP = new THREE.Vector3();
const vScratchQ = new THREE.Vector3();
const vScratchR = new THREE.Vector3();

const matScratchA = new THREE.Matrix4();
const matScratchB = new THREE.Matrix4();

const BLADE_REST_DIR = new THREE.Vector3(0.058, 0.018, 1.498).normalize();
const BLADE_REST_TO_FORWARD = new THREE.Quaternion().setFromUnitVectors(BLADE_REST_DIR, Z_AXIS);

function forceWorldQuat(bone: THREE.Bone, targetWorldQ: THREE.Quaternion): void {
  if (!bone.parent) return;
  bone.parent.getWorldQuaternion(qScratchA).invert();
  bone.quaternion.copy(qScratchA.multiply(targetWorldQ));
  bone.updateWorldMatrix(false, true);
}

function aimBone(bone: THREE.Bone, child: THREE.Bone, targetWorldPos: THREE.Vector3): void {
  bone.getWorldPosition(vScratchA);
  child.getWorldPosition(vScratchB);
  vScratchB.sub(vScratchA);
  if (vScratchB.lengthSq() < 1e-10) return;
  vScratchC.copy(targetWorldPos).sub(vScratchA);
  if (vScratchC.lengthSq() < 1e-10) return;
  bone.getWorldQuaternion(qScratchB);
  qScratchC.setFromUnitVectors(vScratchB.normalize(), vScratchC.normalize());
  forceWorldQuat(bone, qScratchC.multiply(qScratchB));
}

function solveTwoBoneIK(
  bones: Record<HeroBoneName, THREE.Bone>,
  topName: HeroBoneName,
  midName: HeroBoneName,
  endName: HeroBoneName,
  targetWorld: THREE.Vector3,
  poleWorld: THREE.Vector3
): void {
  const top = bones[topName];
  const mid = bones[midName];
  const end = bones[endName];
  top.quaternion.identity();
  mid.quaternion.identity();
  top.updateWorldMatrix(true, true);

  top.getWorldPosition(vScratchG);
  mid.getWorldPosition(vScratchH);
  end.getWorldPosition(vScratchI);

  vScratchJ.copy(targetWorld).sub(vScratchG);
  const rawLen = vScratchJ.length() || 1e-5;
  vScratchJ.multiplyScalar(1 / rawLen); // axis
  const l1 = vScratchG.distanceTo(vScratchH);
  const l2 = vScratchH.distanceTo(vScratchI);
  const d = clamp(rawLen, Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4);

  vScratchK.copy(poleWorld).addScaledVector(vScratchJ, -poleWorld.dot(vScratchJ));
  if (vScratchK.lengthSq() < 1e-5) {
    vScratchK.set(0, 0, 1).addScaledVector(vScratchJ, -vScratchJ.z);
  }
  vScratchK.normalize();

  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));

  vScratchL.copy(vScratchG).addScaledVector(vScratchJ, along).addScaledVector(vScratchK, h);
  vScratchM.copy(vScratchG).addScaledVector(vScratchJ, d);

  aimBone(top, mid, vScratchL);
  aimBone(mid, end, vScratchM);
}

export class HeroRig implements HeroActorAdapter {
  readonly world = new THREE.Group();
  readonly primaryMesh: THREE.SkinnedMesh;
  readonly trimMesh: THREE.SkinnedMesh;
  readonly primaryMaterial: THREE.MeshStandardMaterial;
  readonly trimMaterial: THREE.MeshStandardMaterial;
  readonly skeleton: THREE.Skeleton;
  readonly bones: Record<HeroBoneName, THREE.Bone>;
  readonly sockets: Record<HeroSocketName, THREE.Object3D>;
  readonly station: Record<HeroBoneName, P3>;

  private readonly uTelegraph = { value: 0 };
  private readonly uHitFlash = { value: 0 };
  private manualHitFlash = 0;
  private sproutVisible = true;
  private cloakPrimaryHex: string = assetSpecJson.palette.cloakHoneyPrimary;
  private cloakTrimHex: string = assetSpecJson.palette.cloakTrimCreamGold;

  private readonly sproutStartBodyVertex: number;
  private readonly fullBodyVertexCount: number;
  private readonly bodyRole: Uint8Array;
  private readonly bodyRatio: Float32Array;
  private readonly trimRole: Uint8Array;
  private readonly trimRatio: Float32Array;
  private readonly skinProbes: readonly UniqueSkinProbe[];
  private readonly boneRowY: Float32Array;

  private readonly restLocalPos = {} as Record<HeroBoneName, THREE.Vector3>;
  private readonly palmLOffsetFromHandL = new THREE.Vector3();
  private readonly motionTelemetry: HeroMotionTelemetry = {
    phase: 'idle',
    clip: 'idle',
    gait: 0,
    heading: 0,
    fold: 0,
    seated: 0,
    sip: 0,
    locomotion: 'ground'
  };
  private disposed = false;

  private simEpoch = -1;
  private simTick = -1;
  private simX = 0;
  private simZ = 0;
  private simYaw = 0;
  private simLockedYaw = 0;
  private simBank = 0;
  private simSpeed = 0;
  private simPhase = 0.02;
  private simPrevPhase = 'idle';
  private simSitting = 0;
  private simHelm = 0;
  private simGlide = 0;
  private simTravel: 'ground' | 'helm' | 'glide' = 'ground';
  private simHeldEvent = -1;
  private simHeldYaw = 0;
  private simGuardEvent = -1;
  private simGuardKick = 0;
  private simParryPulse = 0;

  constructor(options?: HeroRigOptions) {
    this.world.name = 'moss.hero';
    this.world.scale.setScalar(HERO_SCALE);
    this.world.userData.motion = this.motionTelemetry;

    const { builder, sproutStartBodyVertex } = authorHeroSculpture();
    this.bones = builder.boneMap;
    this.sockets = builder.sockets;
    this.station = builder.station;
    this.sproutStartBodyVertex = sproutStartBodyVertex;
    this.fullBodyVertexCount = builder.body.p.length / 3;

    for (const name of HERO_BONE_NAMES) {
      this.restLocalPos[name] = this.bones[name].position.clone();
    }
    this.palmLOffsetFromHandL.copy(this.sockets['moss.hero.palm.L'].position);

    this.bodyRole = Uint8Array.from(builder.body.role);
    this.bodyRatio = Float32Array.from(builder.body.ratio);
    this.trimRole = Uint8Array.from(builder.trim.role);
    this.trimRatio = Float32Array.from(builder.trim.ratio);

    this.primaryMaterial = createPaperMaterial(
      'moss.hero.dyed-card',
      'ripple-hero-paper-body-v1',
      0.92,
      this.uTelegraph,
      this.uHitFlash
    );
    this.trimMaterial = createPaperMaterial(
      'moss.hero.warm-cut-trim',
      'ripple-hero-paper-trim-v1',
      0.74,
      this.uTelegraph,
      this.uHitFlash
    );

    const bodyGeo = buildSkinnedGeometry(builder.body);
    const trimGeo = buildSkinnedGeometry(builder.trim);

    this.primaryMesh = new THREE.SkinnedMesh(bodyGeo, this.primaryMaterial);
    this.primaryMesh.name = 'moss.hero.folded-and-bound';
    this.primaryMesh.castShadow = true;
    this.primaryMesh.receiveShadow = true;
    this.primaryMesh.frustumCulled = false;

    this.trimMesh = new THREE.SkinnedMesh(trimGeo, this.trimMaterial);
    this.trimMesh.name = 'moss.hero.paper-cut-trim';
    this.trimMesh.castShadow = true;
    this.trimMesh.receiveShadow = true;
    this.trimMesh.frustumCulled = false;

    this.primaryMesh.add(builder.rootBone);
    this.world.add(this.primaryMesh, this.trimMesh);
    this.world.updateMatrixWorld(true);

    this.skeleton = new THREE.Skeleton(builder.bones);
    this.primaryMesh.bind(this.skeleton);
    this.trimMesh.bind(this.skeleton, this.primaryMesh.bindMatrix.clone());

    this.boneRowY = new Float32Array(builder.bones.length * 4);
    this.skinProbes = this.extractUniqueSkinProbes(builder.body, builder.trim, sproutStartBodyVertex);

    const stats = this.getStats();
    this.primaryMesh.userData = {
      authoredSource: 'Original procedural folded-paper hero sculpture (Apache-2.0)',
      joints: stats.bones,
      triangles: stats.triangles,
      weights: 'normalized 4-channel skinIndex/skinWeight'
    };

    if (options?.cloakPrimaryHex || options?.cloakTrimHex) {
      this.setCloakPalette(
        options.cloakPrimaryHex ?? this.cloakPrimaryHex,
        options.cloakTrimHex ?? this.cloakTrimHex
      );
    }
    if (options?.headSproutVisible !== undefined) {
      this.setHeadSproutVisible(options.headSproutVisible);
    }

    this.sampleClip('idle', 0);
  }

  private extractUniqueSkinProbes(
    body: MeshBucket,
    trim: MeshBucket,
    sproutStart: number
  ): UniqueSkinProbe[] {
    const seen = new Set<string>();
    const probes: UniqueSkinProbe[] = [];
    const collect = (b: MeshBucket, checkSprout: boolean) => {
      const count = b.p.length / 3;
      for (let v = 0; v < count; v++) {
        const x = Math.fround(b.p[v * 3]);
        const y = Math.fround(b.p[v * 3 + 1]);
        const z = Math.fround(b.p[v * 3 + 2]);
        const i0 = b.i[v * 4];
        const i1 = b.i[v * 4 + 1];
        const i2 = b.i[v * 4 + 2];
        const i3 = b.i[v * 4 + 3];
        const w0 = Math.fround(b.w[v * 4]);
        const w1 = Math.fround(b.w[v * 4 + 1]);
        const w2 = Math.fround(b.w[v * 4 + 2]);
        const w3 = Math.fround(b.w[v * 4 + 3]);
        const isSprout = checkSprout && v >= sproutStart;
        const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}:${i0},${i1},${i2},${i3}:${w0.toFixed(4)},${w1.toFixed(4)}:${isSprout ? 1 : 0}`;
        if (seen.has(key)) continue;
        seen.add(key);
        probes.push({ x, y, z, i0, i1, i2, i3, w0, w1, w2, w3, isSprout });
      }
    };
    collect(body, true);
    collect(trim, false);
    return probes;
  }

  computeLocalSkinnedMinY(): number {
    this.world.updateMatrixWorld(true);
    const bones = this.skeleton.bones;
    const invs = this.skeleton.boneInverses;
    const bindM = this.primaryMesh.bindMatrix;
    matScratchA.multiplyMatrices(this.primaryMesh.matrixWorld, this.primaryMesh.bindMatrixInverse);
    const baseWorldY = this.world.position.y;

    for (let k = 0; k < bones.length; k++) {
      matScratchB.multiplyMatrices(matScratchA, bones[k].matrixWorld);
      matScratchB.multiply(invs[k]);
      matScratchB.multiply(bindM);
      const e = matScratchB.elements;
      this.boneRowY[k * 4] = e[1];
      this.boneRowY[k * 4 + 1] = e[5];
      this.boneRowY[k * 4 + 2] = e[9];
      this.boneRowY[k * 4 + 3] = e[13] - baseWorldY;
    }

    let minMeters = Infinity;
    const r = this.boneRowY;
    const incSprout = this.sproutVisible;
    for (let idx = 0; idx < this.skinProbes.length; idx++) {
      const p = this.skinProbes[idx];
      if (p.isSprout && !incSprout) continue;
      const b0 = p.i0 * 4;
      let y = p.w0 * (r[b0] * p.x + r[b0 + 1] * p.y + r[b0 + 2] * p.z + r[b0 + 3]);
      if (p.w1 > 0) {
        const b1 = p.i1 * 4;
        y += p.w1 * (r[b1] * p.x + r[b1 + 1] * p.y + r[b1 + 2] * p.z + r[b1 + 3]);
      }
      if (p.w2 > 0) {
        const b2 = p.i2 * 4;
        y += p.w2 * (r[b2] * p.x + r[b2 + 1] * p.y + r[b2 + 2] * p.z + r[b2 + 3]);
      }
      if (p.w3 > 0) {
        const b3 = p.i3 * 4;
        y += p.w3 * (r[b3] * p.x + r[b3 + 1] * p.y + r[b3 + 2] * p.z + r[b3 + 3]);
      }
      if (y < minMeters) minMeters = y;
    }
    return minMeters;
  }

  private alignGroundContact(mode: 'snapZero' | 'clampFloor'): void {
    const minMeters = this.computeLocalSkinnedMinY();
    if (!Number.isFinite(minMeters)) return;
    if (mode === 'snapZero') {
      if (Math.abs(minMeters) > 1e-7) {
        this.bones.ground.position.y -= minMeters / HERO_SCALE;
        this.bones.ground.updateWorldMatrix(false, true);
      }
    } else if (minMeters < 0) {
      this.bones.ground.position.y -= minMeters / HERO_SCALE;
      this.bones.ground.updateWorldMatrix(false, true);
    }
  }

  getStats(): HeroRigStats {
    const bodyTriangles = this.fullBodyVertexCount / 3;
    const sproutTriangles = (this.fullBodyVertexCount - this.sproutStartBodyVertex) / 3;
    const trimTriangles = this.trimMesh.geometry.getAttribute('position').count / 3;
    return {
      triangles: bodyTriangles + trimTriangles,
      bodyTriangles,
      trimTriangles,
      sproutTriangles,
      bones: this.skeleton.bones.length,
      materials: 2,
      skinnedMeshes: 2,
      sockets: HERO_SOCKET_NAMES.length
    };
  }

  setTelegraph(amount: number): void {
    this.uTelegraph.value = clamp(Number.isFinite(amount) ? amount : 0, 0, 1);
  }

  getTelegraph(): number {
    return this.uTelegraph.value;
  }

  setHitFlash(amount: number): void {
    const v = clamp(Number.isFinite(amount) ? amount : 0, 0, 1);
    this.manualHitFlash = v;
    this.uHitFlash.value = v;
  }

  getHitFlash(): number {
    return this.uHitFlash.value;
  }

  setHeadSproutVisible(visible: boolean): void {
    this.sproutVisible = Boolean(visible);
    this.primaryMesh.geometry.setDrawRange(
      0,
      this.sproutVisible ? this.fullBodyVertexCount : this.sproutStartBodyVertex
    );
    this.world.userData.headSproutVisible = this.sproutVisible;
  }

  isHeadSproutVisible(): boolean {
    return this.sproutVisible;
  }

  setCloakPalette(primaryHex: string, trimHex: string): void {
    this.cloakPrimaryHex = primaryHex;
    this.cloakTrimHex = trimHex;
    const pRgb = parseLinearRgb(primaryHex);
    const tRgb = parseLinearRgb(trimHex);

    const applyRecolor = (
      mesh: THREE.SkinnedMesh,
      roles: Uint8Array,
      ratios: Float32Array
    ) => {
      const colAttr = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      const arr = colAttr.array as Float32Array;
      for (let i = 0; i < roles.length; i++) {
        const role = roles[i];
        if (role === 0) continue;
        const src = role === 1 ? pRgb : tRgb;
        const j = i * 3;
        arr[j] = clamp(src[0] * ratios[j], 0, 1.15);
        arr[j + 1] = clamp(src[1] * ratios[j + 1], 0, 1.15);
        arr[j + 2] = clamp(src[2] * ratios[j + 2], 0, 1.15);
      }
      colAttr.needsUpdate = true;
    };

    applyRecolor(this.primaryMesh, this.bodyRole, this.bodyRatio);
    applyRecolor(this.trimMesh, this.trimRole, this.trimRatio);
    this.world.userData.cloakPalette = { primaryHex, trimHex };
  }

  getCloakPalette(): CloakPalette {
    return { primaryHex: this.cloakPrimaryHex, trimHex: this.cloakTrimHex };
  }

  private resetBonesToRest(): void {
    for (const name of HERO_BONE_NAMES) {
      const bone = this.bones[name];
      bone.position.copy(this.restLocalPos[name]);
      bone.quaternion.identity();
      bone.scale.set(1, 1, 1);
    }
  }

  private rotDeg(name: HeroBoneName, xDeg = 0, yDeg = 0, zDeg = 0): void {
    this.bones[name].rotation.set(xDeg * DEG, yDeg * DEG, zDeg * DEG, 'YXZ');
  }

  private poseCape(liftDeg: number, swayDeg = 0, bankDeg = 0, waveDeg = 0): void {
    const sh = clamp(liftDeg, -14, 20);
    const mid = clamp(liftDeg * 0.45 + waveDeg * 0.6, -12, 14);
    const tip = clamp(liftDeg * 0.25 + waveDeg, -10, 12);
    this.rotDeg('capeShoulder', sh, swayDeg * 0.45, bankDeg * 0.3);
    this.rotDeg('capeMid', mid, swayDeg * 0.7, bankDeg * 0.5);
    this.rotDeg('capeTip', tip, swayDeg, bankDeg * 0.4);
    this.rotDeg('capeL', sh * 0.45 + waveDeg * 0.35, 3 + swayDeg * 0.4, -4 + bankDeg * 0.4);
    this.rotDeg('capeR', sh * 0.45 - waveDeg * 0.35, -3 + swayDeg * 0.4, 4 + bankDeg * 0.4);
  }

  private rigLocalToWorld(lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
    return this.world.localToWorld(out.set(lx, ly, lz));
  }

  private worldDir(dx: number, dy: number, dz: number, out: THREE.Vector3): THREE.Vector3 {
    this.world.getWorldQuaternion(qScratchD);
    return out.set(dx, dy, dz).applyQuaternion(qScratchD).normalize();
  }

  private placeFootIK(
    side: Side,
    rigLocalX: number,
    rigLocalLiftY: number,
    rigLocalZ: number,
    pitchDeg: number,
    footYawDeg = 0
  ): void {
    const sgn = side === 'L' ? 1 : -1;
    const heel = pitchDeg < -0.5;
    const pivotZ = heel ? -0.092 : pitchDeg > 0.5 ? 0.2 : 0.048;
    vScratchD.set(sgn * 0.15, 0.0, pivotZ);
    const st = this.station[`boot${side}`];
    vScratchE.set(st[0], st[1], st[2]);

    this.world.getWorldQuaternion(qScratchE);
    qScratchF.setFromAxisAngle(Y_AXIS, footYawDeg * DEG);
    qScratchG.setFromAxisAngle(X_AXIS, pitchDeg * DEG);
    qScratchE.multiply(qScratchF).multiply(qScratchG); // footQ

    this.rigLocalToWorld(rigLocalX, rigLocalLiftY, rigLocalZ + (pivotZ - 0.048), vScratchN);
    vScratchE.sub(vScratchD).multiplyScalar(HERO_SCALE).applyQuaternion(qScratchE);
    vScratchN.add(vScratchE); // ankleTargetWorld

    this.worldDir(sgn * 0.12, 0.05, 1.0, vScratchO);
    solveTwoBoneIK(this.bones, `thigh${side}`, `shin${side}`, `boot${side}`, vScratchN, vScratchO);
    forceWorldQuat(this.bones[`boot${side}`], qScratchE);
  }

  /**
   * [P0-1] & [P2-2] Zero-allocation blade articulation & outer-arc sheath stowage.
   * When `unfold < 1`, distal `bladeLeaf` folds 179° flush and contracts telescopically so zero tail
   * protrudes past the wooden pommel; when `unfold === 1`, `scale.z === 1` (`hilt -> tip === 1.1814 m`).
   * During `0 < stowToSheath < 1`, follows a wide outer-front arc (`+0.24 m` lateral, `+0.16 m` forward)
   * around the torso into `moss.hero.travel.sheath` without ever crossing the chest or belly!
   */
  private orientBlade(
    localYawDeg: number,
    elevDeg: number,
    bankDeg: number,
    unfold: number,
    stowToSheath = 0
  ): void {
    const u = clamp(unfold, 0, 1);
    const stow = clamp(stowToSheath, 0, 1);
    this.rotDeg('bladeLeaf', 0, 179 * (1 - u), 0);
    // Telescopic fold inside proximal sleeve when folded so no distal tip protrudes behind wooden pommel; 1.000 at u=1
    this.bones.bladeLeaf.scale.set(1, 1, lerp(0.56, 1.0, u));

    if (stow > 0.001) {
      // Compute handR grip start in hero-world rig space vs outer-hip sheath end in hero-world rig space
      this.bones.handR.updateWorldMatrix(true, false);
      this.sockets['moss.hero.travel.sheath'].updateWorldMatrix(true, false);

      vScratchN.copy(this.restLocalPos.blade);
      this.bones.handR.localToWorld(vScratchN); // startWorld
      this.world.worldToLocal(vScratchN); // start in rig-local space

      this.sockets['moss.hero.travel.sheath'].getWorldPosition(vScratchO); // sheathWorld
      this.world.worldToLocal(vScratchO); // end in rig-local space

      vScratchN.lerp(vScratchO, stow);
      // Wide outer-front arc clearance (+0.24 m lateral +X, +0.28 m forward +Z) so even the -0.115m wooden pommel clears the front belt/chest
      const arc = Math.pow(Math.sin(stow * Math.PI), 0.62);
      vScratchN.x += (0.24 / HERO_SCALE) * arc;
      vScratchN.z += (0.28 / HERO_SCALE) * arc;

      this.world.localToWorld(vScratchN);
      this.bones.handR.worldToLocal(vScratchN);
      this.bones.blade.position.copy(vScratchN);
    } else {
      this.bones.blade.position.copy(this.restLocalPos.blade);
    }

    this.world.getWorldQuaternion(qScratchE);
    qScratchF.setFromAxisAngle(Y_AXIS, localYawDeg * DEG);
    qScratchE.multiply(qScratchF);
    qScratchF.setFromAxisAngle(X_AXIS, -elevDeg * DEG);
    qScratchE.multiply(qScratchF);
    qScratchF.setFromAxisAngle(Z_AXIS, bankDeg * DEG);
    qScratchE.multiply(qScratchF).multiply(BLADE_REST_TO_FORWARD);
    forceWorldQuat(this.bones.blade, qScratchE);
  }

  sampleClip(clip: HeroClipName, timeOrProgress: number, options?: SampleClipOptions): void {
    const spec = assetSpecJson.clips[clip];
    const dur = spec?.durationSec ?? 1.0;
    const u = options?.normalized
      ? spec?.loop
        ? mod1(timeOrProgress, 1)
        : clamp(timeOrProgress, 0, 1)
      : spec?.loop
        ? mod1(timeOrProgress / dur, 1)
        : clamp(timeOrProgress / dur, 0, 1);

    const variantSign = options?.variant ? -1 : 1;
    this.resetBonesToRest();

    let groundMode: 'snapZero' | 'clampFloor' = 'snapZero';
    let unfold = 0;
    let sipAmount = clamp(options?.sipOverlay ?? 0, 0, 1);
    let seatedAmount = 0;

    switch (clip) {
      case 'idle': {
        const br = Math.sin(u * TAU);
        const breeze = Math.sin(u * TAU * 2 + 0.6);
        this.bones.hips.position.y -= 0.032 - 0.008 * br;
        this.rotDeg('hips', 2, -5, 0);
        this.rotDeg('spine', 4 + 1.4 * br, 3, 0);
        this.rotDeg('chest', 2 + 1.8 * br, 4, 0.8 * br);
        this.rotDeg('head', -3 + 1.6 * br, -3, 1.2 * br);
        this.rotDeg('headSprout', 4 * br, 0, 5 * breeze);
        this.rotDeg('tunicSkirt', -3 + 1.5 * br, 0, 0);

        this.poseCape(3 + 1.5 * br, 2 * br, 0, 2.5 * breeze);
        this.rotDeg('lapelL', 2 + br, 4, 4);
        this.rotDeg('lapelR', 2 + br, -4, -4);

        this.rotDeg('armL', 6 + 2 * br, 4, 9);
        this.rotDeg('elbowL', -18 - 2 * br, 4, 0);
        this.rotDeg('handL', -4, 5, 0);

        this.rotDeg('armR', 10 - 2 * br, -6, -10);
        this.rotDeg('elbowR', -24 - 2 * br, -4, 0);
        this.rotDeg('handR', -6, -5, 0);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.152, 0, 0.082, 0, -3);
        this.placeFootIK('R', -0.154, 0, 0.015, 0, 5);
        this.orientBlade(-24, 46, -12, 0);
        break;
      }

      case 'walk':
      case 'run': {
        const isRun = clip === 'run';
        const amp = isRun ? 1.0 : 0.56;
        const ph = u;
        const c = Math.cos(ph * TAU);
        const s = Math.sin(ph * TAU);
        const bob = Math.cos(ph * TAU * 2);

        this.bones.hips.position.y -= (isRun ? 0.072 : 0.045) - (isRun ? 0.036 : 0.02) * bob;
        this.bones.hips.position.x += 0.022 * c * amp;
        this.rotDeg('hips', isRun ? 8 : 3, 9 * c * amp, 3.5 * s * amp);
        this.rotDeg('spine', isRun ? 15 : 8, -11 * c * amp, -3 * s * amp);
        this.rotDeg('chest', isRun ? 9 : 4, -13 * c * amp, 2.5 * s * amp);
        this.rotDeg('head', isRun ? -10 : -5, 7 * c * amp, -2 * s * amp);
        this.rotDeg('headSprout', -10 * amp + 7 * bob, 0, -9 * c * amp);
        this.rotDeg('tunicSkirt', -10 * amp - 5 * Math.abs(s), 4 * c, 0);

        this.poseCape(
          isRun ? 14 : 7,
          -7 * c * amp,
          4 * s * amp,
          (isRun ? 6 : 3) * Math.sin(ph * TAU * 2 - 0.8)
        );
        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.rotDeg(`lapel${side}`, 4 + 4 * amp, g * 5, g * (5 + 6 * amp));
          this.rotDeg(`arm${side}`, -8 * amp + g * (isRun ? 44 : 26) * c, g * 4, g * (8 + 5 * amp));
          this.rotDeg(`elbow${side}`, -(isRun ? 44 : 24) + g * 14 * c * amp, g * 4, 0);
          this.rotDeg(`hand${side}`, -6, g * 4, 0);
        }

        this.world.updateMatrixWorld(true);
        const stride = isRun ? 0.31 : 0.21;
        const stance = isRun ? 0.38 : 0.52;
        let anyPlanted = false;
        const stanceCurve = isRun ? CURVE_RUN_STANCE : CURVE_WALK_STANCE;
        const swingCurve = isRun ? CURVE_RUN_SWING : CURVE_WALK_SWING;
        for (const side of SIDES) {
          const sgn = side === 'L' ? 1 : -1;
          const fp = mod1(ph + (side === 'R' ? 0.5 : 0), 1);
          if (fp <= stance) {
            anyPlanted = true;
            const stU = fp / stance;
            const z = lerp(stride, -stride, stU) + 0.048;
            const pitch = keyCurve(stanceCurve, stU);
            this.placeFootIK(side, sgn * 0.15, 0, z, pitch, 0);
          } else {
            const swU = (fp - stance) / (1 - stance);
            const z = lerp(-stride, stride, smooth01(swU)) + 0.048;
            const lift = (isRun ? 0.19 : 0.105) * Math.pow(Math.sin(Math.PI * swU), 1.25);
            const pitch = keyCurve(swingCurve, swU);
            this.placeFootIK(side, sgn * 0.15, lift, z, pitch, 0);
          }
        }
        groundMode = anyPlanted ? 'snapZero' : 'clampFloor';
        this.orientBlade(-28 + 8 * c * amp, isRun ? 40 : 48, -14, 0);
        break;
      }

      case 'turn': {
        const arc = Math.sin(Math.PI * u);
        const twist = keyCurve(CURVE_TURN_TWIST, u);
        this.bones.hips.position.y -= 0.052 * arc;
        this.rotDeg('hips', 4 + 3 * arc, twist * 0.45, -4 * arc);
        this.rotDeg('spine', 7 + 4 * arc, twist * 0.55, 5 * arc);
        this.rotDeg('chest', 4, twist * 0.65, 4 * arc);
        this.rotDeg('head', -4, twist * 0.8, -3 * arc);
        this.rotDeg('headSprout', 6 * arc, 0, -twist * 0.25);

        this.poseCape(8 + 6 * arc, -twist * 0.5, 8 * arc, 4 * arc);
        this.rotDeg('lapelL', -4 * arc, 6, 12 * arc + 4);
        this.rotDeg('lapelR', -4 * arc, -6, -12 * arc - 4);

        this.rotDeg('armL', -10 * arc, 10 * arc, 12 + 8 * arc);
        this.rotDeg('elbowL', -28 - 12 * arc, 0, 0);
        this.rotDeg('armR', 10 + 8 * arc, -10 * arc, -12 - 6 * arc);
        this.rotDeg('elbowR', -30 - 8 * arc, 0, 0);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.15, 0, 0.075, 0, twist * 0.25);
        const stepLift = 0.085 * Math.pow(Math.sin(Math.PI * u), 1.5);
        this.placeFootIK('R', -0.16 - 0.04 * arc, stepLift, 0.02 + 0.08 * Math.sin(TAU * u), 8 * arc, twist * 0.4);
        this.orientBlade(-26 + twist * 0.5, 46, -14, 0.15 * arc);
        break;
      }

      case 'attack': {
        const cut = keyCurve(CURVE_ATTACK_CUT, u) * variantSign;
        const lunge = Math.sin(Math.PI * clamp(u * 1.15, 0, 1));
        unfold = keyCurve(CURVE_ATTACK_UNFOLD, u);

        this.bones.hips.position.y -= 0.088 * lunge + 0.032;
        this.bones.hips.position.z += 0.075 * lunge;
        this.rotDeg('hips', 6 + 6 * lunge, 14 * cut, 0);
        this.rotDeg('spine', 12 + 7 * Math.abs(cut), 22 * cut, -5 * cut);
        this.rotDeg('chest', 6 + 4 * lunge, 28 * cut, -4 * cut);
        this.rotDeg('head', -6, -18 * cut, 3 * cut);
        this.rotDeg('headSprout', -10 * lunge, 0, -14 * cut);
        this.rotDeg('tunicSkirt', -14 * lunge, 8 * cut, 0);

        this.poseCape(12 + 6 * lunge, -18 * cut, -8 * cut, 4 * lunge);
        this.rotDeg('lapelL', -8 * lunge, 8 + 8 * cut, 16);
        this.rotDeg('lapelR', -8 * lunge, -8 + 8 * cut, -16);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.175, 0, 0.195 * lunge + 0.07, 0, -8);
        this.placeFootIK('R', -0.18, 0, -0.165 * lunge + 0.02, 10 * lunge, 14);

        // Zero-allocation inline piecewise right-hand curve with variantSign
        let rx: number;
        let ry: number;
        let rz: number;
        if (u <= 0.19) {
          const t = smooth01(u / 0.19);
          rx = lerp(-0.34, -0.42 * variantSign, t);
          ry = lerp(0.96, 1.19, t);
          rz = lerp(0.16, 0.02, t);
        } else if (u <= 0.32) {
          const t = smooth01((u - 0.19) / 0.13);
          rx = lerp(-0.42 * variantSign, -0.05 * variantSign, t);
          ry = lerp(1.19, 1.09, t);
          rz = lerp(0.02, 0.38, t);
        } else if (u <= 0.48) {
          const t = smooth01((u - 0.32) / 0.16);
          rx = lerp(-0.05 * variantSign, 0.18 * variantSign, t);
          ry = lerp(1.09, 1.02, t);
          rz = lerp(0.38, 0.34, t);
        } else if (u <= 0.7) {
          const t = smooth01((u - 0.48) / 0.22);
          rx = lerp(0.18 * variantSign, 0.02 * variantSign, t);
          ry = lerp(1.02, 0.96, t);
          rz = lerp(0.34, 0.24, t);
        } else {
          const t = smooth01((u - 0.7) / 0.3);
          rx = lerp(0.02 * variantSign, -0.32, t);
          ry = lerp(0.96, 0.85, t);
          rz = lerp(0.24, 0.13, t);
        }

        this.rigLocalToWorld(rx, ry, rz, vScratchP);
        this.worldDir(-0.92, -0.22, -0.15, vScratchQ);
        solveTwoBoneIK(this.bones, 'armR', 'elbowR', 'handR', vScratchP, vScratchQ);

        evalVecCurve(CURVE_ATTACK_LHAND, u, vScratchR);
        this.rigLocalToWorld(vScratchR.x, vScratchR.y, vScratchR.z, vScratchP);
        this.worldDir(0.92, -0.2, -0.2, vScratchQ);
        solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);

        const age = u * 24;
        const sg = -variantSign;
        const sweepRad =
          age >= 6 && age <= 11 ? (age - 8) * 0.29 : keyCurve(CURVE_ATTACK_SWEEP, age);
        const elev = keyCurve(CURVE_ATTACK_ELEV, age);
        const bank = sg * keyCurve(CURVE_ATTACK_BANK, age);
        this.orientBlade((sg * sweepRad) / DEG, elev, bank, unfold);
        break;
      }

      case 'dodge': {
        groundMode = 'clampFloor';
        const tuck = keyCurve(CURVE_DODGE_TUCK, u);
        const rollPitch = keyCurve(CURVE_DODGE_PITCH, u);
        this.rotDeg('roll', rollPitch, 0, -6 * Math.sin(Math.PI * u));
        this.bones.hips.position.y -= 0.11 * tuck + 0.03;
        this.rotDeg('hips', 8 * tuck, 0, 0);
        this.rotDeg('spine', 26 * tuck, 0, 0);
        this.rotDeg('chest', 20 * tuck, 0, 0);
        this.rotDeg('head', 18 * tuck, 0, -4 * tuck);
        this.rotDeg('tunicSkirt', -26 * tuck, 0, 0);

        this.poseCape(-10 * tuck, 0, 0, -4 * tuck);
        this.rotDeg('lapelL', -18 * tuck, 10 * tuck, 16 * tuck);
        this.rotDeg('lapelR', -18 * tuck, -10 * tuck, -16 * tuck);

        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.rotDeg(`arm${side}`, -62 * tuck, g * 8 * tuck, g * (10 + 6 * tuck));
          this.rotDeg(`elbow${side}`, -68 * tuck - 16, 0, 0);
          this.rotDeg(`hand${side}`, -10 * tuck, 0, 0);
          this.rotDeg(`thigh${side}`, -(82 + 10 * g) * tuck, 0, g * 5 * tuck);
          this.rotDeg(`shin${side}`, (128 + 6 * g) * tuck, 0, 0);
          this.rotDeg(`boot${side}`, -32 * tuck, 0, 0);
        }
        this.rotDeg('bladeLeaf', 0, 179, 0);
        this.bones.bladeLeaf.scale.set(1, 1, 0.56);
        this.rotDeg('blade', -22, -34, -18);
        this.world.updateMatrixWorld(true);
        const minNow = this.computeLocalSkinnedMinY();
        this.bones.ground.position.y -= minNow / HERO_SCALE;
        this.bones.ground.position.y += (0.003 * Math.sin(Math.PI * u)) / HERO_SCALE;
        this.bones.ground.updateWorldMatrix(false, true);
        break;
      }

      case 'guard': {
        const pulse = Math.sin(u * TAU);
        unfold = 0.28;
        this.bones.hips.position.y -= 0.115 + 0.008 * pulse;
        this.rotDeg('hips', 6, -18, 0);
        this.rotDeg('spine', 14, -8, 0);
        this.rotDeg('chest', 8, -12, 2);
        this.rotDeg('head', -8, 16, -3);
        this.rotDeg('tunicSkirt', -18, 0, 0);

        this.poseCape(8 + 1.5 * pulse, 8, -3, 2 * pulse);
        this.rotDeg('lapelL', -10, 8, 14);
        this.rotDeg('lapelR', -10, -8, -14);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.178, 0, 0.145, 0, -10);
        this.placeFootIK('R', -0.175, 0, -0.095, 4, 18);

        this.rigLocalToWorld(0.14, 1.1, 0.31, vScratchP);
        this.worldDir(0.88, -0.15, -0.25, vScratchQ);
        solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);

        this.rigLocalToWorld(-0.18, 1.02, 0.27, vScratchP);
        this.worldDir(-0.88, -0.25, -0.2, vScratchQ);
        solveTwoBoneIK(this.bones, 'armR', 'elbowR', 'handR', vScratchP, vScratchQ);
        this.orientBlade(32, 56, 26, unfold);
        break;
      }

      case 'parry': {
        const burst = keyCurve(CURVE_PARRY_BURST, u);
        unfold = keyCurve(CURVE_PARRY_UNFOLD, u);
        this.bones.hips.position.y -= 0.11 - 0.04 * Math.max(0, burst);
        this.rotDeg('hips', 5 - 4 * burst, 18 * burst, 0);
        this.rotDeg('spine', 10 - 6 * burst, 24 * burst, -4 * burst);
        this.rotDeg('chest', 6 - 8 * burst, 30 * burst, -5 * burst);
        this.rotDeg('head', -5, -20 * burst, 0);

        this.poseCape(13 + 5 * Math.abs(burst), -20 * burst, -8 * burst, 4);
        this.rotDeg('lapelL', -14, 10, 20);
        this.rotDeg('lapelR', -14, -10, -20);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.182, 0, 0.16, 0, -12);
        this.placeFootIK('R', -0.182, 0, -0.11, 6, 18);

        evalVecCurve(CURVE_PARRY_RHAND, u, vScratchR);
        this.rigLocalToWorld(vScratchR.x, vScratchR.y, vScratchR.z, vScratchP);
        this.worldDir(-0.9, -0.15, -0.25, vScratchQ);
        solveTwoBoneIK(this.bones, 'armR', 'elbowR', 'handR', vScratchP, vScratchQ);

        evalVecCurve(CURVE_PARRY_LHAND, u, vScratchR);
        this.rigLocalToWorld(vScratchR.x, vScratchR.y, vScratchR.z, vScratchP);
        this.worldDir(0.9, -0.15, -0.25, vScratchQ);
        solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);

        this.orientBlade(lerp(28, -58, clamp((burst + 0.55) / 1.55, 0, 1)), 28, -24 * burst, unfold);
        break;
      }

      case 'heavy': {
        // [P1-2] & [P2-1] Overhead grip raised above hood visor (clear face!) + left palm locked tightly to lower wooden hilt (<= 0.048m)
        const charge = keyCurve(CURVE_HEAVY_CHARGE, u);
        const cleave = keyCurve(CURVE_HEAVY_CLEAVE, u);
        unfold = keyCurve(CURVE_HEAVY_UNFOLD, u);

        this.bones.hips.position.y -= 0.075 * charge + 0.135 * cleave + 0.03;
        this.bones.hips.position.z += -0.045 * charge + 0.11 * cleave;
        this.rotDeg('hips', -5 * charge + 12 * cleave, -10 * charge + 8 * cleave, 0);
        this.rotDeg('spine', -10 * charge + 22 * cleave, -12 * charge + 10 * cleave, 0);
        this.rotDeg('chest', -7 * charge + 14 * cleave, -10 * charge + 8 * cleave, 0);
        // Turn head toward target so face & both eyes remain completely clear of raised right-overhead grip
        this.rotDeg('head', 4 * charge - 6 * cleave, 22 * charge - 6 * cleave, -4 * charge);
        this.rotDeg('tunicSkirt', -16 * (charge + cleave), 0, 0);

        // [P1-2] Flare cape shoulder & lapels upward/outward during overhead arm lift so teal sleeves never clip
        const armRaise = clamp(charge * 1.15 + (1 - cleave) * (u < 0.5 ? 0.35 : 0), 0, 1);
        this.poseCape(10 + 10 * cleave + 8 * charge, 0, 0, 5 * cleave);
        this.rotDeg('lapelL', -26 * armRaise - 8 * cleave, 14 * armRaise, 28 * armRaise + 8);
        this.rotDeg('lapelR', -26 * armRaise - 8 * cleave, -14 * armRaise, -28 * armRaise - 8);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.17, 0, 0.18 * cleave + 0.08, 0, -8);
        this.placeFootIK('R', -0.175, 0, -0.18 * (0.5 * charge + 0.8 * cleave), 12 * cleave, 12);

        // 1) Solve Right Hand to overhead charge -> front cleave path
        evalVecCurve(CURVE_HEAVY_RHAND, u, vScratchR);
        this.rigLocalToWorld(vScratchR.x, vScratchR.y, vScratchR.z, vScratchP);
        this.worldDir(-0.82, 0.05, -0.45, vScratchQ);
        solveTwoBoneIK(this.bones, 'armR', 'elbowR', 'handR', vScratchP, vScratchQ);

        // 2) Orient Blade first so we know exact world location of the lower wooden handle!
        const elev = keyCurve(CURVE_HEAVY_ELEV, u);
        this.orientBlade(lerp(-10, 2, cleave), elev, 12 * charge - 6 * cleave, unfold);

        // 3) [P2-1] Lock Left Palm directly onto lower wooden hilt (-0.044 rig units = 0.0347m <= 0.048m from right palm!)
        const twoHandBlend = smooth01(u / 0.12) * (1 - smooth01((u - 0.78) / 0.2));
        this.bones.blade.updateWorldMatrix(true, false);
        vScratchN.set(0.008, -0.004, -0.044); // lower wooden grip right above pommel
        this.bones.blade.localToWorld(vScratchN); // exact world target for moss.hero.palm.L!

        this.bones.blade.getWorldQuaternion(qScratchE);
        vScratchO.copy(this.palmLOffsetFromHandL).multiplyScalar(HERO_SCALE).applyQuaternion(qScratchE);
        vScratchN.sub(vScratchO); // exact handL wrist world target!

        this.rigLocalToWorld(0.3, 0.88, 0.14, vScratchP); // relaxed left hand fallback
        vScratchP.lerp(vScratchN, twoHandBlend);
        this.worldDir(0.82, 0.05, -0.45, vScratchQ);
        solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);
        if (twoHandBlend > 0.05) {
          this.bones.handL.getWorldQuaternion(qScratchF);
          qScratchF.slerp(qScratchE, twoHandBlend);
          forceWorldQuat(this.bones.handL, qScratchF);
        }
        break;
      }

      case 'hurt': {
        const rec = Math.pow(Math.sin(Math.PI * Math.max(0.02, u)), 0.65);
        this.bones.hips.position.y -= 0.085 * rec + 0.03;
        this.bones.hips.position.z -= 0.08 * rec;
        this.rotDeg('hips', -8 * rec, 12 * rec, 4 * rec);
        this.rotDeg('spine', -20 * rec, 14 * rec, -5 * rec);
        this.rotDeg('chest', -12 * rec, 10 * rec, -6 * rec);
        this.rotDeg('head', -14 * rec, -12 * rec, 8 * rec);

        // [P1-2] Collar/lapel/cape clearance during hurt recoil
        this.poseCape(16 * rec + 4, 12 * rec, 6 * rec, 4 * rec);
        this.rotDeg('lapelL', -22 * rec, 12 * rec, 26 * rec + 4);
        this.rotDeg('lapelR', -22 * rec, -12 * rec, -26 * rec - 4);

        this.rotDeg('armL', -18 * rec, 14 * rec, 22 * rec + 8);
        this.rotDeg('elbowL', -36 * rec - 16, 0, 0);
        this.rotDeg('armR', -14 * rec, -14 * rec, -20 * rec - 8);
        this.rotDeg('elbowR', -32 * rec - 18, 0, 0);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.17, 0, 0.13, -8 * rec, -6);
        this.placeFootIK('R', -0.17, 0, -0.09, 0, 10);
        this.orientBlade(-34, 56, -20, 0);
        break;
      }

      case 'drink': {
        const sip = keyCurve(CURVE_DRINK_SIP, u);
        sipAmount = Math.max(sipAmount, sip);
        this.bones.hips.position.y -= 0.032;
        this.rotDeg('hips', 1, -4, 0);
        this.rotDeg('spine', 2 - 4 * sip, 4 * sip, 0);
        this.rotDeg('chest', 1 - 5 * sip, 5 * sip, 0);
        this.rotDeg('head', -3 - 11 * sip, 6 * sip, -4 * sip);
        this.poseCape(4, 0, 0, 1);
        this.rotDeg('lapelL', -14 * sip, 8 * sip, 16 * sip + 4);
        this.rotDeg('lapelR', 2, -4, -4);

        this.rotDeg('armR', 12, -5, -10);
        this.rotDeg('elbowR', -22, 0, 0);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.152, 0, 0.075, 0, -3);
        this.placeFootIK('R', -0.154, 0, 0.02, 0, 5);

        this.bones.handL.getWorldPosition(vScratchP);
        vScratchR.set(0.055, 0.135, 0.25);
        this.bones.head.localToWorld(vScratchR);
        vScratchP.lerp(vScratchR, sip);
        this.worldDir(0.92, -0.18, 0.08, vScratchQ);
        solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);
        this.orientBlade(-24, 48, -12, 0);
        break;
      }

      case 'sit': {
        seatedAmount = 1;
        const br = Math.sin(u * TAU);
        this.bones.hips.position.y -= 0.245;
        this.bones.hips.position.z -= 0.295;
        this.rotDeg('hips', -6, 0, 0);
        this.rotDeg('spine', 16 + 1.5 * br, 0, 0);
        this.rotDeg('chest', -6 + 1.5 * br, 2 * br, 0);
        this.rotDeg('head', 4 + 1.5 * br, 6 * Math.sin(u * TAU), 2 * br);
        this.rotDeg('tunicSkirt', -38, 0, 0);

        this.poseCape(9, 0, 0, 1.5 * br);
        this.rotDeg('lapelL', -10, 6, 10);
        this.rotDeg('lapelR', -10, -6, -10);

        this.world.updateMatrixWorld(true);
        this.placeFootIK('L', 0.155, 0, 0.115, 0, -4);
        this.placeFootIK('R', -0.155, 0, 0.115, 0, 4);

        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          const xOff = side === 'R' ? -0.195 : 0.155;
          this.rigLocalToWorld(xOff, 0.625 + 0.008 * br, 0.04, vScratchP);
          this.worldDir(g * 0.85, -0.3, -0.45, vScratchQ);
          solveTwoBoneIK(this.bones, `arm${side}`, `elbow${side}`, `hand${side}`, vScratchP, vScratchQ);
        }
        // [P0-1] Tucked neatly downward-forward beside outer right knee (no sideways poke, clear of cape & ground)
        this.orientBlade(-8, -48, -14, 0);
        break;
      }

      case 'glideStart': {
        const launch = smooth01((u - 0.18) / 0.82);
        const crouch = u < 0.22 ? Math.sin((u / 0.22) * Math.PI) : 0;
        groundMode = u < 0.18 ? 'snapZero' : 'clampFloor';

        this.bones.hips.position.y += -0.09 * crouch + 0.22 * launch;
        this.rotDeg('hips', 8 * crouch - 6 * launch, 0, 0);
        this.rotDeg('spine', 16 * crouch + 12 * launch, 0, 0);
        this.rotDeg('chest', 6 * crouch + 5 * launch, 0, 0);
        this.rotDeg('head', -8 * launch, 0, 0);
        this.rotDeg('tunicSkirt', -22 * launch, 0, 0);

        // [P1-2] Cape shoulder & lapels lift cleanly with raised glide arms
        this.poseCape(8 + 11 * launch, 0, 0, 3 * launch);
        this.rotDeg('lapelL', -26 * launch, 14 * launch, 28 * launch + 4);
        this.rotDeg('lapelR', -26 * launch, -14 * launch, -28 * launch - 4);

        if (u < 0.18) {
          this.world.updateMatrixWorld(true);
          this.placeFootIK('L', 0.155, 0, 0.07, 0, 0);
          this.placeFootIK('R', -0.155, 0, 0.02, 0, 0);
        } else {
          for (const side of SIDES) {
            const g = side === 'L' ? 1 : -1;
            this.rotDeg(`thigh${side}`, -38 * launch, 0, g * 8 * launch);
            this.rotDeg(`shin${side}`, 56 * launch, 0, 0);
            this.rotDeg(`boot${side}`, -18 * launch, 0, 0);
          }
          this.world.updateMatrixWorld(true);
        }

        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.bones[`hand${side}`].getWorldPosition(vScratchP);
          this.rigLocalToWorld(g * 0.285, 1.52 + 0.36 * launch, 0.12, vScratchR);
          vScratchP.lerp(vScratchR, launch);
          this.worldDir(g * 0.88, -0.15, 0.42, vScratchQ);
          solveTwoBoneIK(this.bones, `arm${side}`, `elbow${side}`, `hand${side}`, vScratchP, vScratchQ);
        }
        // [P0-1] Outer-arc stow to outer left hip, hanging steeply downward-back (tail Z >= -0.19m >= -0.28m!)
        this.orientBlade(lerp(-24, 156, launch), lerp(46, -72, launch), lerp(-12, 18, launch), 0, launch);
        break;
      }

      case 'glide': {
        groundMode = 'clampFloor';
        const sway = Math.sin(u * TAU);
        const gust = Math.sin(u * TAU * 2 + 0.5);

        this.bones.hips.position.y += 0.24 + 0.024 * gust;
        this.rotDeg('hips', -8, 4 * sway, 5 * sway);
        this.rotDeg('spine', 14, -3 * sway, -6 * sway);
        this.rotDeg('chest', 5, 0, 4 * sway);
        this.rotDeg('head', -8, 6 * sway, -3 * sway);
        this.rotDeg('headSprout', -14 + 6 * gust, 0, -10 * sway);
        this.rotDeg('tunicSkirt', -26, 0, 4 * sway);

        // [P1-2] Cape & lapels clear raised overhead arms cleanly
        this.poseCape(18 + 2 * gust, -8 * sway, 6 * sway, 4 * gust);
        this.rotDeg('lapelL', -26, 14, 30);
        this.rotDeg('lapelR', -26, -14, -30);

        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.rotDeg(`thigh${side}`, -36 + g * 5 * sway, 0, g * 9);
          this.rotDeg(`shin${side}`, 50 - g * 4 * sway, 0, 0);
          this.rotDeg(`boot${side}`, -16, 0, 0);
        }

        this.world.updateMatrixWorld(true);
        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.rigLocalToWorld(g * 0.285, 1.9 - g * 0.03 * sway, 0.12, vScratchP);
          this.worldDir(g * 0.88, -0.15, 0.42, vScratchQ);
          solveTwoBoneIK(this.bones, `arm${side}`, `elbow${side}`, `hand${side}`, vScratchP, vScratchQ);
        }
        // [P0-1] Steeply downward outer-left-hip scabbard hang (Z >= -0.19m, zero front rib poke, zero rear cape poke)
        this.orientBlade(156, -72, 18, 0, 1);
        break;
      }

      case 'glideLand': {
        const descend = 1 - smooth01(u / 0.28);
        const cushion = keyCurve(CURVE_GLIDELAND_CUSHION, u);
        groundMode = u < 0.24 ? 'clampFloor' : 'snapZero';

        this.bones.hips.position.y += 0.18 * descend - 0.145 * cushion - 0.03 * (1 - descend);
        this.rotDeg('hips', 10 * cushion, 0, 0);
        this.rotDeg('spine', 16 * cushion + 4, 0, 0);
        this.rotDeg('chest', 9 * cushion + 2, 0, 0);
        this.rotDeg('head', 6 * cushion - 4, 0, 0);
        this.rotDeg('tunicSkirt', -20 * cushion, 0, 0);

        const armRelease = 1 - smooth01((u - 0.15) / 0.55);
        this.poseCape(15 * descend + 9 * cushion + 3, 0, 0, 3 * cushion);
        this.rotDeg('lapelL', -24 * armRelease - 6 * cushion, 12 * armRelease, 26 * armRelease + 6);
        this.rotDeg('lapelR', -24 * armRelease - 6 * cushion, -12 * armRelease, -26 * armRelease - 6);

        if (u < 0.24) {
          for (const side of SIDES) {
            const g = side === 'L' ? 1 : -1;
            this.rotDeg(`thigh${side}`, -26 * descend, 0, g * 6);
            this.rotDeg(`shin${side}`, 38 * descend, 0, 0);
            this.rotDeg(`boot${side}`, 14 * descend, 0, 0);
          }
          this.world.updateMatrixWorld(true);
        } else {
          this.world.updateMatrixWorld(true);
          this.placeFootIK('L', 0.165, 0, 0.095, 0, -4);
          this.placeFootIK('R', -0.165, 0, 0.01, 0, 5);
        }

        for (const side of SIDES) {
          const g = side === 'L' ? 1 : -1;
          this.rotDeg(`arm${side}`, 10 + 18 * cushion, g * 5, g * (10 + 10 * cushion));
          this.rotDeg(`elbow${side}`, -24 - 22 * cushion, 0, 0);
          if (armRelease > 0.01) {
            this.world.updateMatrixWorld(true);
            this.bones[`hand${side}`].getWorldPosition(vScratchP);
            this.rigLocalToWorld(g * 0.285, 1.5 + 0.32 * descend, 0.12, vScratchR);
            vScratchP.lerp(vScratchR, armRelease);
            this.worldDir(g * 0.88, -0.15, 0.42, vScratchQ);
            solveTwoBoneIK(this.bones, `arm${side}`, `elbow${side}`, `hand${side}`, vScratchP, vScratchQ);
          }
        }
        this.orientBlade(lerp(-24, 156, armRelease), lerp(46, -72, armRelease), lerp(-12, 18, armRelease), 0, armRelease);
        break;
      }

      case 'dead': {
        const fall = smooth01(u);
        groundMode = u > 0.72 ? 'snapZero' : 'clampFloor';
        this.rotDeg('roll', 76 * fall, 0, 14 * fall);
        this.bones.hips.position.y -= 0.16 * fall + 0.03;
        this.rotDeg('hips', 8 * fall, -10 * fall, 6 * fall);
        this.rotDeg('spine', 18 * fall, -8 * fall, 0);
        this.rotDeg('chest', 12 * fall, 0, -5 * fall);
        this.rotDeg('head', 16 * fall, -18 * fall, 8 * fall);

        this.poseCape(-6 * fall + 3, 0, 0, 0);
        this.rotDeg('lapelL', -16 * fall, 8 * fall, 20 * fall);
        this.rotDeg('lapelR', -16 * fall, -8 * fall, -20 * fall);

        this.rotDeg('armL', -22 * fall, 10 * fall, 26 * fall + 8);
        this.rotDeg('elbowL', -34 * fall - 14, 0, 0);
        this.rotDeg('armR', -16 * fall, -8 * fall, -22 * fall - 8);
        this.rotDeg('elbowR', -28 * fall - 16, 0, 0);

        this.rotDeg('thighL', -24 * fall, 0, 8 * fall);
        this.rotDeg('shinL', 38 * fall, 0, 0);
        this.rotDeg('thighR', -14 * fall, 0, -6 * fall);
        this.rotDeg('shinR', 26 * fall, 0, 0);
        this.world.updateMatrixWorld(true);
        this.orientBlade(-35, 22, -45 * fall, 0);
        break;
      }
    }

    if (sipAmount > 0.002 && clip !== 'drink') {
      this.bones.handL.getWorldPosition(vScratchP);
      vScratchR.set(0.055, 0.135, 0.25);
      this.bones.head.localToWorld(vScratchR);
      vScratchP.lerp(vScratchR, sipAmount);
      this.worldDir(0.92, -0.18, 0.08, vScratchQ);
      solveTwoBoneIK(this.bones, 'armL', 'elbowL', 'handL', vScratchP, vScratchQ);
    }

    this.alignGroundContact(groundMode);
    this.world.updateMatrixWorld(true);

    this.motionTelemetry.phase = clip;
    this.motionTelemetry.clip = clip;
    this.motionTelemetry.gait = u;
    this.motionTelemetry.heading = this.world.rotation.y;
    this.motionTelemetry.fold = unfold;
    this.motionTelemetry.seated = seatedAmount;
    this.motionTelemetry.sip = sipAmount;
    this.motionTelemetry.locomotion = clip === 'glide' || clip === 'glideStart' ? 'glide' : 'ground';
  }

  private initSimState(pawn: HeroPawnLike, state: HeroGameStateLike): void {
    this.simEpoch = state.epoch;
    this.simTick = -1;
    this.simX = pawn.x;
    this.simZ = pawn.z;
    this.simYaw = pawn.yaw;
    this.simLockedYaw = pawn.yaw;
    this.simBank = 0;
    this.simSpeed = 0;
    this.simPhase = 0.02;
    this.simPrevPhase = 'idle';
    this.simSitting = 0;
    this.simHelm = 0;
    this.simGlide = 0;
    this.simTravel = 'ground';
    this.simHeldEvent = -1;
    this.simGuardEvent = -1;
    this.simGuardKick = 0;
    this.simParryPulse = 0;
  }

  update(state: HeroGameStateLike, pawn: HeroPawnLike = state.hero): void {
    if (this.disposed) return;
    if (this.simEpoch !== state.epoch || Math.hypot(pawn.x - this.simX, pawn.z - this.simZ) > 1.8) {
      this.initSimState(pawn, state);
    }
    if (this.simTick === state.tick) return;
    const dt = this.simTick < 0 ? 1 / 60 : clamp((state.tick - this.simTick) / 60, 0, 0.1);
    this.simTick = state.tick;

    const dist = Math.hypot(pawn.x - this.simX, pawn.z - this.simZ);
    this.simX = pawn.x;
    this.simZ = pawn.z;

    const mode: 'ground' | 'helm' | 'glide' =
      pawn.locomotion ??
      (state.journey?.travel === 'boat'
        ? 'helm'
        : state.journey?.travel === 'glide'
          ? 'glide'
          : 'ground');
    const isHelm = mode === 'helm';
    const isGlide = mode === 'glide';
    const isVehicle = isHelm || isGlide;

    const wasTravel = this.simTravel;
    this.simTravel = mode;
    this.simHelm = lerp(this.simHelm, isHelm ? 1 : 0, 1 - Math.exp(-dt * 18));
    this.simGlide = lerp(this.simGlide, isGlide ? 1 : 0, 1 - Math.exp(-dt * 20));

    const phase = pawn.phase;
    const wasPhase = this.simPrevPhase;
    this.simPrevPhase = phase;
    if (phase === 'dodge' && wasPhase !== 'dodge') {
      this.simLockedYaw = pawn.yaw;
    }

    const desiredYaw =
      phase === 'attack' ? pawn.attackYaw : phase === 'dodge' ? this.simLockedYaw : pawn.yaw;
    const prevYaw = this.simYaw;
    this.simYaw = isVehicle
      ? desiredYaw
      : chaseAngle(
          this.simYaw,
          desiredYaw,
          dt * (phase === 'attack' ? 22 : phase === 'dodge' ? 38 : 17)
        );
    const turnRate = wrapAngle(prevYaw, this.simYaw) / Math.max(dt, 1 / 120);
    this.simBank = lerp(this.simBank, clamp(turnRate / 12, -1, 1), 1 - Math.exp(-dt * 14));

    this.world.position.set(pawn.x, pawn.y, pawn.z);
    this.world.rotation.y = this.simYaw;
    this.world.visible = true;
    this.world.updateMatrixWorld(true);

    this.simSpeed = lerp(
      this.simSpeed,
      (phase === 'dodge' ? 0 : pawn.speed) || 0,
      1 - Math.exp(-dt * 18)
    );

    if (state.events.length > 0) {
      const newestId = state.events[state.events.length - 1].id;
      for (let k = state.events.length - 1; k >= 0; k--) {
        const ev = state.events[k];
        if (ev.id <= this.simGuardEvent) break;
        if (ev.kind === 'parry' || ev.kind === 'tide-parry') {
          if (ev.source === 'hero' || ev.target === 'hero') this.simParryPulse = 1;
        } else if (ev.kind === 'block' && ev.target === 'hero') {
          this.simGuardKick = 1;
        }
      }
      this.simGuardEvent = newestId;
    }
    this.simGuardKick *= Math.exp(-dt * 11.5);
    this.simParryPulse = Math.max(0, this.simParryPulse - dt / 0.36);

    let progress = clamp(pawn.progress || 0, 0, 1);
    if (pawn.poseHold > 0 && phase === 'attack') {
      let evMatch: HeroFeedbackLike | undefined;
      for (let k = state.events.length - 1; k >= 0; k--) {
        const e = state.events[k];
        if (
          e.epoch === state.epoch &&
          e.source === 'hero' &&
          (e.kind === 'hit' || e.kind === 'interrupt') &&
          state.tick - e.tick < 6
        ) {
          evMatch = e;
          break;
        }
      }
      const holdId = evMatch?.id ?? -2 - pawn.actionId;
      if (this.simHeldEvent === holdId) {
        this.simYaw = this.simHeldYaw;
        this.world.rotation.y = this.simYaw;
        this.world.updateMatrixWorld(true);
        this.uHitFlash.value =
          pawn.hitFlash > 0 ? clamp(pawn.hitFlash / 0.11, 0, 1) : this.manualHitFlash;
        return;
      }
      this.simHeldEvent = holdId;
      this.simHeldYaw = this.simYaw;
      if (evMatch) {
        progress = clamp(
          (pawn.phaseT - (state.tick - evMatch.tick)) / Math.max(1, pawn.phaseDuration),
          0,
          1
        );
      }
    } else {
      this.simHeldEvent = -1;
    }

    const teaAge = state.tick - (pawn.drinkTick ?? -10000);
    const sip =
      !isVehicle &&
      (phase === 'idle' || phase === 'walk' || phase === 'rest') &&
      teaAge >= 0 &&
      teaAge < 24
        ? keyCurve(CURVE_LIVE_TEA, teaAge)
        : 0;

    // Pre-allocated static options scratch (0 per-frame allocations)
    sampleOptsScratch.normalized = false;
    sampleOptsScratch.variant = pawn.variant;
    sampleOptsScratch.sipOverlay = sip;

    if (isGlide) {
      this.sampleClip('glide', state.elapsed, sampleOptsScratch);
    } else if (isHelm) {
      this.applyHelmPose(state.elapsed);
    } else if (wasTravel === 'glide' && !isGlide && pawn.grounded) {
      sampleOptsScratch.normalized = true;
      this.sampleClip('glideLand', 0.65, sampleOptsScratch);
    } else if (phase === 'dead') {
      sampleOptsScratch.normalized = true;
      this.sampleClip('dead', progress, sampleOptsScratch);
    } else if (phase === 'hurt') {
      sampleOptsScratch.normalized = true;
      this.sampleClip('hurt', progress, sampleOptsScratch);
    } else if (phase === 'dodge') {
      sampleOptsScratch.normalized = true;
      this.sampleClip('dodge', progress, sampleOptsScratch);
    } else if (phase === 'charge') {
      const chargeU = clamp((pawn.phaseT + 2) / 14, 0, 1) * 0.34;
      sampleOptsScratch.normalized = true;
      this.sampleClip('heavy', chargeU, sampleOptsScratch);
    } else if (phase === 'attack') {
      sampleOptsScratch.normalized = true;
      if (pawn.phaseDuration >= 28) {
        this.sampleClip('heavy', lerp(0.34, 1.0, progress), sampleOptsScratch);
      } else {
        this.sampleClip('attack', progress, sampleOptsScratch);
      }
    } else if (phase === 'guard') {
      if (this.simParryPulse > 0.02) {
        sampleOptsScratch.normalized = true;
        this.sampleClip('parry', 1 - this.simParryPulse, sampleOptsScratch);
      } else {
        this.sampleClip('guard', state.elapsed, sampleOptsScratch);
      }
    } else if (phase === 'rest') {
      this.simSitting = clamp(this.simSitting + dt * 4.5, 0, 1);
      if (this.simSitting > 0.25) {
        this.sampleClip('sit', state.elapsed, sampleOptsScratch);
      } else {
        this.sampleClip('idle', state.elapsed, sampleOptsScratch);
      }
    } else {
      this.simSitting = Math.max(0, this.simSitting - dt * 5.5);
      const moving = dist > 0.00035 && pawn.grounded && this.simSpeed > 0.12;
      if (moving) {
        const stride = this.simSpeed >= 2.4 ? 1.22 : 0.96;
        this.simPhase = mod1(this.simPhase + dist / stride, 1);
        sampleOptsScratch.normalized = true;
        this.sampleClip(this.simSpeed >= 2.4 ? 'run' : 'walk', this.simPhase, sampleOptsScratch);
      } else if (Math.abs(this.simBank) > 0.45 && pawn.grounded) {
        sampleOptsScratch.normalized = true;
        this.sampleClip('turn', mod1(state.elapsed * 1.4, 1), sampleOptsScratch);
      } else if (sip > 0.02) {
        sampleOptsScratch.normalized = true;
        this.sampleClip('drink', clamp(teaAge / 24, 0, 1), sampleOptsScratch);
      } else {
        this.sampleClip('idle', state.elapsed, sampleOptsScratch);
      }
    }

    this.uHitFlash.value =
      pawn.hitFlash > 0 ? clamp(pawn.hitFlash / 0.12, 0, 1) : this.manualHitFlash;
    this.motionTelemetry.phase = phase;
    this.motionTelemetry.heading = this.simYaw;
    this.motionTelemetry.sip = sip;
    this.motionTelemetry.locomotion = mode;
  }

  private applyHelmPose(elapsed: number): void {
    this.resetBonesToRest();
    const sway = Math.sin(elapsed * 1.8);
    this.bones.hips.position.y -= 0.075;
    this.rotDeg('hips', 3, 0, 2 * sway);
    this.rotDeg('spine', 12, 0, -2 * sway);
    this.rotDeg('chest', 4, 0, 0);
    this.rotDeg('head', -4, 3 * sway, 0);
    this.poseCape(8 + 2 * sway, 0, 0, 2 * sway);
    this.rotDeg('lapelL', -12, 8, 14);
    this.rotDeg('lapelR', -12, -8, -14);

    this.world.updateMatrixWorld(true);
    this.placeFootIK('L', 0.195, 0, 0.085, 0, -6);
    this.placeFootIK('R', -0.195, 0, 0.015, 0, 6);

    for (const side of SIDES) {
      const g = side === 'L' ? 1 : -1;
      this.rigLocalToWorld(g * 0.22, 1.05 + g * 0.03 * this.simBank, 0.31, vScratchP);
      this.worldDir(g * 0.78, -0.35, -0.3, vScratchQ);
      solveTwoBoneIK(this.bones, `arm${side}`, `elbow${side}`, `hand${side}`, vScratchP, vScratchQ);
    }
    this.orientBlade(156, -72, 18, 0, 1);
    this.alignGroundContact('snapZero');
    this.world.updateMatrixWorld(true);
    this.motionTelemetry.clip = 'helm';
    this.motionTelemetry.fold = 0;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.primaryMesh.geometry.dispose();
    this.trimMesh.geometry.dispose();
    this.primaryMaterial.dispose();
    this.trimMaterial.dispose();
    this.skeleton.dispose();
    this.world.clear();
  }
}

const sampleOptsScratch: { normalized: boolean; variant: number; sipOverlay: number } = {
  normalized: false,
  variant: 0,
  sipOverlay: 0
};

export function createHeroRig(options?: HeroRigOptions): HeroRig {
  return new HeroRig(options);
}

export const heroActor: AuthoredHeroContract = Object.freeze({
  schema: ACTOR_ADAPTER_ABI,
  originalSource:
    'src/content/shared/actors/hero/HeroRig.ts (100% original procedural origami Three.js SkinnedMesh sculpture authored for Ripple Archipelago A001)',
  rights: 'Apache-2.0',
  create: () => new HeroRig()
});
