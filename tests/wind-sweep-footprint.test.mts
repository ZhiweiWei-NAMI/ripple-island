import assert from "node:assert/strict";
import test from "node:test";
import { sweepFootprintDistanceSquared } from "../src/game/sweep-footprint.ts";
import { RULE,WORLD } from "../src/game/contract.ts";

test("finite sweep uses the nearest point on the fan, including real outer corners",()=>{
  const c={origin:{x:-1.45,z:.29},radius:RULE.sweepReach,yaw:-.606,halfAngle:RULE.sweepHalf};
  const hr=WORLD.metrics.heroRadius;
  const p=(r:number,z:number)=>({x:c.origin.x+r*Math.sin(c.yaw+z),z:c.origin.z+r*Math.cos(c.yaw+z)});
  const D=(r:number,z:number)=>Math.sqrt(sweepFootprintDistanceSquared(c,p(r,z)))-hr;
  assert.ok(Math.abs(D(c.radius+hr+.080,0)-.080)<1e-8);
  assert.ok(Math.abs(D(c.radius+hr-.050,0)+.050)<1e-8);
  const r=2.769,phi=c.halfAngle+.105;
  assert.ok(r<c.radius+hr&&phi<c.halfAngle+Math.asin(hr/r), "old broad tests both accept");
  assert.ok(D(r,phi)>.08&&D(r,-phi)>.08, "actual closest corner doesn't intersect either side");
  assert.ok(D(2.55,c.halfAngle+.092)<-.05,"an intersecting true outer corner still hits");
});

import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { button,input } from "./route-tools.ts";

await readyPhysics();
const tape=JSON.parse(readFileSync(new URL("./fixtures/wind-fan-boundary-matrix.json",import.meta.url),"utf8"));
test("earned Sea Lantern: real mid-fan and corner positives stay, previous off-corner hurt never registers",()=>{
  for(const route of tape.cases){
    const g=new CampaignGame("low");
    try{
      assert.ok(g.load(tape.book));g.start();button(g,"interact");
      const s=g.state;assert.equal(s.boss?.id,"sea-lantern");
      assert.equal(g.journey.encounter,"boss");
      let k="",at=0,checked=0,hits=0;
      for(let t=1;t<=route.tail;t++){
        if(route.keys[at]?.[0]===t-1){k=route.keys[at][1];at++;}
        const x=(k.includes("d")?1:0)-(k.includes("a")?1:0);
        const z=(k.includes("s")?1:0)-(k.includes("w")?1:0),l=Math.max(1,Math.hypot(x,z));
        const before=s.hero.hp;g.step(input({x:x/l,z:z/l}));
        const c=s.cue,b=s.boss!;
        if(c?.kind==="sweep"&&b.phase==="active"&&b.phaseT>=RULE.sweepFirst&&b.phaseT<=RULE.sweepLast){
          checked++;
          for(const q of g.journey.projectiles)assert.ok(Math.hypot(q.x-s.hero.x,q.z-s.hero.z)-q.radius-WORLD.metrics.heroRadius>.60);
          const got=s.events.filter(e=>e.tick===s.tick&&e.kind==="hurt"&&e.health?.owner==="hero");
          assert.ok(got.every(e=>!e.sourceId));hits+=got.length;
        }
        if(t===route.at||t===route.tail){
          assert.equal(c?.kind,"sweep");assert.equal(c?.radius,RULE.sweepReach);
          const edge=Math.sqrt(sweepFootprintDistanceSquared(c!,s.hero))-WORLD.metrics.heroRadius;
          assert.ok(Math.abs(edge-(t===route.at?route.gap:route.lastGap))<.001);
          if(t===route.at)assert.deepEqual([before,s.hero.hp],route.damage);
        }
      }
      assert.equal(checked,RULE.sweepLast-RULE.sweepFirst+1);
      assert.equal(hits,Number(route.damage[0]!==route.damage[1]));
    }finally{g.dispose();}
  }
});
