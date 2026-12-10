import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { FIELD, WORLD } from "../src/game/contract.ts";
import {
  previewRoll,
  touchesRollingBody,
  ROLL,
} from "../src/game/roll-lane.ts";
import { input, button, goSite, route } from "./route-tools.ts";
await readyPhysics();
test("GP05: actual committed roller lane stops at the first named solid, not its old through-rock cone", () => {
  const st = WORLD.arena.covers[1],
    src = { x: st.x + 3, z: st.z },
    q = previewRoll(src, -Math.PI / 2);
  assert.equal(q.near?.id, "stump-south");
  assert.ok(Math.abs(q.to.x - st.x - st.r - ROLL.r - 0.008) < 0.0001);
  assert.ok(
    !touchesRollingBody(q.from, q.to, { x: st.x - st.r - 0.33, z: st.z }),
  );
  const hard = WORLD.arena.covers[0],
    north = previewRoll({ x: hard.x - 2.3, z: hard.z }, Math.PI / 2);
  assert.equal(north.near?.id, "slate-north");
  assert.ok(north.to.x < hard.x - hard.r);
  const free = previewRoll(src, -Math.PI / 2, [hard]);
  assert.equal(free.near, undefined);
  assert.ok(q.to.x - free.to.x > 0.8);
  const west = previewRoll({ x: FIELD.arenaSafeX + 1.45, z: 0 }, -Math.PI / 2);
  assert.ok(west.to.x >= FIELD.arenaSafeX + 0.7 - 0.002);
});
test("GP05: bait the first optional moss roll into the southern stump; traverse its former solid, then leave without damage or free crystals and restore it on reentry", () => {
  const g = new CampaignGame("low");
  g.start();
  goSite(g, "skirmish");
  const ret = { x: g.state.hero.x, z: g.state.hero.z };
  button(g, "interact");
  const s = g.state,
    h = s.hero,
    b = s.adds![0],
    j = g.journey,
    st = WORLD.arena.covers[1],
    crystals = j.crystals,
    hp = b.hp;
  let crash = -1,
    hpAtCrash = 0,
    oldC = 0,
    phaseAt: string = "",
    postMin = 1e3;
  const move = (q: { x: number; z: number }) => {
    const dx = q.x - h.x,
      dz = q.z - h.z,
      l = Math.hypot(dx, dz) || 1,
      m = Math.min(1, l / 0.35);
    g.step(input({ x: (dx / l) * m, z: (dz / l) * m }));
  };
  let pred = 0;
  for (let i = 0; i < 190; i++) {
    move({ x: -1, z: 3.25 });
    let lane = s.addCues?.[0]?.lane;
    if (lane?.near?.id === "stump-south")
      pred = Math.hypot(lane.to.x - lane.from.x, lane.to.z - lane.from.z);
    const e = s.events.findLast((x) => x.kind === "cover-crash");
    if (e) {
      crash = e.tick;
      hpAtCrash = h.hp;
      phaseAt = b.phase;
      assert.equal(e.sourceId, "stump-south");
      assert.equal(e.targetId, b.id);
      assert.ok(Math.abs(Math.hypot(e.x - st.x, e.z - st.z) - st.r) < 0.013);
      assert.ok(
        e.y > 0.07 &&
          e.y < st.h &&
          Math.hypot(e.nx, e.nz) > 0.98 &&
          Math.hypot(e.nx, e.nz) < 1.02,
      );
      break;
    }
  }
  assert.ok(crash > 0 && pred > 0 && pred < 0.8);
  assert.equal(phaseAt, "hurt");
  assert.equal(b.phaseDuration, ROLL.stun);
  assert.equal(b.hp, hp);
  assert.deepEqual(s.openedCovers, ["stump-south"]);
  assert.equal(j.crystals, crystals);
  for (let i = 0; i < 155; i++) {
    move(st);
    postMin = Math.min(postMin, Math.hypot(h.x - st.x, h.z - st.z));
    if (postMin < 0.05) break;
  }
  assert.ok(
    postMin < 0.16,
    "the actual KCC traverses the removed former cylinder",
  );
  const far = { x: st.x + 1.22, z: st.z - 0.24 };
  for (let i = 0; i < 120 && Math.hypot(h.x - far.x, h.z - far.z) > 0.2; i++)
    move(far);
  assert.ok(h.x > st.x + 0.78, "real movement exits across the far lip");
  assert.equal(
    s.events.filter((e) => e.kind === "break" && e.targetId === st.id).length,
    1,
  );
  assert.equal(b.hp, hp);
  for (let i = 0; i < 260 && h.x > -2.5; i++) g.step(input({ x: -1, z: 0.07 }));
  route(g, WORLD.arena.exit, 0.36);
  button(g, "interact");
  assert.equal(j.region, "land");
  assert.ok(Math.hypot(h.x - ret.x, h.z - ret.z) < 0.03);
  const safe = h.hp,
    epoch = s.epoch;
  for (let i = 0; i < 120; i++) g.step(input());
  assert.equal(h.hp, safe);
  assert.equal(s.epoch, epoch);
  assert.equal(j.crystals, crystals);
  assert.deepEqual(s.openedCovers, []);
  button(g, "interact");
  assert.equal(j.region, "arena");
  assert.deepEqual(s.openedCovers, []);
  assert.equal(j.keys.length, 0);
  assert.ok(!j.flags.includes("field:morning-moss"));
  g.dispose();
});
