import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { validDiary } from "../src/game/simulation.ts";
import { WORLD } from "../src/game/contract.ts";
import { watchPurpleHeavyAward } from "../src/presentation/purple-heavy-award.ts";
import { route, button, input } from "./route-tools.ts";

const before = readFileSync(new URL("./fixtures/purple-heavy-before-award.json",import.meta.url));
/* Exported after the normal 147 HP Bell fight, before touching the east altar.
 * No test fabricates a kill, claim event, skill, field position or currency. */
test("a real purple altar claim turns one page; possession, repeats and a restored journal do not",async()=>{
  assert.equal(createHash("sha256").update(before).digest("hex"),"90ef58c1443dd0f78640a4ccef266ecb254e424dc5e734d88a10de0b51cbeb26");
  await readyPhysics(); const g=new CampaignGame("low"), cold=new CampaignGame("low");
  try {
    const diary=JSON.parse(before.toString());assert.ok(validDiary(diary));assert.ok(g.load(diary));g.start();
    const s=g.state, j=g.journey, observe=watchPurpleHeavyAward(s);
    assert.equal(observe(),null);assert.equal(j.keys.length,2);assert.equal(j.crystals,40);
    assert.equal(j.skills.includes("break"),false);assert.equal(s.context?.id,"boss");
    button(g,"interact");assert.equal(observe(),null);
    route(g,WORLD.arena.reward,.39);assert.equal(s.context?.id,"reward");assert.equal(observe(),null);
    for(let k=0;k<40;k++)g.step(input()); // standing still lets the real route sprint fully refill
    assert.equal(s.hero.stamina,100);assert.equal(observe(),null);
    const previous={hp:s.hero.hp,stamina:s.hero.stamina,tea:g.tea};
    button(g,"interact");const claim=s.events.find(e=>e.kind==="claim");assert.ok(claim);
    for(let k=0;k<4;k++)g.step(input()); // several real steps can share one HUD batch
    assert.equal(observe(),claim.id);assert.equal(observe(),null);
    assert.deepEqual(j.keys,["morning-moss","moon-shell","purple-bell"]);
    assert.deepEqual(j.skills,["wind","tide","break"]);assert.equal(j.crystals,48);
    assert.deepEqual({hp:s.hero.hp,stamina:s.hero.stamina,tea:g.tea},previous);
    assert.equal(watchPurpleHeavyAward(s)(),null); // fresh mount on retained old event
    button(g,"interact");assert.equal(observe(),null);assert.equal(j.crystals,48);
    assert.ok(!s.events.some(e=>e.kind==="heavy-start"||e.kind==="heavy-impact"));
    assert.equal(s.events.filter(e=>e.kind==="claim").length,1);
    assert.ok(cold.load(g.diary()));cold.start();const readCold=watchPurpleHeavyAward(cold.state);
    assert.equal(readCold(),null);button(cold,"interact");assert.equal(readCold(),null);
    assert.equal(cold.journey.keys.length,3);assert.equal(cold.journey.crystals,48);
  } finally {g.dispose();cold.dispose();}
});
