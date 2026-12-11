import assert from "node:assert/strict";
import test from "node:test";
import { ISLAND_IDS, type IslandId } from "../src/islands/contract.ts";
import { ARCHIPELAGO } from "../src/islands/world.ts";
import { freshJourney, type Journey } from "../src/game/campaign-types.ts";
import type { GameState } from "../src/game/contract.ts";
import {
  BANNER_HOLD_MS,
  ISLAND_BANNER_MARKS,
  createLandfallBannerTracker,
  resolveIslandBannerEntry,
} from "../src/presentation/landfall-banner-model.ts";

type SimEvent = GameState["events"][number];

function makeState(overrides?: {
  playing?: boolean;
  paused?: boolean;
  epoch?: number;
  journey?: Journey;
  events?: SimEvent[];
}): GameState {
  const journey = overrides?.journey ?? freshJourney();
  return {
    playing: overrides?.playing ?? true,
    paused: overrides?.paused ?? false,
    epoch: overrides?.epoch ?? 1,
    tick: 1,
    journey,
    events: overrides?.events ?? [],
  } as unknown as GameState;
}

function landfallEvent(
  epoch: number,
  from: IslandId,
  to: IslandId,
  via: "boat" | "glide",
  firstVisit: boolean,
): SimEvent {
  return {
    id: epoch,
    tick: epoch * 10,
    epoch,
    kind: "landfall",
    source: "world",
    target: "hero",
    x: 0,
    y: 0,
    z: 0,
    landfall: { from, to, via, firstVisit },
  } as SimEvent;
}

function glideEndEvent(epoch: number, targetId?: string): SimEvent {
  return {
    id: epoch,
    tick: epoch * 10,
    epoch,
    kind: "glide-end",
    source: "hero",
    target: "world",
    targetId,
    x: 0,
    y: 0,
    z: 0,
  } as SimEvent;
}

test("all 5 outer islands and the central lighthouse resolve unique seal marks, titles, and weather subtitles", () => {
  assert.equal(BANNER_HOLD_MS, 2200);
  const shapes = new Set<string>();
  for (const id of ISLAND_IDS) {
    const entry = resolveIslandBannerEntry(id);
    assert.equal(entry.id, id);
    assert.equal(entry.title, ARCHIPELAGO[id].title);
    assert.equal(entry.weather, ARCHIPELAGO[id].weather);
    assert.ok(entry.title.length > 0);
    assert.ok(entry.weather.length > 0);
    assert.ok(entry.ink.startsWith("#"));
    assert.ok(entry.wash.startsWith("#"));
    assert.ok(entry.shape.length > 10);
    assert.ok(!shapes.has(entry.shape), `duplicate SVG silhouette for ${id}`);
    shapes.add(entry.shape);
    assert.ok(ISLAND_BANNER_MARKS[id]);
  }
  assert.equal(shapes.size, 6);
});

test("boat docking on genuinely new islands prints once; returning to the starting island never does", () => {
  const journey = freshJourney();
  const state = makeState({ journey, epoch: 1 });
  const tracker = createLandfallBannerTracker(state);

  const route: IslandId[] = [
    "moon-shell",
    "purple-bell",
    "red-maple",
    "wind-lantern",
    "lighthouse-center",
    "morning-moss",
    "moon-shell", // visited earlier; departure is a different island
  ];

  for (const target of route) {
    const from = journey.island;
    const firstVisit = !journey.visited.includes(target);

    // Sail out into open sea: must NOT trigger while sailing.
    journey.region = "sea";
    journey.travel = "boat";
    state.epoch += 1;
    state.events = [];
    const atSea = tracker.observe(state);
    assert.equal(atSea.ticket, null);

    // Still sailing across multiple ticks: still no banner.
    for (let i = 0; i < 5; i++) {
      const stillAtSea = tracker.observe(state);
      assert.equal(stillAtSea.changed, false);
      assert.equal(stillAtSea.ticket, null);
    }

    // Dock at target island.
    journey.island = target;
    journey.region = "land";
    journey.travel = "foot";
    if (firstVisit) journey.visited.push(target);
    state.epoch += 1;
    state.events = [landfallEvent(state.epoch, from, target, "boat", firstVisit)];

    const arrived = tracker.observe(state);
    if (!firstVisit) {
      assert.deepEqual(arrived, { changed: false, ticket: null });
      continue;
    }
    assert.equal(arrived.changed, true);
    const ticket = arrived.ticket;
    assert.ok(ticket);
    assert.equal(ticket!.island, target);
    assert.equal(ticket!.from, from);
    assert.equal(ticket!.via, "boat");
    assert.equal(ticket!.firstVisit, firstVisit);
    assert.equal(ticket!.title, ARCHIPELAGO[target].title);
    assert.equal(ticket!.weather, ARCHIPELAGO[target].weather);

    // Subsequent ticks on the same island must not re-trigger.
    const sameLand = tracker.observe(state);
    assert.equal(sameLand.changed, false);
    assert.strictEqual(sameLand.ticket, ticket);

    // Clear after hold completes; staying on land keeps it cleared.
    assert.equal(tracker.clear(ticket!), true);
    assert.equal(tracker.current(), null);
    const afterDismiss = tracker.observe(state);
    assert.equal(afterDismiss.changed, false);
    assert.equal(afterDismiss.ticket, null);
  }
});

