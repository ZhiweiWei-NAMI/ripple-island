import test from "node:test";
import assert from "node:assert/strict";
import { redSailLanes, redSailPose, redSailAge, harbourLook } from "../src/scene/beaconFleet.ts";
import { ARCHIPELAGO, sailable } from "../src/islands/world.ts";
const quay=ARCHIPELAGO["lighthouse-center"].dock;
const pose=(i:number,t:number)=>redSailPose(i,t,{x:0,z:0,yaw:0});
const delta=(a:ReturnType<typeof pose>,b:ReturnType<typeof pose>)=>Math.hypot(a.x-b.x,a.z-b.z);
const state=()=>({mode:"approach",tick:330,epoch:3,hero:{x:24,y:0,z:-32},journey:{region:"land",island:"lighthouse-center",travel:"foot",ending:"lit"},events:[{id:17,epoch:3,tick:150,kind:"ending",source:"hero",target:"world"}]}) as any;
test("Five real water lanes, non-collinear heads, staggered arrival and no last-frame snap",()=>{
 assert.equal(new Set(redSailLanes.map(l=>l.at)).size,5);
 assert.equal(new Set(redSailLanes.map(l=>l.at+l.duration)).size,5);
 for(let i=0;i<5;i++){
  const l=redSailLanes[i],start=pose(i,0),end=pose(i,Infinity),arr=l.at+l.duration;
  assert(Math.hypot(start.x-quay.water.x,start.z-quay.water.z)>9);
  assert(Math.abs(end.yaw-start.yaw)>.9);
  for(let n=0;n<=660;n++){const a=pose(i,n/100);assert(sailable(a,.52),"actual island water and reef envelope");}
  assert(delta(end,pose(i,arr-1/60))<.001);
  assert(delta(end,pose(i,arr-.45))>.04);
  assert.equal(delta(end,pose(i,arr+8)),0);
 }
});
test("Old lit diary, adjacent islands and combat cannot cue a camera or offshore restart",()=>{
 const s=state(),m={x:24,y:.46,z:-32};
 assert.equal(redSailAge(s),3);assert(harbourLook(s,m,12.1,16/9,false)>12.1);
 s.epoch++;s.events=[];const q={x:24,y:.46,z:-32};assert.equal(redSailAge(s),Infinity);
 assert.equal(harbourLook(s,q,12.1,16/9,false),12.1);assert.deepEqual(q,{x:24,y:.46,z:-32});
 for(const j of [{...state(),mode:"arena"},{...state(),journey:{...s.journey,island:"moon-shell"}},{...state(),journey:{...s.journey,region:"sea",travel:"boat"}}]){
  assert.equal(harbourLook(j,q,25.5,2,false),25.5);assert.deepEqual(q,{x:24,y:.46,z:-32});
 }
});
test("Moving away releases the look for this real receipt, even on a double back",()=>{
 const s=state(),q={x:24,y:.46,z:-32};harbourLook(s,{...q},12.1,2,false);
 s.hero.z-=2;assert.equal(harbourLook(s,q,12.1,2,false),12.1);
 s.hero.z+=2;assert.equal(harbourLook(s,q,12.1,2,false),12.1);assert.deepEqual(q,{x:24,y:.46,z:-32});
});
