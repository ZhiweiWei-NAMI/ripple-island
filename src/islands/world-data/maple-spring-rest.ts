import type { V2 } from '../../game/contract.ts';

/**
 * Authoritative Red Maple warm-spring pool (`蒸汽枫泉`, room `spring`) and
 * `暖泉纸灯盆` rest anchor geometry in world XZ metres (+Y up, yaw = atan2(dx, dz)).
 */
export const MAPLE_SPRING_POOL = {
  x: 63.78,
  z: -65.08,
  /** Solid basin & water-edge collision radius (m). Hero capsule (0.32m) stops at 1.00m. */
  r: 0.68,
  /** Physical water body radius (m), enclosed within the solid basin curb. */
  waterRadius: 0.68,
  /** Cylinder height (m) for Rapier KCC obstacle collision. */
  h: 0.56,
  /** Uniform diorama scale for A088 MapleSteamSpring asset in world metres. */
  modelScale: 0.54,
} as const;

const STAND_X = 64.30;
const STAND_Z = -63.86;
const POOL_DX = STAND_X - MAPLE_SPRING_POOL.x;
const POOL_DZ = STAND_Z - MAPLE_SPRING_POOL.z;
const POOL_DIST = Math.hypot(POOL_DX, POOL_DZ);
const ROAD_UX = POOL_DX / POOL_DIST;
const ROAD_UZ = POOL_DZ / POOL_DIST;
const STAND_YAW = Math.atan2(ROAD_UX, ROAD_UZ);

export const MAPLE_SPRING_REST = {
  /** Interaction site coordinates (`暖泉纸灯盆`), strictly on dry walkable plaza road. */
  x: STAND_X,
  z: STAND_Z,
  reach: 0.95,
  label: '暖泉纸灯盆',
  /** Outward unit vector from pool center toward dry main plaza road. */
  roadDir: { x: ROAD_UX, z: ROAD_UZ },
  /** Road-facing yaw (rad), pointing directly away from the spring pool water body. */
  standYaw: STAND_YAW,
  /** Seated root anchor (1.16m from pool center; seated hips shift -0.266m onto the 0.89m warm stone curb). */
  seatAnchor: {
    x: MAPLE_SPRING_POOL.x + ROAD_UX * 1.16,
    z: MAPLE_SPRING_POOL.z + ROAD_UZ * 1.16,
  },
  /** Safe dry stand-up landing anchor (1.326m from pool center, +0.646m outside water body, +0.326m beyond hero capsule wall). */
  standAnchor: {
    x: STAND_X,
    z: STAND_Z,
  },
  /** Visual warm-stone sitting curb & glowing paper-lantern brazier anchors on the pool rim. */
  curbCenter: {
    x: MAPLE_SPRING_POOL.x + ROAD_UX * 0.89,
    z: MAPLE_SPRING_POOL.z + ROAD_UZ * 0.89,
  },
  brazierAt: {
    x: MAPLE_SPRING_POOL.x + ROAD_UX * 0.86 - ROAD_UZ * 0.34,
    z: MAPLE_SPRING_POOL.z + ROAD_UZ * 0.86 + ROAD_UX * 0.34,
  },
  duration: 80,
  minSitTicks: 16,
  standTicks: 16,
} as const;

const POLY_SIDES = 12;
export const MAPLE_SPRING_WATER_POLYGON: readonly V2[] = Array.from(
  { length: POLY_SIDES },
  (_, i) => {
    const a = STAND_YAW + (i / POLY_SIDES) * Math.PI * 2;
    return {
      x: MAPLE_SPRING_POOL.x + Math.sin(a) * MAPLE_SPRING_POOL.waterRadius,
      z: MAPLE_SPRING_POOL.z + Math.cos(a) * MAPLE_SPRING_POOL.waterRadius,
    };
  },
);

export function mapleSpringWaterPolygonContains(p: V2): boolean {
  let inside = false;
  const poly = MAPLE_SPRING_WATER_POLYGON;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (
      a.z > p.z !== b.z > p.z &&
      p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export function mapleSpringPoolDistance(p: V2): number {
  return Math.hypot(p.x - MAPLE_SPRING_POOL.x, p.z - MAPLE_SPRING_POOL.z) - MAPLE_SPRING_POOL.waterRadius;
}

export function mapleSpringPoolContains(p: V2, margin = 0): boolean {
  return (
    mapleSpringPoolDistance(p) <= margin ||
    mapleSpringWaterPolygonContains(p)
  );
}

export function mapleSpringPoolBlocks(p: V2, radius: number): boolean {
  return (
    Math.hypot(p.x - MAPLE_SPRING_POOL.x, p.z - MAPLE_SPRING_POOL.z) <
    MAPLE_SPRING_POOL.r + Math.max(0.001, radius)
  );
}

export function mapleSpringWetApron(p: V2): boolean {
  return (
    Math.hypot(p.x - MAPLE_SPRING_POOL.x, p.z - MAPLE_SPRING_POOL.z) <
    MAPLE_SPRING_POOL.waterRadius + 0.34
  );
}
