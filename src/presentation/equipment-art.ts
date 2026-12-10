import type { ItemSlot } from "../game/campaign-types.ts";

/** Asset identity matches the gameplay catalogue index, not tint or ownership. */
export const EQUIPMENT_ART = {
  weapon: ["wooden-oar-knife", "tide-foldblade", "nacre-lightblade", "bell-toneblade", "maple-emberblade", "wind-flowblade"],
  armor: ["grasswoven-cloak", "moss-pattern-cape", "nacre-shoulders", "resonant-stone-mail", "maple-lacquer-armor", "windchime-feathers"],
  charm: ["paper-fourleaf", "ebb-shell-bell", "tuning-fork", "warm-maple-clasp", "little-tailwind-kite", "weatherleaf-pendant"],
  hat: ["moss-hopper-hat", "backwards-shell-hat", "offkey-bell-hat", "maple-teacup-hat"],
} as const satisfies Record<ItemSlot,readonly string[]>;

export type EquipmentArt = typeof EQUIPMENT_ART[ItemSlot][number];

export const equipmentArtKey = (slot:ItemSlot,index:number):EquipmentArt|undefined =>
  Number.isInteger(index) && index>=0 ? EQUIPMENT_ART[slot][index] : undefined;
