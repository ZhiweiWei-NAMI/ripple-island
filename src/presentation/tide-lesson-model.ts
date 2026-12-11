import { RULE } from "../game/contract.ts";
import type { SkillId } from "../game/campaign-types.ts";
import { keycap, padcap } from "./bindings.ts";
import { fieldFaceLabel } from "./learned-action.ts";
import type { Modality } from "./pointers.ts";
import { MOON_NEXT_GOAL } from "./quest.ts";

export const TIDE_PARRY_WINDOW_FRAMES = RULE.parry;

export interface TideLessonCopy {
  eyebrow: string;
  title: string;
  tabLabel: string;
  tabNumber: string;
  controlLabel: string;
  lead: string;
  holdTitle: string;
  holdDetail: string;
  parryTitle: string;
  parryDetail: string;
  nextTitle: string;
  nextDetail: string;
  closeLabel: string;
}

export function tideLessonCopy(
  input: Modality,
  skills: readonly SkillId[] = ["wind", "tide"],
): TideLessonCopy {
  const controlLabel =
    input === "touch"
      ? `「${fieldFaceLabel("guard", skills)}」`
      : input === "pad"
        ? padcap("guard")
        : keycap("guard");
  const holdVerb = input === "touch" ? `长按 ${controlLabel}` : `长按 ${controlLabel} 键`;
  return {
    eyebrow: "月贝岛 · 第二枚钥印 · 月贝印",
    title: "潮盾",
    tabLabel: "招式手记",
    tabNumber: "贰",
    controlLabel,
    lead: `面向来招${holdVerb}展开潮盾：持续按住可稳稳格挡，命中前 <${TIDE_PARRY_WINDOW_FRAMES} 帧内举盾可触发完美弹反。`,
    holdTitle: "长按举盾格挡",
    holdDetail: `面向敌招${holdVerb}保持举盾，抵消近身挥击与来弹冲击。`,
    parryTitle: `<${TIDE_PARRY_WINDOW_FRAMES} 帧完美弹反`,
    parryDetail: `在攻击命中前 <${TIDE_PARRY_WINDOW_FRAMES} 帧举起潮盾，弹出金青浪环，反弹水泡并震退对手。`,
    nextTitle: MOON_NEXT_GOAL,
    nextDetail: "先从试场西侧双灯回岛，再回码头扬帆前往紫钟岛。",
    closeLabel: "收起手记",
  };
}
