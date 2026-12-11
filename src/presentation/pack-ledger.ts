import { ITEMS, NAMES, OUTER, RESOURCES, SKILL_NAMES, TRADES, type ItemSlot, type Journey, type OuterId } from "../game/campaign-types.ts";
import { TALKERS } from "../game/npc-dialogue.ts";
import { recipe } from "../game/progression.ts";
import type { ItemRef } from "./item-symbol";
import { gearEffect } from "./gear-comparison-model.ts";
export const PACK_GROUPS=["材料","换物","装备","纸帽","钥印"] as const;
export type PackGroup=typeof PACK_GROUPS[number];
export const PACK_GROUP_LABEL:Record<PackGroup,string>={材料:"特产素材",换物:"换物关键件",装备:"装备打造",纸帽:"纸帽收集",钥印:"五岛印记"};
export type PackTradeClue={
  readonly step:number;
  readonly total:number;
  readonly fromIsland:OuterId;
  readonly fromIslandName:string;
  readonly fromKeeper:string;
  readonly holderClue:string;
  readonly nextIsland:OuterId|null;
  readonly nextIslandName:string|null;
  readonly nextKeeper:string|null;
  readonly completed:boolean;
  readonly summary:string;
};
export type PackRow={key:string;group:PackGroup;ref:ItemRef;name:string;count:number;unit:string;use:string;where:string;equipped?:boolean;recipes?:readonly string[];tradeClue?:PackTradeClue};
const SLOTS=(["weapon","armor","charm","hat"] as const);
const NAMES_SLOT:Record<ItemSlot,string>={weapon:"武器",armor:"护具",charm:"饰品",hat:"纸帽"};
const TRADE_TOTAL=TRADES.length-1;
const TRADE_HOLDER_CLUES:readonly string[]=[
  "在晨苔岛从阿壳摊前接下；月贝岛潮边爱泡水的青蛙正等着它漂回去。",
  "在月贝岛从青蛙手里换来；紫钟岛守钟的音痴钟壳兽总嫌自己敲钟跑调，正缺合拍搭档。",
  "在紫钟岛由音痴钟壳兽赠出；赤枫岛爱炫耀又嘴馋的偷糖小狐狸最惦记这一口甜。",
  "在赤枫岛从偷糖小狐狸处换得；风灯岛工坊里的修灯学徒正缺韧筋纸翼来修风灯架。",
  "在风灯岛由修灯学徒亲手缝成；送回晨苔岛交给最初托付接力的阿壳即可完成闭环。",
];
const TRADE_STEP_SUMMARIES:readonly string[]=[
  "带到月贝岛交给青蛙后，背包里的这件换物会换成下一棒信物。",
  "带到紫钟岛交给音痴钟壳兽后，可换取紫钟岛的下一棒信物。",
  "带到赤枫岛交给偷糖小狐狸后，继续推进五岛换物接力。",
  "带到风灯岛交给修灯学徒后，可换回送往晨苔岛的最后一棒回礼。",
  "这是五岛换物接力的最后一棒，送回晨苔岛交给阿壳即可完成闭环并获赠终极信物。",
];
function buildActiveTradeClue(stepIndex:number):PackTradeClue{
  const fromIsland=OUTER[stepIndex];
  const nextIsland=OUTER[stepIndex+1]??OUTER[0];
  return {
    step:stepIndex+1,
    total:TRADE_TOTAL,
    fromIsland,
    fromIslandName:NAMES[fromIsland],
    fromKeeper:TALKERS[fromIsland].name,
    holderClue:TRADE_HOLDER_CLUES[stepIndex],
    nextIsland,
    nextIslandName:NAMES[nextIsland],
    nextKeeper:TALKERS[nextIsland].name,
    completed:false,
    summary:TRADE_STEP_SUMMARIES[stepIndex],
  };
}
const COMPLETED_TRADE_CLUE:PackTradeClue={
  step:TRADES.length,
  total:TRADE_TOTAL,
  fromIsland:"morning-moss",
  fromIslandName:NAMES["morning-moss"],
  fromKeeper:TALKERS["morning-moss"].name,
  holderClue:"将海风午睡眼罩送回晨苔岛后，由阿壳亲手赠出的五岛换物终点信物。",
  nextIsland:null,
  nextIslandName:null,
  nextKeeper:null,
  completed:true,
  summary:"五岛换物接力已全部闭环，无需再前往其他岛屿交付。",
};
export function packEmptyMessage(group:PackGroup,j:Journey):string{
  if(group==="换物"){
    return j.tradeStep>=TRADES.length
      ? "五岛换物接力已全部完成，晨苔岛阿壳赠出的「"+TRADES[TRADES.length-1]+"」已收在「装备打造」中。"
      : "目前还没有换物关键件。去晨苔岛和阿壳搭话，即可开启五岛换物接力。";
  }
  if(group==="纸帽") return "还没有纸帽。可到「装备打造」的纸帽配方制作。";
  if(group==="钥印") return "还没有钥印。先去晨苔岛挑战苔跳王，胜利后拾取。";
  return "这一栏目前没有物品。";
}
/** A read model, never a second inventory: only stacks actually held in the journey,
 * the live tea supply, and genuinely owned equipment. Recipes stay in the workbench. */
