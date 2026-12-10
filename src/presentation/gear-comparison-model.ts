import {CHARM_EFFECTS,ITEMS,NAMES,OUTER,RESOURCES,type ItemSlot,type Journey} from "../game/campaign-types.ts";
import {recipe} from "../game/progression.ts";
import {armorFactor,dealtDamage,receivedDamage,weaponFactor} from "../game/equipment-stats.ts";

export const gearSlots = ["weapon","armor","charm","hat"] as const;
export const gearLabels: Record<ItemSlot,string> = {weapon:"武器",armor:"护具",charm:"饰品",hat:"纸帽"};
export const gearTitle = (slot:ItemSlot,index:number) => ITEMS[slot][index] ?? (slot==="hat"?"未戴纸帽":"未装备");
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
export const percent = (value:number) => (Math.round(value*1000)/10).toLocaleString("zh-CN",{maximumFractionDigits:1})+"%";
const m=(have:number,need:number)=>({have,need,missing:Math.max(0,need-have)});
export function gearComparison(j:Journey,slot:ItemSlot,index:number) {
 const worn=j.equipment[slot],owned=j.owned[slot].includes(index),isWorn=index===worn,r=recipe(slot,index);
 const materials=r?{
    island:r.island,place:NAMES[r.island],resource:RESOURCES[OUTER.indexOf(r.island)],
    primary:m(j.materials[r.island],r.material),crystal:m(j.crystals,r.crystals)
 }:null;
 let stat:null|{label:string;before:number;after:number;sampleBase:number;sampleBefore:number;sampleAfter:number;subject:string;how:string}=null;
 if(slot==="weapon"){
   const base=12; // A labeled sample input to the actual shared function, not another damage rule.
   stat={label:"普通挥击 · 武器增伤",before:weaponFactor(worn)-1,after:weaponFactor(index)-1,sampleBase:base,
     sampleBefore:dealtDamage(base,worn,j.tone),sampleAfter:dealtDamage(base,index,j.tone),subject:"敌人扣血",
     how:j.tone==="wind"?"示例已计入疾风调，再按游戏取整。":"示例按当前沉潮调与基础伤害计算。"};
 }
 if(slot==="armor"){
   const base=24;
   stat={label:"护具本身 · 减伤",before:1-armorFactor(worn),after:1-armorFactor(index),sampleBase:base,
     sampleBefore:receivedDamage(base,worn,j.tone,j.assist,j.blessing),sampleAfter:receivedDamage(base,index,j.tone,j.assist,j.blessing),subject:"自己扣血",
     how:"示例含当前"+(j.tone==="tide"?"沉潮调":"疾风调")+(j.assist?"和 "+Math.min(3,j.blessing)+" 层护佑":"，未开启护佑")+"，再按游戏取整。"};
 }
 return {slot,index,worn,owned,isWorn,materials,stat,canCraft:!owned&&!!materials&&!materials.primary.missing&&!materials.crystal.missing};
}
