import type { IslandId } from "../contract.ts";
import type { Journey } from "../../game/campaign-types.ts";
import { ARCHIPELAGO, type WorldSite } from "../world.ts";

export const MOSS_DEW_ISLAND = "morning-moss" as const;
export const MOSS_DEW_NODE_COUNT = 12 as const;
export const MOSS_DEW_CRYSTALS_PER_NODE = 8 as const;
export const MOSS_DEW_MATERIAL_PER_NODE = 1 as const;

export const mossDewNodeKey = (siteId: string): string =>
  `${MOSS_DEW_ISLAND}:${siteId}`;

export function mossDewSites(): WorldSite[] {
  return ARCHIPELAGO[MOSS_DEW_ISLAND].sites.filter((s) => s.kind === "resource");
}

export function isResourceGathered(
  j: Pick<Journey, "gathered"> | undefined,
  island: IslandId,
  siteId?: string,
): boolean {
  if (!j) return false;
  if (j.gathered.includes(island)) return true;
  if (island === MOSS_DEW_ISLAND && siteId) {
    return j.gathered.includes(mossDewNodeKey(siteId));
  }
  return false;
}

export function gatheredMossDewCount(
  j: Pick<Journey, "gathered"> | undefined,
): number {
  if (!j) return 0;
  const sites = mossDewSites();
  if (j.gathered.includes(MOSS_DEW_ISLAND)) return sites.length;
  return sites.filter((s) => j.gathered.includes(mossDewNodeKey(s.id))).length;
}
