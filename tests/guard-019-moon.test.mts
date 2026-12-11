import test from "node:test";
import assert from "node:assert/strict";
import {readyPhysics} from "../src/game/physics.ts";
import {WORLD} from "../src/game/contract.ts";
import {CampaignGame} from "../src/game/campaign.ts";
import {button,fight,route} from "./route-tools.ts";
import {fixture,mount,replay} from "./armor-019-play.ts";
import type {Journey} from "../src/game/campaign-types.ts";

const books=fixture("guard-019-moon.json");
await readyPhysics();
const ledger=(j:Journey)=>Object.fromEntries([
  "keys","clears","skills","flags","gathered","visited","tradeStep","ending","postcard",
  "crystals","materials","equipment","owned","attempts","blessing","puzzles","windBeat","ordinaryBeat",
].map(k=>[k,structuredClone(j[k as keyof Journey])]));

test("Moon first play still has wind only, true frontal block and awards the second seal once; two seals cannot rematch",()=>{
  const r=books["moon-first-ordinary-block"],g=mount(r,"boss"),s=g.state;
  try{
    assert.equal(s.context?.label,"进入首领试场");
    const crystals=g.journey.crystals;button(g,"interact");
    assert.equal(s.moonRematch,undefined);assert.equal(s.boss!.hp,120);assert.equal(s.boss!.foeArmor,undefined);
    assert.deepEqual(g.journey.skills,["wind"]);
    const z=replay(g,r.legs);assert.ok(z.events.some(e=>e.kind==="block"&&e.sourceId==="crab-king"));
    fight(g);route(g,WORLD.arena.reward,.08);assert.equal(s.context?.id,"reward");button(g,"interact");
    assert.deepEqual(g.journey.skills,["wind","tide"]);assert.equal(g.journey.crystals,crystals+8);
    route(g,WORLD.arena.exit,.08);button(g,"interact");assert.equal(g.journey.region,"land");assert.equal(s.context?.label,"重访试场");
    button(g,"interact");assert.equal(s.moonRematch,undefined);assert.equal(s.defeated,true);assert.equal(s.boss,null);
    assert.equal(g.journey.crystals,crystals+8);assert.deepEqual(g.journey.keys,["morning-moss","moon-shell"]);
  }finally{g.dispose();}
});

test("Moon true replay emits both exact chips, full vulnerable pause, no repeat on final death, and export restores land without any reward",()=>{
  const r=books["moon-finish-no-prize"],g=mount(r,"boss"),s=g.state;
  try{
    const story=ledger(g.journey);assert.equal(s.context?.label,"练习再战·无奖励");assert.equal(s.moonRematch,undefined);assert.equal(s.boss,null);
    button(g,"interact");assert.equal(s.moonRematch,true);assert.equal(s.boss!.hp,120);assert.equal(s.boss!.foeArmor?.layers,2);
    const z=replay(g,r.legs),receipts=z.events.filter(e=>e.armorBreak);
    assert.deepEqual(receipts.map(e=>[e.targetId,e.armorBreak?.before,e.armorBreak?.after]),[["crab-king",2,1],["crab-king",1,0]]);
    assert.equal(new Set(receipts.map(e=>e.armorBreak?.actionId)).size,2);
    for(const e of receipts){
      assert.ok(z.events.some(h=>h.id===e.armorBreak?.impactEventId&&h.tick===e.tick&&h.kind==="heavy-impact"));
      assert.equal(z.events.filter(h=>h.health?.owner==="crab-king"&&h.tick===e.tick).length,1);
    }
    assert.equal(z.motion.find(m=>m.tick===receipts[1].tick)?.foes[0].duration,150);
    assert.equal(s.boss!.phase,"dead");assert.ok(s.defeated&&s.claimed);
    assert.ok(!z.events.some(e=>["clear","claim","pickup"].includes(e.kind)));assert.deepEqual(g.journey.projectiles,[]);
    route(g,WORLD.arena.reward,.08);assert.notEqual(s.context?.id,"reward");
    const dl=JSON.parse(JSON.stringify(g.diary()));assert.deepEqual(ledger(dl.journey),story);
    assert.equal(dl.journey.encounter,null);assert.equal(dl.journey.region,"land");assert.equal(dl.claimed,true);assert.equal(dl.defeated,true);
    assert.ok(!("moonRematch" in dl)&&!("moonRematch" in dl.journey)&&!("foeArmor" in dl.journey));
    const imported=new CampaignGame("low");
    try{
      assert.ok(imported.load(dl));imported.start();assert.equal(imported.state.boss,null);assert.equal(imported.state.moonRematch,undefined);
      assert.deepEqual(ledger(imported.journey),story);
      button(imported,"interact");assert.equal(imported.state.boss!.hp,120);assert.equal(imported.state.boss!.foeArmor?.layers,2);
    }finally{imported.dispose();}
  }finally{g.dispose();}
});

test("Moon whiff and physical return don't alter armor, story counters or resumable floor",()=>{
  const r=books["moon-rematch-empty"],g=mount(r,"boss"),s=g.state;
  try{
    const stamp=ledger(g.journey);button(g,"interact");const z=replay(g,r.legs);
    assert.ok(z.events.some(e=>e.kind==="heavy-impact"));assert.ok(!z.events.some(e=>e.armorBreak||e.health?.owner==="crab-king"));
    assert.equal(s.boss!.foeArmor?.layers,2);
    route(g,WORLD.arena.exit,.08);assert.equal(s.context?.id,"return");button(g,"interact");
    assert.equal(g.journey.region,"land");assert.equal(s.moonRematch,undefined);assert.equal(s.boss,null);
    assert.deepEqual(ledger(g.journey),stamp);assert.deepEqual(ledger(g.diary().journey!),stamp);
  }finally{g.dispose();}
});

test("a real optional loss cannot farm assistance, and a surviving crab stays open for 150 ticks",()=>{
  const hand=books["moon-two-plates"],game=mount(hand,"boss"),s=game.state;
  try{
    button(game,"interact");const q=replay(game,[...hand.legs,[8,139]]);
    const lost=q.events.find(e=>e.armorBreak?.after===0);
    assert.ok(lost);
    assert.ok(q.motion.filter(x=>x.tick>=lost.tick&&x.tick<lost.tick+150).every(x=>x.foes[0]?.state==="hurt"));
    assert.notEqual(q.motion.find(x=>x.tick===lost.tick+150)?.foes[0]?.state,"hurt");
  }finally{game.dispose();}
  const trial=mount(hand,"boss");
  try{
    assert.ok(trial.command("assist"));assert.equal(trial.journey.assist,true);
    const stored=ledger(trial.journey);button(trial,"interact");
    replay(trial,[[0,106],[8,1550]]);
    assert.equal(trial.journey.region,"land");assert.equal(trial.state.boss,null);assert.equal(trial.state.moonRematch,undefined);
    assert.equal(trial.state.hero.hp,36);assert.deepEqual(ledger(trial.journey),stored);
  }finally{trial.dispose();}
});
