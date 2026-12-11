import type {Feedback,GameState} from "../game/contract.ts";
import type {IslandId} from "../islands/contract.ts";
import {PURPLE_SOUND_ISLAND} from "../islands/purple-bell/sound-crystal.ts";
import {readReceipt} from "../game/pickup-receipt.ts";

/** Only the field resource emitter leaves a world→hero pickup unnamed.
 * Opened chests have an explicit sourceId, and earned seals emit "claim". */
export const isGatherPickup = (e:Feedback):boolean =>
  e.kind==="pickup" && e.source==="world" && e.target==="hero" && e.sourceId===undefined;

export const gatheringLand = (s:GameState):IslandId|undefined => {
  const j=s.journey;
  return s.playing && !s.paused && j?.region==="land" && !j.transition ? j.island : undefined;
};

export type GatherClaimBatch=Readonly<{
  epoch:number;
  island:IslandId;
  after:number;
  through:number;
  eventId:number;
  eventTick:number;
}>;

/** Authorize exactly one matching resource sound for this actual fixed step
 * batch. A retained receipt is not playback permission. The token only lives
 * in the caller's current stack, never in the diary or an audio queue. */
export function gatherClaimBatch(s:GameState,after:number,epoch:number,island:IslandId):GatherClaimBatch|undefined {
  const ticks=s.tick-after;
  if(ticks<=0 || ticks>15 || s.epoch!==epoch || gatheringLand(s)!==island)return;
  const r=readReceipt(s);
  if(!r || r.epoch!==epoch || r.tick<=after || r.tick>s.tick || r.verb!=="采集" ||
    !r.lines.some(l=>l.item.kind==="material" && l.item.island===island && l.quantity>0))return;
  for(let i=s.events.length-1;i>=0;i--){
    const e=s.events[i];
    if(e.tick<r.tick)break;
    if(e.tick===r.tick && e.epoch===epoch && isGatherPickup(e))
      return {epoch,island,after,through:s.tick,eventTick:e.tick,eventId:e.id};
  }
}

export function gatherClaimIsCurrent(s:GameState,e:Feedback,b:GatherClaimBatch|undefined):boolean{
  return !!b && s.epoch===b.epoch && e.epoch===b.epoch && s.tick===b.through &&
    gatheringLand(s)===b.island && e.tick>b.after && e.tick===b.eventTick && e.id===b.eventId && isGatherPickup(e);
}
/** The true current transaction alone chooses the site's own release timbre. */
export function gatherClaimVoice(s:GameState,e:Feedback,b:GatherClaimBatch|undefined):"claim"|"purple-crystal-claim"|undefined{
  if(!b||!gatherClaimIsCurrent(s,e,b))return;
  return b.island===PURPLE_SOUND_ISLAND?"purple-crystal-claim":"claim";
}
