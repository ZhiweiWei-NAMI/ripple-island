import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type TideParryEventKind = 'block' | 'tide-parry' | 'reflect' | 'reflect-contact';

export interface TideParryHeroState {
  readonly phase: string;
  readonly phaseT?: number;
  readonly progress?: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
}

export interface TideParryJourneyState {
  readonly skills: readonly string[];
}

export interface TideParryFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source?: 'hero' | 'boss' | 'world';
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: number;
  readonly nx?: number;
  readonly nz?: number;
}

export interface TideParryRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: TideParryHeroState;
  readonly journey?: TideParryJourneyState;
  readonly events: readonly TideParryFeedbackEvent[];
}

export interface TideParryRuntime {
  readonly state: TideParryRuntimeState;
  readonly quality: FXQuality;
}

export interface SkillInk {
  tri: (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: string,
    opacity: number,
    ba?: number,
    ca?: number
  ) => void;
  quad: (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: string,
    opacity: number,
    end?: number
  ) => void;
}

export interface TideParryInkParams {
  readonly mode: 'guard' | TideParryEventKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw: number;
  readonly open?: number;
  readonly ageTicks?: number;
  readonly low?: boolean;
  readonly camForward?: THREE.Vector3 | null;
  readonly camRight?: THREE.Vector3 | null;
  readonly camUp?: THREE.Vector3 | null;
}

export interface TideParryAssetSpec {
  readonly schema: string;
  readonly id: string;
  readonly code: string;
  readonly fxSlot: string;
  readonly displayName: string;
  readonly island: string;
  readonly category: string;
  readonly targetPath: string;
  readonly anchorsConsumed: readonly string[];
  readonly eventsConsumed: readonly string[];
  readonly stateSignalsRead: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly guardOpenRampTicks: number;
    readonly guardMinOpenThreshold: number;
    readonly blockTicks: number;
    readonly tideParryTicks: number;
    readonly parryStarTicks: number;
    readonly reflectArrowTicks: number;
    readonly reflectContactTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly scrapLifetimeSecReflect: readonly [number, number];
    readonly scrapLifetimeSecBlock: readonly [number, number];
  };
  readonly budgets: {
    readonly guardRibsLow: number;
    readonly guardRibsHigh: number;
    readonly parryCameraDepthBiasMeters: number;
    readonly reflectContactDepthBiasMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxScraps: number;
    readonly highMaxScraps: number;
    readonly scrapsPerReflectContactLow: number;
    readonly scrapsPerReflectContactHigh: number;
    readonly scrapsPerParryLow: number;
    readonly scrapsPerParryHigh: number;
    readonly scrapsPerBlockLow: number;
    readonly scrapsPerBlockHigh: number;
    readonly scrapTrianglesPerInstance: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly markRingCapacity: number;
    readonly materials: number;
  };
}

export interface TideParryOptions {
  readonly quality?: FXQuality;
}

export interface TideParryStats {
  readonly guardOpen: number;
  readonly activeMarks: number;
  readonly activeScraps: number;
  readonly activeInkTriangles: number;
  readonly activeTriangles: number;
  readonly drawCalls: number;
  readonly materials: number;
  readonly quality: FXQuality;
}

const enum TideMarkCode {
  Block = 1,
  Parry = 2,
  Reflect = 3,
  ReflectContact = 4
}

interface TideMarkSlot {
  active: boolean;
  code: TideMarkCode;
  spawnTick: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
}

interface NacreScrapSlot {
  active: boolean;
  ageSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
}

interface PreallocUpdateRange {
  start: number;
  count: number;
}

const SPEC = assetSpecJson as unknown as TideParryAssetSpec;
const PALETTE = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGETS = SPEC.budgets;

const NACRE_SCRAP_COLORS = [
  PALETTE.nacreTeal,
  PALETTE.nacreLilac,
  PALETTE.nacrePearlCream,
  PALETTE.reflectCrackMint
] as const;

const BLOCK_SCRAP_COLORS = [
  PALETTE.blockMatteSand,
  PALETTE.blockCreasePale,
  PALETTE.blockMatteOlive
] as const;

const COLOR_CACHE = new Map<string, THREE.Color>();
function getCachedColor(hex: string): THREE.Color {
  let c = COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    COLOR_CACHE.set(hex, c);
  }
  return c;
}
for (const hex of Object.values(PALETTE)) {
  getCachedColor(hex);
}

function setAttrUpdateRange(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  rangeSlot: PreallocUpdateRange,
  count: number
): void {
  if ('updateRanges' in attr) {
    rangeSlot.start = 0;
    rangeSlot.count = count;
    attr.updateRanges.length = 1;
    attr.updateRanges[0] = rangeSlot;
  }
  attr.needsUpdate = true;
}

function clamp(v: number, lo = 0, hi = 1): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth01(v: number): number {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
}

