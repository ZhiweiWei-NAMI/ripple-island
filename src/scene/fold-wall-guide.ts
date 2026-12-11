import type {GameState} from '../game/contract.ts';
import {foldBreakTouch,type FoldPoint} from '../islands/world-data/purple-fold-wall.ts';

/** The bright wall fibre promises a real wall contact only. It never modifies the general charge ring. */
export function activeFoldGuide(s:GameState,site:FoldPoint){
 const h=s.hero,j=s.journey;
 if(!s.playing||s.paused||!h.grounded||h.hp<=0||j?.island!=='purple-bell'||j.region!=='land'||
    j.travel!=='foot'||j.transition||j.flags.includes('purple-wall-open'))return null;
 const aim=s.chargeAim;
 if(h.phase==='charge'&&aim)return foldBreakTouch(site,h,aim,aim.radius);
 if(h.phase!=='attack')return null;
 // The accepted release can retain its guide, but a new action, interrupt
 // or expiration cannot. Moving within the windup does not change its foot.
 const start=s.events.find(e=>e.epoch===s.epoch&&e.kind==='heavy-start'&&e.source==='hero'&&
  e.target==='world'&&e.tick<=s.tick&&e.foldWallRelease?.actionId===h.actionId&&s.tick<e.foldWallRelease.impactAt);
 if(!start?.foldWallRelease||s.events.some(e=>e.epoch===s.epoch&&e.id>start.id&&e.kind==='interrupt'&&e.target==='hero'))return null;
 return foldBreakTouch(site,start.foldWallRelease.foot,start,start.radius??0);
}
