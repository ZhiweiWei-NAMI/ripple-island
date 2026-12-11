import type { IslandId } from "../islands/contract.ts";
import { ARCHIPELAGO } from "../islands/world.ts";
import type { GameState } from "../game/contract.ts";
import type { Journey } from "../game/campaign-types.ts";

export const BANNER_HOLD_MS = 2200;
export const BANNER_ANIMATION_FAILSAFE_MS = 1600;

export interface IslandBannerMark {
  readonly ink: string;
  readonly wash: string;
  readonly shape: string;
}

export interface IslandBannerEntry extends IslandBannerMark {
  readonly id: IslandId;
  readonly title: string;
  readonly weather: string;
}

// Each island prints its own two-ink motif. These are journal marks, not keys
// or inventory grants. In particular the central lighthouse has no boss key.
export const ISLAND_BANNER_MARKS: Readonly<Record<IslandId, IslandBannerMark>> =
  Object.freeze({
    "morning-moss": {
      ink: "#3a6244",
      wash: "#e1eac4",
      shape:
        "M15 25v-6C9 19 5 16 4 10c6-1 11 2 12 6 1-6 5-10 13-12 0 8-4 14-11 15v6h6l2 3H6l2-3z",
    },
    "moon-shell": {
      ink: "#446b79",
      wash: "#daeae6",
      shape:
        "M3 18C1 13 4 9 8 9c0-5 5-7 9-5 4-2 8 0 9 5 4 1 6 5 4 9L21 26H11zM13 27h7l1 2H12zM8 11l4 9 1-.5-4-9zm7-4 1 13h1V7zm8 3-4 10 1 .5 5-9z",
    },
    "purple-bell": {
      ink: "#695481",
      wash: "#e9e0ef",
      shape:
        "M13 4a3 3 0 0 1 6 0v2c5 1 7 5 7 10 0 3 1 5 3 6v2H3v-2c2-1 4-3 4-6 0-5 2-9 6-10zm1.5.5v1h3v-1a1.5 1.5 0 1 0-3 0zM12 26h8a4.2 4.2 0 0 1-8 0z",
    },
    "red-maple": {
      ink: "#8a5037",
      wash: "#f4ddc0",
      shape:
        "M16 1l3 7 3-2-1 9 5-5 .4 4 5-.5-3 5 2 2-11 4 .7 2.5-3.6-.7-.3 4-2-.1.5-4-5 1 1-3-10-4 2.4-2.4-2.4-4.4 4.3.8 1-3.9 5 4.2-1.4-8.6 3 2z",
    },
    "wind-lantern": {
      ink: "#786037",
      wash: "#efe4bd",
      shape:
        "M14 2h4v3h6v3H8V5h6zM7 10h18l2 3-3 11H8L5 13zm4 2 1 9h2l-1-9zm6 0-.5 9h2l1-9zM10 26h12v2h-5v3h-2v-3h-5z",
    },
    "lighthouse-center": {
      ink: "#88513f",
      wash: "#f4dfbc",
      shape:
        "M16 2l7 6H9zm-5 7h10v6h2v2H9v-2h2zm3 1v4h4v-4zm-2.5 8h9l2 10H9.5zM6 28h20v2H6zM1 9l7 1v3l-7 2zm30 0v6l-7-2v-3z",
    },
  });

export function resolveIslandBannerEntry(island: IslandId): IslandBannerEntry {
  const place = ARCHIPELAGO[island];
  const mark = ISLAND_BANNER_MARKS[island];
  return {
    id: island,
    title: place.title,
    weather: place.weather,
    ink: mark.ink,
    wash: mark.wash,
    shape: mark.shape,
  };
}

export interface SeaCrossing {
  readonly journey: Journey;
  readonly epoch: number;
  readonly from: IslandId;
  readonly via: "boat" | "glide";
  readonly visited: ReadonlySet<IslandId>;
}

export interface LandfallTicket {
  readonly island: IslandId;
  readonly epoch: number;
  readonly from: IslandId;
  readonly via: "boat" | "glide";
  readonly firstVisit: boolean;
  readonly title: string;
  readonly weather: string;
}