function peakHold(age: number, hold: number, end: number): number {
  return 1 - smooth01((age - hold) / Math.max(0.001, end - hold));
}

let _rngState = 0x741c9e23;
function seedRng(seed: number): void {
  const s = (seed | 0) ^ 0x9e3779b9;
  _rngState = s === 0 ? 0x517cc1b7 : s;
}
function nextRng(): number {
  let x = _rngState | 0;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngState = x;
  return ((x >>> 0) % 100000) / 100000;
}

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _p4 = new THREE.Vector3();
const _p5 = new THREE.Vector3();
const _p6 = new THREE.Vector3();
const _strokeSide = new THREE.Vector3();
const _strokeDiff = new THREE.Vector3();
const _strokeA0 = new THREE.Vector3();
const _strokeA1 = new THREE.Vector3();
const _strokeB0 = new THREE.Vector3();
const _strokeB1 = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

const _camDir = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camUp = new THREE.Vector3();

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _instColor = new THREE.Color();

function setLocalPt(
  out: THREE.Vector3,
  ox: number,
  oy: number,
  oz: number,
  yaw: number,
  side: number,
  up: number,
  fwd: number
): THREE.Vector3 {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  out.set(ox + cy * side + sy * fwd, oy + up, oz - sy * side + cy * fwd);
  return out;
}

function emitStroke(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  color: string,
  alpha: number,
  normal: THREE.Vector3,
  endAlpha = alpha
): void {
  _strokeDiff.subVectors(b, a);
  _strokeSide.crossVectors(_strokeDiff, normal);
  const lenSq = _strokeSide.lengthSq();
  if (lenSq < 1e-7) return;
  _strokeSide.multiplyScalar((width * 0.5) / Math.sqrt(lenSq));
  _strokeA0.copy(a).add(_strokeSide);
  _strokeA1.copy(a).sub(_strokeSide);
  _strokeB0.copy(b).sub(_strokeSide);
  _strokeB1.copy(b).add(_strokeSide);
  ink.quad(_strokeA0, _strokeA1, _strokeB0, _strokeB1, color, alpha, endAlpha);
}

export function computeTideGuardOpen(
  hero: TideParryHeroState,
  journey?: TideParryJourneyState | null
): number {
  const hasTide = journey ? journey.skills.includes('tide') : false;
  if (!hasTide || hero.phase !== 'guard') {
    return 0;
  }
  if (hero.phaseT !== undefined) {
    return clamp((hero.phaseT + 1) / TIMING.guardOpenRampTicks, 0, 1);
  }
  if (hero.progress !== undefined) {
    return clamp(hero.progress * 4.0, 0.25, 1);
  }
  return 1;
}

