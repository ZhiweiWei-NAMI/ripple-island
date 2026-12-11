import { displayCode, keycap, padcap, PAPER_BINDINGS, type FaceName } from "./bindings.ts";
import { siteOf } from "../islands/world.ts";
import { MIN_STAMINA } from "../game/stamina.ts";
import { RULE, type GameState } from "../game/contract.ts";
import type { Modality } from "./pointers.ts";
import type { Journey, SkillId } from "../game/campaign-types.ts";
const cliffPad=siteOf("wind-lantern","updraft")!;
export const CLIFF_LAUNCH_FACE="滑翔起飞";
export function cliffLaunchText(mode:Modality){
 return mode==="touch"?"长按「"+CLIFF_LAUNCH_FACE+"」"
  :"长按 "+(mode==="pad"?padcap("dodge"):displayCode(PAPER_BINDINGS.dodge[0]))+" 起飞";
}
/** A read-only hint inside the real wind eye. The existing 12-step command,
 * its stamina/edge checks and E alternative still belong to CampaignGame. */
export function cliffLaunchReady(s:GameState){
 const j=s.journey,h=s.hero;
 return s.playing&&!s.paused&&s.context?.id===cliffPad.id&&j?.island==="wind-lantern"&&j.region==="land"&&
  j.travel==="foot"&&!j.transition&&j.keys.length>=5&&j.skills.includes("glide")&&h.hp>0&&
  h.stamina>=MIN_STAMINA.glide&&(h.phase==="idle"||h.phase==="walk"||h.phase==="rest")&&
  Math.hypot(h.x-cliffPad.x,h.z-cliffPad.z)<=cliffPad.reach+.12;
}
const face: Record<SkillId, Exclude<FaceName, "interact">> = {
  wind: "attack",
  tide: "guard",
  break: "attack",
  ember: "attack",
  glide: "dodge",
};
/** The action face and guide share these actual captions; a single flight slot
 * has three names because taking off and folding are different actions. */
export function fieldFaceLabel(
  face: "attack" | "guard" | "dodge",
  skills: readonly SkillId[],
  travel: Journey["travel"] = "foot",
) {
  if (face === "guard") return "潮盾";
  if (face === "attack") return skills.includes("break") ? "攻 / 蓄" : "挥击";
  if (travel === "glide") return "收伞";
  const wing = skills.includes("glide");
  return travel === "boat" && wing ? "起飞" : wing ? "闪 / 滑" : "闪避";
}
/** A previously earned skill maps to an existing slot. No fifth button. */
export function learnedAction(
  skill: SkillId,
  mode: Modality,
  j: Pick<Journey, "skills">,
) {
  const id = face[skill];
  const actual =
    mode === "pad"
      ? padcap(id)
      : mode === "keys"
        ? keycap(id)
        : "「" + fieldFaceLabel(id, j.skills) + "」";
  switch (skill) {
    case "wind":
      return (
        (mode === "touch" ? "点" + actual : "按 " + actual) +
        "：普通挥刀三次出风刃，野外和斗场空挥都算。"
      );
    case "tide":
      return "面向来招，长按 " + actual + " 举盾格挡；命中前 <" + RULE.parry + " 帧举盾可完美弹反。";
    case "break":
      return "长按 " + actual + " 蓄力，松开打出重击。";
    case "ember":
      return "用 " + actual + " 命中对手积枫叶，集齐三片触发余烬。";
    case "glide":
      // A route that crosses the three actual touch states must not tell an
      // airborne player to look for the on-land caption, or vice versa.
      return mode === "touch"
        ? "在峭壁气口" +
            cliffLaunchText("touch") +
            "展伞起飞，船上长按「" +
            fieldFaceLabel("dodge", j.skills, "boat") +
            "」也能起飞。飞行中点「" +
            fieldFaceLabel("dodge", j.skills, "glide") +
            "」收伞。"
        : "在峭壁起飞台或船上，长按闪避键 " + actual + " 展伞起飞；飞行中短按收伞。";
  }
}
