import test from "node:test";
import assert from "node:assert/strict";
import { bossBandStore, shellSlotState } from "../src/presentation/boss-band-model.ts";
import type { GameState } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { fixture, mount, replay } from "./armor-019-play.ts";
import { button } from "./route-tools.ts";

function watch(game: { state: GameState; bossShellLayers?: number | null }) {
  let send = () => {};
  const store = bossBandStore(game, cb => { send = cb; return () => { send = () => {}; }; });
  const off = store.subscribe(() => {});
  return { read: store.read, step: () => send(), off };
}
const hand = fixture("guard-019-moon.json");
await readyPhysics();

test("boss shield HUD reads the story's live armour, not the optional rematch pawn", () => {
  const r = hand["moon-first-ordinary-block"], game = mount(r, "boss"), feed = watch(game);
  try {
    assert.equal(game.bossShellLayers, null); assert.equal(feed.read(), null);
    button(game, "interact"); feed.step();
    assert.equal(game.state.boss?.foeArmor, undefined);
    assert.equal(game.bossShellLayers, 2); assert.equal(feed.read()?.layers, 2);
    assert.equal(feed.read()?.maxLayers, 2);
    const z = replay(game, r.legs); feed.step();
    assert.ok(z.events.some(e => e.kind === "block" && e.sourceId === "crab-king"));
    assert.equal(feed.read()?.flying, 0); assert.equal(feed.read()?.layers, 2);
  } finally { feed.off(); game.dispose(); }
});

test("misses do not spend crab shields and actual two-plate rematch cannot leak into the next encounter", () => {
  const r = hand["moon-rematch-empty"], game = mount(r, "boss"), feed = watch(game);
  try {
    button(game, "interact"); feed.step(); const full = feed.read();
    assert.equal(full?.hp, 120); assert.equal(full?.echo, 120); assert.equal(full?.layers, 2);
    const wrong = replay(game, r.legs); feed.step();
    assert.ok(wrong.events.some(e => e.kind === "heavy-impact")); assert.ok(!wrong.events.some(e => e.armorBreak));
    assert.equal(feed.read(), full);
    const real = hand["moon-two-plates"]; assert.ok(game.load(real.book)); game.start(); feed.step();
    assert.equal(feed.read(), null); button(game, "interact"); feed.step();
    const hits = replay(game, real.legs); feed.step();
    assert.deepEqual(hits.events.filter(e => e.armorBreak).map(e => e.armorBreak!.after), [1, 0]);
    assert.equal(game.bossShellLayers, 0); assert.equal(feed.read()?.layers, 0);
    assert.ok(game.load(real.book)); game.start(); feed.step(); assert.equal(feed.read(), null);
    button(game, "interact"); feed.step();
    assert.deepEqual([feed.read()?.hp, feed.read()?.echo, feed.read()?.layers, feed.read()?.flying], [120, 120, 2, 0]);
    assert.ok(!Object.hasOwn(game.diary(), "bossShellLayers"));
  } finally { feed.off(); game.dispose(); }
});

test("the real total includes both foxes; the white edge holds, drains, restarts on a second real loss, and clears after the final hit", () => {
  const state = {
    tick: 1, epoch: 4, mode: "arena", journey: { region: "arena", encounter: "boss", island: "red-maple" },
    boss: { id: "red-fox", hp: 65, maxHp: 65 }, adds: [{ id: "gold-fox", hp: 63, maxHp: 63 }],
  } as unknown as GameState;
  const feed = watch({ state }); assert.equal(feed.read()?.max, 128); assert.equal(feed.read()?.count, 2); assert.equal(feed.read()?.layers, null);
  state.tick = 4; state.adds![0].hp = 43; feed.step();
  assert.equal(feed.read()?.hp, 108); assert.equal(feed.read()?.echo, 128);
  state.tick = 14; feed.step(); assert.equal(feed.read()?.echo, 128);
  state.tick = 20; feed.step(); const partial = feed.read()!.echo; assert.ok(partial > 108 && partial < 128);
  state.tick = 21; state.boss!.hp = 0; feed.step(); assert.equal(feed.read()?.alive, 1); assert.equal(feed.read()?.hp, 43);
  assert.ok(feed.read()!.echo > 108 && feed.read()!.echo <= partial);
  state.tick = 49; feed.step(); assert.equal(feed.read()?.echo, 43);
  state.tick = 50; state.adds![0].hp = 0; feed.step(); assert.equal(feed.read()?.hp, 0); assert.equal(feed.read()?.echo, 43);
  state.tick = 77; feed.step(); assert.equal(feed.read(), null);
  state.journey!.encounter = "field"; state.boss!.hp = 54; feed.step(); assert.equal(feed.read(), null); feed.off();
});

