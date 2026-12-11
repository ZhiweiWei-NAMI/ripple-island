import { useLayoutEffect, useState } from "react";
import type { Feedback, GameState } from "../game/contract";
import { listenSimulationBatch } from "../game/scheduler";
import { createStaminaDenialWindow, staminaDenialText } from "./stamina-denial";
import "./stamina-denial.css";

/** This stays outside the mouse/touch presentation swap, so the first true
 * refusal after switching input mode is still visible on the same SP row. */
export function StaminaDenial({ state }: { state: GameState }) {
  const [denial, setDenial] = useState<{ id: number; kind: Feedback["kind"] } | null>(null);
  useLayoutEffect(() => {
    const window = createStaminaDenialWindow(state);
    let shown: number | null = null;
    setDenial(null);
    const publish = (next: ReturnType<typeof window.sample>) => {
      const nextId = next?.id ?? null;
      if (shown !== nextId) {
        shown = nextId;
        setDenial(next ? { id: next.id, kind: next.kind } : null);
      }
    };
    const visibility = () => {
      if (document.hidden) publish(window.silence());
    };
    const stop = listenSimulationBatch(() => {
      if (document.hidden) { visibility(); return; }
      publish(window.sample());
    });
    document.addEventListener("visibilitychange", visibility);
    return () => { stop(); document.removeEventListener("visibilitychange", visibility); };
  }, [state]);
  return <span className="pf-stamina-denial" role="status" aria-live="polite"
    aria-atomic="true" data-stamina-denial={denial?.id ?? undefined}>
    {denial ? staminaDenialText(denial.kind) : ""}
  </span>;
}
