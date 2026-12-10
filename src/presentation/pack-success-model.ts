import type { Feedback, GameState } from "../game/contract.ts";
import type { ItemSlot, Journey } from "../game/campaign-types.ts";
import { gearComparison, gearEffect, gearTitle, percent } from "./gear-comparison-model.ts";

export const packGearKey = (slot:ItemSlot,index:number) => "gear:"+slot+":"+index;
type GearData = NonNullable<Feedback["equipment"]>;
type EquipEvent = Feedback & {equipment:GearData};
type EventState = Pick<GameState,"events"|"epoch"|"tick">;
export type PackEquipReceipt = Readonly<{
  id:number; epoch:number; at:number; key:string; slot:ItemSlot; before:number; after:number;
  name:string; detail:string; basis?:string;
}>;
/** A synchronous menu command can only use the new transaction it just caused. */
export function equipmentAfter(state:EventState,previous:number):EquipEvent|undefined {
  const e=state.events.at(-1);
  if(!e||e.id<=previous||e.epoch!==state.epoch||e.tick!==state.tick||
     e.kind!=="equip-change"||e.source!=="hero"||e.target!=="hero"||
     !e.equipment||e.equipment.before===e.equipment.after)return;
  return e as EquipEvent;
}
export function packEquipReceipt(e:EquipEvent,j:Journey,at:number):PackEquipReceipt {
  const {slot,before,after}=e.equipment;
  const stamp={id:e.id,epoch:e.epoch,at,key:packGearKey(slot,after>=0?after:before),slot,before,after,
    name:after>=0?"已换上「"+gearTitle(slot,after)+"」":"已摘下「"+gearTitle(slot,before)+"」"};
  if(slot==="hat")return {...stamp,detail:gearTitle(slot,before)+" → "+gearTitle(slot,after)+"；攻防不变"};
  if(slot==="charm")return {...stamp,detail:gearTitle(slot,before)+" → "+gearTitle(slot,after),basis:gearEffect(slot,after)??undefined};
  const d=gearComparison({...j,equipment:{...j.equipment,[slot]:before}},slot,after).stat;
  if(!d)return {...stamp,detail:"装备已更换。"};
  const title=slot==="weapon"?"普通挥击":"受到伤害",
    factor=slot==="weapon"?"武器增伤":"护具减伤";
  return {...stamp,detail:title+" "+d.sampleBefore+" → "+d.sampleAfter,
    basis:d.sampleBase+" 点基础伤害示例 · "+factor+" "+percent(d.before)+" → "+percent(d.after)};
}
export const TEA_BLOOM_TICKS = 40;
export type TeaReceipt = Readonly<{id:number;epoch:number;tick:number;before:number;after:number}>;
type TeaState = EventState & Pick<GameState,"playing"|"paused"> & { hero: Pick<GameState["hero"], "hp"> };
export function createTeaBloomWindow(state:TeaState) {
  let epoch=state.epoch, tail=state.events.at(-1)?.id??0, live:TeaReceipt|null=null;
  function clear() {epoch=state.epoch;tail=state.events.at(-1)?.id??0;live=null;return null;}
  function sample():TeaReceipt|null {
    if(!state.playing||state.paused||state.hero.hp<=0)return clear();
    if(state.epoch!==epoch){epoch=state.epoch;tail=0;live=null;}
    const last=state.events.at(-1)?.id??0;
    if(last>tail)for(let i=state.events.length-1;i>=0&&state.events[i].id>tail;i--){
      const e=state.events[i],h=e.health,age=state.tick-e.tick;
      if(e.epoch!==epoch||e.kind!=="drink"||e.source!=="hero"||h?.owner!=="hero"||
         !Number.isFinite(h.before)||!Number.isFinite(h.after)||h.after<=h.before||age<0||age>15)continue;
      live={id:e.id,epoch:e.epoch,tick:e.tick,before:h.before,after:h.after};break;
    }
    tail=last;
    if(live&&state.tick-live.tick>=TEA_BLOOM_TICKS)live=null;
    return live;
  }
  return {clear,sample};
}
