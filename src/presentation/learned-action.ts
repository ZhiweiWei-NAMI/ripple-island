import { keycap, padcap, type FaceName } from "./bindings.ts";
import type { Modality } from "./pointers.ts";
import type { Journey, SkillId } from "../game/campaign-types.ts";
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
      return "面向来招，在命中前按住 " + actual + " 可弹反。";
    case "break":
      return "长按 " + actual + " 蓄力，松开打出重击。";
    case "ember":
      return "用 " + actual + " 命中对手积枫叶，集齐三片触发余烬。";
    case "glide":
      // A route that crosses the three actual touch states must not tell an
      // airborne player to look for the on-land caption, or vice versa.
      return mode === "touch"
        ? "在峭壁起飞台长按" +
            actual +
            "展伞起飞，船上长按「" +
            fieldFaceLabel("dodge", j.skills, "boat") +
            "」也能起飞。飞行中点「" +
            fieldFaceLabel("dodge", j.skills, "glide") +
            "」收伞。"
        : "在峭壁起飞台或船上，长按闪避键 " + actual + " 展伞起飞；飞行中短按收伞。";
  }
}
