import { carryPaperPress } from './paper-press';
import {hatPreviewEdge} from './ui-tactile-edges';
import { Fragment, type PropsWithChildren, type ReactNode, type RefObject, useId, useLayoutEffect, useRef, useState } from "react";
import { useThumbTap } from "./two-thumb-menu";
import type { PackMenuVoice } from "../fx/audio";
import type { Modality } from "./pointers";
import type { GameState } from "../game/contract";
import { EquipInk, EquipReadout, usePackEquipOutcome } from "./PackEquipOutcome";
import type { Journey,CampaignCommand,ItemSlot } from "../game/campaign-types";
import { InventoryGlyph } from "./item-symbol";
import { Satchel } from "./Journal";
import { HatMirror } from "./HatMirror";
import { GearComparison } from "./GearComparison";
import { percent } from "./gear-comparison-model";
import { armorFactor,weaponFactor } from "../game/equipment-stats";
import { PACK_GROUPS,PACK_GROUP_LABEL,packEmptyMessage,readPack,type PackGroup } from "./pack-ledger";
import "./pack-layout.css";
import "./hat-mirror.css";
type PackScroll="none"|"down"|"end";
function usePackScroll(ref:RefObject<HTMLDivElement|null>,page:string):PackScroll {
 const [cue,setCue]=useState<{page:string;mark:PackScroll}|null>(null);
 useLayoutEffect(()=>{
  const pane=ref.current;
  if(!page||!pane)return;
  let live=true;
  const read=()=>{
   if(!live||ref.current!==pane)return;
   const max=pane.scrollHeight-pane.clientHeight;
   const mark:PackScroll=pane.clientHeight<=0||max<=1?"none":pane.scrollTop>=max-1?"end":"down";
   setCue(old=>!live||ref.current!==pane||(old?.page===page&&old.mark===mark)?old:{page,mark});
  };
  read();
  const sizes=typeof ResizeObserver==="function"?new ResizeObserver(read):null;
  sizes?.observe(pane);
  if(sizes)for(const child of Array.from(pane.children))sizes.observe(child);
  else window.addEventListener("resize",read);
  pane.addEventListener("scroll",read,{passive:true});
  return()=>{
   live=false;
   pane.removeEventListener("scroll",read);
   sizes?.disconnect();
   if(!sizes)window.removeEventListener("resize",read);
  };
 },[ref,page]);
 return page&&cue?.page===page?cue.mark:"none";
}
const HatSpread=({children}:PropsWithChildren)=><div className="pack-hat-spread">{children}</div>;
type PackProps={heading:ReactNode;back?:()=>void;input:Modality;state:GameState;j:Journey;playMenu:(voice:PackMenuVoice,tick:number)=>void;previewHat:()=>void;tea:number;canDrink:boolean;drink:()=>void;workbench:boolean;close:()=>void;call:(op:CampaignCommand,value?:number|string,slot?:ItemSlot)=>boolean;};
/** Inventory is read from the currently restored journey on every React render.
 * Equip/craft/drink use the same checked commands as the field and former satchel. */
