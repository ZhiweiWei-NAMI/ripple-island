import {RULE,type Pawn} from "./contract.ts";

/** heroAction sees phaseT *after* the simulation advanced one fixed tick. A
 * physical edge at visible attack age 18 (of 24) or dodge age 15 (of 20) is
 * therefore read at age 19 or 16; outside that final six/five frame window it
 * cannot latch. The extra 1 accounts for decrement just before the next read. */
export function recoveryInputLife(a:Pawn,command:"attack"|"dodge") {
  if(command==="attack"&&(a.hp<=0||["hurt","dead","rest"].includes(a.phase)))return 0;
  const span=a.phase==="dodge"?RULE.rollInputTail:
    a.phase==="attack"&&command==="attack"?RULE.cutInputTail:null;
  if(span===null)return 7; // preserve existing early-cancel K and non-combo input
  const left=a.phaseDuration-a.phaseT;
  return left>=0&&left<span?left+1:0;
}
/** Does not reserve stamina or change orientation. The floor is checked only
 * when an accepted intent can actually commit, never while waiting in a roll. */
export function dodgePhaseReady(a:Pawn) {
  return a.hp>0&&!["hurt","dead","dodge","rest"].includes(a.phase)&&
    (a.phase!=="attack"||a.phaseT>=13);
}