test("glide landing on a new island triggers via landfall or non-boat glide-end, while water stow to boat never triggers", () => {
  const journey = freshJourney();
  journey.island = "wind-lantern";
  journey.visited.push("wind-lantern");
  const state = makeState({ journey, epoch: 10 });
  const tracker = createLandfallBannerTracker(state);

  // Launch into glide over sea.
  journey.region = "sea";
  journey.travel = "glide";
  state.epoch += 1;
  assert.equal(tracker.observe(state).ticket, null);

  // Water stow to boat: stays at sea and emits glide-end targeting "boat".
  journey.travel = "boat";
  state.events = [glideEndEvent(state.epoch, "boat")];
  assert.equal(tracker.observe(state).ticket, null);

  // Glide again and touch down on lighthouse-center with glide-end (non-boat).
  journey.travel = "glide";
  state.events = [];
  assert.equal(tracker.observe(state).ticket, null);

  journey.island = "lighthouse-center";
  journey.region = "land";
  journey.travel = "foot";
  journey.visited.push("lighthouse-center");
  state.epoch += 1;
  state.events = [glideEndEvent(state.epoch)];

  const landed = tracker.observe(state);
  assert.equal(landed.changed, true);
  assert.equal(landed.ticket?.island, "lighthouse-center");
  assert.equal(landed.ticket?.via, "glide");
  assert.equal(landed.ticket?.title, ARCHIPELAGO["lighthouse-center"].title);
  assert.equal(landed.ticket?.weather, ARCHIPELAGO["lighthouse-center"].weather);
  assert.equal(landed.ticket?.firstVisit, true);
  tracker.clear(landed.ticket!);

  // A different-port arrival via a real glide-end is still a revisit.
  journey.region = "sea";
  journey.travel = "glide";
  state.epoch += 1;
  state.events = [];
  tracker.observe(state);
  journey.island = "wind-lantern";
  journey.region = "land";
  journey.travel = "foot";
  state.epoch += 1;
  state.events = [glideEndEvent(state.epoch)];
  assert.deepEqual(tracker.observe(state), { changed: false, ticket: null });
});

test("first boat ticket needs agreement between the crossing, committed visits, and the actual event", () => {
  for (const row of [
    { knownBefore: true, recordNow: false, first: true },
    { knownBefore: false, recordNow: false, first: true },
    { knownBefore: false, recordNow: true, first: false },
  ]) {
    const j = freshJourney(), s = makeState({ journey: j });
    if (row.knownBefore) j.visited.push("moon-shell");
    j.region = "sea"; j.travel = "boat";
    const tracker = createLandfallBannerTracker(s);
    j.region = "land"; j.travel = "foot"; j.island = "moon-shell";
    if (row.recordNow) j.visited.push("moon-shell");
    s.epoch += 1;
    s.events = [landfallEvent(s.epoch, "morning-moss", j.island, "boat", row.first)];
    assert.deepEqual(tracker.observe(s), { changed: false, ticket: null });
  }
});

