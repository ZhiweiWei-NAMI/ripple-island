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
/** Canonical max HP of the Purple Bell guardian (Great Bell). */
export const GREAT_BELL_HP = 147;
// Four outgoing voices stay local to the published Great Bell phrase.
export const BELL_SONIC = { offsets: [-0.54, -0.18, 0.18, 0.54], radius: 0.17 } as const;
export function bellSonicLanes(origin: V2, yaw: number) {
  return BELL_SONIC.offsets.map((offset) => ({
    x: origin.x,
    z: origin.z,
    yaw: yaw + offset,
    alive: true,
  }));
}
export function bellSegmentContact(from: V2, to: V2, center: V2, radius: number) {
  if (!Number.isFinite(radius) || radius < 0) return null;
  const x = from.x - center.x, z = from.z - center.z;
  const dx = to.x - from.x, dz = to.z - from.z;
  const c = x*x + z*z - radius*radius;
  if (c <= 0) return 0;
  const b = x*dx + z*dz, a = dx*dx + dz*dz, d = b*b - a*c;
  if (a < 1e-12 || b >= 0 || d < 0) return null;
  const t = (-b - Math.sqrt(d)) / a;
  return t >= 0 && t <= 1 ? t : null;
}
const da = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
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
export function touchesBellWave(b: BellMeasure, p: V2, r: number) {
  if (b.phase !== "wave" || b.age < 1 || b.age > BELL.wave) return false;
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

/** Returns true when an active arena pillar cover intercepts a sonic voice before it can reach target. */
export function bellCoverShieldsTarget(
  origin: V2,
  yaw: number,
  target: V2,
  targetRadius: number,
  covers: readonly { x: number; z: number; r: number }[],
  maxRange: number = BELL.max,
): boolean {
  const end = {
    x: origin.x + Math.sin(yaw) * maxRange,
    z: origin.z + Math.cos(yaw) * maxRange,
  };
  const heroT = bellSegmentContact(origin, end, target, targetRadius + BELL_SONIC.radius);
  if (heroT === null) return false;
  for (const cover of covers) {
    const stoneT = bellSegmentContact(origin, end, cover, cover.r + BELL_SONIC.radius);
    if (stoneT !== null && stoneT <= heroT) return true;
  }
  return false;
}
