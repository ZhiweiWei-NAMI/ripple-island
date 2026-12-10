import { WORLD, type CombatCue, type V2 } from "./contract.ts";

/** True squared distance from a body centre to the finite authored sector.
 * Outside either side, the nearest point is on that radius segment, not on
 * two independently expanded caps. At the far corner both offsets count. */
export function sweepFootprintDistanceSquared(
  c:Pick<CombatCue,"origin"|"radius"|"yaw"|"halfAngle">, p:V2,
){
  const x=p.x-c.origin.x,z=p.z-c.origin.z,d=Math.hypot(x,z);
  const theta=Math.atan2(x,z)-c.yaw;
  const turn=Math.atan2(Math.sin(theta),Math.cos(theta));
  if(Math.abs(turn)<=c.halfAngle)return Math.max(0,d-c.radius)**2;
  const edge=c.yaw+Math.sign(turn)*c.halfAngle;
  const u=Math.sin(edge),v=Math.cos(edge);
  const ell=Math.max(0,Math.min(c.radius,x*u+z*v));
  return (x-u*ell)**2+(z-v*ell)**2;
}

/** A guard only: callers keep their authored timing, contact ray and hit rules. */
export function heroTouchesSweepFootprint(c:CombatCue,p:V2) {
  return sweepFootprintDistanceSquared(c,p)<=WORLD.metrics.heroRadius**2+1e-10;
}
