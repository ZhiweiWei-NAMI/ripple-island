import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { ARCHIPELAGO, siteOf } from "../src/islands/world.ts";
import { makeCourier } from "../src/actors/courier.ts";
import { CourierPose } from "../src/actors/pose.ts";
import { SprintDust, dustGround } from "../src/fx/SprintDust.ts";
import { hasGroundSprint } from "../src/game/sprint-observation.ts";
import { route, input } from "./route-tools.ts";
await readyPhysics();

test("T-UIF-005 uses the actual running heel, once per committed tick; slower walk, blocked push and stopped frames cannot seed smoke", () => {
  const g = new CampaignGame("low"); g.start();
  const rig = makeCourier(), pose = new CourierPose(rig), dust = new SprintDust(false), quiet = new SprintDust(true);
  const meadow = ARCHIPELAGO["morning-moss"].rooms.find((r) => r.id === "grove")!.at;
  let strikes = 0, peak = 0, movingQuietPeak = 0;
  const all = (f = input()) => {
    const s = g.state;
    g.step(f); pose.update(s); dust.sync(s,pose.sprintFootfalls); quiet.sync(s,pose.sprintFootfalls);
    return s;
  };
  try {
    route(g, meadow, .05);
    for(let t=0;t<9;t++) all();
    assert.equal(dust.mesh.geometry.instanceCount,0);
    for(let t=0;t<17;t++){
      const s=all(input({x:1}));
      assert.equal(hasGroundSprint(s),false);
      assert.equal(dust.mesh.geometry.instanceCount,0);
    }
    for(let t=0;t<8;t++) all();
    for(let t=0;t<36;t++){
      const s=all(input({x:-1,run:true})), f=pose.sprintFootfalls, n=dust.mesh.geometry.instanceCount;
      if(f.mask && n) {
        assert.ok(hasGroundSprint(s));
        assert.equal(f.tick,s.tick);
        for(let i=0;i<2;i++) if(f.mask&(1<<i)){
          const heel=rig.named["moss.hero.heel."+(i===0?"L":"R")].getWorldPosition(new Vector3());
          assert.ok(heel.distanceTo(f.points[i])<1e-10);
          strikes++;
        }
      }
      peak=Math.max(peak,n);
      movingQuietPeak=Math.max(movingQuietPeak,quiet.mesh.geometry.instanceCount);
      dust.sync(s,f);
      assert.equal(dust.mesh.geometry.instanceCount,n);
    }
    assert.ok(strikes>=2);
    assert.ok(peak>=2 && peak<=8);
    assert.ok(movingQuietPeak>=1 && movingQuietPeak<peak);
    assert.equal(dust.mesh.castShadow,false);
    assert.equal(dust.mesh.material.depthTest,true);
    for(let t=0;t<12;t++){
      const s=all();
      assert.equal(hasGroundSprint(s),false);
      assert.equal(dust.mesh.visible,false);
      assert.equal(dust.mesh.geometry.instanceCount,0);
    }
    // Attempt a full sprint into a solid shoreline; movement cannot seed
    // new puffs once post-KCC walking speed has actually stopped.
    for(let t=0;t<120;t++) all(input({x:-1,run:true}));
    assert.ok(g.state.hero.speed<.7);
    assert.equal(hasGroundSprint(g.state),false);
    assert.equal(dust.mesh.visible,false);
  } finally { g.dispose(); rig.dispose(); dust.dispose(); quiet.dispose(); }
});

test("T-UIF-005 moon pools, maple ash/damp floor, paused, sea, and an epoch change reject stale foot contacts", () => {
  const g = new CampaignGame("low"); g.start();
  const s=g.state, j=s.journey!, dust = new SprintDust(false);
  try {
    j.island="moon-shell";
    const moon=siteOf("moon-shell","puzzle")!;
    assert.equal(dustGround(s,moon),null);
    assert.equal(dustGround(s,{x:moon.x+.29,z:moon.z+.35}),null);
    j.island="red-maple";
    const pool=ARCHIPELAGO["red-maple"].landmarks.find(x=>x.id==="mist")!.at;
    assert.equal(dustGround(s,pool),null);
    assert.equal(dustGround(s,ARCHIPELAGO["red-maple"].rooms.find(r=>r.id==="maze")!.at)!==null,true);
    const forgedSample={tick:s.tick,epoch:s.epoch,mask:3,points:[new Vector3(pool.x,0,pool.z),new Vector3(pool.x,0,pool.z)] as const};
    s.paused=true;
    dust.sync(s,forgedSample);
    assert.equal(dust.mesh.visible,false);
    s.paused=false;j.region="sea";j.travel="boat";s.epoch++;
    dust.sync(s,forgedSample);
    assert.equal(dustGround(s,pool),null);
    assert.equal(dust.mesh.geometry.instanceCount,0);
    j.travel="glide";
    dust.sync(s,forgedSample);
    assert.equal(dust.mesh.visible,false);
  } finally { g.dispose(); dust.dispose(); }
});
