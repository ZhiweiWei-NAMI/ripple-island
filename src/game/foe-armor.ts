import type { ArmorBreakReceipt, FoeArmor, GameState, Pawn, V2 } from "./contract.ts";
import type { Journey } from "./campaign-types.ts";

type CrabProjectile = Journey["projectiles"][number];

const FRONT = Math.cos(0.95);

/** 潮壳王·拍浪蟹双层硬壳上限与双层归零破甲大硬直帧数（60Hz 下 150 帧 = 2.5s 输出窗）。 */
export const CRAB_SHELL_MAX_LAYERS = 2;
export const CRAB_ARMOR_BREAK_STAGGER_TICKS = 150;

/** 拍浪蟹三连泡泡弹标准扇形节拍参数（与 campaign.ts 实发一致，便于回归校验与 HUD/测试引用）。 */
export const CRAB_BUBBLE_VOLLEY = {
  count: 3,
  angles: [-0.35, 0, 0.35] as const,
  angularStepRad: 0.35,
  speed: 2.8,
  radius: 0.28,
  ttl: 112,
} as const;

export type CrabArmorOutcome = "none" | "chip" | "shatter";

export function newFoeArmor(material: FoeArmor["material"]):FoeArmor {
  const max=material==="crab-shell"?CRAB_SHELL_MAX_LAYERS:1;
  return {material,max,layers:max};
}

/** The compact rigs already raise the skirt/shield during windup. Wait until
 * that same motion has actually moved away from rest. No second guard clock,
 * no separate attack state, and no change to ordinary damage. */
export function foeArmorRaised(p:Pawn):boolean {
  const a=p.foeArmor;
  return !!a && a.layers>0 && p.hp>0 && p.phase!=="dead" &&
    (a.material==="crab-shell" ||
      (p.phase==="windup" && p.phaseT*4>=p.phaseDuration));
}

/** Call only with the strike's existing accepted contact, after range/cover
 * have succeeded. Its direction identifies the actual forward part of the
 * equipment, not the hero aiming arrow or the enemy's visual hit-blink. */
export function chipFoeArmor(p:Pawn, contact:V2, actionId:number, impactEventId:number):ArmorBreakReceipt | undefined {
  const a=p.foeArmor;
  if(!a || !foeArmorRaised(p) || a.layers===0)return;
  const x=contact.x-p.x,z=contact.z-p.z,d=Math.hypot(x,z);
  const yaw=p.phase==="windup"||p.phase==="active"?p.attackYaw:p.yaw;
  if(d<1e-8 || x*Math.sin(yaw)+z*Math.cos(yaw)<d*FRONT)return;
  const before=a.layers,after=before===2?1:0;
  a.layers=after;
  return {material:a.material,before,after,actionId,impactEventId,cause:"heavy"};
}

/** 区分拍浪蟹护甲单层剥落（chip，仅轻反馈）与双层归零破甲（shatter，触发 150-tick 大硬直）。 */
export function classifyCrabArmorOutcome(receipt: ArmorBreakReceipt | undefined): CrabArmorOutcome {
  if (!receipt || receipt.material !== "crab-shell") return "none";
  return receipt.after === 0 ? "shatter" : "chip";
}

/** 判断拍浪蟹当前是否正处于双层护甲归零触发的完整破甲大硬直（翻壳倒地输出窗）内。 */
export function isCrabArmorBrokenStagger(s: GameState, boss: Pawn | null = s.boss): boolean {
  if (!boss || boss.id !== "crab-king" || boss.hp <= 0 || boss.phase !== "hurt") return false;
  if ((boss.foeArmor?.layers ?? 0) !== 0) return false;
  return s.moonCrackedUntil !== undefined && s.tick < s.moonCrackedUntil;
}

export interface CrabBubbleVolleySnapshot {
  count: number;
  angles: number[];
  spreadDiffs: number[];
  uniformSpacing: boolean;
  speed: number;
  radius: number;
}

/** 检测拍浪蟹当前在场未弹反泡泡弹的发射数量、速度与相邻角度间隔均匀度。 */
export function inspectCrabBubbleVolley(
  projectiles: readonly CrabProjectile[],
  sourceId = "crab-king",
): CrabBubbleVolleySnapshot {
  const bubbles = projectiles.filter(
    (q) => q.kind === "bubble" && q.source === sourceId && !q.reflected && q.ttl > 0,
  );
  const angles = bubbles
    .map((q) => Math.atan2(q.vx, q.vz))
    .sort((a, b) => a - b);
  const spreadDiffs: number[] = [];
  for (let i = 1; i < angles.length; i++) {
    let d = angles[i] - angles[i - 1];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    spreadDiffs.push(Math.abs(d));
  }
  const uniformSpacing =
    bubbles.length === CRAB_BUBBLE_VOLLEY.count &&
    spreadDiffs.length === CRAB_BUBBLE_VOLLEY.count - 1 &&
    spreadDiffs.every((d) => Math.abs(d - CRAB_BUBBLE_VOLLEY.angularStepRad) < 1e-4);
  const speed = bubbles.length > 0 ? Math.hypot(bubbles[0].vx, bubbles[0].vz) : 0;
  const radius = bubbles.length > 0 ? bubbles[0].radius : 0;
  return { count: bubbles.length, angles, spreadDiffs, uniformSpacing, speed, radius };
}
