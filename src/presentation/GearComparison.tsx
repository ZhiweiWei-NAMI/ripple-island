import type {ItemSlot,Journey} from "../game/campaign-types";
import {armorFactor,weaponFactor} from "../game/equipment-stats";
import {EquipmentIcon} from "./equipment";
import {gearComparison,gearEffect,gearLabels,gearTitle,percent} from "./gear-comparison-model";
import "./gear-studio.css";

export function GearComparison({j,slot,index,compact=false}:{j:Journey;slot:ItemSlot;index:number;compact?:boolean}) {
 const d=gearComparison(j,slot,index),stat=d.stat;
 const pair=[{index:d.worn,role:"当前佩戴"},{index,role:d.isWorn?"这件正在佩戴":"比较这件"}];
 return <section className={"gear-compare"+(compact?" gear-compact":"")} data-gear-compare={slot+":"+index}
   data-current-index={d.worn} data-target-index={index} aria-label={gearLabels[slot]+"当前与目标"}>
   <div className="gear-pair">{pair.map((p,k)=><div key={p.role+k} className={k?"gear-target":"gear-current"}>
    {p.index>=0?<EquipmentIcon slot={slot} index={p.index}/>:<span className="gear-bare" aria-hidden="true">○</span>}
    <span><small>{p.role}</small><strong>{gearTitle(slot,p.index)}</strong></span>
   </div>)}<i className="gear-to" aria-hidden="true">→</i></div>
   {stat?<>
    <div className="gear-values"><span>{stat.label}</span>
     <b data-gear-before={stat.before}>{slot==="weapon"?"+":""}{percent(stat.before)}</b><i aria-hidden="true">→</i>
     <b data-gear-after={stat.after}>{slot==="weapon"?"+":""}{percent(stat.after)}</b>
    </div>
    <div className="gear-hit"><span>基础伤害 {stat.sampleBase} 的一击：{stat.subject}</span>
     <strong data-sample-before={stat.sampleBefore} data-sample-after={stat.sampleAfter}>{stat.sampleBefore} → {stat.sampleAfter}</strong>
    </div>
    <p className="gear-note">{!compact&&(slot==="weapon"?
     "武器每级 +"+percent(weaponFactor(1)-weaponFactor(0))+" 普攻伤害。":
     "护具每级 −"+percent(armorFactor(0)-armorFactor(1))+" 基础受伤。")}{stat.how}{slot==="weapon"?" 特技和格挡另算。":""}</p>
   </>:slot==="charm"?
    <dl className="gear-charms">
     {!d.isWorn&&<div><dt>当前效果</dt><dd>{gearEffect(slot,d.worn)}</dd></div>}
     <div><dt>{d.isWorn?"佩戴效果":"换上后"}</dt><dd>{gearEffect(slot,index)}</dd></div>
    </dl>:<p className="gear-note">{gearEffect(slot,index)}</p>}
 </section>;
}
