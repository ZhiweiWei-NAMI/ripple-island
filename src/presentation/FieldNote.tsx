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

const TOUCH_PRESS_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  // Glide fold-umbrella simulation notice ("按闪身键收伞" -> "点按收伞键收伞")
  [/按闪身键收伞/g, "点按收伞键收伞"],
  // Sail / rudder W/S & A/D instructions
  [
    /W(?![A-Za-z0-9])\s*\/\s*S(?![A-Za-z0-9])\s*给帆\s*[，,、]\s*A(?![A-Za-z0-9])\s*\/\s*D(?![A-Za-z0-9])\s*掌舵/gi,
    "上下推左摇杆给帆，左右推左摇杆掌舵",
  ],
  // Multi-letter keys FIRST (WASD, Shift, Space, Escape/Esc)
  [
    /(?:用|按|推动|通过)?\s*\[?\s*WASD(?![A-Za-z0-9])(?:\s*\/\s*[↑←↓→]+)?\s*\]?\s*键?\s*/gi,
    "拖动左摇杆",
  ],
  [
    /(?:长按|按住|按)\s*\[?\s*Shift(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "推满左摇杆",
  ],
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*(?:Escape|Esc)(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按暂停",
  ],
  // Dodge / Jump / Glide (K / Space)
  [
    /(?:长按|按住)\s*\[?\s*(?:K(?![A-Za-z0-9])\s*\/\s*(?:Space(?![A-Za-z0-9])|空格)|Space(?![A-Za-z0-9])|K(?![A-Za-z0-9]))\s*\]?\s*键?\s*/gi,
    "长按闪避键",
  ],
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*(?:K(?![A-Za-z0-9])\s*\/\s*(?:Space(?![A-Za-z0-9])|空格)|Space(?![A-Za-z0-9])|K(?![A-Za-z0-9]))\s*\]?\s*键?\s*/gi,
    "点按闪避键",
  ],
  // Attack (J): distinguish charge/hold vs light tap
  [
    /(?:长按|按住)\s*\[?\s*J(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "长按普攻键",
  ],
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*J(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按普攻键",
  ],
  // Guard / Tide Shield (L)
  [
    /(?:长按|按住|点按|按)\s*\[?\s*L(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "长按潮盾",
  ],
  // Interact (E)
  [
    /(?:轻按|短按|点按|长按|按住|按)\s*\[?\s*E(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按互动键",
  ],
  // Bag / Pack (B / I)
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*(?:B(?![A-Za-z0-9])\s*\/\s*I(?![A-Za-z0-9])|B(?![A-Za-z0-9])|I(?![A-Za-z0-9]))\s*\]?\s*键?\s*/gi,
    "点按行囊",
  ],
  // Sea Chart (M)
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*M(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按海图",
  ],
  // Tea / Heal (H / R)
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*(?:H|R)(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按暖茶",
  ],
  // Switch / Tone (Q)
  [
    /(?:轻按|短按|点按|按)\s*\[?\s*Q(?![A-Za-z0-9])\s*\]?\s*键?\s*/gi,
    "点按切换键",
  ],
  // Bracketed keycap badges such as [B], [M], [Esc], [E], [J], [K], [L]
  [/\[\s*WASD\s*\]/gi, "左摇杆"],
  [/\[\s*Shift\s*\]/gi, "推满左摇杆"],
  [/\[\s*Space\s*\]/gi, "闪避键"],
  [/\[\s*(?:Escape|Esc)\s*\]/gi, "暂停键"],
  [/\[\s*E\s*\]/gi, "互动键"],
  [/\[\s*J\s*\]/gi, "普攻键"],
  [/\[\s*K\s*\]/gi, "闪避键"],
  [/\[\s*L\s*\]/gi, "潮盾键"],
  [/\[\s*(?:B\s*\/\s*I|B|I)\s*\]/gi, "行囊"],
  [/\[\s*M\s*\]/gi, "海图"],
  [/\[\s*(?:H|R)\s*\]/gi, "暖茶"],
  [/\[\s*Q\s*\]/gi, "切换键"],
  // Residual standalone keyboard tokens (never touches JSON, HTML, 1 MB, IndexedDB, WebGL, etc.)
  [/\bWASD\b/gi, "左摇杆"],
  [/\bShift\b/gi, "推满左摇杆"],
  [/\bSpace\b/gi, "闪避键"],
  [/\b(?:Escape|Esc)\b/gi, "暂停键"],
  [/(?<![A-Za-z0-9])B\s*\/\s*I(?![A-Za-z0-9])/gi, "行囊"],
  [/(?<![A-Za-z0-9])K\s*\/\s*空格/gi, "闪避键"],
  [/(?<![A-Za-z0-9])E(?![A-Za-z0-9])\s*键?/g, "互动键"],
  [/(?<![A-Za-z0-9])J(?![A-Za-z0-9])\s*键?/g, "普攻键"],
  [/(?<![A-Za-z0-9])K(?![A-Za-z0-9])\s*键?/g, "闪避键"],
  [/(?<![A-Za-z0-9])L(?![A-Za-z0-9])\s*键?/g, "潮盾键"],
  [/(?<![A-Za-z0-9])(?:B|I)(?![A-Za-z0-9])\s*键/g, "行囊键"],
  [/(?<![A-Za-z0-9])M(?![A-Za-z0-9])\s*键/g, "海图键"],
  [/(?<![A-Za-z0-9])(?:H|R)(?![A-Za-z0-9])\s*键/g, "暖茶键"],
  [/(?<![A-Za-z0-9])Q(?![A-Za-z0-9])\s*键/g, "切换键"],
];

/** Converts any simulation-emitted or dynamically injected keyboard key prompt
 * into natural touch phrasing on mobile/touch mode, while preserving desktop
 * key prompts verbatim when `input !== "touch"`. */
export function formatFieldNoteText(
  raw: string,
  input: Modality,
  _journey?: Pick<Journey, "skills" | "travel"> | null,
): string {
  if (!raw || input !== "touch") return raw;
  let out = raw;
  for (const [pattern, replacement] of TOUCH_PRESS_RULES) {
    out = out.replace(pattern, replacement);
  }
  out = out
    .replace(/行囊\s+行囊/g, "行囊")
    .replace(/海图\s+海图/g, "海图")
    .replace(/暖茶\s+暖茶/g, "暖茶");
  return out;
}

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
      const formatted = formatFieldNoteText(text, input, j);
      if (formatted !== last) {
        el.textContent = formatted;
        last = formatted;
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
      role="status"
      aria-live="polite"
      aria-atomic
    />
  );
}
