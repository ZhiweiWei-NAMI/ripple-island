import {OUTER,type OuterId} from "./campaign-types.ts";
import type {GameState} from "./contract.ts";
type ActualItem = {kind:"crystal"} | {kind:"trade";step:number} | {kind:"material"|"seal";island:OuterId};
export type RewardLine = {item:ActualItem;quantity:number};
export type Receipt = {id:number;epoch:number;tick:number;verb:"采集"|"开匣"|"交换"|"取印"|"挑战奖励";lines:readonly RewardLine[]};
// Transient only: there is no second inventory, no save field, no way to grant an item here.
const last=new WeakMap<GameState,Receipt>();const inFlight=new WeakSet<GameState>();const life=220;
function commit(s:GameState,verb:Receipt["verb"],lines:RewardLine[]){
 if(!lines.length)return;
 last.set(s,{id:(last.get(s)?.id??0)+1,epoch:s.epoch,tick:s.tick,verb,lines});
}
export function readReceipt(s:GameState):Receipt|null{const r=last.get(s);return r&&s.epoch===r.epoch&&s.tick>=r.tick&&s.tick-r.tick<life?r:null;}
/** This brackets only the real gameplay interaction transaction. An E next to a locked/empty node,
 * merely visiting another island, resuming or importing a diary can never synthesize these gains. */
export function trackWorldInteraction(s:GameState,act:()=>void):void{
 if(inFlight.has(s))return;
 inFlight.add(s);
 try{
 const j=s.journey;if(!j){act();return}
 const money=j.crystals,materials=OUTER.map(k=>j.materials[k]),seals=j.keys.length,trade=j.tradeStep;
 act();
 if(s.journey!==j)return;
 const lines:RewardLine[]=[];let verb:Receipt["verb"]="开匣";
 for(let i=0;i<OUTER.length;i++){const island=OUTER[i],quantity=j.materials[island]-materials[i];if(quantity>0){lines.push({item:{kind:"material",island},quantity});verb="采集";}}
 for(let i=seals;i<j.keys.length;i++){lines.push({item:{kind:"seal",island:j.keys[i] as OuterId},quantity:1});verb="取印";}
 for(let i=trade;i<j.tradeStep;i++){lines.push({item:{kind:"trade",step:i},quantity:1});verb="交换";}
 if(j.crystals>money)lines.push({item:{kind:"crystal"},quantity:j.crystals-money});
 commit(s,verb,lines);
 }finally{inFlight.delete(s);}
}
export function trackFieldAward(s:GameState,before:number):void{const added=(s.journey?.crystals??0)-before;if(added>0)commit(s,"挑战奖励",[{item:{kind:"crystal"},quantity:added}]);}
