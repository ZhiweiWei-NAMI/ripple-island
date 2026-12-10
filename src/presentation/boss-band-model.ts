import type { GameState, Pawn } from "../game/contract.ts";
import { BOSS_NAMES, OUTER, type OuterId } from "../game/campaign-types.ts";

export type BandGame = { readonly state: GameState; readonly bossShellLayers?: number | null };
type Pulse = (sample: () => void) => () => void;
type Band = Readonly<{ name: string; hp: number; max: number; echo: number; layers: number | null;
  flying: number; count: number; alive: number }>;

/** Read settled bodies, never input intents, damage numbers, or a second combat clock.
 * The solid ink is actual HP. Only the white afterimage and two short shard lifetimes
 * are presentation memory; neither crosses a room, replacement opponent or restore. */
export function bossBandStore(game: BandGame, onBatch: Pulse) {
  let shown: Band | null = null, epoch = -1, previous: Pawn | null = null, lastTick = -1;
  let lastHP = 0, origin = 0, cutAt = -100, lastLayers: number | null = null;
  const expires = [-1, -1];
  function sample() {
    const s = game.state, j = s.journey, lead = s.boss;
    if (!lead || s.mode !== "arena" || (j && (j.region !== "arena" || j.encounter !== "boss"))) {
      previous = null; shown = null; return;
    }
    let hp = Math.max(0, lead.hp), max = lead.maxHp, alive = Number(lead.hp > 0), count = 1;
    if (s.adds) for (const other of s.adds) {
      hp += Math.max(0, other.hp); max += other.maxHp; alive += Number(other.hp > 0); count++;
    }
    const layers = game.bossShellLayers ?? null, t = s.tick;
    const fresh = epoch !== s.epoch || previous !== lead || t < lastTick;
    // Hold 10 simulation ticks; let the last white edge catch up across 17 ticks.
    const after = (health: number) => health + (origin - health) * (1 - Math.min(1, Math.max(0, (t - cutAt - 10) / 17)));
    if (fresh || hp > lastHP) { origin = hp; cutAt = t - 27; }
    else if (hp < lastHP) { origin = Math.max(lastHP, after(lastHP)); cutAt = t; }
    if (fresh) expires.fill(-1);
    else if (layers !== null && lastLayers !== null && layers < lastLayers) {
      for (let slot = layers; slot < lastLayers; slot++) expires[slot] = t + 25;
    }
    previous = lead; epoch = s.epoch; lastTick = t; lastHP = hp; lastLayers = layers;
    const echo = Math.max(hp, after(hp));
    if (!max || (!alive && echo <= 0)) { shown = null; return; }
    const flying = (t < expires[0] && layers === 0 ? 1 : 0) | (t < expires[1] && layers !== null && layers < 2 ? 2 : 0);
    const name = j ? BOSS_NAMES[OUTER.indexOf(j.island as OuterId)] ?? "守卫" : "潮苔守卫";
    if (shown && shown.name === name && shown.hp === hp && shown.max === max && shown.echo === echo &&
        shown.layers === layers && shown.flying === flying && shown.alive === alive && shown.count === count) return;
    shown = { name, hp, max, echo, layers, flying, count, alive };
  }
  sample();
  return {
    read: () => shown,
    subscribe(notify: () => void) {
      const refresh = () => { const old = shown; sample(); if (old !== shown) notify(); };
      const stop = onBatch(refresh); refresh(); return stop;
    }
  };
}
