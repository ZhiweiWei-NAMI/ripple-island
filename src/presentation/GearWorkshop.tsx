import {chooseTactileTab} from './ui-tactile-edges';
import {useLayoutEffect,useRef,useState} from "react";
import {ITEMS,type CampaignCommand,type ItemSlot,type Journey} from "../game/campaign-types";
import {InventoryGlyph} from "./item-symbol";
import {EquipmentIcon} from "./equipment";
import {GearComparison} from "./GearComparison";
import {EquipInk,EquipReadout} from "./PackEquipOutcome";
import {packGearKey,type PackEquipReceipt} from "./pack-success-model";
import {gearComparison,gearLabels,gearSlots} from "./gear-comparison-model";

type Command=(op:CampaignCommand,id?:string|number,slot?:ItemSlot)=>boolean;
export function GearWorkshop({j,call,change,onTab}:{j:Journey;call:Command;change?:PackEquipReceipt|null;onTab?:()=>void}) {
 const [slot,setSlot]=useState<ItemSlot>("weapon"),[chosen,setChosen]=useState<number|null>(null);
 const index=chosen??Math.max(0,j.equipment[slot]),d=gearComparison(j,slot,index),m=d.materials;
 const reader=useRef<HTMLDivElement>(null),receipt=change?.slot===slot?change:null;
 useLayoutEffect(()=>{if(reader.current)reader.current.scrollTop=0;},[slot,index,receipt?.id]);
 return <div className="gear-workshop pf-satchel">
  <div className="pf-tabs gear-tabs" aria-label="制作配装类别">
   {gearSlots.map(k=><button type="button" key={k} data-gear-category={k} aria-pressed={slot===k} onClick={()=>chooseTactileTab(slot,k,setSlot,()=>setChosen(null),onTab)}>{gearLabels[k]}</button>)}
  </div>
  <div className="gear-studio">
   <div className="gear-catalog" aria-label={gearLabels[slot]+"目录"}>{ITEMS[slot].map((name,i)=>{
    const own=j.owned[slot].includes(i),worn=j.equipment[slot]===i;return <button type="button" className="gear-option" key={i}
      data-item={slot+"-"+i} aria-pressed={i===index} onClick={()=>setChosen(i)}>
      {change?.key===packGearKey(slot,i)&&<EquipInk key={change.id} receipt={change}/>}
      <EquipmentIcon slot={slot} index={i}/><span><b>{name}</b><small>{worn?"佩戴中":own?"已拥有":"查看取得条件"}</small></span>
    </button>;
   })}</div>
   <article className="gear-work-card" aria-label={ITEMS[slot][index]+"详情"} aria-live="polite">
    <div className="gear-work-reading" ref={reader} role="region" aria-label="装备说明和材料" tabIndex={0}>
     {receipt&&<EquipReadout receipt={receipt}/>}
     <GearComparison j={j} slot={slot} index={index}/>
     {!d.owned&&m&&<div className="gear-supply" aria-label="制作材料" data-recipe-ready={d.canCraft}>
      <div className="gear-supply-head"><b>制作需要</b><small>{d.canCraft?"材料齐全":"材料不足"}</small></div>
      {([{id:"island",name:m.resource,a:m.primary,unit:"份",item:{kind:"material",island:m.island}},
         {id:"crystal",name:"涟漪晶",a:m.crystal,unit:"枚",item:{kind:"crystal"}}] as const).map(r=><div className="gear-ingredient" key={r.id}
            data-ingredient={r.id} data-have={r.a.have} data-need={r.a.need} data-missing={r.a.missing}>
       <InventoryGlyph item={r.item}/><span>{r.name}<small>持有 {r.a.have} / 需要 {r.a.need}</small></span>
       <b className={r.a.missing?"gear-lacking":"gear-enough"}>{r.a.missing?"缺 "+r.a.missing+" "+r.unit:"够用"}</b>
      </div>)}
     </div>}
     {!d.owned&&!m&&<p className="gear-note">{slot==="charm"&&index===5?"完成五岛换物后回晨苔岛交给阿壳，不在制作台消耗材料。":"随旅途取得，无制作配方。"}</p>}
     {slot==="charm"&&<details className="gear-tea"><summary>暖茶觉醒</summary>
       <p>先取得「{ITEMS.charm[3]}」，再用赤枫琥珀 3 份、涟漪晶 2 枚，把茶壶上限从 2 口升到 3 口。</p>
       <button type="button" disabled={j.awakened||!j.owned.charm.includes(3)||j.materials["red-maple"]<3||j.crystals<2} onClick={()=>call("awaken")}>
        {j.awakened?"茶壶已觉醒":"觉醒茶壶"}
       </button>
     </details>}
    </div>
    <div className="gear-actions">
     {d.owned?
      <button type="button" data-gear-action="equip" disabled={d.isWorn} onClick={()=>call(slot==="hat"?"hat":"equip",index,slot)}>
       {d.isWorn?"正在佩戴":"装备此物"}
      </button>:
      <button type="button" data-gear-action="craft" disabled={!d.canCraft} onClick={()=>call("craft",index,slot)}>
       {m?d.canCraft?"制作此物":"材料不足，暂不能制作":"无制作配方"}
      </button>}
     {slot==="hat"&&j.equipment.hat>=0&&<button type="button" className="gear-secondary" data-gear-action="remove" onClick={()=>call("hat",-1,"hat")}>摘下纸帽</button>}
    </div>
   </article>
  </div>
 </div>;
}