export function readPack(j:Journey,tea:number):PackRow[]{
  const rows:PackRow[]=[
    {key:"tea",group:"材料",ref:{kind:"tea"},name:"海盐柠檬茶",count:tea,unit:"口",use:"受伤时喝一口，恢复"+(j.equipment.charm===3?43:37)+"点生命，最多回到满血。",where:"在岛上的休息处可以重新装满。当前茶壶上限 "+j.teaMax+" 口。"},
    {key:"crystal",group:"材料",ref:{kind:"crystal"},name:"涟漪晶",count:j.crystals,unit:"枚",use:"与岛上材料一起用于制作武器、护具、饰品或纸帽。",where:"采集、机关奖励和外岛钥印都能带来涟漪晶。"},
  ];
  if(j.tradeStep>0&&j.tradeStep<TRADES.length){
    const i=j.tradeStep-1;
    const tradeClue=buildActiveTradeClue(i);
    rows.push({
      key:"trade:"+i,
      group:"换物",
      ref:{kind:"trade",step:i},
      name:TRADES[i],
      count:1,
      unit:"件",
      use:"下一站："+tradeClue.nextIslandName+"（"+tradeClue.nextKeeper+"）。"+tradeClue.summary,
      where:"来源："+tradeClue.fromIslandName+" · "+tradeClue.fromKeeper+"（换物第 "+tradeClue.step+"/"+tradeClue.total+" 棒）",
      tradeClue,
    });
  }
  OUTER.forEach((id,i)=>{
    if(j.materials[id]>0){
      const products=SLOTS.flatMap(slot=>ITEMS[slot].filter((_,n)=>recipe(slot,n)?.island===id));
      rows.push({key:"material:"+id,group:"材料",ref:{kind:"material",island:id},name:RESOURCES[i],count:j.materials[id],unit:"份",use:"用于岛上装备制作。",where:NAMES[id]+"的采集材料。未制作时不会从背包里扣除。",recipes:products});
    }
    if(j.keys.includes(id)) rows.push({key:"seal:"+id,group:"钥印",ref:{kind:"seal",island:id},name:NAMES[id]+"钥印",count:1,unit:"枚",use:"已取得「"+SKILL_NAMES[i]+"」，钥印会一直保留；集齐五枚可前往中心灯塔。",where:"在"+NAMES[id]+"击败守卫后拾取。"});
  });
  for(const slot of SLOTS) for(const n of j.owned[slot]){
    const name=ITEMS[slot][n];if(!name)continue;
    const use=slot==="charm"?(gearEffect(slot,n)??""):slot==="hat"?"戴上后改变头顶纸帽的外观，也可以在这里摘下。":slot==="armor"?"作为当前护具穿戴；不同护具影响受到的伤害。":"作为当前武器挥击；不同武器影响打出的伤害。";
    const ingredients=recipe(slot,n);
    const isFinalTradeCharm=slot==="charm"&&n===5;
    const origin=ingredients ? "配方用料："+NAMES[ingredients.island] : isFinalTradeCharm ? "晨苔岛 · 阿壳赠出的换物终点信物" : "启程时随身携带";
    rows.push({
      key:"gear:"+slot+":"+n,
      group:slot==="hat"?"纸帽":"装备",
      ref:{kind:"gear",slot,index:n},
      name,
      count:1,
      unit:"件",
      use,
      where:origin+" · "+NAMES_SLOT[slot],
      equipped:j.equipment[slot]===n,
      ...(isFinalTradeCharm?{tradeClue:COMPLETED_TRADE_CLUE}:{}),
    });
  }
  return rows;
}
