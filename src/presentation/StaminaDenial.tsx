import { useLayoutEffect, useState } from "react";
import type { GameState } from "../game/contract";
import { listenSimulationBatch } from "../game/scheduler";
import { createStaminaDenialWindow } from "./stamina-denial";
import "./stamina-denial.css";

/** This stays outside the mouse/touch presentation swap, so the first true
 * refusal after switching input mode is still visible on the same SP row. */
export function StaminaDenial({ state }: { state: GameState }) {
  const [id, setId] = useState<number | null>(null);
  useLayoutEffect(() => {
    const window = createStaminaDenialWindow(state);
    let shown: number | null = null;
    setId(null);
    const publish = (next: number | null) => {
      if (shown !== next) { shown = next; setId(next); }
    };
    const visibility = () => {
      if (document.hidden) publish(window.silence());
    };
    const stop = listenSimulationBatch(() => {
      if (document.hidden) { visibility(); return; }
      publish(window.sample()?.id ?? null);
    });
    document.addEventListener("visibilitychange", visibility);
    return () => { stop(); document.removeEventListener("visibilitychange", visibility); };
  }, [state]);
  return <span className="pf-stamina-denial" role="status" aria-live="polite"
    aria-atomic="true" data-stamina-denial={id ?? undefined}>
    {id !== null ? "体力不足，本次未闪避" : ""}
  </span>;
}
