import {useCallback,useSyncExternalStore} from "react";
import type {GameState} from "../game/contract";
import {listenSimulationBatch} from "../game/scheduler";
import {readReceipt} from "../game/pickup-receipt";
import {InventoryGlyph,itemName} from "./item-symbol";
import "./pickup-receipt.css";
export function PickupReceipt({state}:{state:GameState}){
 const read=useCallback(()=>readReceipt(state),[state]);
 const gift=useSyncExternalStore(listenSimulationBatch,read,read);
 if(!gift)return null;
 return <aside key={gift.epoch+":"+gift.id} className="pf-loot-receipt" role="status" aria-live="polite" data-avoid="" data-ripple-pickup={gift.verb} aria-label={gift.verb+"所得"}>
  <span className="pf-loot-label">{gift.verb}</span>
  {gift.lines.map((l,i)=><span key={i} className="pf-loot-piece" data-gain={l.quantity}><InventoryGlyph item={l.item}/><span>{itemName(l.item)}</span><b>+{l.quantity}</b></span>)}
 </aside>
}
