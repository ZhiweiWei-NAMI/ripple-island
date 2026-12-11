import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD } from "../src/game/contract.ts";
import { floorLegal, len, readyPhysics } from "../src/game/physics.ts";
import { fight, input, route, button } from "./route-tools.ts";

await readyPhysics();
const raw = readFileSync(new URL("./fixtures/earned-zero-seal-moss-king-gate.json", import.meta.url));
assert.equal(createHash("sha256").update(raw).digest("hex"), "74cc53a39948dba25904b9f5067503ec0b41d33f01243923fb8ed087e38b356c");
const fixture = JSON.parse(raw.toString());
const reward = WORLD.arena.reward;
const exit = WORLD.arena.exit;

function enter() {
  const g = new CampaignGame("low");
  assert.ok(g.load(fixture));
  g.start();
  assert.equal(g.state.context?.id, "boss");
  assert.deepEqual(g.journey.keys, []);
  assert.deepEqual(g.journey.clears, []);
  button(g, "interact");
  assert.equal(g.journey.encounter, "boss");
  assert.equal(g.state.boss?.id, "moss-king");
  assert.equal(g.state.boss?.hp, 104);
  return g;
}
function walkNorthToPedestal(g: CampaignGame) {
  // A normal route along the north shelf, past the actual cover, at 0 seals.
  for (const [x, z] of [[-3.12,-1.65],[-2.55,-3.63],[.6,-4.05],[5.55,-2.9],[5.55,1.75],[4.6,2]])
    route(g, { x, z }, .20);
}
function realDefeat(g: CampaignGame) {
  fight(g);
  const s = g.state, b = s.boss!;
  assert.ok(s.defeated);
  assert.equal(b.phase, "dead");
  assert.equal(b.hp, 0);
  assert.equal(b.phaseT, 0);
  assert.ok(s.events.some(e => e.tick === s.tick && e.epoch === s.epoch &&
    e.source === "hero" && e.targetId === "moss-king" && e.bladeActionId !== undefined &&
    !!e.health && e.health.before > 0 && e.health.after === 0));
  assert.equal(s.events.filter(e => e.kind === "clear" && e.epoch === s.epoch).length, 1);
  assert.deepEqual(g.journey.clears, ["morning-moss"]);
  assert.deepEqual(g.journey.keys, []);
  return s.tick;
}
function walkStep(g: CampaignGame, to: {x:number,z:number}) {
  const h = g.state.hero, dx = to.x-h.x, dz = to.z-h.z, d = Math.hypot(dx,dz);
  const mag = Math.max(.20, Math.min(1, d/.58));
  g.step(input({ x: dx/(d||1)*mag, z: dz/(d||1)*mag }));
}

test("CHK057: E next to the first pedestal still grants nothing while the true Moss King is alive", () => {
  const g = enter();
  try {
    walkNorthToPedestal(g);
    assert.ok(len(g.state.hero, reward) < 1.15);
    assert.equal(g.state.boss?.hp, 104);
    assert.notEqual(g.state.context?.id, "reward");
    button(g, "interact");
    assert.deepEqual(g.journey.keys, []);
    assert.deepEqual(g.journey.clears, []);
    assert.ok(!g.state.events.some(e => e.kind === "claim"));
  } finally { g.dispose(); }
});

test("CHK057: the first playable E after a real near-pedestal death claims one seal, saved through exit and cold load", () => {
  const g = enter();
  try {
    walkNorthToPedestal(g);
    const atDeath = realDefeat(g), s = g.state;
    assert.ok(len(s.hero, reward) < 1.15, "the real lethal contact occurs while hero is already within the pedestal radius");
    for (let n = 0; n < 25 && !["idle","walk"].includes(s.hero.phase); n++) walkStep(g, reward);
    assert.ok(["idle","walk"].includes(s.hero.phase));
    assert.ok(s.tick-atDeath < 32 && len(s.hero,reward) < 1.15);
    const shown = s.context?.id, rev = g.saveRevision;
    button(g, "interact");
    assert.deepEqual(g.journey.keys, ["morning-moss"], `actual E at defeat age ${s.tick-atDeath}, observed prompt: ${shown}`);
    assert.equal(shown, "reward");
    assert.deepEqual(g.journey.skills, ["wind"]);
    assert.equal(g.saveRevision, rev+1);
    assert.equal(s.events.filter(e => e.kind === "claim" && e.epoch === s.epoch).length, 1);
    button(g, "interact");
    assert.equal(g.saveRevision, rev+1);
    assert.equal(s.events.filter(e => e.kind === "claim" && e.epoch === s.epoch).length, 1);

    route(g, exit, .18);
    assert.equal(s.context?.id, "return");
    button(g, "interact");
    assert.equal(g.journey.region, "land");
    assert.equal(g.journey.encounter, null);
    assert.equal(s.boss, null);
    const cold = new CampaignGame("low");
    try {
      assert.ok(cold.load(JSON.parse(JSON.stringify(g.diary()))));
      assert.deepEqual(cold.journey.keys, ["morning-moss"]);
      assert.deepEqual(cold.journey.clears, ["morning-moss"]);
      assert.deepEqual(cold.journey.skills, ["wind"]);
    } finally { cold.dispose(); }
  } finally { g.dispose(); }
});

test("CHK057: physically cross a genuine corpse and retain the arena KCC rim and explicit exit", () => {
  const g = enter();
  try {
    const atDeath=realDefeat(g), s=g.state, b=s.boss!;
    const p = {x:b.x,z:b.z};
    assert.ok(len(s.hero,p) >= 1.18, "live body still enforced separation at lethal contact");
    let firstClear=-1;
    for (let n=0; n<30; n++) {
      walkStep(g,p);
      if(firstClear<0 && len(s.hero,p)<WORLD.metrics.bossRadius) firstClear=s.tick-atDeath;
    }
    assert.ok(firstClear>0 && firstClear<33, "walk into corpse radius before animation grace has elapsed");
    route(g,p,.10);
    assert.ok(len(s.hero,p)<.10, "walked through the actual death footprint, not a placed object");
    assert.ok(len(b,p)<.001, "corpse remained at the location where it was hit");
    route(g,reward,.12);
    button(g,"interact");
    assert.deepEqual(g.journey.keys,["morning-moss"]);

    route(g,exit,.18);
    for(let i=0;i<24;i++) {
      g.step(input({x:-1,run:true}));
      assert.ok(floorLegal("arena",s.hero,WORLD.metrics.heroRadius));
      assert.equal(g.journey.region,"arena");
    }
    assert.equal(s.context?.id,"return");
    button(g,"interact");
    assert.equal(g.journey.region,"land");
    assert.equal(s.boss,null);
  } finally { g.dispose(); }
});
