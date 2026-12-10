import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics, len } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { savedJourney } from "../src/game/campaign-save.ts";
import { ARCHIPELAGO, sailable } from "../src/islands/world.ts";
import { input, button, goSite, route } from "./route-tools.ts";
import { BERTH_RADIUS, boatCleat } from "../src/game/harbor.ts";
await readyPhysics();

test("GP06 · release within a real buoy gate arrests the skiff; holding the same course passes, throttling pays off, E is still required to land", () => {
  const g = new CampaignGame("low");
  g.start();
  const id = "moon-shell",
    dock = ARCHIPELAGO[id].dock.water,
    land = ARCHIPELAGO[id].dock.land;
  goSite(g, "dock");
  button(g, "interact");
  while (g.journey.transition) g.step(input());
  // Actual 0-seal sea journey from Morning. No decoded velocities, actor placements, or mock docks.
  route(g, dock, 0.23);
  button(g, "interact");
  while (g.journey.transition) g.step(input());
  assert.equal(g.journey.island, id);
  assert.equal(g.journey.region, "land");
  const original = g.diary();
  g.dispose();
  const away = Math.atan2(dock.x - land.x, dock.z - land.z),
    dir = away + Math.PI / 2;
  const center = {
    x: dock.x + 0.55 * Math.sin(away),
    z: dock.z + 0.55 * Math.cos(away),
  };
  const start = {
    x: center.x - 8.75 * Math.sin(dir),
    z: center.z - 8.75 * Math.cos(dir),
  };
  const course = { x: Math.sin(dir), z: Math.cos(dir), run: true };
  for (const action of ["dock", "pass", "castoff"] as const) {
    const q = new CampaignGame("low");
    assert.ok(q.load(original));
    q.start();
    goSite(q, "dock");
    button(q, "interact");
    while (q.journey.transition) q.step(input());
    const s = q.state,
      h = s.hero,
      j = q.journey;
    route(q, start, 0.1);
    for (let t = 0; t < 90; t++) q.step(input());
    let ready = false;
    for (let t = 0; t < 340; t++) {
      const d = len(h, center),
        p =
          d > 1.35
            ? { x: (center.x - h.x) / d, z: (center.z - h.z) / d, run: true }
            : course;
      q.step(input(p));
      if (s.context?.id === "dock-in:" + id && len(h, dock) < 0.76) {
        ready = true;
        break;
      }
    }
    assert.ok(ready);
    assert.ok(h.speed > 8.45);
    assert.ok(!j.mooring);
    const release = { x: h.x, z: h.z, yaw: h.yaw, v: h.speed };
    if (action === "pass") {
      for (let t = 0; t < 76; t++) {
        q.step(input(course));
        assert.ok(!j.mooring);
        assert.equal(j.region, "sea");
      }
      assert.ok(len(release, h) > 7);
      assert.equal(s.context, null);
      const v = h.speed;
      q.step(input());
      assert.ok(!j.mooring);
      assert.ok(
        Math.abs(h.speed - v + 3.3 / 60) < 0.0001,
        "open-sea coasting unchanged",
      );
      button(q, "interact");
      assert.equal(j.region, "sea");
      assert.ok(!j.transition);
    } else {
      q.step(input());
      assert.ok(j.mooring);
      assert.equal(j.mooring.island, id);
      const moored = structuredClone(j.mooring),
        actualEye = moored.anchor;
      assert.ok(Math.abs(len(actualEye, dock) - 1.21) < 1e-7);
      assert.ok(
        len(release, h) <= release.v / 60 + 0.000001 && h.yaw === release.yaw,
        "no catch snap",
      );
      for (let t = 1; t < 76; t++) {
        q.step(input());
        assert.equal(s.context?.id, "dock-in:" + id);
        assert.equal(j.region, "sea");
        assert.ok(sailable(h, 0.42));
        assert.ok(len(actualEye, boatCleat(h,h.yaw,moored.side)) <= moored.length + 0.0001);
      }
      assert.deepEqual(j.mooring?.anchor, actualEye);
      assert.ok(len(h, release) < 0.6 && h.speed < 0.00001);
      const d = q.diary();
      assert.ok(!d.journey!.mooring && savedJourney(d.journey));
      const invalid = structuredClone(d.journey!);
      invalid.mooring = moored;
      assert.ok(!savedJourney(invalid));
      if (action === "castoff") {
        q.step(input(course));
        assert.ok(!j.mooring);
        assert.notEqual(h.speed, 0);
        for (let t = 0; t < 120; t++) q.step(input(course));
        assert.ok(len(h, dock) > BERTH_RADIUS + 2);
        assert.equal(j.region, "sea");
        assert.ok(!j.mooring && !j.transition);
      } else {
        button(q, "interact");
        assert.ok(j.transition && !j.mooring);
        for (let t = 0; t < 22; t++) q.step(input());
        assert.equal(j.region, "land");
        assert.equal(j.island, id);
        assert.equal(j.keys.length, 0);
        assert.ok(len(land, h) < 0.03 && !j.mooring);
      }
    }
    q.dispose();
  }
});
