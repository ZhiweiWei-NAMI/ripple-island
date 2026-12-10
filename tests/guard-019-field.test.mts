import test from "node:test";
import assert from "node:assert/strict";
import {readyPhysics} from "../src/game/physics.ts";
import {pawn} from "../src/game/simulation.ts";
import {RULE} from "../src/game/contract.ts";
import {chipFoeArmor,foeArmorRaised,newFoeArmor} from "../src/game/foe-armor.ts";
import {button} from "./route-tools.ts";
import {fixture,mount,replay} from "./armor-019-play.ts";

const books=fixture("guard-019-field.json");
await readyPhysics();

test("each real raised face is directional and single-use; death alone does not lose a plate",()=>{
  const a=pawn({x:0,z:0},32,0),b=pawn({x:1,z:0},37,0);
  a.foeArmor=newFoeArmor("bell-skirt");b.foeArmor=newFoeArmor("wind-shield");
  a.phase="windup";a.phaseDuration=56;a.phaseT=13;
  assert.equal(foeArmorRaised(a),false);assert.equal(chipFoeArmor(a,{x:0,z:.71},4,20),undefined);a.phaseT=14;
  assert.equal(chipFoeArmor(a,{x:0,z:-.71},4,20),undefined);assert.equal(a.foeArmor.layers,1);
  assert.deepEqual(chipFoeArmor(a,{x:0,z:.71},4,20),{material:"bell-skirt",before:1,after:0,actionId:4,impactEventId:20,cause:"heavy"});
  assert.equal(chipFoeArmor(a,{x:0,z:.71},4,20),undefined);assert.equal(b.foeArmor.layers,1);
  b.hp=0;b.phase="dead";assert.equal(chipFoeArmor(b,{x:1,z:.71},4,20),undefined);assert.equal(b.foeArmor.layers,1);
});

for(const [label,id,material,hp,damage,ordinary] of [
 ["purple-practice","bell-shell","bell-skirt",32,31,15],
 ["wind-practice","wind-guard","wind-shield",37,31,16],
] as const){
  test(id+" actual forward heavy drops its own raised plate and keeps one damage + original hard stun",()=>{
    const r=books[label+"-owned-plate-hit"],g=mount(r,"skirmish");try{
      button(g,"interact");assert.equal(g.journey.region,"arena");
      const arm=replay(g,r.legs),breaks=arm.events.filter(e=>e.armorBreak);
      assert.equal(breaks.length,1);const e=breaks[0];
      assert.equal(e.kind,"break");assert.equal(e.target,"boss");assert.equal(e.targetId,id);
      assert.equal(e.armorBreak?.material,material);assert.equal(e.armorBreak?.before,1);assert.equal(e.armorBreak?.after,0);
      const cone=arm.events.find(x=>x.tick===e.tick&&x.kind==="heavy-impact");
      assert.ok(cone&&e.armorBreak?.impactEventId===cone.id&&e.armorBreak.actionId>0);
      const body=arm.events.filter(x=>x.kind==="hit"&&x.tick===e.tick&&x.health?.owner===id);
      assert.equal(body.length,1);assert.deepEqual(body[0].health,{before:hp,after:hp-damage,owner:id});
      assert.equal(arm.motion.find(m=>m.tick===e.tick-1)?.foes.find(x=>x.id===id)?.raised,true);
      const after=arm.motion.find(m=>m.tick===e.tick)?.foes.find(x=>x.id===id);
      assert.equal(after?.armor,0);assert.equal(after?.state,"hurt");assert.equal(after?.duration,RULE.stun);
      assert.ok(!g.state.adds?.some(x=>x.id!==id&&x.foeArmor));
      if(id==="wind-guard")assert.ok(arm.events.some(x=>x.tick===e.tick&&x.health?.owner==="paper-kite"&&x.health.after===0));
    }finally{g.dispose();}
  });
  test(id+" preserves real forward ordinary, unraised heavy and heavy whiff without armor feedback",()=>{
    for(const suffix of ["front-windup-direct","unraised-hit","empty"]){
      const r=books[label+"-"+suffix],g=mount(r,"skirmish");try{
        button(g,"interact");const z=replay(g,r.legs);
        assert.ok(!z.events.some(e=>e.armorBreak||e.kind==="break"));
        const isOrdinary=suffix==="front-windup-direct",isEmpty=suffix==="empty";
        const hpEvent=z.events.find(e=>e.health?.owner===id);
        if(isEmpty)assert.equal(hpEvent,undefined);
        else assert.deepEqual(hpEvent?.health,{before:hp,after:hp-(isOrdinary?ordinary:damage),owner:id});
        if(!isOrdinary)assert.ok(z.events.some(e=>e.kind==="heavy-impact"));
        const b=[g.state.boss,...g.state.adds??[]].find(x=>x?.id===id);
        assert.equal(b?.foeArmor?.layers,1);
      }finally{g.dispose();}
    }
  });
  test(id+" uses pre-contact guard, not a lethal health result, to decide whether a plate broke",()=>{
    for(const [suffix,expected] of [["owned-plate-hit",true],["unraised-hit",false]] as const){
      const r=books[label+"-"+suffix],g=mount(r,"skirmish");
      try{
        const blade=Math.max(...g.journey.owned.weapon);
        assert.ok(blade>0);g.pause(true);assert.ok(g.command("equip",blade,"weapon"));g.pause(false);
        button(g,"interact");const z=replay(g,r.legs);
        const death=z.events.find(e=>e.health?.owner===id&&e.health.after===0);
        assert.ok(death);
        const e=z.events.filter(e=>e.targetId===id&&e.armorBreak);
        assert.equal(e.length,expected?1:0);
        if(expected)assert.equal(e[0].tick,death.tick);
        assert.equal(z.motion.find(x=>x.tick===death.tick)?.foes.find(b=>b.id===id)?.state,"dead");
      }finally{g.dispose();}
    }
  });
}
