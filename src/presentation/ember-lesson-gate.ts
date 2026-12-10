import type {GameState} from "../game/contract.ts";
import {readReceipt} from "../game/pickup-receipt.ts";
import {PICKUP_FLIGHT_MS, PICKUP_HOLD_MS} from "./pickup-flow.ts";

// Let the actual full item receipt reach the backpack before unfolding the guide.
// If the player sprints to the exit early, unfold while still safely in the cleared room.
const readAfter=Math.ceil((PICKUP_HOLD_MS+PICKUP_FLIGHT_MS)*60/1000)+1;
export function createEmberLessonGate(state:GameState){
  let seen=readReceipt(state)?.id??0;
  return ()=>{
    const r=readReceipt(state), j=state.journey;
    if(!r||r.id<=seen||r.verb!=="取印"||!j||!state.playing||state.paused||
       j.island!=="red-maple"||j.region!=="arena"||j.encounter!=="boss"||!state.defeated||!state.claimed||
       j.keys[3]!=="red-maple"||!j.skills.includes("ember")||
       !r.lines.some(l=>l.item.kind==="seal"&&l.item.island==="red-maple"&&l.quantity===1))return false;
    if(state.tick-r.tick<readAfter && state.context?.id!=="return")return false;
    seen=r.id;
    return true;
  };
}
