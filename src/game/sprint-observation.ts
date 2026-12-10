import type { GameState } from "./contract.ts";

// Fixed-clock presentation sample, never gameplay or saved state. A missing
// sample for the current epoch and tick fails closed (including boats/glides).
const sprintTick = new WeakMap<GameState, { epoch: number; tick: number }>();
export const SPRINT_CONTACT_SPEED = 3.40; // between actual 3.08 m/s walk and 4.45 sprint
export function observeGroundSprint(s: GameState) {
  const seen = sprintTick.get(s);
  if (seen) { seen.epoch = s.epoch; seen.tick = s.tick; }
  else sprintTick.set(s, { epoch: s.epoch, tick: s.tick });
}
export function hasGroundSprint(s: GameState) {
  const v = sprintTick.get(s), h = s.hero, j = s.journey;
  return !!v && v.epoch === s.epoch && v.tick === s.tick &&
    s.playing && !s.paused && s.mode === "approach" && h.phase === "walk" &&
    h.grounded && h.speed >= SPRINT_CONTACT_SPEED && h.locomotion !== "glide" &&
    h.locomotion !== "helm" && (!j || (j.region === "land" && j.travel === "foot" && !j.transition));
}
