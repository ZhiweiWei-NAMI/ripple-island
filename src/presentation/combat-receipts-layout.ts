import type { GameState, Pawn } from "../game/contract.ts";

export type ReceiptBox = { l: number; r: number; t: number; b: number };

export const DEFAULT_RECEIPT_SLOTS = [
  [0, 0],
  [0, -1.13],
  [0.61, -0.14],
  [-0.61, -0.14],
  [1.12, 0],
  [-1.12, 0],
  [0.75, -1.19],
  [-0.75, -1.19],
  [0, -2.28],
  [0, 0.51],
  [-1.45, -0.66],
  [1.45, -0.66],
] as const;

/**
 * T-CHK-006: When a single slash hits 2+ side-by-side enemies on the same swing/tick,
 * prefer slight horizontal separation before vertical stacking so simultaneous `-8`
 * popups remain clearly anchored to each target without overlapping each other.
 */
export const MULTI_HIT_RECEIPT_SLOTS = [
  [0, 0],
  [0.62, -0.12],
  [-0.62, -0.12],
  [1.12, 0],
  [-1.12, 0],
  [0, -1.13],
  [0.75, -1.19],
  [-0.75, -1.19],
  [-1.45, -0.66],
  [1.45, -0.66],
  [0, -2.28],
  [0, 0.51],
] as const;

export function receiptsOverlap(a: ReceiptBox, b: ReceiptBox): boolean {
  return a.l < b.r + 3 && a.r > b.l - 3 && a.t < b.b + 3 && a.b > b.t - 3;
}

/**
 * Resolves the pawn owning a combat receipt. When multiple targets share the same id
 * (e.g. two side-by-side moss-hoppers), selects the pawn closest to the impact point
 * `(refX, refZ)` so each floating number stays anchored above its own monster.
 */
export function pickReceiptPawn(
  s: GameState,
  who: string,
  refX?: number,
  refZ?: number,
): Pawn | undefined {
  if (who === "hero") return s.hero;
  if (who === "primary") return s.boss ?? undefined;
  const candidates: Pawn[] = [];
  if (s.boss?.id === who) candidates.push(s.boss);
  for (const add of s.adds ?? []) {
    if (add.id === who) candidates.push(add);
  }
  if (candidates.length <= 1 || refX === undefined || refZ === undefined) {
    return candidates[0];
  }
  let best = candidates[0];
  let bestDist = Math.hypot(best.x - refX, best.z - refZ);
  for (let i = 1; i < candidates.length; i++) {
    const d = Math.hypot(candidates[i].x - refX, candidates[i].z - refZ);
    if (d < bestDist) {
      best = candidates[i];
      bestDist = d;
    }
  }
  return best;
}

/**
 * Finds a non-overlapping, in-viewport bounding box for a floating combat receipt.
 */
export function placeCombatReceiptBox(
  anchorX: number,
  anchorBottomY: number,
  cw: number,
  ch: number,
  viewportW: number,
  viewportH: number,
  busy: readonly ReceiptBox[],
  preferHorizontalSeparation = false,
): ReceiptBox | undefined {
  const slots = preferHorizontalSeparation ? MULTI_HIT_RECEIPT_SLOTS : DEFAULT_RECEIPT_SLOTS;
  for (const [dx, dy] of slots) {
    const cx = anchorX + dx * cw;
    const bot = anchorBottomY + dy * ch;
    const bb: ReceiptBox = {
      l: cx - cw / 2,
      r: cx + cw / 2,
      t: bot - ch,
      b: bot + 3,
    };
    if (
      bb.l > 4 &&
      bb.r < viewportW - 4 &&
      bb.t > 4 &&
      bb.b < viewportH - 4 &&
      !busy.some((t) => receiptsOverlap(bb, t))
    ) {
      return bb;
    }
  }
  return undefined;
}