test("negative guards: same-island movement, room changes, returning to departure island, pause/pack toggle, opening cover, and tab hide never falsely trigger", () => {
  const journey = freshJourney();
  const state = makeState({ journey, playing: false, paused: false, epoch: 1 });
  const tracker = createLandfallBannerTracker(state);

  // 1. Opening cover (playing === false): never triggers.
  assert.equal(tracker.observe(state).ticket, null);
  state.playing = true;
  assert.equal(tracker.observe(state).ticket, null);

  // 2. Walking / switching rooms within the same island: never triggers.
  for (let step = 0; step < 10; step++) {
    state.tick += 1;
    const obs = tracker.observe(state);
    assert.equal(obs.changed, false);
    assert.equal(obs.ticket, null);
  }

  // 3. Opening and closing pack or pause menu while on land: never triggers.
  state.paused = true;
  assert.equal(tracker.observe(state).ticket, null);
  state.paused = false;
  assert.equal(tracker.observe(state).ticket, null);

  // 4. Sailing out from morning-moss and docking back at morning-moss (same island): never triggers.
  journey.region = "sea";
  journey.travel = "boat";
  state.epoch += 1;
  assert.equal(tracker.observe(state).ticket, null);

  journey.region = "land";
  journey.travel = "foot";
  state.epoch += 1;
  state.events = [landfallEvent(state.epoch, "morning-moss", "morning-moss", "boat", false)];
  assert.equal(tracker.observe(state).ticket, null);

  // 5. Replacing journey object (save/diary load) must not falsely trigger.
  journey.region = "sea";
  journey.travel = "boat";
  state.epoch += 1;
  assert.equal(tracker.observe(state).ticket, null);

  const loadedJourney = freshJourney();
  loadedJourney.island = "moon-shell";
  loadedJourney.visited.push("moon-shell");
  state.journey = loadedJourney;
  state.epoch += 1;
  state.events = [landfallEvent(state.epoch, "morning-moss", "moon-shell", "boat", true)];
  assert.equal(tracker.observe(state).ticket, null);

  // 6. Active banner is dismissed cleanly on pause or hidden tab, and stale ticket clear cannot dismiss a newer ticket.
  loadedJourney.region = "sea";
  loadedJourney.travel = "boat";
  state.epoch += 1;
  state.events = [];
  tracker.observe(state);

  loadedJourney.island = "purple-bell";
  loadedJourney.region = "land";
  loadedJourney.travel = "foot";
  loadedJourney.visited.push("purple-bell");
  state.epoch += 1;
  state.events = [landfallEvent(state.epoch, "moon-shell", "purple-bell", "boat", true)];
  const firstTicket = tracker.observe(state).ticket;
  assert.ok(firstTicket);

  // Tab hidden dismisses immediately.
  const hiddenObs = tracker.observe(state, true);
  assert.equal(hiddenObs.changed, true);
  assert.equal(hiddenObs.ticket, null);
  // Returning to visible on land does not re-trigger.
  assert.equal(tracker.observe(state, false).ticket, null);

  // New crossing produces a new ticket; calling clear(firstTicket) must NOT clear the newer ticket.
  loadedJourney.region = "sea";
  loadedJourney.travel = "boat";
  state.epoch += 1;
  state.events = [];
  tracker.observe(state);

  loadedJourney.island = "red-maple";
  loadedJourney.region = "land";
  loadedJourney.travel = "foot";
  loadedJourney.visited.push("red-maple");
  state.epoch += 1;
  state.events = [landfallEvent(state.epoch, "purple-bell", "red-maple", "boat", true)];
  const secondTicket = tracker.observe(state).ticket;
  assert.ok(secondTicket);
  assert.equal(tracker.clear(firstTicket!), false);
  assert.strictEqual(tracker.current(), secondTicket);

  // Opening pause menu dismisses active banner and unpausing does not re-trigger it.
  state.paused = true;
  assert.equal(tracker.observe(state).ticket, null);
  state.paused = false;
  assert.equal(tracker.observe(state).ticket, null);
});
