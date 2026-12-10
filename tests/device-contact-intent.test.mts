import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {input} from "./route-tools.ts";
await readyPhysics();
const earned=JSON.parse(readFileSync(new URL("./fixtures/earned-break-wind-gate.json",import.meta.url),"utf8"));
test("device interruption cancels a full charge, but cannot erase a committed heavy impact",()=>{
 const g=new CampaignGame("low"),s=g.state;
 const advance=(n:number)=>{for(let i=0;i<n;i++)g.step(input());};
 const prepare=()=>{for(let i=0;i<23;i++)g.step(input({heldAttack:true,edges:new Set(i===0?["attack"]:[])}));assert.ok(g.chargeStatus?.ready);};
 const count=(k:string)=>s.events.filter(e=>e.kind===k).length;
 try{
  assert.ok(g.load(earned));g.start();prepare();
  const base=s.hero.stamina;g.cancelContactIntents();assert.equal(s.hero.phase,"idle");assert.equal(g.chargeStatus,null);
  advance(30);
  assert.equal(count("heavy-start"),0);assert.equal(count("heavy-impact"),0);assert.ok(s.hero.stamina>=base);
  prepare();g.step(input());const sp=s.hero.stamina;assert.equal(count("heavy-start"),1);assert.equal(count("heavy-impact"),0);
  g.cancelContactIntents();assert.equal(s.hero.phase,"attack");assert.equal(s.hero.stamina,sp);
  advance(18);assert.equal(count("heavy-start"),1);assert.equal(count("heavy-impact"),1);
 }finally{g.dispose();}
});
