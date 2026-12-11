import { dist, siteOf } from "../islands/world";
import { learnedAction } from "./learned-action";
import type { Modality } from "./pointers";
import { useLayoutEffect, useRef } from "react";
import { hud } from "../game/ui-store";
import {
  NAMES,
  OUTER,
  SKILLS,
  SKILL_NAMES,
  type Journey,
} from "../game/campaign-types";
import { listenFieldFrame } from "./projection";
import { HintLedger } from "./hint-ledger";
import type { PresentationMachine } from "./models";

const windVane = siteOf("wind-lantern", "puzzle")!;
export function charterText(j: Journey) {
  if (j.encounter === "field" && j.region === "arena")
    return "练习对手 · 西侧双灯可返回主路。";
  if (j.region === "arena") return "西侧双灯可返回岛上。";
  if (j.ending === "postcard") return "灯塔已亮。慢慢逛，海风仍在。";
  if (j.ending === "lit") return "灯已点亮，最后一张明信片等着你。";
  if (j.travel === "glide") return "循气流调整方向；收伞后可落岸或回船。";
  if (j.region === "sea") return "驶向木栈尽头的双浮标，进入两标之间后靠岸。";
  if (j.keys.length === 5) return "带着五枚钥印前往中心灯塔。";
  return "下一枚钥印 · " + NAMES[OUTER[j.keys.length]];
}
/** World signs and action names remain while valid. Only secondary prose
 * expires; an actual purchase, pickup or other simulation notice always wins. */
export function FieldNote({
  machine: m,
  ledger,
  input,
}: {
  machine: PresentationMachine;
  ledger: HintLedger;
  input: Modality;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let last = "",
      notice = false;
    const paint = () => {
      const s = m.game.state,
        j = s.journey,
        c = s.context;
      let text = "",
        important = false;
      if (!s.cue && !s.addCues?.length && !s.paused) {
        if (m.game.message && s.tick < (m.game.messageUntil || 0)) {
          text = m.game.message;
          // Never synthesize a pickup on loading a diary, entering the manual,
          // or seeing skill count alone: require the actual claim + live notice.
          if (j && j.keys.length > 0) {
            const idx = j.keys.length - 1,
              id = SKILLS[idx];
            if (
              id &&
              j.skills.includes(id) &&
              text.includes("学会" + SKILL_NAMES[idx]) &&
              s.events.some(
                (e) =>
                  e.kind === "claim" &&
                  e.source === "world" &&
                  e.target === "hero" &&
                  e.tick <= s.tick &&
                  s.tick - e.tick <= 240,
              )
            )
              text += learnedAction(id, input, j);
          }
          important = true;
        } else if (j) {
          let helper = "",
            key = "";
          if (c?.paper) {
            // This instruction lives on the anchored paper, not in a second HUD footer.
          } else if (c) {
            const here = c.detail === NAMES[j.island] + " · " + j.room;
            if (here && c.id === "dock") {
              helper = "沿木栈走进岛里；出港在这里扬帆。";
              key = "dock";
            } else if (!here) {
              helper = c.detail;
              key = "context:" + c.id;
            }
          } else if (j.region === "land" && j.island === "wind-lantern" &&
                     j.keys.length < 5 && dist(s.hero, windVane) <= windVane.reach) {
            // The locked plaque is read by proximity. It never offers an E/touch action.
            helper = `还差 ${5 - j.keys.length} 枚钥印。集齐五岛印记后，借五色滑翔伞稳住阵风，再拨正风标。`;
            key = "wind-vane-lock/" + j.keys.length;
          } else {
            helper = charterText(j);
            key = [
              "travel",
              j.region,
              j.travel,
              j.encounter,
              j.keys.length,
              j.ending,
            ].join("/");
          }
          if (helper && ledger.active(j.island + ":" + key, s.tick))
            text = helper;
        } else {
          text = hud.getState().hint;
        }
      }
      if (text !== last) {
        el.textContent = text;
        last = text;
      }
      if (important !== notice) {
        el.classList.toggle("pf-notice", important);
        notice = important;
      }
    };
    paint();
    const off = listenFieldFrame(paint);
    return off;
  }, [m, ledger, input]);
  return (
    <div
      ref={ref}
      className="pf-note"
      data-avoid
      data-bottom-deck
      role="status"
      aria-live="polite"
      aria-atomic
    />
  );
}
