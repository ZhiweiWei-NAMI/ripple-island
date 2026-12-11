import { WORLD, type GameState, type Pawn } from './contract.ts';
import type { SeaShot } from './campaign-types.ts';
import { clamp, len } from './physics.ts';

export const BUBBLE_SHELL_ID = 'bubble-shell';

/**
 * Authoritative combat & telegraph constants for Moon Shell Island's Bubble Shell (`泡泡贝`).
 * - `chargeTicks = 36` (exact `0.6s` at 60 Hz) pre-spit shell-open water-bubble telegraph window.
 * - `baseDamage = 11`, `reflectDamage = 22` (exact `2×` damage on Tide Shield perfect parry return).
 */
export const BUBBLE_SHELL = {
  chargeTicks: 36,
  chargeSec: 0.6,
  muzzleOffset: 0.72,
  muzzleY: 0.62,
  speed: 2.8,
  reflectSpeed: 5.7,
  radius: 0.28,
  baseDamage: 11,
  reflectDamage: 22,
  ttl: 112,
  reflectTtl: 90,
  enemyHitRadius: 0.79,
} as const;

export interface BubbleShellWarning {
  x: number;
  y: number;
  z: number;
  yaw: number;
  radius: number;
  progress: number;
  elapsedTicks: number;
  ticksRemaining: number;
  durationSec: number;
}

export function bubbleShellField(s: GameState, b: Pawn | null | undefined): boolean {
  return (
    !!b &&
    b.id === BUBBLE_SHELL_ID &&
    b.look === BUBBLE_SHELL_ID &&
    s.journey?.island === 'moon-shell' &&
    s.journey.region === 'arena' &&
    s.journey.encounter === 'field'
  );
}

/**
 * Live 0.6s (36-tick) pre-spit water-bubble telegraph derived strictly from the real windup state.
 * Returns `undefined` outside the active pre-spit charge window or when the clam is dead/inactive.
 */
export function bubbleShellWarning(
  s: GameState,
  b: Pawn | null | undefined,
): BubbleShellWarning | undefined {
  if (!b || !bubbleShellField(s, b) || b.hp <= 0 || b.phase !== 'windup') return undefined;
  const startTick = Math.max(0, b.phaseDuration - BUBBLE_SHELL.chargeTicks);
  if (b.phaseT < startTick) return undefined;
  const elapsedTicks = Math.min(BUBBLE_SHELL.chargeTicks, b.phaseT - startTick + 1);
  const progress = clamp(elapsedTicks / BUBBLE_SHELL.chargeTicks, 0, 1);
  const yaw = b.attackYaw;
  return {
    x: b.x + Math.sin(yaw) * BUBBLE_SHELL.muzzleOffset,
    y: BUBBLE_SHELL.muzzleY,
    z: b.z + Math.cos(yaw) * BUBBLE_SHELL.muzzleOffset,
    yaw,
    radius: BUBBLE_SHELL.radius * (0.28 + 0.72 * progress),
    progress,
    elapsedTicks,
    ticksRemaining: Math.max(0, b.phaseDuration - 1 - b.phaseT),
    durationSec: BUBBLE_SHELL.chargeSec,
  };
}

/** Exact hero–bubble collision predicate matching the rendered bubble center and radius. */
export function bubbleHitsHero(h: Pawn, q: SeaShot): boolean {
  return len(h, q) <= WORLD.metrics.heroRadius + q.radius;
}

/** Exact reflected bubble–enemy collision predicate. */
export function bubbleHitsFoe(f: Pawn, q: SeaShot): boolean {
  return len(f, q) < BUBBLE_SHELL.enemyHitRadius + q.radius;
}
