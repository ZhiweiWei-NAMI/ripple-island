import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type GuardBreakEventKind = 'interrupt' | 'break';
export type GuardBreakStage = 'stagger' | 'exposed' | 'closing';

export interface GuardBreakFoeState {
  readonly id?: string;
  readonly look?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly phase: string;
  readonly phaseT?: number;
  readonly phaseDuration?: number;
  readonly progress?: number;
  readonly hp: number;
}

export interface GuardBreakFeedbackEvent {
  readonly id: number;
  readonly tick: number;
  readonly epoch: number;
  readonly kind: string;
  readonly source: 'hero' | 'boss' | 'world';
  readonly target: 'hero' | 'boss' | 'world' | null;
  readonly sourceId?: string;
  readonly targetId?: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly variant: number;
}

export interface GuardBreakRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly boss: GuardBreakFoeState | null;
  readonly adds?: readonly GuardBreakFoeState[];
  readonly events: readonly GuardBreakFeedbackEvent[];
}

export interface GuardBreakRuntime {
  readonly state: GuardBreakRuntimeState;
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

export interface CameraBasisAxes {
  readonly X: THREE.Vector3;
  readonly Y: THREE.Vector3;
  readonly N: THREE.Vector3;
}

export interface WeakExposureEvalInput {
  readonly hasWeakAnchor: boolean;
  readonly foePhase?: string | null;
  readonly foeHp?: number;
  readonly ticksSinceBreak: number;
  readonly ticksSinceRecover?: number;
  readonly stunDurationTicks?: number;
}

export interface GuardBreakInkParams {
  readonly stage: GuardBreakStage;
  readonly kind?: GuardBreakEventKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx?: number;
  readonly nz?: number;
  readonly ageTicks: number;
  readonly closeTicks?: number;
  readonly stunDurationTicks?: number;
  readonly hasWeakAnchor?: boolean;
  readonly lowQuality?: boolean;
}

export interface GuardBreakOpenAssetSpec {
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
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly staggerWingDurationTicks: number;
    readonly staggerWingPeakHoldTicks: number;
    readonly stunDurationTicks: number;
    readonly calyxRevealDelayTicks: number;
    readonly calyxOpenRampTicks: number;
    readonly recoverCloseTicks: number;
    readonly calyxSpinRadPerTick: number;
    readonly calyxBreathRadPerTick: number;
    readonly maxEventCatchupTicks: number;
    readonly shardLifetimeSec: readonly [number, number];
  };
  readonly budgets: {
    readonly staggerDepthBiasMeters: number;
    readonly calyxDepthBiasMeters: number;
    readonly staggerWingSpanMeters: number;
    readonly calyxOuterRadiusMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxShards: number;
    readonly highMaxShards: number;
    readonly shardsPerStaggerLow: number;
    readonly shardsPerStaggerHigh: number;
    readonly shardTrianglesPerInstance: number;
    readonly staggerMarkCapacity: number;
    readonly weakExposureCapacity: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface GuardBreakOpenOptions {
  readonly quality?: FXQuality;
}

export interface GuardBreakOpenStats {
  readonly activeStaggerMarks: number;
  readonly activeWeakCalyces: number;
  readonly closingWeakCalyces: number;
  readonly suppressedMissingWeakCount: number;
  readonly activeShards: number;
  readonly shardPoolLimit: number;
  readonly inkVertices: number;
  readonly inkTriangles: number;
  readonly totalTriangles: number;
  readonly materials: number;
}

interface PreallocUpdateRange {
  start: number;
  count: number;
}

interface StaggerCleavageSlot {
  live: boolean;
  id: number;
  spawnTick: number;
  isBreak: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  variant: number;
}

const enum ExposureMode {
  Inactive = 0,
  Exposed = 1,
  Closing = 2
}

interface WeakExposureSlot {
  mode: ExposureMode;
  foeId: string;
  isBossSlot: boolean;
  weakAnchor: THREE.Object3D | null;
  spawnTick: number;
  closeStartTick: number;
  stunLimitTicks: number;
  lastWorldX: number;
  lastWorldY: number;
  lastWorldZ: number;
}

interface ArmorShardSlot {
  live: boolean;
  spawnTick: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  elongated: boolean;
  roll: number;
  pitch: number;
  spin: number;
  colorHex: string;
}

const SPEC = assetSpecJson as unknown as GuardBreakOpenAssetSpec;
const PAL = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGET = SPEC.budgets;

const COL_ARMOR_MOSS = PAL.armorMossSlate ?? '#43564E';
const COL_ARMOR_VIOLET = PAL.armorSmokyViolet ?? '#715E79';
const COL_ARMOR_PLUM = PAL.armorDeepPlum ?? '#5D5067';
const COL_SHARD_ASH = PAL.shardLavenderAsh ?? '#9B869E';
const COL_CUT_WHITE = PAL.cutEdgeWarmWhite ?? '#FAF6EE';
const COL_STAMEN_WHITE = PAL.stamenBrightWhite ?? '#FFFDF7';
const COL_BREACH_GOLD = PAL.breachGoldCore ?? '#ECC978';
const COL_CALYX_LIGHT = PAL.calyxAmberLight ?? '#FFE394';
const COL_CALYX_HONEY = PAL.calyxHoneyAmber ?? '#EFA45D';

const INTERRUPT_SHARD_PALETTE: readonly string[] = [
  COL_ARMOR_MOSS,
  COL_BREACH_GOLD,
  COL_CUT_WHITE,
  COL_ARMOR_VIOLET,
  COL_CALYX_HONEY
];

const BREAK_SHARD_PALETTE: readonly string[] = [
  COL_ARMOR_VIOLET,
  COL_ARMOR_MOSS,
  COL_SHARD_ASH,
  COL_BREACH_GOLD,
  COL_CUT_WHITE
];

const HALF_PI = Math.PI * 0.5;

const COLOR_CACHE = new Map<string, THREE.Color>();
function getCachedColor(hex: string): THREE.Color {
  let c = COLOR_CACHE.get(hex);
  if (!c) {
    c = new THREE.Color(hex);
    COLOR_CACHE.set(hex, c);
  }
  return c;
}

for (const k of Object.keys(PAL)) {
  getCachedColor(PAL[k]);
}

function setAttrUpdateRange(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  rangeSlot: PreallocUpdateRange,
  count: number
): void {
  if ('updateRanges' in attr) {
    rangeSlot.start = 0;
    rangeSlot.count = count;
    attr.updateRanges[0] = rangeSlot;
    attr.updateRanges.length = 1;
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

let _rngSeed = 1;
function seedRng(seed: number): void {
  _rngSeed = (seed | 0) || 1;
}
function nextRng(): number {
  let x = _rngSeed;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  _rngSeed = (x | 0) || 1;
  return (x >>> 0) / 4294967296;
}

// Pre-allocated scratch vectors for 0-heap-allocation guard-break & calyx updates
const _camX = new THREE.Vector3();
const _camY = new THREE.Vector3();
const _camN = new THREE.Vector3();
const _basisAxes: CameraBasisAxes = { X: _camX, Y: _camY, N: _camN };
const _worldDir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _weakPos = new THREE.Vector3();
const _center = new THREE.Vector3();
const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _p2 = new THREE.Vector3();
const _p3 = new THREE.Vector3();
const _bDir = new THREE.Vector3();
const _bSide = new THREE.Vector3();
const _bq0 = new THREE.Vector3();
const _bq1 = new THREE.Vector3();
const _bq2 = new THREE.Vector3();
const _bq3 = new THREE.Vector3();

function extractCameraBasis(camera: THREE.Camera): CameraBasisAxes {
  _camX.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _camY.set(0, 1, 0).applyQuaternion(camera.quaternion);
  _camN.set(0, 0, 1).applyQuaternion(camera.quaternion);
  return _basisAxes;
}

function setPlanePoint(
  out: THREE.Vector3,
  base: THREE.Vector3,
  axisU: THREE.Vector3,
  axisV: THREE.Vector3,
  camN: THREE.Vector3,
  u: number,
  v: number,
  depthBias: number
): THREE.Vector3 {
  out.set(
    base.x + axisU.x * u + axisV.x * v + camN.x * depthBias,
    base.y + axisU.y * u + axisV.y * v + camN.y * depthBias,
    base.z + axisU.z * u + axisV.z * v + camN.z * depthBias
  );
  return out;
}

/**
 * Emits a triangle oriented strictly CCW toward `+axes.N`:
 * when `mirrorSign < 0`, swaps `b` and `c` so mirrored symmetry wings keep `+camN` outward normals.
 */
function emitOrientedTri(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  mirrorSign: number,
  colorHex: string,
  alpha: number
): void {
  if (mirrorSign >= 0) {
    ink.tri(a, b, c, colorHex, alpha);
  } else {
    ink.tri(a, c, b, colorHex, alpha);
  }
}

function emitOrientedQuad(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  mirrorSign: number,
  colorHex: string,
  alpha: number
): void {
  if (mirrorSign >= 0) {
    ink.quad(a, b, c, d, colorHex, alpha);
  } else {
    ink.quad(d, c, b, a, colorHex, alpha);
  }
}

function emitOutwardBeam(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  colorHex: string,
  alphaStart: number,
  normal: THREE.Vector3,
  alphaEnd = alphaStart
): void {
  _bDir.subVectors(b, a);
  _bSide.crossVectors(_bDir, normal);
  const lenSq = _bSide.lengthSq();
  if (lenSq < 1e-10) return;
  const halfW = (width * 0.5) / Math.sqrt(lenSq);
  _bSide.multiplyScalar(halfW);

  _bq0.set(a.x + _bSide.x, a.y + _bSide.y, a.z + _bSide.z);
  _bq1.set(b.x + _bSide.x, b.y + _bSide.y, b.z + _bSide.z);
  _bq2.set(b.x - _bSide.x, b.y - _bSide.y, b.z - _bSide.z);
  _bq3.set(a.x - _bSide.x, a.y - _bSide.y, a.z - _bSide.z);
  ink.quad(_bq0, _bq1, _bq2, _bq3, colorHex, alphaStart, alphaEnd);
}

function isFoeStunExposedPhase(phase: string | null | undefined): boolean {
  return phase === 'hurt' || phase === 'stun';
}

/**
 * Pure zero-allocation evaluator returning `[0, 1]` weak-point exposure weight across the 3 stages:
 * (1) smooth stagger opening over `calyxOpenRampTicks`, (2) breathing plateau during `RULE.stun = 50`
 * while in `hurt`/`stun`, and (3) rapid inward closure over `recoverCloseTicks` upon entering `recover`
 * (or leaving stunned state). Returns `0` immediately when `hasWeakAnchor` is `false`.
 */
export function computeWeakPointExposureWeight(input: WeakExposureEvalInput): number {
  if (!input.hasWeakAnchor) return 0;
  if (input.foeHp !== undefined && input.foeHp <= 0) return 0;
  if (input.foePhase === 'dead') return 0;
  if (input.ticksSinceBreak < 0) return 0;

  const stunLimit = input.stunDurationTicks ?? TIMING.stunDurationTicks;
  const openWeight = smooth01((input.ticksSinceBreak + 0.6) / TIMING.calyxOpenRampTicks);

  if (input.ticksSinceRecover !== undefined && input.ticksSinceRecover >= 0) {
    const closeFade = 1 - smooth01(input.ticksSinceRecover / TIMING.recoverCloseTicks);
    return clamp(openWeight * closeFade, 0, 1);
  }

  if (
    input.foePhase !== undefined &&
    input.foePhase !== null &&
    !isFoeStunExposedPhase(input.foePhase)
  ) {
    return 0;
  }

  if (input.ticksSinceBreak > stunLimit) {
    const overTicks = input.ticksSinceBreak - stunLimit;
    const closeFade = 1 - smooth01(overTicks / TIMING.recoverCloseTicks);
    return clamp(openWeight * closeFade, 0, 1);
  }

  const breath = 0.93 + 0.07 * Math.sin(input.ticksSinceBreak * TIMING.calyxBreathRadPerTick);
  return clamp(openWeight * breath, 0, 1);
}

/**
 * Emits non-additive origami triangles for all three F04 stages:
 * - `stagger`: bilateral outward-peeling twin armor wings (#43564E/#715E79 + #FAF6EE cut edge + #ECC978 gold core)
 * - `exposed`: rotating & breathing 4-petal warm golden-amber calyx (#FFE394/#EFA45D + #FAF6EE rim) on real `weak` socket
 * - `closing`: rapid inward 4-petal bud fold-shut on `recover`
 * Zero heap allocations per call.
 */
export function emitGuardBreakInk(
  ink: SkillInk,
  params: GuardBreakInkParams,
  cameraOrAxes: THREE.Camera | CameraBasisAxes
): void {
  const axes =
    'isCamera' in cameraOrAxes
      ? extractCameraBasis(cameraOrAxes)
      : cameraOrAxes;

  _origin.set(params.x, params.y, params.z);

  if (params.stage === 'stagger') {
    const age = params.ageTicks;
    const maxDur = TIMING.staggerWingDurationTicks;
    if (age < 0 || age > maxDur) return;

    const hold = TIMING.staggerWingPeakHoldTicks;
    const alpha = 1 - smooth01((age - hold) / (maxDur - hold));
    if (alpha < 0.01) return;

    const isBreak = params.kind === 'break';
    const nx = params.nx ?? 0;
    const nz = params.nz ?? 1;
    _worldDir.set(-nx, 0, -nz);
    const projX = _worldDir.dot(axes.X);
    const projY = _worldDir.dot(axes.Y);
    _fwd.set(
      axes.X.x * projX + axes.Y.x * projY,
      axes.X.y * projX + axes.Y.y * projY,
      axes.X.z * projX + axes.Y.z * projY
    );
    if (_fwd.lengthSq() < 0.002) {
      _fwd.copy(axes.X);
    } else {
      _fwd.normalize();
    }
    _up.crossVectors(axes.N, _fwd).normalize();

    const zBias = BUDGET.staggerDepthBiasMeters;
    const peel = smooth01((age + 0.55) / 5.2);
    const sep = 0.032 + 0.218 * peel;
    const wingSpan = BUDGET.staggerWingSpanMeters * (0.86 + 0.20 * peel);
    const primaryArmor = isBreak ? COL_ARMOR_VIOLET : COL_ARMOR_MOSS;
    const secondaryArmor = isBreak ? COL_ARMOR_MOSS : COL_ARMOR_VIOLET;

    // Central golden fracture core (#ECC978 + #FFFDF7) flashing between peeling armor wings
    if (age < 13.5) {
      const coreFade = alpha * (1 - smooth01((age - 2.5) / 11.0));
      const coreHalfW = (0.068 + 0.045 * (1 - peel)) * (1 - 0.35 * peel);
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.82, 0, zBias + 0.006);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, -0.02, -coreHalfW, zBias + 0.008);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.90, 0, zBias + 0.006);
      setPlanePoint(_p3, _origin, _fwd, _up, axes.N, -0.02, coreHalfW, zBias + 0.008);
      ink.quad(_p0, _p1, _p2, _p3, COL_BREACH_GOLD, coreFade * 0.98);

      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.56, 0, zBias + 0.014);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, wingSpan * 0.62, 0, zBias + 0.014);
      emitOutwardBeam(ink, _p0, _p1, 0.026, COL_STAMEN_WHITE, coreFade, axes.N);
    }

