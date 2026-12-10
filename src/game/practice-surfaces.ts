import {isMapleDuet,storyDecision} from './story-surfaces.ts';
import type {GameState,Pawn} from './contract.ts';

/** Optional field participants only. A formal king/duet, bell aperture and rematch
 * never inherit a practice receiver merely because they reuse a model or island. */
export const PRACTICE_CAST=[
 ['moss-hopper','moss-roller'],['bubble-shell','scissor-crab'],['bell-shell','echo-bat'],
 ['leaf-tanuki','lantern-sprite'],['paper-kite','wind-guard']
] as const;
const nativeBody=new Set<string>(['bubble-shell','scissor-crab','bell-shell','echo-bat','leaf-tanuki','lantern-sprite','wind-guard']);
export function practiceSurface(s:GameState,b:Pawn|null|undefined):'moss'|'skin'|'kite-sheet'|null {
 if(!b?.look||b.id!==b.look||s.journey?.region!=='arena'||s.journey.encounter!=='field')return null;
 if(b.look==='paper-kite')return s.journey.island==='wind-lantern'?'kite-sheet':null;
 if(b.look==='moss-hopper'||b.look==='moss-roller')return s.journey.island==='morning-moss'?'moss':null;
 return nativeBody.has(b.look)?'skin':null;
}
/** Moon, Purple and Maple resolve after both real KCC displacements. Wind keeps
 * the signed paper-sheet convention: the last committed pose is the pre-step target. */
export function postPosePractice(s:GameState){
 if(s.journey?.region!=='arena'||s.journey.encounter!=='field'||s.journey.island==='wind-lantern')return false;
 return practiceSurface(s,s.boss)==='skin'||s.adds?.some(b=>practiceSurface(s,b)==='skin')===true;
}

/** Both native targets and the wrist use the already advanced roots on this fixed step. */
export const postPoseOrdinary=(s:GameState)=>postPosePractice(s)||!!isMapleDuet(s);

/** A confirmed outgoing contact may trade with an incoming projectile later in
 * the SAME step. Keep that one submitted ordinary pose for the cut and ink;
 * HP, interrupt, hit flash and the real subsequent hurt/death state are unchanged. */
export function practiceTradeDraw(s:GameState):Pawn {
 const h=s.hero;if((h.phase!=='hurt'&&h.phase!=='dead')||!postPoseOrdinary(s)&&!storyDecision(s))return h;
 for(let i=s.events.length-1;i>=0;i--){const e=s.events[i];if(e.tick!==s.tick)break;
  // The other actor can reject this cut and hurt the hero later in the very same
  // step. Keep the original shield contact for one image only; no damage/hold credit.
  if(storyDecision(s)?.action===e.bladeActionId&&e.epoch===s.epoch&&e.kind==='block'&&
     e.source==='boss'&&e.target==='hero'&&e.bladeContactAge!==undefined&&e.normalCut&&
     e.bladeActionId!==undefined&&e.bladeActionId+1===h.actionId)
   return {...h,phase:'attack',phaseDuration:24,phaseT:Math.ceil(e.bladeContactAge),progress:e.bladeContactAge/24,
    actionId:e.bladeActionId,normalCut:e.normalCut};
  if(e.epoch!==s.epoch||e.source!=='hero'||(e.kind!=='hit'&&e.kind!=='interrupt')||
     !e.health||e.health.after>=e.health.before||!e.bladeHilt||!e.normalCut||e.bladeContactAge===undefined||
     e.bladeActionId===undefined||e.bladeActionId+1!==h.actionId)continue;
  return {...h,phase:'attack',phaseDuration:24,phaseT:Math.ceil(e.bladeContactAge),progress:e.bladeContactAge/24,
   actionId:e.bladeActionId,normalCut:e.normalCut,poseHold:Math.max(1,h.poseHold)};
 }return h;
}
