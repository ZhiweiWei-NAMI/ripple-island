import { useState } from "react";
import { useThumbTap } from "./two-thumb-menu";
import type { Modality } from "./pointers";
import type { Journey,CampaignCommand,ItemSlot } from "../game/campaign-types";
import { InventoryGlyph } from "./item-symbol";
import { Satchel } from "./Journal";
import { GearComparison } from "./GearComparison";
import { PACK_GROUPS,readPack,type PackGroup } from "./pack-ledger";
import "./pack-layout.css";
type PackProps={input:Modality;j:Journey;tea:number;canDrink:boolean;drink:()=>void;workbench:boolean;close:()=>void;call:(op:CampaignCommand,value?:number|string,slot?:ItemSlot)=>boolean;};
/** Inventory is read from the currently restored journey on every React render.
 * Equip/craft/drink use the same checked commands as the field and former satchel. */
export function PackInventory({input,j,tea,canDrink,drink,workbench,close,call}:PackProps){
 const thumbTap=useThumbTap(input);
 const [group,setGroup]=useState<PackGroup|"制作">(workbench?"制作":"随身"),[pick,setPick]=useState("");
 const all=readPack(j,tea), visible=all.filter(i=>i.group===group);
 const chosen=visible.find(i=>i.key===pick)||visible[0], equip=chosen?.ref.kind==="gear"?chosen.ref:null;
 const groups=[...PACK_GROUPS,"制作"] as const;
 return <section className="pack" aria-label="可查看和操作的背包">
   <button type="button" className="pack-close" {...thumbTap(close)} aria-label="收起背包，回到游戏" title="收起背包，回到游戏"><span aria-hidden="true">×</span> 收起背包</button>
   <div className="pack-tabs" aria-label="背包分类">{groups.map(g=><button type="button" key={g} aria-pressed={g===group} data-pack-group={g} onClick={()=>{setPick("");setGroup(g);}}>{g==="制作"?"制作配装":g}</button>)}</div>
   {group==="制作"?<Satchel j={j} call={call}/>:<>
     {visible.length===0?<p className="pack-empty">{group==="材料"?"还没有岛上材料。岛上的采集点可以取得。":group==="钥印"?"还没有钥印。先去晨苔岛挑战苔跳王，胜利后拾取。":"这一栏目前没有物品。"}</p>:<div className="pack-layout">
       <div className="pack-items" aria-label={group+"物品清单"}>{visible.map(row=><button type="button" className="pack-tile" data-pack-item={row.key} key={row.key} aria-pressed={chosen?.key===row.key} aria-label={row.name+"，"+row.count+row.unit+(row.equipped?"，已装备":"")} onClick={()=>setPick(row.key)}><span className="pack-art"><InventoryGlyph item={row.ref}/></span><span className="pack-tile-caption"><b>{row.name}</b><small>{row.equipped?"佩戴中 · ":""}{row.count}{row.unit}</small></span></button>)}</div>
       {chosen&&<article className="pack-detail" data-pack-detail={chosen.key} aria-live="polite" aria-label="所选物品详情"><header><span className="pack-detail-art"><InventoryGlyph item={chosen.ref}/></span><div><small>{chosen.group} · 已持有</small><h3>{chosen.name}</h3><strong data-pack-count>{chosen.count} {chosen.unit}</strong></div></header>
         {equip?<GearComparison j={j} slot={equip.slot} index={equip.index} compact/>:<p>{chosen.use}</p>}<p className="pack-origin">{chosen.where}</p>
         {chosen.key==="tea"&&<button type="button" className="pack-use" disabled={!canDrink} onClick={drink}>{!tea?"已喝完":!canDrink?"目前不能饮用":"喝一口并回到游戏"}</button>}
         {equip&&<button type="button" className="pack-use gear-equip-button" disabled={!!chosen.equipped&&equip.slot!=="hat"} onClick={()=>call(equip.slot==="hat"?"hat":"equip",chosen.equipped&&equip.slot==="hat"?-1:equip.index,equip.slot)}>{chosen.equipped?equip.slot==="hat"?"摘下纸帽":"当前已装备":"装备此物"}</button>}
         {chosen.ref.kind==="material"&&<button type="button" className="pack-use" onClick={()=>setGroup("制作")}>查看制作配方</button>}
       </article>}
     </div>}
   </>}
 </section>
}
