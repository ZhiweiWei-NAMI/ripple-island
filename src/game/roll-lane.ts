import type { V2, RollLane } from "./contract.ts";
import { WORLD, FIELD } from "./contract.ts";
import { floorLegal } from "./physics.ts";
export const ROLL = { r: 0.65, speed: 5.15, ticks: 30, stun: 57 } as const;
export const along = (a: V2, b: V2, p: V2) => {
  const x = b.x - a.x,
    z = b.z - a.z,
    k = Math.max(
      0,
      Math.min(1, ((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1)),
    );
  return { x: a.x + x * k, z: a.z + z * k };
};
/** The footprint, not the animation's generic cone: ray of the moving body stops
 * at first real named cylinder, the shoreline, or west-safe apron. */
type Covers = ReadonlyArray<(typeof WORLD.arena.covers)[number]>;
export function previewRoll(
  from: V2,
  yaw: number,
  covers: Covers = WORLD.arena.covers,
): RollLane {
  const ux = Math.sin(yaw),
    uz = Math.cos(yaw),
    r = ROLL.r,
    max = (ROLL.speed * ROLL.ticks) / 60;
  let distance = max,
    near: RollLane["near"];
  const at = (d: number) => ({ x: from.x + d * ux, z: from.z + d * uz });
  for (const o of covers) {
    const x = o.x - from.x,
      z = o.z - from.z,
      pr = x * ux + z * uz,
      side = x * uz - z * ux,
      R = o.r + r + 0.008;
    if (pr <= 0 || Math.abs(side) >= R) continue;
    const t = Math.max(0, pr - Math.sqrt(Math.max(0, R * R - side * side)));
    if (t > distance) continue;
    distance = t;
    const p = at(t),
      m = Math.hypot(p.x - o.x, p.z - o.z) || 1,
      nx = (p.x - o.x) / m,
      nz = (p.z - o.z) / m;
    near = { id: o.id, x: o.x + o.r * nx, z: o.z + o.r * nz, nx, nz };
  }
  const legal = (p: V2) =>
    p.x > FIELD.arenaSafeX + 0.7 && floorLegal("arena", p, r);
  for (let k = 0; k <= distance; k += 0.04) {
    if (legal(at(k))) continue;
    let lo = Math.max(0, k - 0.04),
      hi = k;
    for (let i = 0; i < 7; i++) {
      const m = (lo + hi) / 2;
      if (legal(at(m))) lo = m;
      else hi = m;
    }
    distance = lo;
    near = undefined;
    break;
  }
  if (!legal(at(distance))) {
    let lo = Math.max(0, distance - 0.05),
      hi = distance;
    for (let i = 0; i < 7; i++) {
      const m = (lo + hi) / 2;
      if (legal(at(m))) lo = m;
      else hi = m;
    }
    distance = lo;
    near = undefined;
  }
  return {
    from: { x: from.x, z: from.z },
    to: at(distance),
    actor: { x: from.x, z: from.z },
    halfWidth: r,
    near,
  };
}
export function touchesRollingBody(
  from: V2,
  to: V2,
  p: V2,
  covers: Covers = WORLD.arena.covers,
) {
  const q = along(from, to, p);
  if (
    Math.hypot(p.x - q.x, p.z - q.z) >
    ROLL.r + WORLD.metrics.heroRadius + 0.018
  )
    return false;
  return !covers.some((o) => {
    const n = along(q, p, o);
    return Math.hypot(n.x - o.x, n.z - o.z) < o.r - 0.012;
  });
}
