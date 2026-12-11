import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { BELL_SONIC } from "../src/game/bell.ts";
import { FIELD, RULE, WORLD, type V2, type Feedback } from "../src/game/contract.ts";
import { type Surface, floorLegal, readyPhysics } from "../src/game/physics.ts";
import { button, goSite, input } from "./route-tools.ts";

import {Triangle,Vector3,type SkinnedMesh} from "three";
import {displayFieldCast} from "../src/actors/fieldContactCast.ts";
import {originalBodySource} from "../src/actors/creatures.ts";
import type {GameState,Pawn} from "../src/game/contract.ts";
await readyPhysics();
// A normal-cut index is earned in play and persists in the diary. These two raw
// two-seal saves carry identical A027/armour, but 0 and 2 successful prior cuts.
// Heal at the real rest site and walk to the gate. Never reset the counter/position.
const fixture=(s:string)=>new URL("./fixtures/"+s+".json",import.meta.url);
function approach(path:string|URL){
 const g=new CampaignGame("low");try{assert.ok(g.load(JSON.parse(readFileSync(path,"utf8"))));g.start();
  assert.deepEqual(g.journey.keys,["morning-moss","moon-shell"]);
  assert.equal(g.journey.equipment.weapon,3);assert.equal(g.journey.equipment.armor,3);
  const start=g.journey.windBeat??0;goSite(g,"rest");button(g,"interact");for(let t=0;t<88;t++)g.step(input());
  goSite(g,"boss");assert.equal(g.state.context?.id,"boss");assert.equal(g.state.hero.hp,100);
  assert.equal(g.journey.windBeat??0,start,"neither rest nor walking resets an earned normal-cut style");
  return g.diary();
 }finally{g.dispose();}
}
const gate=approach(fixture("earned-purple-west-vestibule")),thirdGate=approach(fixture("earned-purple-practice-third-cut"));
assert.equal(gate.journey.windBeat,0);assert.equal(thirdGate.journey.windBeat,2);
assert.deepEqual(gate.hero,thirdGate.hero,"same legal departure point, health and stamina");
const arr=()=>new Vector3(),tri=new Triangle(),A=arr(),B=arr(),C=arr(),P=arr(),Q=arr();
function skinReceipt(s:GameState,b:Pawn,e:Feedback){
 // Independent of the collision index: search the submitted original skin and
 // identify the nearest physical triangle from its native vertex weights.
 const m=displayFieldCast(s,b).world.getObjectByName("moss.cast."+b.id+".folded-and-bound") as SkinnedMesh;
 const raw=originalBodySource(m)!;assert.equal(raw.f.length,6064);let index=-1,best=Infinity;
 const v=(i:number,p:Vector3)=>m.getVertexPosition(i,p).applyMatrix4(m.matrixWorld);P.set(e.x,e.y,e.z);
 for(let i=0;i<raw.f.length;i++){v(i*3,A);v(i*3+1,B);v(i*3+2,C);
  const d=tri.set(A,B,C).closestPointToPoint(P,Q).distanceToSquared(P);if(d<best){best=d;index=i;}}
 const votes=new Map<string,number>();for(const i of raw.f[index].slice(0,3)){
  const p=raw.v[i];for(let k=3;k<p.length;k+=2){const name=raw.b[p[k]][0];votes.set(name,(votes.get(name)??0)+(p.length===4?1:p[k+1]/255));}}
 return {gap:Math.sqrt(best),part:[...votes].sort((a,b)=>b[1]-a[1])[0][0]};
}
const line=[[1,1,0],[109,0,0]];
// Turn the front corner and come around to the clapper with ordinary WASD.
const orbit=[[1,1,0],[192,1,1],[195,1,0],[198,1,1],[202,1,0],[206,1,1],[209,1,0],[211,1,1],[212,1,0],[213,1,1],[214,0,1]];
const tell=[...orbit,[224,1,1],[246,1,0],[261,0,-1],[268,0,0]];
const wave=[...orbit,[218,1,1],[242,1,0],[267,1,-1],[292,0,-1],[299,0,0]];
const pair=(a:V2,b:V2)=>Math.hypot(a.x-b.x,a.z-b.z);
const p=(v:V2)=>({x:v.x,z:v.z});

