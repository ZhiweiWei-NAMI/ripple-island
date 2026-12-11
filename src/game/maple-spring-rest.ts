import { WORLD, type GameState, type V2 } from './contract.ts';
import {
  MAPLE_SPRING_POOL,
  MAPLE_SPRING_REST,
  mapleSpringPoolContains,
} from '../islands/world-data/maple-spring-rest.ts';
import { siteOf, walkable } from '../islands/world.ts';

function wrapPi(a: number): number {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function pointToSegmentDist(p: V2, a: V2, b: V2): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 > 1e-9 ? Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

export function mapleRestReceipt(s: GameState) {
  const r = s.mapleRest;
  return r &&
    r.epoch === s.epoch &&
    s.journey?.island === 'red-maple' &&
    s.journey.region === 'land' &&
    s.journey.travel === 'foot'
    ? r
    : undefined;
}

export function activeMapleRest(s: GameState) {
  const r = mapleRestReceipt(s);
  return r && r.actionId === s.hero.actionId && s.hero.phase === 'rest'
    ? r
    : undefined;
}

/** Settle only after the actual post-KCC grounded seat pose, not when E starts it. */
export function mapleRestReadyToCommit(s: GameState) {
  const r = activeMapleRest(s), h = s.hero;
  if (!r || r.seatedTick !== undefined || !h.grounded || h.hp <= 0 ||
      h.phaseT < 28 || h.phaseT >= h.phaseDuration - MAPLE_SPRING_REST.standTicks ||
      h.speed >= .12 || Math.hypot(h.x - MAPLE_SPRING_REST.seatAnchor.x, h.z - MAPLE_SPRING_REST.seatAnchor.z) >= .026)
    return undefined;
  return r;
}

/**
 * Combat aggro lock check: prevents sitting/healing when in arena, active encounter,
 * hostile boss/add presence, active telegraph/projectile threat, or damage/combat state.
 */
function isMapleCombatLocked(s: GameState): boolean {
  const j = s.journey;
  const h = s.hero;
  if (s.mode !== 'approach') return true;
  if (j?.region === 'arena' || (j?.encounter !== null && j?.encounter !== undefined)) return true;
  if (s.boss && s.boss.hp > 0 && s.boss.phase !== 'dead') return true;
  if (s.adds?.some((a) => a.hp > 0 && a.phase !== 'dead')) return true;
  if (s.cue !== null || (s.addCues?.length ?? 0) > 0) return true;
  if ((j?.projectiles?.length ?? 0) > 0) return true;
  if (h.hitFlash > 0) return true;
  if (!['idle', 'walk'].includes(h.phase)) return true;
  return false;
}

export function canEnterMapleSpringRest(s: GameState): boolean {
  const j = s.journey;
  const h = s.hero;
  if (!j || j.island !== 'red-maple' || j.region !== 'land' || j.travel !== 'foot' || j.transition) {
    return false;
  }
  if (!h.grounded || h.hp <= 0 || isMapleCombatLocked(s)) {
    return false;
  }
  const restSite = siteOf('red-maple', 'rest') ?? MAPLE_SPRING_REST;
  const d = Math.hypot(h.x - restSite.x, h.z - restSite.z);
  if (d > restSite.reach) {
    return false;
  }
  // Local admission only. Never pull someone who is already in the visible
  // basin into the seat. This dry approach margin exceeds the actual water collider.
  if (mapleSpringPoolContains(h, WORLD.metrics.heroRadius - .005)) return false;
  return walkable('red-maple', h, 0.28, j.flags);
}

/**
 * Computes a pool-safe intermediate step target from `hero` to `goal` (`seatAnchor` or `standAnchor`)
 * so the controlled rest trajectory stays outside the paper basin without changing free travel.
 */
export function mapleSpringStepTarget(hero: V2, goal: V2): V2 {
  const safeR = MAPLE_SPRING_POOL.waterRadius + WORLD.metrics.heroRadius + 0.08;
  if (pointToSegmentDist(MAPLE_SPRING_POOL, hero, goal) >= safeR - 0.015) {
    return goal;
  }
  const hx = hero.x - MAPLE_SPRING_POOL.x;
  const hz = hero.z - MAPLE_SPRING_POOL.z;
  const gx = goal.x - MAPLE_SPRING_POOL.x;
  const gz = goal.z - MAPLE_SPRING_POOL.z;
  const rh = Math.max(0.01, Math.hypot(hx, hz));
  const rg = Math.max(safeR, Math.hypot(gx, gz));
  const thetaH = Math.atan2(hx, hz);
  const thetaG = Math.atan2(gx, gz);
  const dTheta = wrapPi(thetaG - thetaH);
  const maxStepAngle = 0.22;
  const nextTheta = thetaH + Math.min(maxStepAngle, Math.max(-maxStepAngle, dTheta));
  const nextR = Math.max(safeR, Math.min(rg, rh + 0.06));
  return {
    x: MAPLE_SPRING_POOL.x + Math.sin(nextTheta) * nextR,
    z: MAPLE_SPRING_POOL.z + Math.cos(nextTheta) * nextR,
  };
}
