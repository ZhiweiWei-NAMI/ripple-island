import type { WorldSite } from '../islands/world.ts';
import {strikePoint} from '../islands/world-data/chime-layout.ts';
/** Commit times of the three small room echoes, relative to an actual wrong strike.
 * These events are from the chamber, never a simulated player press or progress. */
export const CHIME_BEATS=[30,55,80] as const;
export type ChimeResult="progress"|"reset"|"complete"|"free";
export function chimeContact(p:WorldSite,order:1|2|3,from?:{x:number;z:number}){
 // One physical location on a triangle of the original suspended bronze's lower lip.
 // A manual strike deliberately chooses its accessible near face; a chamber echo rings
 // the same instrument at its default front. Never reproject a committed event from moving feet.
 return strikePoint(p,order,from);
}
