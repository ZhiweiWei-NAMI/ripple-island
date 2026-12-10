import { useEffect, useRef } from "react";
import harbor from "./opening-art/harbor-dawn.webp?inline";
import "./opening-cover.css";

type Cover = {
  ready: boolean;
  label: string;
  stopover?: { island: string; room: string; seals: number; total: number };
  depart: () => void;
  guide: () => void;
};

/** The title is a one-paint illustration; all copy and controls are still DOM.
 * The existing journey loader and pause/guide/prefs own their own state. */
export function OpeningCover({ ready, label, stopover, depart, guide }: Cover) {
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = play.current;
    if (!ready || !button) return;
    // Some touch browsers defer :active until click. Track only the paper
    // impression; the native button still owns activation and navigation.
    let contact: number | null = null;
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    const clear = () => {
      contact = null;
      delete button.dataset.facePressed;
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId === contact) clear();
    };
    button.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || event.button !== 0 ||
          (event.pointerType !== "touch" && event.pointerType !== "pen")) return;
      contact = event.pointerId;
      button.dataset.facePressed = "";
    }, options);
    window.addEventListener("pointerup", end, options);
    window.addEventListener("pointercancel", end, options);
    window.addEventListener("blur", clear, options);
    button.addEventListener("blur", clear, options);
    return () => { listeners.abort(); clear(); };
  }, [ready]);
  return <>
    <img className="ripple-launch-scene" alt="" aria-hidden="true"
      src={harbor} width="1344" height="896" draggable={false}
      decoding="async" fetchPriority="high" />
    <div className="ripple-launch-paper" aria-hidden="true" />
    <div className="ripple-launch-copy">
      <div className="ripple-launch-kicker">
        <svg viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path d="M7 13c.5-3 3.3-5 7-5s6.5 2 7 5M14 4v2M5.6 7.5l1.7 1.3m15.1-1.3-1.7 1.3M2.5 15c2.8-1.8 5.9-1.8 8.7 0s5.9 1.8 8.7 0 4.2-1.8 5.6-1.4M4 20c2.7-1.4 5.3-1.4 8 0s5.3 1.4 8 0 3.3-1.1 4.1-1.1" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round"/>
        </svg>
        <span>晨光启航</span>
      </div>
      <h1 id="pf-menu-title">涟漪群岛</h1>
      <p className="ripple-launch-english" aria-hidden="true">Ripple Islands</p>
      {stopover ? <div className="ripple-launch-notes" data-opening-journey>
        <p className="ripple-launch-current">{stopover.island} · {stopover.room}</p>
        <p>已收集 {stopover.seals}/{stopover.total} 枚外岛钥印</p>
      </div> : <div className="ripple-launch-notes">
        <p>去晨苔码头，和阿壳打个招呼。</p>
      </div>}
      <div className="ripple-launch-actions">
        <button ref={play} type="button" className="ripple-launch-play" disabled={!ready}
          data-opening-action="depart" onClick={depart}>
          {label} <span>↗</span>
        </button>
        <button type="button" className="ripple-launch-guide"
          data-opening-action="guide" onClick={guide}>查看操作</button>
      </div>
      <p className="ripple-launch-status" data-art-locked>五印后可更换素材 <span>{stopover?.seals ?? 0}/{stopover?.total ?? 5}</span></p>
    </div>
  </>;
}
