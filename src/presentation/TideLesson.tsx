import { paperDaybook } from "../scene/daylight-palette";
import { keycap, padcap } from "./bindings";
import type { Face } from "./controls";
import { InventoryGlyph } from "./item-symbol";
import type { Modality } from "./pointers";
import { tideLessonCopy, TIDE_PARRY_WINDOW_FRAMES } from "./tide-lesson-model";
import { TouchCrest } from "./TouchCrest";
import { useThumbTap } from "./two-thumb-menu";
import "./tide-lesson.css";

const moon = paperDaybook("moon-shell");

function HoldPlate() {
  return (
    <svg
      viewBox="0 0 180 96"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label="面向来招长按举盾，青色折纸潮盾挡住扑来的浪爪。"
    >
      <path d="M0 0H180V96H0Z" fill={moon.paper[0]} />
      <path d="M0 64Q44 54 90 62T180 58V96H0Z" fill="#d9c08e" />
      <path d="M0 74Q48 68 96 75T180 71V96H0Z" fill="#6ab5c2" opacity=".42" />
      <path d="M132 22 154 34 146 50 162 56 138 66 124 46Z" fill="#d88e68" stroke="#6d473a" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M104 42H128M108 52H124" stroke="#705147" strokeWidth="2" strokeLinecap="round" strokeDasharray="4 4" />
      <g className="tide-lesson-shield-hold" data-tide-demo-svg="hold">
        <path d="M84 19Q104 48 84 77Q97 48 84 19Z" fill="#63bccb" stroke="#265f6d" strokeWidth="2.1" strokeLinejoin="round" />
        <path d="M78 24Q94 48 78 72" fill="none" stroke="#f7f1e1" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d="M46 68 54 38 66 44 62 70Z" fill="#418a84" stroke="#364a4c" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="57" cy="31" r="7.5" fill="#f2c897" stroke="#364a4c" strokeWidth="1.5" />
    </svg>
  );
}

function ParryPlate() {
  return (
    <svg
      viewBox="0 0 180 96"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={`命中前小于 ${TIDE_PARRY_WINDOW_FRAMES} 帧举盾，金青色浪环震开并反弹来弹。`}
    >
      <path d="M0 0H180V96H0Z" fill={moon.paper[0]} />
      <path d="M0 64Q44 54 90 62T180 58V96H0Z" fill="#d9c08e" />
      <path d="M0 74Q48 68 96 75T180 71V96H0Z" fill="#4d9eb0" opacity=".45" />
      <g className="tide-lesson-parry-ring" data-tide-demo-svg="parry">
        <circle cx="94" cy="48" r="24" fill="none" stroke="#245d6c" strokeWidth="4.5" />
        <circle cx="94" cy="48" r="21" fill="none" stroke="#f4c762" strokeWidth="2.3" strokeDasharray="11 5" />
        <path d="m94 17 4 9 9-4-6 9 9 3-9 3 6 9-9-4-4 9-4-9-9 4 6-9-9-3 9-3-6-9 9 4z" fill="#fff3c9" stroke="#9e6d2c" strokeWidth="1.1" opacity=".88" />
      </g>
      <path d="M108 46h42m-10-8 10 8-10 8" fill="none" stroke="#c85a48" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="152" cy="46" r="7" fill="#77cad8" stroke="#255d6b" strokeWidth="1.7" />
      <path d="M46 68 54 38 66 44 62 70Z" fill="#418a84" stroke="#364a4c" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="57" cy="31" r="7.5" fill="#f2c897" stroke="#364a4c" strokeWidth="1.5" />
      <rect x="70" y="7" width="48" height="16" rx="6" fill="#fff2cc" stroke="#a6793b" strokeWidth="1.2" />
      <text x="94" y="18.5" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="#5e3c1c">
        &lt;{TIDE_PARRY_WINDOW_FRAMES} 帧
      </text>
    </svg>
  );
}

export function TideLesson({
  input,
  guard,
  close,
}: {
  input: Modality;
  guard: Face;
  close: () => void;
}) {
  const thumb = useThumbTap(input);
  const copy = tideLessonCopy(input);
  return (
    <article className="tide-lesson" data-tide-lesson="">
      <header className="tide-heading">
        <i className="tide-seal">
          <InventoryGlyph item={{ kind: "seal", island: "moon-shell" }} />
        </i>
        <div>
          <small>{copy.eyebrow}</small>
          <h2 id="pf-menu-title">{copy.title}</h2>
        </div>
        <span className="tide-tab">
          {copy.tabLabel}
          <br />
          <b>{copy.tabNumber}</b>
        </span>
      </header>
      <p className="tide-use">
        面向来招，
        {input === "touch" ? (
          <>
            长按{" "}
            <span className="tide-touch-key">
              <TouchCrest face={guard} />
              {guard.label}
            </span>
          </>
        ) : (
          <>
            长按 <kbd>{input === "pad" ? padcap("guard") : keycap("guard")}</kbd>
          </>
        )}{" "}
        举盾格挡；命中前 <strong>&lt;{TIDE_PARRY_WINDOW_FRAMES} 帧</strong>内举盾可触发
        <strong>完美弹反</strong>。
      </p>
      <div className="tide-spread">
        <figure className="tide-card" data-tide-demo="hold">
          <HoldPlate />
          <figcaption>
            <strong>{copy.holdTitle}</strong>
            <span>{copy.holdDetail}</span>
          </figcaption>
        </figure>
        <figure className="tide-card" data-tide-demo="parry">
          <ParryPlate />
          <figcaption>
            <strong>{copy.parryTitle}</strong>
            <span>{copy.parryDetail}</span>
          </figcaption>
        </figure>
      </div>
      <div className="tide-footer">
        <p>
          <strong>下一步 · {copy.nextTitle}</strong>
          <br />
          {copy.nextDetail}
        </p>
        <button className="pf-primary" type="button" {...thumb(close)}>
          {copy.closeLabel} <span aria-hidden="true">↗</span>
        </button>
      </div>
    </article>
  );
}
