import test from "node:test";
import assert from "node:assert/strict";
import { RULE,WORLD,type CombatCue,type V2 } from "../src/game/contract.ts";
import { heroTouchesSweepFootprint,sweepFootprintDistanceSquared } from "../src/game/sweep-footprint.ts";
import { ROLL,previewRoll,touchesRollingBody } from "../src/game/roll-lane.ts";

const H=WORLD.metrics.heroRadius;
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const cap=(v:number,a:number,b:number)=>Math.min(b,Math.max(a,v));
function oracleRadiusAndFence(q:CombatCue,p:V2) {
  const ca=Math.cos(q.yaw),sa=Math.sin(q.yaw),x=p.x-q.origin.x,z=p.z-q.origin.z;
  const fw=x*sa+z*ca,sd=x*ca-z*sa, r2=x*x+z*z;
  // Same bounded shape as the published world fragment, solved independently
  // by its two halfplanes and then both finite side segments, never atan/angle selection.
  if(Math.abs(sd)*Math.cos(q.halfAngle)<=fw*Math.sin(q.halfAngle)) return Math.max(0,Math.sqrt(r2)-q.radius);
  const sq=(u:number)=>{
    const dx=Math.sin(u),dz=Math.cos(u),t=cap(dx*x+dz*z,0,q.radius);
    return (x-dx*t)**2+(z-dz*t)**2;
  };
  return Math.sqrt(Math.min(sq(q.yaw-q.halfAngle),sq(q.yaw+q.halfAngle)));
}
const cases=[
  ["all primary main",RULE.sweepReach,RULE.sweepHalf,false],
  ["Morning field",1.92,RULE.sweepHalf,false],
  ["Moon field",2.24,RULE.sweepHalf,false],
  ["Purple field",2.35,RULE.sweepHalf,false],
  ["Maple field",2.03,RULE.sweepHalf,false],
  ["Wind field",2.32,RULE.sweepHalf,false],
  ["Moon scissor-crab",2.04,.66,true],
] as const;
test("every published finite melee shape matches an independent XZ distance oracle; capped old rules can only remove hits",()=>{
  let tested=0, historicalCornerOnly=0;
  for(const [label,r,half,crab] of cases) {
    const yaw=.329;
    const q:CombatCue={kind:"sweep",origin:{x:-1.455,z:.293},target:{x:0,z:0},yaw,radius:r,distance:r,halfAngle:half,progress:1};
    for(const a of Array.from({length:97},(_,i)=>(i/96-.5)*Math.PI*2).concat([-half-.12,-half-.103,-half,-half+.1,half-.1,half,half+.103,half+.12]))
      for(const d of Array.from({length:65},(_,i)=>(r+.42)*i/64).concat([r+H-.0501,r+H+.0801,r+H-.001])) {
        const p={x:q.origin.x+Math.sin(yaw+a)*d,z:q.origin.z+Math.cos(yaw+a)*d};
        const ref=oracleRadiusAndFence(q,p),gap=ref-H;
        assert.ok(Math.abs(sweepFootprintDistanceSquared(q,p)-ref*ref)<1e-9,label);
        assert.equal(heroTouchesSweepFootprint(q,p),ref*ref<=H*H+1e-10,label);
        for(const shift of [[0,0],[.135051,-.02],[-.135051,.02]]){
          const dx=p.x-q.origin.x-shift[0],dz=p.z-q.origin.z-shift[1];
          const L=Math.hypot(dx,dz),theta=angle(Math.atan2(dx,dz)-yaw);
          const pad=crab?Math.asin(Math.min(.6,H/L)):Math.asin(Math.min(.8,H/Math.max(.45,L)));
          const before=(crab?L<r+H:L<=r+H)&&Math.abs(theta)<=half+pad;
          for(const blade of (crab?[0]:[-1,-.75,-.5,-.25,0,.25,.5,.75,1])){
            const original=before&&(crab||Math.abs(angle(theta-half*blade))<.28+pad);
            const after=original&&heroTouchesSweepFootprint(q,p);
            assert.ok(!after||original,label);
            if(gap>.03){
              assert.equal(after,false,label);
              if(original)historicalCornerOnly++;
            }
            tested++;
          }
        }
      }
  }
  assert.ok(tested>1_100_000&&historicalCornerOnly>100);
});

