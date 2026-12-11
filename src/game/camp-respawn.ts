import type { IslandId } from "../islands/contract.ts";
import { ARCHIPELAGO, dist, siteOf, walkable } from "../islands/world.ts";
import { overFishingStone } from "../islands/moon-shell/fishingStone.ts";
import { MAPLE_SPRING_REST } from "../islands/world-data/maple-spring-rest.ts";
import { windBenchBlocks } from "../islands/world-data/wind-rest.ts";
import type { V2 } from "./contract.ts";

export const CAMP_FADE_OUT_TICKS = 54;
export const CAMP_FADE_IN_TICKS = 30;
export const CAMP_RESPAWN_GUARD_TICKS = 60;

export interface CampRespawnTarget {
  island: IslandId;
  kind: "rest" | "dock";
  label: string;
  x: number;
  z: number;
  yaw: number;
}

export interface CampReturnTransition {
  phase: "fade-out" | "fade-in";
  age: number;
  duration: number;
  opacity: number;
  target: CampRespawnTarget;
}

const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smoothstep = (t: number) => t * t * (3 - 2 * t);

/** Smooth fade-out curve [0, 1] during the hero collapse window before relocating to camp. */
export function campFadeOutOpacity(age: number, duration = CAMP_FADE_OUT_TICKS): number {
  const t = clamp01(age / Math.max(1, duration));
  return smoothstep(t);
}

/** Smooth fade-in curve [1, 0] after relocating to camp; guaranteed to reach 0 at completion. */
export function campFadeInOpacity(age: number, duration = CAMP_FADE_IN_TICKS): number {
  const t = clamp01(age / Math.max(1, duration));
  return 1 - smoothstep(t);
}

/** Advance a fade-in camp transition by one fixed tick. Returns undefined once fully visible. */
export function advanceCampFadeIn(t: CampReturnTransition): CampReturnTransition | undefined {
  if (t.phase !== "fade-in") return t;
  const age = t.age + 1;
  if (age >= t.duration) return undefined;
  const opacity = campFadeInOpacity(age, t.duration);
  if (opacity <= 0.001) return undefined;
  return { ...t, age, opacity };
}

/**
 * Pick the nearest safe camp respawn point (rest bench or dock camp) strictly on the current island.
 * Never crosses to another island or lands inside blocked terrain / furniture colliders.
 */
export function selectCampRespawnTarget(
  island: IslandId,
  referencePos: V2,
  flags: readonly string[] = [],
): CampRespawnTarget {
  const space = ARCHIPELAGO[island];
  const candidates: CampRespawnTarget[] = [];

  const rest = siteOf(island, "rest");
  if (rest) {
    const restPos =
      island === "red-maple"
        ? { x: MAPLE_SPRING_REST.standAnchor.x, z: MAPLE_SPRING_REST.standAnchor.z }
        : { x: rest.x, z: rest.z };
    const restYaw = island === "red-maple" ? MAPLE_SPRING_REST.standYaw : 0;
    const legal =
      walkable(island, restPos, 0.32, flags) &&
      (island !== "moon-shell" || !overFishingStone(restPos.x, restPos.z)) &&
      (island !== "wind-lantern" || !windBenchBlocks(rest, restPos, 0.32));
    if (legal) {
      candidates.push({
        island,
        kind: "rest",
        label: rest.label,
        x: restPos.x,
        z: restPos.z,
        yaw: restYaw,
      });
    }
  }

  const dock = space.dock;
  if (walkable(island, dock.land, 0.32, flags)) {
    candidates.push({
      island,
      kind: "dock",
      label: "码头营地",
      x: dock.land.x,
      z: dock.land.z,
      yaw: dock.yaw + Math.PI,
    });
  }

  if (!candidates.length) {
    return {
      island,
      kind: "dock",
      label: "码头营地",
      x: dock.land.x,
      z: dock.land.z,
      yaw: dock.yaw + Math.PI,
    };
  }

  const validRef = Number.isFinite(referencePos.x) && Number.isFinite(referencePos.z);
  if (!validRef) return candidates[0];

  candidates.sort((a, b) => dist(referencePos, a) - dist(referencePos, b));
  return candidates[0];
}
