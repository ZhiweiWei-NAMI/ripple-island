import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type HitContactEventKind = 'hit' | 'hurt';

export interface HitFlashPawnState {
  readonly id?: string;
  readonly phase?: string;
  readonly hp?: number;
  readonly hitFlash?: number;
  readonly poseHold?: number;
}

export interface HitFlashFeedbackEvent {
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

export interface HitFlashRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero?: HitFlashPawnState;
  readonly boss?: HitFlashPawnState | null;
  readonly adds?: readonly HitFlashPawnState[];
  readonly poseHold?: number;
  readonly hitStop?: number | boolean;
  readonly events: readonly HitFlashFeedbackEvent[];
}

export interface HitFlashRuntime {
  readonly state: HitFlashRuntimeState;
  readonly quality: FXQuality;
  readonly poseHold?: number;
  readonly hitStop?: number | boolean;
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

export interface HitContactInkParams {
  readonly kind: HitContactEventKind;
  readonly source?: 'hero' | 'boss' | 'world';
  readonly target?: 'hero' | 'boss' | 'world' | null;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly nz: number;
  readonly variant?: number;
  readonly ageTicks: number;
  readonly frozenTicks?: number;
  readonly hitStop?: boolean | number;
  readonly poseHold?: number;
  readonly lowQuality?: boolean;
}

export interface HitFlashScrapsAssetSpec {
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
  readonly eventsFiltered: readonly string[];
  readonly palette: Readonly<Record<string, string>>;
  readonly timing: {
    readonly simulatorHz: number;
    readonly hitBurstDurationTicks: number;
    readonly hitBurstPeakHoldTicks: number;
    readonly hurtCreaseDurationTicks: number;
    readonly hurtCreasePeakHoldTicks: number;
    readonly actorHitFlashDecayTicks: number;
    readonly hitStopScrapDriftScale: number;
    readonly maxHitStopFreezeTicks: number;
    readonly maxEventCatchupTicks: number;
    readonly scrapLifetimeSecHit: readonly [number, number];
    readonly scrapLifetimeSecHurt: readonly [number, number];
  };
  readonly budgets: {
    readonly cameraRayDepthBiasMeters: number;
    readonly hitStarOuterRadiusMeters: number;
    readonly hurtCreaseSpanMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly lowMaxScraps: number;
    readonly highMaxScraps: number;
    readonly scrapsPerHitLow: number;
    readonly scrapsPerHitHigh: number;
    readonly scrapsPerHurtLow: number;
    readonly scrapsPerHurtHigh: number;
    readonly scrapTrianglesPerInstance: number;
    readonly markRingCapacity: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface HitFlashScrapsOptions {
  readonly quality?: FXQuality;
}

export interface HitFlashScrapsStats {
  readonly activeMarks: number;
  readonly activeScraps: number;
  readonly scrapPoolLimit: number;
  readonly filteredDuplicateHurtCount: number;
  readonly hitStopActive: boolean;
  readonly inkVertices: number;
  readonly inkTriangles: number;
  readonly totalTriangles: number;
  readonly materials: number;
}

interface PreallocUpdateRange {
  start: number;
  count: number;
}

interface ContactMarkSlot {
  live: boolean;
  id: number;
  spawnTick: number;
  animAgeTicks: number;
  frozenTicks: number;
  isHurt: boolean;
  inwardFlip: boolean;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  variant: number;
}

interface OrigamiScrapSlot {
  live: boolean;
  isHurtScrap: boolean;
  spawnTick: number;
  elapsedSec: number;
  lifeSec: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  thin: boolean;
  roll: number;
  pitch: number;
  spin: number;
  colorHex: string;
}

const SPEC = assetSpecJson as unknown as HitFlashScrapsAssetSpec;
const PAL = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGET = SPEC.budgets;

const COL_HIT_CORE_WHITE = PAL.hitCoreBrightWhite ?? '#FFFDF7';
const COL_HIT_PAPER_WHITE = PAL.hitPaperWarmWhite ?? '#FAF6EE';
const COL_HIT_BRASS = PAL.hitBrassGold ?? '#EFA45D';
const COL_HIT_HONEY_SHADE = PAL.hitHoneyBrassShade ?? '#D8A259';
const COL_HIT_INK_BACK = PAL.hitInkBacking ?? '#554831';
const COL_SCRAP_HONEY = PAL.scrapHoneyTan ?? '#DDBE85';
const COL_SCRAP_OCHRE = PAL.scrapOchrePaper ?? '#B59868';
const COL_SCRAP_MOSS = PAL.scrapMossOlive ?? '#858D69';

const COL_HURT_UMBER = PAL.hurtUmberShadow ?? '#694D47';
const COL_HURT_CLAY = PAL.hurtClayFold ?? '#9E5A4C';
const COL_HURT_RIM = PAL.hurtTerracottaRim ?? '#E2B29B';
const COL_HURT_SIENNA = PAL.hurtDrySiennaScrap ?? '#C86D58';

const HIT_SCRAP_PALETTE: readonly string[] = [
  COL_HIT_PAPER_WHITE,
  COL_HIT_BRASS,
  COL_SCRAP_HONEY,
  COL_SCRAP_OCHRE,
  COL_SCRAP_MOSS
];

const HURT_SCRAP_PALETTE: readonly string[] = [
  COL_HURT_RIM,
  COL_HURT_SIENNA,
  COL_HURT_CLAY,
  COL_HURT_UMBER
];

const STAR_RAY_ANGLES: readonly number[] = [
  0.03,
  0.86,
  1.79,
  2.61,
  3.48,
  4.43,
  5.39
];

const STAR_RAY_REACH: readonly number[] = [
  1.26,
  0.80,
  1.05,
  0.72,
  1.10,
  0.76,
  0.94
];

const STAR_VALLEY_ANGLES: readonly number[] = [
  0.45,
  1.33,
  2.21,
  3.04,
  3.96,
  4.91,
  5.85
];

const STAR_VALLEY_REACH: readonly number[] = [
  0.31,
  0.27,
  0.33,
  0.26,
  0.30,
  0.28,
  0.32
];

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

// Pre-allocated scratch vectors for 0-heap-allocation contact & scrap updates
const _camX = new THREE.Vector3();
const _camY = new THREE.Vector3();
const _camN = new THREE.Vector3();
const _basisAxes: CameraBasisAxes = { X: _camX, Y: _camY, N: _camN };
const _worldDir = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _origin = new THREE.Vector3();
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

function setContactLocalPoint(
  out: THREE.Vector3,
  base: THREE.Vector3,
  fwd: THREE.Vector3,
  up: THREE.Vector3,
  camN: THREE.Vector3,
  lx: number,
  ly: number,
  depthBias: number
): THREE.Vector3 {
  out.set(
    base.x + fwd.x * lx + up.x * ly + camN.x * depthBias,
    base.y + fwd.y * lx + up.y * ly + camN.y * depthBias,
    base.z + fwd.z * lx + up.z * ly + camN.z * depthBias
  );
  return out;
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

/**
 * Pure zero-allocation helper returning the normalized `[0, 1]` non-additive paper-white
 * hit-flash blend weight for an actor mesh/material. Holds peak plateau during `poseHold` / `hitStop`.
 */
export function computeActorHitFlashWeight(
  pawnOrFlashTicks: HitFlashPawnState | number | null | undefined,
  poseHoldOverride = 0,
  maxFlashTicks = TIMING.actorHitFlashDecayTicks
): number {
  if (pawnOrFlashTicks === null || pawnOrFlashTicks === undefined) return 0;
  let flashVal = 0;
  let holdVal = poseHoldOverride;

  if (typeof pawnOrFlashTicks === 'number') {
    flashVal = pawnOrFlashTicks;
  } else {
    if (pawnOrFlashTicks.hp !== undefined && pawnOrFlashTicks.hp <= 0) return 0;
    if (pawnOrFlashTicks.phase === 'dead') return 0;
    flashVal = pawnOrFlashTicks.hitFlash ?? 0;
    if ((pawnOrFlashTicks.poseHold ?? 0) > holdVal) {
      holdVal = pawnOrFlashTicks.poseHold ?? 0;
    }
  }

  if (flashVal <= 0) return 0;
  if (holdVal > 0 && flashVal > 0.05) {
    return 1.0;
  }
  const denom = maxFlashTicks > 0.001 ? maxFlashTicks : 8;
  const normalized = flashVal <= 1.0 ? flashVal : clamp(flashVal / denom, 0, 1);
  return smooth01(normalized);
}

function isHitStopFlagActive(
  state: HitFlashRuntimeState,
  runtimeHitStop?: number | boolean,
  runtimePoseHold?: number
): boolean {
  if (typeof runtimeHitStop === 'boolean' && runtimeHitStop) return true;
  if (typeof runtimeHitStop === 'number' && runtimeHitStop > 0) return true;
  if ((runtimePoseHold ?? 0) > 0) return true;
  if (typeof state.hitStop === 'boolean' && state.hitStop) return true;
  if (typeof state.hitStop === 'number' && state.hitStop > 0) return true;
  if ((state.poseHold ?? 0) > 0) return true;
  if ((state.hero?.poseHold ?? 0) > 0) return true;
  if ((state.boss?.poseHold ?? 0) > 0) return true;
  const adds = state.adds;
  if (adds) {
    for (let i = 0; i < adds.length; i++) {
      if ((adds[i].poseHold ?? 0) > 0) return true;
    }
  }
  return false;
}

/**
 * Emits the localized non-additive origami contact burst star (`hit`: 7-point asymmetric
 * #FFFDF7/#FAF6EE/#EFA45D burst + #554831 ink backing) or concave terracotta dent crease
 * (`hurt`: #694D47/#9E5A4C/#E2B29B inward paper fold, strictly 0 blood drops).
 * Supports `poseHold` / `hitStop` freeze of crease animation progress and 0 heap allocations.
 */
export function emitHitContactInk(
  ink: SkillInk,
  params: HitContactInkParams,
  cameraOrAxes: THREE.Camera | CameraBasisAxes
): void {
  const axes =
    'isCamera' in cameraOrAxes
      ? extractCameraBasis(cameraOrAxes)
      : cameraOrAxes;

  const frozen =
    params.frozenTicks ??
    (params.hitStop === true
      ? Math.max(0, params.ageTicks - 1.4)
      : typeof params.hitStop === 'number' && params.hitStop > 0
        ? Math.min(params.ageTicks, params.hitStop)
        : (params.poseHold ?? 0) > 0
          ? Math.min(params.ageTicks, params.poseHold ?? 0)
          : 0);

  const animAge = Math.max(0, params.ageTicks - Math.max(0, frozen));
  const isHurt = params.kind === 'hurt';
  const maxDuration = isHurt ? TIMING.hurtCreaseDurationTicks : TIMING.hitBurstDurationTicks;
  if (animAge < 0 || animAge > maxDuration) return;

  const inward =
    !isHurt && params.source === 'hero' && params.target === 'boss' ? -1 : 1;
  _worldDir.set(inward * params.nx, 0, inward * params.nz);

  const projX = _worldDir.dot(axes.X);
  const projY = _worldDir.dot(axes.Y);
  _fwd.set(
    axes.X.x * projX + axes.Y.x * projY,
    axes.X.y * projX + axes.Y.y * projY,
    axes.X.z * projX + axes.Y.z * projY
  );
  if (_fwd.lengthSq() < 0.0025) {
    _fwd.copy(axes.X);
  } else {
    _fwd.normalize();
  }
  _up.crossVectors(axes.N, _fwd).normalize();

  const zBias = BUDGET.cameraRayDepthBiasMeters;
  _origin.set(params.x, params.y, params.z);
  const variantIdx = Math.abs(params.variant ?? 0);
  const mirrorSign = (variantIdx & 1) === 1 ? -1 : 1;

  if (!isHurt) {
    // === HERO HIT FOE: 7-point asymmetric warm-white / brass-gold origami burst star ===
    const hold = TIMING.hitBurstPeakHoldTicks;
    const alpha = 1 - smooth01((animAge - hold) / (maxDuration - hold));
    if (alpha < 0.01) return;

    const pop = 0.76 + 0.30 * smooth01((animAge + 0.65) / 2.4) - 0.14 * smooth01((animAge - 4.0) / 6.0);
    const baseR = BUDGET.hitStarOuterRadiusMeters * pop * (params.lowQuality ? 0.92 : 1.0);
    const rollOffset = ((variantIdx % 3) - 1) * 0.22 * mirrorSign;

    const slashAdvance = 0.05 * smooth01((animAge + 0.4) / 5.5);
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.34 + slashAdvance * 0.5, -0.07 * mirrorSign, zBias - 0.014);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.42 + slashAdvance, 0.09 * mirrorSign, zBias - 0.014);
    emitOutwardBeam(ink, _p0, _p1, 0.064, COL_HIT_INK_BACK, alpha * 0.96, axes.N, alpha * 0.88);

    // Layer 1: #554831 deep ink 7-point origami backing silhouette (CCW facing +camN)
    setContactLocalPoint(_center, _origin, _fwd, _up, axes.N, 0.01, 0, zBias - 0.010);
    const backScale = baseR * 1.17;
    for (let i = 0; i < 7; i++) {
      const prevIdx = (i + 6) % 7;
      const aV0 = STAR_VALLEY_ANGLES[prevIdx] + rollOffset;
      const aTip = STAR_RAY_ANGLES[i] + rollOffset;
      const aV1 = STAR_VALLEY_ANGLES[i] + rollOffset;
      const rV0 = backScale * (STAR_VALLEY_REACH[prevIdx] + 0.06);
      const rTip = backScale * (STAR_RAY_REACH[i] + 0.05);
      const rV1 = backScale * (STAR_VALLEY_REACH[i] + 0.06);

      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, 0.01 + Math.cos(aV0) * rV0, Math.sin(aV0) * rV0, zBias - 0.010);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.01 + Math.cos(aTip) * rTip, Math.sin(aTip) * rTip, zBias - 0.010);
      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, 0.01 + Math.cos(aV1) * rV1, Math.sin(aV1) * rV1, zBias - 0.010);