    // Symmetrical outward-peeling twin armor wings (sign = +1 upper/left, -1 lower/right)
    for (let sIdx = 0; sIdx < 2; sIdx++) {
      const sign = sIdx === 0 ? 1 : -1;
      const tilt = 0.055 * peel;

      // Main moss-slate / smoky-violet outer armor plate (CCW oriented via sign)
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.92, sign * (sep + 0.018), zBias - 0.004);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, -wingSpan * 0.16, sign * (sep - 0.014), zBias + 0.002);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.42, sign * (sep + 0.088 + tilt), zBias + 0.002);
      setPlanePoint(_p3, _origin, _fwd, _up, axes.N, -wingSpan * 0.36, sign * (sep + 0.175 + tilt), zBias - 0.004);
      emitOrientedQuad(ink, _p0, _p1, _p2, _p3, sign, primaryArmor, alpha * 0.97);

      // Secondary folded armor tip bevel (#715E79 / #43564E)
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.16, sign * (sep - 0.014), zBias + 0.003);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, wingSpan * 0.86, sign * (sep + 0.048 + tilt), zBias + 0.001);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.42, sign * (sep + 0.088 + tilt), zBias + 0.003);
      emitOrientedTri(ink, _p0, _p1, _p2, sign, secondaryArmor, alpha * 0.95);

      // Outer dark plum/moss folded ridge triangle
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.36, sign * (sep + 0.175 + tilt), zBias - 0.002);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, wingSpan * 0.42, sign * (sep + 0.088 + tilt), zBias + 0.002);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.14, sign * (sep + 0.215 + tilt * 1.4), zBias - 0.002);
      emitOrientedTri(ink, _p0, _p1, _p2, sign, COL_ARMOR_PLUM, alpha * 0.92);

      // Inner golden core reflection facet along the cleaved armor lip (#ECC978)
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.72, sign * (sep + 0.020), zBias + 0.007);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, -wingSpan * 0.14, sign * (sep + 0.002), zBias + 0.009);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.56, sign * (sep + 0.056 + tilt), zBias + 0.007);
      emitOrientedTri(ink, _p0, _p1, _p2, sign, COL_BREACH_GOLD, alpha * 0.96);

      // Crisp #FAF6EE warm paper-white cut edges framing the cleaved wing
      setPlanePoint(_p0, _origin, _fwd, _up, axes.N, -wingSpan * 0.90, sign * (sep + 0.014), zBias + 0.012);
      setPlanePoint(_p1, _origin, _fwd, _up, axes.N, -wingSpan * 0.15, sign * (sep - 0.016), zBias + 0.012);
      setPlanePoint(_p2, _origin, _fwd, _up, axes.N, wingSpan * 0.84, sign * (sep + 0.045 + tilt), zBias + 0.012);
      emitOutwardBeam(ink, _p0, _p1, 0.025, COL_CUT_WHITE, alpha * 0.99, axes.N);
      emitOutwardBeam(ink, _p1, _p2, 0.023, COL_CUT_WHITE, alpha * 0.99, axes.N);
    }
    return;
  }

  // === STAGE 2 ('exposed') & STAGE 3 ('closing'): 4-Petal Origami Weak-Point Calyx ===
  if (params.hasWeakAnchor === false) return;

  const isClosing = params.stage === 'closing';
  const closeTicks = params.closeTicks ?? 0;
  const closeU = isClosing ? smooth01(closeTicks / TIMING.recoverCloseTicks) : 0;
  if (isClosing && closeU >= 0.999) return;

  const delay = TIMING.calyxRevealDelayTicks ?? 3;
  if (!isClosing && params.ageTicks < delay - 0.4) return;
  const openU = isClosing ? 1.0 : smooth01((params.ageTicks - delay + 0.6) / TIMING.calyxOpenRampTicks);
  const alpha = openU * (1 - closeU);
  if (alpha < 0.01) return;

  const breathPhase = params.ageTicks * TIMING.calyxBreathRadPerTick;
  const breath = isClosing ? 1.0 : 1.0 + 0.135 * Math.sin(breathPhase);
  const rotAngle =
    0.785398 +
    params.ageTicks * TIMING.calyxSpinRadPerTick +
    (isClosing ? closeU * 0.58 : 0);

  // When closing on recover, petals rapidly fold inward toward the center axis into a tight closed bud
  const foldShutScale = isClosing ? 1.0 - 0.84 * closeU : 1.0;
  const widthShutScale = isClosing ? 1.0 - 0.72 * closeU : 1.0;
  const outerR =
    BUDGET.calyxOuterRadiusMeters *
    (params.lowQuality ? 0.92 : 1.0) *
    (0.35 + 0.65 * openU) *
    breath *
    foldShutScale;
  const innerGap = outerR * (isClosing ? 0.10 * (1 - closeU) : 0.24);
  const petalHalfSpreadAngle = (0.35 + 0.04 * Math.sin(breathPhase + 1.1)) * widthShutScale;
  const zBias = BUDGET.calyxDepthBiasMeters;

  // 4-Petal warm golden-amber origami calyx (#FFE394 / #EFA45D + #FAF6EE cut edge + #43564E contrast frame)
  for (let k = 0; k < 4; k++) {
    const aMid = rotAngle + k * HALF_PI;
    const aLeft = aMid + petalHalfSpreadAngle; // CCW left shoulder
    const aRight = aMid - petalHalfSpreadAngle; // CW right shoulder

    const cosM = Math.cos(aMid);
    const sinM = Math.sin(aMid);
    const cosL = Math.cos(aLeft);
    const sinL = Math.sin(aLeft);
    const cosR = Math.cos(aRight);
    const sinR = Math.sin(aRight);

    const rBase = innerGap;
    const rShoulder = outerR * 0.62;
    const rTip = outerR * 1.06;

    // 1. Dark moss-slate contrast backing plate (#43564E) behind each petal for pale-sand legibility
    const backBase = Math.max(0.01, rBase - 0.022);
    const backShoulder = rShoulder + 0.032;
    const backTip = rTip + 0.036;
    const aBackL = aMid + petalHalfSpreadAngle * 1.18;
    const aBackR = aMid - petalHalfSpreadAngle * 1.18;

    setPlanePoint(_center, _origin, axes.X, axes.Y, axes.N, cosM * backBase, sinM * backBase, zBias - 0.010);
    setPlanePoint(_p0, _origin, axes.X, axes.Y, axes.N, Math.cos(aBackR) * backShoulder, Math.sin(aBackR) * backShoulder, zBias - 0.010);
    setPlanePoint(_p1, _origin, axes.X, axes.Y, axes.N, cosM * backTip, sinM * backTip, zBias - 0.008);
    setPlanePoint(_p2, _origin, axes.X, axes.Y, axes.N, Math.cos(aBackL) * backShoulder, Math.sin(aBackL) * backShoulder, zBias - 0.010);
    // CCW order in (X, Y): base -> rightShoulder -> tip -> leftShoulder
    ink.tri(_center, _p0, _p1, COL_ARMOR_MOSS, alpha * 0.92);
    ink.tri(_center, _p1, _p2, COL_ARMOR_MOSS, alpha * 0.92);

    // 2. 3D mountain-creased origami petal halves:
    // Right half-facet (base -> rightShoulder -> tip): #EFA45D warm honey-amber
    // Left half-facet (base -> tip -> leftShoulder): #FFE394 luminous pale golden-amber
    const petalLift = isClosing ? 0.035 * closeU : 0.014;
    setPlanePoint(_center, _origin, axes.X, axes.Y, axes.N, cosM * rBase, sinM * rBase, zBias + 0.002);
    setPlanePoint(_p0, _origin, axes.X, axes.Y, axes.N, cosR * rShoulder, sinR * rShoulder, zBias);
    setPlanePoint(_p1, _origin, axes.X, axes.Y, axes.N, cosM * rTip, sinM * rTip, zBias + petalLift);
    setPlanePoint(_p2, _origin, axes.X, axes.Y, axes.N, cosL * rShoulder, sinL * rShoulder, zBias);

    ink.tri(_center, _p0, _p1, COL_CALYX_HONEY, alpha * 0.98);
    ink.tri(_center, _p1, _p2, COL_CALYX_LIGHT, alpha * 0.99);

    // 3. Crisp #FAF6EE warm paper-white outer cut-edge chevron rim on each sepal tip
    emitOutwardBeam(ink, _p0, _p1, 0.021 * widthShutScale + 0.006, COL_CUT_WHITE, alpha * 0.98, axes.N);
    emitOutwardBeam(ink, _p1, _p2, 0.021 * widthShutScale + 0.006, COL_CUT_WHITE, alpha * 0.98, axes.N);

    // 4. Delicate diagonal origami alignment tick between adjacent sepals while exposed
    if (!isClosing && !params.lowQuality) {
      const aNotch = aMid + HALF_PI * 0.5;
      const rTickIn = outerR * 0.46;
      const rTickOut = outerR * 0.66;
      setPlanePoint(_p0, _origin, axes.X, axes.Y, axes.N, Math.cos(aNotch) * rTickIn, Math.sin(aNotch) * rTickIn, zBias + 0.004);
      setPlanePoint(_p1, _origin, axes.X, axes.Y, axes.N, Math.cos(aNotch) * rTickOut, Math.sin(aNotch) * rTickOut, zBias + 0.004);
      emitOutwardBeam(ink, _p0, _p1, 0.016, COL_CUT_WHITE, alpha * 0.84, axes.N);
    }
  }

  // Central folded origami diamond stamen pinpointing the exact weak socket (#FFFDF7 + #ECC978)
  const coreR = Math.max(0.022, outerR * (isClosing ? 0.28 : 0.19));
  setPlanePoint(_center, _origin, axes.X, axes.Y, axes.N, 0, 0, zBias + 0.018);
  for (let k = 0; k < 4; k++) {
    const a0 = rotAngle + k * HALF_PI;
    const a1 = a0 + HALF_PI;
    setPlanePoint(_p0, _origin, axes.X, axes.Y, axes.N, Math.cos(a0) * coreR, Math.sin(a0) * coreR, zBias + 0.014);
    setPlanePoint(_p1, _origin, axes.X, axes.Y, axes.N, Math.cos(a1) * coreR, Math.sin(a1) * coreR, zBias + 0.014);
    ink.tri(
      _center,
      _p0,
      _p1,
      (k & 1) === 0 ? COL_STAMEN_WHITE : COL_BREACH_GOLD,
      alpha
    );
  }
}

