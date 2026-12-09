import morning from "./morning-moss/module.ts";
import { ISLAND_IDS, type IslandId, type IslandModuleV1 } from "./contract.ts";
// Central owner only. Missing/unreviewed islands resolve to null; no mock playable slots.
const registered: Readonly<Partial<Record<IslandId, IslandModuleV1>>> =
  Object.freeze({ "morning-moss": morning });
export const listIslandSlots = () =>
  ISLAND_IDS.map((id) => ({
    id,
    status: registered[id]?.status ?? "unregistered",
  }));
export const resolveIsland = (id: IslandId): IslandModuleV1 | null =>
  registered[id] ?? null;
