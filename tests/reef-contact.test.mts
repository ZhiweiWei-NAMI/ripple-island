import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readyPhysics, len } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { SEA_REEFS, ARCHIPELAGO, sailable, signedLand } from "../src/islands/world.ts";
import { input } from "./route-tools.ts";
await readyPhysics();

// Exported by diary() after sailing from earned one-, three-, or five-seal docks.
// Directed drives reload the original gameplay export, never set a pose, velocity or contact.
const starts = JSON.parse(readFileSync(new URL("./fixtures/earned-reef-approaches.json", import.meta.url), "utf8"));
const open=(key:string)=>{ const g=new CampaignGame("low");assert.ok(g.load(starts[key]));g.start();return g; };
const dir=(d:number)=>({x:Math.sin(d*Math.PI/180),z:Math.cos(d*Math.PI/180)});
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const hull=.42;
const shore=(p:{x:number,z:number})=>Math.min(...Object.values(ARCHIPELAGO).map(a=>signedLand(a,p)-hull));
function take(g:CampaignGame,degrees:number) {
  const h=g.state.hero, p={x:h.x,z:h.z}, f=dir(degrees);
  const head=h.yaw+Math.max(-.082,Math.min(.082,wrap(Math.atan2(f.x,f.z)-h.yaw)));
  const before=g.journey.boat.speed, v=Math.min(6.65,before+.105);
  const want={x:p.x+v*Math.sin(head)/60,z:p.z+v*Math.cos(head)/60};
  g.step(input(f));
  assert.equal(g.journey.travel,"boat");assert.ok(sailable(h,hull));
  assert.ok(Math.abs(60*len(p,h)-h.speed)<1e-8);
  return {p,head,want,before,v:h.speed,bank:g.journey.boat.speed,moved:len(p,h)};
}
const cases=[["first",0,-135,90],["second",1,280,135],["third",2,-135,90]] as const;
for(const [key,index,aim,turn] of cases)test("head-on first step, sustained stall and real escape at reef "+(index+1),()=>{
 const g=open(key),r=SEA_REEFS[index],h=g.state.hero;
 try {
  let hit=false;
  for(let k=0;k<100;k++){
   const q=take(g,aim);
   if(len(q.want,r)>=r.r+hull)continue;
   // Independent first-contact geometry: bow normal within 0.5°, not the adjacent shore.
   assert.ok(Math.abs(wrap(Math.atan2(r.x-q.p.x,r.z-q.p.z)-q.head))<.5*Math.PI/180);
   assert.ok(shore(q.want)>.09&&q.before>6.6);
   assert.deepEqual([q.v,q.bank,q.moved],[0,0,0]);hit=true;break;
  }
  assert.ok(hit);
  for(let n=0;n<100;n++){const q=take(g,aim);assert.deepEqual([q.v,q.bank,q.moved],[0,0,0]);}
  // At reef 3 a normal helm release catches the nearby dock line. Reapplying
  // the same bearing must not buy another few centimetres or a pulse.
  const anchor={x:h.x,z:h.z};
  for(let n=0;n<7;n++){g.step(input());assert.ok(len(anchor,h)===0);}
  if(index===2)assert.ok(g.journey.mooring);
  for(let n=0;n<25;n++){
   const q=take(g,aim);assert.deepEqual([q.v,q.bank,q.moved],[0,0,0]);
  }
  assert.ok(!g.journey.mooring);
  let firstSpeed=0;
  for(let n=0;n<85;n++){
   const q=take(g,aim+turn);assert.ok(q.bank-q.before<.105001);
   if(!firstSpeed&&q.v>0){firstSpeed=q.v;assert.ok(firstSpeed<.105001);}
  }
  assert.ok(firstSpeed>0&&len(anchor,h)>3.7&&g.journey.boat.speed>6.5);
  assert.ok(len(h,r)>r.r+hull+2.5);
 }finally{g.dispose();}
});
for(const [key,index,helm,kind] of [
 ["first",0,-151,"reef"],["secondSkim",1,220,"reef"],["third",2,-149,"reef"],["westernShore",1,194,"shore"]
] as const)test("a legal axial slide survives: "+key,()=>{
 const g=open(key),h=g.state.hero,r=SEA_REEFS[index];
 try{
  let found=false;
  for(let n=0;n<125;n++){
   const q=take(g,helm),st=shore(q.want),gap=len(q.want,r)-r.r-hull;
   if(sailable(q.want,hull)||q.before<3)continue;
   if(kind==="reef" ? !(st>.045&&gap<0&&Math.abs(wrap(Math.atan2(r.x-q.p.x,r.z-q.p.z)-q.head))>.9) : !(st<0&&gap>.28))continue;
   const dx=Math.abs(h.x-q.p.x),dz=Math.abs(h.z-q.p.z);
   if(q.v<1||!((dx<1e-9)!==(dz<1e-9)))continue;
   const start={x:h.x,z:h.z};for(let k=0;k<8;k++)take(g,helm);
   assert.ok(len(start,h)>.15);found=true;break;
  }
  assert.ok(found,"each course must exercise a real (not open-water) wall slide");
 }finally{g.dispose();}
});
test("earned CHK099 angle still leaves from rest on real helm input; a stalled hold cannot creep",()=>{
 const g=open("windDock"),h=g.state.hero;try{
  let at:{x:number,z:number}|undefined;
  for(let n=0;n<145;n++){
   const q=take(g,-90);
   if(!at&&len(q.want,SEA_REEFS[2])<SEA_REEFS[2].r+hull&&shore(q.want)>1&&q.v===0)at={...q.p};
   if(at){assert.ok(len(at,h)===0);assert.equal(q.bank,0);}
  }
  assert.ok(at);
  const start=h.yaw;for(let k=0;k<65;k++){const q=take(g,-45);assert.ok(q.bank-q.before<.105001);}
  assert.ok(Math.abs(wrap(h.yaw-start)-Math.PI/4)<1e-8&&len(at,h)>3.5&&h.speed>6.6);
 }finally{g.dispose();}
});
