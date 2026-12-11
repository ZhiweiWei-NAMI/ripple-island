import * as THREE from 'three';
import assetSpecJson from './asset.json';

export type FXQuality = 'high' | 'low';
export type BladeSwingEventKind = 'hit' | 'swing' | 'whiff';

export interface BladeHeroState {
  readonly phase: string;
  readonly progress: number;
  readonly actionId: number;
  readonly variant: number;
  readonly attackYaw: number;
}

export interface BladeFeedbackEvent {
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

export interface BasicBladeTrailRuntimeState {
  readonly tick: number;
  readonly epoch: number;
  readonly playing: boolean;
  readonly hero: BladeHeroState;
  readonly events: readonly BladeFeedbackEvent[];
}

export interface BasicBladeTrailRuntime {
  readonly state: BasicBladeTrailRuntimeState;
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

export interface BladeTrailSample {
  readonly tick: number;
  readonly hiltX: number;
  readonly hiltY: number;
  readonly hiltZ: number;
  readonly tipX: number;
  readonly tipY: number;
  readonly tipZ: number;
  readonly variant: number;
}

export interface BasicBladeTrailAssetSpec {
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
    readonly heroAttackDurationTicks: number;
    readonly sampleWindowFirstTick: number;
    readonly sampleWindowLastTick: number;
    readonly hitCreaseTicks: number;
    readonly trailMaxAgeTicksLow: number;
    readonly trailMaxAgeTicksHigh: number;
    readonly maxEventCatchupTicks: number;
    readonly shredLifetimeSec: readonly [number, number];
  };
  readonly budgets: {
    readonly hitDepthBiasMeters: number;
    readonly groundRestY: number;
    readonly gravityMps2: number;
    readonly airDragCoeff: number;
    readonly minBladeSpanMeters: number;
    readonly maxBladeSpanMeters: number;
    readonly minSwingArcMeters: number;
    readonly maxTeleportJumpMeters: number;
    readonly lowMaxShreds: number;
    readonly highMaxShreds: number;
    readonly shredsPerHitLow: number;
    readonly shredsPerHitHigh: number;
    readonly shredTrianglesPerInstance: number;
    readonly hitMarkCapacity: number;
    readonly trailRingCapacity: number;
    readonly subdivisionsLow: number;
    readonly subdivisionsHigh: number;
    readonly inkMaxVerticesLow: number;
    readonly inkMaxVerticesHigh: number;
    readonly materials: number;
  };
}

export interface BasicBladeTrailOptions {
  readonly quality?: FXQuality;
  readonly sampleWindowFirstTick?: number;
  readonly sampleWindowLastTick?: number;
}

export interface BasicBladeTrailStats {
  readonly activeSamples: number;
  readonly activeHitMarks: number;
  readonly activeShreds: number;
  readonly shredPoolLimit: number;
  readonly inkVertices: number;
  readonly inkTriangles: number;
  readonly totalTriangles: number;
  readonly materials: number;
  readonly lastVariant: number;
  readonly anchorsBound: boolean;
}

interface MutableTrailSlot {
  live: boolean;
  tick: number;
  hiltX: number;
  hiltY: number;
  hiltZ: number;
  tipX: number;
  tipY: number;
  tipZ: number;
  variant: number;
}

interface HitCreaseSlot {
  live: boolean;
  id: number;
  tick: number;
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
  variant: number;
}

interface BladeShredSlot {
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
  thin: boolean;
  roll: number;
  pitch: number;
  spin: number;
  colorHex: string;
}

const SPEC = assetSpecJson as unknown as BasicBladeTrailAssetSpec;
const PAL = SPEC.palette;
const TIMING = SPEC.timing;
const BUDGET = SPEC.budgets;

const COL_LEADING_WHITE = PAL.leadingPaperWhite ?? '#FAF6EE';
const COL_MID_CYAN = PAL.midSeaCyan ?? '#7EC8CE';
const COL_INNER_SEAFOAM = PAL.innerSeafoamLight ?? '#BEE8E4';
const COL_INK_SHADOW = PAL.trailingInkShadow ?? '#42646A';
const COL_WAKE_MIST = PAL.wakeMistPaper ?? '#E8F4F2';
const COL_BACKHAND_TEAL = PAL.backhandTealAccent ?? '#5CAFB8';
const COL_SHRED_LIGHT = PAL.shredCyanLight ?? '#C9ECE8';
const COL_SHRED_TEAL = PAL.shredSeaTeal ?? '#74BEC5';

const SHRED_PALETTE_FOREHAND: readonly string[] = [
  COL_LEADING_WHITE,
  COL_INNER_SEAFOAM,
  COL_MID_CYAN,
  COL_SHRED_LIGHT
];

const SHRED_PALETTE_BACKHAND: readonly string[] = [
  COL_INNER_SEAFOAM,
  COL_BACKHAND_TEAL,
  COL_LEADING_WHITE,
  COL_SHRED_TEAL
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

interface PreallocUpdateRange {
  start: number;
  count: number;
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

// Pre-allocated scratch buffers for 0-heap-allocation ribbon, hit crease & shred updates
const _hiltPos = new THREE.Vector3();
const _tipPos = new THREE.Vector3();
const _hA = new THREE.Vector3();
const _tA = new THREE.Vector3();
const _hB = new THREE.Vector3();
const _tB = new THREE.Vector3();
const _dirA = new THREE.Vector3();
const _dirB = new THREE.Vector3();
const _tanVec = new THREE.Vector3();
const _foldNormA = new THREE.Vector3();
const _foldNormB = new THREE.Vector3();
const _q0 = new THREE.Vector3();
const _q1 = new THREE.Vector3();
const _q2 = new THREE.Vector3();
const _q3 = new THREE.Vector3();

const _camX = new THREE.Vector3();
const _camY = new THREE.Vector3();
const _camN = new THREE.Vector3();
const _hitAnchor = new THREE.Vector3();
const _hitFwd = new THREE.Vector3();
const _hitUp = new THREE.Vector3();
const _bDiff = new THREE.Vector3();
const _bSide = new THREE.Vector3();
const _c0 = new THREE.Vector3();
const _c1 = new THREE.Vector3();
const _c2 = new THREE.Vector3();
const _c3 = new THREE.Vector3();

const MAX_ACTIVE_KEEP = 10;
const _orderedSlots: MutableTrailSlot[] = new Array<MutableTrailSlot>(MAX_ACTIVE_KEEP);

function evalCatmullRom1D(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

function evalInterpolatedBlade(
  slots: readonly BladeTrailSample[],
  count: number,
  segIdx: number,
  u: number,
  outHilt: THREE.Vector3,
  outTip: THREE.Vector3
): void {
  const i0 = segIdx > 0 ? segIdx - 1 : 0;
  const i1 = segIdx;
  const i2 = segIdx + 1;
  const i3 = segIdx + 2 < count ? segIdx + 2 : count - 1;
  const s0 = slots[i0];
  const s1 = slots[i1];
  const s2 = slots[i2];
  const s3 = slots[i3];

  outHilt.set(
    evalCatmullRom1D(s0.hiltX, s1.hiltX, s2.hiltX, s3.hiltX, u),
    evalCatmullRom1D(s0.hiltY, s1.hiltY, s2.hiltY, s3.hiltY, u),
    evalCatmullRom1D(s0.hiltZ, s1.hiltZ, s2.hiltZ, s3.hiltZ, u)
  );
  outTip.set(
    evalCatmullRom1D(s0.tipX, s1.tipX, s2.tipX, s3.tipX, u),
    evalCatmullRom1D(s0.tipY, s1.tipY, s2.tipY, s3.tipY, u),
    evalCatmullRom1D(s0.tipZ, s1.tipZ, s2.tipZ, s3.tipZ, u)
  );
}

function setRailPoint(
  out: THREE.Vector3,
  tip: THREE.Vector3,
  inwardDir: THREE.Vector3,
  foldNorm: THREE.Vector3,
  radialOffset: number,
  widthMeters: number,
  bandRatio: number,
  liftMeters: number
): THREE.Vector3 {
  const r = radialOffset + widthMeters * bandRatio;
  out.set(
    tip.x + inwardDir.x * r + foldNorm.x * liftMeters,
    tip.y + inwardDir.y * r + foldNorm.y * liftMeters,
    tip.z + inwardDir.z * r + foldNorm.z * liftMeters
  );
  return out;
}

function drawHitBeam(
  ink: SkillInk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  width: number,
  colorHex: string,
  alpha: number,
  facingNormal: THREE.Vector3
): void {
  _bDiff.subVectors(b, a);
  _bSide.crossVectors(_bDiff, facingNormal);
  const lenSq = _bSide.lengthSq();
  if (lenSq < 1e-8) {
    _bSide.set(width * 0.5, 0, 0);
  } else {
    _bSide.multiplyScalar((width * 0.5) / Math.sqrt(lenSq));
  }
  _q0.copy(a).add(_bSide);
  _q1.copy(a).sub(_bSide);
  _q2.copy(b).sub(_bSide);
  _q3.copy(b).add(_bSide);
  ink.quad(_q0, _q1, _q2, _q3, colorHex, alpha);
}

function setHitCreasePoint(out: THREE.Vector3, u: number, v: number, depth = 0): THREE.Vector3 {
  out.set(
    _hitAnchor.x + _hitFwd.x * u + _hitUp.x * v + _camN.x * depth,
    _hitAnchor.y + _hitFwd.y * u + _hitUp.y * v + _camN.y * depth,
    _hitAnchor.z + _hitFwd.z * u + _hitUp.z * v + _camN.z * depth
  );
  return out;
}

/**
 * Emits a localized origami cut micro-crease strictly at a confirmed hero `hit` coordinate.
 * Never emitted on pure whiff (`swing`/`whiff`). Zero heap allocations per call.
 */
export function emitBladeHitCreaseInk(
  ink: SkillInk,
  worldX: number,
  worldY: number,
  worldZ: number,
  nx: number,
  nz: number,
  variant: number,
  ageTicks: number,
  camera?: THREE.Camera
): void {
  if (ageTicks < 0 || ageTicks > TIMING.hitCreaseTicks) return;
  const f = 1 - smooth01((ageTicks - 2.5) / Math.max(1, TIMING.hitCreaseTicks - 2.5));
  if (f < 0.01) return;

  const isBackhand = (Math.abs(variant) & 1) === 1;
  const cutSign = isBackhand ? -1 : 1;

  if (camera) {
    _camX.set(1, 0, 0).applyQuaternion(camera.quaternion);
    _camY.set(0, 1, 0).applyQuaternion(camera.quaternion);
    _camN.set(0, 0, 1).applyQuaternion(camera.quaternion);

    _bDiff.set(-nx, 0, -nz);
    if (_bDiff.lengthSq() < 1e-4) _bDiff.set(1, 0, 0);
    _bDiff.normalize();

    const px = _bDiff.dot(_camX);
    const py = _bDiff.dot(_camY);
    _hitFwd.copy(_camX).multiplyScalar(px).addScaledVector(_camY, py);
    if (_hitFwd.lengthSq() < 0.0025) {
      _hitFwd.copy(_camX);
    } else {
      _hitFwd.normalize();
    }
    _hitUp.crossVectors(_camN, _hitFwd).normalize();

    const bias = BUDGET.hitDepthBiasMeters;
    _hitAnchor.set(
      worldX + _camN.x * bias,
      worldY + _camN.y * bias,
      worldZ + _camN.z * bias
    );
  } else {
    const len = Math.hypot(nx, nz);
    const dx = len > 1e-4 ? nx / len : 0;
    const dz = len > 1e-4 ? nz / len : 1;
    _camN.set(dx, 0.35, dz).normalize();
    _hitFwd.set(dz, 0, -dx);
    _hitUp.crossVectors(_camN, _hitFwd).normalize();
    _hitAnchor.set(worldX + dx * 0.08, worldY + 0.04, worldZ + dz * 0.08);
  }

  const press = 0.055 * Math.sin(clamp((ageTicks + 0.5) / 7.5) * Math.PI);
  const spread = 0.85 + 0.25 * smooth01((ageTicks + 0.4) / 4.5);
  const midTint = isBackhand ? COL_BACKHAND_TEAL : COL_MID_CYAN;

  // Angled local origami cut furrow (#42646A ink shadow + cyan bevel + #FAF6EE razor lip)
  setHitCreasePoint(_c0, -0.155 * spread, -0.105 * cutSign * spread, 0);
  setHitCreasePoint(_c1, 0.032 + press, 0.012 * cutSign, 0.002);
  setHitCreasePoint(_c2, 0.175 * spread, 0.118 * cutSign * spread, 0);

  drawHitBeam(ink, _c0, _c1, 0.044, COL_INK_SHADOW, f * 0.94, _camN);
  drawHitBeam(ink, _c1, _c2, 0.040, COL_INK_SHADOW, f * 0.94, _camN);

  // Parted folded paper notch triangles along the cut incision
  setHitCreasePoint(_c3, -0.018, 0.072 * cutSign * spread, 0.003);
  ink.tri(_c0, _c1, _c3, midTint, f * 0.95);
  setHitCreasePoint(_c3, 0.024, -0.066 * cutSign * spread, 0.003);
  ink.tri(_c1, _c2, _c3, COL_INNER_SEAFOAM, f * 0.92);

  drawHitBeam(ink, _c0, _c1, 0.018, COL_LEADING_WHITE, f * 0.98, _camN);
  drawHitBeam(ink, _c1, _c2, 0.016, COL_LEADING_WHITE, f * 0.98, _camN);
}

/**
 * Emits the 3-layer origami crescent blade ribbon (#FAF6EE warm-white leading cut edge +
 * #BEE8E4/#7EC8CE stepped sea-cyan middle facets + #42646A deep cyan-ink shadow backing)
 * strictly from ordered real `(hilt, tip)` samples. Zero heap allocations per call.
 * Pure swing/whiff ribbon — never draws a duplicate blade mesh, paper shreds, or hit-flash star.
 */
export function emitBasicBladeTrailInk(
  ink: SkillInk,
  samples: readonly BladeTrailSample[],
  sampleCount: number,
  nowTick: number,
  lowQuality: boolean
): void {
  if (sampleCount < 2) return;
  const maxAge = lowQuality ? TIMING.trailMaxAgeTicksLow : TIMING.trailMaxAgeTicksHigh;

  let arcLength = 0;
  for (let i = 1; i < sampleCount; i++) {
    const a = samples[i - 1];
    const b = samples[i];
    if (b.tick - a.tick > 3.5) return;
    const dx = b.tipX - a.tipX;
    const dy = b.tipY - a.tipY;
    const dz = b.tipZ - a.tipZ;
    const stepDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (stepDist > BUDGET.maxTeleportJumpMeters) return;
    arcLength += stepDist;
  }

  if (arcLength < BUDGET.minSwingArcMeters) return;

  const power = clamp((arcLength - 0.065) / 0.58, 0.18, 1.0);
  const headSample = samples[sampleCount - 1];
  const isBackhand = (Math.abs(headSample.variant) & 1) === 1;
  const foldSign = isBackhand ? -1 : 1;
  const midPrimary = isBackhand ? COL_BACKHAND_TEAL : COL_MID_CYAN;
  const subdiv = lowQuality ? BUDGET.subdivisionsLow : BUDGET.subdivisionsHigh;
  const totalSubSteps = (sampleCount - 1) * subdiv;

  for (let seg = 0; seg < sampleCount - 1; seg++) {
    const sA = samples[seg];
    const sB = samples[seg + 1];

    for (let sub = 0; sub < subdiv; sub++) {
      const u0 = sub / subdiv;
      const u1 = (sub + 1) / subdiv;
      const global0 = (seg * subdiv + sub) / totalSubSteps;
      const global1 = (seg * subdiv + sub + 1) / totalSubSteps;

      const tick0 = sA.tick + (sB.tick - sA.tick) * u0;
      const tick1 = sA.tick + (sB.tick - sA.tick) * u1;
      const age0 = clamp(1 - (nowTick - tick0) / maxAge, 0, 1);
      const age1 = clamp(1 - (nowTick - tick1) / maxAge, 0, 1);
      if (age0 <= 0.01 && age1 <= 0.01) continue;

      evalInterpolatedBlade(samples, sampleCount, seg, u0, _hA, _tA);
      evalInterpolatedBlade(samples, sampleCount, seg, u1, _hB, _tB);

      _dirA.subVectors(_hA, _tA);
      const spanA = _dirA.length();
      _dirB.subVectors(_hB, _tB);
      const spanB = _dirB.length();
      if (
        spanA < BUDGET.minBladeSpanMeters ||
        spanB < BUDGET.minBladeSpanMeters ||
        spanA > BUDGET.maxBladeSpanMeters ||
        spanB > BUDGET.maxBladeSpanMeters
      ) {
        continue;
      }
      _dirA.multiplyScalar(1 / spanA);
      _dirB.multiplyScalar(1 / spanB);

      _tanVec.subVectors(_tB, _tA);
      if (_tanVec.lengthSq() < 1e-7) continue;
      _tanVec.normalize();

      _foldNormA.crossVectors(_dirA, _tanVec);
      if (_foldNormA.lengthSq() < 1e-6) {
        _foldNormA.set(0, 1, 0);
      } else {
        _foldNormA.normalize();
      }
      _foldNormB.crossVectors(_dirB, _tanVec);
      if (_foldNormB.lengthSq() < 1e-6) {
        _foldNormB.set(0, 1, 0);
      } else {
        _foldNormB.normalize();
      }

      // Crescent width profile: tapers cleanly to sharp origami points at tail (0) and tip (1)
      const crescent0 = Math.pow(Math.sin(Math.PI * clamp(global0, 0.02, 0.98)), 0.72);
      const crescent1 = Math.pow(Math.sin(Math.PI * clamp(global1, 0.02, 0.98)), 0.72);
      const w0 = (0.018 + (isBackhand ? 0.255 : 0.235) * crescent0) * power;
      const w1 = (0.018 + (isBackhand ? 0.255 : 0.235) * crescent1) * power;
      const leadOut0 = -0.016 * crescent0;
      const leadOut1 = -0.016 * crescent1;

      const a0 = smooth01(age0) * (0.26 + 0.74 * smooth01(global0 / 0.22));
      const a1 = smooth01(age1) * (0.26 + 0.74 * smooth01(global1 / 0.22));
      const lift0 = 0.016 * crescent0 * foldSign;
      const lift1 = 0.016 * crescent1 * foldSign;

      // Outer micro ink hairline for legibility on bone-white sand
      setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, -0.045, -lift0 * 0.3);
      setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 0.015, 0);
      setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 0.015, 0);
      setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, -0.045, -lift1 * 0.3);
      ink.quad(_q0, _q1, _q2, _q3, COL_INK_SHADOW, a0 * 0.62, a1 * 0.68);

      // Layer 1: #FAF6EE warm paper-white leading cut edge
      setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, 0.0, 0);
      setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 0.25, lift0 * 0.55);
      setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 0.25, lift1 * 0.55);
      setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, 0.0, 0);
      ink.quad(_q0, _q1, _q2, _q3, COL_LEADING_WHITE, a0 * 0.94, a1 * 0.99);

      // Layer 2a: #BEE8E4 translucent bright seafoam upper-middle origami facet
      setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, 0.23, lift0 * 0.55);
      setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 0.58, lift0);
      setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 0.58, lift1);
      setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, 0.23, lift1 * 0.55);
      ink.quad(_q0, _q1, _q2, _q3, COL_INNER_SEAFOAM, a0 * 0.88, a1 * 0.95);

      // Layer 2b: #7EC8CE (or #5CAFB8 backhand) sea-cyan lower-middle origami facet
      setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, 0.56, lift0);
      setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 1.0, 0.002 * foldSign);
      setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 1.0, 0.002 * foldSign);
      setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, 0.56, lift1);
      ink.quad(_q0, _q1, _q2, _q3, midPrimary, a0 * 0.84, a1 * 0.92);

      // Layer 3: #42646A deep cyan-ink trailing shadow edge
      setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, 0.98, 0);
      setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 1.24, -lift0 * 0.45);
      setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 1.24, -lift1 * 0.45);
      setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, 0.98, 0);
      ink.quad(_q0, _q1, _q2, _q3, COL_INK_SHADOW, a0 * 0.56, a1 * 0.66);

      // Detached outer/inner paper wind curls matching F01 concept art
      if (!lowQuality && power > 0.34) {
        if (!isBackhand && global0 > 0.12 && global1 < 0.86) {
          setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, -0.34, lift0 * 0.7);
          setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, -0.21, lift0 * 0.9);
          setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, -0.21, lift1 * 0.9);
          setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, -0.34, lift1 * 0.7);
          ink.quad(_q0, _q1, _q2, _q3, COL_MID_CYAN, a0 * 0.68, a1 * 0.76);
        } else if (isBackhand && global0 > 0.08 && global1 < 0.82) {
          // Backhand variant: twin split swallowtail wake ribbons
          setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, 1.42, lift0 * 0.65);
          setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, 1.58, lift0 * 0.85);
          setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, 1.58, lift1 * 0.85);
          setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, 1.42, lift1 * 0.65);
          ink.quad(_q0, _q1, _q2, _q3, COL_WAKE_MIST, a0 * 0.58, a1 * 0.66);

          setRailPoint(_q0, _tA, _dirA, _foldNormA, leadOut0, w0, -0.30, -lift0 * 0.6);
          setRailPoint(_q1, _tA, _dirA, _foldNormA, leadOut0, w0, -0.18, -lift0 * 0.8);
          setRailPoint(_q2, _tB, _dirB, _foldNormB, leadOut1, w1, -0.18, -lift1 * 0.8);
          setRailPoint(_q3, _tB, _dirB, _foldNormB, leadOut1, w1, -0.30, -lift1 * 0.6);
          ink.quad(_q0, _q1, _q2, _q3, COL_BACKHAND_TEAL, a0 * 0.64, a1 * 0.72);
        }
      }
    }
  }
}

