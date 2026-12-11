import type {Runtime} from '../game/contract.ts';

export type HeldBreak={readonly heldTicks:number;readonly readyTicks:number;readonly ready:boolean};
type Reader=Runtime&{readonly chargeStatus?:HeldBreak|null};
type Cache={
 epoch:number;
 tick:number;
 read:HeldBreak|null;
 readyTick:number;
 readyAction:number;
 wasHolding:boolean;
 interrupted:boolean;
};
const memo=new WeakMap<Runtime,Cache>();

function isChargeInterrupted(rt:Runtime){
 const h=rt.state.hero;
 return !h.grounded||h.hp<=0||h.phase==='dodge'||h.phase==='hurt'||h.phase==='guard'||h.phase==='dead';
}

/** Read the same committed metalwork as the native attack button, without
 * consuming a key, guessing elapsed time or inventing a simulation event.
 * If an in-progress charge is interrupted by dodge/hurt/airborne state, block
 * ready cues until the hold is released or a fresh 1-tick charge starts. */
export function heldBreak(rt:Runtime){
 const s=rt.state;
 if(!s.playing||s.paused)return null;
 let t=memo.get(rt);
 if(!t){
  t={epoch:-1,tick:-1,read:null,readyTick:-Infinity,readyAction:-1,wasHolding:false,interrupted:false};
  memo.set(rt,t);
 }
 if(s.epoch!==t.epoch||s.tick!==t.tick){
  if(t.epoch!==s.epoch||s.tick<t.tick){
   t.readyTick=-Infinity;t.readyAction=-1;t.wasHolding=false;t.interrupted=false;
  }
  t.epoch=s.epoch;t.tick=s.tick;
  const raw=(rt as Reader).chargeStatus??null;
  const broken=isChargeInterrupted(rt);
  if(t.wasHolding&&broken){
   t.interrupted=true;
   t.readyTick=-Infinity;
   t.readyAction=-1;
  }
  if(t.interrupted&&!broken&&(raw===null||raw.heldTicks===1)){
   t.interrupted=false;
  }
  t.read=t.interrupted||broken?null:raw;
  t.wasHolding=!t.interrupted&&raw!==null&&raw.heldTicks>0;
  const age=readyBreakAge(rt,t.read);
  if(age>=0&&s.hero.actionId!==t.readyAction){t.readyTick=s.tick-age;t.readyAction=s.hero.actionId;}
 }
 return t.read;
}
export function readyBreakAge(rt:Runtime,c:HeldBreak|null){
 const h=rt.state.hero;
 return c?.ready&&c.heldTicks>=c.readyTicks&&rt.state.chargeAim&&h.phase==='charge'&&h.grounded&&h.hp>0
  ?Math.max(0,h.phaseT-1):-1;
}
/** The pulse belongs to the committed latch, not to the keyup. Its final
 * held pixels may finish over the genuine next release, never over a cancel. */
export function breakFlashAge(rt:Runtime,c:HeldBreak|null){
 const age=readyBreakAge(rt,c);
 if(age>=0)return age;
 const s=rt.state,h=s.hero,t=memo.get(rt);
 if(!s.playing||s.paused||!t||t.interrupted||t.epoch!==s.epoch||!h.grounded||h.hp<=0||
   h.phase!=='attack'||h.actionId!==t.readyAction+1)return -1;
 const carried=s.tick-t.readyTick;
 return carried>0&&carried<7&&s.events.some(e=>e.epoch===s.epoch&&e.tick>=t.readyTick&&
   e.tick<s.tick&&e.kind==='heavy-start'&&e.source==='hero'&&e.target==='world')?carried:-1;
}
/** Audio is sampled after the fixed-step batch. A supported 15-tick catch-up
 * must not replay a held state on unmute, pause or a stale action. */
export function createBreakReadyGate(){
 let epoch=-1,action=-1;
 return (rt:Runtime,c:HeldBreak|null)=>{
  const s=rt.state,h=s.hero,age=readyBreakAge(rt,c);
  if(s.epoch!==epoch){epoch=s.epoch;action=-1;}
  if(age<0||h.actionId===action)return null;
  action=h.actionId;
  return age<15?s.tick-age:null;
 };
}
