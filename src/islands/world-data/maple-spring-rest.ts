import type { V2 } from '../../game/contract.ts';

/**
 * Authoritative Red Maple warm-spring pool (`蒸汽枫泉`, room `spring`) and
 * `暖泉纸灯盆` rest anchor geometry in world XZ metres (+Y up, yaw = atan2(dx, dz)).
 */
export const MAPLE_SPRING_POOL = {
  x: 63.78,
  z: -65.08,
  /** Conservative A088 water footprint used only by the seat approach, not world physics. */
  waterRadius: 0.68,
  /** Uniform diorama scale for A088 MapleSteamSpring asset in world metres. */
  modelScale: 0.54,
} as const;

/** A088 water-mesh envelope at modelScale .54: max radial .6455253m,
 * top .1404000m above the local ground. Thin, rounded-up local footprint;
 * excludes the plinth, decorative outer rocks and the seat/amber path. */
export const MAPLE_SPRING_BASIN = {x:MAPLE_SPRING_POOL.x,z:MAPLE_SPRING_POOL.z,r:.650,h:.145} as const;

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
  /** Safe dry stand-up landing anchor (1.326m from pool center, +0.646m outside water body, +0.326m beyond the capsule-width safety footprint). */
  standAnchor: {
    x: STAND_X,
    z: STAND_Z,
  },
  /** Keep the existing dry foot/contact pose; the visual seat meets its lower cloth. */
  curbTop: .218,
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

/** Local dry-seat geometry only; actual land walkability and old diaries are unchanged. */
export function mapleSpringPoolDistance(p: V2): number {
  return Math.hypot(p.x - MAPLE_SPRING_POOL.x, p.z - MAPLE_SPRING_POOL.z) - MAPLE_SPRING_POOL.waterRadius;
}
export function mapleSpringPoolContains(p: V2, margin = 0): boolean {
  return mapleSpringPoolDistance(p) <= margin;
}