function run(legs:number[][],press:number,until:number,diary=gate) {
 const g=new CampaignGame("low");assert.ok(g.load(diary));g.start();button(g,"interact");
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
   const e=events.find(e=>((e.kind==="hit"&&e.targetId==="great-bell")||(e.kind==="block"&&e.sourceId==="great-bell"))&&e.bladeContactAge!==undefined);
   rows[t]={skin:e?skinReceipt(s,b,e):null,hp:b.hp,hpHero:h.hp,h:p(h),root:p(b),body:p(physics),before,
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
 assert.equal(e?.normalCut,"flat");assert.equal(A[impact].skin?.part,"shell.hinge");assert.ok(A[impact].skin!.gap<.000002);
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

for(const profile of [
 {label:"first-cut west",book:gate,style:"flat",tellPart:"shell.hinge",wavePart:"shell.hinge"},
 {label:"third-cut north",book:thirdGate,style:"cleave",tellPart:"frame",wavePart:"frame"},
]as const){
for(const [title,legs,j,hp,step,phase,age] of [
 ["steel inside the clapper weak window on the last tell step",tell,261,132,267,"windup",54],
 ["steel reaches the surface inside the clapper weak window of the live wave",wave,292,137,profile.style==="cleave"?298:299,"wave",profile.style==="cleave"?30:31],
] as const) test(profile.label+" "+title+": actual hull recoil does not move the published source, clapper or hit clock",()=>{
 const A=run(legs as number[][],j,step+12,profile.book),B=run(legs as number[][],0,step+12,profile.book);
 const e=hit(A[step]);assert.equal(e?.kind,"hit");assert.deepEqual(e?.health,{owner:"great-bell",before:147,after:hp});
 assert.equal(B[step].hp,147);assert.equal(A[step].m?.phase,phase);assert.equal(A[step].m?.age,age);
 assert.equal(e?.normalCut,profile.style);assert.equal(A[step].skin?.part,j===261?profile.tellPart:profile.wavePart);assert.ok(A[step].skin!.gap<.000002);
 assert.ok(e&&pair(e,A[step].m!.clapper)<=A[step].m!.weakRadius);
 if(j===292){
  assert.equal(hit(A[step-1]),undefined);assert.equal(A[step-1].hp,147);
  assert.equal(hit(A[step+1]),undefined);
  if(profile.style==="cleave"){
   const wind=A[step+1].events.find(e=>e.kind==="wind-contact"&&e.targetId==="great-bell");
   assert.deepEqual(wind?.health,{owner:"great-bell",before:137,after:126});
   assert.equal(A[step+1].hp,126);
  }else assert.equal(A[step+1].hp,hp);
 }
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
 for(const rows of [A,B]){
   const start=rows[269],rings=start.events.filter(e=>e.kind==="bell-ring"&&e.sourceId==="great-bell");
   assert.equal(rings.length,1);
   assert.deepEqual(p(rings[0]),start.m!.origin);
   assert.equal(start.m!.sonic?.length,4);
   const now=rows[271], prev=rows[270];
   assert.equal(now.m!.age,3);
   const from=prev.m!.sonic!,to=now.m!.sonic!;
   // Independent closest point from the *actual* four published motion
   // segments, not the retired annulus or the production collision helper.
   for(let lane=0;lane<4;lane++){
    assert.ok(from[lane].alive&&to[lane].alive);
    const u=from[lane],v=to[lane],dx=v.x-u.x,dz=v.z-u.z;
    const f=Math.max(0,Math.min(1,((now.h.x-u.x)*dx+(now.h.z-u.z)*dz)/(dx*dx+dz*dz)));
    assert.ok(pair({x:u.x+f*dx,z:u.z+f*dz},now.h)>WORLD.metrics.heroRadius+BELL_SONIC.radius,
          "no true sonic lane intersects the hero on the retired t271 annular hit");
   }
   assert.equal(now.hpHero,84);
   assert.equal(now.events.some(e=>e.kind==="hurt"&&e.target==="hero"),false);
 }
});
test(profile.label+" the front rim really rejects the blade before discharge; no leftover push leaks into open",()=>{
 const A=run(line,97,151,profile.book),B=run(line,0,151,profile.book);assert.ok(!A[104].events.some(e=>e.kind==="block"&&e.bladeContactAge!==undefined));
 assert.ok(A[105].events.some(e=>e.kind==="block"&&e.sourceId==="great-bell"&&e.bladeContactAge!==undefined&&e.normalCut===profile.style));
 assert.equal(A[105].skin?.part,"shell.hinge");assert.ok(A[105].skin!.gap<.000002);
 assert.equal(A[105].m?.phase,"windup");assert.equal(A[105].hp,147);assert.equal(A[104].hp,147);
 for(let t=104;t<=151;t++)assert.ok(pair(A[t].body,B[t].body)<.00001);
});

}
// Fixed third-cut copy from the completed campaign run. Journal bytes unchanged;
// ambient location and rest history cannot substitute for this contact predicate.
function thirdCutCourses(book:ReturnType<typeof approach>,label:string){
 for(const [j,step,open,after] of [[146,154,true,120],[191,199,true,120],[192,200,false,132]]as const)
 test(label+" A027 third cut J"+j+(open?" catches the actual opening":" misses the closure but hits the shell in neutral"),()=>{
  const a=run(line,j,225,book),b=run(line,0,225,book);
  const swings=a.flatMap(r=>r?.events.filter(e=>e.kind==="swing")??[]);assert.equal(swings.length,1);assert.equal(swings[0].normalCut,"cleave");
  for(let t=1;t<step;t++){assert.equal(a[t].hp,147);assert.ok(pair(a[t].body,b[t].body)<.00001);}
  assert.equal(hit(a[step-1]),undefined);assert.equal(hit(b[step]),undefined);
  const e=hit(a[step]);assert.equal(e?.kind,"hit");assert.equal(e?.normalCut,"cleave");assert.equal(e?.bladeContactAge,8);
  assert.deepEqual(e?.health,{owner:"great-bell",before:147,after});assert.equal(e?.cutOpening,open?"recover":undefined);
  assert.equal(a[step].skin?.part,"shell.hinge");assert.ok(a[step].skin!.gap<.000002);
  assert.equal(a[step].before?.phase,open?"open":undefined);assert.equal(a[199].m,null);assert.equal(b[199].m,null);
  if(j===191){assert.equal(a[step].before?.age,53);assert.equal(a[step].m,null);}
  if(j===192){assert.equal(a[199].hp,147);assert.equal(a[199].before?.age,53);assert.equal(a[200].before,null);}
  assert.deepEqual(a[step+1].events.find(e=>e.kind==="wind-contact")?.health,{owner:"great-bell",before:after,after:after-11});
  assert.equal(a.flatMap(r=>r?.events.filter(e=>e.kind==="wind-contact")??[]).length,1);
  assert.ok(!b.some(r=>r?.events.some(e=>e.kind==="wind-contact")));assert.equal(b[225].hp,147);
  for(let t=1;t<=199;t++)assert.deepEqual(a[t].m,b[t].m,"same original ring, sector, source and closure in no-J control");
  for(const row of [a[119],b[119]])assert.deepEqual(row.events.find(e=>e.kind==="hurt")?.health,{owner:"hero",before:100,after:84});
  if(open){const first=pair(a[step].body,b[step].body);assert.ok(first>.038&&first<.042);
   const peak=Math.max(...Array.from({length:5},(_,i)=>pair(a[step+i].body,b[step+i].body)));
   assert.ok(peak>.075&&peak<=.101);assert.ok(pair(a[step+7].body,b[step+7].body)<.001);}
 });}
thirdCutCourses(thirdGate,"fixed North Practice diary");
if(process.env.RIPPLE_EARNED){
 const external=approach(process.env.RIPPLE_EARNED+"/field-purple-bell.json");
 if(external.journey.windBeat===2)thirdCutCourses(external,"environment-earned North Practice diary");
 else test("environment-earned two-seal diary declares its real first-cut profile",()=>{
  assert.equal(external.journey.windBeat??0,0,"expected one of the two recorded first-cut profiles");
  for(const [j,t] of [[146,153],[192,199]]){const a=run(line,j,t+2,external),b=run(line,0,t+2,external);
   assert.equal(hit(a[t])?.normalCut,"flat");assert.equal(hit(a[t])?.bladeContactAge,7);
   assert.deepEqual(hit(a[t])?.health,{owner:"great-bell",before:147,after:120});assert.equal(a[t].skin?.part,"shell.hinge");
   assert.equal(b[t].hp,147);assert.equal(a[t+1].events.some(e=>e.kind==="wind-contact"),false);assert.deepEqual(a[119].m,b[119].m);}
 });
}

test("third actual cut against the real raised bell rim spends Wind without an ordinary HP or Ember receipt",()=>{
 const a=run(line,97,122,thirdGate),events=a.flatMap(r=>r?.events??[]);
 const sw=events.find(e=>e.kind==="swing")!,block=events.find(e=>e.kind==="block"&&e.bladeActionId===sw.bladeActionId);
 assert.ok(block&&block.sourceId==="great-bell"&&block.health===undefined);
 assert.equal(a[105].hp,147);
 assert.ok(!events.some(e=>e.health&&e.bladeActionId===sw.bladeActionId||e.kind==="ember-mark"));
 const wind=events.filter(e=>e.kind==="wind-start"||e.kind==="wind-release");
 assert.deepEqual(wind.map(e=>[e.kind,e.tick-sw.tick,e.originCutActionId]),
  [["wind-start",RULE.activeEnd,sw.bladeActionId],["wind-release",RULE.activeEnd+1,sw.bladeActionId]]);
});
