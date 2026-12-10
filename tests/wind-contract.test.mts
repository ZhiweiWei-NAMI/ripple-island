import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { WORLD,type Feedback } from "../src/game/contract.ts";
import { input,button } from "./route-tools.ts";
import { PLAYER_REACH,clearReach,skillIntersects } from "../src/game/player-reach.ts";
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
test("a north-rock shadow on the center ray does not hide a hull in the visible blade",()=>{
 const from={x:-2.0711107950607186,z:-.613190770149231},target={x:.16,z:-3.12},yaw=Math.PI/2;
 const R=PLAYER_REACH.wind,H=PLAYER_REACH.windHalf,mask=3;
 const ray=(p:{x:number;z:number})=>Math.atan2(p.x-from.x,p.z-from.z);
 const dist=(p:{x:number;z:number},q=from)=>Math.hypot(p.x-q.x,p.z-q.z);
 const limit=(angle:number)=>clearReach(from,Math.sin(angle),Math.cos(angle),R,mask);
 assert.ok(limit(ray(target))<1.873); // blocked before the near side of the hull
 assert.ok(limit(ray(target))<dist(target)-WIND_TARGET_HULL);
 const printed={x:.17605025,z:-3.10478035}; // within a submitted 844px ink triangle
 assert.ok(dist(printed,target)<.023);assert.equal(limit(ray(printed)),R);
 const landed=windStrokeContact(from,yaw,target,R,H,mask);
 assert.ok(landed);assert.ok(dist(landed,target)<=WIND_TARGET_HULL+1e-9);
 assert.ok(Math.abs(ray(landed)-yaw)<=H&&dist(landed)<=limit(ray(landed)));
});
test("a fully screened hull stays safe, but a small open interval next to the tangent counts",()=>{
 const from={x:-2.07111,z:-.61319},cover=WORLD.arena.covers[0],mask=3;
 const R=PLAYER_REACH.wind,H=PLAYER_REACH.windHalf,d=3.39;
 const yaw=Math.atan2(cover.x-from.x,cover.z-from.z);
 const shade=Math.asin(cover.r/Math.hypot(cover.x-from.x,cover.z-from.z)),body=Math.asin(WIND_TARGET_HULL/d);
 const pos=(delta:number)=>({x:from.x+d*Math.sin(yaw+shade-body+delta),z:from.z+d*Math.cos(yaw+shade-body+delta)});
 assert.ok(windStrokeContact(from,yaw,pos(-.00002),R,H,0));
 assert.equal(windStrokeContact(from,yaw,pos(-.00002),R,H,mask),null);
 assert.ok(windStrokeContact(from,yaw,pos(.00002),R,H,mask));
 // The wind ends on the mathematical rock tangent; no open part of
 // the fan reaches the far side. That one boundary ray cannot pierce it.
 const tangent=yaw+shade;
 const edge={x:from.x+d*Math.sin(tangent+.045),z:from.z+d*Math.cos(tangent+.045)};
 assert.ok(windStrokeContact(from,tangent-H,edge,R,H,0));
 assert.equal(windStrokeContact(from,tangent-H,edge,R,H,mask),null);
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
for(const exposed of [true,false])test("earned practice inputs "+(exposed?"hit an exposed roller once":"leave a screened roller unhurt")+" at the intact north rock",()=>{
 const g=new CampaignGame("low"),s=g.state;try{
  assert.ok(g.load(d.book));g.start();assert.equal(g.journey.windBeat,2);button(g,"interact");
  assert.equal(g.journey.region,"arena");
  const ep=s.tick,events=new Map<number,Feedback>();
  const drive=(x:number,z:number,n:number)=>{
   const k=Math.max(1,Math.hypot(x,z));
   for(let i=0;i<n;i++)g.step(input({x:x/k,z:z/k}));
  };
  drive(1,-1,110);drive(0,0,30);drive(0,1,exposed?64:60);drive(0,0,8);
  const roller=s.adds!.find(b=>b.id==="moss-roller")!;
  assert.equal(roller.hp,21);
  const x=exposed?1:Math.SQRT1_2;
  g.step(input({x,z:exposed?0:x,heldAttack:true,edges:new Set(["attack"])}));
  let at={x:0,z:0};
  for(let t=1;t<=34;t++){
   g.step(input());
   for(const e of s.events)if(e.tick>ep)events.set(e.id,e);
   if(s.events.some(e=>e.kind==="wind-release"&&e.tick===s.tick))at={x:roller.x,z:roller.z};
  }
  const own=[...events.values()],releases=own.filter(e=>e.kind==="wind-release");
  assert.equal(releases.length,1);const wind=releases[0];
  assert.equal(wind.skillCoverMask,3);assert.equal(wind.radius,3.36);assert.equal(wind.windVisualTicks,24);
  const cut=own.find(e=>e.bladeActionId===wind.originCutActionId&&e.kind==="hit")!;
  assert.equal(cut.targetId,"moss-hopper");assert.equal(wind.tick,cut.tick+1);
  const hits=own.filter(e=>e.targetId==="moss-roller"&&e.kind==="wind-contact");
  const yaw=Math.atan2(wind.nx,wind.nz),ray=Math.atan2(at.x-wind.x,at.z-wind.z);
  assert.ok(clearReach(wind,Math.sin(ray),Math.cos(ray),3.36,3)<.8);
  assert.ok(windStrokeContact(wind,yaw,at,3.36,.93,0)); // both would hit with the rock removed
  assert.equal(hits.length,exposed?1:0);assert.equal(roller.hp,exposed?12:21);
  if(exposed){
   assert.equal(hits[0].tick,wind.tick);
   assert.deepEqual(hits[0].health,{owner:"moss-roller",before:21,after:12});
  }
  assert.equal(g.journey.windBeat,0);
 }finally{g.dispose();}
});
