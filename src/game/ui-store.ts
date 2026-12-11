import { createStore } from "zustand/vanilla";
import type { MossGame } from "./simulation.ts";
import type { DiarySaveView } from "./diary-save-queue.ts";
export type Panel = "title" | "playing" | "pause" | "guide" | "diary" | "error";
export interface HUD extends DiarySaveView {
  panel: Panel;
  room: string;
  hp: number;
  sp: number;
  enemy: number;
  enemyMax: number;
  phase: string;
  tea: number;
  verb: string;
  detail: string;
  hint: string;
  quality: "low" | "high";
  muted: boolean;
  resumed: boolean;
  claimed: boolean;
  input: "keys" | "touch" | "pad";
  loading: boolean;
  error: string;
  feedback: string;
  campFade: number;
  campLabel: string;
}
export const hud = createStore<HUD>(() => ({
  panel: "title",
  room: "风铃小径",
  hp: 100,
  sp: 100,
  enemy: 0,
  enemyMax: 0,
  phase: "",
  tea: 2,
  verb: "",
  detail: "",
  hint: "",
  quality: "high",
  muted: false,
  resumed: false,
  claimed: false,
  storage: "仅本次",
  diaryStatus: "unwritten",
  input: "keys",
  loading: true,
  error: "",
  feedback: "",
  campFade: 0,
  campLabel: "",
}));
export function sampleHUD(g: MossGame, input: HUD["input"]) {
  const s = g.state,
    b = s.boss,
    h = s.hero,
    ctx = s.context;
  const note = s.tick < g.messageUntil ? g.message : "";
  const tell =
    b?.phase === "windup"
      ? s.bossMove === "slam"
        ? "压肩蓄力"
        : "横摆蓄力"
      : b?.phase === "hurt"
        ? "失衡"
        : b?.phase === "recover"
          ? "露出空当"
          : "";
  const v = {
    room: s.journey?.room || (s.mode === "approach" ? "风铃小径" : "潮石试场"),
    hp: h.hp,
    sp: Math.round(h.stamina),
    enemy: b?.hp || 0,
    enemyMax: b?.maxHp || 0,
    phase: tell,
    tea: g.tea,
    verb: ctx?.label || "",
    detail: ctx?.detail || "",
    hint:
      note ||
      (s.journey
        ? s.journey.region === "arena"
          ? "西岸双灯可随时撤退。"
          : s.journey.region === "sea"
            ? s.journey.gliding
              ? "上升气流回力；收伞可落岸。"
              : "沿海图掌舵，靠近码头可以上岸。"
            : s.journey.keys.length === 5
              ? "五印已齐，可前往中心灯塔。"
              : "码头可出海。沿步道探索，只有亲自进门才会挑战首领。"
        : "") ||
      (s.mode === "approach"
        ? h.x < 0.5
          ? "沿岸可到望潮台；岔口的石阶通向试场。"
          : h.x < 3.4
            ? "糖衣桥面很滑，松开方向仍会向前。"
            : "风从石缝里向上吹，乘风可以越过浅岸。"
        : b?.hp
          ? "西边双灯可撤退" +
            (b.phase === "hurt" ? " · 对手失衡，轮到你反击。" : "")
          : s.claimed
            ? "潮纹石已系在伞扣上。"
            : "东坡的暖石上落下了纪念石。"),
    quality: g.quality,
    muted: g.muted,
    claimed: s.claimed,
    input,
    campFade: s.campReturn ? Math.max(0, Math.min(1, s.campReturn.opacity)) : 0,
    campLabel: s.campReturn?.target.label ?? "",
  };
  const old = hud.getState();
  if ((Object.keys(v) as (keyof typeof v)[]).some((k) => old[k] !== v[k]))
    hud.setState(v);
}
