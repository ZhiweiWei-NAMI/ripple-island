import type { GameState, V2 } from '../../game/contract.ts';

export interface RoadBenchSpec {
  readonly id: 'mist' | 'lookout';
  readonly label: string;
  readonly benchCenter: V2;
  readonly frontPad: V2;
  readonly site: V2;
  readonly reach: number;
  readonly roadNormal: V2;
  readonly rearWallNormal: V2;
  readonly tangent: V2;
  readonly benchYaw: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
  readonly height: number;
  readonly maxLateralAngle: number;
}

const MAX_LATERAL_RAD = (27.5 * Math.PI) / 180; // cos(27.5 deg) = 0.8870 > 0.85

function makeRoadBench(cfg: {
  id: 'mist' | 'lookout';
  label: string;
  benchCenter: V2;
  frontPad: V2;
  reach: number;
  halfWidth?: number;
  halfDepth?: number;
  height?: number;
}): RoadBenchSpec {
  const dx = cfg.frontPad.x - cfg.benchCenter.x;
  const dz = cfg.frontPad.z - cfg.benchCenter.z;
  const len = Math.hypot(dx, dz) || 1;
  const roadNormal: V2 = { x: dx / len, z: dz / len };
  const rearWallNormal: V2 = { x: -roadNormal.x, z: -roadNormal.z };
  const tangent: V2 = { x: roadNormal.z, z: -roadNormal.x };
  const benchYaw = Math.atan2(roadNormal.x, roadNormal.z);
  return {
    id: cfg.id,
    label: cfg.label,
    benchCenter: cfg.benchCenter,
    frontPad: cfg.frontPad,
    site: cfg.frontPad,
    reach: cfg.reach,
    roadNormal,
    rearWallNormal,
    tangent,
    benchYaw,
    halfWidth: cfg.halfWidth ?? 0.5,
    halfDepth: cfg.halfDepth ?? 0.1635,
    height: cfg.height ?? 0.58,
    maxLateralAngle: MAX_LATERAL_RAD,
  };
}

// Morning Moss `纸雾小径` (`mist` room hub at (-1.821, -8.229), original site pin (-1.269, -7.679)).
const MIST_SITE_ORIGIN: V2 = { x: -1.269, z: -7.679 };
const MIST_ROOM_HUB: V2 = { x: -1.821, z: -8.229 };
const MIST_DX = MIST_ROOM_HUB.x - MIST_SITE_ORIGIN.x;
const MIST_DZ = MIST_ROOM_HUB.z - MIST_SITE_ORIGIN.z;
const MIST_LEN = Math.hypot(MIST_DX, MIST_DZ);
const MIST_NX = MIST_DX / MIST_LEN;
const MIST_NZ = MIST_DZ / MIST_LEN;

export const MIST_REST: RoadBenchSpec = makeRoadBench({
  id: 'mist',
  label: '纸雾长椅',
  benchCenter: {
    x: MIST_SITE_ORIGIN.x - MIST_NX * 0.525,
    z: MIST_SITE_ORIGIN.z - MIST_NZ * 0.525,
  },
  frontPad: {
    x: MIST_SITE_ORIGIN.x + MIST_NX * 0.018,
    z: MIST_SITE_ORIGIN.z + MIST_NZ * 0.018,
  },
  reach: 1.28,
});

/** Semicircular lookout terrace pocket around the training-cove bench so all 8 azimuths are dry & walkable. */
export const LOOKOUT_TERRACE = {
  x: 6.28,
  z: 0.16,
  r: 1.28,
} as const;

export const LOOKOUT_REST: RoadBenchSpec = makeRoadBench({
  id: 'lookout',
  label: '望潮台',
  benchCenter: { x: 6.32, z: 0.12 },
  frontPad: { x: 5.926, z: 0.494 },
  reach: 1.38,
});

export function benchLocal(bench: RoadBenchSpec, p: V2): { side: number; front: number } {
  const dx = p.x - bench.benchCenter.x;
  const dz = p.z - bench.benchCenter.z;
  return {
    side: dx * bench.tangent.x + dz * bench.tangent.z,
    front: dx * bench.roadNormal.x + dz * bench.roadNormal.z,
  };
}

export function benchWorld(bench: RoadBenchSpec, side: number, front: number): V2 {
  return {
    x: bench.benchCenter.x + bench.tangent.x * side + bench.roadNormal.x * front,
    z: bench.benchCenter.z + bench.tangent.z * side + bench.roadNormal.z * front,
  };
}

/** Exact 2D signed distance to the oriented bench footprint (positive outside, negative inside). */
export function benchSignedDistance(bench: RoadBenchSpec, p: V2): number {
  const { side, front } = benchLocal(bench, p);
  const qx = Math.abs(side) - bench.halfWidth;
  const qz = Math.abs(front) - bench.halfDepth;
  const outDist = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  const inDist = Math.min(Math.max(qx, qz), 0);
  return outDist + inDist;
}

export function benchClearance(bench: RoadBenchSpec, p: V2, radius = 0.32): number {
  return benchSignedDistance(bench, p) - radius;
}

export function benchBlocks(bench: RoadBenchSpec, p: V2, radius = 0.32): boolean {
  return benchSignedDistance(bench, p) < Math.max(0.001, radius);
}

