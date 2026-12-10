import { MIN_STAMINA } from "../game/stamina.ts";
import type { GameState } from "../game/contract.ts";

/** A start requirement only, not a block or the amount spent. A nearly full
 * meter may become ready inside the existing input buffer; do not consume it. */
export function dodgeEffort(
  s: GameState,
): { floor: number; text: string } | null {
  const j = s.journey;
  if (s.paused || s.hero.hp <= 0 || s.hero.phase === "hurt") return null;
  if (j?.travel === "glide") return null; // Closing the wing is always free.
  const afloat = j?.travel === "boat";
  if (j?.transition || (afloat && !j?.skills.includes("glide"))) return null;
  const floor = afloat ? MIN_STAMINA.glide : MIN_STAMINA.dodge;
  if (s.hero.stamina >= floor) return null;
  return { floor, text: (afloat ? "起飞需" : "闪避需") + floor + "体力" };
}
