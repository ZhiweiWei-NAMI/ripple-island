import { fitPaper, movePaper, paperHeight, paperWidth, titleCapacity, type PaperBox, type PaperOffset } from "./paper-capacity";

const staticPapers = ".pf-vitals,.pf-provision-shelf,.q-task,.pf-mini,.q-desktop .pf-tools,.q-touch .pf-pack-shortcut,.q-touch .pf-pause,.pf-walk,.pf-face,.pf-stick";
const elasticPapers = [".pf-foe", ".lf-journal", ".pf-note"] as const;
const titles = ".q-task-title-full,.q-task-title-brief";
const transients = '[data-ripple-pickup][data-pickup-phase="hold"]';
const interested = [staticPapers, ...elasticPapers, titles, transients].join(",");
const geometry = new WeakMap<Element, number>();
export const fieldPaperRevision = (overlay: Element | null) => overlay ? geometry.get(overlay) ?? 0 : 0;
const visibleBox = (r: PaperBox) => paperWidth(r) > 1 && paperHeight(r) > 1;
const origin = { x: 0, y: 0 };

/** Invalidate at intrinsic-size/structural changes only, using the browser's
 * prepaint ResizeObserver. No simulation subscriptions, frame polling or
 * React renders. Changes below only move noninteractive paper boxes; top
 * rails and modal controls size themselves in normal CSS flow. */
export function watchFieldCapacity(overlay: HTMLElement) {
  const stage = overlay.parentElement;
  const guide = overlay.querySelector<HTMLElement>(".q-field-safe");
  if (!stage || !guide) return () => {};
  const offsets = new WeakMap<HTMLElement, PaperOffset>();
  const watched = new Set<Element>();
  let frame = 0, done = false, last = "", compactKey = "";
  const resize = new ResizeObserver(read);
  function schedule() {
    if (done || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; read(); });
  }
  function read() {
    if (done || !overlay.isConnected) return;
    const blocks = Array.from(overlay.querySelectorAll<HTMLElement>(staticPapers));
    // Landfall lives beside (not inside) the game overlay.
    const moving = elasticPapers.flatMap(sel => Array.from(stage!.querySelectorAll<HTMLElement>(sel)));
    const labels = Array.from(overlay.querySelectorAll<HTMLElement>(titles));
    const rewards = Array.from(stage!.querySelectorAll<HTMLElement>(transients));
    const keep = new Set<Element>([overlay, guide!, ...blocks, ...moving, ...labels, ...rewards]);
    for (const el of watched) if (!keep.has(el)) { resize.unobserve(el); watched.delete(el); }
    for (const el of keep) if (!watched.has(el)) { resize.observe(el); watched.add(el); }

    const safe = guide!.getBoundingClientRect();
    const reserved: PaperBox[] = blocks.map(el => el.getBoundingClientRect()).filter(visibleBox);
    const task = overlay.querySelector<HTMLElement>(".q-task");
    const encounter = moving.find(el => el.matches(".pf-foe"));
    const key = encounter && task ? [overlay.dataset.frontend, safe.width, safe.height, task.dataset.taskId].join(":") : "";
    const compact = key !== "" && compactKey === key;
    if (task?.hasAttribute("data-capacity-pocket") && !compact) {
      task.removeAttribute("data-capacity-pocket"); schedule(); return;
    }
    const plans = moving.map(el => {
      const b = el.getBoundingClientRect(), from = offsets.get(el) ?? origin;
      if (!visibleBox(b)) return { el, next: null };
      const base = movePaper(b, -from.x, -from.y);
      const near = el.matches(".pf-note");
      const next = fitPaper(base, safe, reserved, 5, near);
      if (next) reserved.push(movePaper(base, next.x, next.y));
      return { el, next };
    });
    const measured = labels.filter(n => n.classList.contains("q-task-title-full")).map(full => {
      const brief = full.nextElementSibling as HTMLElement | null;
      if (!brief || !full.offsetHeight) return null; // compact puzzle/boss owns its label
      return { slot: full.parentElement!,
        next: titleCapacity(full.offsetHeight, brief.offsetHeight, Number.parseFloat(getComputedStyle(full).lineHeight)) };
    });

    const blockedEncounter = !!encounter && plans.some(p => p.el === encounter && !p.next);
    if (blockedEncounter && task && key && !compact) {
      // A health/resilience readout is never a disposable notice. Yield the
      // task's full card to its two real buttons, then allocate the gained space.
      compactKey = key; task.setAttribute("data-capacity-pocket", ""); schedule(); return;
    }
    const rectKeys = (r: PaperBox) => [r.left, r.top, r.right, r.bottom].map(k => Math.round(k*4)/4);
    const stamp = JSON.stringify([rectKeys(safe), ...reserved.map(rectKeys),
      ...rewards.filter(el => !el.hasAttribute("data-capacity-wait")).map(el => rectKeys(el.getBoundingClientRect()))]);
    if (stamp !== last) { last = stamp; geometry.set(overlay, fieldPaperRevision(overlay) + 1); }
    for (const { el, next } of plans) {
      // Supported layouts have a real encounter pocket; if the browser offers
      // an extremely small impossible viewport, retain the safety information
      // rather than falsely report a successful placement by hiding boss HP.
      const drop = !next && !el.matches(".pf-foe");
      if (el.hasAttribute("data-paper-deferred") !== drop) el.toggleAttribute("data-paper-deferred", drop);
      if (el.matches(".pf-foe")) el.toggleAttribute("data-capacity-constrained", !next);
      if (!next) continue;
      const old = offsets.get(el);
      if (old?.x === next.x && old?.y === next.y) continue;
      offsets.set(el, next);
      el.style.setProperty("--q-paper-position", next.x + "px " + next.y + "px");
    }
    for (const r of measured) if (r && r.slot.dataset.titleCapacity !== r.next)
      r.slot.dataset.titleCapacity = r.next;
  }
  const hasPaper = (n: Node) => n instanceof Element && (n.matches(interested) || !!n.querySelector(interested));
  const changes = new MutationObserver(records => {
    if (records.some(r => r.type === "attributes" || [...r.addedNodes, ...r.removedNodes].some(hasPaper))) schedule();
  });
  changes.observe(stage, { subtree: true, childList: true, attributes: true,
    attributeFilter: ["data-input", "data-task-id", "data-player-compact", "data-chime-pocket", "data-active-boss", "data-dock-receipt", "data-pickup-phase", "data-capacity-wait"] });
  schedule();
  return () => { done = true; changes.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); };
}