/**
 * Builds the 6-facet folded origami armor shard `BufferGeometry`.
 * Perimeter vertices P0..P5 are ordered strictly CCW around `+Y` (`+X -> -Z -> -X -> +Z`),
 * ensuring 100% outward `+Y` & centrifugal normals (`ny > 0`, 0 NaNs), with `tone` strictly in `[0.72, 1.0]`.
 */
function createArmorShardGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const P0 = [0.78, -0.03, 0.06] as const;
  const P1 = [0.36, 0.03, -0.54] as const;
  const P2 = [-0.38, 0.04, -0.52] as const;
  const P3 = [-0.80, -0.02, -0.04] as const;
  const P4 = [-0.34, -0.05, 0.56] as const;
  const P5 = [0.40, -0.04, 0.52] as const;
  const F = [0.0, 0.24, 0.0] as const;

  const facets: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    number
  ][] = [
    [P0, P1, F, 1.0],
    [P1, P2, F, 0.94],
    [P2, P3, F, 0.85],
    [P3, P4, F, 0.72],
    [P4, P5, F, 0.78],
    [P5, P0, F, 0.90]
  ];

  const pos = new Float32Array(facets.length * 9);
  const col = new Float32Array(facets.length * 9);
  let ptr = 0;
  for (let i = 0; i < facets.length; i++) {
    const [a, b, c, rawTone] = facets[i];
    const tone = clamp(rawTone, 0, 1);
    pos[ptr] = a[0];
    pos[ptr + 1] = a[1];
    pos[ptr + 2] = a[2];
    pos[ptr + 3] = b[0];
    pos[ptr + 4] = b[1];
    pos[ptr + 5] = b[2];
    pos[ptr + 6] = c[0];
    pos[ptr + 7] = c[1];
    pos[ptr + 8] = c[2];
    for (let k = 0; k < 9; k++) {
      col[ptr + k] = tone;
    }
    ptr += 9;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

class GuardBreakInkStream implements SkillInk {
  public readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.MeshBasicMaterial;
  private readonly posAttr: THREE.Float32BufferAttribute;
  private readonly colAttr: THREE.Float32BufferAttribute;
  private readonly maxVertices: number;
  private readonly posRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly colRange: PreallocUpdateRange = { start: 0, count: 0 };
  private vertexCount = 0;

  public constructor(maxVertices: number) {
    this.maxVertices = maxVertices;
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.Float32BufferAttribute(new Float32Array(maxVertices * 3), 3);
    this.colAttr = new THREE.Float32BufferAttribute(new Float32Array(maxVertices * 4), 4);
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.MeshBasicMaterial({
      name: 'fx.guard-break-open-ink-mat',
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx.guard-break-cleavage-and-calyx';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  private pushVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const idx = this.vertexCount;
    this.posAttr.setXYZ(idx, p.x, p.y, p.z);
    this.colAttr.setXYZW(
      idx,
      clamp(c.r, 0, 1),
      clamp(c.g, 0, 1),
      clamp(c.b, 0, 1),
      clamp(a, 0, 1)
    );
    this.vertexCount = idx + 1;
  }

  public tri = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    colorHex: string,
    opacity: number,
    ba = opacity,
    ca = opacity
  ): void => {
    if (this.vertexCount + 3 > this.maxVertices) return;
    if (opacity < 0.007 && ba < 0.007 && ca < 0.007) return;
    const col = getCachedColor(colorHex);
    this.pushVertex(a, col, opacity);
    this.pushVertex(b, col, ba);
    this.pushVertex(c, col, ca);
  };

  public quad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    colorHex: string,
    opacity: number,
    end = opacity
  ): void => {
    this.tri(a, b, c, colorHex, opacity, end, end);
    this.tri(c, d, a, colorHex, end, opacity, opacity);
  };

  public end(): void {
    const n = this.vertexCount;
    this.geometry.setDrawRange(0, n);
    this.mesh.visible = n > 0;
    if (n > 0) {
      setAttrUpdateRange(this.posAttr, this.posRange, n * 3);
      setAttrUpdateRange(this.colAttr, this.colRange, n * 4);
    }
  }

  public clear(): void {
    this.vertexCount = 0;
    this.geometry.setDrawRange(0, 0);
    this.mesh.visible = false;
  }

  public get count(): number {
    return this.vertexCount;
  }

  public dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

export class GuardBreakOpenFX {
  public readonly group: THREE.Group;
  public readonly cleavageCalyxMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  public readonly shardsMesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private readonly inkStream: GuardBreakInkStream;
  private readonly shardGeo: THREE.BufferGeometry;
  private readonly shardMat: THREE.MeshBasicMaterial;
  private readonly staggerMarks: readonly StaggerCleavageSlot[];
  private readonly exposures: readonly WeakExposureSlot[];
  private readonly shards: readonly ArmorShardSlot[];
  private readonly dummyObj = new THREE.Object3D();
  private readonly matRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly instColRange: PreallocUpdateRange = { start: 0, count: 0 };

  private quality: FXQuality;
  private shardLimit: number;
  private staggerCursor = 0;
  private shardCursor = 0;
  private epoch = -999999;
  private lastTick = -1;
  private lastEventId = -1;
  private activeStaggerCount = 0;
  private activeCalyxCount = 0;
  private closingCalyxCount = 0;
  private suppressedNoWeakCount = 0;
  private activeShardCount = 0;

  public constructor(options: GuardBreakOpenOptions = {}) {
    this.quality = options.quality ?? 'high';
    const maxCap = BUDGET.highMaxShards; // 48
    this.shardLimit = this.quality === 'low' ? BUDGET.lowMaxShards : maxCap;

    this.group = new THREE.Group();
    this.group.name = 'fx.A098.guard-break-open';

    this.shardGeo = createArmorShardGeometry();
    this.shardMat = new THREE.MeshBasicMaterial({
      name: 'fx.guard-break-armor-shards-mat',
      side: THREE.DoubleSide,
      vertexColors: true,
      toneMapped: false,
      depthTest: true,
      depthWrite: true
    });

    this.shardsMesh = new THREE.InstancedMesh(this.shardGeo, this.shardMat, maxCap);
    this.shardsMesh.name = 'fx.guard-break-armor-shards';
    this.shardsMesh.frustumCulled = false;
    this.shardsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardsMesh.count = 0;
    this.shardsMesh.visible = false;
    this.shardsMesh.renderOrder = 3;

    // Pre-initialize instanceColor buffer at construction so setColorAt never allocates in update()
    const initCol = getCachedColor(COL_ARMOR_MOSS);
    for (let i = 0; i < maxCap; i++) {
      this.shardsMesh.setColorAt(i, initCol);
    }
    if (this.shardsMesh.instanceColor) {
      this.shardsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }

    this.inkStream = new GuardBreakInkStream(BUDGET.inkMaxVerticesHigh);
    this.cleavageCalyxMesh = this.inkStream.mesh;

    const staggers: StaggerCleavageSlot[] = [];
    for (let i = 0; i < BUDGET.staggerMarkCapacity; i++) {
      staggers.push({
        live: false,
        id: -1,
        spawnTick: 0,
        isBreak: false,
        x: 0,
        y: 0,
        z: 0,
        nx: 0,
        nz: 1,
        variant: 0
      });
    }
    this.staggerMarks = staggers;

    const expSlots: WeakExposureSlot[] = [];
    for (let i = 0; i < BUDGET.weakExposureCapacity; i++) {
      expSlots.push({
        mode: ExposureMode.Inactive,
        foeId: '',
        isBossSlot: false,
        weakAnchor: null,
        spawnTick: 0,
        closeStartTick: -1,
        stunLimitTicks: TIMING.stunDurationTicks,
        lastWorldX: 0,
        lastWorldY: 0,
        lastWorldZ: 0
      });
    }
    this.exposures = expSlots;

    const shardSlots: ArmorShardSlot[] = [];
    for (let i = 0; i < maxCap; i++) {
      shardSlots.push({
        live: false,
        spawnTick: 0,
        lifeSec: 0.5,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.09,
        elongated: false,
        roll: 0,
        pitch: 0,
        spin: 0,
        colorHex: COL_ARMOR_MOSS
      });
    }
    this.shards = shardSlots;

    this.group.add(this.shardsMesh, this.cleavageCalyxMesh);
  }

  public setQuality(quality: FXQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const nextLimit = quality === 'low' ? BUDGET.lowMaxShards : BUDGET.highMaxShards;
    if (nextLimit < this.shardLimit) {
      for (let i = nextLimit; i < BUDGET.highMaxShards; i++) {
        this.shards[i].live = false;
      }
    }
    this.shardLimit = nextLimit;
  }

  public clear(): void {
    for (let i = 0; i < this.staggerMarks.length; i++) {
      this.staggerMarks[i].live = false;
    }
    for (let i = 0; i < this.exposures.length; i++) {
      this.exposures[i].mode = ExposureMode.Inactive;
      this.exposures[i].weakAnchor = null;
    }
    for (let i = 0; i < this.shards.length; i++) {
      this.shards[i].live = false;
    }
    this.staggerCursor = 0;
    this.shardCursor = 0;
    this.activeStaggerCount = 0;
    this.activeCalyxCount = 0;
    this.closingCalyxCount = 0;
    this.activeShardCount = 0;
    this.inkStream.clear();
    this.shardsMesh.count = 0;
    this.shardsMesh.visible = false;
  }

  private pushStaggerMark(e: GuardBreakFeedbackEvent, isBreak: boolean): void {
    const slot = this.staggerMarks[this.staggerCursor % this.staggerMarks.length];
    this.staggerCursor = (this.staggerCursor + 1) % this.staggerMarks.length;

    slot.live = true;
    slot.id = e.id;
    slot.spawnTick = e.tick;
    slot.isBreak = isBreak;
    slot.x = e.x;
    slot.y = e.y;
    slot.z = e.z;
    slot.nx = e.nx;
    slot.nz = e.nz;
    slot.variant = e.variant;
  }

  private emitArmorShards(e: GuardBreakFeedbackEvent, isBreak: boolean): void {
    const count =
      this.quality === 'low'
        ? BUDGET.shardsPerStaggerLow
        : BUDGET.shardsPerStaggerHigh;

    seedRng(((e.id + 31) * 1640531513) | 0);
    const palette = isBreak ? BREAK_SHARD_PALETTE : INTERRUPT_SHARD_PALETTE;
    const lifeRange = TIMING.shardLifetimeSec;
    const inward = e.source === 'hero' && e.target === 'boss';
    const baseYaw = Math.atan2(e.nx, e.nz) + (inward ? Math.PI : 0);
    const spawnY = Math.max(0.05, e.y);

    for (let i = 0; i < count; i++) {
      const slot = this.shards[this.shardCursor % this.shardLimit];
      this.shardCursor = (this.shardCursor + 1) % this.shardLimit;

      const sideSign = (i & 1) === 0 ? 1 : -1;
      const angle = baseYaw + sideSign * (0.38 + 0.85 * nextRng()) + (nextRng() - 0.5) * 0.45;
      const speed = 0.62 + 1.28 * nextRng();

      slot.live = true;
      slot.spawnTick = e.tick;
      slot.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();
      slot.x = e.x + Math.sin(angle) * 0.075;
      slot.y = spawnY + (nextRng() - 0.35) * 0.09;
      slot.z = e.z + Math.cos(angle) * 0.075;
      slot.vx = Math.sin(angle) * (speed * 1.12);
      slot.vy = 0.95 + 1.45 * nextRng();
      slot.vz = Math.cos(angle) * (speed * 1.12);
      slot.size = 0.108 + 0.084 * nextRng();
      slot.elongated = i % 3 !== 0;
      slot.roll = nextRng() * 6.283185;
      slot.pitch = nextRng() * 3.141593;
      slot.spin = (nextRng() - 0.5) * 10.4;
      slot.colorHex = palette[(i + Math.abs(e.variant)) % palette.length];
    }
  }

  private findTargetFoe(
    state: GuardBreakRuntimeState,
    e: GuardBreakFeedbackEvent
  ): GuardBreakFoeState | null {
    const boss = state.boss;
    if (e.targetId) {
      if (boss && (boss.id === e.targetId || boss.look === e.targetId)) {
        return boss;
      }
      const adds = state.adds;
      if (adds) {
        for (let i = 0; i < adds.length; i++) {
          const add = adds[i];
          if (add.id === e.targetId || add.look === e.targetId) {
            return add;
          }
        }
      }
    }
    if (e.target === 'boss') {
      if (boss) return boss;
      const adds = state.adds;
      if (adds && adds.length > 0) return adds[0];
    }
    return null;
  }

  private findLiveFoeBySlot(
    state: GuardBreakRuntimeState,
    slot: WeakExposureSlot
  ): GuardBreakFoeState | null {
    const boss = state.boss;
    if (boss && slot.foeId && (boss.id === slot.foeId || boss.look === slot.foeId)) {
      return boss;
    }
    if (slot.isBossSlot && boss && (!boss.id || boss.id === slot.foeId)) {
      return boss;
    }
    const adds = state.adds;
    if (adds && slot.foeId) {
      for (let i = 0; i < adds.length; i++) {
        const a = adds[i];
        if (a.id === slot.foeId || a.look === slot.foeId) {
          return a;
        }
      }
    }
    return null;
  }

  private tryOpenWeakPointExposure(
    state: GuardBreakRuntimeState,
    scene: THREE.Object3D,
    e: GuardBreakFeedbackEvent
  ): void {
    // Only enemy targets can expose a biological/structural weak socket (never hero hurt/interrupt)
    if (e.target === 'hero') return;

    const foe = this.findTargetFoe(state, e);
    const foeId = e.targetId ?? foe?.id ?? '';
    if (!foeId) {
      this.suppressedNoWeakCount++;
      return;
    }

    // Reuse an existing slot for this foeId if present so weakAnchor cache stays warm
    let targetSlot: WeakExposureSlot | null = null;
    let freeSlot: WeakExposureSlot | null = null;
    let oldestSlot = this.exposures[0];

    for (let i = 0; i < this.exposures.length; i++) {
      const s = this.exposures[i];
      if (s.foeId === foeId) {
        targetSlot = s;
        break;
      }
      if (s.mode === ExposureMode.Inactive && freeSlot === null) {
        freeSlot = s;
      }
      if (s.spawnTick < oldestSlot.spawnTick) {
        oldestSlot = s;
      }
    }

    const slot = targetSlot ?? freeSlot ?? oldestSlot;
    let anchor =
      slot.foeId === foeId && slot.weakAnchor && slot.weakAnchor.parent
        ? slot.weakAnchor
        : null;

    if (!anchor) {
      anchor = scene.getObjectByName('moss.foe.' + foeId + '.weak') ?? null;
    }

    // Strict contract: if moss.foe.<id>.weak does not exist in scene, NEVER fabricate a floating marker
    if (!anchor) {
      slot.mode = ExposureMode.Inactive;
      slot.weakAnchor = null;
      this.suppressedNoWeakCount++;
      return;
    }

    const stunDur =
      foe &&
      isFoeStunExposedPhase(foe.phase) &&
      foe.phaseDuration !== undefined &&
      foe.phaseDuration > 0
        ? Math.max(TIMING.stunDurationTicks, foe.phaseDuration)
        : TIMING.stunDurationTicks;

    anchor.getWorldPosition(_weakPos);

    slot.mode = ExposureMode.Exposed;
    slot.foeId = foeId;
    slot.isBossSlot = foe !== null && foe === state.boss;
    slot.weakAnchor = anchor;
    slot.spawnTick = e.tick;
    slot.closeStartTick = -1;
    slot.stunLimitTicks = stunDur;
    slot.lastWorldX = _weakPos.x;
    slot.lastWorldY = _weakPos.y;
    slot.lastWorldZ = _weakPos.z;

    // If foe is already in recover on catch-up tick, transition straight into rapid inward closing
    if (foe && (foe.hp <= 0 || !isFoeStunExposedPhase(foe.phase))) {
      slot.mode = ExposureMode.Closing;
      slot.closeStartTick = state.tick;
    }
  }

  private stepArmorShards(nowTick: number): void {
    const hz = TIMING.simulatorHz;
    const gravity = BUDGET.gravityMps2;
    const restY = BUDGET.groundRestY;
    const dragK = BUDGET.airDragCoeff;
    const obj = this.dummyObj;
    let count = 0;

    for (let i = 0; i < this.shardLimit; i++) {
      const b = this.shards[i];
      if (!b.live) continue;
      const s = (nowTick - b.spawnTick) / hz;
      if (s < 0) continue;
      if (s > b.lifeSec) {
        b.live = false;
        continue;
      }

      const dropH = Math.max(0, b.y - (restY - 0.001));
      const tLand =
        (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * gravity * dropH))) / gravity;
      const tAir = s < tLand ? s : tLand;
      const tRest = s > tLand ? s - tLand : 0;
      const airDisp = tAir * (1 - dragK * tAir);
      const slide = tRest > 0 ? 0.022 * (1 - Math.exp(-tRest * 11)) : 0;
      const horiz = airDisp + slide;

      const fade = clamp((b.lifeSec - s) / 0.115, 0, 1);
      const scale = b.size * Math.sqrt(fade);
      const posY = Math.max(restY, b.y + b.vy * tAir - 0.5 * gravity * tAir * tAir);

      obj.position.set(b.x + b.vx * horiz, posY, b.z + b.vz * horiz);
      let rx = b.pitch * 0.58 + tAir * b.spin * 0.48;
      const ry = b.roll + tAir * b.spin;
      let rz = b.pitch + tAir * b.spin * 0.80;
      if (tRest > 0) {
        const flat = 1 - smooth01(tRest / 0.085);
        rx *= flat;
        rz *= flat;
      }
      obj.rotation.set(rx, ry, rz);
      obj.scale.set(
        scale,
        b.elongated ? scale * 0.34 : scale * 0.72,
        b.elongated ? scale * 0.56 : scale * 0.76
      );
      obj.updateMatrix();

      this.shardsMesh.setMatrixAt(count, obj.matrix);
      this.shardsMesh.setColorAt(count, getCachedColor(b.colorHex));
      count++;
    }

    this.activeShardCount = count;
    this.shardsMesh.count = count;
    this.shardsMesh.visible = count > 0;
    if (count > 0) {
      setAttrUpdateRange(this.shardsMesh.instanceMatrix, this.matRange, count * 16);
      if (this.shardsMesh.instanceColor) {
        setAttrUpdateRange(this.shardsMesh.instanceColor, this.instColRange, count * 3);
      }
    }
  }

  private renderCleavageAndCalyces(
    state: GuardBreakRuntimeState,
    nowTick: number,
    camera: THREE.Camera
  ): void {
    const axes = extractCameraBasis(camera);
    const isLow = this.quality === 'low';
    this.inkStream.begin();

    let liveStaggers = 0;
    for (let i = 0; i < this.staggerMarks.length; i++) {
      const m = this.staggerMarks[i];
      if (!m.live) continue;
      const age = nowTick - m.spawnTick;
      if (age < 0) continue;
      if (age > TIMING.staggerWingDurationTicks) {
        m.live = false;
        continue;
      }

      liveStaggers++;
      _guardInkCarrier.stage = 'stagger';
      _guardInkCarrier.kind = m.isBreak ? 'break' : 'interrupt';
      _guardInkCarrier.x = m.x;
      _guardInkCarrier.y = m.y;
      _guardInkCarrier.z = m.z;
      _guardInkCarrier.nx = m.nx;
      _guardInkCarrier.nz = m.nz;
      _guardInkCarrier.ageTicks = age;
      _guardInkCarrier.closeTicks = 0;
      _guardInkCarrier.hasWeakAnchor = true;
      _guardInkCarrier.lowQuality = isLow;
      emitGuardBreakInk(this.inkStream, _guardInkCarrier, axes);
    }

    let openCalyces = 0;
    let closingCalyces = 0;

    for (let i = 0; i < this.exposures.length; i++) {
      const exp = this.exposures[i];
      if (exp.mode === ExposureMode.Inactive) continue;

      const anchor = exp.weakAnchor;
      if (!anchor || !anchor.parent) {
        exp.mode = ExposureMode.Inactive;
        exp.weakAnchor = null;
        continue;
      }

      const age = nowTick - exp.spawnTick;
      if (age < 0) continue;

      const foe = this.findLiveFoeBySlot(state, exp);
      if (exp.mode === ExposureMode.Exposed) {
        const shouldClose =
          foe === null ||
          foe.hp <= 0 ||
          !isFoeStunExposedPhase(foe.phase) ||
          age > exp.stunLimitTicks;
        if (shouldClose) {
          exp.mode = ExposureMode.Closing;
          exp.closeStartTick =
            age > exp.stunLimitTicks && foe !== null && isFoeStunExposedPhase(foe.phase)
              ? exp.spawnTick + exp.stunLimitTicks
              : nowTick;
        }
      }

      anchor.getWorldPosition(_weakPos);
      exp.lastWorldX = _weakPos.x;
      exp.lastWorldY = _weakPos.y;
      exp.lastWorldZ = _weakPos.z;

      if (exp.mode === ExposureMode.Closing) {
        const closeAge = Math.max(0, nowTick - exp.closeStartTick);
        if (closeAge >= TIMING.recoverCloseTicks) {
          exp.mode = ExposureMode.Inactive;
          continue;
        }
        closingCalyces++;
        _guardInkCarrier.stage = 'closing';
        _guardInkCarrier.kind = 'interrupt';
        _guardInkCarrier.x = exp.lastWorldX;
        _guardInkCarrier.y = exp.lastWorldY;
        _guardInkCarrier.z = exp.lastWorldZ;
        _guardInkCarrier.ageTicks = age;
        _guardInkCarrier.closeTicks = closeAge;
        _guardInkCarrier.hasWeakAnchor = true;
        _guardInkCarrier.lowQuality = isLow;
        emitGuardBreakInk(this.inkStream, _guardInkCarrier, axes);
      } else {
        openCalyces++;
        _guardInkCarrier.stage = 'exposed';
        _guardInkCarrier.kind = 'interrupt';
        _guardInkCarrier.x = exp.lastWorldX;
        _guardInkCarrier.y = exp.lastWorldY;
        _guardInkCarrier.z = exp.lastWorldZ;
        _guardInkCarrier.ageTicks = age;
        _guardInkCarrier.closeTicks = 0;
        _guardInkCarrier.hasWeakAnchor = true;
        _guardInkCarrier.lowQuality = isLow;
        emitGuardBreakInk(this.inkStream, _guardInkCarrier, axes);
      }
    }

    this.activeStaggerCount = liveStaggers;
    this.activeCalyxCount = openCalyces;
    this.closingCalyxCount = closingCalyces;
    this.inkStream.end();
  }

  public update(
    runtime: GuardBreakRuntime,
    scene: THREE.Object3D,
    camera: THREE.Camera
  ): void {
    const state = runtime.state;
    const nowTick = state.tick;
    this.setQuality(runtime.quality);

    if (this.epoch !== state.epoch || (this.lastTick >= 0 && nowTick < this.lastTick)) {
      this.epoch = state.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.suppressedNoWeakCount = 0;
      this.clear();
    }

    this.group.visible = state.playing;
    if (!state.playing) return;

    if (nowTick !== this.lastTick) {
      const events = state.events;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.epoch !== this.epoch || e.id <= this.lastEventId) continue;
        const age = nowTick - e.tick;
        if (age < 0) continue;
        this.lastEventId = e.id;
        if (age > TIMING.maxEventCatchupTicks) continue;

        if (e.kind !== 'interrupt' && e.kind !== 'break') continue;

        const isBreak = e.kind === 'break';
        this.pushStaggerMark(e, isBreak);
        this.emitArmorShards(e, isBreak);
        this.tryOpenWeakPointExposure(state, scene, e);
      }

      this.lastTick = nowTick;
    }

    this.stepArmorShards(nowTick);
    this.renderCleavageAndCalyces(state, nowTick, camera);
  }

  public getStats(): GuardBreakOpenStats {
    const inkVerts = this.inkStream.count;
    const inkTris = Math.floor(inkVerts / 3);
    const shardTris = this.activeShardCount * BUDGET.shardTrianglesPerInstance;
    return {
      activeStaggerMarks: this.activeStaggerCount,
      activeWeakCalyces: this.activeCalyxCount,
      closingWeakCalyces: this.closingCalyxCount,
      suppressedMissingWeakCount: this.suppressedNoWeakCount,
      activeShards: this.activeShardCount,
      shardPoolLimit: this.shardLimit,
      inkVertices: inkVerts,
      inkTriangles: inkTris,
      totalTriangles: inkTris + shardTris,
      materials: BUDGET.materials
    };
  }

  public dispose(): void {
    this.clear();
    this.inkStream.dispose();
    this.shardGeo.dispose();
    this.shardMat.dispose();
    this.shardsMesh.dispose();
    this.group.clear();
  }
}

interface MutableGuardInkCarrier {
  stage: GuardBreakStage;
  kind: GuardBreakEventKind;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  ageTicks: number;
  closeTicks: number;
  hasWeakAnchor: boolean;
  lowQuality: boolean;
}

const _guardInkCarrier: MutableGuardInkCarrier = {
  stage: 'stagger',
  kind: 'interrupt',
  x: 0,
  y: 0,
  z: 0,
  nx: 0,
  nz: 1,
  ageTicks: 0,
  closeTicks: 0,
  hasWeakAnchor: true,
  lowQuality: false
};

export function createGuardBreakOpenFX(
  options?: GuardBreakOpenOptions
): GuardBreakOpenFX {
  return new GuardBreakOpenFX(options);
}
