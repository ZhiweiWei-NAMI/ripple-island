import type { BellMeasure } from "../game/contract.ts";

/** The forecast is the union of the moving damaging band, not of its centerline. */
export function bellForecastBounds(m:Pick<BellMeasure,"innerRadius"|"outerRadius"|"halfWidth">) {
  return { inner:Math.max(0,m.innerRadius-m.halfWidth), outer:m.outerRadius+m.halfWidth };
}
