import type {GameState} from './contract.ts';

export const MOON_SLUICE_FRAMES=54;
export const MOON_SLUICE_SOURCE='puzzle:moon-shell';
export const MOON_SLUICE_TARGET='moon-shell:drain';
const unit=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>(n=unit(n),n*n*(3-2*n));

/** The persisted flag is authoritative; only a genuine in-epoch pull animates.
 * A cold or old solved diary arrives already open and never replays the sound.
 * Supports optional sub-tick `alpha` in [0, 1] for continuous inter-frame rendering. */
export function moonSluiceProgress(
 s:Pick<GameState,'journey'|'events'|'epoch'|'tick'>,
 alpha=0,
){
 if(!s.journey?.flags.includes(MOON_SLUICE_SOURCE))return 0;
 const sub=Number.isFinite(alpha)?unit(alpha):0;
 for(let i=s.events.length-1;i>=0;i--){const e=s.events[i];
  if(s.tick-e.tick>=MOON_SLUICE_FRAMES)break;
  if(e.kind==='moon-sluice'&&e.epoch===s.epoch&&e.sourceId===MOON_SLUICE_SOURCE&&e.targetId===MOON_SLUICE_TARGET)
   return unit((s.tick+sub-e.tick)/MOON_SLUICE_FRAMES);
 }
 return 1;
}
export const moonHandle=(p:number)=>-Math.PI*.5*ease(p*2.6);
export const moonLeaf=(p:number)=>Math.PI*.5*ease((p-.09)/.68);
export const moonDrain=(p:number)=>ease((p-.13)/.87);
