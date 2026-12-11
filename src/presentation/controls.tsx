import { WIND_SIGN } from "../islands/world-data/wind-sign";
import { useThumbTap } from "./two-thumb-menu";
import { listenSimulationBatch } from "../game/scheduler";
import { dodgeEffort } from "./exertion";
import { cliffLaunchText } from "./learned-action";
import { useEffect, useLayoutEffect, useRef, type PointerEvent } from "react";
import {
  FACE_SLOTS,
  keycap,
  padcap,
  shortcut,
  type FaceName,
} from "./bindings";
import { PointerSlots, type Modality, type InputPort } from "./pointers";
import { thumbOrigin, thumbTravel, type Origin } from "./thumb";
import { TouchCrest } from "./TouchCrest";
import { EquipmentIcon } from "./equipment";
import type { GameState } from "../game/contract";
import { hud } from "../game/ui-store";
import {
  listenProjection,
  listenFieldFrame,
  placeLabel,
  type SurfaceProjection,
  type ScreenBox,
} from "./projection";
import { Icon } from "./icons";
import { fieldPaperRevision } from "./field-capacity";
import type { ChargePresentation } from "./models";
import { InteractionCrest,interactionGlyph } from "./interaction-crest";
export type Face = {
  id: FaceName;
  label: string;
  touchLabel?: string;
  locked?: boolean;
  commit?: {
    phase: "charge" | "guard";
    label: string;
    note?: string;
    description: string;
  };
  description: string;
  active: boolean;
  note?: string;
  icon?: string;
  weapon?: number;
  contextId?: string;
  launch?: boolean;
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
    for (const id of pressed.current) slots.cancel(id);
    pressed.current.clear();
    ref.current?.removeAttribute("data-pressed");
  };
  const keyId = (key: string) =>
    -1000 -
    ["attack", "dodge", "guard", "interact"].indexOf(face.id) * 2 -
    (key === "Enter" ? 1 : 0);
  const finish = (e: PointerEvent<HTMLButtonElement>, cancelled = false) => {
    // A browser normally dispatches lostpointercapture after pointerup.
    // Only the still-owned ID can end a contact, exactly once.
    if (!pressed.current.delete(e.pointerId)) return;
    if (cancelled) slots.cancel(e.pointerId);
    else slots.end(e.pointerId);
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
      data-cliff-launch={face.launch ? "" : undefined}
      data-avoid={input === "touch" ? "" : undefined}
      data-locked={face.locked ? "1" : undefined}
      data-enabled={face.active ? "1" : "0"}
      aria-disabled={!face.active}
      data-base-label={face.label + "：" + face.description}
      data-commit-phase={face.commit?.phase}
      data-commit-label={face.commit?.description}
      aria-label={face.label + "：" + face.description}
      aria-keyshortcuts={input === "touch" ? undefined : shortcut(face.id)}
      title={input === "touch" ? face.description : cap(face.id, input) + " · " + face.description}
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
      onPointerUp={(e) => finish(e)}
      onPointerCancel={(e) => finish(e, true)}
      onLostPointerCapture={(e) => finish(e, true)}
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
      {input === "touch" ? <TouchCrest face={face}/> : face.weapon !== undefined ? (
        <EquipmentIcon slot="weapon" index={face.weapon} />
      ) : (
        <Icon name={face.icon || face.id} />
      )}
      {input === "touch" && face.id === "attack" && face.commit?.phase === "charge" && (
        <svg className="pf-charge-ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false" fill="none">
          <circle className="pf-charge-track" cx="50" cy="50" r="46.6"/>
          <circle className="pf-charge-ink" pathLength="100" cx="50" cy="50" r="46.6" transform="rotate(-90 50 50)" strokeDasharray="0 100"/>
        </svg>
      )}
      {face.locked && (
        <span className="pf-lock-stamp" aria-hidden="true">
          <Icon name="lock" />
        </span>
      )}
      <span className="pf-face-name">
        <span className="pf-normal-label">
          {input === "touch" ? face.touchLabel || face.label : face.label}
        </span>
        {face.commit && (
          <span className="pf-commit-label">{face.commit.label}</span>
        )}
      </span>
      {input !== "touch" && <kbd>{cap(face.id, input)}</kbd>}
      {face.id === "dodge" && (
        <span
          className="pf-effort-hint"
          id="pf-dodge-effort"
          role="status"
          aria-live="polite"
        />
      )}
      {face.note && (
        <small>
          <span className="pf-normal-label">{face.note}</span>
          {face.commit?.note && (
            <span className="pf-commit-label">{face.commit.note}</span>
          )}
        </small>
      )}
    </button>
  );
}
/** Echo accepted physical holds only: no second call to frame, dispatch or state setter. */
export function ActionRail({
  faces,
  slots,
  input,
  port,
  state,
  chargeSource,
}: {
  faces: Face[];
  slots: PointerSlots;
  input: Modality;
  port: InputPort;
  state: GameState;
  chargeSource?: { readonly chargeStatus?: ChargePresentation | null };
}) {
  const ref = useRef<HTMLDivElement>(null);
  const gates = faces
    .map((f) =>
      [f.active ? 1 : 0, f.commit?.phase || "", f.label, f.description].join(
        "/",
      ),
    )
    .join("|");
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const buttons = FACE_SLOTS.map((id) =>
      root.querySelector<HTMLButtonElement>('[data-command="' + id + '"]'),
    );
    const attack = buttons[FACE_SLOTS.indexOf("attack")];
    const ink = attack?.querySelector<SVGCircleElement>(".pf-charge-ink");
    let lastCharge = -1;
    const paintCharge = () => {
      if (!attack || !ink) return;
      const real = attack.hasAttribute("data-held") ? chargeSource?.chargeStatus : null;
      // One circlet is pure presentation. The actual committed charge owns
      // 100%; a brief stun/stamina failure can never paint a false full ring.
      const n = real && real.heldTicks>0 && real.readyTicks>0
        ? real.ready ? 100 : Math.min(96,100*real.heldTicks/real.readyTicks)
        : 0;
      if(n===lastCharge)return;
      lastCharge=n;
      attack.toggleAttribute("data-charging",n>0);
      attack.toggleAttribute("data-charge-ready",n===100);
      ink.style.strokeDasharray = n.toFixed(2) + " 100";
    };
    const dodge = buttons[FACE_SLOTS.indexOf("dodge")];
    const hintEl = dodge?.querySelector<HTMLSpanElement>(".pf-effort-hint");
    let cost: {
      floor: number;
      ends: number;
      epoch: number;
      startEvent: number;
    } | null = null;
    const clearCost = () => {
      if (!dodge || !hintEl || !cost) return;
      hintEl.textContent = "";
      dodge.removeAttribute("aria-describedby");
      dodge.removeAttribute("data-needs-stamina");
      cost = null;
    };
    const refreshCost = () => {
      if (!cost) return;
      const latest = state.events.at(-1)?.id || 0;
      if (
        cost.epoch !== state.epoch ||
        state.tick >= cost.ends ||
        dodgeEffort(state)?.floor !== cost.floor ||
        (latest > cost.startEvent &&
          state.events.some(
            (e) =>
              e.id > cost!.startEvent &&
              (e.kind === "dodge" || e.kind === "glide-start"),
          ))
      )
        clearCost();
    };
    const noteAttempt = () => {
      if (!dodge || !hintEl) return;
      clearCost();
      const need = dodgeEffort(state);
      if (!need) return;
      cost = {
        floor: need.floor,
        ends: state.tick + 74,
        epoch: state.epoch,
        startEvent: state.events.at(-1)?.id || 0,
      };
      hintEl.textContent = need.text;
      dodge.setAttribute("aria-describedby", hintEl.id);
      dodge.dataset.needsStamina = String(need.floor);
    };
    const phase = () => {
      const land = state.journey?.region !== "sea",
        p = state.hero.phase;
      for (const b of buttons) {
        if (!b) continue;
        const on =
          !!b.dataset.commitPhase &&
          land &&
          b.dataset.commitPhase === p &&
          b.hasAttribute("data-held") &&
          b.getAttribute("aria-disabled") !== "true";
        if (on !== b.hasAttribute("data-commit")) {
          b.toggleAttribute("data-commit", on);
          b.setAttribute(
            "aria-label",
            (on ? b.dataset.commitLabel : b.dataset.baseLabel) || "",
          );
        }
      }
    };
    // On a slow renderer multiple real simulation steps can advance between
    // two R3F draws. While a *held* action can commit, read its phase without
    // waiting for a paint, and stop this small observer at release/blur/pause.
    let stopBatch: (() => void) | null = null,
      holdsCommit = false;
    const endWatch = () => {
      stopBatch?.();
      stopBatch = null;
    };
    const echo = () => {
      let awaiting = false;
      for (let i = 0; i < FACE_SLOTS.length; i++) {
        const b = buttons[i];
        if (!b) continue;
        const held =
          b.getAttribute("aria-disabled") !== "true" &&
          (port.isHeld?.(FACE_SLOTS[i]) ?? b.hasAttribute("data-pressed"));
        awaiting ||= held && !!b.dataset.commitPhase;
        if (held !== b.hasAttribute("data-held")) {
          if (held && FACE_SLOTS[i] === "dodge") noteAttempt();
          if (held) b.setAttribute("data-held", "1");
          else b.removeAttribute("data-held");
        }
      }
      phase();
      paintCharge();
      refreshCost();
      holdsCommit = awaiting;
      if ((holdsCommit || cost) && !stopBatch) {
        stopBatch = listenSimulationBatch(() => {
          if (port.modality === "pad") echo();
          else {
            phase();
            paintCharge();
            refreshCost();
            if (!holdsCommit && !cost) endWatch();
          }
        });
      }
      if (!holdsCommit && !cost) endWatch();
    };
    const ev = [
      "keydown",
      "keyup",
      "pointerdown",
      "pointerup",
      "pointercancel",
      "lostpointercapture",
      "blur",
    ] as const;
    for (const k of ev) window.addEventListener(k, echo);
    echo();
    let previous = "",
      wasPad = false;
    const off = listenFieldFrame(() => {
      refreshCost();
      const pad = port.modality === "pad",
        p = state.hero.phase + " " + state.journey?.region;
      if (pad || wasPad) echo();
      else if (p !== previous) phase();
      previous = p;
      wasPad = pad;
    });
    return () => {
      off();
      clearCost();
      endWatch();
      for (const k of ev) window.removeEventListener(k, echo);
    };
  }, [port, state, gates, chargeSource]);
  return (
    <div ref={ref} className="pf-faces" data-avoid={input === "touch" ? undefined : ""} aria-label="四个固定动作">
      {faces.map((f) => (
        <ActionFace key={f.id} face={f} input={input} slots={slots} />
      ))}
    </div>
  );
}
export function Stick({
  slots,
  mode,
  unlock,
  suspended = false,
}: {
  slots: PointerSlots;
  mode: string;
  unlock: () => void;
  suspended?: boolean;
}) {
  const reach = useRef<HTMLDivElement>(null),
    thumb = useRef<HTMLSpanElement>(null),
    ring = useRef<HTMLDivElement>(null),
    active = useRef<{ id: number; origin: Origin; diameter: number } | null>(null);
  const rest = () => {
    const held = active.current;
    active.current = null;
    if (held !== null && reach.current?.hasPointerCapture?.(held.id)) {
      try {
        reach.current.releasePointerCapture(held.id);
      } catch {
        // Ignore already-released capture when a modal takes over.
      }
    }
    if (thumb.current) thumb.current.style.transform = "";
    if (ring.current) {
      ring.current.style.transform = "";
      ring.current.removeAttribute("data-dragging");
    }
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (suspended || slots.isSuspended()) {
      rest();
      return;
    }
    const p = active.current;
    if (!p || !slots.wasStick(e.pointerId)) return;
    const v = thumbTravel({ x: e.clientX, y: e.clientY }, p.origin, p.diameter);
    slots.moveStick(e.pointerId, v.x, v.z);
    if (thumb.current)
      thumb.current.style.transform =
        "translate(" + v.px + "px," + v.py + "px)";
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (!slots.wasStick(e.pointerId)) return;
    slots.end(e.pointerId);
    rest();
  };
  useLayoutEffect(() => {
    const sync = (live: boolean) => {
      const nextSuspended = suspended || !live;
      slots.setSuspended(nextSuspended);
      if (nextSuspended) rest();
    };
    sync(hud.getState().panel === "playing");
    const offHud = hud.subscribe((state, prev) => {
      if ((state.panel === "playing") !== (prev.panel === "playing")) {
        sync(state.panel === "playing");
      }
    });
    return () => {
      offHud();
    };
  }, [suspended, slots]);
  useEffect(() => {
    const clean = () => {
      slots.clear();
      rest();
    };
    const offSuspend = slots.onSuspend(rest);
    window.addEventListener("resize", clean);
    window.addEventListener("blur", clean);
    return () => {
      offSuspend();
      window.removeEventListener("resize", clean);
      window.removeEventListener("blur", clean);
      clean();
    };
  }, [slots]);
  return (
    <div
      ref={reach}
      className="pf-thumb-reach"
      data-stick-area
      data-suspended={suspended ? "1" : undefined}
      role="group"
      aria-label={
        mode === "foot" ? "左手滑动移动，推满快跑" : "左手滑动控制航向"
      }
      onPointerDown={(e) => {
        const dial = ring.current;
        if (suspended || slots.isSuspended() || e.button !== 0 || !dial || !slots.startStick(e.pointerId)) return;
        e.preventDefault();
        unlock();
        const r = dial.getBoundingClientRect(),
          center = { x: r.left + r.width / 2, y: r.top + r.height / 2 },
          origin = thumbOrigin({ x: e.clientX, y: e.clientY }, center, r.width);
        active.current = { id: e.pointerId, origin, diameter: r.width };
        dial.setAttribute("data-dragging", "1");
        // Visual clamp only. A touch at a screen edge still starts at zero and
        // keeps its original finger origin, rather than accidentally steering.
        const margin = r.width / 2 + 2,
          inset = (n: number, lo: number, hi: number) =>
            Math.min(hi, Math.max(lo, n));
        const safe=e.currentTarget.closest(".q-left-thumb")?.getBoundingClientRect();
        const x = inset(origin.x, (safe?.left??0)+margin, (safe?.right??window.innerWidth)-margin),
          y = inset(origin.y, (safe?.top??0)+margin, (safe?.bottom??window.innerHeight)-margin);
        dial.style.transform =
          "translate(" + (x - center.x) + "px," + (y - center.y) + "px)";
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      <div data-joy data-avoid className="pf-stick" ref={ring}>
        <span className="pf-north">⌃</span>
        <span className="pf-thumb" ref={thumb} />
        <small>
          {mode === "boat"
            ? "掌舵 · 推满快航"
            : mode === "glide"
              ? "调整航向"
              : "移动 · 推满快跑"}
        </small>
      </div>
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
  id, label, input, paper, dismiss, launch, noticeTitle,
}: {
  id: string; label: string; input: Modality; paper?: string; dismiss?: ()=>void; launch?: boolean; noticeTitle?: string;
}) {
  const tap=useThumbTap(input), clause=(paper?.indexOf("，")??-1)+1;
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const root = el.closest(".pf-overlay");
    if (!root) return;
    const stage = root.parentElement, dialogue = root.querySelector<HTMLElement>(".ri-npc-talk");
    let b: ScreenBox[] = [], revision = -1, speaker = false;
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
      const current = fieldPaperRevision(root);
      const talking = !!dialogue && !dialogue.hidden && !dialogue.inert;
      if (now > next || !ww || revision !== current || talking !== speaker) {
        revision = current; speaker = talking; next = now + 125;
        const rr = root.getBoundingClientRect(),
          clip = el.getBoundingClientRect();
        ww = clip.width;
        hh = clip.height;
        const nearby = stage?.querySelectorAll('.lf-journal,[data-ripple-pickup][data-pickup-phase="hold"]') ?? [];
        b = [...root.querySelectorAll("[data-avoid]"), ...nearby, ...(talking ? [dialogue] : [])]
          .filter(a => a!==el && !a.hasAttribute("data-capacity-wait") && getComputedStyle(a).visibility !== "hidden")
          .map(e => box(e, rr.x, rr.y))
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
      if (paper) {
        el.style.setProperty("--trail-tip",Math.max(17,Math.min(ww-17,anchor.x-x+ww/2))+"px");
        el.dataset.tipSide=p.y-hh>=anchor.y ? "top" : "bottom";
      }
      if (k !== stamp) {
        el.style.left = x + "px";
        el.style.top = y + "px";
        stamp = k;
      }
    };
    const off = listenProjection(pos);
    return off;
  }, [id, label, input, paper, launch]);
  return (
    <div
      ref={ref}
      className={paper ? "pf-near pf-trail-sheet" : "pf-near"}
      data-context-id={id}
      data-maple-vine-notice={noticeTitle ? "" : undefined}
      data-cliff-launch-hint={launch ? "" : undefined}
      role="status"
      aria-live="polite"
      style={{ visibility: "hidden" }}
    >
      {paper ? <>
        <b className="pf-trail-name"><InteractionCrest glyph={noticeTitle ? "gather" : "bell"}/>{noticeTitle ?? WIND_SIGN.title}</b>
        <span className="pf-trail-copy">{clause ? <><span>{paper.slice(0,clause)}</span><wbr/><span>{paper.slice(clause)}</span></> : paper}</span>
        {!noticeTitle && <button type="button" aria-label="收起告示" {...tap(()=>dismiss?.())}>×</button>}
      </> : launch ? <><Icon name="glide"/><span>{cliffLaunchText(input)}</span></> : <>{input === "touch" ? (
        <span className="pf-near-hand" aria-hidden="true">
          <InteractionCrest glyph={interactionGlyph(id)}/>
        </span>
      ) : (
        <kbd>{cap("interact", input)}</kbd>
      )}
      <span>{label}</span></>}
    </div>
  );
}
