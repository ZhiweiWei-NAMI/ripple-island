import type { Feedback, GameState } from "../game/contract.ts";

export type Flair =
  | "crab-armor"
  | "crab-exposed"
  | "enemy"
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
    // A real pre-contact opening is not a random critical. Damage magnitude,
    // the later enemy pose and fixed skill damage cannot infer this mark.
    const opening =
      (e.cutOpening === "recover" || e.cutOpening === "hurt") &&
      e.bladeActionId !== undefined &&
      (e.kind === "hit" || e.kind === "interrupt") &&
      e.source === "hero" &&
      e.target === "boss";
    const kind =
      n > 0
        ? "heal"
        : amount.owner === "hero"
          ? "hero"
          : amount.owner === "crab-king" && e.moonShellCut === "exposed"
            ? "crab-exposed"
            : opening
              ? "opening"
              : amount.owner === "crab-king" && e.moonShellCut === "guarded"
                ? "crab-armor"
                : "enemy";
    return {
      who: amount.owner,
      kind,
      text: (n > 0 ? "+" : "−") + Math.abs(n),
      desc:
        (n > 0
          ? "恢复"
          : kind === "hero"
            ? "自己受到伤害"
            : kind === "opening"
              ? "击中破绽，目标受到伤害"
              : kind === "crab-exposed"
                ? "破壳后受到伤害"
                : kind === "crab-armor"
                  ? "带盾时受到伤害"
                  : "目标受到伤害") + Math.abs(n),
    };
  }
  if (e.moonShellCut === "guarded" && e.kind === "block" && e.source === "boss" && e.sourceId === "crab-king")
    return { who: "crab-king", kind: "crab-armor", text: "0", desc: "硬壳挡住了这一击，伤害为零" };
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
