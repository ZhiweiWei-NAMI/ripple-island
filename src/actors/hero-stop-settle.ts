import * as T from 'three';

const RAD = Math.PI / 180;
const TAU = Math.PI * 2;

const cl = (x: number, l = 0, h = 1) => Math.min(h, Math.max(l, x));
const sm = (x: number) => {
  const u = cl(x);
  return u * u * (3 - 2 * u);
};
const mod = (p: number, n = 1) => ((p % n) + n) % n;

export const wrapAngle = (a: number, b: number) => mod(b - a + Math.PI, TAU) - Math.PI;
export const chaseAngle = (a: number, b: number, maxStep: number) =>
  a + cl(wrapAngle(a, b), -maxStep, maxStep);

export interface AnkleAngleLimits {
  /** Min/max local pitch around X in radians (dorsiflexion / plantarflexion). */
  readonly minPitchRad: number;
  readonly maxPitchRad: number;
  /** Max absolute local yaw twist around Y in radians. */
  readonly maxYawRad: number;
  /** Max absolute local roll (inversion / eversion) around Z in radians. */
  readonly maxRollRad: number;
}

/**
 * Natural anatomical safety limits for the courier's boot/ankle joint relative to the shin
 * during stop deceleration, foot gathering, and neutral standing stance.
 */
export const ANKLE_STOP_LIMITS: AnkleAngleLimits = {
  minPitchRad: -34 * RAD,
  maxPitchRad: 34 * RAD,
  maxYawRad: 22 * RAD,
  maxRollRad: 16 * RAD,
};

/** Idle stop gather thresholds: trigger a smooth gather if foot is off neutral OR twisted. */
export const STOP_GATHER_IDLE_DIST = 0.06;
export const STOP_GATHER_REST_DIST = 0.028;
export const STOP_GATHER_YAW_RAD = 12 * RAD;
/** Maximum yaw lag allowed for a planted support foot waiting for the other foot to settle. */
export const STOP_PLANTED_MAX_YAW_RAD = 20 * RAD;
/** Below this speed while in idle braking, stop launching new walk swings and begin settling. */
export const STOP_BRAKE_CUTOFF_SPEED = 0.65;

const _euler = new T.Euler(0, 0, 0, 'YXZ');
const _parentInvQ = new T.Quaternion();
const _localQ = new T.Quaternion();

/**
 * Clamps a local ankle quaternion (relative to parent shin) to natural anatomical bounds
 * in YXZ Euler order, preventing ankle twist, inversion/eversion, or sole-flip over-pitch.
 */
export function clampAnkleLocalQuaternion(
  localQ: T.Quaternion,
  out: T.Quaternion = new T.Quaternion(),
  limits: AnkleAngleLimits = ANKLE_STOP_LIMITS,
): T.Quaternion {
  _euler.setFromQuaternion(localQ, 'YXZ');
  const cx = cl(_euler.x, limits.minPitchRad, limits.maxPitchRad);
  const cy = cl(_euler.y, -limits.maxYawRad, limits.maxYawRad);
  const cz = cl(_euler.z, -limits.maxRollRad, limits.maxRollRad);
  if (cx === _euler.x && cy === _euler.y && cz === _euler.z) {
    return out.copy(localQ);
  }
  _euler.set(cx, cy, cz, 'YXZ');
  return out.setFromEuler(_euler);
}

/**
 * Applies a world-space target orientation to a boot bone, optionally enforcing anatomical
 * ankle angle limits relative to its parent shin bone.
 */
export function applySafeAnkleOrientation(
  boot: T.Bone,
  worldTargetQ: T.Quaternion,
  clampActive: boolean,
  limits: AnkleAngleLimits = ANKLE_STOP_LIMITS,
): void {
  boot.parent!.getWorldQuaternion(_parentInvQ).invert();
  _localQ.copy(_parentInvQ).multiply(worldTargetQ);
  if (clampActive) {
    clampAnkleLocalQuaternion(_localQ, boot.quaternion, limits);
  } else {
    boot.quaternion.copy(_localQ);
  }
  boot.updateWorldMatrix(false, true);
}

/**
 * Computes the adaptive settle duration in seconds so tiny micro-adjustments settle crisply
 * while full stride gathers keep a natural ~0.155s cadence.
 */
export function stopSettleDuration(
  horizDist: number,
  yawDeltaRad: number,
  initialLift: number,
): number {
  const distFactor = cl(horizDist / 0.18);
  const yawFactor = cl(Math.abs(yawDeltaRad) / (45 * RAD));
  const liftFactor = cl(initialLift / 0.08);
  const span = Math.max(distFactor, yawFactor, liftFactor);
  return 0.095 + 0.06 * span;
}

/**
 * Computes the foot clearance lift during a stop-settle step. Scales smoothly with the
 * actual gather distance / pivot angle so near-neutral feet never perform a phantom hop in place.
 */
export function stopSettleLift(
  u: number,
  initialLift: number,
  horizDist: number,
  yawDeltaRad: number,
): number {
  if (u >= 1) return 0;
  const t = sm(u);
  const distFactor = cl(horizDist / 0.16);
  const yawFactor = cl(Math.abs(yawDeltaRad) / (45 * RAD)) * 0.45;
  const arc = 0.042 * Math.max(distFactor, yawFactor);
  return initialLift * (1 - t) + arc * Math.sin(Math.PI * cl(u)) ** 2;
}

/**
 * Smoothly aligns a planted support foot's yaw toward the hero's facing during a stop,
 * preventing extreme ankle yaw twist (>20 deg) while waiting for the opposite foot to land.
 */
export function alignStoppedPlantedYaw(
  footYaw: number,
  heroYaw: number,
  dt: number,
): number {
  let next = chaseAngle(footYaw, heroYaw, dt * 14);
  const residual = wrapAngle(heroYaw, next);
  if (Math.abs(residual) > STOP_PLANTED_MAX_YAW_RAD) {
    next = heroYaw + cl(residual, -STOP_PLANTED_MAX_YAW_RAD, STOP_PLANTED_MAX_YAW_RAD);
  }
  return next;
}

/**
 * Returns true if a planted foot on stop is either displaced beyond the gather threshold
 * or rotated enough off the hero's facing to warrant a clean gather step.
 */
export function shouldGatherStoppedFoot(
  horizDist: number,
  yawDeltaRad: number,
  isRest: boolean,
): boolean {
  const distLimit = isRest ? STOP_GATHER_REST_DIST : STOP_GATHER_IDLE_DIST;
  return horizDist > distLimit || Math.abs(yawDeltaRad) > STOP_GATHER_YAW_RAD;
}
