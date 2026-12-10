import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {WORLD} from "../src/game/contract.ts";
import {ARCHIPELAGO,dist,groundHeight,roomInfo,siteOf,surfaceAt,walkable} from "../src/islands/world.ts";
import {SAND_RACK as rack} from "../src/islands/world-data/wind-sand-rack.ts";
import {forageWalkway} from "../src/game/forage-reach.ts";
import {button,input,route} from "./route-tools.ts";
await readyPhysics();
const id="wind-lantern",a=ARCHIPELAGO[id],s=siteOf(id,"resource")!,trade=siteOf(id,"trade")!,old={x:57.445,z:-12.465};
const file=(name:string)=>JSON.parse(fs.readFileSync(new URL("./fixtures/"+name,import.meta.url),"utf8"));
const go=(g:CampaignGame,p:{x:number,z:number},eps=.025)=>{route(g,p,eps);for(let i=0;i<5;i++)g.step(input())};
const wait=(g:CampaignGame)=>{for(let i=0;i<5;i++)g.step(input())};
const goods=(g:CampaignGame)=>[g.journey.materials[id],g.journey.crystals,g.journey.gathered.filter(x=>x===id).length,g.journey.tradeStep];
const wd=(x:number,z:number)=>({x:s.x+x,z:s.z+z});
test("one registered workshop lip, solid rear rack, and both dry approaches; no overlap even with a clover",()=>{
 const lm=a.landmarks.find(p=>p.id==="wind-sand")!;
 assert.equal(a.sites.filter(q=>q.kind==="resource").length,1);assert.equal(lm.room,"workshop");
 assert.equal(s.x,lm.at.x);assert.equal(s.z,lm.at.z);assert.equal(roomInfo(id,s).id,"workshop");
 assert.equal(surfaceAt(id,s),"earth");assert.equal(groundHeight(id,s),0);
 assert.equal(s.reach,.9);assert(walkable(id,s,WORLD.metrics.heroRadius));assert(!walkable(id,wd(rack.x,rack.z),WORLD.metrics.heroRadius));
 assert(a.sites.filter(q=>q!==s).every(q=>dist(q,s)>q.reach+s.reach+.6));assert(dist(old,s)>15);
 for(const q of [wd(-.8,-.16),wd(-.35,-.7),wd(-1.27,.03)])assert(forageWalkway(id,q,s,[]));
});
test("real four-seal route: old node empty, keeper separate, two charms and both sides pay twelve sand/eight once",()=>{
 for(const charm of [0,3]){
  const g=new CampaignGame("low");
  try{
   assert(g.load(file("earned-break-wind-gate.json")));g.start();wait(g);assert(g.command("equip",charm,"charm"));wait(g);
   const before=goods(g);assert.equal(before[0],0);
   go(g,old);assert.notEqual(g.state.context?.id,"resource");button(g,"interact");assert.deepEqual(goods(g),before);
   go(g,trade,.035);assert.equal(g.state.context?.id,"trade");assert.deepEqual(goods(g),before);
   const gap=wd(-.58,-1.48);go(g,gap);assert(!g.state.context);button(g,"interact");assert.deepEqual(goods(g),before);
   go(g,wd(-1.27,.03));assert.equal(g.state.context?.id==="resource",charm===0);
   if(charm!==0){button(g,"interact");assert.deepEqual(goods(g),before);}
   go(g,charm===0?wd(-.80,-.16):wd(-.35,-.70));assert.equal(g.state.context?.id,"resource");
   assert.equal(g.journey.room,"寄居蟹工坊终站");assert.equal(g.journey.encounter,null);
   const cutoff=g.state.tick;button(g,"interact");const after=[before[0]+12,before[1]+8,1,before[3]];
   for(let i=0;i<2;i++){wait(g);button(g,"interact");}assert.deepEqual(goods(g),after);
   assert.equal(g.state.events.filter(e=>e.kind==="pickup"&&e.tick>cutoff).length,1);
   go(g,a.rooms.find(r=>r.id==="headwind")!.at);go(g,wd(-.80,-.16));assert.notEqual(g.state.context?.id,"resource");
   button(g,"interact");assert.deepEqual(goods(g),after);assert.equal(g.journey.keys.length,4);
  }finally{g.dispose();}
 }
});
test("a diary really exported after harvesting the former corridor is empty at the new rack, with unchanged payment",()=>{
 const g=new CampaignGame("low");
 try{assert(g.load(file("earned-wind-sand-at-old-corridor.json")));g.start();wait(g);
  const before=goods(g);assert.deepEqual(before,[12,89,1,4]);assert.equal(g.journey.room,"逆风走廊");
  go(g,old);assert.notEqual(g.state.context?.id,"resource");button(g,"interact");assert.deepEqual(goods(g),before);
  go(g,wd(-.80,-.16));assert.equal(g.journey.room,"寄居蟹工坊终站");assert.notEqual(g.state.context?.id,"resource");
  button(g,"interact");assert.deepEqual(goods(g),before);assert.equal(g.state.events.filter(e=>e.kind==="pickup").length,0);
 }finally{g.dispose();}
});