/**
 * 5-facet origami cut-paper sliver geometry with counter-clockwise winding around `+Y` apex `F`,
 * guaranteeing 100% `+Y` outward vertex normals and `tone <= 1.0`.
 */
function createBladeSliverGeometry(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const A = [-0.88, -0.02, -0.16] as const;
  const B = [-0.12, 0.04, -0.34] as const;
  const C = [0.92, 0.03, -0.08] as const;
  const D = [0.46, -0.03, 0.24] as const;
  const E = [-0.44, -0.04, 0.28] as const;
  const F = [0.02, 0.16, 0.01] as const;

  const facets: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
    number
  ][] = [
    [A, F, B, 1.0],
    [B, F, C, 0.97],
    [C, F, D, 0.82],
    [D, F, E, 0.74],
    [E, F, A, 0.88]
  ];

  const pos = new Float32Array(facets.length * 9);
  const col = new Float32Array(facets.length * 9);
  let ptr = 0;
  for (let i = 0; i < facets.length; i++) {
    const [p0, p1, p2, tone] = facets[i];
    pos[ptr] = p0[0];
    pos[ptr + 1] = p0[1];
    pos[ptr + 2] = p0[2];
    pos[ptr + 3] = p1[0];
    pos[ptr + 4] = p1[1];
    pos[ptr + 5] = p1[2];
    pos[ptr + 6] = p2[0];
    pos[ptr + 7] = p2[1];
    pos[ptr + 8] = p2[2];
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

class BladeInkStream implements SkillInk {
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
      name: 'fx.basic-blade-trail-ink-mat',
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      toneMapped: false
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.name = 'fx.basic-blade-trail-crescent';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
    this.mesh.visible = false;
  }

  public begin(): void {
    this.vertexCount = 0;
  }

  private pushVertex(p: THREE.Vector3, c: THREE.Color, a: number): void {
    const i = this.vertexCount;
    this.posAttr.setXYZ(i, p.x, p.y, p.z);
    this.colAttr.setXYZW(i, c.r, c.g, c.b, a);
    this.vertexCount = i + 1;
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
    this.tri(a, b, c, colorHex, opacity, opacity, end);
    this.tri(c, d, a, colorHex, end, end, opacity);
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

export class BasicBladeTrailFX {
  public readonly group: THREE.Group;
  public readonly crescentMesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  public readonly shredsMesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;

  private readonly inkStream: BladeInkStream;
  private readonly shredGeo: THREE.BufferGeometry;
  private readonly shredMat: THREE.MeshBasicMaterial;
  private readonly trailRing: readonly MutableTrailSlot[];
  private readonly hitMarks: readonly HitCreaseSlot[];
  private readonly shreds: readonly BladeShredSlot[];
  private readonly dummyObj = new THREE.Object3D();
  private readonly matRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly instColRange: PreallocUpdateRange = { start: 0, count: 0 };
  private readonly sampleFirstTick: number;
  private readonly sampleLastTick: number;

  private hiltAnchor: THREE.Object3D | null = null;
  private tipAnchor: THREE.Object3D | null = null;
  private quality: FXQuality;
  private shredLimit: number;
  private ringHead = 0;
  private ringCount = 0;
  private hitMarkCursor = 0;
  private shredCursor = 0;
  private epoch = -999999;
  private lastTick = -1;
  private lastEventId = -1;
  private prevActionId = -999999;
  private activeSampleCount = 0;
  private activeHitMarkCount = 0;
  private activeShredCount = 0;
  private lastVariant = 0;

  public constructor(options: BasicBladeTrailOptions = {}) {
    this.quality = options.quality ?? 'high';
    this.sampleFirstTick = options.sampleWindowFirstTick ?? TIMING.sampleWindowFirstTick;
    this.sampleLastTick = options.sampleWindowLastTick ?? TIMING.sampleWindowLastTick;
    const maxCap = BUDGET.highMaxShreds; // 24
    this.shredLimit = this.quality === 'low' ? BUDGET.lowMaxShreds : maxCap;

    this.group = new THREE.Group();
    this.group.name = 'fx.A095.basic-blade-trail';

    this.shredGeo = createBladeSliverGeometry();
    this.shredMat = new THREE.MeshBasicMaterial({
      name: 'fx.basic-blade-cut-shreds-mat',
      side: THREE.DoubleSide,
      vertexColors: true,
      toneMapped: false,
      depthTest: true,
      depthWrite: true
    });

    this.shredsMesh = new THREE.InstancedMesh(this.shredGeo, this.shredMat, maxCap);
    this.shredsMesh.name = 'fx.basic-blade-cut-shreds';
    this.shredsMesh.frustumCulled = false;
    this.shredsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shredsMesh.count = 0;
    this.shredsMesh.visible = false;
    this.shredsMesh.renderOrder = 3;

    const initCol = getCachedColor(COL_LEADING_WHITE);
    for (let i = 0; i < maxCap; i++) {
      this.shredsMesh.setColorAt(i, initCol);
    }
    if (this.shredsMesh.instanceColor) {
      this.shredsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }

    this.inkStream = new BladeInkStream(BUDGET.inkMaxVerticesHigh);
    this.crescentMesh = this.inkStream.mesh;

    const slots: MutableTrailSlot[] = [];
    for (let i = 0; i < BUDGET.trailRingCapacity; i++) {
      slots.push({
        live: false,
        tick: -999,
        hiltX: 0,
        hiltY: 0,
        hiltZ: 0,
        tipX: 0,
        tipY: 0,
        tipZ: 0,
        variant: 0
      });
    }
    this.trailRing = slots;

    const hitSlots: HitCreaseSlot[] = [];
    for (let i = 0; i < BUDGET.hitMarkCapacity; i++) {
      hitSlots.push({
        live: false,
        id: -1,
        tick: -999,
        x: 0,
        y: 0,
        z: 0,
        nx: 0,
        nz: 1,
        variant: 0
      });
    }
    this.hitMarks = hitSlots;

    const shredSlots: BladeShredSlot[] = [];
    for (let i = 0; i < maxCap; i++) {
      shredSlots.push({
        live: false,
        spawnTick: 0,
        lifeSec: 0.22,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.065,
        thin: true,
        roll: 0,
        pitch: 0,
        spin: 0,
        colorHex: COL_LEADING_WHITE
      });
    }
    this.shreds = shredSlots;

    this.group.add(this.shredsMesh, this.crescentMesh);
  }

  public setQuality(quality: FXQuality): void {
    if (this.quality === quality) return;
    this.quality = quality;
    const nextLimit = quality === 'low' ? BUDGET.lowMaxShreds : BUDGET.highMaxShreds;
    if (nextLimit < this.shredLimit) {
      for (let i = nextLimit; i < BUDGET.highMaxShreds; i++) {
        this.shreds[i].live = false;
      }
    }
    this.shredLimit = nextLimit;
  }

  public clearTrail(): void {
    for (let i = 0; i < this.trailRing.length; i++) {
      this.trailRing[i].live = false;
    }
    this.ringHead = 0;
    this.ringCount = 0;
    this.activeSampleCount = 0;
    this.inkStream.clear();
  }

  public clear(): void {
    this.clearTrail();
    for (let i = 0; i < this.hitMarks.length; i++) {
      this.hitMarks[i].live = false;
    }
    for (let i = 0; i < this.shreds.length; i++) {
      this.shreds[i].live = false;
    }
    this.hitMarkCursor = 0;
    this.shredCursor = 0;
    this.activeHitMarkCount = 0;
    this.activeShredCount = 0;
    this.shredsMesh.count = 0;
    this.shredsMesh.visible = false;
  }

  private resolveKnifeAnchors(scene: THREE.Object3D): boolean {
    if (!this.hiltAnchor || !this.hiltAnchor.parent) {
      this.hiltAnchor = scene.getObjectByName('moss.hero.knife.hilt') ?? null;
    }
    if (!this.tipAnchor || !this.tipAnchor.parent) {
      this.tipAnchor = scene.getObjectByName('moss.hero.knife.tip') ?? null;
    }
    return this.hiltAnchor !== null && this.tipAnchor !== null;
  }

  public emitHitShreds(
    seedId: number,
    spawnTick: number,
    x: number,
    y: number,
    z: number,
    nx: number,
    nz: number,
    variant: number,
    count: number
  ): void {
    seedRng(((seedId + 23) * 1640531513) | 0);
    const isBackhand = (Math.abs(variant) & 1) === 1;
    const palette = isBackhand ? SHRED_PALETTE_BACKHAND : SHRED_PALETTE_FOREHAND;
    const baseYaw = Math.atan2(nx, nz) + Math.PI + (isBackhand ? -0.32 : 0.32);
    const lifeRange = TIMING.shredLifetimeSec;

    for (let i = 0; i < count; i++) {
      const slot = this.shreds[this.shredCursor % this.shredLimit];
      this.shredCursor = (this.shredCursor + 1) % this.shredLimit;

      const angle = baseYaw + (nextRng() - 0.5) * 1.38;
      const speed = 0.42 + 0.68 * nextRng();

      slot.live = true;
      slot.spawnTick = spawnTick;
      slot.lifeSec = lifeRange[0] + (lifeRange[1] - lifeRange[0]) * nextRng();
      slot.x = x + Math.sin(angle) * 0.025;
      slot.y = Math.max(0.04, y + (nextRng() - 0.4) * 0.05);
      slot.z = z + Math.cos(angle) * 0.025;
      slot.vx = Math.sin(angle) * speed;
      slot.vy = 0.18 + 0.48 * nextRng();
      slot.vz = Math.cos(angle) * speed;
      slot.size = 0.056 + 0.048 * nextRng();
      slot.thin = i % 3 !== 2;
      slot.roll = nextRng() * 6.283185;
      slot.pitch = nextRng() * 3.141593;
      slot.spin = (nextRng() - 0.5) * 12.5;
      slot.colorHex = palette[(i + Math.abs(variant)) % palette.length];
    }
  }

  private recordHeroHit(event: BladeFeedbackEvent): void {
    const slot = this.hitMarks[this.hitMarkCursor];
    this.hitMarkCursor = (this.hitMarkCursor + 1) % this.hitMarks.length;
    slot.live = true;
    slot.id = event.id;
    slot.tick = event.tick;
    slot.x = event.x;
    slot.y = event.y;
    slot.z = event.z;
    slot.nx = event.nx;
    slot.nz = event.nz;
    slot.variant = event.variant;

    const burst = this.quality === 'low' ? BUDGET.shredsPerHitLow : BUDGET.shredsPerHitHigh;
    this.emitHitShreds(
      event.id,
      event.tick,
      event.x,
      event.y,
      event.z,
      event.nx,
      event.nz,
      event.variant,
      burst
    );
  }

  private pushBladeSample(
    nowTick: number,
    hx: number,
    hy: number,
    hz: number,
    tx: number,
    ty: number,
    tz: number,
    variant: number
  ): void {
    const dxSpan = hx - tx;
    const dySpan = hy - ty;
    const dzSpan = hz - tz;
    const span = Math.sqrt(dxSpan * dxSpan + dySpan * dySpan + dzSpan * dzSpan);
    if (span < BUDGET.minBladeSpanMeters || span > BUDGET.maxBladeSpanMeters) {
      return;
    }

    if (this.ringCount > 0) {
      const prevIdx = (this.ringHead - 1 + this.trailRing.length) % this.trailRing.length;
      const candidate = this.trailRing[prevIdx];
      if (candidate.live) {
        const jx = tx - candidate.tipX;
        const jy = ty - candidate.tipY;
        const jz = tz - candidate.tipZ;
        const stepDist = Math.sqrt(jx * jx + jy * jy + jz * jz);
        if (stepDist > BUDGET.maxTeleportJumpMeters) {
          this.clearTrail();
        }
      }
    }

    const slot = this.trailRing[this.ringHead];
    slot.live = true;
    slot.tick = nowTick;
    slot.hiltX = hx;
    slot.hiltY = hy;
    slot.hiltZ = hz;
    slot.tipX = tx;
    slot.tipY = ty;
    slot.tipZ = tz;
    slot.variant = variant;

    this.ringHead = (this.ringHead + 1) % this.trailRing.length;
    if (this.ringCount < this.trailRing.length) {
      this.ringCount++;
    }
    this.lastVariant = variant;
  }

  private stepShreds(nowTick: number): void {
    const hz = TIMING.simulatorHz;
    const gravity = BUDGET.gravityMps2;
    const restY = BUDGET.groundRestY;
    const dragK = BUDGET.airDragCoeff;
    const obj = this.dummyObj;
    let count = 0;

    for (let i = 0; i < this.shredLimit; i++) {
      const b = this.shreds[i];
      if (!b.live) continue;
      const s = (nowTick - b.spawnTick) / hz;
      if (s < 0) continue;
      if (s > b.lifeSec) {
        b.live = false;
        continue;
      }

      const dropH = Math.max(0, b.y - (restY - 0.001));
      const tLand = (b.vy + Math.sqrt(Math.max(0, b.vy * b.vy + 2 * gravity * dropH))) / gravity;
      const tAir = s < tLand ? s : tLand;
      const tRest = s > tLand ? s - tLand : 0;
      const airDisp = tAir * (1 - dragK * tAir);
      const slide = tRest > 0 ? 0.02 * (1 - Math.exp(-tRest * 12)) : 0;
      const horiz = airDisp + slide;

      const fade = clamp((b.lifeSec - s) / 0.095, 0, 1);
      const scale = b.size * Math.sqrt(fade);
      const posY = Math.max(restY, b.y + b.vy * tAir - 0.5 * gravity * tAir * tAir);

      obj.position.set(b.x + b.vx * horiz, posY, b.z + b.vz * horiz);
      let rx = b.pitch * 0.55 + tAir * b.spin * 0.45;
      const ry = b.roll + tAir * b.spin;
      let rz = b.pitch + tAir * b.spin * 0.82;
      if (tRest > 0) {
        const flat = 1 - smooth01(tRest / 0.075);
        rx *= flat;
        rz *= flat;
      }
      obj.rotation.set(rx, ry, rz);
      obj.scale.set(scale, b.thin ? scale * 0.28 : scale * 0.68, b.thin ? scale * 0.24 : scale * 0.72);
      obj.updateMatrix();

      this.shredsMesh.setMatrixAt(count, obj.matrix);
      this.shredsMesh.setColorAt(count, getCachedColor(b.colorHex));
      count++;
    }

    this.activeShredCount = count;
    this.shredsMesh.count = count;
    this.shredsMesh.visible = count > 0;
    if (count > 0) {
      setAttrUpdateRange(this.shredsMesh.instanceMatrix, this.matRange, count * 16);
      if (this.shredsMesh.instanceColor) {
        setAttrUpdateRange(this.shredsMesh.instanceColor, this.instColRange, count * 3);
      }
    }
  }

  private renderRibbonAndHitMarks(nowTick: number, camera?: THREE.Camera): void {
    const isLow = this.quality === 'low';
    const maxAge = isLow ? TIMING.trailMaxAgeTicksLow : TIMING.trailMaxAgeTicksHigh;
    const cap = this.trailRing.length;
    const startIdx = (this.ringHead - this.ringCount + cap) % cap;
    let validCount = 0;

    for (let i = 0; i < this.ringCount; i++) {
      const slot = this.trailRing[(startIdx + i) % cap];
      if (!slot.live) continue;
      const age = nowTick - slot.tick;
      if (age < 0 || age > maxAge + 0.5) {
        if (age > maxAge + 0.5) slot.live = false;
        continue;
      }
      if (validCount < MAX_ACTIVE_KEEP) {
        _orderedSlots[validCount] = slot;
        validCount++;
      }
    }

    this.activeSampleCount = validCount;
    this.inkStream.begin();
    if (validCount >= 2) {
      emitBasicBladeTrailInk(this.inkStream, _orderedSlots, validCount, nowTick, isLow);
    }

    let liveHits = 0;
    for (let i = 0; i < this.hitMarks.length; i++) {
      const m = this.hitMarks[i];
      if (!m.live) continue;
      const age = nowTick - m.tick;
      if (age > TIMING.hitCreaseTicks) {
        m.live = false;
        continue;
      }
      if (age >= 0) {
        liveHits++;
        emitBladeHitCreaseInk(
          this.inkStream,
          m.x,
          m.y,
          m.z,
          m.nx,
          m.nz,
          m.variant,
          age,
          camera
        );
      }
    }
    this.activeHitMarkCount = liveHits;

    this.inkStream.end();
  }

  public update(
    runtime: BasicBladeTrailRuntime,
    scene: THREE.Object3D,
    camera?: THREE.Camera
  ): void {
    const state = runtime.state;
    const nowTick = state.tick;
    this.setQuality(runtime.quality);

    if (this.epoch !== state.epoch || nowTick < this.lastTick) {
      this.epoch = state.epoch;
      this.lastTick = -1;
      this.lastEventId = -1;
      this.prevActionId = -999999;
      this.hiltAnchor = null;
      this.tipAnchor = null;
      this.clear();
    }

    this.group.visible = state.playing;
    if (!state.playing) return;

    const hero = state.hero;
    if (this.prevActionId !== hero.actionId) {
      this.clearTrail();
      this.prevActionId = hero.actionId;
    }

    if (hero.phase === 'dodge' || hero.phase === 'hurt' || hero.phase === 'dead') {
      this.clearTrail();
    }

    const hasAnchors = this.resolveKnifeAnchors(scene);
    if (!hasAnchors) {
      this.clearTrail();
    }

    if (nowTick !== this.lastTick) {
      const attackTick = hero.progress * TIMING.heroAttackDurationTicks;
      if (
        hasAnchors &&
        hero.phase === 'attack' &&
        attackTick >= this.sampleFirstTick &&
        attackTick <= this.sampleLastTick
      ) {
        this.hiltAnchor!.getWorldPosition(_hiltPos);
        this.tipAnchor!.getWorldPosition(_tipPos);
        this.pushBladeSample(
          nowTick,
          _hiltPos.x,
          _hiltPos.y,
          _hiltPos.z,
          _tipPos.x,
          _tipPos.y,
          _tipPos.z,
          hero.variant
        );
      }

      const events = state.events;
      for (let i = 0; i < events.length; i++) {
        const e = events[i];
        if (e.epoch !== this.epoch || e.id <= this.lastEventId) continue;
        const age = nowTick - e.tick;
        if (age < 0) continue;
        this.lastEventId = e.id;
        if (age > TIMING.maxEventCatchupTicks) continue;
        // Strictly emit local cut micro-crease & cut paper slivers ONLY on genuine hero hits
        if (e.kind === 'hit' && e.source === 'hero') {
          this.recordHeroHit(e);
        }
      }

      this.lastTick = nowTick;
    }

    this.stepShreds(nowTick);
    this.renderRibbonAndHitMarks(nowTick, camera);
  }

  public getStats(): BasicBladeTrailStats {
    const inkVerts = this.inkStream.count;
    const inkTris = Math.floor(inkVerts / 3);
    const shredTris = this.activeShredCount * BUDGET.shredTrianglesPerInstance;
    return {
      activeSamples: this.activeSampleCount,
      activeHitMarks: this.activeHitMarkCount,
      activeShreds: this.activeShredCount,
      shredPoolLimit: this.shredLimit,
      inkVertices: inkVerts,
      inkTriangles: inkTris,
      totalTriangles: inkTris + shredTris,
      materials: BUDGET.materials,
      lastVariant: this.lastVariant,
      anchorsBound: this.hiltAnchor !== null && this.tipAnchor !== null
    };
  }

  public dispose(): void {
    this.clear();
    this.inkStream.dispose();
    this.shredGeo.dispose();
    this.shredMat.dispose();
    this.shredsMesh.dispose();
    this.hiltAnchor = null;
    this.tipAnchor = null;
    this.group.clear();
  }
}

export function createBasicBladeTrailFX(
  options?: BasicBladeTrailOptions
): BasicBladeTrailFX {
  return new BasicBladeTrailFX(options);
}
