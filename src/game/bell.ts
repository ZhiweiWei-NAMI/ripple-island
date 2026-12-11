/** The purple guardian is one planted, spatially committed bell phrase, not a reskin
 * of the training guardian's stomp. The tell, emitted wave and reflected target
 * keep this original coordinate even when steel recoils the hull during the phrase.
 * This module has no renderer or input dependency. */
import type { BellMeasure, V2 } from "./contract.ts";
export const BELL = {
  tell: 55,
  wave: 34,
  open: 54,
  stunned: 62,
  min: 0.59,
  max: 3.84,
  halfWidth: 0.13,
  quietHalf: 0.91,
  weakRadius: 0.64,
} as const;
const BELL_STEP = (BELL.max - BELL.min) / (BELL.wave - 1);
export const BELL_SONIC = {
  offsets: [-0.54, -0.18, 0.18, 0.54] as const,
  radius: 0.17,
  speed: BELL_STEP * 60,
  muzzle: BELL.min - BELL_STEP,
} as const;
export type PillarCover = Readonly<{
  id: string;
  x: number;
  z: number;
  r: number;
  h?: number;
}>;
export interface PillarImpact {
  id: string;
  t: number;
  center: V2;
  surface: V2;
  nx: number;
  nz: number;
}
const da = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
/** Continuous segment [from -> to] vs solid pillar circles: true when any pillar
 * physically stands between `from` and `to` (blocking line-of-sight / radial sound). */
export function isOccludedByPillars(
  from: V2,
  to: V2,
  covers: readonly PillarCover[],
): boolean {
  if (!covers.length) return false;
  const dx = to.x - from.x,
    dz = to.z - from.z,
    dist = Math.hypot(dx, dz);
  if (dist <= 1e-6) return false;
  const ux = dx / dist,
    uz = dz / dist;
  for (const o of covers) {
    const ox = o.x - from.x,
      oz = o.z - from.z,
      along = ox * ux + oz * uz,
      perp2 = ox * ox + oz * oz - along * along,
      det = o.r * o.r - perp2;
    if (det <= 0) continue;
    const ex = Math.sqrt(det);
    if (along + ex <= 1e-5) continue;
    if (Math.max(0, along - ex) < dist - 1e-5) return true;
  }
  return false;
}
/** Continuous swept circle (projectile moving from `from` to `to` with `projectileRadius`)
 * vs all active pillar circles. Returns the earliest contact along t in [0, 1] so single-step
 * high-speed displacement can never tunnel across a pillar center or chord. */
export function sweptPillarImpact(
  from: V2,
  to: V2,
  projectileRadius: number,
  covers: readonly PillarCover[],
): PillarImpact | null {
  if (!covers.length) return null;
  const dx = to.x - from.x,
    dz = to.z - from.z,
    a = dx * dx + dz * dz;
  let best: PillarImpact | null = null;
  for (const o of covers) {
    const R = o.r + Math.max(0, projectileRadius),
      fx = from.x - o.x,
      fz = from.z - o.z,
      f2 = fx * fx + fz * fz;
    let tHit = -1;
    if (f2 <= R * R) {
      tHit = 0;
    } else if (a > 1e-12) {
      const b = fx * dx + fz * dz;
      if (b < 0) {
        const c = f2 - R * R,
          disc = b * b - a * c;
        if (disc >= 0) {
          const t = (-b - Math.sqrt(disc)) / a;
          if (t >= 0 && t <= 1) tHit = t;
        }
      }
    }
    if (tHit < 0 || (best && tHit >= best.t)) continue;
    const cx = from.x + dx * tHit,
      cz = from.z + dz * tHit,
      ox = cx - o.x,
      oz = cz - o.z,
      om = Math.hypot(ox, oz);
    let nx = 0,
      nz = 1;
    if (om > 1e-6) {
      nx = ox / om;
      nz = oz / om;
    } else if (a > 1e-12) {
      const dm = Math.sqrt(a);
      nx = -dx / dm;
      nz = -dz / dm;
    }
    best = {
      id: o.id,
      t: tHit,
      center: { x: cx, z: cz },
      surface: { x: o.x + nx * o.r, z: o.z + nz * o.r },
      nx,
      nz,
    };
  }
  return best;
}
/** Continuous swept segment [from -> to] vs a circular target of `combinedRadius`. */
export function sweptCircleHit(
  from: V2,
  to: V2,
  target: V2,
  combinedRadius: number,
): { t: number; point: V2 } | null {
  const R = Math.max(0, combinedRadius),
    fx = from.x - target.x,
    fz = from.z - target.z,
    f2 = fx * fx + fz * fz;
  if (f2 <= R * R) return { t: 0, point: { x: from.x, z: from.z } };
  const dx = to.x - from.x,
    dz = to.z - from.z,
    a = dx * dx + dz * dz;
  if (a <= 1e-12) return null;
  const b = fx * dx + fz * dz;
  if (b >= 0) return null;
  const disc = b * b - a * (f2 - R * R);
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  if (t < 0 || t > 1) return null;
  return { t, point: { x: from.x + dx * t, z: from.z + dz * t } };
}
export function bellStart(
  origin: V2,
  yaw: number,
  side: 1 | -1,
  id: number,
): BellMeasure {
  const quietYaw = da(yaw + Math.PI + side * 0.38),
    x = origin.x,
    z = origin.z;
  return {
    phase: "windup",
    age: 0,
    duration: BELL.tell,
    strikeId: id,
    side,
    origin: { x, z },
    yaw,
    quietYaw,
    quietHalf: BELL.quietHalf,
    innerRadius: BELL.min,
    outerRadius: BELL.max,
    halfWidth: BELL.halfWidth,
    radius: 0,
    clapper: {
      x: x + 0.74 * Math.sin(quietYaw),
      y: 0.81,
      z: z + 0.74 * Math.cos(quietYaw),
    },
    weakRadius: BELL.weakRadius,
  };
}
export function bellWaveRadius(t: number) {
  return (
    BELL.min +
    (BELL.max - BELL.min) * Math.max(0, Math.min(1, (t - 1) / (BELL.wave - 1)))
  );
}
export function touchesBellWave(
  b: BellMeasure,
  p: V2,
  r: number,
  covers?: readonly PillarCover[],
) {
  if (b.phase !== "wave" || b.age < 1 || b.age > BELL.wave) return false;
  if (covers?.length && isOccludedByPillars(b.origin, p, covers)) return false;
  const dx = p.x - b.origin.x,
    dz = p.z - b.origin.z,
    d = Math.hypot(dx, dz);
  if (Math.abs(d - b.radius) > b.halfWidth + r) return false;
  // Distance to an annular sector, including its two physical ends: a body
  // partly inside the quiet notch can brush the real lip, not a hidden full disk.
  const phi = Math.atan2(dx, dz),
    a = da(phi - b.quietYaw);
  if (Math.abs(a) >= b.quietHalf) return true;
  const e = b.quietYaw + (a >= 0 ? 1 : -1) * b.quietHalf,
    ux = Math.sin(e),
    uz = Math.cos(e),
    v = Math.max(
      b.radius - b.halfWidth,
      Math.min(b.radius + b.halfWidth, dx * ux + dz * uz),
    );
  return Math.hypot(dx - ux * v, dz - uz * v) <= r;
}
export function bellRimRejects(
  b: BellMeasure | null | undefined,
  p: V2,
): boolean {
  return (
    !!b &&
    (b.phase === "windup" || b.phase === "wave") &&
    Math.hypot(p.x - b.clapper.x, p.z - b.clapper.z) > b.weakRadius
  );
}
