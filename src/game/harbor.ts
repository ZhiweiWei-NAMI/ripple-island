import { ARCHIPELAGO, mooringEye, siteOf } from "../islands/world.ts";
import { quayLayout } from "../islands/harbour-planks.ts";
import type { IslandId } from "../islands/contract.ts";
import type { V2 } from "./contract.ts";
import type { Mooring } from "./campaign-types.ts";
/** A released helm can catch a line only inside the existing true berth.
 * Holding course through any port remains free. No heading or position snap. */
export const BERTH_RADIUS = 1.79;
export const DOCK_BOARDING_REACH = 2.2;
export const DOCK_NO_PROMPT_DISTANCE = 2.6;
const PORT_STOP = .20, SIDE=.32*.89, BOW=.38*.89;
/** Gate land-side dock boarding prompt to <= 2.2m on the wooden pier itself,
 * suppressing misfires when > 2.6m away, off-pier on road soil, or walking/facing inland. */
export function dockBoardingReady(
  id: IslandId,
  hero: V2 & { yaw?: number; vx?: number; vz?: number; speed?: number },
): boolean {
  const island = ARCHIPELAGO[id];
  const dockSite = siteOf(id, "dock");
  const pier = island.routes.find((r) => r.kind === "pier");
  if (!dockSite || !pier) return false;
  const d = Math.hypot(hero.x - dockSite.x, hero.z - dockSite.z);
  if (d > DOCK_BOARDING_REACH) return false;
  const q = quayLayout(pier.points[0], pier.points[1]);
  const dx = hero.x - q.a.x,
    dz = hero.z - q.a.z;
  const t = dx * q.ux + dz * q.uz;
  const s = dx * q.uz - dz * q.ux;
  if (t < -q.depth * 0.5 || t > q.len + q.depth * 0.65 || Math.abs(s) > q.width * 0.5 + 0.06) {
    return false;
  }
  const vx = hero.vx ?? 0,
    vz = hero.vz ?? 0,
    spd = hero.speed ?? Math.hypot(vx, vz);
  if (spd > 0.08) {
    const vLen = Math.hypot(vx, vz) || spd;
    const velDot = (vx * q.ux + vz * q.uz) / vLen;
    if (velDot < -0.15) return false;
  }
  if (d > 0.20 && typeof hero.yaw === "number") {
    const fx = Math.sin(hero.yaw),
      fz = Math.cos(hero.yaw);
    const facingDot = fx * q.ux + fz * q.uz;
    if (facingDot < -0.25) return false;
  }
  return true;
}
export function boatCleat(p:V2,yaw:number,side:-1|1):V2{
  const a=SIDE*side,co=Math.cos(yaw),si=Math.sin(yaw);
  return {x:p.x+a*co+BOW*si,z:p.z-a*si+BOW*co};
}
export function grabMooring(id:IslandId,p:V2,yaw:number):Mooring {
  let best: Mooring | null = null, shortest=Infinity;
  const co=Math.cos(yaw),si=Math.sin(yaw);
  for (const post of [-1,1] as const) {
    const anchor=mooringEye(id,post);
    for (const side of [-1,1] as const){
      const cleat=boatCleat(p,yaw,side),length=Math.hypot(cleat.x-anchor.x,cleat.z-anchor.z);
      // Lay the line back onto a nearby trailing post when passing sideways;
      // a line to a nearly-equidistant post up ahead cannot arrest the hull.
      const trails=(anchor.x-cleat.x)*si+(anchor.z-cleat.z)*co<-.10;
      const score=length+(trails&&length<2.55?0:1.2);
      if(score<shortest){shortest=score;best={island:id,anchor,side,length:Math.max(.18,length+PORT_STOP),tension:0};}
    }
  }
  return best!;
}
/** Both ends of this constraint are material parts. Sag can change but the length
 * of a taut horizontal span cannot. No hidden radial attraction to the dock. */
export function payLine(m:Mooring,to:V2,yaw:number):V2{
  const p=boatCleat(to,yaw,m.side),dx=p.x-m.anchor.x,dz=p.z-m.anchor.z,d=Math.hypot(dx,dz);
  m.tension=Math.max(0,Math.min(1,(d-(m.length-.24))/.24));
  if(d<=m.length||d<1e-5)return to;
  const excess=1-m.length/d;
  return {x:to.x-dx*excess,z:to.z-dz*excess};
}
