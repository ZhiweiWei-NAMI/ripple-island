import type { GameState, V2 } from "./contract.ts";
import { OCEAN_Y } from "../islands/world.ts";

export const DECK_RETURN_TICKS = 24;

/** The .89-scale skiff is narrow abeam and long along local +Z. A pilot
 * within a boot's reach of that deck can catch it; this is not a port magnet. */
export function withinOriginalDeck(p: V2, boat: V2 & { yaw: number }) {
  const dx = p.x - boat.x, dz = p.z - boat.z;
  const c = Math.cos(boat.yaw), s = Math.sin(boat.yaw);
  const beam = (dx*c - dz*s) / (.44*.89 + .24);
  const length = (dx*s + dz*c) / (1.04*.89 + .24);
  return beam*beam + length*length <= 1;
}

/** One clock for the actual pilot, the wing fold and the waiting hull.
 * The hull never follows the pilot. Its ordinary idle bob starts at zero
 * amplitude and joins the underway oscillator on the exact touchdown tick. */
export function originalDeckPose(state: GameState) {
  const from = state.deckReturn, j = state.journey;
  if (!from || !j || j.travel !== "glide" || !j.gliding || j.region !== "sea") return null;
  const t = Math.max(0,Math.min(1,(state.tick-from.tick)/DECK_RETURN_TICKS));
  const k = t*t*(3-2*t), b = j.boat;
  const deckY = OCEAN_Y + .31 + k*.055*Math.sin(state.tick*.055);
  const lift = (1-k)*Math.max(0,from.y-deckY);
  const turn = Math.atan2(Math.sin(b.yaw-from.yaw),Math.cos(b.yaw-from.yaw));
  return {t, k, deckY, lift, y:deckY+lift,
    x:b.x+(1-k)*(from.x-b.x), z:b.z+(1-k)*(from.z-b.z),
    yaw: t===1 ? b.yaw : from.yaw+k*turn};
}