export function benchOutwardNormal(bench: RoadBenchSpec, p: V2): V2 {
  const { side, front } = benchLocal(bench, p);
  const qx = Math.abs(side) - bench.halfWidth;
  const qz = Math.abs(front) - bench.halfDepth;
  let ls = 0;
  let lf = 0;
  if (qx > 0 || qz > 0) {
    const ox = Math.max(qx, 0) * (side >= 0 ? 1 : -1);
    const oz = Math.max(qz, 0) * (front >= 0 ? 1 : -1);
    const m = Math.hypot(ox, oz) || 1;
    ls = ox / m;
    lf = oz / m;
  } else if (qx > qz) {
    ls = side >= 0 ? 1 : -1;
  } else {
    lf = front >= 0 ? 1 : -1;
  }
  return {
    x: bench.tangent.x * ls + bench.roadNormal.x * lf,
    z: bench.tangent.z * ls + bench.roadNormal.z * lf,
  };
}

/**
 * Tangential slide fallback for rotated bench OBBs when an oblique step or roll hits the plank/backrest
 * so axis-aligned (dx, 0) / (0, dz) probes do not both fail on a 45-degree diagonal bench face.
 */
export function benchSlideStep(
  benches: readonly RoadBenchSpec[] | undefined,
  from: V2,
  dx: number,
  dz: number,
  radius: number,
  can: (x: number, z: number) => boolean,
): V2 | null {
  if (!benches?.length || (dx === 0 && dz === 0)) return null;
  const next = { x: from.x + dx, z: from.z + dz };
  for (const bench of benches) {
    if (!benchBlocks(bench, next, radius)) continue;
    const n = benchOutwardNormal(bench, from);
    const into = dx * n.x + dz * n.z;
    if (into >= 0) continue;
    const tx = dx - into * n.x;
    const tz = dz - into * n.z;
    for (const scale of [1, 0.75, 0.5, 0.25]) {
      const sx = tx * scale;
      const sz = tz * scale;
      if ((sx !== 0 || sz !== 0) && can(from.x + sx, from.z + sz)) {
        return { x: sx, z: sz };
      }
    }
  }
  return null;
}

/**
 * Routes rear/side approaches smoothly around the nearer bench wing onto `frontPad`
 * so grounded KCC never stalls against the backrest or end legs while sitting down.
 */
export function benchStepTarget(bench: RoadBenchSpec, hero: V2, heroRadius = 0.32): V2 {
  const { side, front } = benchLocal(bench, hero);
  const safeSide = bench.halfWidth + heroRadius + 0.11;
  const safeFront = bench.halfDepth + heroRadius + 0.055;
  if (front >= safeFront - 0.025) {
    return bench.frontPad;
  }
  const wingSign = side >= 0 ? 1 : -1;
  if (Math.abs(side) < safeSide - 0.03) {
    return benchWorld(bench, wingSign * safeSide, Math.max(front, -bench.halfDepth - heroRadius - 0.08));
  }
  return benchWorld(bench, wingSign * safeSide, safeFront + 0.04);
}

/**
 * Resolves the post-rest stand-up yaw strictly inside the open road hemisphere (`±27.5 deg` around `roadNormal`).
 * Neutral stand-up, `E` / `K` interruption, or rear-wall input (`along <= -0.10`) snaps directly to `benchYaw` (`dot = 1.0`).
 */
export function resolveStandupYaw(bench: RoadBenchSpec, moveDir?: V2 | null): number {
  if (!moveDir) return bench.benchYaw;
  const mag = Math.hypot(moveDir.x, moveDir.z);
  if (mag <= 0.09) return bench.benchYaw;
  const ux = moveDir.x / mag;
  const uz = moveDir.z / mag;
  const along = ux * bench.roadNormal.x + uz * bench.roadNormal.z;
  const lat = ux * bench.tangent.x + uz * bench.tangent.z;
  if (along <= -0.1) return bench.benchYaw;
  const rawAngle = Math.atan2(lat, Math.max(0.001, along));
  const clamped = Math.max(-bench.maxLateralAngle, Math.min(bench.maxLateralAngle, rawAngle));
  const wx = bench.roadNormal.x * Math.cos(clamped) + bench.tangent.x * Math.sin(clamped);
  const wz = bench.roadNormal.z * Math.cos(clamped) + bench.tangent.z * Math.sin(clamped);
  return Math.atan2(wx, wz);
}

/**
 * T-ISL1-011 aggro guard: rejects sitting when a living enemy is nearby/chasing or an encounter/telegraph is active.
 */
export function hasNearbyAggroFoe(s: GameState, restPoint: V2, aggroRadius = 6.5): boolean {
  if (s.mode !== 'approach') return true;
  if (s.journey?.region === 'arena' || (s.journey?.encounter !== null && s.journey?.encounter !== undefined)) {
    return true;
  }
  if (s.cue !== null || (s.addCues?.length ?? 0) > 0) return true;
  if ((s.journey?.projectiles?.length ?? 0) > 0) return true;
  if (s.hero.hitFlash > 0) return true;
  const foes = [s.boss, ...(s.adds ?? [])];
  for (const f of foes) {
    if (!f || f.hp <= 0 || f.phase === 'dead') continue;
    const dHero = Math.hypot(f.x - s.hero.x, f.z - s.hero.z);
    const dRest = Math.hypot(f.x - restPoint.x, f.z - restPoint.z);
    if (Math.min(dHero, dRest) <= aggroRadius) return true;
  }
  return false;
}