      ink.tri(_center, _p0, _p1, COL_HIT_INK_BACK, alpha * 0.94);
      ink.tri(_center, _p1, _p2, COL_HIT_INK_BACK, alpha * 0.94);
    }

    // Layer 2: #EFA45D / #D8A259 beveled brass-gold 7-point origami middle star (CCW facing +camN)
    setContactLocalPoint(_center, _origin, _fwd, _up, axes.N, 0.012, 0, zBias);
    for (let i = 0; i < 7; i++) {
      const prevIdx = (i + 6) % 7;
      const aV0 = STAR_VALLEY_ANGLES[prevIdx] + rollOffset;
      const aTip = STAR_RAY_ANGLES[i] + rollOffset;
      const aV1 = STAR_VALLEY_ANGLES[i] + rollOffset;
      const rV0 = baseR * STAR_VALLEY_REACH[prevIdx];
      const rTip = baseR * STAR_RAY_REACH[i];
      const rV1 = baseR * STAR_VALLEY_REACH[i];

      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, 0.012 + Math.cos(aV0) * rV0, Math.sin(aV0) * rV0, zBias - 0.002);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.012 + Math.cos(aTip) * rTip, Math.sin(aTip) * rTip, zBias + 0.004);
      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, 0.012 + Math.cos(aV1) * rV1, Math.sin(aV1) * rV1, zBias - 0.002);

      ink.tri(_center, _p0, _p1, COL_HIT_BRASS, alpha * 0.98);
      ink.tri(_center, _p1, _p2, COL_HIT_HONEY_SHADE, alpha * 0.95);
    }

    // Layer 3: #FAF6EE / #FFFDF7 crisp warm-white & bright-white inner 7-point folded core
    const coreScale = baseR * 0.67;
    setContactLocalPoint(_center, _origin, _fwd, _up, axes.N, 0.015, 0, zBias + 0.012);
    for (let i = 0; i < 7; i++) {
      const prevIdx = (i + 6) % 7;
      const aV0 = STAR_VALLEY_ANGLES[prevIdx] + rollOffset;
      const aTip = STAR_RAY_ANGLES[i] + rollOffset;
      const aV1 = STAR_VALLEY_ANGLES[i] + rollOffset;
      const rV0 = coreScale * STAR_VALLEY_REACH[prevIdx];
      const rTip = coreScale * STAR_RAY_REACH[i];
      const rV1 = coreScale * STAR_VALLEY_REACH[i];

      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, 0.015 + Math.cos(aV0) * rV0, Math.sin(aV0) * rV0, zBias + 0.008);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.015 + Math.cos(aTip) * rTip, Math.sin(aTip) * rTip, zBias + 0.014);
      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, 0.015 + Math.cos(aV1) * rV1, Math.sin(aV1) * rV1, zBias + 0.008);

      ink.tri(_center, _p0, _p1, COL_HIT_CORE_WHITE, alpha);
      ink.tri(_center, _p1, _p2, COL_HIT_PAPER_WHITE, alpha * 0.97);
    }

    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.26 + slashAdvance * 0.5, -0.052 * mirrorSign, zBias + 0.016);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.36 + slashAdvance, 0.076 * mirrorSign, zBias + 0.016);
    emitOutwardBeam(ink, _p0, _p1, 0.024, COL_HIT_CORE_WHITE, alpha, axes.N, alpha * 0.92);

    if (animAge < 6.5) {
      const tickFade = alpha * (1 - smooth01(animAge / 6.5));
      const slip = 0.07 * smooth01((animAge + 0.5) / 5.0);
      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, 0.25 + slip, 0.17 * mirrorSign, zBias + 0.006);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.38 + slip * 1.35, 0.24 * mirrorSign, zBias + 0.006);
      emitOutwardBeam(ink, _p0, _p1, 0.022, COL_HIT_PAPER_WHITE, tickFade * 0.94, axes.N);

      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.18 - slip * 0.6, 0.19 * mirrorSign, zBias + 0.006);
      setContactLocalPoint(_p3, _origin, _fwd, _up, axes.N, -0.29 - slip * 0.9, 0.26 * mirrorSign, zBias + 0.006);
      emitOutwardBeam(ink, _p2, _p3, 0.019, COL_HIT_BRASS, tickFade * 0.90, axes.N);
    }
  } else {
    // === HERO HURT: Inward-concave terracotta-umber origami crumple dent (0 blood drops, 100% CCW) ===
    const hold = TIMING.hurtCreasePeakHoldTicks;
    const alpha = 1 - smooth01((animAge - hold) / (maxDuration - hold));
    if (alpha < 0.01) return;

    const dent = 0.088 * Math.sin(clamp((animAge + 0.5) / 7.5, 0, 1) * Math.PI);
    const span = BUDGET.hurtCreaseSpanMeters;

    // Upper concave recessed dark terracotta-umber wing (split across concave vertex _p0 -> 100% CCW)
    setContactLocalPoint(_center, _origin, _fwd, _up, axes.N, 0.09 + dent, 0.0, zBias - 0.008);
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.03 + dent * 0.4, span * 0.48, zBias - 0.004);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, -0.22, span * 0.92, zBias - 0.002);
    setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.15 + dent * 0.3, 0.02, zBias - 0.006);
    ink.tri(_center, _p0, _p2, COL_HURT_UMBER, alpha * 0.96);
    ink.tri(_p0, _p1, _p2, COL_HURT_UMBER, alpha * 0.96);

    // Lower concave recessed dark terracotta-umber wing (split across concave vertex _p0 -> 100% CCW)
    setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.15 + dent * 0.3, -0.02, zBias - 0.006);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, -0.21, -span * 0.90, zBias - 0.002);
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.03 + dent * 0.4, -span * 0.46, zBias - 0.004);
    ink.tri(_center, _p2, _p0, COL_HURT_UMBER, alpha * 0.96);
    ink.tri(_p2, _p1, _p0, COL_HURT_UMBER, alpha * 0.96);

    // Inner clay-rose & pale terracotta-peach concave facets (#9E5A4C & #E2B29B, 100% CCW)
    setContactLocalPoint(_center, _origin, _fwd, _up, axes.N, 0.075 + dent, 0.0, zBias + 0.004);
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.02 + dent * 0.35, span * 0.40, zBias + 0.006);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, -0.17, span * 0.78, zBias + 0.006);
    setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.11 + dent * 0.25, 0.03, zBias + 0.005);
    ink.tri(_center, _p0, _p2, COL_HURT_CLAY, alpha * 0.95);
    ink.tri(_p0, _p1, _p2, COL_HURT_RIM, alpha * 0.94);

    setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.11 + dent * 0.25, -0.03, zBias + 0.005);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, -0.16, -span * 0.76, zBias + 0.006);
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.02 + dent * 0.35, -span * 0.38, zBias + 0.006);
    ink.tri(_center, _p2, _p0, COL_HURT_CLAY, alpha * 0.95);
    ink.tri(_p2, _p1, _p0, COL_HURT_RIM, alpha * 0.94);

    // Crisp dry-paper concave lip beams (#E2B29B)
    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.19, -span * 0.86, zBias + 0.010);
    setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, -0.03 + dent * 0.5, -span * 0.38, zBias + 0.010);
    setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, 0.085 + dent, 0.005, zBias + 0.010);
    setContactLocalPoint(_p3, _origin, _fwd, _up, axes.N, -0.04 + dent * 0.5, span * 0.40, zBias + 0.010);
    emitOutwardBeam(ink, _p0, _p1, 0.024, COL_HURT_RIM, alpha * 0.96, axes.N);
    emitOutwardBeam(ink, _p1, _p2, 0.026, COL_HURT_RIM, alpha * 0.98, axes.N);
    emitOutwardBeam(ink, _p2, _p3, 0.026, COL_HURT_RIM, alpha * 0.98, axes.N);

    setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.20, span * 0.88, zBias + 0.010);
    emitOutwardBeam(ink, _p3, _p0, 0.024, COL_HURT_RIM, alpha * 0.96, axes.N);

    // Central inward dent fold wedge (CCW: bottom-left -> right-apex -> top-left)
    if (animAge < 7.5) {
      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.21, -0.042, zBias + 0.012);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.11 + dent, 0.0, zBias + 0.012);
      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.09, 0.052, zBias + 0.012);
      ink.tri(_p0, _p1, _p2, COL_HURT_UMBER, alpha * 0.92);

      setContactLocalPoint(_p0, _origin, _fwd, _up, axes.N, -0.14, -0.022, zBias + 0.015);
      setContactLocalPoint(_p1, _origin, _fwd, _up, axes.N, 0.095 + dent, 0.0, zBias + 0.015);
      setContactLocalPoint(_p2, _origin, _fwd, _up, axes.N, -0.05, 0.028, zBias + 0.015);
      ink.tri(_p0, _p1, _p2, COL_HIT_PAPER_WHITE, alpha * 0.86);
    }
  }
}

function createOrigamiScrapGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const P0 = [0.72, -0.03, 0.14] as const;
  const P1 = [0.24, 0.03, -0.58] as const;
  const P2 = [-0.66, 0.02, -0.32] as const;
  const P3 = [-0.54, -0.05, 0.44] as const;
  const P4 = [0.28, -0.04, 0.52] as const;
  const F = [0.01, 0.235, 0.01] as const;

  const facets: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    number
  ][] = [
    [P0, P1, F, 1.0],
    [P1, P2, F, 0.95],
    [P2, P3, F, 0.84],
    [P3, P4, F, 0.69],
    [P4, P0, F, 0.80]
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

class ContactInkStream implements SkillInk {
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
      name: 'fx.hit-flash-scraps-ink-mat',
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx.hit-flash-contact-creases';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  private pushVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const idx = this.vertexCount;
    const clampedA = clamp(a, 0, 1);
    this.posAttr.setXYZ(idx, p.x, p.y, p.z);
    this.colAttr.setXYZW(idx, clamp(c.r, 0, 1), clamp(c.g, 0, 1), clamp(c.b, 0, 1), clampedA);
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

export class HitFlashScrapsFX {
  public readonly group: THREE.Group;
  public readonly contactMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  public readonly scrapsMesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private readonly inkStream: ContactInkStream;
  private readonly scrapGeo: THREE.BufferGeometry;
  private readonly scrapMat: THREE.MeshBasicMaterial;
  private readonly marks: readonly ContactMarkSlot[];
  private readonly scraps: readonly OrigamiScrapSlot[];
  private readonly dummyObj = new THREE.Object3D();
  private readonly matRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly instColRange: PreallocUpdateRange = { start: 0, count: 0 };

  private quality: FXQuality;
  private scrapLimit: number;
  private markCursor = 0;
  private scrapCursor = 0;
  private epoch = -999999;
  private lastTick = -1;
  private lastEventId = -1;
  private activeMarkCount = 0;
  private activeScrapCount = 0;
  private filteredDupHurtCount = 0;
  private hitStopActive = false;

  public constructor(options: HitFlashScrapsOptions = {}) {
    this.quality = options.quality ?? 'high';
    const maxCap = BUDGET.highMaxScraps;
    this.scrapLimit = this.quality === 'low' ? BUDGET.lowMaxScraps : maxCap;

    this.group = new THREE.Group();
    this.group.name = 'fx.A097.hit-flash-scraps';

    this.scrapGeo = createOrigamiScrapGeometry();
    this.scrapMat = new THREE.MeshBasicMaterial({
      name: 'fx.hit-flash-folded-scraps-mat',
      side: THREE.DoubleSide,
      vertexColors: true,
      toneMapped: false,
      depthTest: true,
      depthWrite: true
    });

    this.scrapsMesh = new THREE.InstancedMesh(this.scrapGeo, this.scrapMat, maxCap);
    this.scrapsMesh.name = 'fx.hit-flash-folded-scraps';
    this.scrapsMesh.frustumCulled = false;
    this.scrapsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scrapsMesh.count = 0;
    this.scrapsMesh.visible = false;
    this.scrapsMesh.renderOrder = 3;

    const initCol = getCachedColor(COL_HIT_PAPER_WHITE);
    for (let i = 0; i < maxCap; i++) {
      this.scrapsMesh.setColorAt(i, initCol);
    }
    if (this.scrapsMesh.instanceColor) {
      this.scrapsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }

    this.inkStream = new ContactInkStream(BUDGET.inkMaxVerticesHigh);
    this.contactMesh = this.inkStream.mesh;

    const markSlots: ContactMarkSlot[] = [];
    for (let i = 0; i < BUDGET.markRingCapacity; i++) {
      markSlots.push({
        live: false,
        id: -1,
        spawnTick: 0,
        animAgeTicks: 0,
        frozenTicks: 0,
        isHurt: false,
        inwardFlip: false,
        x: 0,
        y: 0,
        z: 0,
        nx: 0,
        nz: 1,
        variant: 0
      });
    }
    this.marks = markSlots;

    const scrapSlots: OrigamiScrapSlot[] = [];
    for (let i = 0; i < maxCap; i++) {
      scrapSlots.push({
        live: false,
        isHurtScrap: false,
        spawnTick: 0,
        elapsedSec: 0,
        lifeSec: 0.44,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.07,
        thin: false,
        roll: 0,
        pitch: 0,
        spin: 0,
        colorHex: COL_HIT_PAPER_WHITE
      });
    }
    this.scraps = scrapSlots;

    this.group.add(this.scrapsMesh, this.contactMesh);
  }

  public setQuality(quality: FXQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const nextLimit = quality === 'low' ? BUDGET.lowMaxScraps : BUDGET.highMaxScraps;
    if (nextLimit < this.scrapLimit) {
      for (let i = nextLimit; i < BUDGET.highMaxScraps; i++) {
        this.scraps[i].live = false;
      }
    }
    this.scrapLimit = nextLimit;
  }

  public clear(): void {
    for (let i = 0; i < this.marks.length; i++) {
      this.marks[i].live = false;
    }
    for (let i = 0; i < this.scraps.length; i++) {
      this.scraps[i].live = false;
    }
    this.markCursor = 0;
    this.scrapCursor = 0;
    this.activeMarkCount = 0;
    this.activeScrapCount = 0;
    this.hitStopActive = false;
    this.inkStream.clear();
    this.scrapsMesh.count = 0;
    this.scrapsMesh.visible = false;
  }

  private emitContactScraps(
    e: HitFlashFeedbackEvent,
    isHurt: boolean,
    initialElapsedSec: number
  ): void {
    const count = isHurt
      ? this.quality === 'low'
        ? BUDGET.scrapsPerHurtLow
        : BUDGET.scrapsPerHurtHigh
      : this.quality === 'low'
        ? BUDGET.scrapsPerHitLow
        : BUDGET.scrapsPerHitHigh;

    seedRng(((e.id + 17) * 1640531513) | 0);
    const palette = isHurt ? HURT_SCRAP_PALETTE : HIT_SCRAP_PALETTE;
    const lifeRange = isHurt ? TIMING.scrapLifetimeSecHurt : TIMING.scrapLifetimeSecHit;
    const inward = !isHurt && e.source === 'hero' && e.target === 'boss';
    const baseYaw = Math.atan2(e.nx, e.nz) + (inward ? Math.PI : 0);
    const spread = isHurt ? 1.85 : 1.62;
    const spawnY = Math.max(0.04, e.y);

    for (let i = 0; i < count; i++) {
      const slot = this.scraps[this.scrapCursor % this.scrapLimit];
      this.scrapCursor = (this.scrapCursor + 1) % this.scrapLimit;

      const angle = baseYaw + (nextRng() - 0.5) * spread;
      const speed = (isHurt ? 0.44 : 0.54) + (isHurt ? 0.92 : 1.18) * nextRng();
      const lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();

      slot.live = initialElapsedSec <= lifeSec;
      slot.isHurtScrap = isHurt;
      slot.spawnTick = e.tick;
      slot.elapsedSec = initialElapsedSec;
      slot.lifeSec = lifeSec;
      slot.x = e.x + Math.sin(angle) * 0.065;
      slot.y = spawnY + (nextRng() - 0.35) * 0.08;
      slot.z = e.z + Math.cos(angle) * 0.065;
      slot.vx = Math.sin(angle) * (speed * 1.15);
      slot.vy = (isHurt ? 0.72 : 0.92) + (isHurt ? 1.12 : 1.42) * nextRng();
      slot.vz = Math.cos(angle) * (speed * 1.15);
      slot.size = (isHurt ? 0.086 : 0.094) + 0.068 * nextRng();
      slot.thin = i % 3 === 1;
      slot.roll = nextRng() * 6.283185;
      slot.pitch = nextRng() * 3.141593;
      slot.spin = (nextRng() - 0.5) * 11.2;
      slot.colorHex = palette[(i + Math.abs(e.variant)) % palette.length];
    }
  }

  private pushContactMark(
    e: HitFlashFeedbackEvent,
    isHurt: boolean,
    initialAgeTicks: number,
    frozenNow: boolean
  ): void {
    const slot = this.marks[this.markCursor % this.marks.length];
    this.markCursor = (this.markCursor + 1) % this.marks.length;

    const maxDur = isHurt ? TIMING.hurtCreaseDurationTicks : TIMING.hitBurstDurationTicks;
    const initAnimAge = frozenNow ? Math.min(1.2, initialAgeTicks) : initialAgeTicks;

    slot.live = initAnimAge <= maxDur;
    slot.id = e.id;
    slot.spawnTick = e.tick;
    slot.animAgeTicks = initAnimAge;
    slot.frozenTicks = frozenNow ? Math.max(0, initialAgeTicks - initAnimAge) : 0;
    slot.isHurt = isHurt;
    slot.inwardFlip = !isHurt && e.source === 'hero' && e.target === 'boss';
    slot.x = e.x;
    slot.y = e.y;
    slot.z = e.z;
    slot.nx = e.nx;
    slot.nz = e.nz;
    slot.variant = e.variant;
  }

  private hasAccompanyingInterrupt(
    events: readonly HitFlashFeedbackEvent[],
    hurtEvent: HitFlashFeedbackEvent
  ): boolean {
    for (let j = 0; j < events.length; j++) {
      const q = events[j];
      if (
        q.kind === 'interrupt' &&
        q.epoch === hurtEvent.epoch &&
        q.tick === hurtEvent.tick &&
        q.source === hurtEvent.source &&
        q.target === hurtEvent.target
      ) {
        return true;
      }
    }
    return false;
  }

  private stepScraps(dtTicks: number, hitStopNow: boolean): void {
    const hz = TIMING.simulatorHz;
    const stepSec =
      dtTicks > 0
        ? (dtTicks / hz) * (hitStopNow ? TIMING.hitStopScrapDriftScale : 1.0)
        : 0;
    const gravity = BUDGET.gravityMps2;
    const restY = BUDGET.groundRestY;
    const dragK = BUDGET.airDragCoeff;
    const obj = this.dummyObj;
    let count = 0;

    for (let i = 0; i < this.scrapLimit; i++) {
      const b = this.scraps[i];
      if (!b.live) continue;
      b.elapsedSec += stepSec;
      const s = b.elapsedSec;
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
      const slide = tRest > 0 ? 0.018 * (1 - Math.exp(-tRest * 12)) : 0;
      const horiz = airDisp + slide;

      const fade = clamp((b.lifeSec - s) / 0.105, 0, 1);
      const scale = b.size * Math.sqrt(fade);
      const posY = Math.max(restY, b.y + b.vy * tAir - 0.5 * gravity * tAir * tAir);

      obj.position.set(b.x + b.vx * horiz, posY, b.z + b.vz * horiz);
      let rx = b.pitch * 0.6 + tAir * b.spin * 0.45;
      const ry = b.roll + tAir * b.spin;
      let rz = b.pitch + tAir * b.spin * 0.83;
      if (tRest > 0) {
        const flat = 1 - smooth01(tRest / 0.08);
        rx *= flat;
        rz *= flat;
      }
      obj.rotation.set(rx, ry, rz);
      obj.scale.set(
        scale,
        b.thin ? scale * 0.28 : scale * 0.72,
        b.thin ? scale * 0.22 : scale * 0.75
      );
      obj.updateMatrix();

      this.scrapsMesh.setMatrixAt(count, obj.matrix);
      this.scrapsMesh.setColorAt(count, getCachedColor(b.colorHex));
      count++;
    }

    this.activeScrapCount = count;
    this.scrapsMesh.count = count;
    this.scrapsMesh.visible = count > 0;
    if (count > 0) {
      setAttrUpdateRange(this.scrapsMesh.instanceMatrix, this.matRange, count * 16);
      if (this.scrapsMesh.instanceColor) {
        setAttrUpdateRange(this.scrapsMesh.instanceColor, this.instColRange, count * 3);
      }
    }
  }

  private stepAndRenderMarks(
    dtTicks: number,
    hitStopNow: boolean,
    camera: THREE.Camera
  ): void {
    const axes = extractCameraBasis(camera);
    const isLow = this.quality === 'low';
    this.inkStream.begin();
    let liveMarks = 0;

    for (let i = 0; i < this.marks.length; i++) {
      const m = this.marks[i];
      if (!m.live) continue;

      if (dtTicks > 0) {
        if (hitStopNow && m.frozenTicks < TIMING.maxHitStopFreezeTicks) {
          m.frozenTicks += dtTicks;
        } else {
          m.animAgeTicks += dtTicks;
        }
      }

      const maxDur = m.isHurt
        ? TIMING.hurtCreaseDurationTicks
        : TIMING.hitBurstDurationTicks;
      if (m.animAgeTicks > maxDur) {
        m.live = false;
        continue;
      }

      liveMarks++;
      this.renderSingleMarkSlot(m, axes, isLow);
    }

    this.activeMarkCount = liveMarks;
    this.inkStream.end();
  }

  private renderSingleMarkSlot(
    m: ContactMarkSlot,
    axes: CameraBasisAxes,
    isLow: boolean
  ): void {
    _markInkCarrier.kind = m.isHurt ? 'hurt' : 'hit';
    _markInkCarrier.source = m.inwardFlip ? 'hero' : 'boss';
    _markInkCarrier.target = m.inwardFlip ? 'boss' : 'hero';
    _markInkCarrier.x = m.x;
    _markInkCarrier.y = m.y;
    _markInkCarrier.z = m.z;
    _markInkCarrier.nx = m.nx;
    _markInkCarrier.nz = m.nz;
    _markInkCarrier.variant = m.variant;
    _markInkCarrier.ageTicks = m.animAgeTicks;
    _markInkCarrier.frozenTicks = 0;
    _markInkCarrier.lowQuality = isLow;
    emitHitContactInk(this.inkStream, _markInkCarrier, axes);
  }

  public update(
    runtime: HitFlashRuntime,
    _scene: THREE.Object3D,
    camera: THREE.Camera
  ): void {
    const state = runtime.state;
    const nowTick = state.tick;
    this.setQuality(runtime.quality);

    if (this.epoch !== state.epoch || (this.lastTick >= 0 && nowTick < this.lastTick)) {
      this.epoch = state.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.filteredDupHurtCount = 0;
      this.clear();
    }

    this.group.visible = state.playing;
    if (!state.playing) return;

    const hitStopNow = isHitStopFlagActive(state, runtime.hitStop, runtime.poseHold);
    this.hitStopActive = hitStopNow;

    const isFirstTick = this.lastTick < 0;
    const dtTicks = isFirstTick ? 0 : nowTick - this.lastTick;

    if (dtTicks > 0) {
      this.stepScraps(dtTicks, hitStopNow);
    }

    if (isFirstTick || dtTicks > 0) {
      const events = state.events;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.epoch !== this.epoch || e.id <= this.lastEventId) continue;
        const age = nowTick - e.tick;
        if (age < 0) continue;
        this.lastEventId = e.id;
        if (age > TIMING.maxEventCatchupTicks) continue;

        if (e.kind !== 'hit' && e.kind !== 'hurt') continue;

        if (e.kind === 'hurt' && this.hasAccompanyingInterrupt(events, e)) {
          this.filteredDupHurtCount++;
          continue;
        }

        const isHurt = e.kind === 'hurt';
        const initSec =
          (age / TIMING.simulatorHz) *
          (hitStopNow ? TIMING.hitStopScrapDriftScale : 1.0);
        this.pushContactMark(e, isHurt, age, hitStopNow);
        this.emitContactScraps(e, isHurt, initSec);
      }

      this.lastTick = nowTick;
    }

    this.stepScraps(0, hitStopNow);
    this.stepAndRenderMarks(dtTicks, hitStopNow, camera);
  }

  public getStats(): HitFlashScrapsStats {
    const inkVerts = this.inkStream.count;
    const inkTris = Math.floor(inkVerts / 3);
    const scrapTris = this.activeScrapCount * BUDGET.scrapTrianglesPerInstance;
    return {
      activeMarks: this.activeMarkCount,
      activeScraps: this.activeScrapCount,
      scrapPoolLimit: this.scrapLimit,
      filteredDuplicateHurtCount: this.filteredDupHurtCount,
      hitStopActive: this.hitStopActive,
      inkVertices: inkVerts,
      inkTriangles: inkTris,
      totalTriangles: inkTris + scrapTris,
      materials: BUDGET.materials
    };
  }

  public dispose(): void {
    this.clear();
    this.inkStream.dispose();
    this.scrapGeo.dispose();
    this.scrapMat.dispose();
    this.scrapsMesh.dispose();
    this.group.clear();
  }
}

interface MutableMarkInkCarrier {
  kind: HitContactEventKind;
  source: 'hero' | 'boss' | 'world';
  target: 'hero' | 'boss' | 'world' | null;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  variant: number;
  ageTicks: number;
  frozenTicks: number;
  lowQuality: boolean;
}

const _markInkCarrier: MutableMarkInkCarrier = {
  kind: 'hit',
  source: 'hero',
  target: 'boss',
  x: 0,
  y: 0,
  z: 0,
  nx: 0,
  nz: 1,
  variant: 0,
  ageTicks: 0,
  frozenTicks: 0,
  lowQuality: false
};

export function createHitFlashScrapsFX(
  options?: HitFlashScrapsOptions
): HitFlashScrapsFX {
  return new HitFlashScrapsFX(options);
}
