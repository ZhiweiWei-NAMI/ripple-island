import type {Feedback} from './contract.ts';
// Annotate the exact already-committed event. Signed capped HP difference, never a
// theoretical move value. If one tick has cut + wind + ember, each retains its own payer.
export function stampHealth(e:Feedback,before:number,after:number,owner:string){
 if(Number.isFinite(before)&&Number.isFinite(after)&&after!==before&&!e.health)e.health={before,after,owner};return e;
}
