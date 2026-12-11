import {
  OUTER,
  SKILLS,
  BOSS_NAMES,
  ITEMS,
  TRADES,
  RESOURCES,
  type Journey,
  type OuterId,
  type ItemSlot,
} from "./campaign-types.ts";
import {
  MOSS_DEW_CRYSTALS_PER_NODE,
  MOSS_DEW_ISLAND,
  MOSS_DEW_MATERIAL_PER_NODE,
  gatheredMossDewCount,
  isResourceGathered,
  mossDewNodeKey,
  mossDewSites,
} from "../islands/morning-moss/moss-dew-nodes.ts";
export const mark = (j: Journey, flag: string) => {
  if (j.flags.includes(flag)) return false;
  j.flags.push(flag);
  return true;
};
/** Count committed ordinary swings only. Guard, charged blows and rejected inputs never enter here. */
export function advanceWindBeat(j: Journey): boolean {
  if (!j.skills.includes("wind")) return false;
  j.windBeat = j.windBeat === 2 ? 0 : j.windBeat === 1 ? 2 : 1;
  return j.windBeat === 0;
}
export function grantSeal(j: Journey, id: OuterId) {
  const i = OUTER.indexOf(id);
  if (j.keys.includes(id) || !j.clears.includes(id) || i !== j.keys.length)
    return false;
  j.keys.push(id);
  j.skills.push(SKILLS[i]);
  if (SKILLS[i] === "wind") j.windBeat = 0;
  j.crystals += 8;
  mark(j, "patch:" + id);
  return true;
}
export function gather(j: Journey, id: OuterId, siteId?: string) {
  if (id === MOSS_DEW_ISLAND && siteId) {
    if (isResourceGathered(j, id, siteId)) return null;
    j.gathered.push(mossDewNodeKey(siteId));
    j.materials[id] += MOSS_DEW_MATERIAL_PER_NODE;
    j.crystals += MOSS_DEW_CRYSTALS_PER_NODE;
    const done = gatheredMossDewCount(j),
      total = mossDewSites().length;
    if (done >= total && !j.gathered.includes(id)) j.gathered.push(id);
    return (
      RESOURCES[OUTER.indexOf(id)] +
      " ×" +
      MOSS_DEW_MATERIAL_PER_NODE +
      "（" +
      done +
      "/" +
      total +
      "）· 涟漪晶 +" +
      MOSS_DEW_CRYSTALS_PER_NODE
    );
  }
  if (j.gathered.includes(id)) return null;
  j.gathered.push(id);
  j.materials[id] += 12;
  j.crystals += 8;
  return RESOURCES[OUTER.indexOf(id)] + " ×12 · 涟漪晶 +8";
}
export function exchange(j: Journey, id: OuterId) {
  const i = j.tradeStep;
  if (i >= 6) return null;
  const route = [...OUTER, "morning-moss"];
  if (route[i] !== id) return null;
  j.tradeStep++;
  mark(j, "trade:" + i);
  if (i === 3) delete j.bellParcelGuide; // The sugar jar has actually left the bag.
  if (i === 5 && !j.owned.charm.includes(5)) j.owned.charm.push(5);
  return TRADES[i];
}
export function recipe(slot: ItemSlot, i: number) {
  if (!Number.isInteger(i) || i < 0 || i >= ITEMS[slot].length) return null;
  if ((slot === "weapon" || slot === "armor") && i > 0)
    return { island: OUTER[i - 1], material: 2, crystals: 2 };
  if (slot === "charm" && i > 0 && i < 5)
    return { island: OUTER[Math.min(4, i)], material: 2, crystals: 1 };
  if (slot === "hat") return { island: OUTER[i], material: 1, crystals: 1 };
  return null;
}
export function craft(j: Journey, slot: ItemSlot, i: number) {
  const r = recipe(slot, i);
  if (
    !r ||
    j.owned[slot].includes(i) ||
    j.materials[r.island] < r.material ||
    j.crystals < r.crystals
  )
    return false;
  j.materials[r.island] -= r.material;
  j.crystals -= r.crystals;
  j.owned[slot].push(i);
  return true;
}
export function awaken(j: Journey) {
  if (
    j.awakened ||
    !j.owned.charm.includes(3) ||
    j.materials["red-maple"] < 3 ||
    j.crystals < 2
  )
    return false;
  j.materials["red-maple"] -= 3;
  j.crystals -= 2;
  j.awakened = true;
  j.teaMax = 3;
  return true;
}
