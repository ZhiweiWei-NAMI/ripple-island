import { EquipmentIcon } from "./equipment";
import { ITEMS,NAMES,RESOURCES,TRADES,OUTER,type ItemSlot,type OuterId } from "../game/campaign-types";
export type ItemRef =
  | {kind:"material"|"seal";island:OuterId}
  | {kind:"crystal"|"tea"}
  | {kind:"trade";step:number}
  | {kind:"gear";slot:ItemSlot;index:number};
// Vite resolves these owned repository SVGs at compile time. They never invoke a runtime
// fetch and each SVG's gradients/filters keep their own image scope and original byte stream.
const src = import.meta.glob<string>("../content/shared/item-symbols/*.svg",{eager:true,query:"?raw",import:"default"});
const art:Record<string,string>={};
for (const [path,svg] of Object.entries(src)) art[path.slice(path.lastIndexOf("/")+1,-4)]="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
const mats=["moss-dew","moon-nacre","purple-sound-crystal","maple-amber","wind-lantern-sand"];
const seals=["moss-seal","moon-seal","bell-seal","maple-seal","wind-seal"];
const trades=["frog-float","offkey-conch","bell-honey-jar","flattened-red-pinwheel","sea-breeze-eyemask","weatherleaf-pendant"];
export function itemName(item:ItemRef):string{
  switch(item.kind){case "material":return RESOURCES[OUTER.indexOf(item.island)];case "seal":return NAMES[item.island]+"钥印";case "crystal":return "涟漪晶";case "tea":return "海盐柠檬茶";case "trade":return TRADES[item.step]??"交换物";case "gear":return ITEMS[item.slot][item.index]??"装备";}
}
export function InventoryGlyph({item}:{item:ItemRef}){
  if(item.kind==="gear"&&!(item.slot==="charm"&&item.index===5))return <EquipmentIcon slot={item.slot} index={item.index}/>;
  const key=item.kind==="material"?mats[OUTER.indexOf(item.island)] :item.kind==="seal"?seals[OUTER.indexOf(item.island)] :item.kind==="crystal"?"ripple-crystal":item.kind==="tea"?"sea-salt-lemon-tea":item.kind==="trade"?trades[item.step]:"weatherleaf-pendant";
  return <svg aria-hidden="true" focusable="false" data-item-art={key} viewBox="0 0 128 128" preserveAspectRatio="xMidYMid meet"><image href={art[key]} width="128" height="128" preserveAspectRatio="xMidYMid meet"/></svg>;
}
