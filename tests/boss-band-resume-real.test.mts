import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Cmd, Diary } from "../src/game/simulation.ts";
import { bossBandStore, shellSlotState } from "../src/presentation/boss-band-model.ts";
import { button, input, route } from "./route-tools.ts";

// A6's native three-seal Purple diary, then actual player walking, boarding,
// sailing to Moon, disembarking and walking to the Moon boss door. No edited
// inventory/flags or mid-fight positions. The immutable diary came from the
// public CampaignGame serializer; it begins outside the optional rematch.
const raw = readFileSync(new URL("./fixtures/earned-uid004-rematch-gate.json", import.meta.url));
assert.equal(createHash("sha256").update(raw).digest("hex"),
  "e314f7a849f6bbea29db490bdd53224f4871908570d460ce0e0d1572ef758b95");
const earned = JSON.parse(raw.toString()) as Diary;
await readyPhysics();
const evidence: Record<string, unknown> = {};
function record(g: CampaignGame) {
  let emit = () => {}, detach = () => {}, shown: ReturnType<typeof bossBandStore> | null = null;
  let previous: string[] = [];
  const starts: {tick: number; slot: number}[] = [];
  const view = () => {
    const v = shown?.read();
    if (!v) return null;
    const { layers, maxLayers, hp, echo, flying } = v;
    const slots = layers === null ? [] : Array.from({length: maxLayers}, (_, i) => shellSlotState(i+1, layers, flying));
    return {layers, maxLayers, hp, echo, flying, slots};
  };
  const collect = () => {
    const s = view()?.slots ?? [];
    for (const [i, state] of s.entries()) if (state === "breaking" && previous[i] !== state)
      starts.push({tick: g.state.tick, slot: i+1});
    previous = s;
  };
  const mount = () => {
    shown = bossBandStore(g, cb => {emit = cb; return () => {emit = () => {};};});
    detach = shown.subscribe(collect);
    collect();
  };
  const unmount = () => {detach();shown = null;previous = [];};
  const sample = () => {emit();collect();};
  return {mount, unmount, view, sample, starts};
}
type Watch = ReturnType<typeof record>;
function play(g: CampaignGame, w: Watch, n: number, x=0, heldAttack=false) {
  for (let i=0;i<n;i++) {
    const edges = new Set<Cmd>(heldAttack && i === 0 ? ["attack"] : []);
    g.step(input({x, heldAttack, edges})); w.sample();
  }
}
function begin(g: CampaignGame, diary=earned){
  assert(g.load(diary));g.start();
  const w=record(g);w.mount();
  assert.equal(g.state.context?.id,"boss");assert.equal(w.view(),null);
  button(g,"interact");w.sample();
  assert(g.state.moonRematch);
  assert.deepEqual(w.view(),{layers:2,maxLayers:2,hp:120,echo:120,flying:0,slots:["whole","whole"]});
  return w;
}
function crackFirst(g: CampaignGame,w: Watch){
  play(g,w,108,1);             // real D / right stick from the arena spawn
  play(g,w,23,0,true);         // real hold J; the following release commits
  play(g,w,15);
  const e=g.state.events.find(e=>e.armorBreak?.after===1);
  assert(e && e.kind==="break" && e.armorBreak!.cause==="heavy");
  assert.equal(g.state.boss?.foeArmor?.max,2);
  assert.equal(g.state.boss?.foeArmor?.layers,1);
  assert.deepEqual(w.view(),{layers:1,maxLayers:2,hp:83,echo:120,flying:2,slots:["whole","breaking"]});
  return e;
}
function actualFight(g:CampaignGame) {
  const s=g.state,h=s.hero,b=s.boss!;
  return {tick:s.tick,epoch:s.epoch,hero:[h.x,h.z,h.hp,h.stamina],boss:b.id,bossAt:[b.x,b.z],
    hp:b.hp,armor:b.foeArmor?.layers,capacity:b.foeArmor?.max,crystals:g.journey.crystals};
}
test("authentic first plate starts its shatter once; pause/remount settles its empty socket, second hit keeps two; true E reentry resets", () => {
  const g=new CampaignGame("low");
  try {
    const w=begin(g), first=crackFirst(g,w), during=actualFight(g), duringDisplay=w.view();
    assert.deepEqual(w.starts,[{tick:first.tick,slot:2}]);
    const pauseRounds=[];
    for (let k=0;k<2;k++) {
      // The real Pause handler pauses the game and unmounts FieldSurface,
      // including BossBand; Continue mounts a fresh React store.
      g.pause(true);w.unmount();play(g,w,7);
      assert.deepEqual(actualFight(g),during);
      assert.equal(w.view(),null);
      g.pause(false);w.mount();
      assert.deepEqual(actualFight(g),during);
      const restored=w.view();
      assert.deepEqual(restored,{layers:1,maxLayers:2,hp:83,echo:83,flying:0,slots:["whole","empty"]});
      assert.deepEqual(w.starts,[{tick:first.tick,slot:2}]);
      pauseRounds.push({restored,actual:actualFight(g)});
    }
    // Leave the existing combat cadence untouched. A fresh BossBand never
    // retriggers the event even though that live pawn's old break is recent.
    play(g,w,174-g.state.tick);
    assert.deepEqual(w.starts,[{tick:first.tick,slot:2}]);
    play(g,w,23,0,true);play(g,w,15);
    const second=g.state.events.find(e=>e.armorBreak?.after===0);
    assert(second && second.armorBreak!.cause==="heavy");
    const secondView=w.view();
    assert.deepEqual(secondView,{layers:0,maxLayers:2,hp:19,echo:56,flying:1,slots:["breaking","empty"]});
    play(g,w,27);
    const empty=w.view();
    assert.deepEqual(empty,{layers:0,maxLayers:2,hp:19,echo:19,flying:0,slots:["empty","empty"]});
    assert.deepEqual(w.starts,[{tick:first.tick,slot:2},{tick:second.tick,slot:1}]);
    route(g,WORLD.arena.exit,.34);
    assert.equal(g.state.context?.id,"return");
    button(g,"interact");w.sample();assert.equal(g.journey.region,"land");assert.equal(w.view(),null);
    play(g,w,10);assert.equal(g.state.context?.id,"boss");
    button(g,"interact");w.sample();
    assert.notEqual(g.state.epoch,during.epoch);
    const reentered=w.view();
    assert.deepEqual(reentered,{layers:2,maxLayers:2,hp:120,echo:120,flying:0,slots:["whole","whole"]});
    assert.equal(g.journey.crystals,69);assert.deepEqual(w.starts,[{tick:first.tick,slot:2},{tick:second.tick,slot:1}]);
    evidence.live={first:first.tick,second:second.tick,during,duringDisplay,pauseRounds,secondView,empty,reentered,
      reentryGame:actualFight(g),actualAnimationTransitions:w.starts};
  } finally {g.dispose();}
});
test("real diary exported with a falling plate cold-loads safely outside the arena; neither read nor real new E replays", () => {
  const g=new CampaignGame("low"),cold=new CampaignGame("low");
  try {
    const w=begin(g);const first=crackFirst(g,w);
    // Export during a real shatter rather than writing any progress to a fixture.
    const saved=g.diary(), serialized=JSON.stringify(saved);
    assert.equal(g.journey.region,"arena");assert.equal(saved.journey?.region,"land");
    assert.equal(saved.journey?.crystals,69);
    assert(!Object.hasOwn(saved,"bossShellLayers"));assert(!Object.hasOwn(saved,"events"));
    assert.deepEqual(saved.journey?.flags,earned.journey?.flags);
    const back=JSON.parse(serialized) as Diary;assert(cold.load(back));cold.start();
    const n=record(cold);n.mount();assert.equal(cold.journey.region,"land");assert.equal(cold.state.context?.id,"boss");
    assert.equal(n.view(),null);assert.deepEqual(n.starts,[]);
    assert(!cold.state.events.some(e=>e.armorBreak));
    button(cold,"interact");n.sample();
    const restored=n.view();assert.deepEqual(restored,{layers:2,maxLayers:2,hp:120,echo:120,flying:0,slots:["whole","whole"]});
    play(cold,n,29);assert.deepEqual(n.starts,[]);assert(!cold.state.events.some(e=>e.armorBreak));
    assert.equal(cold.journey.crystals,69);
    evidence.cold={lastLiveBreak:first.tick,savedAt:g.state.tick,printedRegion:saved.journey!.region,loadedRegion:"land",
      restored,after29:n.view(),actualAnimationTransitions:n.starts,serializedSha256:createHash("sha256").update(serialized).digest("hex")};
  } finally {g.dispose();cold.dispose();}
});
process.on("exit",()=>{
  const report=process.env.RIPPLE_UID004_RESULT;
  if(report)writeFileSync(report,JSON.stringify(evidence,null,2)+"\n");
});
