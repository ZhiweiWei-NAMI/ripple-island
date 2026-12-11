import { isResourceGathered } from "../src/islands/morning-moss/moss-dew-nodes.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { forageWalkway } from "../src/game/forage-reach.ts";
import { WORLD } from "../src/game/contract.ts";
import { gearEffect } from "../src/presentation/gear-comparison-model.ts";
import { CHARM_EFFECTS } from "../src/game/campaign-types.ts";
import { ARCHIPELAGO, dist, siteOf, walkable, signedLand, MOON_TIDE_GATE } from "../src/islands/world.ts";
import { button, input, route } from "./route-tools.ts";
await readyPhysics();
// An unmodified diary exported from a new game after four paid recipes and the six-stop exchange.
// The player deliberately leaves the starter island's resource untouched, returns, and equips no. 1.
const diary = (f:string) => JSON.parse(fs.readFileSync(new URL("./fixtures/"+f,import.meta.url),"utf8"));
const source = () => diary("clover-forage-real-route.json");
const id = "morning-moss", moss = siteOf(id,"resource")!;
function run(fn:(g:CampaignGame)=>void,file=source()) {
  const g = new CampaignGame("low");
  try { assert(g.load(file));g.start();rest(g,3);fn(g); } finally {g.dispose();}
}
function wear(g:CampaignGame,n:number){assert(g.command("equip",n,"charm"));rest(g,2);}
function rest(g:CampaignGame,n=6){for(let i=0;i<n;i++)g.step(input());}
function loot(g:CampaignGame){return [g.journey.materials[id],g.journey.crystals,Number(isResourceGathered(g.journey,id,moss.id)),
 g.state.events.filter(e=>e.kind==="pickup").length];}
