import type {Journey} from "./campaign-types.ts";

// The fixed 60 Hz world clock owns both the burning paper and its physical latch.
export const MAPLE_BURN_TICKS=60, MAPLE_FUSE_ARRIVAL=38, MAPLE_OPEN="puzzle:red-maple";
// Original cup centre / wicker lip relative to its world-site anchor, shared with visual and impact receipts.
export const MAPLE_WICK={x:.21,z:-.08,y:.31} as const;
export const mapleWickAt=(p:{x:number;z:number})=>({x:p.x+MAPLE_WICK.x,z:p.z+MAPLE_WICK.z});
export function mapleFireAge(j:Pick<Journey,"flags"|"mapleFuse">|undefined){
  return j?.flags.includes(MAPLE_OPEN)?MAPLE_BURN_TICKS:j?.mapleFuse??-1;
}
