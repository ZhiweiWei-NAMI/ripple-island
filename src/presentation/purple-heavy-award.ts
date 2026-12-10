import type { GameState } from "../game/contract.ts";

/** Presentation only. A diary, an old claim still in the event ring, a
 * practice fight or merely possessing break does not turn this page. */
export function purpleRewardRoom(s: GameState) {
  const j = s.journey;
  return s.playing && !s.paused && s.defeated && !s.moonRematch &&
    j?.region === "arena" && j.encounter === "boss" && j.island === "purple-bell";
}
function awaitingSeal(s: GameState) {
  const j = s.journey;
  return !!j && purpleRewardRoom(s) && !s.claimed && j.clears.includes("purple-bell") &&
    j.keys.length === 2 && !j.keys.includes("purple-bell") && !j.skills.includes("break");
}
/** Seed from the current page; observe only the real unclaimed → claimed edge
 * of this visit. The fixed clock may commit several steps before one paint. */
export function watchPurpleHeavyAward(state: GameState) {
  let owner = state.journey, epoch = state.epoch, tick = state.tick;
  let pending = awaitingSeal(state), lastId = state.events.at(-1)?.id ?? 0;
  return () => {
    const j = state.journey, newest = state.events.at(-1)?.id ?? 0;
    let claimId: number | null = null;
    if (pending && j && j === owner && state.epoch === epoch && state.tick > tick &&
        newest > lastId && purpleRewardRoom(state) && state.claimed && j.keys.length === 3 &&
        j.keys[2] === "purple-bell" && j.skills.includes("break")) {
      for (let i = state.events.length - 1; i >= 0; --i) {
        const e = state.events[i];
        if (e.id <= lastId) break;
        if (e.kind === "claim" && e.epoch === epoch && e.tick > tick &&
            e.source === "world" && e.target === "hero") { claimId = e.id; break; }
      }
    }
    owner = j; epoch = state.epoch; tick = state.tick; lastId = newest;
    pending = awaitingSeal(state);
    return claimId;
  };
}
