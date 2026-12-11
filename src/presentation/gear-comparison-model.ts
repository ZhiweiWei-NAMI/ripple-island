import {CHARM_EFFECTS,ITEMS,NAMES,OUTER,RESOURCES,type ItemSlot,type Journey} from "../game/campaign-types.ts";
import {recipe} from "../game/progression.ts";
import {armorFactor,dealtDamage,receivedDamage,weaponFactor} from "../game/equipment-stats.ts";

export type StatDiffTone = "up" | "same" | "down";

export const gearSlots = ["weapon","armor","charm","hat"] as const;
export const gearLabels: Record<ItemSlot,string> = {weapon:"武器",armor:"护具",charm:"饰品",hat:"纸帽"};
const normalizeSlotIndex = (raw:number|null|undefined,slot:ItemSlot): number =>
  typeof raw==="number"&&Number.isInteger(raw)&&raw>=0&&raw<ITEMS[slot].length?raw:-1;
const combatRank = (slotIndex:number): number => Math.max(0,slotIndex);

export const gearTitle = (slot:ItemSlot,index:number) => {
  const safe=normalizeSlotIndex(index,slot);
  return safe>=0?ITEMS[slot][safe]:(slot==="hat"?"未戴纸帽":"未装备");
};
// Descriptions of the actual worn-item conditions, not promises of new effects.
const charmEffect = [
 CHARM_EFFECTS[0]+"不能隔着障碍采集，产量不变。",
 "用潮盾反弹泡泡、风刃等飞行弹体时额外回 4 点体力；大音钟的环波和近战弹反不加这一项。",
 "破壳重击的基础伤害 +3，实际扣血仍按招式结算。",
 "佩戴时每口茶多回 6 点生命；另可永久觉醒到 3 口，摘下饰品不失去觉醒。",
 "滑翔每秒消耗的体力从 8.3 点降到 7.3 点。",
 "陆上走跑、驾船不给帆时，每秒额外回复约 5.1 点体力。",
] as const;
export const gearEffect = (slot:ItemSlot,index:number) =>
  slot==="charm"?charmEffect[index]:
  slot==="hat"?(index<0?"没有纸帽外观。":"改变头顶外观，不改变攻防。"):null;
export const percent = (value:number) => {
  const safe=Number.isFinite(value)?value:0;
  const rounded=Math.round(safe*1000)/10;
  const clean=Object.is(rounded,-0)?0:rounded;
  return clean.toLocaleString("zh-CN",{maximumFractionDigits:1})+"%";
};
export const signedPercent = (value:number): string => {
  const safe=Number.isFinite(value)?value:0;
  const rounded=Math.round(safe*1000)/10;
  if(Object.is(rounded,-0)||rounded===0)return "0%";
  return (rounded>0?"+":"-")+Math.abs(rounded).toLocaleString("zh-CN",{maximumFractionDigits:1})+"%";
};
export const signedNumber = (value:number): string => {
  const safe=Number.isFinite(value)?Math.round(value):0;
  if(safe===0)return "0";
  return (safe>0?"+":"-")+Math.abs(safe);
};
export const diffTone = (delta:number,higherIsBetter=true): StatDiffTone => {
  if(!Number.isFinite(delta)||Math.abs(delta)<1e-9)return "same";
  return (higherIsBetter?delta>0:delta<0)?"up":"down";
};

export interface GearComparisonStat {
  metric: "attack" | "defense";
  label: string;
  before: number;
  after: number;
  delta: number;
  deltaText: string;
  tone: StatDiffTone;
  sampleBase: number;
  sampleBefore: number;
  sampleAfter: number;
  sampleDelta: number;
  sampleDeltaText: string;
  sampleTone: StatDiffTone;
  subject: string;
  how: string;
}

const m=(have:number,need:number)=>({have,need,missing:Math.max(0,need-have)});
export function gearComparison(j:Journey,slot:ItemSlot,index:number) {
 const worn=normalizeSlotIndex(j.equipment?.[slot],slot);
 const target=normalizeSlotIndex(index,slot);
 const owned=target>=0&&j.owned[slot].includes(target);
 const isWorn=target>=0&&target===worn;
 const r=target>=0?recipe(slot,target):null;
 const materials=r?{
    island:r.island,place:NAMES[r.island],resource:RESOURCES[OUTER.indexOf(r.island)],
    primary:m(j.materials[r.island],r.material),crystal:m(j.crystals,r.crystals)
 }:null;
 let stat: GearComparisonStat | null = null;
 const wornRank=combatRank(worn),targetRank=combatRank(target);
 if(slot==="weapon"){
   const base=12; // A labeled sample input to the actual shared function, not another damage rule.
   const before=weaponFactor(wornRank)-1,after=weaponFactor(targetRank)-1;
   const delta=after-before;
   const sampleBefore=dealtDamage(base,wornRank,j.tone),sampleAfter=dealtDamage(base,targetRank,j.tone);
   const sampleDelta=sampleAfter-sampleBefore;
   stat={metric:"attack",label:"普通挥击 · 武器增伤",before,after,delta,deltaText:signedPercent(delta),tone:diffTone(delta,true),
     sampleBase:base,sampleBefore,sampleAfter,sampleDelta,sampleDeltaText:signedNumber(sampleDelta),sampleTone:diffTone(sampleDelta,true),
     subject:"敌人扣血",how:j.tone==="wind"?"示例已计入疾风调，再按游戏取整。":"示例按当前沉潮调与基础伤害计算。"};
 }
 if(slot==="armor"){
   const base=24;
   const before=1-armorFactor(wornRank),after=1-armorFactor(targetRank);
   const delta=after-before;
   const sampleBefore=receivedDamage(base,wornRank,j.tone,j.assist,j.blessing),
     sampleAfter=receivedDamage(base,targetRank,j.tone,j.assist,j.blessing);
   const sampleDelta=sampleAfter-sampleBefore;
   stat={metric:"defense",label:"护具本身 · 减伤",before,after,delta,deltaText:signedPercent(delta),tone:diffTone(delta,true),
     sampleBase:base,sampleBefore,sampleAfter,sampleDelta,sampleDeltaText:signedNumber(sampleDelta),sampleTone:diffTone(sampleDelta,false),
     subject:"自己扣血",how:"示例含当前"+(j.tone==="tide"?"沉潮调":"疾风调")+(j.assist?"和 "+Math.min(3,j.blessing)+" 层护佑":"，未开启护佑")+"，再按游戏取整。"};
 }
 const statusTone: StatDiffTone = isWorn?"same":stat?stat.tone:"same";
 const statusLabel = isWorn
   ?"当前已穿戴 · 持平（0）"
   :stat
     ?(stat.tone==="up"?(slot==="weapon"?"攻击提升":"防御提升"):stat.tone==="down"?(slot==="weapon"?"攻击下降":"防御下降"):"攻防持平（0）")
     :"攻防持平（0）";
 return {
   slot,index:target,worn,currentName:gearTitle(slot,worn),targetName:gearTitle(slot,target),
   owned,isWorn,statusLabel,statusTone,materials,stat,
   canCraft:!owned&&!!materials&&!materials.primary.missing&&!materials.crystal.missing
 };
}
