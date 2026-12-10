// The visible outer rim remains a one-hand direction shortcut. A finger landing
// on the cap, or elsewhere in the left thumb reach, instead centres its own pad.
export type Origin = { x: number; y: number };
export const padDistance = (a: Origin, b: Origin) =>
  Math.hypot(a.x - b.x, a.y - b.y);
export function thumbOrigin(touch: Origin, center: Origin, diameter: number) {
  const distance = padDistance(touch, center);
  return distance > diameter * 0.22 && distance <= diameter * 0.5
    ? { ...center }
    : { ...touch };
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
