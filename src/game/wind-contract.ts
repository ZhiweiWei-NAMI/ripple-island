import {WORLD,type Feedback,type V2} from "./contract.ts";
import {PLAYER_REACH,SITE_REACH,clearReach} from "./player-reach.ts";

/** A performed cut hits on its release tick; its visible paper wake can live longer. */
export const WIND_VISUAL_TICKS=24;
/** The existing skill contact hull, not a change to an enemy's movement collider. */
export const WIND_TARGET_HULL=.72;
/** T-CHK-003: Ordinary combo 3rd hit triggers Return Wind (回风斩) once unlocked. */
export const WIND_COMBO_STEP=3;
/** Single-source reach & timing contract for 3rd-hit Return Wind vs ordinary blade reach. */
export const WIND_BLADE_REACH_CONTRACT=Object.freeze({
  comboStep:WIND_COMBO_STEP,
  ordinaryRadius:PLAYER_REACH.ordinary,
  combatRadius:PLAYER_REACH.wind,
  combatHalfAngle:PLAYER_REACH.windHalf,
  siteRadius:SITE_REACH.wind,
  siteHalfAngle:SITE_REACH.windHalf,
  targetHull:WIND_TARGET_HULL,
  visualTicks:WIND_VISUAL_TICKS,
  minCombatReachRatio:2.0,
});
/** Verify a Feedback event is a canonical hero 3rd-hit Return Wind release with compliant reach. */
export function isCombo3WindRelease(e:Feedback,combat=true):boolean{
  if(e.kind!=="wind-release"||e.source!=="hero"||e.target!=="world")return false;
  if(e.originCutActionId===undefined||e.windVisualTicks!==WIND_VISUAL_TICKS)return false;
  const expectedRadius=combat?WIND_BLADE_REACH_CONTRACT.combatRadius:WIND_BLADE_REACH_CONTRACT.siteRadius;
  const expectedHalf=combat?WIND_BLADE_REACH_CONTRACT.combatHalfAngle:WIND_BLADE_REACH_CONTRACT.siteHalfAngle;
  const radius=e.radius??0,halfAngle=e.halfAngle??0;
  return Number.isFinite(radius)&&Number.isFinite(halfAngle)&&
    radius>WIND_BLADE_REACH_CONTRACT.ordinaryRadius&&
    radius>=expectedRadius-1e-6&&halfAngle>=expectedHalf-1e-6;
}
const HULL_SQ=WIND_TARGET_HULL*WIND_TARGET_HULL;
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));

/** Intersect the hull with the same sector and intact rock discs as the ink.
 * Seek the familiar center/sector-edge ray first. If that ray is blocked,
 * visibility can still change across the hull, even in a very narrow opening. */
export function windStrokeContact(from:V2,yaw:number,target:V2,radius:number,half:number,coverMask:number):V2|null{
  const x=target.x-from.x,z=target.z-from.z,d2=x*x+z*z;
  if(x*Math.sin(yaw)+z*Math.cos(yaw)<=0||d2>(radius+WIND_TARGET_HULL)**2)return null;
  const off=wrap(Math.atan2(x,z)-yaw);
  function ray(a:number):V2|null{
    const angle=yaw+a,ux=Math.sin(angle),uz=Math.cos(angle);
    const projected=x*ux+z*uz,side=x*uz-z*ux,det=HULL_SQ-side*side;
    if(det<0)return null;
    const chord=Math.sqrt(det);
    let rim=clearReach(from,ux,uz,radius,coverMask);
    // Clamp a mathematical rock tangent too. Drawing keeps tangents on the
    // cover side. A floating-point zero in clearReach must not open a slit.
    for(let i=0;i<WORLD.arena.covers.length;i++){
      if(!(coverMask&(1<<i)))continue;
      const o=WORLD.arena.covers[i],cx=o.x-from.x,cz=o.z-from.z,along=cx*ux+cz*uz,side=cx*uz-cz*ux;
      if(along>0&&Math.abs(side*side-o.r*o.r)<1e-10)rim=Math.min(rim,along);
    }
    const enter=Math.max(0,projected-chord),exit=Math.min(rim,projected+chord);
    if(enter>exit||(rim<radius&&enter>=rim))return null;
    // Anchor the receipt to the actual intersection, strictly before cover.
    const at=enter+Math.min(.01,(exit-enter)*.5);
    return {x:from.x+ux*at,z:from.z+uz*at};
  }
  const direct=ray(Math.max(-half,Math.min(half,off)));
  if(direct||!coverMask)return direct;

  // The hull can enter the skill's radial range only inside this angular
  // interval. If its tangency lies beyond the rim, use the rim intersection.
  const d=Math.sqrt(d2),r2=radius*radius;
  const alpha=d<=WIND_TARGET_HULL?Math.PI:d2<=r2+HULL_SQ?Math.asin(WIND_TARGET_HULL/d):
    Math.acos(Math.min(1,(d2+r2-HULL_SQ)/(2*d*radius)));
  const lo=Math.max(-half,off-alpha),hi=Math.min(half,off+alpha);
  if(lo>=hi)return null;
  const cuts=[lo,hi];
  const cut=(a:number)=>{if(a>lo&&a<hi)cuts.push(a);};
  for(let i=0;i<WORLD.arena.covers.length;i++){
    if(!(coverMask&(1<<i)))continue;
    const o=WORLD.arena.covers[i],cx=o.x-from.x,cz=o.z-from.z,c=Math.hypot(cx,cz);
    if(c<=o.r)return null;
    if(c-o.r>=radius)continue;
    const a=wrap(Math.atan2(cx,cz)-yaw),w=Math.asin(o.r/c);
    cut(wrap(a-w));cut(wrap(a+w));
    // Along a ray through both discs, their near faces can swap only at
    // a hull/cover circle intersection. Add both bearings, not a fixed grid.
    const dx=cx-x,dz=cz-z,s2=dx*dx+dz*dz;
    if(s2<=(WIND_TARGET_HULL-o.r)**2||s2>=(WIND_TARGET_HULL+o.r)**2)continue;
    const s=Math.sqrt(s2),p=(HULL_SQ+s2-o.r*o.r)/(2*s),q=Math.sqrt(Math.max(0,HULL_SQ-p*p));
    const u=dx/s,v=dz/s,m=x+u*p,n=z+v*p;
    cut(wrap(Math.atan2(m+v*q,n-u*q)-yaw));
    cut(wrap(Math.atan2(m-v*q,n+u*q)-yaw));
  }
  cuts.sort((a,b)=>a-b);
  // Between consecutive boundaries the radial/occlusion ordering is fixed.
  // Probe interiors so a lone tangent ray cannot pierce an otherwise shut gap.
  let best:V2|null=null,closest=Infinity;
  for(let i=1;i<cuts.length;i++){
    const a=(cuts[i-1]+cuts[i])*.5,d=Math.abs(a-off);
    if(cuts[i]-cuts[i-1]<=1e-10||d>=closest)continue;
    const p=ray(a);if(p){best=p;closest=d;}
  }
  return best;
}
