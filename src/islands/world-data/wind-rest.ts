import type {V2} from '../../game/contract.ts';

/** Tuck the local seat to the shoulder of the path. Its E pin is on the dry
 * front, beyond the solid plank's lip by one standing capsule. */
export const WIND_REST={
  frontShift:1.045, benchZ:-.515, halfWidth:.50, edgeFront:.155, edgeBack:.198,
  top:.285, hipsBack:.423, seatAge:34, standTicks:16, duration:84, nodTicks:28,
  crabX:1.19, crabZ:-.205,
} as const;

export function windBenchBlocks(site:V2,p:V2,radius:number){
  const ext=WIND_REST,z=p.z-site.z-ext.benchZ;
  return Math.hypot(Math.max(0,Math.abs(p.x-site.x)-ext.halfWidth),
    Math.max(0,z-ext.edgeFront,-ext.edgeBack-z))<Math.max(.001,radius);
}
export function overWindSeat(site:V2,x:number,z:number){
  const ext=WIND_REST;
  return Math.abs(x-site.x)<=ext.halfWidth-.005&&Math.abs(z-site.z-ext.benchZ)<=ext.edgeFront;
}
