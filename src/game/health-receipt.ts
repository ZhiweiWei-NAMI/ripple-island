import type {Feedback} from './contract.ts';

export type CrabShellReceiptState='armored'|'exposed';

// Annotate the exact already-committed event. Signed capped HP difference, never a
// theoretical move value. If one tick has cut + wind + ember, each retains its own payer.
export function stampHealth(
 e:Feedback,
 before:number,
 after:number,
 owner:string,
 crabShellState?:CrabShellReceiptState,
){
 if(Number.isFinite(before)&&Number.isFinite(after)&&after!==before&&!e.health){
  e.health={before,after,owner};
  if(crabShellState&&after<before&&owner==='crab-king')e.crabShellState=crabShellState;
 }
 return e;
}

export function stampCrabShell(e:Feedback,state:CrabShellReceiptState|undefined){
 if(state&&e.health&&e.health.after<e.health.before&&e.health.owner==='crab-king'){
  e.crabShellState=state;
 }
 return e;
}