export function emitTideParryInk(ink: SkillInk, params: TideParryInkParams): void {
  const low = params.low ?? false;
  const ox = params.x;
  const oy = params.y;
  const oz = params.z;
  const yaw = params.yaw;

  if (params.mode === 'guard') {
    const open = clamp(params.open ?? 0, 0, 1);
    if (open <= TIMING.guardMinOpenThreshold) return;
    const ribs = low ? BUDGETS.guardRibsLow : BUDGETS.guardRibsHigh;
    const alpha = smooth01(open);

    let hasPrev = false;
    let prevTopX = 0,
      prevTopY = 0,
      prevTopZ = 0;
    let prevFoldX = 0,
      prevFoldY = 0,
      prevFoldZ = 0;
    let prevBaseX = 0,
      prevBaseY = 0,
      prevBaseZ = 0;

    for (let j = 0; j <= ribs; j++) {
      const u = j / ribs;
      const s = u * 2 - 1;
      const arch = Math.sqrt(Math.max(0, 1 - s * s));
      const scallop = (j % 2 === 0 ? 0.026 : -0.018) * open;
      const side = s * 0.42 * open;
      const front = 0.26 + 0.30 * arch * open + scallop;

      setLocalPt(_p0, ox, oy, oz, yaw, side, 0.78 + open * (0.24 + 0.24 * arch), front - 0.042);
      setLocalPt(_p1, ox, oy, oz, yaw, side, 0.82 + 0.13 * arch, front + 0.038);
      setLocalPt(_p2, ox, oy, oz, yaw, side, 0.76 - open * (0.20 + 0.17 * arch), front - 0.066);

      if (hasPrev) {
        _p3.set(prevTopX, prevTopY, prevTopZ);
        _p4.set(prevFoldX, prevFoldY, prevFoldZ);
        _p5.set(prevBaseX, prevBaseY, prevBaseZ);

        ink.quad(_p5, _p2, _p1, _p4, j % 2 === 0 ? PALETTE.nacreTealDeep : PALETTE.nacreLilacMid, alpha * 0.28);
        ink.quad(_p4, _p1, _p0, _p3, j % 2 === 0 ? PALETTE.nacreTeal : PALETTE.nacreLilac, alpha * 0.34);

        emitStroke(ink, _p3, _p0, 0.024, PALETTE.paperCutEdge, alpha * 0.94, _yAxis);
        emitStroke(ink, _p5, _p2, 0.016, PALETTE.shellRimBacking, alpha * 0.76, _yAxis);
      }

      prevTopX = _p0.x;
      prevTopY = _p0.y;
      prevTopZ = _p0.z;
      prevFoldX = _p1.x;
      prevFoldY = _p1.y;
      prevFoldZ = _p1.z;
      prevBaseX = _p2.x;
      prevBaseY = _p2.y;
      prevBaseZ = _p2.z;
      hasPrev = true;
    }
    return;
  }

  const age = params.ageTicks ?? 0;

  if (params.mode === 'block') {
    // Compressed matte olive-sand shield: clearly distinct from successful parry, 0 star
    if (age < 0 || age > TIMING.blockTicks) return;
    const f = peakHold(age, 3.0, TIMING.blockTicks);
    if (f <= 0.01) return;
    const recoil = 0.055 * (1 - smooth01(age / 6.0));
    const panels = 4;

    for (let i = 0; i < panels; i++) {
      const u0 = i / panels;
      const u1 = (i + 1) / panels;
      const s0 = (u0 * 2 - 1) * 0.34;
      const s1 = (u1 * 2 - 1) * 0.34;
      const f0 = 0.26 - recoil + Math.cos(s0 * 2.4) * 0.08;
      const f1 = 0.26 - recoil + Math.cos(s1 * 2.4) * 0.08;

      setLocalPt(_p0, ox, oy, oz, yaw, s0, 1.04, f0);
      setLocalPt(_p1, ox, oy, oz, yaw, s0, 0.56, f0 - 0.03);
      setLocalPt(_p2, ox, oy, oz, yaw, s1, 0.56, f1 - 0.03);
      setLocalPt(_p3, ox, oy, oz, yaw, s1, 1.04, f1);

      ink.quad(
        _p0,
        _p1,
        _p2,
        _p3,
        i % 2 === 0 ? PALETTE.blockMatteOlive : PALETTE.blockMatteSand,
        f * 0.78
      );
      emitStroke(ink, _p0, _p3, 0.022, PALETTE.blockCreasePale, f * 0.88, _yAxis);
      emitStroke(ink, _p1, _p2, 0.018, PALETTE.blockDarkBacking, f * 0.82, _yAxis);
    }
    return;
  }

  if (params.mode === 'tide-parry') {
    // Double-fold cyan return brackets + tight 0.26m-biased 4-point star hugging outer scallop arch
    if (age < 0 || age > TIMING.tideParryTicks) return;
    const f = peakHold(age, 3.5, TIMING.tideParryTicks);
    if (f <= 0.01) return;
    const spread = smooth01((age + 0.5) / 6.5);

    const bias = BUDGETS.parryCameraDepthBiasMeters;
    const bx = ox - (params.camForward ? params.camForward.x * bias : -Math.sin(yaw) * bias);
    const by = oy - (params.camForward ? params.camForward.y * bias : 0);
    const bz = oz - (params.camForward ? params.camForward.z * bias : -Math.cos(yaw) * bias);

    for (let side = -1; side <= 1; side += 2) {
      const span = 0.24 + 0.18 * spread;
      setLocalPt(_p0, bx, by, bz, yaw, side * (span * 0.45), 1.16, 0.16);
      setLocalPt(_p1, bx, by, bz, yaw, side * span, 0.88, 0.26);
      setLocalPt(_p2, bx, by, bz, yaw, side * (span * 0.48), 0.58, 0.15);

      // Dark teal-ink backing outline (#2D535C) guarantees high contrast on bright sand & dark moss (#242A31)
      emitStroke(ink, _p0, _p1, 0.052, PALETTE.parryInkOutline, f * 0.84, _yAxis);
      emitStroke(ink, _p1, _p2, 0.052, PALETTE.parryInkOutline, f * 0.84, _yAxis);

      emitStroke(ink, _p0, _p1, 0.032, PALETTE.parryBracketCyan, f * 0.96, _yAxis);
      emitStroke(ink, _p1, _p2, 0.032, PALETTE.parryBracketCyan, f * 0.96, _yAxis);

      // Second inner return fold
      setLocalPt(_p3, bx, by, bz, yaw, side * (span * 0.26), 1.06, 0.20);
      setLocalPt(_p4, bx, by, bz, yaw, side * (span * 0.68), 0.88, 0.29);
      setLocalPt(_p5, bx, by, bz, yaw, side * (span * 0.28), 0.68, 0.19);
      emitStroke(ink, _p3, _p4, 0.022, PALETTE.paperCutEdge, f * 0.92, _yAxis);
      emitStroke(ink, _p4, _p5, 0.022, PALETTE.parryBracketTeal, f * 0.88, _yAxis);
    }

    if (age <= TIMING.parryStarTicks) {
      const sf = peakHold(age, 2.0, TIMING.parryStarTicks);
      const arm = 0.22 * (0.75 + 0.35 * smooth01(age / 4.0));
      const waist = arm * 0.24;
      setLocalPt(_p0, bx, by, bz, yaw, 0, 0.88, 0.28);
      setLocalPt(_p1, bx, by, bz, yaw, 0, 0.88 + arm, 0.28);
      setLocalPt(_p2, bx, by, bz, yaw, arm, 0.88, 0.28);
      setLocalPt(_p3, bx, by, bz, yaw, 0, 0.88 - arm, 0.28);
      setLocalPt(_p4, bx, by, bz, yaw, -arm, 0.88, 0.28);
      setLocalPt(_p5, bx, by, bz, yaw, waist, 0.88 + waist, 0.28);
      setLocalPt(_p6, bx, by, bz, yaw, waist, 0.88 - waist, 0.28);

      ink.tri(_p0, _p1, _p5, PALETTE.parryStarWhite, sf * 0.98);
      ink.tri(_p0, _p5, _p2, PALETTE.nacreTeal, sf * 0.94);
      ink.tri(_p0, _p2, _p6, PALETTE.parryStarWhite, sf * 0.98);
      ink.tri(_p0, _p6, _p3, PALETTE.nacreLilac, sf * 0.94);

      setLocalPt(_p5, bx, by, bz, yaw, -waist, 0.88 - waist, 0.28);
      setLocalPt(_p6, bx, by, bz, yaw, -waist, 0.88 + waist, 0.28);
      ink.tri(_p0, _p3, _p5, PALETTE.parryStarWhite, sf * 0.98);
      ink.tri(_p0, _p5, _p4, PALETTE.nacreTeal, sf * 0.94);
      ink.tri(_p0, _p4, _p6, PALETTE.parryStarWhite, sf * 0.98);
      ink.tri(_p0, _p6, _p1, PALETTE.nacreLilac, sf * 0.94);
    }
    return;
  }

  if (params.mode === 'reflect') {
    // Crisp folded return chevron at reflection launch (live projectile stays in journey.projectiles)
    if (age < 0 || age > TIMING.reflectArrowTicks) return;
    const f = peakHold(age, 2.5, TIMING.reflectArrowTicks);
    if (f <= 0.01) return;
    const push = 0.18 + 0.34 * smooth01(age / TIMING.reflectArrowTicks);

    setLocalPt(_p0, ox, oy, oz, yaw, 0, 0.04, push + 0.32);
    setLocalPt(_p1, ox, oy, oz, yaw, -0.22, 0.02, push + 0.04);
    setLocalPt(_p2, ox, oy, oz, yaw, 0, 0.06, push + 0.14);
    setLocalPt(_p3, ox, oy, oz, yaw, 0.22, 0.02, push + 0.04);

    ink.tri(_p0, _p1, _p2, PALETTE.reflectArrowCyan, f * 0.96);
    ink.tri(_p0, _p2, _p3, PALETTE.reflectArrowDeep, f * 0.92);
    emitStroke(ink, _p1, _p0, 0.022, PALETTE.paperCutEdge, f * 0.94, _yAxis);
    emitStroke(ink, _p0, _p3, 0.022, PALETTE.paperCutEdge, f * 0.94, _yAxis);
    return;
  }

  // params.mode === 'reflect-contact': pearl-shatter fracture lines at reflected hit XYZ
  if (age < 0 || age > TIMING.reflectContactTicks) return;
  const f = peakHold(age, 2.5, TIMING.reflectContactTicks);
  if (f <= 0.01) return;
  const burst = smooth01((age + 0.5) / 6.0);

  const bias = BUDGETS.reflectContactDepthBiasMeters;
  const bx = ox - (params.camForward ? params.camForward.x * bias : 0);
  const by = oy - (params.camForward ? params.camForward.y * bias : 0);
  const bz = oz - (params.camForward ? params.camForward.z * bias : 0);

  const rx = params.camRight ? params.camRight.x : Math.cos(yaw);
  const ry = params.camRight ? params.camRight.y : 0;
  const rz = params.camRight ? params.camRight.z : -Math.sin(yaw);
  const ux = params.camUp ? params.camUp.x : 0;
  const uy = params.camUp ? params.camUp.y : 1;
  const uz = params.camUp ? params.camUp.z : 0;

  const rays = low ? 5 : 6;
  for (let i = 0; i < rays; i++) {
    const a = (i / rays) * Math.PI * 2 + 0.28;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const dx = rx * ca + ux * sa;
    const dy = ry * ca + uy * sa;
    const dz = rz * ca + uz * sa;
    const px = -rx * sa + ux * ca;
    const py = -ry * sa + uy * ca;
    const pz = -rz * sa + uz * ca;

    const r0 = 0.05 + 0.08 * burst;
    const r1 = 0.24 + 0.22 * burst + (i % 2 === 0 ? 0.06 : 0.0);
    const w = 0.032 * (1 - 0.45 * burst);

    _p0.set(bx + dx * r0, by + dy * r0, bz + dz * r0);
    _p1.set(bx + dx * ((r0 + r1) * 0.5) + px * w, by + dy * ((r0 + r1) * 0.5) + py * w, bz + dz * ((r0 + r1) * 0.5) + pz * w);
    _p2.set(bx + dx * r1, by + dy * r1, bz + dz * r1);
    _p3.set(bx + dx * ((r0 + r1) * 0.5) - px * w, by + dy * ((r0 + r1) * 0.5) - py * w, bz + dz * ((r0 + r1) * 0.5) - pz * w);

    ink.tri(_p0, _p1, _p2, i % 2 === 0 ? PALETTE.paperCutEdge : PALETTE.reflectCrackMint, f * 0.96);
    ink.tri(_p0, _p2, _p3, i % 2 === 0 ? PALETTE.nacreLilac : PALETTE.nacreTeal, f * 0.90);
  }
}

