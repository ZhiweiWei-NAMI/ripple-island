import type {GameState,Pawn} from './contract.ts';
export const ECHO_BAT_ID='echo-bat';
export const ECHO_DIVE={fire:4,first:5,last:17,speed:5.65} as const;
export function echoBatField(s:GameState,b:Pawn|null|undefined){
 return !!b&&b.id===ECHO_BAT_ID&&b.look===ECHO_BAT_ID&&s.journey?.island==='purple-bell'&&s.journey.region==='arena'&&s.journey.encounter==='field';
}
/** Render the real logical wind-up, never a countdown on a dead/out-of-scene prop. */
export function echoBatWarning(s:GameState,b:Pawn|null|undefined){
 const cue=s.addCues?.[0];
 if(!b||!echoBatField(s,b)||!cue?.lane||b.hp<=0||b.phase!=='windup')return;
 return {x:cue.origin.x,z:cue.origin.z,progress:Math.min(1,b.phaseT/b.phaseDuration),yaw:cue.yaw};
}
