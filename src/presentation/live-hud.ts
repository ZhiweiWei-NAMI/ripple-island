import { MIN_STAMINA } from "../game/stamina.ts";
import { cliffLaunchReady } from "./learned-action.ts";
import type { OuterId } from "../game/campaign-types.ts";
import type { PresentationMachine } from "./models.ts";

type Game = PresentationMachine["game"];
type Notify = () => void;
type Values = { hp: number; maxHp: number; sp: number; maxSp: number; floor: number };
export type Vitals = Readonly<Values>;
export type Provisions = Readonly<{ tea: number; teaMax: number; reason: string; money: number | null }>;

const full: Vitals = { hp: 100, maxHp: 100, sp: 100, maxSp: 100, floor: 0 };
const initial: Provisions = { tea: 2, teaMax: 2, reason: "生命已满，无需饮用", money: null };
const unit = (n: number, max: number) => Math.max(0, Math.min(n, max));

/**
 * One post-simulation subscriber. Publish actual discrete changes on that batch.
 * Continuous stamina publishes at most once per 33 ms / two simulation ticks.
 * The map/shell has a separate revision: a changed stamina numeral never re-renders it.
 * Nothing here owns, writes, or persists gameplay state.
 */
export function createLiveHud(game: Game | undefined, onBatch: (f: Notify) => Notify, now: () => number) {
  let vitals = full, provisions = initial, revision = 0;
  let epoch = -1, spAt = -Infinity, spTick = -Infinity, rawBefore = -1;
  let summaryAt = -Infinity, summaryTick = -Infinity, motionAt = -Infinity, motionTick = -Infinity;
  let summary = "", xx = NaN, zz = NaN, cliffReady = false;
  const listeners = new Set<Notify>();
  let stop: Notify | null = null;

  const update = () => {
    if (!game) return;
    const state = game.state, p = state.hero, j = state.journey, t = now();
    const fresh = epoch !== state.epoch || state.tick < summaryTick;
    epoch = state.epoch;
    let changed = false;
    const maxHp = Math.max(1, Math.round(p.maxHp)), maxSp = Math.max(1, Math.round(p.maxStamina));
    const hp = unit(Math.round(p.hp), maxHp), sp = unit(Math.floor(p.stamina), maxSp);
    // Do not round 18.9 up to the 19 units needed to dodge. This is a stamina
    // threshold, not permission to act (the authoritative FSM still owns that).
    const floor = (!j || j.travel === "foot") && p.stamina < MIN_STAMINA.dodge ? MIN_STAMINA.dodge : 0;
    const discreteSp = floor !== vitals.floor || maxSp !== vitals.maxSp ||
      Math.abs(p.stamina - rawBefore) >= 3 || sp === maxSp || sp === 0;
    rawBefore = p.stamina;
    const checkSp = fresh || discreteSp || state.tick - spTick >= 2 || t - spAt >= 33;
    const shown = checkSp ? sp : vitals.sp;
    if (shown !== vitals.sp || floor !== vitals.floor || maxSp !== vitals.maxSp) {
      spAt = t;
      spTick = state.tick;
    }
    if (hp !== vitals.hp || maxHp !== vitals.maxHp || shown !== vitals.sp || floor !== vitals.floor || maxSp !== vitals.maxSp) {
      vitals = { hp, maxHp, sp: shown, maxSp, floor };
      changed = true;
    }
    const tea = game.tea, teaMax = j?.teaMax ?? 2, money = j?.crystals ?? null;
    const reason = p.hp <= 0 ? "倒下时不能饮用"
      : tea <= 0 ? "茶已用完，到休息处补给"
      : p.hp >= p.maxHp ? "生命已满，无需饮用"
      : "";
    if (tea !== provisions.tea || teaMax !== provisions.teaMax || money !== provisions.money || reason !== provisions.reason) {
      provisions = { tea, teaMax, money, reason };
      changed = true;
    }

    // Positional illustration, not meter feedback. Keep the old broad lower
    // cadence for camera/location hints; exact compass/controls already subscribe.
    const runway = cliffLaunchReady(state);
    let shellChanged = fresh || runway !== cliffReady;
    cliffReady = runway;
    if (fresh || state.tick - motionTick >= 9 || t - motionAt >= 150) {
      motionAt = t;
      motionTick = state.tick;
      const x = Math.round(p.x * 2), z = Math.round(p.z * 2);
      if (x !== xx || z !== zz) {
        xx = x;
        zz = z;
        shellChanged = true;
      }
    }
    if (fresh || state.tick - summaryTick >= 3 || t - summaryAt >= 48) {
      summaryAt = t;
      summaryTick = state.tick;
      const adds = state.adds;
      // Scalar readout only at the above gate; no list or per-enemy map per frame.
      let key = `${j?.room}|${j?.island}|${j?.region}|${j?.travel}|${j?.encounter}|${j?.transition?.kind}|${j?.tradeStep}|${j?.puzzles?.[j.island as OuterId]}|${j?.flags.length}|${j?.clears.length}|${j?.keys.length}|${j?.skills.length}|${j?.blessing}|${j?.ending}|${j?.equipment.weapon}|${state.defeated}|${p.phase}|${state.boss?.hp}|${state.context?.id}|${state.context?.label}|${state.context?.detail}`;
      for (let i = 0; adds && i < adds.length; i++) key += "|" + adds[i].hp;
      if (key !== summary) {
        summary = key;
        shellChanged = true;
      }
    }
    if (shellChanged) {
      revision++;
      changed = true;
    }
    if (changed) for (const callback of listeners) callback();
  };

  update();
  return {
    vitals: () => vitals,
    provisions: () => provisions,
    shell: () => revision,
    subscribe(callback: Notify) {
      listeners.add(callback);
      if (!stop && game) {
        update(); // Sync resumes/imports without waiting for the next scheduled batch.
        stop = onBatch(update);
      }
      return () => {
        listeners.delete(callback);
        if (listeners.size === 0) {
          stop?.();
          stop = null;
        }
      };
    },
  };
}
export type LiveHud = ReturnType<typeof createLiveHud>;