/**
 * 5-triangle folded nacre shell scrap geometry.
 * Winding [A, F, B]..[E, F, A] is strictly CCW around apex F so 5/5 normals face +Y and tone <= 1.0.
 */
function createFiveFacetNacreGeometry(): THREE.BufferGeometry {
  const A: readonly [number, number, number] = [-0.68, -0.03, -0.26];
  const B: readonly [number, number, number] = [-0.15, 0.04, -0.56];
  const C: readonly [number, number, number] = [0.68, 0.05, -0.16];
  const D: readonly [number, number, number] = [0.51, -0.04, 0.32];
  const E: readonly [number, number, number] = [-0.37, -0.06, 0.46];
  const F: readonly [number, number, number] = [-0.02, 0.24, 0.02];

  const facets: ReadonlyArray<
    readonly [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      number
    ]
  > = [
    [A, F, B, 1.0],
    [B, F, C, 0.96],
    [C, F, D, 0.80],
    [D, F, E, 0.72],
    [E, F, A, 0.88]
  ];

  const positions = new Float32Array(facets.length * 3 * 3);
  const colors = new Float32Array(facets.length * 3 * 3);
  let ptr = 0;

  for (let i = 0; i < facets.length; i++) {
    const [pA, pB, pC, rawTone] = facets[i];
    const tone = rawTone > 1.0 ? 1.0 : rawTone;
    const pts = [pA, pB, pC];
    for (let k = 0; k < 3; k++) {
      positions[ptr] = pts[k][0];
      positions[ptr + 1] = pts[k][1];
      positions[ptr + 2] = pts[k][2];
      colors[ptr] = tone;
      colors[ptr + 1] = tone;
      colors[ptr + 2] = tone * 0.98;
      ptr += 3;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

class TideInkStream implements SkillInk {
  public readonly mesh: THREE.Mesh;
  public readonly geometry: THREE.BufferGeometry;
  public readonly material: THREE.MeshBasicMaterial;
  private readonly maxVertices: number;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly posRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly colRange: PreallocUpdateRange = { start: 0, count: 0 };
  private vertexCount = 0;

  public constructor(maxVertices: number) {
    this.maxVertices = maxVertices;
    this.positions = new Float32Array(maxVertices * 3);
    this.colors = new Float32Array(maxVertices * 4);
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 4);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 1.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      toneMapped: true
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx-tide-parry-ink';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 17;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  public get activeTriangles(): number {
    return Math.floor(this.vertexCount / 3);
  }

  public tri(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: string,
    opacity: number,
    ba = opacity,
    ca = opacity
  ): void {
    if (opacity <= 0.004 && ba <= 0.004 && ca <= 0.004) return;
    if (this.vertexCount + 3 > this.maxVertices) return;
    const rgb = getCachedColor(color);
    this.writeVertex(a, rgb, opacity);
    this.writeVertex(b, rgb, ba);
    this.writeVertex(c, rgb, ca);
  }

  public quad(
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: string,
    opacity: number,
    end = opacity
  ): void {
    this.tri(a, b, c, color, opacity, opacity, end);
    this.tri(a, c, d, color, opacity, end, end);
  }

  private writeVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const i3 = this.vertexCount * 3;
    const i4 = this.vertexCount * 4;
    this.positions[i3] = p.x;
    this.positions[i3 + 1] = p.y;
    this.positions[i3 + 2] = p.z;
    this.colors[i4] = c.r;
    this.colors[i4 + 1] = c.g;
    this.colors[i4 + 2] = c.b;
    this.colors[i4 + 3] = clamp(a, 0, 1);
    this.vertexCount += 1;
  }

  public end(): void {
    this.geometry.setDrawRange(0, this.vertexCount);
    if (this.vertexCount > 0) {
      setAttrUpdateRange(this.posAttr, this.posRange, this.vertexCount * 3);
      setAttrUpdateRange(this.colAttr, this.colRange, this.vertexCount * 4);
    }
    this.mesh.visible = this.vertexCount > 0;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class TideParryFX {
  public readonly group: THREE.Group;
  private quality: FXQuality;
  private readonly ink: TideInkStream;
  private readonly scrapGeometry: THREE.BufferGeometry;
  private readonly scrapMaterial: THREE.MeshLambertMaterial;
  private readonly scrapMesh: THREE.InstancedMesh;
  private readonly scrapPool: NacreScrapSlot[];
  private readonly scrapMatRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly scrapColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly marks: TideMarkSlot[];

  private guardX = 0;
  private guardY = 0;
  private guardZ = 0;
  private guardYaw = 0;
  private guardOpen = 0;

  private markCursor = 0;
  private scrapCursor = 0;
  private activeMarkCount = 0;
  private activeScrapCount = 0;

  private lastTick = -1;
  private lastEpoch = -1;
  private lastConsumedEventId = -1;

  public constructor(options: TideParryOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.group = new THREE.Group();
    this.group.name = 'fx-A101-tide-parry';

    this.ink = new TideInkStream(BUDGETS.inkMaxVerticesHigh);
    this.group.add(this.ink.mesh);

    this.scrapGeometry = createFiveFacetNacreGeometry();
    this.scrapMaterial = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      flatShading: true,
      toneMapped: true
    });

    this.scrapMesh = new THREE.InstancedMesh(
      this.scrapGeometry,
      this.scrapMaterial,
      BUDGETS.highMaxScraps
    );
    this.scrapMesh.name = 'fx-tide-parry-nacre-scraps';
    this.scrapMesh.count = 0;
    this.scrapMesh.frustumCulled = false;
    this.scrapMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const colorArray = new Float32Array(BUDGETS.highMaxScraps * 3);
    this.scrapMesh.instanceColor = new THREE.InstancedBufferAttribute(colorArray, 3);
    this.scrapMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scrapMesh.visible = false;
    this.group.add(this.scrapMesh);

    this.scrapPool = [];
    for (let i = 0; i < BUDGETS.highMaxScraps; i++) {
      this.scrapPool.push({
        active: false,
        ageSec: 0,
        lifeSec: 0.4,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotX: 0,
        rotY: 0,
        rotZ: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        scale: 0.06
      });
    }

    this.marks = [];
    for (let i = 0; i < BUDGETS.markRingCapacity; i++) {
      this.marks.push({
        active: false,
        code: TideMarkCode.Parry,
        spawnTick: -999,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0
      });
    }
  }

  public setQuality(quality: FXQuality): void {
    this.quality = quality;
  }

  public setGuardPose(x: number, y: number, z: number, yaw: number, open: number): void {
    this.guardX = x;
    this.guardY = y;
    this.guardZ = z;
    this.guardYaw = yaw;
    this.guardOpen = clamp(open, 0, 1);
  }

  public clear(): void {
    this.guardOpen = 0;
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].active = false;
    }
    for (let i = 0; i < this.scrapPool.length; i++) {
      this.scrapPool[i].active = false;
    }
    this.activeMarkCount = 0;
    this.activeScrapCount = 0;
    this.scrapMesh.count = 0;
    this.scrapMesh.visible = false;
    this.ink.begin();
    this.ink.end();
  }

  public triggerEvent(ev: TideParryFeedbackEvent, fallbackYaw = 0): void {
    const code =
      ev.kind === 'block'
        ? TideMarkCode.Block
        : ev.kind === 'tide-parry'
          ? TideMarkCode.Parry
          : ev.kind === 'reflect'
            ? TideMarkCode.Reflect
            : ev.kind === 'reflect-contact'
              ? TideMarkCode.ReflectContact
              : 0;
    if (code === 0) return;

    const slot = this.marks[this.markCursor % this.marks.length];
    this.markCursor = (this.markCursor + 1) % this.marks.length;
    slot.active = true;
    slot.code = code;
    slot.spawnTick = ev.tick;
    slot.x = ev.x;
    slot.y = ev.y;
    slot.z = ev.z;
    slot.yaw =
      ev.yaw !== undefined
        ? ev.yaw
        : ev.nx !== undefined && ev.nz !== undefined && (ev.nx !== 0 || ev.nz !== 0)
          ? Math.atan2(ev.nx, ev.nz)
          : fallbackYaw;

    if (code !== TideMarkCode.Reflect) {
      this.spawnScraps(ev.id, ev.tick, slot);
    }
  }

  private spawnScraps(seedId: number, tick: number, mark: TideMarkSlot): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxScraps : BUDGETS.highMaxScraps;
    const count =
      mark.code === TideMarkCode.ReflectContact
        ? low
          ? BUDGETS.scrapsPerReflectContactLow
          : BUDGETS.scrapsPerReflectContactHigh
        : mark.code === TideMarkCode.Parry
          ? low
            ? BUDGETS.scrapsPerParryLow
            : BUDGETS.scrapsPerParryHigh
          : low
            ? BUDGETS.scrapsPerBlockLow
            : BUDGETS.scrapsPerBlockHigh;

    seedRng(seedId * 197 + tick * 53 + mark.code * 17);
    const lifeRange =
      mark.code === TideMarkCode.Block
        ? TIMING.scrapLifetimeSecBlock
        : TIMING.scrapLifetimeSecReflect;

    for (let i = 0; i < count; i++) {
      const idx = this.scrapCursor % maxPool;
      this.scrapCursor = (this.scrapCursor + 1) % maxPool;
      const s = this.scrapPool[idx];

      s.active = true;
      s.ageSec = 0;
      s.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();

      const ang =
        mark.code === TideMarkCode.ReflectContact
          ? (i / count) * Math.PI * 2 + (nextRng() - 0.5) * 0.5
          : mark.yaw + (nextRng() - 0.5) * 1.45;
      const spd =
        mark.code === TideMarkCode.ReflectContact
          ? 2.1 + nextRng() * 1.9
          : 1.25 + nextRng() * 1.25;

      const baseLift = mark.code === TideMarkCode.ReflectContact ? 0.04 : 0.82;
      s.x = mark.x + Math.sin(mark.yaw) * 0.22 + (nextRng() - 0.5) * 0.14;
      s.y = Math.max(BUDGETS.groundRestY + 0.08, mark.y + baseLift + (nextRng() - 0.5) * 0.16);
      s.z = mark.z + Math.cos(mark.yaw) * 0.22 + (nextRng() - 0.5) * 0.14;

      s.vx = Math.sin(ang) * spd;
      s.vy = 1.4 + nextRng() * 1.5;
      s.vz = Math.cos(ang) * spd;

      s.rotX = nextRng() * Math.PI * 2;
      s.rotY = nextRng() * Math.PI * 2;
      s.rotZ = nextRng() * Math.PI * 2;
      s.spinX = (nextRng() - 0.5) * 11.0;
      s.spinY = (nextRng() - 0.5) * 13.0;
      s.spinZ = (nextRng() - 0.5) * 11.0;
      s.scale =
        mark.code === TideMarkCode.ReflectContact
          ? 0.068 + nextRng() * 0.032
          : 0.055 + nextRng() * 0.025;

      const palette =
        mark.code === TideMarkCode.Block ? BLOCK_SCRAP_COLORS : NACRE_SCRAP_COLORS;
      const hex = palette[(idx + i) % palette.length];
      _instColor.copy(getCachedColor(hex));
      this.scrapMesh.setColorAt(idx, _instColor);
    }
  }

  public stepAtTick(tick: number, dtSec: number, camera?: THREE.Camera | null): void {
    let hasCam = false;
    if (camera) {
      hasCam = true;
      camera.getWorldDirection(_camDir);
      _camRight.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
      _camUp.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    }

    const low = this.quality === 'low';
    this.ink.begin();

    if (this.guardOpen > TIMING.guardMinOpenThreshold) {
      emitTideParryInk(this.ink, {
        mode: 'guard',
        x: this.guardX,
        y: this.guardY,
        z: this.guardZ,
        yaw: this.guardYaw,
        open: this.guardOpen,
        low
      });
    }

    let liveMarks = 0;
    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.active) continue;
      const age = tick - m.spawnTick;
      const maxTicks =
        m.code === TideMarkCode.Block
          ? TIMING.blockTicks
          : m.code === TideMarkCode.Parry
            ? TIMING.tideParryTicks
            : m.code === TideMarkCode.Reflect
              ? TIMING.reflectArrowTicks
              : TIMING.reflectContactTicks;

      if (age < 0 || age > maxTicks) {
        m.active = false;
        continue;
      }
      liveMarks += 1;
      const mode: TideParryEventKind =
        m.code === TideMarkCode.Block
          ? 'block'
          : m.code === TideMarkCode.Parry
            ? 'tide-parry'
            : m.code === TideMarkCode.Reflect
              ? 'reflect'
              : 'reflect-contact';

      emitTideParryInk(this.ink, {
        mode,
        x: m.x,
        y: m.y,
        z: m.z,
        yaw: m.yaw,
        ageTicks: age,
        low,
        camForward: hasCam ? _camDir : null,
        camRight: hasCam ? _camRight : null,
        camUp: hasCam ? _camUp : null
      });
    }
    this.activeMarkCount = liveMarks;
    this.ink.end();

    this.stepScraps(dtSec);
  }

  public update(runtime: TideParryRuntime, camera?: THREE.Camera | null): void {
    const { state } = runtime;
    if (this.quality !== runtime.quality) {
      this.quality = runtime.quality;
    }

    if (state.epoch !== this.lastEpoch || state.tick < this.lastTick) {
      this.clear();
      this.lastEpoch = state.epoch;
      this.lastTick = state.tick;
      this.lastConsumedEventId = -1;
    }

    const dtTicks = this.lastTick < 0 ? 1 : Math.max(0, state.tick - this.lastTick);
    const dtSec = state.playing ? Math.min(dtTicks, 4) / TIMING.simulatorHz : 0;
    this.lastTick = state.tick;

    const open = computeTideGuardOpen(state.hero, state.journey);
    this.setGuardPose(state.hero.x, state.hero.y, state.hero.z, state.hero.yaw, open);

    const events = state.events;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.epoch !== state.epoch) continue;
      if (ev.id <= this.lastConsumedEventId) continue;
      this.lastConsumedEventId = ev.id;
      if (state.tick - ev.tick > TIMING.maxEventCatchupTicks) continue;

      if (
        ev.kind === 'block' ||
        ev.kind === 'tide-parry' ||
        ev.kind === 'reflect' ||
        ev.kind === 'reflect-contact'
      ) {
        this.triggerEvent(ev, state.hero.yaw);
      }
    }

    this.stepAtTick(state.tick, dtSec, camera);
  }

  private stepScraps(dtSec: number): void {
    const low = this.quality === 'low';
    const maxPool = low ? BUDGETS.lowMaxScraps : BUDGETS.highMaxScraps;
    let highestActive = -1;
    let liveCount = 0;
    const drag = Math.exp(-BUDGETS.airDragCoeff * dtSec);

    for (let i = 0; i < maxPool; i++) {
      const s = this.scrapPool[i];
      if (!s.active) {
        _mat4.makeScale(0, 0, 0);
        this.scrapMesh.setMatrixAt(i, _mat4);
        continue;
      }

      s.ageSec += dtSec;
      if (s.ageSec >= s.lifeSec) {
        s.active = false;
        _mat4.makeScale(0, 0, 0);
        this.scrapMesh.setMatrixAt(i, _mat4);
        continue;
      }

      if (dtSec > 0) {
        s.vx *= drag;
        s.vz *= drag;
        s.vy -= BUDGETS.gravityMps2 * dtSec;
        s.x += s.vx * dtSec;
        s.y += s.vy * dtSec;
        s.z += s.vz * dtSec;

        if (s.y <= BUDGETS.groundRestY) {
          s.y = BUDGETS.groundRestY;
          s.vy = 0;
          s.vx *= 0.62;
          s.vz *= 0.62;
          s.rotX *= 0.35;
          s.rotZ *= 0.35;
          s.spinX = 0;
          s.spinY *= 0.4;
          s.spinZ = 0;
        } else {
          s.rotX += s.spinX * dtSec;
          s.rotY += s.spinY * dtSec;
          s.rotZ += s.spinZ * dtSec;
        }
      }

      const t = clamp(s.ageSec / s.lifeSec, 0, 1);
      const shrink = 1 - smooth01(clamp((t - 0.7) / 0.3, 0, 1));
      const sc = s.scale * shrink;

      _pos.set(s.x, s.y, s.z);
      _euler.set(s.rotX, s.rotY, s.rotZ);
      _quat.setFromEuler(_euler);
      _scale.set(sc, sc, sc);
      _mat4.compose(_pos, _quat, _scale);
      this.scrapMesh.setMatrixAt(i, _mat4);

      highestActive = i;
      liveCount += 1;
    }

    this.activeScrapCount = liveCount;
    const drawInstances = highestActive + 1;
    this.scrapMesh.count = drawInstances;
    this.scrapMesh.visible = liveCount > 0;
    if (drawInstances > 0) {
      setAttrUpdateRange(this.scrapMesh.instanceMatrix, this.scrapMatRange, drawInstances * 16);
      if (this.scrapMesh.instanceColor) {
        setAttrUpdateRange(this.scrapMesh.instanceColor, this.scrapColRange, drawInstances * 3);
      }
    }
  }

  public getStats(): TideParryStats {
    const inkTris = this.ink.activeTriangles;
    const scrapTris = this.activeScrapCount * BUDGETS.scrapTrianglesPerInstance;
    return {
      guardOpen: this.guardOpen,
      activeMarks: this.activeMarkCount,
      activeScraps: this.activeScrapCount,
      activeInkTriangles: inkTris,
      activeTriangles: inkTris + scrapTris,
      drawCalls: (this.ink.mesh.visible ? 1 : 0) + (this.scrapMesh.visible ? 1 : 0),
      materials: BUDGETS.materials,
      quality: this.quality
    };
  }

  public dispose(): void {
    this.ink.dispose();
    this.scrapGeometry.dispose();
    this.scrapMaterial.dispose();
    this.scrapMesh.dispose();
  }
}

export function createTideParryFX(options: TideParryOptions = {}): TideParryFX {
  return new TideParryFX(options);
}
