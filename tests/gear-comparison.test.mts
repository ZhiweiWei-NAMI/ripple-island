import test from "node:test";
import assert from "node:assert/strict";
import {dealtDamage,receivedDamage,weaponFactor,armorFactor} from "../src/game/equipment-stats.ts";
import {gearComparison,gearTitle,gearEffect,percent} from "../src/presentation/gear-comparison-model.ts";
import {freshJourney,type Journey} from "../src/game/campaign-types.ts";
import {gather,craft} from "../src/game/progression.ts";

test("extracted coefficients preserve original runtime rounding for every rank, tone and protection case",()=>{
 for(const tone of ["wind","tide"] as const)for(let rank=0;rank<=5;rank++)for(let base=1;base<=128;base++){
  assert.equal(dealtDamage(base,rank,tone),Math.max(1,Math.round(base*(1+.07*rank+(tone==="wind"?.03:0)))));
  for(let level=0;level<=5;level++)for(const assist of [false,true]){
   assert.equal(receivedDamage(base,rank,tone,assist,level),Math.max(4,Math.round(base*(1-rank*.055)*(tone==="tide"?.9:1)*(assist?1-Math.min(3,level)*.17:1))));
  }
 }
});
test("current vs candidate is drawn from actual worn state; selected tiers don't equip, spend or fake passive effects",()=>{
 const state:Journey=freshJourney(),j=state;
 assert.equal(gearTitle("hat",-1),"未戴纸帽");
 const w=gearComparison(j,"weapon",1),a=gearComparison(j,"armor",1);assert.equal(percent(w.stat!.after),"7%");
 assert.equal(percent(a.stat!.after),"5.5%");
 assert.equal(w.stat!.sampleBefore,12);assert.equal(w.stat!.sampleAfter,13);
 assert.equal(a.stat!.sampleBefore,24);assert.equal(a.stat!.sampleAfter,23);
 j.tone="tide";j.assist=true;j.blessing=2;
 const aa=gearComparison(j,"armor",1);
 assert.equal(aa.stat!.sampleAfter,receivedDamage(24,1,"tide",true,2));
 assert.equal(aa.stat!.before,1-armorFactor(0));assert.equal(aa.stat!.after,1-armorFactor(1));
 assert.equal(gearComparison(j,"charm",2).stat,null);assert.match(gearEffect("charm",2)!,/基础伤害/);
 assert.equal(j.equipment.weapon,0);assert.equal(j.equipment.armor,0);
 assert.equal(j.crystals,3);
});
test("both shortages come from actual materials shown and actual craft transaction remains separate from equip",()=>{
 const j=freshJourney();let w=()=>gearComparison(j,"weapon",1);
 assert.deepEqual(w().materials!.primary,{have:0,need:2,missing:2});assert.equal(w().canCraft,false);
 assert.equal(craft(j,"weapon",1),false);
 assert.ok(gather(j,"morning-moss"));assert.ok(w().canCraft);
 assert.ok(craft(j,"weapon",1));assert.equal(j.equipment.weapon,0);
 assert.ok(w().owned);assert.equal(w().canCraft,false);
 assert.equal(j.materials["morning-moss"],10);assert.equal(j.crystals,9);
 j.crystals=1;const a=gearComparison(j,"armor",1);assert.deepEqual(a.materials!.crystal,{have:1,need:2,missing:1});
 assert.equal(a.canCraft,false);assert.equal(craft(j,"armor",1),false);assert.equal(j.crystals,1);assert.equal(j.materials["morning-moss"],10);
});
