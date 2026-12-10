import { WORLD, type V2 } from "./contract.ts";
import { walkable } from "../islands/world.ts";
import type { IslandId } from "../islands/contract.ts";

/** Grounded, straight hand-off: the character's *whole* walking footprint must
 * fit from these feet to the plant. Reuse the live coast, prop feet and gate
 * flags. A mid-point with half an interval of spare clearance certifies the
 * entire interval; refine near corners rather than stepping over thin gaps. */
export function forageWalkway(island:IslandId,from:V2,to:V2,flags:readonly string[]):boolean {
  const r=WORLD.metrics.heroRadius, dx=to.x-from.x, dz=to.z-from.z, length=Math.hypot(dx,dz);
  if (!Number.isFinite(length) || !walkable(island,from,r,flags) || !walkable(island,to,r,flags)) return false;
  function clear(t:number,half:number):boolean {
    const p={x:from.x+dx*t,z:from.z+dz*t}, spare=length*half;
    if(walkable(island,p,r+spare,flags)) return true;
    // An unresolved near-tangent is not permission to reach around an obstacle.
    if(spare<=.001 || !walkable(island,p,r,flags)) return false;
    const h=half*.5;
    return clear(t-h,h) && clear(t+h,h);
  }
  return clear(.5,.5);
}
