import type { WorldSite } from '../islands/world.ts';
import {strikePoint} from '../islands/world-data/chime-layout.ts';
/** Commit times of the three small room echoes, relative to an actual wrong strike.
 * These events are from the chamber, never a simulated player press or progress. */
export const CHIME_BEATS=[30,55,80] as const;
export type ChimeResult="progress"|"reset"|"complete"|"free";
export type ChimeOrder=1|2|3;
export type ChimeStepOutcome=Readonly<{
 result:ChimeResult;
 nextStep:0|1|2|3;
 unlock:boolean;
 echo:boolean;
}>;
/** Strict 1 -> 2 -> 3 sequence transition for Purple Bell Island's three standing chimes.
 * Any out-of-order or repeated strike while unsolved immediately resets progress to 0
 * (never leaving partial progress) and never unlocks the coffer. Once solved, strikes
 * ring freely without dissonance, red-flash resets, or duplicate rewards. */
export function stepChimeOrder(currentStep:number|undefined,solved:boolean,order:ChimeOrder):ChimeStepOutcome{
 if(solved)return {result:"free",nextStep:3,unlock:false,echo:false};
 const safeStep=currentStep===1||currentStep===2?currentStep:0;
 const want=(safeStep+1) as ChimeOrder;
 if(order!==want)return {result:"reset",nextStep:0,unlock:false,echo:true};
 if(order===3)return {result:"complete",nextStep:3,unlock:true,echo:false};
 return {result:"progress",nextStep:order,unlock:false,echo:false};
}
export function chimeContact(p:WorldSite,order:ChimeOrder,from?:{x:number;z:number}){
 // One physical location on a triangle of the original suspended bronze's lower lip.
 // A manual strike deliberately chooses its accessible near face; a chamber echo rings
 // the same instrument at its default front. Never reproject a committed event from moving feet.
 return strikePoint(p,order,from);
}
