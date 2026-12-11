import type { Feedback, GameState, Pawn } from "../game/contract";

type DenialEvent = Pick<Feedback, "id" | "epoch" | "tick" | "kind" | "source" | "target">;
type DenialFeed = Pick<GameState, "epoch" | "tick" | "playing" | "paused"> & {
  hero: Pick<Pawn, "hp">;
  events: readonly DenialEvent[];
};
export const DENIAL_DISPLAY_TICKS = 10;

/** Consume only new, live, authoritative refusals. Bare low SP or an input tag
 * can neither start the mark nor keep it alive. One scan when a batch has news. */
export function createStaminaDenialWindow(s: DenialFeed) {
  let epoch = s.epoch, tail = s.events.at(-1)?.id ?? 0;
  let visible: DenialEvent | null = null;
  const within = (e: DenialEvent) =>
    e.epoch === s.epoch && e.tick <= s.tick && s.tick - e.tick < DENIAL_DISPLAY_TICKS;
  function silence() {
    epoch = s.epoch;
    tail = s.events.at(-1)?.id ?? 0;
    visible = null;
    return null;
  }
  function sample(): DenialEvent | null {
    if (!s.playing || s.paused || s.hero.hp <= 0) return silence();
    if (s.epoch !== epoch) { epoch = s.epoch; tail = 0; visible = null; }
    const events = s.events, next = events.at(-1)?.id ?? 0;
    if (next !== tail) {
      for (let i = events.length - 1; i >= 0 && events[i].id > tail; --i) {
        const e = events[i];
        if (e.kind === "dodge-denied" && e.source === "hero" && e.target === null && within(e)) {
          visible = e; break;
        }
      }
      tail = next;
    }
    if (visible && !within(visible)) visible = null;
    return visible;
  }
  return { sample, silence };
}