export function PackInventory({heading,back,input,state,j,tea,canDrink,drink,workbench,close,call,playMenu,previewHat}:PackProps){
 const thumbTap=useThumbTap(input);
 const { change, submit }=usePackEquipOutcome(state,j,call);
 const [group,setGroup]=useState<PackGroup|"制作">(workbench?"制作":"材料"),[pick,setPick]=useState("");
 const [fit,setFit]=useState<number|null>(null);
 const preview=useRef<number|null>(null);
 const stageHat=(next:number|null)=>{preview.current=next;setFit(next);};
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
 const chosen=visible.find(i=>i.key===pick)||(group==="纸帽"?visible.find(i=>i.equipped):undefined)||visible[0], equip=chosen?.ref.kind==="gear"?chosen.ref:null;
 const category=group==="制作"?"装备":group;
 const select=(next:PackGroup|"制作")=>{setPick("");stageHat(null);setGroup(next);};
 const shortLabel=(!chosen?"":chosen.key==="tea"?"随身补给":chosen.key==="crystal"?"打造货币":PACK_GROUP_LABEL[chosen.group]);
 const columns=group==="纸帽"?2:input==="touch"?4:5;
 const pockets=useRef<HTMLDivElement>(null), pocketHint=useId();
 const materialReading=useRef<HTMLDivElement>(null), materialHint=useId();
 const heldKinds=visible.filter(row=>row.count>0).length;
 const pocketPage=group==="制作"?"":[group,columns,...visible.map(row=>row.key)].join("|");
 const recipePage=chosen?.ref.kind==="material"&&chosen.recipes?.length?[group,chosen.key].join("|"):"";
 const pocketScroll=usePackScroll(pockets,pocketPage);
 const detailScroll=usePackScroll(materialReading,recipePage);
 const vacancies=Math.max(1,Math.ceil(visible.length/columns))*columns-visible.length;
 const rule=equip?.slot==="weapon"?"每级武器增伤 +"+percent(weaponFactor(1)-weaponFactor(0))
   :equip?.slot==="armor"?"每级护具减伤 "+percent(armorFactor(0)-armorFactor(1)):null;
 const receipt=equip&&change&&change.key===chosen?.key?<EquipReadout receipt={change}/>:null;
 const fitting=group==="纸帽" && !!visible.length;
 const PocketPage=fitting?HatSpread:Fragment;
 const action=chosen&&(chosen.key==="tea"||!!equip||chosen.ref.kind==="material");
 return <>
   <header className="pack-page-header">
     <div className="pack-page-title">{heading}
       <small id={pocketHint} className="pack-scroll-hint" data-pack-scroll-hint={pocketScroll}
         aria-hidden={pocketScroll==="none"}>
         <span className="pack-scroll-signal">{pocketScroll==="end"?"已到底":"向下滚动"}</span>
         <span className="pack-scroll-total"> · 已有 {heldKinds} 种</span>
       </small>
     </div>
     <div className="pack-page-actions">
       {back&&<button type="button" className="pf-back" {...thumbTap(back,carryPaperPress)}><span className="pf-press-label">返回手记</span></button>}
       <button type="button" className="pack-close" {...thumbTap(close,carryPaperPress)} aria-label="收起背包，回到游戏" title="收起背包，回到游戏"><span className="pf-press-label" aria-hidden="true">×</span> 收起背包</button>
     </div>
   </header>
   <section className="pack" aria-label="可查看和操作的行囊">
   <div className="pack-tabs" role="group" aria-label="行囊分类">{PACK_GROUPS.map(g=><button type="button" key={g} aria-pressed={g===category} data-pack-group={g} {...thumbTap(()=>{if(g!==category)select(g);})}><span className="pf-press-label">{PACK_GROUP_LABEL[g]}</span></button>)}</div>
   {category==="装备"&&<div className="pack-forge-tabs" role="group" aria-label="装备打造视图">
     <button type="button" aria-pressed={group==="装备"} data-pack-forge="owned" {...thumbTap(()=>{if(group!=="装备")select("装备");})}><span className="pf-press-label">已持有装备</span></button>
     <button type="button" aria-pressed={group==="制作"} data-pack-forge="recipes" {...thumbTap(()=>{if(group!=="制作")select("制作");})}><span className="pf-press-label">制作配方</span></button>
   </div>}
   {group==="制作"?<div className="pack-recipe-page"><Satchel j={j} call={submit} change={change} onTab={()=>playMenu("ui_tab",state.tick)}/></div>:<div className="pack-layout">
     <PocketPage>
       {fitting&&<HatMirror hat={fit??j.equipment.hat} worn={j.equipment.hat} input={input}/>}
       <div className="pack-items" ref={pockets} role="group" aria-label={PACK_GROUP_LABEL[group]+"口袋"}
         aria-describedby={pocketScroll==="none"?undefined:pocketHint} tabIndex={pocketScroll==="none"?undefined:0}
         data-pack-columns={columns}>
       {visible.map(row=><button type="button" className="pack-tile" data-pack-item={row.key} key={row.key}
         aria-pressed={chosen?.key===row.key} aria-label={row.name+"，"+row.count+row.unit+(row.equipped?"，已装备":"")}
         onClick={()=>{setPick(row.key);if(row.ref.kind==="gear"&&row.ref.slot==="hat"&&hatPreviewEdge(row.ref.index,j.owned.hat,preview.current,j.equipment.hat)){stageHat(row.ref.index);previewHat();}}}>
         <span className="pack-pocket">
           {change?.key===row.key&&<EquipInk key={change.id} receipt={change}/>}
           <span className="pack-art"><InventoryGlyph item={row.ref}/></span>
           {row.equipped&&<span className="pack-worn" aria-hidden="true">穿戴中</span>}
           <span className="pack-count" aria-hidden="true">×{row.count}</span>
         </span>
         <span className="pack-tile-caption">{row.name}</span>
       </button>)}
       {Array.from({length:vacancies},(_,i)=><span key={i} className="pack-vacancy" aria-hidden="true"><span className="pack-pocket"/></span>)}
     </div></PocketPage>
     {chosen?<article className="pack-detail" data-pack-detail={chosen.key} aria-live="polite" aria-label="所选物品详情">
       <header>
         <span className="pack-detail-art" key={chosen.key}><InventoryGlyph item={chosen.ref}/></span>
         <div><small id={recipePage?materialHint:undefined} data-pack-detail-scroll-hint={detailScroll==="none"?undefined:detailScroll}>
           {detailScroll==="none"?shortLabel+" · 已持有":detailScroll==="end"?"已到底":"下滑看配方"}
         </small><h3>{chosen.name}</h3><strong data-pack-count>{chosen.count} {chosen.unit}</strong>
           {rule&&<small className="pack-stat-rule">{rule}</small>}</div>
       </header>
       <div className="pack-detail-reading" role="region" aria-label="物品说明" tabIndex={0}
         ref={recipePage?materialReading:undefined} aria-describedby={detailScroll==="none"?undefined:materialHint}
         key={chosen.key + (input==="touch"&&receipt ? ":" + change?.id : "")}>
         {input==="touch"&&receipt}
         <p className="pack-origin">{chosen.where}</p>
         {equip?<>
           <GearComparison j={j} slot={equip.slot} index={equip.index} compact/>
           {chosen.tradeClue?.completed&&<dl className="pack-trade-clue pack-trade-clue-complete" data-pack-trade-clue="trade:complete" aria-label="换物闭环记录">
             <div><dt>当前持有人</dt><dd data-trade-holder>{chosen.tradeClue.holderClue}</dd></div>
             <div><dt>换物状态</dt><dd data-trade-status>五岛换物已完成</dd></div>
           </dl>}
         </>:chosen.tradeClue?<dl className="pack-trade-clue" data-pack-trade-clue={chosen.key} aria-label="换物线索与下一站">
           <div><dt>当前持有人</dt><dd data-trade-holder>{chosen.tradeClue.holderClue}</dd></div>
           <div><dt>下一站岛屿</dt><dd data-trade-next-island>{chosen.tradeClue.nextIslandName} · 交给 {chosen.tradeClue.nextKeeper}</dd></div>
         </dl>:chosen.recipes?.length?<>
           <p><strong>可用此特产制作</strong></p>
           <ul className="pack-material-recipes" aria-label="可打造装备">
             {chosen.recipes.map(name=><li key={name}>{name}</li>)}
           </ul>
         </>:<p>{chosen.use}</p>}
       </div>
       {action&&<footer className="pack-detail-action">
         {input!=="touch"&&receipt}
         {chosen.key==="tea"&&<button type="button" className="pack-use" disabled={!canDrink} onClick={drink}>{!tea?"已喝完":!canDrink?"目前不能饮用":"喝一口并回到游戏"}</button>}
         {equip&&<button type="button" className="pack-use gear-equip-button" disabled={!!chosen.equipped&&equip.slot!=="hat"} onClick={()=>{if(submit(equip.slot==="hat"?"hat":"equip",chosen.equipped&&equip.slot==="hat"?-1:equip.index,equip.slot)&&equip.slot==="hat")stageHat(null);}}>{chosen.equipped?equip.slot==="hat"?"摘下纸帽":"当前已装备":"装备此物"}</button>}
         {chosen.ref.kind==="material"&&<button type="button" className="pack-use" onClick={e=>{carryPaperPress(e.currentTarget);select("制作");}}>查看制作配方</button>}
       </footer>}
     </article>:<p className="pack-empty">{packEmptyMessage(group,j)}</p>}
   </div>}
 </section></>
}
