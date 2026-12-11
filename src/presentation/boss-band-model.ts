import type { GameState, Pawn } from "../game/contract.ts";
import { BOSS_NAMES, OUTER, type OuterId } from "../game/campaign-types.ts";

export type BandGame = { readonly state: GameState; readonly bossShellLayers?: number | null };
export type ShellSlotState = "whole" | "breaking" | "empty";
type Pulse = (sample: () => void) => () => void;
type FoxRow = Readonly<{ id: string; name: string; hp: number; max: number; echo: number }>;
type Ink = { hp: number; origin: number; cutAt: number };

const HOLD_TICKS = 10;
const DRAIN_TICKS = 17;
const SHATTER_TICKS = 25;

const emptyInk = (): Ink => ({ hp: 0, origin: 0, cutAt: -100 });

function sampleInk(ink: Ink, hp: number, max: number, t: number, fresh: boolean): number {
  const clamped = Math.max(0, Math.min(max, hp));
  const after = (h: number) =>
    h + (ink.origin - h) * (1 - Math.min(1, Math.max(0, (t - ink.cutAt - HOLD_TICKS) / DRAIN_TICKS)));
  if (fresh || clamped > ink.hp) {
    ink.origin = clamped;
    ink.cutAt = t - (HOLD_TICKS + DRAIN_TICKS);
  } else if (clamped < ink.hp) {
    ink.origin = Math.min(max, Math.max(ink.hp, after(ink.hp)));
    ink.cutAt = t;
  }
  ink.hp = clamped;
  return Math.min(max, Math.max(clamped, after(clamped)));
}

export function shellSlotState(slot: number, layers: number, flying: number): ShellSlotState {
  if (slot <= layers) return "whole";
  if ((flying & (1 << (slot - 1))) !== 0) return "breaking";
  return "empty";
}

export type Band = Readonly<{
  name: string;
  hp: number;
  max: number;
  echo: number;
  layers: number | null;
  maxLayers: number;
  flying: number;
  count: number;
  alive: number;
  foxes: readonly FoxRow[] | null;
}>;

/** Read settled bodies, never input intents, damage numbers, or a second combat clock.
 * The solid ink is actual HP. Only the white afterimage and short shard lifetimes
 * are presentation memory; neither crosses a room, replacement opponent or restore. */
export function bossBandStore(game: BandGame, onBatch: Pulse) {
  let shown: Band | null = null;
  let epoch = -1;
  let previous: Pawn | null = null;
  let previousId: string | null = null;
  let previousIsland: string | null = null;
  let lastTick = -1;
  let lastLayers: number | null = null;
  const totalInk = emptyInk(), redInk = emptyInk(), goldInk = emptyInk();
  const expires: number[] = [];

  function sample() {
    const s = game.state, j = s.journey, lead = s.boss;
    if (!lead || s.mode !== "arena" || (j && (j.region !== "arena" || j.encounter !== "boss"))) {
      previous = null;
      previousId = null;
      previousIsland = null;
      lastLayers = null;
      expires.length = 0;
      shown = null;
      return;
    }
    let hp = Math.max(0, lead.hp), max = lead.maxHp, alive = Number(lead.hp > 0), count = 1;
    if (s.adds) {
      for (const other of s.adds) {
        hp += Math.max(0, other.hp);
        max += other.maxHp;
        alive += Number(other.hp > 0);
        count++;
      }
    }
    const rawLayers = game.bossShellLayers;
    const layers = rawLayers === null || rawLayers === undefined ? null : Math.max(0, Math.floor(rawLayers));
    // The HUD getter only exposes the crab shell: the rematch has its own
    // authored max; the original story shell has two fixed mounts. A paused
    // ribbon can remount at one surviving plate without losing its other slot.
    const maxLayers = layers === null ? 0 : (lead.foeArmor?.max ?? 2);
    const island = j?.island ?? null;
    const t = s.tick;
    const fresh =
      epoch !== s.epoch ||
      previous !== lead ||
      previousId !== (lead.id ?? null) ||
      previousIsland !== island ||
      t < lastTick;

    // Hold 10 simulation ticks; let the white delayed-damage edge catch up across 17 ticks.
    const echo = sampleInk(totalInk, hp, max, t, fresh);
    const gold = s.adds?.[0];
    let foxes: readonly FoxRow[] | null = null;
    if (j?.island === "red-maple" && lead.id === "red-fox" && gold?.id === "gold-fox") {
      const redHP = Math.max(0, lead.hp), goldHP = Math.max(0, gold.hp);
      const redEcho = sampleInk(redInk, redHP, lead.maxHp, t, fresh);
      const goldEcho = sampleInk(goldInk, goldHP, gold.maxHp, t, fresh);
      const old = shown?.foxes;
      foxes = old &&
        old[0].hp === redHP && old[1].hp === goldHP &&
        old[0].max === lead.maxHp && old[1].max === gold.maxHp &&
        old[0].echo === redEcho && old[1].echo === goldEcho
        ? old
        : [
            { id: lead.id, name: "红狐", hp: redHP, max: lead.maxHp, echo: redEcho },
            { id: gold.id, name: "金狐", hp: goldHP, max: gold.maxHp, echo: goldEcho },
          ];
    }

    // A fresh view (including resume and cold read) observes the remaining
    // shells without replaying past motion. Only a live decrease starts it.
    if (fresh || layers === null) {
      expires.length = 0;
    } else if (lastLayers !== null && layers < lastLayers) {
      for (let slot = layers; slot < Math.min(lastLayers, maxLayers); slot++) expires[slot] = t + SHATTER_TICKS;
    } else if (lastLayers !== null && layers > lastLayers) {
      for (let slot = 0; slot < layers && slot < expires.length; slot++) expires[slot] = -1;
    }

    previous = lead;
    previousId = lead.id ?? null;
    previousIsland = island;
    epoch = s.epoch;
    lastTick = t;
    lastLayers = layers;

    if (!max || (!alive && echo <= 0)) {
      shown = null;
      return;
    }

    let flying = 0;
    if (layers !== null) {
      for (let slot = 0; slot < maxLayers; slot++) {
        if (t < (expires[slot] ?? -1) && layers <= slot) flying |= 1 << slot;
      }
    }

    const name = j ? BOSS_NAMES[OUTER.indexOf(j.island as OuterId)] ?? "守卫" : "潮苔守卫";
    if (
      shown &&
      shown.name === name &&
      shown.hp === hp &&
      shown.max === max &&
      shown.echo === echo &&
      shown.layers === layers &&
      shown.maxLayers === maxLayers &&
      shown.flying === flying &&
      shown.alive === alive &&
      shown.count === count &&
      shown.foxes === foxes
    ) {
      return;
    }
    shown = { name, hp, max, echo, layers, maxLayers, flying, count, alive, foxes };
  }

  sample();
  return {
    read: () => shown,
    subscribe(notify: () => void) {
      const refresh = () => {
        const old = shown;
        sample();
        if (old !== shown) notify();
      };
      const stop = onBatch(refresh);
      refresh();
      return stop;
    },
  };
}
