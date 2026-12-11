// The visible outer rim remains a one-hand direction shortcut. A finger landing
// on the cap, or elsewhere in the left thumb reach, instead centres its own pad.
export type Origin = { x: number; y: number };
export type SafeBounds = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};
export type DynamicStickAnchor = {
  origin: Origin;
  visualCenter: Origin;
  offset: Origin;
};

export const LEFT_HALF_RATIO = 0.5;
export const HUD_INTERACTIVE_SELECTOR =
  'button, a, input, select, textarea, [role="button"], .q-field-left, .q-task, .pf-vitals, .pf-provision-shelf, .pf-tools, .pf-pause, .pf-pack-shortcut, .pf-mini, .pf-near, .ri-npc-talk, .ri-npc-ready';

export const padDistance = (a: Origin, b: Origin) =>
  Math.hypot(a.x - b.x, a.y - b.y);

export function isLeftHalfTouch(touch: Origin, bounds: SafeBounds): boolean {
  const width = bounds.right - bounds.left;
  if (width <= 0 || bounds.bottom <= bounds.top) return false;
  const splitX = bounds.left + width * LEFT_HALF_RATIO;
  return (
    touch.x >= bounds.left &&
    touch.x <= splitX &&
    touch.y >= bounds.top &&
    touch.y <= bounds.bottom
  );
}

export function isInteractiveHudTarget(
  target: EventTarget | { closest?: (selector: string) => unknown } | null | undefined,
): boolean {
  if (!target || typeof target !== "object") return false;
  const candidate = target as { closest?: (selector: string) => unknown };
  if (typeof candidate.closest !== "function") return false;
  return candidate.closest(HUD_INTERACTIVE_SELECTOR) !== null;
}

export function clampStickVisualCenter(
  origin: Origin,
  diameter: number,
  bounds: SafeBounds,
  padding = 2,
): Origin {
  const margin = Math.max(0, diameter / 2 + padding);
  const clampAxis = (value: number, lo: number, hi: number) =>
    lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, value));
  return {
    x: clampAxis(origin.x, bounds.left + margin, bounds.right - margin),
    y: clampAxis(origin.y, bounds.top + margin, bounds.bottom - margin),
  };
}

export function thumbOrigin(touch: Origin, center: Origin, diameter: number) {
  const distance = padDistance(touch, center);
  return distance > diameter * 0.22 && distance <= diameter * 0.5
    ? { ...center }
    : { ...touch };
}

export function resolveDynamicStickAnchor(
  touch: Origin,
  restCenter: Origin,
  diameter: number,
  bounds: SafeBounds,
  target?: EventTarget | { closest?: (selector: string) => unknown } | null,
): DynamicStickAnchor | null {
  if (isInteractiveHudTarget(target)) return null;
  if (!isLeftHalfTouch(touch, bounds)) return null;
  const origin = thumbOrigin(touch, restCenter, diameter);
  const visualCenter = clampStickVisualCenter(origin, diameter, bounds);
  return {
    origin,
    visualCenter,
    offset: {
      x: visualCenter.x - restCenter.x,
      y: visualCenter.y - restCenter.y,
    },
  };
}

export function thumbTravel(touch: Origin, origin: Origin, diameter: number) {
  const dx = touch.x - origin.x,
    dy = touch.y - origin.y,
    mag = Math.hypot(dx, dy),
    radius = Math.max(1, diameter * 0.33),
    dead = Math.min(5, radius * 0.18),
    force = Math.min(1, Math.max(0, (mag - dead) / (radius - dead))),
    x = mag ? (dx / mag) * force : 0,
    z = mag ? (dy / mag) * force : 0;
  return { x, z, px: x * radius, py: z * radius };
}
