import {useEffect,useState} from "react";
import type {CampaignCommand,ItemSlot,Journey} from "../game/campaign-types";
import type {GameState} from "../game/contract";
import {equipmentAfter,packEquipReceipt,type PackEquipReceipt} from "./pack-success-model";
import "./pack-success.css";

type Command=(op:CampaignCommand,id?:string|number,slot?:ItemSlot)=>boolean;
/** No event scan or timer unless an inventory command actually changed equipment. */
export function usePackEquipOutcome(state:GameState,j:Journey,call:Command) {
  const [receipt,report]=useState<PackEquipReceipt|null>(null);
  const submit:Command=(op,value,slot)=>{
    const tail=state.events.at(-1)?.id??-1,ok=call(op,value,slot);
    if(ok&&(op==="equip"||op==="hat")){
      const e=equipmentAfter(state,tail);
      if(e)report(packEquipReceipt(e,j,performance.now()));
    }
    return ok;
  };
  return {change:receipt?.epoch===state.epoch?receipt:null,submit};
}
const inkTime=620;
export function EquipInk({receipt:r}:{receipt:PackEquipReceipt}) {
  const [offset]=useState(()=>Math.max(0,performance.now()-r.at));
  const [show,ink]=useState(offset<inkTime);
  useEffect(()=>{
    if(offset>=inkTime)return;
    const t=window.setTimeout(()=>ink(false),Math.max(0,inkTime-(performance.now()-r.at)));
    return()=>window.clearTimeout(t);
  },[offset,r.at]);
  // Reopening a category never replays an old flourish.
  return show?<i className="pack-equip-ink" aria-hidden="true" data-equip-pulse={r.id}
    style={{animationDelay:-offset+"ms"}}/>:null;
}
export function EquipReadout({receipt:r}:{receipt:PackEquipReceipt}) {
  return <aside className="pack-equip-readout" role="status" aria-live="polite" data-equip-receipt={r.id}
    data-equip-before={r.before} data-equip-after={r.after}>
    <b>{r.name}</b><span>{r.detail}</span>{r.basis&&<small>{r.basis}</small>}
  </aside>;
}
