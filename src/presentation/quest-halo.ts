import { groundHeight, OCEAN_Y, dist, type WorldPoint as P } from '../islands/world.ts';
import type { IslandId } from '../islands/contract.ts';
import { surfaceHeight } from '../game/physics.ts';
import type { Goal } from './quest.ts';

/** Horizontal distance threshold (meters) at which ground guide beads converge into the target halo. */
export const GUIDE_HALO_CONVERGE_DISTANCE = 1.5;

/** Vertical clearances (meters) keeping the ground halo flush on the surface without floating or z-fighting. */
export const GUIDE_HALO_FOOTING_LIFT = 0.030;
export const GUIDE_HALO_AURA_LIFT = 0.034;
export const GUIDE_HALO_RING_LIFT = 0.040;
export const GUIDE_HALO_SEA_EXTRA_LIFT = 0.028;

export type GuideHaloRegion = 'land' | 'sea' | 'arena';

export interface GuideHaloInput {
  active: boolean;
  region: GuideHaloRegion | null;
  island: IslandId | null;
  goal: Goal | null;
  hero: P;
  beads: readonly P[];
  elapsedSec: number;
  reducedMotion: boolean;
  prevGoalKey?: string | null;
}

export interface GuideHaloState {
  visible: boolean;
  converged: boolean;
  switched: boolean;
  reason: 'inactive' | 'far' | 'converged-trail' | 'converged-hero';
  goalId: string | null;
  goalKey: string | null;
  target: P | null;
  surfaceY: number;
  footingY: number;
  auraY: number;
  ringY: number;
  tailDistance: number;
  heroDistance: number;
  baseRadius: number;
  innerRadius: number;
  outerRadius: number;
  footingOpacity: number;
  outerOpacity: number;
  innerOpacity: number;
  breath: number;
  rotationY: number;
  reducedMotion: boolean;
}

export function guideGoalKey(goal: Goal | null | undefined): string | null {
  if (!goal?.target) return null;
  return `${goal.id}@${goal.target.x.toFixed(3)},${goal.target.z.toFixed(3)}`;
}

export function guideTargetSurfaceY(
  region: GuideHaloRegion,
  island: IslandId,
  target: P,
): number {
  if (region === 'sea') return OCEAN_Y;
  if (region === 'arena') return surfaceHeight('arena', target);
  return groundHeight(island, target);
}

/**
 * Pure state machine for the T-CHK-035 target-foot soft halo.
 * Converges when the visible ground bead chain reaches within 1.5m of the target
 * (or when the player is already within 1.5m of the target and no forward beads remain).
 */
export function evaluateGuideHalo(input: GuideHaloInput): GuideHaloState {
  const { active, region, island, goal, hero, beads, elapsedSec, reducedMotion, prevGoalKey = null } = input;
  const gKey = guideGoalKey(goal);
  const switched = prevGoalKey !== null && prevGoalKey !== gKey;

  const hidden = (
    reason: 'inactive' | 'far',
    tailDistance: number,
    heroDistance: number,
    goalId: string | null = null,
    goalKey: string | null = null,
    target: P | null = null,
  ): GuideHaloState => ({
    visible: false,
    converged: false,
    switched,
    reason,
    goalId,
    goalKey,
    target,
    surfaceY: 0,
    footingY: 0,
    auraY: 0,
    ringY: 0,
    tailDistance,
    heroDistance,
    baseRadius: 0,
    innerRadius: 0,
    outerRadius: 0,
    footingOpacity: 0,
    outerOpacity: 0,
    innerOpacity: 0,
    breath: 0,
    rotationY: 0,
    reducedMotion,
  });

  if (!active || !region || !island || !goal?.target || goal.combat || goal.region !== region) {
    return hidden('inactive', Infinity, Infinity);
  }

  const target = goal.target;
  const heroDistance = dist(hero, target);
  const tailBead = beads.length > 0 ? beads[beads.length - 1] : null;
  const tailDistance = tailBead ? dist(tailBead, target) : Infinity;

  let reason: 'converged-trail' | 'converged-hero' | null = null;
  if (tailBead !== null) {
    if (tailDistance <= GUIDE_HALO_CONVERGE_DISTANCE) {
      reason = 'converged-trail';
    }
  } else if (heroDistance <= GUIDE_HALO_CONVERGE_DISTANCE) {
    reason = 'converged-hero';
  }

  if (!reason) {
    return hidden('far', tailDistance, heroDistance, goal.id, gKey, target);
  }

  const surfaceY = guideTargetSurfaceY(region, island, target);
  const seaLift = region === 'sea' ? GUIDE_HALO_SEA_EXTRA_LIFT : 0;
  const baseRadius =
    region === 'sea'
      ? 1.05
      : Math.max(0.56, Math.min(0.88, (goal.reach || 0.9) * 0.68));

  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 2.4);
  const innerRadius = baseRadius * (reducedMotion ? 0.98 : 0.94 + 0.08 * breath);
  const outerRadius = baseRadius * (reducedMotion ? 1.12 : 1.06 + 0.14 * breath);
  const footingOpacity = reducedMotion ? 0.28 : 0.24 + 0.08 * breath;
  const outerOpacity = reducedMotion ? 0.30 : 0.24 + 0.14 * breath;
  const innerOpacity = reducedMotion ? 0.72 : 0.62 + 0.22 * breath;
  const rotationY = reducedMotion ? 0 : (t * 0.45) % (Math.PI * 2);

  return {
    visible: true,
    converged: true,
    switched,
    reason,
    goalId: goal.id,
    goalKey: gKey,
    target: { x: target.x, z: target.z },
    surfaceY,
    footingY: surfaceY + GUIDE_HALO_FOOTING_LIFT + seaLift,
    auraY: surfaceY + GUIDE_HALO_AURA_LIFT + seaLift,
    ringY: surfaceY + GUIDE_HALO_RING_LIFT + seaLift,
    tailDistance,
    heroDistance,
    baseRadius,
    innerRadius,
    outerRadius,
    footingOpacity,
    outerOpacity,
    innerOpacity,
    breath,
    rotationY,
    reducedMotion,
  };
}

/**
 * Gently tapers ground beads as they enter the 1.5m halo zone so the trail merges
 * seamlessly into the target's soft ground ring without visually clumping.
 */
export function guideBeadConvergenceScale(
  bead: P,
  target: P | null | undefined,
  haloVisible: boolean,
): number {
  if (!haloVisible || !target) return 1;
  const d = dist(bead, target);
  if (d >= GUIDE_HALO_CONVERGE_DISTANCE) return 1;
  const ratio = Math.max(0, Math.min(1, d / GUIDE_HALO_CONVERGE_DISTANCE));
  return 0.56 + 0.44 * ratio;
}
