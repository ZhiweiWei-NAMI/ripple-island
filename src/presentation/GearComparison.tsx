import type {ItemSlot,Journey} from "../game/campaign-types";
import {armorFactor,weaponFactor} from "../game/equipment-stats";
import {EquipmentIcon} from "./equipment";
import {gearComparison,gearEffect,gearLabels,gearTitle,percent} from "./gear-comparison-model";
import "./gear-studio.css";

export function GearComparison({j,slot,index,compact=false}:{j:Journey;slot:ItemSlot;index:number;compact?:boolean}) {
 const d=gearComparison(j,slot,index),stat=d.stat;
 const pair=[{index:d.worn,role:"当前佩戴"},{index:d.index,role:d.isWorn?"这件正在佩戴":"目标打造/对比"}];
 return <section className={"gear-compare"+(compact?" gear-compact":"")} data-gear-compare={slot+":"+d.index}
   data-current-index={d.worn} data-target-index={d.index} data-diff-tone={d.statusTone} data-gear-worn={d.isWorn}
   aria-label={gearLabels[slot]+"当前与目标"}>
   <div className="gear-pair">{pair.map((p,k)=><div key={p.role+k} className={k?"gear-target":"gear-current"}>
    {p.index>=0?<EquipmentIcon slot={slot} index={p.index}/>:<span className="gear-bare" aria-hidden="true">○</span>}
    <span><small>{p.role}</small><strong>{gearTitle(slot,p.index)}</strong></span>
   </div>)}<i className="gear-to" aria-hidden="true">→</i></div>
   <div className="gear-diff-banner" data-diff-tone={d.statusTone} data-gear-worn={d.isWorn}>
    <span className="gear-diff-status">{d.statusLabel}</span>
    {stat&&<span className="gear-delta" data-diff-tone={stat.tone} data-gear-delta={stat.deltaText}>
      {stat.metric==="attack"?"攻击":"防御"} {stat.deltaText}
    </span>}
   </div>
   {stat?<>
    <div className="gear-values"><span>{stat.label}</span>
     <span className="gear-value-pair">
      <b data-gear-before={stat.before}>{slot==="weapon"?"+":""}{percent(stat.before)}</b><i aria-hidden="true">→</i>
      <b data-gear-after={stat.after}>{slot==="weapon"?"+":""}{percent(stat.after)}</b>
     </span>
     <em className="gear-delta" data-diff-tone={stat.tone} data-gear-delta={stat.deltaText}>{stat.deltaText}</em>
    </div>
    <div className="gear-hit"><span>基础伤害 {stat.sampleBase} 的一击：{stat.subject}</span>
     <span className="gear-hit-right">
      <strong data-sample-before={stat.sampleBefore} data-sample-after={stat.sampleAfter}>{stat.sampleBefore} → {stat.sampleAfter}</strong>
      <em className="gear-delta" data-diff-tone={stat.sampleTone} data-sample-delta={stat.sampleDeltaText}>{stat.sampleDeltaText}</em>
     </span>
    </div>
    <p className="gear-note">{!compact&&(slot==="weapon"?
     "武器每级 +"+percent(weaponFactor(1)-weaponFactor(0))+" 普攻伤害。":
     "护具每级 −"+percent(armorFactor(0)-armorFactor(1))+" 基础受伤。")}{stat.how}{slot==="weapon"?" 特技和格挡另算。":""}</p>
   </>:slot==="charm"?
    <dl className="gear-charms">
     {!d.isWorn&&<div><dt>当前效果</dt><dd>{gearEffect(slot,d.worn)}</dd></div>}
     <div><dt>{d.isWorn?"佩戴效果":"换上后"}</dt><dd>{gearEffect(slot,d.index)}</dd></div>
    </dl>:<p className="gear-note">{gearEffect(slot,d.index)}</p>}
 </section>;
}
