import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, WORLD } from "../src/game/contract.ts";
import { slamFlinchPoint } from "../src/game/slam-flinch.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();
const book = JSON.parse(fs.readFileSync(new URL("./fixtures/ordinary-combo-replays.json",import.meta.url),"utf8")).back.book;
function replay(pressJ:boolean) {
  const game=new CampaignGame("low"),rows=new Map();
  try {
    assert.ok(game.load(book));game.start();button(game,"interact");
    assert.equal(game.state.boss?.id,"moss-hopper");
    for(let t=1;t<=122;t++) {
      const j=pressJ&&t>=95&&t<=108;
      game.step(input({x:t===95?Math.SQRT1_2:t<95?1:0,z:t===95?Math.SQRT1_2:0,run:true,
        heldAttack:j,edges:new Set(j&&t===95?["attack"]:[])}));
      const s=game.state,foe=s.boss!,h=s.hero,cue=s.cue;
      rows.set(t,{foe:{...foe},h:{...h},cue:cue&&structuredClone(cue),
        events:s.events.filter(e=>e.tick===s.tick)});
    }
    return rows;
  } finally {game.dispose();}
}
test("a genuine airborne hopper hit briefly reverses its KCC, then returns to the same authored attack on time",()=>{
  const cut=replay(true),shadow=replay(false);
  const {foe,h}=cut.get(105),x=foe.x-h.x,z=foe.z-h.z,mag=Math.hypot(x,z);
  const along=(a,b)=>((a.x-b.x)*x+(a.z-b.z)*z)/mag;
  assert.equal(foe.phase,"active");assert.equal(foe.phaseT,14);assert.ok(foe.y>.8);
  assert.deepEqual(cut.get(105).events.find(e=>e.health?.owner==="moss-hopper").health,
    {owner:"moss-hopper", before:24,after:16});
  assert.ok(![...shadow.values()].flatMap(q=>q.events).some(e=>e.health?.owner==="moss-hopper"));
  assert.ok(along(cut.get(106).foe,foe)>.035,"true world reverse, not only relative slowdown");
  const gained=[106,107,108,109].map(t=>along(cut.get(t).foe,shadow.get(t).foe));
  assert.ok(gained[0]>.18&&gained[1]>.14&&gained[2]>.07);
  assert.ok(gained[0]>gained[1]&&gained[1]>gained[2],"the pulse doesn't stack or continue to drift");
  assert.ok(Math.abs(gained[3])<.001,"same horizontal touchdown within the KCC's millimetre tolerance");
  for(let t=105;t<=116;t++) {
    const a=cut.get(t),b=shadow.get(t);
    assert.equal(a.foe.phase,b.foe.phase);assert.equal(a.foe.phaseT,b.foe.phaseT);assert.equal(a.foe.actionId,b.foe.actionId);
    assert.ok(Math.abs(a.foe.y-b.foe.y)<.001);
    assert.deepEqual(a.cue,b.cue);
  }
  assert.equal(cut.get(109).foe.phaseT,RULE.slamImpact);
  assert.equal(cut.get(109).foe.grounded,true);
  const events=(e,kind)=>e.events.find(q=>q.kind===kind);
  const slam=events(cut.get(109),"slam"),unhit=events(shadow.get(109),"slam");
  assert.deepEqual([slam.x,slam.z],[unhit.x,unhit.z]);
  assert.deepEqual(events(cut.get(109),"hurt").health,{owner:"hero",before:100,after:76});
  assert.deepEqual(events(cut.get(109),"hurt").health,events(shadow.get(109),"hurt").health);
});
test("air flinch has a conservative one-step safe return and never crosses a real rock",()=>{
  const hero={x:2,z:-2.5},from={x:.287,z:-2.5},want={...from},next={x:.31,z:-2.5},kick={x:-.19,z:0};
  const north=WORLD.arena.covers[0];
  // With the original obstacle intact, no extra world step can enter it.
  assert.equal(slamFlinchPoint(from,want,next,hero,1.215,kick,[north]),want);
  const open=slamFlinchPoint(from,want,next,hero,1.215,kick,[]);
  assert.ok(open.x<want.x-.14&&open.z===want.z);
  // Even in open space, a blocked return would steal distance from the move.
  assert.equal(slamFlinchPoint({x:0,z:0},{x:.06,z:0},{x:-.18,z:0},{x:-3,z:0},.77,{x:.23,z:0},[]).x,.06);
  // Current hero is never crossed on the way to the proposed world position.
  const p={x:2,z:0};
  assert.equal(slamFlinchPoint({x:1.85,z:0},p,{x:2.04,z:0},{x:2.80,z:0},.77,{x:.22,z:0},[]),p);
});
