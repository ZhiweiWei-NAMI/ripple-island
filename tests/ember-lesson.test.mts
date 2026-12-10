import test from "node:test";
import assert from "node:assert/strict";
import {freshJourney} from "../src/game/campaign-types.ts";
import type {GameState} from "../src/game/contract.ts";
import {grantSeal} from "../src/game/progression.ts";
import {trackWorldInteraction} from "../src/game/pickup-receipt.ts";
import {createEmberLessonGate} from "../src/presentation/ember-lesson-gate.ts";

function field(){
 const j=freshJourney();j.island="red-maple";j.region="arena";j.encounter="boss";j.clears.push("morning-moss","moon-shell","purple-bell");
 for(const i of j.clears)grantSeal(j,i);
 const s={journey:j,tick:40,epoch:7,claimed:false,defeated:false,playing:true,paused:false,context:null} as GameState;
 return {s,j,collect:()=>trackWorldInteraction(s,()=>{const ok=grantSeal(j,"red-maple");if(ok)s.claimed=true;})};
}

test("Maple field guide needs the fourth real seal receipt and opens only once after the visible receipt",()=>{
 const {s,j,collect}=field(),eligible=createEmberLessonGate(s);
 assert.equal(eligible(),false);collect();s.tick+=110;assert.equal(eligible(),false); // even attempted interaction before both foxes clear
 s.defeated=true;j.clears.push("red-maple");assert.equal(eligible(),false);
 collect();const amount=j.crystals;
 assert.equal(j.keys[3],"red-maple");assert.equal(j.skills[3],"ember");assert.equal(eligible(),false);
 s.tick+=80;assert.equal(eligible(),false);s.paused=true;s.tick+=25;assert.equal(eligible(),false);
 s.paused=false;assert.equal(eligible(),true);assert.equal(eligible(),false);
 collect();assert.equal(eligible(),false);assert.equal(j.crystals,amount);assert.equal(j.ember,0);
 assert.equal(createEmberLessonGate(s)(),false,"a mounted shell does not replay a consumed receipt");
});

test("A quick exit can read early, but restoring an already-unlocked journal or leaving the original epoch cannot trigger it",()=>{
 for(const scenario of ["quick","epoch","restored"]){
  const {s,j,collect}=field();const eligible=createEmberLessonGate(s);s.defeated=true;j.clears.push("red-maple");
  if(scenario==="restored"){grantSeal(j,"red-maple");s.claimed=true;}else collect();
  s.context={id:"return",label:"回岛",detail:""};s.tick++;
  if(scenario==="epoch")s.epoch++;
  assert.equal(eligible(),scenario==="quick",scenario);
 }
});
