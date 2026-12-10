import type { GameState } from "../game/contract.ts";

export interface FieldFoes {
  room: string;
  alive: number;
  hp: number;
  max: number;
  total: number;
}

/** Reads only settled opponent bodies. Inputs, prediction/aim cues, flashes and
 * hit events cannot decrement this number. Unchanged samples retain identity. */
export function fieldFoeSnapshot(game: () => GameState) {
  let last: Readonly<FieldFoes> | null = null;
  return () => {
    const s = game(), j = s.journey;
    if (s.mode !== "arena" || j?.region !== "arena" || j.encounter !== "field")
      return (last = null);
    let hp = 0, max = 0, alive = 0, total = 0;
    const boss = s.boss, adds = s.adds;
    if (boss) {
      max = boss.maxHp;
      total = 1;
      if (boss.hp > 0) { hp = boss.hp; alive = 1; }
    }
    if (adds) for (let i = 0; i < adds.length; ++i) {
      const foe = adds[i];
      ++total;
      max += foe.maxHp;
      if (foe.hp > 0) { hp += foe.hp; ++alive; }
    }
    if (!alive) return (last = null);
    hp = Math.ceil(hp);
    if (last && last.room === j.room && last.alive === alive &&
      last.hp === hp && last.max === max && last.total === total) return last;
    return (last = { room: j.room, alive, hp, max, total });
  };
}

/** The simulation can advance between two actual world draws. A React render
 * must return the last painted roster, not read a newer body mid-frame. */
export function fieldFoePaintStore(game: () => GameState, onWorldFrame: (fn: () => void) => () => void) {
  const sample = fieldFoeSnapshot(game);
  let shown: Readonly<FieldFoes> | null = null;
  return {
    read: () => shown,
    subscribe: (notify: () => void) => onWorldFrame(() => {
      const next = sample();
      if (next !== shown) {
        shown = next;
        notify();
      }
    }),
  };
}
