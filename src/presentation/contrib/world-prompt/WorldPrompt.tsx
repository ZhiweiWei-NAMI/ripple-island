import { useLayoutEffect, useRef } from 'react';
import { keycap, padcap } from '../../bindings';
import { touchVerb } from '../../course';
import { InteractionCrest, interactionGlyph } from '../../interaction-crest';
import type { Modality } from '../../pointers';
import {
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

function defaultTouchVerbForContext(id: string): string {
  switch (id) {
    case 'trade':
      return '交谈';
    case 'resource':
      return '采集';
    case 'dock':
      return '登船';
    case 'chest':
      return '开启';
    case 'rest':
      return '歇脚';
    case 'puzzle-1':
    case 'puzzle-2':
    case 'puzzle-3':
      return '敲钟';
    case 'lighthouse':
      return '点亮';
    default:
      return id.startsWith('dock-in:') ? '靠岸' : '互动';
  }
}

export function resolveWorldPromptVerb(id: string, verb: string, input: Modality): string {
  if (input !== 'touch') return verb;
  const stripped = verb
    .replace(/(?:轻按|短按|点按|长按|按住|按)\s*\[?\s*(?:Space|Esc|Shift|[JKLEBMIRQH])\s*\]?\s*键?\s*/gi, '')
    .replace(/\[\s*(?:Space|Esc|Shift|[JKLEBMIRQH])\s*\]\s*/gi, '')
    .trim();
  if (!stripped || stripped === '交互' || stripped === '互动') {
    return defaultTouchVerbForContext(id);
  }
  return touchVerb(stripped);
}

function measureBox(el: Element, ox: number, oy: number): ScreenBox | null {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0
    ? { left: r.left - ox, right: r.right - ox, top: r.top - oy, bottom: r.bottom - oy }
    : null;
}

export function WorldPrompt({ id, verb, detail, input }: WorldPromptProps) {
  const ref = useRef<HTMLDivElement>(null);
  const touch = input === 'touch';
  const glyph = input === 'pad' ? padcap('interact') : keycap('interact');
  const displayVerb = resolveWorldPromptVerb(id, verb, input);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const container = el.closest('.pf-overlay') ?? el.parentElement;
    if (!container) return;

    let cachedAvoid: ScreenBox[] = [];
    let nextScan = 0;
    let w = 0;
    let h = 0;
    let prevCoord = '';

    const applyProjection = (proj: SurfaceProjection) => {
      const anchor = proj.target;
      if (!anchor || anchor.id !== id || !displayVerb) {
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
        cachedAvoid = Array.from(container.querySelectorAll('[data-avoid]'))
          .filter((node) => node !== el && getComputedStyle(node).visibility !== 'hidden')
          .map((node) => measureBox(node, rootRect.left, rootRect.top))
          .filter((b): b is ScreenBox => b !== null);
      }

      const placed = placeLabel(anchor, w, h, proj, [proj.hero, ...proj.warnings, ...cachedAvoid]);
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
  }, [id, displayVerb, detail, input]);

  return (
    <div
      ref={ref}
      className={'ri-u07-prompt' + (touch ? ' is-touch' : '')}
      data-context-id={id}
      role="status"
      aria-live="polite"
      style={{ visibility: 'hidden' }}
    >
      {touch ? (
        <span className="ri-u07-crest" aria-hidden="true">
          <InteractionCrest glyph={interactionGlyph(id)} />
        </span>
      ) : (
        <kbd className="ri-u07-key">{glyph}</kbd>
      )}
      <span className="ri-u07-text">
        <b>{displayVerb}</b>
        {detail && <small>{detail}</small>}
      </span>
    </div>
  );
}