test("delayed damage bar holds then drains smoothly on damage, and immediately realigns on heal or boss swap/reset", () => {
  const state = {
    tick: 10, epoch: 1, mode: "arena",
    journey: { region: "arena", encounter: "boss", island: "moon-shell" },
    boss: { id: "crab-king", hp: 120, maxHp: 120 },
  } as unknown as GameState;
  const game = { state, bossShellLayers: 2 as number | null };
  const feed = watch(game);
  try {
    assert.deepEqual([feed.read()?.hp, feed.read()?.echo], [120, 120]);
    // Damage: main HP drops immediately; delayed bar holds for 10 ticks
    state.tick = 12; state.boss!.hp = 80; feed.step();
    assert.equal(feed.read()?.hp, 80); assert.equal(feed.read()?.echo, 120);
    state.tick = 22; feed.step();
    assert.equal(feed.read()?.echo, 120);
    // Mid-drain: echo smoothly catches up
    state.tick = 30; feed.step();
    const mid = feed.read()!.echo;
    assert.ok(mid > 80 && mid < 120);
    // Heal while echo is still draining: echo snaps to healed HP with no stale white overhang
    state.tick = 31; state.boss!.hp = 96; feed.step();
    assert.equal(feed.read()?.hp, 96); assert.equal(feed.read()?.echo, 96);
    // Trigger another damage + shatter, then swap to another boss: both echo and flying reset cleanly
    state.tick = 40; state.boss!.hp = 50; game.bossShellLayers = 1; feed.step();
    assert.equal(feed.read()?.echo, 96); assert.equal(feed.read()?.flying, 2);
    state.tick = 42;
    state.journey!.island = "purple-bell";
    state.boss = { id: "bell-warden", hp: 90, maxHp: 110 } as GameState["boss"];
    game.bossShellLayers = null;
    feed.step();
    assert.equal(feed.read()?.hp, 90);
    assert.equal(feed.read()?.echo, 90);
    assert.equal(feed.read()?.layers, null);
    assert.equal(feed.read()?.maxLayers, 0);
    assert.equal(feed.read()?.flying, 0);
  } finally { feed.off(); }
});

test("armor shield emblems transition cleanly through 2 -> 1 -> 0 shatter states and clear after shatter duration", () => {
  const state = {
    tick: 1, epoch: 2, mode: "arena",
    journey: { region: "arena", encounter: "boss", island: "moon-shell" },
    boss: { id: "crab-king", hp: 120, maxHp: 120 },
  } as unknown as GameState;
  const game = { state, bossShellLayers: 2 as number | null };
  const feed = watch(game);
  try {
    let v = feed.read()!;
    assert.equal(v.layers, 2); assert.equal(v.maxLayers, 2); assert.equal(v.flying, 0);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "whole");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "whole");

    // 2 -> 1: slot 2 enters breaking while slot 1 stays whole
    state.tick = 10; game.bossShellLayers = 1; feed.step();
    v = feed.read()!;
    assert.equal(v.layers, 1); assert.equal(v.flying, 2);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "whole");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "breaking");

    // After 25 ticks, slot 2 settles to empty
    state.tick = 35; feed.step();
    v = feed.read()!;
    assert.equal(v.flying, 0);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "whole");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "empty");

    // 1 -> 0: slot 1 enters breaking while slot 2 stays empty
    state.tick = 40; game.bossShellLayers = 0; feed.step();
    v = feed.read()!;
    assert.equal(v.layers, 0); assert.equal(v.flying, 1);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "breaking");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "empty");

    // After 25 ticks, both slots are empty
    state.tick = 65; feed.step();
    v = feed.read()!;
    assert.equal(v.flying, 0);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "empty");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "empty");

    // Armor regeneration 0 -> 1 restores slot 1 to whole without triggering shatter
    state.tick = 70; game.bossShellLayers = 1; feed.step();
    v = feed.read()!;
    assert.equal(v.layers, 1); assert.equal(v.flying, 0);
    assert.equal(shellSlotState(1, v.layers!, v.flying), "whole");
    assert.equal(shellSlotState(2, v.layers!, v.flying), "empty");
  } finally { feed.off(); }
});

test("negative cases: non-armored bosses omit shield emblems and non-boss encounters hide the banner", () => {
  const state = {
    tick: 1, epoch: 3, mode: "arena",
    journey: { region: "arena", encounter: "boss", island: "moss-cliff" },
    boss: { id: "moss-warden", hp: 100, maxHp: 100 },
  } as unknown as GameState;
  const feed = watch({ state, bossShellLayers: null });
  try {
    // Non-armored boss: banner is visible, shields are omitted
    const bossView = feed.read();
    assert.ok(bossView !== null);
    assert.equal(bossView.layers, null);
    assert.equal(bossView.maxLayers, 0);
    assert.equal(bossView.flying, 0);

    // Non-boss field encounter: banner hidden
    state.tick = 2; state.journey!.encounter = "field"; feed.step();
    assert.equal(feed.read(), null);

    // Non-arena region: banner hidden
    state.tick = 3; state.journey!.encounter = "boss"; state.journey!.region = "land"; feed.step();
    assert.equal(feed.read(), null);

    // Non-arena mode: banner hidden
    state.tick = 4; state.journey!.region = "arena"; state.mode = "title"; feed.step();
    assert.equal(feed.read(), null);

    // Missing boss entity: banner hidden
    state.tick = 5; state.mode = "arena"; state.boss = null; feed.step();
    assert.equal(feed.read(), null);
  } finally { feed.off(); }
});
