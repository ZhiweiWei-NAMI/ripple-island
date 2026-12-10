import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {clearReach, PLAYER_REACH} from "../src/game/player-reach.ts";
import type {Feedback,V2} from "../src/game/contract.ts";
import {button,input} from "./route-tools.ts";
await readyPhysics();
const book=JSON.parse(readFileSync(new URL("./fixtures/earned-break-wind-gate.json",import.meta.url),"utf8"));
const distance=(a:V2,b:V2)=>Math.hypot(a.x-b.x,a.z-b.z);
function play(walk:V2,nWalk:number,rest:number,first:V2,held:number){
 const g=new CampaignGame("low"),s=g.state;
 try{
  assert.ok(g.load(book));g.start();assert.ok(g.journey.skills.includes("break"));
  assert.equal(s.context?.id,"boss");button(g,"interact");
  assert.equal(g.journey.region,"arena");
  const events=new Map<number,Feedback>(),rows=[];
  let elapsed=0;
  function step(v:V2,attack=false,edge=false){
   const m=Math.max(1,Math.hypot(v.x,v.z));g.step(input({x:v.x/m,z:v.z/m,heldAttack:attack,edges:new Set(edge?["attack"]:[])}));++elapsed;
   for(const e of s.events)events.set(e.id,e);
   const b=s.boss!;
   rows.push({elapsed,ready:g.chargeStatus,aim:s.chargeAim,sp:s.hero.stamina,
    body:{id:b.id,x:b.x,y:b.y,z:b.z,hp:b.hp,phase:b.phase},tick:s.tick});
  }
  const idle={x:0,z:0};
  for(let i=0;i<nWalk;i++)step(walk);
  for(let i=0;i<rest;i++)step(idle);
  for(let i=0;i<held;i++)step(i===0?first:idle,true,i===0);
  const waiting=rows.at(-1)!;
  for(let i=0;i<28;i++)step(idle);
  const seen=[...events.values()],impacts=seen.filter(e=>e.kind==="heavy-impact"),
    starts=seen.filter(e=>e.kind==="heavy-start");
  return {waiting,previous:rows.find(r=>r.elapsed===waiting.elapsed-1),release:rows.find(r=>r.elapsed===waiting.elapsed+1)!,
   events:seen,starts,impacts,onImpact:rows.find(r=>r.tick===impacts[0]?.tick),tail:rows.at(-1)!};
 }finally{g.dispose();}
}
test("the earned heavy requires 23 held ticks; a short or 22-tick lift stays a normal swing",()=>{
 for(const n of [1,22,23]){
  const p=play({x:0,z:0},0,0,{x:0,z:0},n),full=n===23;
  assert.deepEqual(p.waiting.ready,{heldTicks:n,readyTicks:23,ready:full});
  assert.equal(p.waiting.aim?.radius,full?2.71:undefined);
  assert.equal(p.events.filter(e=>e.kind==="swing"&&e.source==="hero").length,1);
  assert.equal(p.starts.length,Number(full));assert.equal(p.impacts.length,Number(full));
  assert.equal(p.release.ready,null);assert.equal(p.release.aim,null);
  if(full){
   assert.equal(p.previous?.ready?.ready,false);
   assert.equal(p.release.sp,p.waiting.sp-18);
   assert.equal(p.impacts[0].tick,p.starts[0].tick+13);
   assert.equal(distance(p.waiting.aim!,p.impacts[0]),0);
  }
 }
});
for(const key of ["inside","outside","screened"] as const)test("earned Wind Lantern heavy: "+key+" at the real hull or north rock",()=>{
 const p=key==="screened"?play({x:1,z:-1},70,0,{x:1,z:0},23):
   play({x:1,z:0},25,key==="inside"?76:59,{x:1,z:1},23);
 assert.equal(p.impacts.length,1);const blast=p.impacts[0],target=p.onImpact!.body;
 assert.equal(blast.radius,PLAYER_REACH.heavy);assert.equal(blast.halfAngle,Math.PI);assert.equal(blast.skillCoverMask,3);
 assert.equal(target.id,"sea-lantern");assert.ok(target.y<.86);
 assert.equal(p.events.filter(e=>e.source==="hero"&&e.health&&e.bladeActionId!==undefined).length,0);
 const dx=target.x-blast.x,dz=target.z-blast.z,range=distance(target,blast);
 const pass=clearReach(blast,dx/range,dz/range,blast.radius!,blast.skillCoverMask!);
 const contacts=p.events.filter(e=>e.kind==="hit"&&e.source==="hero"&&e.targetId===target.id&&e.health);
 if(key==="inside"){
  assert.ok(range-.72<2.71&&range-.72>2.707);assert.equal(pass,2.71);
  assert.equal(contacts.length,1);const receipt=contacts[0];assert.equal(receipt.tick,blast.tick);
  assert.deepEqual(receipt.health,{owner:"sea-lantern",before:170,after:132});
  assert.ok(distance(receipt,blast)<=2.71+1e-9); // receipt stays on the actual wave
  assert.ok(distance(receipt,target)<=.72+1e-9); // and inside the hurt hull
  assert.equal(p.tail.body.hp,132);
 }else{
  if(key==="outside"){assert.ok(range-.72>2.71&&range-.72<2.713);assert.equal(pass,2.71);}
  else{assert.ok(range-.72<2.61&&pass<.50);}
  assert.equal(contacts.length,0);assert.equal(p.tail.body.hp,170);
 }
});
