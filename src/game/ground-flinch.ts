import { FIELD, WORLD, type V2 } from "./contract.ts";
import { floorLegal, len } from "./physics.ts";
import { along } from "./roll-lane.ts";

/** A grounded combatant may briefly leave its committed track only if both its
 * outward sweep and return leave real floor, cover and body clearance. The
 * subsequent KCC is still authoritative. No slide around a forbidden edge. */
export function safeGroundFlinch(from:V2,home:V2,away:V2,primary:boolean,
  covers:readonly (V2 & {r:number})[],hero:V2,heroGap:number,other?:V2):V2 {
  const r=primary?WORLD.metrics.bossRadius:.65,limit=FIELD.arenaSafeX+(primary?.8:.7);
  const legal=(a:V2,b:V2)=>{
    if(covers.some(c=>len(along(a,b,c),c)<r+c.r+.008))return false;
    for(const [body,gap] of [[hero,heroGap],[other,1.54]] as const) {
      if(body&&len(along(a,b,body),body)<Math.min(gap,len(from,body),len(home,body))-.0002)return false;
    }
    const n=Math.max(1,Math.ceil(len(a,b)/.035));
    for(let i=0;i<=n;i++) {
      const p={x:a.x+(b.x-a.x)*i/n,z:a.z+(b.z-a.z)*i/n};
      if(p.x<=limit||!floorLegal("arena",p,r+.004))return false;
    }
    return true;
  };
  for(const f of [1,.75,.5,.25]) {
    const p={x:home.x+away.x*f,z:home.z+away.z*f};
    if(legal(from,p)&&legal(p,home))return p;
  }
  return home;
}
