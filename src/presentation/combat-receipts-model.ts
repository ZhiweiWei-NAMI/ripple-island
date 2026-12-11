import type { Feedback, GameState } from "../game/contract.ts";

export type Flair =
  | "enemy"
  | "armored"
  | "exposed"
  | "opening"
  | "hero"
  | "heal"
  | "block"
  | "parry"
  | "break";

export type Label = {
  who: string;
  kind: Flair;
  text: string;
  desc: string;
};

export function readFlair(e: Feedback, s: GameState): Label | undefined {
  const amount = e.health;
  if (amount) {
    const n = amount.after - amount.before;
    if (!Number.isFinite(n) || n === 0) return;
    const shell =
      n < 0 && amount.owner === "crab-king"
        ? (e.crabShellState ??
          (s.journey?.island === "moon-shell" &&
          s.journey.encounter === "boss" &&
          s.boss?.id === "crab-king"
            ? (s.moonRematch ? (s.boss.foeArmor?.layers ?? 0) : 0) > 0
              ? "armored"
              : s.boss.phase === "hurt"
                ? "exposed"
                : undefined
            : undefined))
        : undefined;
    // A real pre-contact opening is not a random critical. Damage magnitude,
    // the later enemy pose and fixed skill damage cannot infer this mark.
    const opening =
      (e.cutOpening === "recover" || e.cutOpening === "hurt") &&
      e.bladeActionId !== undefined &&
      (e.kind === "hit" || e.kind === "interrupt") &&
      e.source === "hero" &&
      e.target === "boss";
    const kind: Flair =
      n > 0
        ? "heal"
        : amount.owner === "hero"
          ? "hero"
          : shell === "armored"
            ? "armored"
            : shell === "exposed"
              ? "exposed"
              : opening
                ? "opening"
                : "enemy";
    const abs = Math.abs(n);
    return {
      who: amount.owner,
      kind,
      text: (n > 0 ? "+" : "−") + abs,
      desc:
        (n > 0
          ? "恢复"
          : kind === "hero"
            ? "自己受到伤害"
            : kind === "armored"
              ? "硬壳减伤，目标受到衰减伤害"
              : kind === "exposed"
                ? "破甲倒地，目标受到全额伤害"
                : kind === "opening"
                  ? "击中破绽，目标受到伤害"
                  : "目标受到伤害") + abs,
    };
  }
  if (e.kind === "block" && (e.source === "hero" || e.source === "boss")) {
    const who =
      e.source === "hero" ? "hero" : e.sourceId ?? s.boss?.id ?? "primary";
    return {
      who,
      kind: "block",
      text: "格挡!",
      desc:
        e.source === "hero"
          ? "自己成功格挡，这一击无伤"
          : "敌方成功格挡，这一击无伤",
    };
  }
  if (
    (e.kind === "parry" || e.kind === "tide-parry") &&
    e.source === "hero" &&
    e.target === "boss"
  ) {
    // A melee parry also emits a same-contact tide-paint event after the core
    // parry; a standalone tide-parry from a reflected projectile is different.
    if (
      e.kind === "tide-parry" &&
      s.events.some(
        (p) =>
          p.kind === "parry" &&
          p.source === "hero" &&
          p.target === "boss" &&
          p.id < e.id &&
          p.epoch === e.epoch &&
          p.tick === e.tick &&
          p.x === e.x &&
          p.y === e.y &&
          p.z === e.z &&
          p.nx === e.nx &&
          p.nz === e.nz,
      )
    )
      return;
    return {
      who: "hero",
      kind: "parry",
      text: "弹反!",
      desc: "成功弹反，这一击无伤",
    };
  }
  if (e.kind === "break" && e.source === "hero" && e.target === "boss")
    return {
      who: e.targetId ?? s.boss?.id ?? "primary",
      kind: "break",
      text: "破壳!",
      desc: "敌方护甲已破",
    };
}

export function stampNoteElement(
  el: {
    className: string;
    textContent: string | null;
    dataset: Record<string, string | undefined>;
    setAttribute(k: string, v: string): void;
    prepend(...nodes: Node[]): void;
  },
  q: Label,
  eventId: number,
  makeOpeningTag?: () => Node,
) {
  el.className = "ri-combat-note ri-combat-" + q.kind;
  el.dataset.rippleFloatingNumber = q.kind;
  el.dataset.event = String(eventId);
  el.dataset.owner = q.who;
  if (q.kind === "armored" || q.kind === "exposed") {
    el.dataset.crabShellState = q.kind;
    el.dataset.visualContrast =
      q.kind === "exposed" ? "toppled-white" : "shield-grey";
  }
  el.textContent = q.text;
  if (q.kind === "opening" && makeOpeningTag) el.prepend(makeOpeningTag());
  el.setAttribute("aria-label", q.desc);
}
