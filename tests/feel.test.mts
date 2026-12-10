/** Simulation-input tests for player-facing regressions. No game state writes or warps. */
import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { ARCHIPELAGO } from "../src/islands/world.ts";
import { route, input, button, goSite } from "./route-tools.ts";
await readyPhysics();
const tick = (g: CampaignGame, count: number, f = input()) => {
  for (let n = 0; n < count; n++) g.step(f);
};
test("GP01: a full dry-ground counterstep changes direction in <=4 ticks; cardinal/diagonal traction agree and top speed is unchanged", () => {
  const o = ARCHIPELAGO["morning-moss"].rooms.find((r) => r.id === "grove")!.at,
    curves: number[][] = [];
  for (const [x, z] of [
    [1, 0],
    [Math.SQRT1_2, Math.SQRT1_2],
  ]) {
    const g = new CampaignGame("low");
    g.start();
    const h = g.state.hero;
    route(g, o, 0.032);
    tick(g, 30);
    const speed = () => x * h.vx + z * h.vz;
    const go: number[] = [];
    for (let t = 0; t < 18; t++) {
      g.step(input({ x, z, run: true }));
      go.push(speed());
    }
    assert.ok(Math.abs(go.at(-1)! - 4.45) < 0.04);
    curves.push(go);
    const p = h.x * x + h.z * z;
    let over = 0,
      negative = 0,
      cruise = 0;
    for (let t = 1; t <= 18; t++) {
      g.step(input({ x: -x, z: -z, run: true }));
      over = Math.max(over, h.x * x + h.z * z - p);
      if (!negative && speed() < -0.01) negative = t;
      if (!cruise && speed() < -4.45 * 0.9) cruise = t;
    }
    assert.ok(negative > 0 && negative <= 4);
    assert.ok(cruise > 0 && cruise <= 10);
    assert.ok(over < 0.12);
    tick(g, 5);
    assert.ok(Math.hypot(h.vx, h.vz) < 0.03);
    g.dispose();
  }
  assert.ok(Math.abs(curves[0][0] - curves[1][0]) < 0.04);
  assert.ok(curves.every((xs) => xs.findIndex((v) => v > 4.45 * 0.9) <= 5));
});
