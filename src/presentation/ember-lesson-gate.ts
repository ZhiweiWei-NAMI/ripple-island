import type {GameState} from "../game/contract.ts";
import {readReceipt} from "../game/pickup-receipt.ts";
import {PICKUP_FLIGHT_MS, PICKUP_HOLD_MS} from "./pickup-flow.ts";

// Let the actual full item receipt reach the backpack before unfolding the guide.
// If the player sprints to the exit early, unfold while still safely in the cleared room.
const readAfter=Math.ceil((PICKUP_HOLD_MS+PICKUP_FLIGHT_MS)*60/1000)+1;
export function createSealLessonReader(state:GameState){
  let seen=readReceipt(state)?.id??0;
  return ()=>{
    const r=readReceipt(state), j=state.journey;
    if(!r||r.id<=seen||r.verb!=="取印"||!j||!state.playing||state.paused||state.moonRematch||
       j.region!=="arena"||j.encounter!=="boss"||!state.defeated||!state.claimed)return null;
    const island=j.island;
    const skill=island==="moon-shell"?"tide":island==="red-maple"?"ember":island==="wind-lantern"?"glide":null;
    const slot=skill==="tide"?1:skill==="ember"?3:4;
    if(!skill||j.keys[slot]!==island||!j.skills.includes(skill)||
       !r.lines.some(l=>l.item.kind==="seal"&&l.item.island===island&&l.quantity===1))return null;
    if(state.tick-r.tick<readAfter && state.context?.id!=="return")return null;
    seen=r.id;
    return skill;
  };
}
export function createTideLessonGate(state:GameState){
  const read=createSealLessonReader(state);
  return ()=>read()==="tide";
}
// Retain the previous single-skill contract for the fourth-seal reader.
export function createEmberLessonGate(state:GameState){
  const read=createSealLessonReader(state);
  return ()=>read()==="ember";
}
