import { useLayoutEffect, useRef, useState } from "react";
import { useThumbTap } from "./two-thumb-menu";
import type { PackMenuVoice } from "../fx/audio";
import type { Modality } from "./pointers";
import type { GameState } from "../game/contract";
import { EquipInk, EquipReadout, usePackEquipOutcome } from "./PackEquipOutcome";
import type { Journey,CampaignCommand,ItemSlot } from "../game/campaign-types";
import { InventoryGlyph } from "./item-symbol";
import { Satchel } from "./Journal";
import { GearComparison } from "./GearComparison";
import { percent } from "./gear-comparison-model";
import { armorFactor,weaponFactor } from "../game/equipment-stats";
import { PACK_GROUPS,readPack,type PackGroup } from "./pack-ledger";
import "./pack-layout.css";
type PackProps={input:Modality;state:GameState;j:Journey;playMenu:(voice:PackMenuVoice,tick:number)=>void;tea:number;canDrink:boolean;drink:()=>void;workbench:boolean;close:()=>void;call:(op:CampaignCommand,value?:number|string,slot?:ItemSlot)=>boolean;};
/** Inventory is read from the currently restored journey on every React render.
 * Equip/craft/drink use the same checked commands as the field and former satchel. */
export function PackInventory({input,state,j,tea,canDrink,drink,workbench,close,call,playMenu}:PackProps){
 const thumbTap=useThumbTap(input);
 const { change, submit }=usePackEquipOutcome(state,j,call);
 const [group,setGroup]=useState<PackGroup|"制作">(workbench?"制作":"随身"),[pick,setPick]=useState("");
 const lastPage=useRef<PackGroup|"制作"|null>(null);
 // Runs for the mounted surface or a different committed tab, never for a click
 // which leaves the same tab active, a hover, an equip, or a blocked open.
 useLayoutEffect(()=>{
   if(lastPage.current===group)return;
   const first=lastPage.current===null;
   lastPage.current=group;
   playMenu(first?"ui_open":"ui_tab",state.tick);
 },[group,playMenu,state]);
 const all=readPack(j,tea), visible=all.filter(i=>i.group===group);
 const chosen=visible.find(i=>i.key===pick)||visible[0], equip=chosen?.ref.kind==="gear"?chosen.ref:null;
 const groups=[...PACK_GROUPS,"制作"] as const;
 const columns=input==="touch"?4:5;
 const vacancies=Math.max(1,Math.ceil(visible.length/columns))*columns-visible.length;
 const rule=equip?.slot==="weapon"?"每级武器增伤 +"+percent(weaponFactor(1)-weaponFactor(0))
   :equip?.slot==="armor"?"每级护具减伤 "+percent(armorFactor(0)-armorFactor(1)):null;
 const action=chosen&&(chosen.key==="tea"||!!equip||chosen.ref.kind==="material");
 return <section className="pack" aria-label="可查看和操作的背包">
   <button type="button" className="pack-close" {...thumbTap(close)} aria-label="收起背包，回到游戏" title="收起背包，回到游戏"><span aria-hidden="true">×</span> 收起背包</button>
   <div className="pack-tabs" aria-label="背包分类">{groups.map(g=><button type="button" key={g} aria-pressed={g===group} data-pack-group={g} {...thumbTap(()=>{setPick("");setGroup(g);})}>{g==="制作"?"制作配装":g}</button>)}</div>
   {group==="制作"?<Satchel j={j} call={submit} change={change}/>:<div className="pack-layout">
     <div className="pack-items" role="group" aria-label={group+"口袋"} data-pack-columns={columns}>
       {visible.map(row=><button type="button" className="pack-tile" data-pack-item={row.key} key={row.key}
         aria-pressed={chosen?.key===row.key} aria-label={row.name+"，"+row.count+row.unit+(row.equipped?"，已装备":"")}
         onClick={()=>setPick(row.key)}>
         <span className="pack-pocket">
           {change?.key===row.key&&<EquipInk key={change.id} receipt={change}/>}
           <span className="pack-art"><InventoryGlyph item={row.ref}/></span>
           {row.equipped&&<span className="pack-worn" aria-hidden="true">穿戴中</span>}
           <span className="pack-count" aria-hidden="true">×{row.count}</span>
         </span>
         <span className="pack-tile-caption">{row.name}</span>
       </button>)}
       {Array.from({length:vacancies},(_,i)=><span key={i} className="pack-vacancy" aria-hidden="true"><span className="pack-pocket"/></span>)}
     </div>
     {chosen?<article className="pack-detail" data-pack-detail={chosen.key} aria-live="polite" aria-label="所选物品详情">
       <header>
         <span className="pack-detail-art"><InventoryGlyph item={chosen.ref}/></span>
         <div><small>{chosen.group} · 已持有</small><h3>{chosen.name}</h3><strong data-pack-count>{chosen.count} {chosen.unit}</strong>
           {rule&&<small className="pack-stat-rule">{rule}</small>}</div>
       </header>
       <div className="pack-detail-reading" key={chosen.key}>
         <p className="pack-origin">{chosen.where}</p>
         {equip?<GearComparison j={j} slot={equip.slot} index={equip.index} compact/>:<p>{chosen.use}</p>}
       </div>
       {action&&<footer className="pack-detail-action">
         {equip&&change?.key===chosen.key&&<EquipReadout receipt={change}/>}
         {chosen.key==="tea"&&<button type="button" className="pack-use" disabled={!canDrink} onClick={drink}>{!tea?"已喝完":!canDrink?"目前不能饮用":"喝一口并回到游戏"}</button>}
         {equip&&<button type="button" className="pack-use gear-equip-button" disabled={!!chosen.equipped&&equip.slot!=="hat"} onClick={()=>submit(equip.slot==="hat"?"hat":"equip",chosen.equipped&&equip.slot==="hat"?-1:equip.index,equip.slot)}>{chosen.equipped?equip.slot==="hat"?"摘下纸帽":"当前已装备":"装备此物"}</button>}
         {chosen.ref.kind==="material"&&<button type="button" className="pack-use" onClick={()=>setGroup("制作")}>查看制作配方</button>}
       </footer>}
     </article>:<p className="pack-empty">{group==="材料"?"还没有岛上材料。岛上的采集点可以取得。":group==="钥印"?"还没有钥印。先去晨苔岛挑战苔跳王，胜利后拾取。":"这一栏目前没有物品。"}</p>}
   </div>}
 </section>
}