test("moving roller is still a clipped capsule, not a static finite melee fan",()=>{
  const open=previewRoll({x:-3.3,z:0},Math.PI/2,[]);
  assert.equal(open.halfWidth,ROLL.r);
  const at={x:(open.from.x+open.to.x)/2,z:open.from.z};
  assert.equal(touchesRollingBody(open.from,open.to,{x:at.x,z:at.z+ROLL.r+H+.0801},[]),false);
  assert.equal(touchesRollingBody(open.from,open.to,{x:at.x,z:at.z+ROLL.r+H-.0501},[]),true);
  const rock=WORLD.arena.covers[0],start={x:rock.x-2.0,z:rock.z};
  const stop=previewRoll(start,Math.PI/2);
  assert.equal(stop.near?.id,rock.id);
  assert.equal(touchesRollingBody(stop.from,stop.to,{x:rock.x+rock.r+.025,z:rock.z}),false);
});

import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { button,input } from "./route-tools.ts";

await readyPhysics();
const moon=JSON.parse(readFileSync(new URL("./fixtures/moon-scissor-finite-fan.json",import.meta.url),"utf8"));
test("earned Moon scissor-crab: A6 replica protects +3.982 cm, +8.014 cm is safe, and the true -5.015 cm pinch still deals 11",()=>{
  for(const r of moon.routes) {
    const g=new CampaignGame("low");
    try{
      assert.ok(g.load(moon.book));g.start();assert.equal(g.state.context?.id,"skirmish");
      button(g,"interact");
      const s=g.state;assert.equal(s.adds?.[0].id,"scissor-crab");
      let k="",j=0,count=0,hits:{at:number;before:number;after:number}[]=[],firstCue:V2|undefined;
      for(let t=1;t<=r.close;t++) {
        if(r.keys[j]?.[0]===t-1){k=r.keys[j][1];j++;}
        const x=Number(k.includes("d"))-Number(k.includes("a"));
        const z=Number(k.includes("s"))-Number(k.includes("w"));
        const norm=Math.max(1,Math.hypot(x,z));
        const hp=s.hero.hp;g.step(input({x:x/norm,z:z/norm}));
        const b=s.adds![0],c=s.addCues?.[0];
        if(t===r.warning){
          assert.ok(c && c.kind==="sweep" && !c.lane);
          assert.equal(c.radius,2.04);assert.equal(c.halfAngle,.66);
          firstCue={...c.origin};
        }
        if(t>=r.close-8&&t<=r.close) {
          assert.equal(b.phase,"active");assert.equal(b.phaseT,t-r.close+13);count++;
          assert.deepEqual(c?.origin,firstCue);
          assert.equal(g.journey.projectiles.length,0);
          for(const e of s.events)if(e.tick===s.tick&&e.health?.owner==="hero") {
            assert.equal(e.sourceId,"scissor-crab");
            hits.push({at:t,before:e.health.before,after:e.health.after});
          }
        }
        if(t===r.land) {
          assert.ok(c);
          const signed=oracleRadiusAndFence(c,s.hero)-H;
          assert.ok(Math.abs(signed-r.stats.delta)<.0002);
          assert.ok(Math.abs(Math.hypot(c.origin.x-b.x,c.origin.z-b.z)-r.stats.sourceDeviation)<.0002);
          assert.deepEqual([hp,s.hero.hp],r.stats.damage);
        }
      }
      assert.equal(count,9);
      assert.deepEqual(hits,r.label.endsWith("inner")?[{at:r.land,before:71,after:60}]:[]);
    } finally{g.dispose();}
  }
});
