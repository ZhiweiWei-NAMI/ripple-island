import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import { hud, type HUD } from "../game/ui-store";
import "./camp-veil.css";

const selectCampVeil = ({ campFade, campLabel }: HUD) => ({ campFade, campLabel });

export function CampVeil() {
  const { campFade, campLabel } = useStore(hud, useShallow(selectCampVeil));
  if (campFade <= 0.001) return null;
  return (
    <div
      className="pf-camp-veil"
      data-camp-fade={campFade.toFixed(3)}
      style={{ opacity: campFade }}
      aria-hidden="true"
    >
      {campFade > 0.45 && campLabel && (
        <span className="pf-camp-veil-note">返回 {campLabel}…</span>
      )}
    </div>
  );
}