test("same earned diary, unchanged feet: only worn clover opens the extra band; E pays the usual once-only harvest",()=>{
 run(g=>{
  assert.deepEqual(g.journey.owned.charm,[0,1,2,3,4,5]);assert.equal(g.journey.equipment.charm,1);
  assert(dist(g.state.hero,moss)>1.19 && dist(g.state.hero,moss)<1.25);
  const before=loot(g),start={x:g.state.hero.x,z:g.state.hero.z};
  for(const n of [1,2,3,4,5]){
   wear(g,n);assert.equal(g.state.context,null);button(g,"interact");assert.deepEqual(loot(g),before);
  }
  wear(g,0);assert(dist(start,g.state.hero)<.001);assert.equal(g.state.context?.id,"resource");assert.equal(g.state.context?.label,"采集晨苔露珠");
  button(g,"interact");const after=before.map((x,i)=>x+[1,8,1,1][i]);assert.deepEqual(loot(g),after);
  wear(g,1);wear(g,0);assert.equal(g.state.context,null);button(g,"interact");assert.deepEqual(loot(g),after);
  run(reload=>{assert.equal(reload.state.context,null);const b=loot(reload);button(reload,"interact");assert.deepEqual(loot(reload),b);},g.diary());
 });
});
test("original reach remains usable for a different charm, and both arms yield the identical payment",()=>{
 for(const n of [0,1])run(g=>{
  wear(g,n);route(g,{x:moss.x+.81,z:moss.z},.014);rest(g);
  assert(dist(g.state.hero,moss)<moss.reach);assert.equal(g.state.context?.id,moss.id);const b=loot(g);
  button(g,"interact");assert.deepEqual(loot(g),b.map((v,i)=>v+[1,8,1,1][i]));
 });
});
test("the added band stops at 1.50 m instead of increasing generic interactions",()=>{
 run(g=>{
  wear(g,0);for(const [d,want] of [[1.54,false],[1.46,true]] as const){
   route(g,{x:moss.x+d,z:moss.z},.01);rest(g);const actual=dist(g.state.hero,moss);assert.equal(actual<=moss.reach+.6,want);assert.equal(g.state.context?.id===moss.id,want);
  }
 });
});
test("real grove tree: both feet and the plant are on legal land, but a blocked path cannot be used; clear neighboring line works",()=>{
 const tree=ARCHIPELAGO[id].colliders.find(c=>dist(c,moss)<1.5)!;
 for(const [p,blocked] of [[{x:4.985,z:2.8455},true],[{x:4.995,z:2.845},false]] as const)run(g=>{
  wear(g,0);route(g,p,.0055);rest(g);const h=g.state.hero,d=dist(h,moss),dx=(h.x-moss.x)/d,dz=(h.z-moss.z)/d;
  assert(d>moss.reach && d<=moss.reach+.6);assert(walkable(id,h,WORLD.metrics.heroRadius,g.journey.flags));assert(walkable(id,moss,WORLD.metrics.heroRadius,g.journey.flags));
  // Independent analytic distance to the actual prop foot; not the function that owns prompts.
  const along=(tree.x-moss.x)*dx+(tree.z-moss.z)*dz;assert(along>0&&along<d);
  const clearance=Math.hypot(moss.x+along*dx-tree.x,moss.z+along*dz-tree.z)-tree.r-WORLD.metrics.heroRadius;assert.equal(clearance<0,blocked);
  assert.equal(g.state.context?.id===moss.id,!blocked);const b=loot(g);button(g,"interact");
  assert.deepEqual(loot(g),blocked?b:b.map((v,i)=>v+[1,8,1,1][i]));
 }); 
});
test("actual banks across water and the shut Moon sluice reject a short straight reach",()=>{
 // Geometry-only controls: these are real map points, not invented gatherable nodes.
 const left={x:1.418,z:-7.555},right={x:1.418,z:-9.049},water={x:1.418,z:-8.302};
 for(const p of [left,right])assert(walkable(id,p,WORLD.metrics.heroRadius));
 assert(signedLand(ARCHIPELAGO[id],water)>.30);assert(dist(left,right)<1.50);
 assert.equal(forageWalkway(id,left,right,[]),false);
 const gate=MOON_TIDE_GATE,point=(v:number)=>({x:gate.center.x+v*gate.forward.x,z:gate.center.z+v*gate.forward.z});
 assert.equal(forageWalkway("moon-shell",point(-.58),point(.58),[]),false);
 assert.equal(forageWalkway("moon-shell",point(-.58),point(.58),["puzzle:moon-shell"]),true);
});
test("a normal campsite action wins inside the clover band on an unchanged, genuinely overlapping island",()=>{
 // The wind sand moved to the workshop. Moon Shell still has a live bench
 // beside its unpicked shell: sail there from a fresh diary without harvesting.
 const g=new CampaignGame("low"),is="moon-shell",bench=siteOf(is,"rest")!,r=siteOf(is,"resource")!;
 try{
  g.start();rest(g);route(g,ARCHIPELAGO[id].dock.land,.13);rest(g);button(g,"interact");rest(g,34);
  assert.equal(g.journey.travel,"boat");route(g,ARCHIPELAGO[is].dock.water,.25);rest(g,16);button(g,"interact");rest(g,38);
  assert.equal(g.journey.island,is);assert(!g.journey.gathered.includes(is));assert.equal(g.journey.equipment.charm,0);
  // Stand 16 cm to the gathering side of the bench, not on the 1.50 m border.
  const d0=dist(bench,r),p={x:bench.x+.16*(r.x-bench.x)/d0,z:bench.z+.16*(r.z-bench.z)/d0};
  route(g,p,.015);rest(g);const d=dist(g.state.hero,r);
  assert(d>r.reach&&d<r.reach+.6);assert(forageWalkway(is,g.state.hero,r,g.journey.flags));
  assert.equal(g.state.context?.id,bench.id);const v=g.journey.materials[is];button(g,"interact");
  assert.equal(g.state.hero.phase,"rest");assert.equal(g.journey.materials[is],v);assert(!g.journey.gathered.includes(is));
 }finally{g.dispose();}
});
test("the extra 0.60 m does not enlarge doors, trading, or puzzle targets",()=>{
 for(const k of ["boss","trade","puzzle"] as const)run(g=>{
  const a=ARCHIPELAGO[id],s=siteOf(id,k)!;
  const p=Array.from({length:36},(_,i)=>({x:s.x+1.23*Math.cos(i*Math.PI/18),z:s.z+1.23*Math.sin(i*Math.PI/18)})).find(q=>walkable(id,q,.38)&&a.sites.every(z=>dist(z,q)>z.reach+.07))!;
  assert(p);route(g,p,.02);rest(g);assert(dist(g.state.hero,s)>s.reach&&dist(g.state.hero,s)<s.reach+.59);
  const v=[g.journey.region,g.journey.tradeStep,JSON.stringify(g.journey.flags)];wear(g,0);assert.equal(g.state.context,null);button(g,"interact");
  assert.deepEqual([g.journey.region,g.journey.tradeStep,JSON.stringify(g.journey.flags)],v);
 });
});
test("the backpack and the concise charm description both disclose the actual bonus",()=>{
 for(const s of [gearEffect("charm",0),CHARM_EFFECTS[0]])assert.match(s!,/特产采集距离 \+0\.6 米/);
});
