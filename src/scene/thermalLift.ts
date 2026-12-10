import type {Feedback,GameState} from '../game/contract';

export const isSeaRingCatch=(e:Feedback)=>e.kind==='updraft'&&e.source==='world'&&e.target==='hero';
const ease=(u:number)=>u*u*(3-2*u);

/** Sail and rider share a short suspension stroke. Never an altitude, target,
 * camera offset, stamina reward or change to the productive flight path. */
export function thermalLift(s:Pick<GameState,'journey'|'events'|'tick'|'epoch'>){
 if(!s.journey?.gliding||s.journey.travel!=='glide')return 0;
 const span=24,crest=6;
 for(let k=s.events.length-1;k>=0;k--){
  const e=s.events[k],age=s.tick-e.tick;
  if(age>=span)break;
  if(e.epoch!==s.epoch||age<0)continue;
  if(e.kind==='glide-start'||e.kind==='glide-end')break;
  if(isSeaRingCatch(e))return .54*(age<=crest?ease(age/crest):1-ease((age-crest)/(span-crest)));
 }
 return 0;
}
