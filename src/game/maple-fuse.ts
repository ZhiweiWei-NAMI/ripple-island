import type {Journey} from "./campaign-types.ts";
import type {GameState} from "./contract.ts";

// The fixed 60 Hz world clock owns both the fuse travel (38 ticks ≈ 0.63s)
// and the paper vine's own 1.0s (60 ticks, strictly within 0.8s–1.2s) burn-to-ash window.
export const MAPLE_BURN_TICKS=60, MAPLE_FUSE_ARRIVAL=38, MAPLE_VINE_BURN_TICKS=60,
  MAPLE_VINE_ASH_TICKS=MAPLE_FUSE_ARRIVAL+MAPLE_VINE_BURN_TICKS, MAPLE_OPEN="puzzle:red-maple";
// Original cup centre / wicker lip relative to its world-site anchor, shared with visual and impact receipts.
export const MAPLE_WICK={x:.21,z:-.08,y:.31} as const;
export const mapleWickAt=(p:{x:number;z:number})=>({x:p.x+MAPLE_WICK.x,z:p.z+MAPLE_WICK.z});
export function mapleFireAge(j:Pick<Journey,"flags"|"mapleFuse">|undefined){
  return j?.flags.includes(MAPLE_OPEN)?MAPLE_BURN_TICKS:j?.mapleFuse??-1;
}
/** Continuous 60 Hz presentation age: follows live `mapleFuse` before latch, continues smoothly
 * through `MAPLE_VINE_ASH_TICKS` via the live epoch receipt, and settles immediately on cold reload. */
export function mapleVisualAge(s:Pick<GameState,"tick"|"epoch"|"events"|"journey">|undefined):number{
  const j=s?.journey;
  if(!j)return -1;
  if(j.mapleFuse!==undefined)return j.mapleFuse;
  if(!j.flags.includes(MAPLE_OPEN))return -1;
  for(let k=s.events.length-1;k>=0;k--){
    const e=s.events[k];
    if(e.epoch!==s.epoch||s.tick<e.tick)continue;
    if(e.kind==="ember-contact"&&e.targetId===MAPLE_OPEN)return s.tick-e.tick;
    if(e.kind==="chest-rope"&&e.sourceId===MAPLE_OPEN)return MAPLE_BURN_TICKS+(s.tick-e.tick);
  }
  return MAPLE_VINE_ASH_TICKS;
}
export function mapleVineBurnProgress(age:number):number{
  if(age<=MAPLE_FUSE_ARRIVAL)return 0;
  if(age>=MAPLE_VINE_ASH_TICKS)return 1;
  return (age-MAPLE_FUSE_ARRIVAL)/MAPLE_VINE_BURN_TICKS;
}
