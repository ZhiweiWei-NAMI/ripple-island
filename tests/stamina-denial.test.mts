import test from "node:test";
import assert from "node:assert/strict";
import { createStaminaDenialWindow, DENIAL_DISPLAY_TICKS } from "../src/presentation/stamina-denial.ts";
import type { Feedback } from "../src/game/contract.ts";

const feed = () => ({ tick: 21, epoch: 3, playing: true, paused: false, hero: { hp: 10 }, events: [] as Feedback[] });
const event = (id: number, kind: Feedback["kind"], update?: Partial<Feedback>): Feedback =>
  ({ id, kind, tick: 21, epoch: 3, source: "hero", target: null, x: 0, y: 0, z: 0, nx: 0, nz: 1, variant: 0, ...update });

test("only a new authored denial colors the gauge, for exactly ten ticks", () => {
  const s = feed(), f = createStaminaDenialWindow(s), denial = event(2, "dodge-denied");
  assert.equal(f.sample(), null);
  s.events.push(event(1, "dodge")); assert.equal(f.sample(), null);
  s.events.push(denial, event(3, "whiff")); assert.equal(f.sample(), denial);
  s.tick += DENIAL_DISPLAY_TICKS - 1; assert.equal(f.sample(), denial);
  ++s.tick; assert.equal(f.sample(), null); assert.equal(f.sample(), null);
});

test("cached, other-epoch, other-source and later events do not revive this warning", () => {
  const s = feed(); s.events.push(event(1, "dodge-denied"));
  const f = createStaminaDenialWindow(s); assert.equal(f.sample(), null);
  s.events.push(event(2, "heavy-start"), event(3, "dodge-denied", { epoch: 2 }),
    event(4, "dodge-denied", { source: "world" }), event(5, "dodge-denied", { tick: 25 }));
  assert.equal(f.sample(), null);
  s.tick = 25; assert.equal(f.sample(), null);
  s.events.push(event(6, "dodge-denied", { tick: 25 })); assert.equal(f.sample()?.id, 6);
  ++s.epoch; s.events = []; assert.equal(f.sample(), null);
});

test("pause, hidden-surface reset and defeat never replay a stale denial", () => {
  const s = feed(), f = createStaminaDenialWindow(s);
  s.events.push(event(1, "dodge-denied")); assert.equal(f.sample()?.id, 1);
  s.paused = true; assert.equal(f.sample(), null);
  s.paused = false; assert.equal(f.sample(), null);
  s.events.push(event(2, "dodge-denied")); assert.equal(f.sample()?.id, 2);
  assert.equal(f.silence(), null); assert.equal(f.sample(), null);
  s.events.push(event(3, "dodge-denied")); s.hero.hp = 0;
  assert.equal(f.sample(), null); s.hero.hp = 10; assert.equal(f.sample(), null);
});
