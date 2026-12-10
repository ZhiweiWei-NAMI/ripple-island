import type { BellMeasure } from "../game/contract.ts";

type BellBounds = { inner:number; outer:number };
/** The forecast is the union of the moving damaging band, not of its centerline.
 * A renderer passes its own reusable bounds; callers wanting a snapshot may omit them. */
export function bellForecastBounds(m:Pick<BellMeasure,"innerRadius"|"outerRadius"|"halfWidth">,
  out:BellBounds={inner:0,outer:0}) {
  out.inner=Math.max(0,m.innerRadius-m.halfWidth);
  out.outer=m.outerRadius+m.halfWidth;
  return out;
}
