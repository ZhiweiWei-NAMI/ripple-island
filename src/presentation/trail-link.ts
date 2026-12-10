import type { GameState } from '../game/contract.ts';
import type { Goal } from './quest.ts';
export interface TrailRequest { enabled:boolean; goal:Goal|null; }
/** Presentation only; keyed to the live journey's state, not persisted and never read by combat. */
const requests=new WeakMap<GameState,TrailRequest>();
export function setTrail(s:GameState,enabled:boolean,goal:Goal|null){requests.set(s,{enabled,goal});}
export function readTrail(s:GameState){return requests.get(s);}
export function clearTrail(s:GameState){requests.delete(s);}
