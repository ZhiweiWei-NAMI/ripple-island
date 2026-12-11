import { useLayoutEffect, useRef } from 'react';
import { keycap, padcap } from '../../bindings';
import type { Modality } from '../../pointers';
import {
  BOTTOM_BAR_CLEARANCE_PX,
  WORLD_PROMPT_TAIL_PX,
  isBottomDeckElement,
  listenProjection,
  placeLabel,
  type ScreenBox,
  type SurfaceProjection,
} from '../../projection';
import './world-prompt.css';

export interface WorldPromptProps {
  id: string;
  verb: string;
  detail?: string;
  input: Modality;
}

function measureBox(el: Element, ox: number, oy: number): ScreenBox | null {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0
    ? { left: r.left - ox, right: r.right - ox, top: r.top - oy, bottom: r.bottom - oy }
    : null;
}

export function WorldPrompt({ id, verb, detail, input }: WorldPromptProps) {
  const ref = useRef<HTMLDivElement>(null);
  const glyph = input === 'touch' ? '点右侧互动' : input === 'pad' ? padcap('interact') : keycap('interact');

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const container = el.closest('.pf-overlay') ?? el.parentElement;
    if (!container) return;

    let cachedAvoid: ScreenBox[] = [];
    let cachedBottomBars: ScreenBox[] = [];
    let nextScan = 0;
    let w = 0;
    let h = 0;
    let prevCoord = '';

    const applyProjection = (proj: SurfaceProjection) => {
      const anchor = proj.target;
      if (!anchor || anchor.id !== id || !verb) {
        el.style.visibility = 'hidden';
        return;
      }
      const now = performance.now();
      if (now >= nextScan || !w || !h) {
        nextScan = now + 120;
        const rootRect = container.getBoundingClientRect();
        const selfRect = el.getBoundingClientRect();
        w = Math.max(88, selfRect.width);
        h = Math.max(30, selfRect.height);
        const nodes = Array.from(container.querySelectorAll('[data-avoid]')).filter(
          (node) => node !== el && getComputedStyle(node).visibility !== 'hidden',
        );
        cachedAvoid = [];
        cachedBottomBars = [];
        for (const node of nodes) {
          const measured = measureBox(node, rootRect.left, rootRect.top);
          if (!measured) continue;
          cachedAvoid.push(measured);
          if (isBottomDeckElement(node)) cachedBottomBars.push(measured);
        }
      }

      const placed = placeLabel(
        anchor,
        w,
        h,
        proj,
        [proj.hero, ...proj.warnings, ...cachedAvoid],
        6,
        {
          bottomBars: cachedBottomBars,
          bottomClearance: BOTTOM_BAR_CLEARANCE_PX,
          tailAllowance: WORLD_PROMPT_TAIL_PX,
        },
      );
      if (!placed) {
        el.style.visibility = 'hidden';
        return;
      }
      el.style.visibility = 'visible';
      const px = Math.round(placed.x);
      const py = Math.round(placed.y);
      const stamp = `${px},${py}`;
      if (stamp !== prevCoord) {
        el.style.left = `${px}px`;
        el.style.top = `${py}px`;
        prevCoord = stamp;
      }
    };

    return listenProjection(applyProjection);
  }, [id, verb, detail, input]);

  return (
    <div
      ref={ref}
      className="ri-u07-prompt"
      data-context-id={id}
      role="status"
      aria-live="polite"
      style={{ visibility: 'hidden' }}
    >
      <kbd className="ri-u07-key">{glyph}</kbd>
      <span className="ri-u07-text">
        <b>{verb}</b>
        {detail && <small>{detail}</small>}
      </span>
    </div>
  );
}
