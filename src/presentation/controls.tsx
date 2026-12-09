import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import { keycap, padcap, shortcut, type FaceName } from "./bindings";
import { PointerSlots, type Modality } from "./pointers";
import {
  listenProjection,
  placeLabel,
  type SurfaceProjection,
  type ScreenBox,
} from "./projection";
import { Icon } from "./icons";
export type Face = {
  id: FaceName;
  label: string;
  description: string;
  active: boolean;
  note?: string;
  icon?: string;
};
const cap = (slot: FaceName, kind: Modality) =>
  kind === "pad" ? padcap(slot) : keycap(slot);
export function ActionFace({
  face,
  input,
  slots,
}: {
  face: Face;
  input: Modality;
  slots: PointerSlots;
}) {
  const pressed = useRef(new Set<number>()),
    ref = useRef<HTMLButtonElement>(null);
  const releaseAll = () => {
    for (const id of pressed.current) slots.end(id);
    pressed.current.clear();
    ref.current?.removeAttribute("data-pressed");
  };
  const keyId = (key: string) =>
    -1000 -
    ["attack", "dodge", "guard", "interact"].indexOf(face.id) * 2 -
    (key === "Enter" ? 1 : 0);
  const release = (e: PointerEvent<HTMLButtonElement>) => {
    if (!pressed.current.delete(e.pointerId)) return;
    slots.end(e.pointerId);
    if (!pressed.current.size) ref.current?.removeAttribute("data-pressed");
  };
  useEffect(
    () => () => {
      releaseAll();
    },
    [slots],
  );
  useEffect(() => {
    if (!face.active) releaseAll();
  }, [face.active]);
  return (
    <button
      ref={ref}
      type="button"
      className={"pf-face pf-" + face.id}
      data-command={face.id}
      data-enabled={face.active ? "1" : "0"}
      aria-disabled={!face.active}
      aria-label={face.label + "：" + face.description}
      aria-keyshortcuts={shortcut(face.id)}
      title={cap(face.id, input) + " · " + face.description}
      onPointerDown={(e) => {
        if (e.button !== 0 || !face.active) return;
        e.preventDefault();
        const kind =
          e.pointerType === "touch" || e.pointerType === "pen"
            ? "touch"
            : "keys";
        if (!slots.startButton(e.pointerId, face.id, kind)) return;
        pressed.current.add(e.pointerId);
        e.currentTarget.dataset.pressed = "1";
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        if (e.repeat || !face.active) return;
        const id = keyId(e.key);
        if (slots.startButton(id, face.id, "keys")) {
          pressed.current.add(id);
          e.currentTarget.dataset.pressed = "1";
        }
      }}
      onKeyUp={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        const id = keyId(e.key);
        if (pressed.current.delete(id)) slots.end(id);
        if (!pressed.current.size) ref.current?.removeAttribute("data-pressed");
      }}
      onBlur={() => {
        for (const id of pressed.current)
          if (id < 0) {
            slots.end(id);
            pressed.current.delete(id);
          }
        if (!pressed.current.size) ref.current?.removeAttribute("data-pressed");
      }}
      onClick={(e) => {
        if (e.detail === 0 && face.active) {
          slots.startButton(-67, face.id, "keys");
          slots.end(-67);
        }
      }}
    >
      <Icon name={face.icon || face.id} />
      <span className="pf-face-name">{face.label}</span>
      <kbd>{cap(face.id, input)}</kbd>
      {face.note && <small>{face.note}</small>}
    </button>
  );
}
export function Stick({
  slots,
  mode,
  unlock,
}: {
  slots: PointerSlots;
  mode: string;
  unlock: () => void;
}) {
  const n = useRef<HTMLSpanElement>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    const r = e.currentTarget.getBoundingClientRect(),
      lim = r.width * 0.33,
      dx = (e.clientX - r.x - r.width / 2) / lim,
      dz = (e.clientY - r.y - r.height / 2) / lim,
      mag = Math.max(1, Math.hypot(dx, dz));
    slots.moveStick(e.pointerId, dx / mag, dz / mag);
    if (n.current)
      n.current.style.transform =
        "translate(" + (dx / mag) * lim + "px," + (dz / mag) * lim + "px)";
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    slots.end(e.pointerId);
    if (n.current) n.current.style.transform = "";
  };
  useEffect(() => {
    const f = () => {
      slots.clear();
      if (n.current) n.current.style.transform = "";
    };
    window.addEventListener("resize", f);
    window.addEventListener("blur", f);
    return () => {
      window.removeEventListener("resize", f);
      window.removeEventListener("blur", f);
      f();
    };
  }, [slots]);
  return (
    <div
      data-joy
      className="pf-stick"
      role="group"
      aria-label={mode === "foot" ? "移动摇杆，推满快跑" : "方向摇杆"}
      onPointerDown={(e) => {
        if (e.button !== 0 || !slots.startStick(e.pointerId)) return;
        e.preventDefault();
        unlock();
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={up}
      onLostPointerCapture={up}
      onPointerCancel={up}
    >
      <span className="pf-north">⌃</span>
      <span className="pf-thumb" ref={n} />
      <small>
        {mode === "boat"
          ? "掌舵 · 推满快航"
          : mode === "glide"
            ? "调整航向"
            : "移动 · 推满快跑"}
      </small>
    </div>
  );
}
function box(e: Element, ox: number, oy: number): ScreenBox | null {
  const r = e.getBoundingClientRect();
  return r.width && r.height
    ? {
        left: r.left - ox,
        right: r.right - ox,
        top: r.top - oy,
        bottom: r.bottom - oy,
      }
    : null;
}
export function NearAction({
  id,
  label,
  input,
}: {
  id: string;
  label: string;
  input: Modality;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.closest(".pf-overlay");
    if (!root) return;
    let b: ScreenBox[] = [];
    let next = 0,
      ww = 0,
      hh = 0,
      stamp = "";
    const pos = (s: SurfaceProjection) => {
      const anchor = s.target;
      if (!anchor || anchor.id !== id) {
        el.style.visibility = "hidden";
        return;
      }
      const now = performance.now();
      if (now > next || !ww) {
        next = now + 125;
        const rr = root.getBoundingClientRect(),
          clip = el.getBoundingClientRect();
        ww = clip.width;
        hh = clip.height;
        b = Array.from(root.querySelectorAll("[data-avoid]"))
          .filter((a) => getComputedStyle(a).visibility !== "hidden")
          .map((e) => box(e, rr.x, rr.y))
          .filter((a): a is ScreenBox => !!a);
      }
      const p = placeLabel(anchor, ww, hh, s, [s.hero, ...s.warnings, ...b]);
      if (!p) {
        el.style.visibility = "hidden";
        return;
      }
      el.style.visibility = "visible";
      const x = Math.round(p.x),
        y = Math.round(p.y),
        k = x + "," + y;
      if (k !== stamp) {
        el.style.left = x + "px";
        el.style.top = y + "px";
        stamp = k;
      }
    };
    const off = listenProjection(pos);
    return off;
  }, [id, label, input]);
  return (
    <div
      ref={ref}
      className="pf-near"
      data-context-id={id}
      role="status"
      aria-live="polite"
      style={{ visibility: "hidden" }}
    >
      <kbd>{input === "touch" ? "点右侧" : cap("interact", input)}</kbd>
      <span>{label}</span>
    </div>
  );
}
