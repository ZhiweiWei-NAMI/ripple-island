import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { FIELD, WORLD, type V2, type Feedback } from "../src/game/contract.ts";
import { type Surface, floorLegal, readyPhysics } from "../src/game/physics.ts";
import { button, goSite, input } from "./route-tools.ts";

await readyPhysics();
// Both are real two-seal diaries. Walk to the rest seat, heal and walk to the
// guardian doorway; no actor positions, inputs, arena timers or HP are assigned.
const source=process.env.RIPPLE_EARNED
  ?process.env.RIPPLE_EARNED+"/field-purple-bell.json":new URL("./fixtures/earned-purple-west-vestibule.json",import.meta.url);
const g0=new CampaignGame("low");assert.ok(g0.load(JSON.parse(readFileSync(source,"utf8"))));g0.start();
goSite(g0,"rest");button(g0,"interact");for(let t=0;t<88;t++)g0.step(input());
goSite(g0,"boss");assert.equal(g0.state.context?.id,"boss");assert.equal(g0.state.hero.hp,100);
assert.equal(g0.journey.keys.length,2);const gate=g0.diary();g0.dispose();
const line=[[1,1,0],[109,0,0]];
// Turn the front corner and come around to the clapper with ordinary WASD.
const orbit=[[1,1,0],[192,1,1],[195,1,0],[198,1,1],[202,1,0],[206,1,1],[209,1,0],[211,1,1],[212,1,0],[213,1,1],[214,0,1]];
const tell=[...orbit,[224,1,1],[246,1,0],[261,0,-1],[268,0,0]];
const wave=[...orbit,[218,1,1],[242,1,0],[267,1,-1],[292,0,-1],[299,0,0]];
const pair=(a:V2,b:V2)=>Math.hypot(a.x-b.x,a.z-b.z);
const p=(v:V2)=>({x:v.x,z:v.z});

function run(legs:number[][],press:number,until:number) {
 const g=new CampaignGame("low");assert.ok(g.load(gate));g.start();button(g,"interact");
 const s=g.state,b=s.boss!,h=s.hero,rows=[];assert.equal(b.id,"great-bell");
 try{
  for(let t=1;t<=until;t++) {
   const [,x,z]=legs.findLast(q=>q[0]<=t)!,d=Math.hypot(x,z)||1;
   const before=s.bell?structuredClone(s.bell):null;
   g.step(input({x:x/d,z:z/d,run:true,heldAttack:press>0&&(t===press||t===press+1),
           edges:new Set(press>0&&t===press?["attack"]:[])}));
   const physics=(g as unknown as {body:Surface}).body.foeBody!.translation();
   assert.ok(pair(physics,b)<.00001,"public root is the real Rapier body");
   assert.ok(floorLegal("arena",b,WORLD.metrics.bossRadius)&&b.x>FIELD.arenaSafeX+.8);
   assert.ok(WORLD.arena.covers.every(c=>pair(c,b)>WORLD.metrics.bossRadius+c.r-.003));
   assert.ok(pair(h,b)>WORLD.metrics.bossRadius+WORLD.metrics.heroRadius-.002);
   const events=s.events.filter(e=>e.tick===s.tick);
   rows[t]={hp:b.hp,hpHero:h.hp,h:p(h),root:p(b),body:p(physics),before,
    m:s.bell?structuredClone(s.bell):null,phase:[b.actionId,b.phase,b.phaseT,b.phaseDuration,b.attackYaw],
    events,shots:structuredClone(g.journey.projectiles)};
  }
 }finally{g.dispose();}
 return rows;
}

const hit=(row:ReturnType<typeof run>[number])=>row.events.find((e:Feedback)=>e.bladeContactAge!==undefined&&e.targetId==="great-bell");
for(const [title,press,impact] of [
 ["normal post-wave weak window",146,153],["last weak contact, on the exact closure step",192,199],
] as const) test(title+": ordinary steel gives a real short recoil without rewriting the next phrase",()=>{
 const A=run(line,press,225),B=run(line,0,225);const e=hit(A[impact]);
 assert.equal(e?.kind,"hit");assert.deepEqual(e?.health,{owner:"great-bell",before:147,after:120});
 assert.equal(e?.bladeContactAge,7);assert.equal(e?.cutOpening,"recover");
 assert.equal(A[impact].before?.phase,"open");assert.equal(B[impact].hp,147);
 assert.equal(A[119].hpHero,84);assert.equal(B[119].hpHero,84);
 const a=A[impact-1],u={x:a.root.x-a.h.x,z:a.root.z-a.h.z},l=Math.hypot(u.x,u.z);
 const distances=Array.from({length:8},(_,i)=>{
  const x=A[impact+i].body.x-B[impact+i].body.x,z=A[impact+i].body.z-B[impact+i].body.z;
  assert.ok(Math.abs(z*u.x-x*u.z)/l<.001,"shove is away from steel, not sideways/airborne");
  return (x*u.x+z*u.z)/l;
 });
 assert.ok(distances[0]>.038&&distances[0]<.042);
 assert.ok(distances[2]>.098&&distances[2]<=.100);
 assert.ok(Math.max(...distances.slice(impact===199?6:5).map(Math.abs))<.0005,JSON.stringify(distances));
 for(let t=1;t<=225;t++){
  const x=A[t],y=B[t];
  // After closure there is a walking KCC step, not a published attack. A
  // single collision slide can change when its walk pose returns to idle.
  if(t<=199||t>=213)assert.deepEqual(x.phase.slice(0,4),y.phase.slice(0,4),"all published attack/recovery clocks and next tell");
  else assert.ok(x.m===null&&y.m===null,"original fourteen-step neutral interval");
  assert.deepEqual(x.shots,y.shots);
  if(t<199)assert.deepEqual(x.m,y.m,"all of the original ring, clapper, safe sector and recovery remain fixed");
  if(x.m&&t>=213){
   assert.equal(x.m.phase,"windup");assert.ok(pair(x.m.origin,y.m!.origin)<.0005);
   assert.ok(Math.abs(x.m.yaw-y.m!.yaw)<.001);assert.ok(pair(x.body,x.m.origin)<.015);
  }
 }
 assert.equal(A[199].m,null);assert.equal(A[213].m?.phase,"windup");
});

