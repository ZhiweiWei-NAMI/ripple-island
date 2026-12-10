import type {V2} from "./contract.ts";
import {clearReach} from "./player-reach.ts";

/** A performed cut hits on its release tick; its visible paper wake can live longer. */
export const WIND_VISUAL_TICKS=24;
/** The existing skill contact hull, not a change to an enemy's movement collider. */
export const WIND_TARGET_HULL=.72;
const HULL_SQ=WIND_TARGET_HULL*WIND_TARGET_HULL;

/** First intersection of the wind sector with the target's skill contact hull,
 * on the nearest eligible ray. The same ray/rim and intact-cover clip are
 * available to the ink. Don't combine independent angle/radius padding: an
 * enemy just beyond the corner can pass both approximations without contact. */
export function windStrokeContact(from:V2,yaw:number,target:V2,radius:number,half:number,coverMask:number):V2|null{
  const x=target.x-from.x,z=target.z-from.z,d2=x*x+z*z;
  if(x*Math.sin(yaw)+z*Math.cos(yaw)<=0||d2>(radius+WIND_TARGET_HULL)**2)return null;
  const relative=Math.atan2(x,z)-yaw,off=Math.atan2(Math.sin(relative),Math.cos(relative));
  const angle=yaw+Math.max(-half,Math.min(half,off)),ux=Math.sin(angle),uz=Math.cos(angle);
  const projected=x*ux+z*uz,perp=Math.max(0,d2-projected*projected);
  if(perp>HULL_SQ)return null;
  const chord=Math.sqrt(HULL_SQ-perp);
  const rim=clearReach(from,ux,uz,radius,coverMask);
  const enter=Math.max(0,projected-chord),exit=Math.min(rim,projected+chord);
  if(enter>exit || (rim<radius&&enter>=rim-.00001))return null;
  // Place the feedback just inside the hull and never beyond the clipped rim.
  const at=Math.min(exit,enter+.01);
  return {x:from.x+ux*at,z:from.z+uz*at};
}