export function captureSeaCrossing(s: GameState): SeaCrossing | null {
  const j = s.journey;
  if (!j || !s.playing || s.paused) return null;
  if (j.region !== "sea" || (j.travel !== "boat" && j.travel !== "glide")) {
    return null;
  }
  return {
    journey: j,
    epoch: s.epoch,
    from: j.island,
    via: j.travel,
    visited: new Set(j.visited),
  };
}

export function detectIslandArrival(
  before: SeaCrossing,
  s: GameState,
): LandfallTicket | null {
  const j = s.journey;
  if (
    !j ||
    j !== before.journey ||
    j.region !== "land" ||
    j.travel !== "foot" ||
    s.epoch !== before.epoch + 1 ||
    j.island === before.from ||
    before.visited.has(j.island) ||
    !j.visited.includes(j.island)
  ) {
    return null;
  }
  for (const e of s.events) {
    if (e.epoch !== s.epoch) continue;
    const a = e.landfall;
    if (
      e.kind === "landfall" &&
      e.source === "world" &&
      e.target === "hero" &&
      a?.firstVisit &&
      a.from === before.from &&
      a.to === j.island &&
      a.via === before.via
    ) {
      const place = ARCHIPELAGO[j.island];
      return {
        island: j.island,
        epoch: s.epoch,
        from: before.from,
        via: before.via,
        firstVisit: a.firstVisit,
        title: place.title,
        weather: place.weather,
      };
    }
    // Ordinary glide-to-ground commits a hero->world glide-end *after* the new
    // land layer is installed. A water stow is explicitly targeted at "boat".
    if (
      before.via === "glide" &&
      e.kind === "glide-end" &&
      e.source === "hero" &&
      e.target === "world" &&
      e.targetId !== "boat"
    ) {
      const place = ARCHIPELAGO[j.island];
      return {
        island: j.island,
        epoch: s.epoch,
        from: before.from,
        via: "glide",
        firstVisit: true,
        title: place.title,
        weather: place.weather,
      };
    }
  }
  return null;
}

export interface LandfallObservation {
  readonly changed: boolean;
  readonly ticket: LandfallTicket | null;
}

export interface LandfallBannerTracker {
  reset(state?: GameState): void;
  clear(only?: LandfallTicket): boolean;
  current(): LandfallTicket | null;
  observe(state: GameState, hidden?: boolean): LandfallObservation;
}

export function createLandfallBannerTracker(
  initialState?: GameState,
): LandfallBannerTracker {
  let passage: SeaCrossing | null = initialState
    ? captureSeaCrossing(initialState)
    : null;
  let active: LandfallTicket | null = null;

  const clear = (only?: LandfallTicket): boolean => {
    if (!active || (only && only !== active)) return false;
    active = null;
    return true;
  };

  return {
    reset(state?: GameState) {
      passage = state ? captureSeaCrossing(state) : null;
      active = null;
    },
    clear,
    current() {
      return active;
    },
    observe(state: GameState, hidden = false): LandfallObservation {
      const j = state.journey;
      if (!j || hidden || !state.playing || state.paused) {
        passage = null;
        return { changed: clear(), ticket: null };
      }

      let changed = false;
      if (active && (j.region !== "land" || j.island !== active.island)) {
        changed = clear();
      }

      if (j.region === "sea") {
        if (
          !passage ||
          passage.journey !== j ||
          passage.epoch !== state.epoch ||
          passage.via !== j.travel ||
          passage.from !== j.island
        ) {
          passage = captureSeaCrossing(state);
        }
        return { changed, ticket: active };
      }

      if (!passage) {
        return { changed, ticket: active };
      }

      const arrival = detectIslandArrival(passage, state);
      // Consume this crossing immediately so subsequent ticks on land cannot re-trigger.
      passage = null;
      if (!arrival) {
        return { changed, ticket: active };
      }

      active = arrival;
      return { changed: true, ticket: active };
    },
  };
}
