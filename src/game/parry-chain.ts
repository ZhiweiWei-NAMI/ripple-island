import { RULE, type Pawn } from "./contract.ts";

/** Continuous chain-parry grace duration in seconds (0.25s = 15 ticks @ 60Hz). */
export const PARRY_CHAIN_SECONDS = RULE.parryChain / RULE.hz;

/**
 * Grants or refreshes the 0.25s continuous parry grace window after a
 * successful tide-shield perfect parry while the hero is actively guarding.
 * Returns the inclusive tick deadline, or `-1` if the hero is not guarding.
 */
export function grantParryChainWindow(
  hero: Pick<Pawn, "phase">,
  currentTick: number,
  durationTicks = RULE.parryChain,
): number {
  if (hero.phase !== "guard" || durationTicks <= 0) return -1;
  return currentTick + durationTicks;
}

/**
 * Whether the chain-parry grace window is active on `currentTick`.
 * Any non-guard phase (shield release, dodge, attack, hurt, dead) immediately
 * invalidates the grace window so it can never grant shieldless invulnerability.
 */
export function isParryChainActive(
  hero: Pick<Pawn, "phase">,
  currentTick: number,
  chainUntilTick: number,
): boolean {
  return (
    hero.phase === "guard" &&
    chainUntilTick >= 0 &&
    currentTick <= chainUntilTick
  );
}

/**
 * Synchronizes the hero's guard `phaseT` with the active chain-parry grace
 * window and returns the updated `chainUntilTick` (`-1` once expired or broken).
 *
 * While inside the 0.25s window and still actively holding guard, `phaseT` is
 * held at `RULE.parry - 1` so follow-up projectiles in a rapid barrage
 * (3-bubble, 4-wave, 5-gust) resolve as perfect parries without interruption.
 * The exact tick after the window expires (or immediately on shield release,
 * dodge, or hurt), the deadline resets to `-1` and `phaseT` advances normally
 * past `RULE.parry`, restoring ordinary block / hurt rules.
 */
export function syncParryChainGuard(
  hero: Pick<Pawn, "phase" | "phaseT" | "phaseDuration" | "progress">,
  currentTick: number,
  chainUntilTick: number,
): number {
  if (!isParryChainActive(hero, currentTick, chainUntilTick)) {
    return -1;
  }
  if (hero.phaseT >= RULE.parry) {
    hero.phaseT = RULE.parry - 1;
    hero.progress = Math.min(1, hero.phaseT / Math.max(1, hero.phaseDuration));
  }
  return chainUntilTick;
}
