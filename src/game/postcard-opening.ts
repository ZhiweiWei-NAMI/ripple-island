import type { GameState } from "./contract.ts";

type PostcardOpening = Readonly<{ id:number; epoch:number; tick:number }>;
const last=new WeakMap<GameState,PostcardOpening>();

function atLiveOpenedPost(s:GameState){
  const j=s.journey;
  return s.playing && !s.paused && s.context?.id==="postcard" &&
    j?.region==="land" && j.island==="lighthouse-center" && !j.transition &&
    j.keys.length===5 && j.ending==="lit" &&
    j.flags.includes("postcard-open") && !j.flags.includes("postcard-sent");
}

/** Called by the already-successful site interaction, including a genuine second visit after cancel.
 * This is a view notification; it never changes a journey or restores from a diary. */
export function stampPostcardOpening(s:GameState) {
  if(!atLiveOpenedPost(s))return;
  const prior=last.get(s);
  if(prior?.epoch===s.epoch&&prior.tick===s.tick)return;
  last.set(s,{id:(prior?.id??0)+1,epoch:s.epoch,tick:s.tick});
}
export function livePostcardOpening(s:GameState) {
  const e=last.get(s);
  return e && e.epoch===s.epoch && s.tick>=e.tick && s.tick-e.tick<=15 && atLiveOpenedPost(s) ? e : null;
}
