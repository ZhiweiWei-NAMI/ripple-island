import { FIELD, WORLD, type V2 } from "./contract.ts";
import { floorLegal } from "./physics.ts";

export const SLAM_STEP_LIMIT = .26;
const pad = .024;
const radius = WORLD.metrics.bossRadius;
type Cover = V2 & { r:number };

function edgeDistance(a:V2,b:V2,p:V2) {
  const x=b.x-a.x,z=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z||1)));
  return Math.hypot(a.x+x*t-p.x,a.z+z*t-p.z);
}
function openLeg(a:V2,b:V2,covers:readonly Cover[]) {
  if (Math.max(Math.abs(a.x-b.x),Math.abs(a.z-b.z))>SLAM_STEP_LIMIT-.004) return false;
  if (covers.some(c=>edgeDistance(a,b,c)<radius+c.r+pad)) return false;
  const taps=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.04));
  for(let i=0;i<=taps;i++) {
    const p={x:a.x+(b.x-a.x)*i/taps,z:a.z+(b.z-a.z)*i/taps};
    if (p.x<=FIELD.arenaSafeX+.8+pad||!floorLegal("arena",p,radius+pad)) return false;
  }
  return true;
}
/** Only an open, reversible addition to the existing authored jump. The next
 * unshifted step must still be reachable if the pulse expires or gets denied.
 * No projection sideways, compression of the leap, or pass over a solid prop. */
export function slamFlinchPoint(
  from:V2,wanted:V2,rejoin:V2,hero:V2,bodyGap:number,
  away:V2,covers:readonly Cover[],
):V2 {
  for(const fraction of [1,.8,.6,.4,.2]) {
    const point={x:wanted.x+away.x*fraction,z:wanted.z+away.z*fraction};
    if(edgeDistance(from,point,hero)<bodyGap+.004) continue;
    if(openLeg(from,point,covers)&&openLeg(point,rejoin,covers)) return point;
  }
  return wanted;
}