for(const [title,legs,j,hp,step,phase,age] of [
 ["ordinary blade on clapper at the last tell step",tell,261,132,267,"windup",54],
 ["ordinary blade on clapper during live propagating wave",wave,292,137,298,"wave",30],
] as const) test(title+": actual hull recoil does not move the published source, clapper or hit clock",()=>{
 const A=run(legs as number[][],j,step+12),B=run(legs as number[][],0,step+12);
 const e=hit(A[step]);assert.equal(e?.kind,"hit");assert.deepEqual(e?.health,{owner:"great-bell",before:147,after:hp});
 assert.equal(B[step].hp,147);assert.equal(A[step].m?.phase,phase);assert.equal(A[step].m?.age,age);
 assert.ok(e&&pair(e,A[step].m!.clapper)<=A[step].m!.weakRadius);
 const anchor=A[step-1].m!,pre=A[step-1],dx=pre.root.x-pre.h.x,dz=pre.root.z-pre.h.z,L=Math.hypot(dx,dz);
 let peak=0;
 for(let t=step-3;t<=step+10;t++){
  const a=A[t],b=B[t],age=t-step;
  assert.deepEqual(a.m,b.m,"same source, clapper, boundaries, radius and clock through the transition");
  assert.deepEqual(a.m!.origin,anchor.origin);assert.deepEqual(a.m!.clapper,anchor.clapper);
  const x=a.body.x-b.body.x,z=a.body.z-b.body.z,axial=(x*dx+z*dz)/L;
  peak=Math.max(peak,axial);
  if(age<0||age>=7)assert.ok(Math.abs(axial)<.0005,"no anticipatory or lingering displacement");
  if(age===0)assert.ok(axial>.038&&axial<.042,"actual first impact step, not delayed until recovery");
  // A real KCC sometimes stalls on a return step. Never demand a cosmetic
  // peak or place the body at home to manufacture a perfect easing curve.
  assert.ok(axial>=-.0005&&pair(a.body,A[t-1].body)<.0505);
  assert.ok(Math.abs(x*dz-z*dx)/L<.001);
  assert.ok(pair(a.body,anchor.origin)<=.100&&pair(b.body,anchor.origin)<.015);
  assert.deepEqual(a.phase,b.phase);assert.deepEqual(a.shots,b.shots);assert.equal(a.hpHero,b.hpHero);
  assert.deepEqual(a.events.filter(e=>e.kind==="bell-ring"),b.events.filter(e=>e.kind==="bell-ring").map(e=>{
   // Independent effect IDs advance when a real sword event is added.
   return {...e,id:a.events.find(q=>q.kind==="bell-ring")!.id};
  }));
 }
 assert.ok(peak>.075&&peak<=.1001);
 assert.equal(A[269].m?.phase,"wave");assert.equal(A[269].m?.age,1);
 assert.deepEqual(A[271].events.find(e=>e.kind==="hurt")?.health,{owner:"hero",before:84,after:68});
 assert.deepEqual(B[271].events.find(e=>e.kind==="hurt")?.health,{owner:"hero",before:84,after:68});
});
test("the front rim really rejects the blade before discharge; no leftover push leaks into open",()=>{
 const A=run(line,97,151),B=run(line,0,151);assert.ok(A[104].events.some(e=>e.kind==="block"&&e.sourceId==="great-bell"&&e.bladeContactAge!==undefined));
 assert.equal(A[104].m?.phase,"windup");assert.equal(A[104].hp,147);
 for(let t=104;t<=151;t++)assert.ok(pair(A[t].body,B[t].body)<.00001);
});
