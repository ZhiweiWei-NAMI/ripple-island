/** Stamina needed to *start* an action, plus continuous hold drain per second.
 * Resource costs, hit-block costs and the buffer remain separate; low stamina
 * never eats a buffered press or opens a partial shield. */
export const MIN_STAMINA = Object.freeze({
  dodge: 19, guard: 7, arenaCut: 8, fieldCut: 0, charge: 18, glide: 21,
} as const);

export const GUARD_DRAIN_PER_SEC = Object.freeze({
  base: 14.4,
  tide: 12,
} as const);

export function guardDrainPerSec(tone?: "wind" | "tide"): number {
  return tone === "tide" ? GUARD_DRAIN_PER_SEC.tide : GUARD_DRAIN_PER_SEC.base;
}
