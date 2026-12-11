import {useEffect,useLayoutEffect,useRef,useState} from "react";
import type {Modality} from "./pointers";
import {useContactLayout} from "./use-contact-layout";

export type MediaQueryMatcher = (query: string) => { matches: boolean };

/** Desktop & hybrid laptops with a fine primary pointer (including narrow
 * 960×600 / 900×600 / 800×600 windows or touch-capable laptops) always default
 * to "keys". Never infer touch from innerWidth or maxTouchPoints alone. */
export function resolvePrimaryModality(
  mm: MediaQueryMatcher | undefined = typeof matchMedia === "function" ? matchMedia : undefined,
): "keys" | "touch" {
  if (typeof mm !== "function") return "keys";
  if (mm("(pointer: fine)").matches && mm("(hover: hover)").matches) return "keys";
  return mm("(pointer: coarse)").matches ? "touch" : "keys";
}

export function resolveDesiredModality(
  primaryModality: "keys" | "touch",
  sampled: Modality,
  lastPhysical: Modality | null,
): Modality {
  if (lastPhysical === "keys") return sampled === "pad" ? "pad" : "keys";
  if (sampled === "pad") return "pad";
  if (lastPhysical === "touch") return "touch";
  if (sampled === "touch") return "touch";
  return primaryModality;
}

export interface HybridModalityTarget {
  addEventListener(type: string, listener: (ev: any) => void, options?: boolean | AddEventListenerOptions): void;
  removeEventListener(type: string, listener: (ev: any) => void, options?: boolean | EventListenerOptions): void;
}

export function attachHybridModalityListeners(
  target: HybridModalityTarget,
  handlers: { onDesktop: () => void; onTouch: () => void },
): () => void {
  const onKeyDown = (e: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey">) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    handlers.onDesktop();
  };
  const onPointerDown = (e: Pick<PointerEvent, "pointerType">) => {
    if (e.pointerType === "touch" || e.pointerType === "pen") {
      handlers.onTouch();
    } else if (e.pointerType === "mouse") {
      handlers.onDesktop();
    }
  };
  const onTouchStart = () => {
    handlers.onTouch();
  };
  target.addEventListener("keydown", onKeyDown, true);
  target.addEventListener("pointerdown", onPointerDown, true);
  target.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
  return () => {
    target.removeEventListener("keydown", onKeyDown, true);
    target.removeEventListener("pointerdown", onPointerDown, true);
    target.removeEventListener("touchstart", onTouchStart, true);
  };
}

/** Real media boundaries start a new presentation surface, not a new game.
 * A hybrid's individual contact may still own its original deck until release,
 * while any keyboard press or fine mouse click immediately restores pure desktop keycaps. */
export function useDeviceInput(
  sampled: Modality,
  playing: boolean,
  cancelContacts: () => void,
  onDesktopInput?: () => void,
) {
  const [device, setDevice] = useState(() => ({
    primary: resolvePrimaryModality(),
    override: null as Modality | null,
    generation: 0,
  }));
  const known = useRef(device);
  const lastInput = useRef<Modality | null>(null);
  const cancel = useRef(cancelContacts);
  const notifyDesktop = useRef(onDesktopInput);
  const shown = useRef<Modality>(device.primary);
  const prevSampled = useRef<Modality>(sampled);

  if (sampled === "pad" && prevSampled.current !== "pad" && lastInput.current !== "pad") {
    lastInput.current = "pad";
  }
  prevSampled.current = sampled;

  const activeOverride = sampled === "pad" && device.override === "keys" && lastInput.current === "pad"
    ? "pad"
    : device.override ?? lastInput.current;
  const desired = resolveDesiredModality(device.primary, sampled, activeOverride);
  const input = useContactLayout(desired, playing, device.generation);

  useLayoutEffect(() => {
    cancel.current = cancelContacts;
    notifyDesktop.current = onDesktopInput;
    shown.current = input;
  }, [cancelContacts, onDesktopInput, input]);

  useLayoutEffect(() => {
    const coarseMedia = typeof matchMedia === "function" ? matchMedia("(pointer: coarse)") : null;
    const fineMedia = typeof matchMedia === "function" ? matchMedia("(pointer: fine)") : null;
    const hoverMedia = typeof matchMedia === "function" ? matchMedia("(hover: hover)") : null;
    let w = window.innerWidth, h = window.innerHeight;
    const sync = () => {
      const measured = resolvePrimaryModality(), previous = known.current;
      const resized = w !== window.innerWidth || h !== window.innerHeight;
      w = window.innerWidth;
      h = window.innerHeight;
      const changed = measured !== previous.primary;
      if (!changed && !(resized && shown.current === "touch")) return;
      const nextOverride = changed ? measured : previous.override;
      if (changed) lastInput.current = measured;
      // Stick already clears physical captures on resize. Cancel the game
      // intent first, so clearing a charged contact is not an attack release.
      cancel.current();
      known.current = {
        primary: measured,
        override: nextOverride,
        generation: previous.generation + 1,
      };
      setDevice(known.current);
    };
    coarseMedia?.addEventListener?.("change", sync);
    fineMedia?.addEventListener?.("change", sync);
    hoverMedia?.addEventListener?.("change", sync);
    window.addEventListener("resize", sync, true);
    return () => {
      coarseMedia?.removeEventListener?.("change", sync);
      fineMedia?.removeEventListener?.("change", sync);
      hoverMedia?.removeEventListener?.("change", sync);
      window.removeEventListener("resize", sync, true);
    };
  }, []);

  useEffect(() => {
    const commitDesktop = () => {
      notifyDesktop.current?.();
      lastInput.current = "keys";
      const prev = known.current;
      const leavingTouch = shown.current === "touch" || prev.override === "touch";
      if (!leavingTouch && prev.override === "keys") return;
      if (leavingTouch) cancel.current();
      known.current = {
        primary: prev.primary,
        override: "keys",
        generation: leavingTouch ? prev.generation + 1 : prev.generation,
      };
      setDevice(known.current);
    };
    const commitTouch = () => {
      lastInput.current = "touch";
      const prev = known.current;
      if (prev.override === "touch") return;
      known.current = {
        primary: prev.primary,
        override: "touch",
        generation: prev.generation,
      };
      setDevice(known.current);
    };
    return attachHybridModalityListeners(window, {
      onDesktop: commitDesktop,
      onTouch: commitTouch,
    });
  }, []);

  return { input, lastInput, contactGeneration: device.generation };
}
