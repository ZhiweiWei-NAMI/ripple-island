/** Source of truth is the currently accepted *context ID*, not the wording
 * of a label, the nearest decoration, or the selected quest. */
export type InteractionGlyph="hand"|"talk"|"gather"|"bell"|"chest"|"sail";
export function interactionGlyph(id:string|undefined|null):InteractionGlyph {
 switch(id){
  case "trade":return "talk";
  case "resource":return "gather";
  case "puzzle-1":case "puzzle-2":case "puzzle-3":return "bell";
  case "chest":return "chest";
  case "dock":return "sail";
  default:return id?.startsWith("dock-in:") ? "sail" : "hand";
 }
}
