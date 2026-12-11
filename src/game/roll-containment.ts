import type { V2 } from "./contract.ts";

export interface CylindricalObstacle {
  readonly x: number;
  readonly z: number;
  readonly r: number;
}

const SUBSTEP_MAX = 0.04;
const FAST_STEP_THRESHOLD = 0.055;
const DEPENETRATION_MARGIN = 0.0015;
const DEPENETRATION_ITERS = 6;
const BINARY_SEARCH_ITERS = 8;

function legalF32(x: number, z: number, can: (x: number, z: number) => boolean): boolean {
  return Number.isFinite(x + z) && can(x, z) && can(Math.fround(x), Math.fround(z));
}

function segmentLegal(
  origin: V2,
  dx: number,
  dz: number,
  can: (x: number, z: number) => boolean,
): boolean {
  const dist = Math.hypot(dx, dz);
  if (dist <= 1e-7) return legalF32(origin.x, origin.z, can);
  const steps = Math.max(1, Math.ceil(dist / SUBSTEP_MAX));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!legalF32(origin.x + dx * t, origin.z + dz * t, can)) return false;
  }
  return true;
}

/**
 * Substepped cliff & boundary containment for high-speed movement (such as
 * consecutive dodge rolls). On open flat ground where every substep is legal,
 * returns the exact requested (dx, dz) with zero slowdown.
 */
export function constrainMotionSubsteps(
  origin: V2,
  dx: number,
  dz: number,
  can: (x: number, z: number) => boolean,
): { dx: number; dz: number; clamped: boolean } {
  const dist = Math.hypot(dx, dz);
  if (dist <= 1e-7) return { dx, dz, clamped: false };

  const fast = dist > FAST_STEP_THRESHOLD;
  if (fast ? segmentLegal(origin, dx, dz, can) : can(origin.x + dx, origin.z + dz)) {
    return { dx, dz, clamped: false };
  }

  // Preserve clean axial slide along walls/shores when the full axial segment is legal.
  if (dx !== 0 && dz !== 0) {
    if (segmentLegal(origin, dx, 0, can)) return { dx, dz: 0, clamped: true };
    if (segmentLegal(origin, 0, dz, can)) return { dx: 0, dz, clamped: true };
  }

  // Binary-search the furthest guaranteed-legal fraction along the requested motion.
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < BINARY_SEARCH_ITERS; i++) {
    const mid = (lo + hi) * 0.5;
    if (segmentLegal(origin, dx * mid, dz * mid, can)) lo = mid;
    else hi = mid;
  }

  if (lo > 1e-4) {
    return { dx: dx * lo, dz: dz * lo, clamped: true };
  }
  return { dx: 0, dz: 0, clamped: true };
}

/**
 * Iterative multi-collider depenetration for acute rock/wall corners.
 * Resolves any float32/float64 micro-overlap with adjacent cylindrical obstacles
 * so consecutive rolls into a rock crevice never wedge or freeze the hero.
 */
export function depenetrateColliders(
  candidate: V2,
  fallback: V2,
  radius: number,
  colliders: readonly CylindricalObstacle[],
  can: (x: number, z: number) => boolean,
): { x: number; z: number; pushed: boolean } {
  let x = candidate.x;
  let z = candidate.z;
  let pushed = false;

  if (colliders.length > 0) {
    for (let iter = 0; iter < DEPENETRATION_ITERS; iter++) {
      let movedThisIter = false;
      for (const c of colliders) {
        const minDist = radius + c.r + DEPENETRATION_MARGIN;
        const ox = x - c.x;
        const oz = z - c.z;
        const d2 = ox * ox + oz * oz;
        if (d2 >= minDist * minDist) continue;

        let nx: number;
        let nz: number;
        if (d2 > 1e-12) {
          const d = Math.sqrt(d2);
          nx = ox / d;
          nz = oz / d;
        } else {
          const fx = fallback.x - c.x;
          const fz = fallback.z - c.z;
          const fd = Math.hypot(fx, fz);
          nx = fd > 1e-6 ? fx / fd : 1;
          nz = fd > 1e-6 ? fz / fd : 0;
        }
        x = c.x + nx * minDist;
        z = c.z + nz * minDist;
        pushed = true;
        movedThisIter = true;
      }
      if (!movedThisIter) break;
    }
  }

  if (legalF32(x, z, can)) {
    return { x, z, pushed };
  }

  // If depenetration pushed past a cliff boundary, fall back to the last legal origin.
  if (legalF32(fallback.x, fallback.z, can)) {
    return { x: fallback.x, z: fallback.z, pushed: true };
  }

  return { x: candidate.x, z: candidate.z, pushed: false };
}
