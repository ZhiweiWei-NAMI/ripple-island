import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { WORLD,type Feedback } from "../src/game/contract.ts";
import { input,button } from "./route-tools.ts";
import { PLAYER_REACH,skillIntersects } from "../src/game/player-reach.ts";
import { WIND_TARGET_HULL,WIND_VISUAL_TICKS,windStrokeContact } from "../src/game/wind-contract.ts";
await readyPhysics();
const d=JSON.parse(readFileSync(new URL("./fixtures/wind-edge-real-replay.json",import.meta.url),"utf8"));

test("wind corner cannot hit by combining independent range and angle padding",()=>{
 const start={x:0,z:0},R=PLAYER_REACH.wind,H=PLAYER_REACH.windHalf;
 assert.ok(R>=2.85);assert.ok(WIND_VISUAL_TICKS>=22);
 const pos=(radius:number,angle:number)=>({x:radius*Math.sin(angle),z:radius*Math.cos(angle)});
 const ghost=pos(R+.70,H+.13);
 assert.equal(skillIntersects(start,0,ghost,WIND_TARGET_HULL,R,H),true); // the old approximation accepted it
 assert.equal(windStrokeContact(start,0,ghost,R,H,0),null);
 const legit=windStrokeContact(start,0,pos(R+.12,H+.06),R,H,0);
 assert.ok(legit);assert.ok(Math.hypot(legit.x,legit.z)<=R+1e-9);
 assert.ok(Math.atan2(legit.x,legit.z)<=H+1e-9);
 assert.equal(windStrokeContact(start,0,pos(.25,Math.PI),R,H,0),null);
 const stone=WORLD.arena.covers[0];
 const from={x:stone.x,z:stone.z-1.25},other={x:stone.x,z:stone.z+1.22};
 assert.ok(windStrokeContact(from,0,other,R,H,0));assert.equal(windStrokeContact(from,0,other,R,H,1),null);
});
for(const key of ["near","outside"]as const)test("real single Wind release with second body "+key+" the precise rim",()=>{
 const g=new CampaignGame("low"),s=g.state;try{
  assert.ok(g.load(d.book));g.start();assert.equal(g.journey.windBeat,2);assert.equal(s.context?.id,"skirmish");
  button(g,"interact");assert.equal(g.journey.region,"arena");
  const ep=s.tick,seen=new Set<number>(),e:Feedback[]=[],hp=[];
  const q=d[key];let i=0,latest=q.changes[0],prev=false;
  for(let t=1;t<=q.length;t++){
   if(q.changes[i+1]?.[0]===t)latest=q.changes[++i];
   const [,x,z,j]=latest,l=Math.max(1,Math.hypot(x,z));
   g.step(input({x:x/l,z:z/l,heldAttack:!!j,edges:new Set(j&&!prev?["attack"]:[])}));prev=!!j;
   for(const x of s.events)if(x.tick>ep&&!seen.has(x.id)){e.push(x);seen.add(x.id);}
   const foe=s.adds!.find(v=>v.id===q.target)!;hp.push({t:s.tick,x:foe.x,y:foe.y,z:foe.z,hp:foe.hp});
  }
  const cut=e.filter(v=>v.source==="hero"&&v.bladeActionId!==undefined&&v.health&&v.health.after<v.health.before);
  assert.equal(cut.length,1);assert.notEqual(cut[0].targetId,q.target);
  const releases=e.filter(v=>v.kind==="wind-release");assert.equal(releases.length,1);
  const w=releases[0];assert.equal(w.tick,cut[0].tick+1);assert.equal(w.originCutActionId,cut[0].bladeActionId);
  assert.equal(w.windVisualTicks,24);assert.equal(w.radius,3.36);assert.equal(w.halfAngle,.93);
  const prior=hp.find(v=>v.t===w.tick-1)!,at=hp.find(v=>v.t===w.tick)!;
  const delta=Math.hypot(at.x-w.x,at.z-w.z)-WIND_TARGET_HULL-w.radius!;
  const winds=e.filter(v=>v.kind==="wind-contact"&&v.targetId===q.target);
  assert.ok(Math.abs(delta)<.016);
  if(key==="near"){
   assert.ok(delta<0);assert.equal(winds.length,1);assert.equal(winds[0].tick,w.tick);
   assert.equal(prior.hp,21);assert.equal(at.hp,12);
   const p=winds[0],x=p.x-w.x,z=p.z-w.z;
   assert.ok(Math.hypot(x,z)<=w.radius!+1e-9);assert.ok(Math.abs(Math.atan2(Math.sin(Math.atan2(x,z)-Math.atan2(w.nx,w.nz)),Math.cos(Math.atan2(x,z)-Math.atan2(w.nx,w.nz))))<=w.halfAngle!+1e-9);
  }else{assert.ok(delta>0);assert.equal(winds.length,0);assert.equal(prior.hp,21);assert.equal(at.hp,21);}
  assert.ok(hp.at(-1)!.t>=w.tick+24);assert.equal(hp.at(-1)!.hp,at.hp);assert.equal(g.journey.windBeat,0);
 }finally{g.dispose();}
});
