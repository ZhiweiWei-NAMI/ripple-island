import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {button,goSite,input} from "./route-tools.ts";

// Unedited diary after the real Red boss KO, before crafting its clasp (three seals).
test("one field edge: earn the third kettle slot, drink, or knock on an empty pot without blocking play", async()=>{
 await readyPhysics();
 const g=new CampaignGame("low"), s=g.state;
 try{
  assert.ok(g.load(JSON.parse(fs.readFileSync(new URL("./fixtures/earned-before-kettle.json",import.meta.url),"utf8"))));
  g.start();
  const step=(n:number)=>{for(let i=0;i<n;i++)g.step(input())};
  const stock=()=>[s.hero.hp,g.tea,g.journey.teaMax];
  assert.deepEqual(stock(),[36,2,2]);
  g.pause(true);
  assert.ok(!g.command("awaken"));assert.ok(g.command("craft",3,"charm"));assert.ok(g.command("awaken"));
  assert.deepEqual(stock(),[36,3,3]);assert.equal(g.journey.equipment.charm,0);g.pause(false);
  for(const [hp,tea] of [[73,2],[100,1]]){
   button(g,"tea");assert.deepEqual(stock(),[hp,tea,3]);
   assert.equal(s.events.at(-1)?.kind,"drink");assert.equal(s.hero.drinkTick,s.tick);step(36);
  }
  const full=s.events.length;
  button(g,"tea");assert.equal(s.events.length,full);assert.deepEqual(stock(),[100,1,3]);
  goSite(g,"boss");button(g,"interact");
  for(let i=0;i<2100&&s.hero.hp===100;i++)g.step(input(i<185?{x:1}:{}));
  assert.ok(s.hero.hp>0&&s.hero.hp<100);step(36);
  button(g,"tea");assert.equal(g.tea,0);assert.equal(s.events.at(-1)?.kind,"drink");
  for(let i=0;i<5400&&g.journey.region==="arena";i++)g.step(input());
  assert.equal(g.journey.region,"land");assert.deepEqual(stock(),[36,0,3]);step(40);
  const {hero:before,...old}=structuredClone(g.diary()),rev=g.saveRevision,last=s.hero.drinkTick,sp=s.hero.stamina;
  const dry=()=>s.events.filter(e=>e.kind==="tea-empty"&&e.epoch===s.epoch);
  g.pause(true);button(g,"tea");assert.equal(dry().length,0);g.pause(false);
  button(g,"tea");assert.equal(dry().length,1);
  assert.equal(dry()[0].source,"hero");assert.equal(dry()[0].target,null);assert.equal(dry()[0].health,undefined);
  assert.equal(s.hero.drinkTick,last);assert.equal(s.hero.phase,"idle");assert.equal(s.hero.stamina,sp);
  assert.equal(g.saveRevision,rev);const {hero:after,...now}=g.diary();assert.deepEqual(now,old);
  assert.equal(before.hp,after.hp);assert.equal(before.stamina,after.stamina);
  assert.ok(Math.hypot(after.x-before.x,after.z-before.z)<.001);
  button(g,"tea");assert.equal(dry().length,1);
  const x=s.hero.x;
  for(let i=0;i<7;i++)g.step(input({x:1}));
  assert.equal(s.hero.phase,"walk");assert.notEqual(s.hero.x,x);
  button(g,"attack");const id=s.hero.actionId;assert.equal(s.hero.phase,"attack");
  step(6);button(g,"tea");assert.equal(dry().length,2);assert.equal(s.hero.actionId,id);assert.equal(s.hero.phase,"attack");
  assert.deepEqual(stock(),[36,0,3]);assert.equal(s.hero.drinkTick,last);
 }finally{g.dispose();}
});
