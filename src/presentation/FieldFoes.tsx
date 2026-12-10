import { useMemo, useSyncExternalStore } from "react";
import { listenFieldFrame } from "./projection";
import { fieldFoePaintStore } from "./field-foes";
import type { PresentationMachine } from "./models";

/** Only this small readout subscribes; no second timer, full-HUD reset or
 * guessed damage. React removes the subscription with the combat overlay. */
export function FieldOpponents({ machine, soloPhase }: {
  machine: PresentationMachine;
  soloPhase: string;
}) {
  const frames = useMemo(() => fieldFoePaintStore(() => machine.game.state, listenFieldFrame), [machine]);
  const v = useSyncExternalStore(frames.subscribe, frames.read, frames.read);
  if (!v) return null;
  return <aside className="pf-foe" data-avoid aria-label="练习对手状态">
    <strong>{v.room}</strong>
    <span>{v.total > 1 ? `尚有 ${v.alive} 位` : soloPhase || "守卫"} · {v.hp}/{v.max}</span>
  </aside>;
}
