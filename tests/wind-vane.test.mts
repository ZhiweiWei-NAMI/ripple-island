import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readyPhysics} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {input,button} from './route-tools.ts';

// Both diaries were exported in the real world, at the same lamp, by walking
// from an earned five-island route. The five-seal diary has not yet calibrated.
await readyPhysics();
const saves=JSON.parse(readFileSync(new URL('./fixtures/wind-vane-earned.json',import.meta.url),'utf8'));
function open(seals:4|5){
 const g=new CampaignGame('low');assert.ok(g.load(saves[seals]));g.start();g.step(input());return g;
}
test('four seals: the physical vane offers no action, and E cannot spend the lock or change the save',()=>{
 const g=open(4);try{
   const before=g.diary(),r=g.saveRevision,notice=g.message;
   assert.equal(g.journey.room,'逆风走廊');assert.equal(g.state.context,null);
   button(g,'interact');assert.deepEqual(g.journey.flags,before.journey!.flags);
   assert.equal(g.journey.puzzles['wind-lantern'],undefined);assert.equal(g.journey.keys.length,4);
   assert.equal(g.saveRevision,r);assert.equal(g.message,notice);assert.equal(g.journey.ending,'unlit');
   assert.ok(!g.state.events.some(e=>e.kind==='chest-rope'||e.kind==='ending'));
 }finally{g.dispose()}
});
test('five seals: one real action opens the original clasp only; the persistent vane cannot repay, re-trigger, or light the tower',()=>{
 const g=open(5),reload=new CampaignGame('low');try{
   assert.equal(g.state.context?.id,'puzzle');assert.equal(g.state.context?.label,'校正风灯');
   const j=g.journey,prior=[...j.flags],crystals=j.crystals;
   button(g,'interact');assert.deepEqual(j.flags,prior);for(let i=0;i<42;i++)g.step(input());assert.deepEqual(j.flags,[...prior,'puzzle:wind-lantern']);
   assert.equal(j.puzzles['wind-lantern'],1);assert.equal(j.crystals,crystals);assert.equal(g.state.context,null);
   button(g,'interact');const snap=g.diary();
   assert.equal(g.state.events.filter(e=>e.kind==='chest-rope'&&e.sourceId==='puzzle:wind-lantern'&&e.targetId==='chest:wind-lantern').length,1);
   assert.ok(!g.state.events.some(e=>e.kind==='ending'));assert.equal(j.ending,'unlit');
   assert.ok(reload.load(snap));reload.start();reload.step(input());
   assert.equal(reload.journey.puzzles['wind-lantern'],1);assert.equal(reload.journey.crystals,crystals);
   assert.equal(reload.journey.ending,'unlit');assert.equal(reload.state.context,null);
   assert.ok(!reload.state.events.some(e=>e.kind==='chest-rope'||e.kind==='ending'));
 }finally{g.dispose();reload.dispose()}
});

import {siteOf,WIND_STAIR_GATE as gate,walkable,ARCHIPELAGO} from '../src/islands/world.ts';
import {vaneAge,vaneGrip,vanePivot,vaneTurn,VANE_LATCH} from '../src/game/wind-vane.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {route,goSite,pathfind} from './route-tools.ts';
import * as T from 'three';

test('grounded working hand follows the timber through the turn; only the actual unlocked chest pays seven',()=>{
 const g=open(5),rig=makeCourier(),pose=new CourierPose(rig),cold=new CampaignGame('low'),s=siteOf('wind-lantern','puzzle')!;
 const parts=rig.skin.geometry.userData.courierSourceParts as Record<string,[number,number]>;
 const Y=new T.Vector3(0,1,0),P=new T.Vector3(),nearest=new T.Vector3(),pivot=new T.Vector3(s.x+vanePivot[0],vanePivot[1],s.z+vanePivot[2]);
 try{
  pose.update(g.state);button(g,'interact');
  for(let i=0;i<60;i++){
   const age=vaneAge(g.state);assert.equal(age,i);pose.update(g.state);
   assert.equal(g.journey.travel,'foot');assert.equal(g.state.hero.grounded,true);
   assert.equal(g.journey.flags.includes(gate.flag),i>=VANE_LATCH);assert.equal(g.journey.crystals,103);
   if(i>=19&&i<=VANE_LATCH){
    const q=vaneGrip(i),palm=rig.named['moss.hero.palm.R'].getWorldPosition(P);
    assert(Math.hypot(palm.x-q.x,palm.y-q.y,palm.z-q.z)<.025);
    const angle=vaneTurn(i),a=new T.Vector3(-.27,-.166,.039).applyAxisAngle(Y,angle).add(pivot),b=new T.Vector3(.85,.524,-.121).applyAxisAngle(Y,angle).add(pivot),axis=new T.Line3(a,b);
    let gap=Infinity;
    for(const part of ['Paper mitten • R','Thumb • R']){const [lo,hi]=parts[part];for(let n=lo;n<hi;n++){rig.skin.getVertexPosition(n,P).applyMatrix4(rig.skin.matrixWorld);gap=Math.min(gap,P.distanceTo(axis.closestPointToPoint(P,true,nearest)));}}
    assert(gap<.034,'no glove vertex within the minimum physical beam radius: '+gap);
   }
   g.step(input());
  }
  for(const [x,z] of [[56.24,-14.98],[55.84,-17.58],[55.15,-19.30]])route(g,{x,z},.17);
  goSite(g,'chest');button(g,'interact');button(g,'interact');assert.equal(g.journey.crystals,110);assert(cold.load(g.diary()));cold.start();cold.step(input());button(cold,'interact');
  assert.equal(cold.journey.crystals,110);assert.equal(cold.journey.ending,'unlit');assert.equal(vaneAge(cold.state),-1);
 }finally{rig.dispose();cold.dispose();g.dispose()}
});

test('old uncalibrated foot save inside the stair recovers safely; the normal route to the runway is never gated',()=>{
 // Produced after restart by walking to the chest without E on stock 3592c8; no diary edits.
 const old=JSON.parse(readFileSync(new URL('./fixtures/wind-stair-legacy-locked.json',import.meta.url),'utf8')),g=new CampaignGame('low'),id='wind-lantern',w=ARCHIPELAGO[id];
 try{
  assert.equal(old.journey.room,'千灯梯小储室');assert(!old.journey.flags.includes(gate.flag));assert(g.load(old));g.start();g.step(input());
  assert.equal(g.journey.room,'逆风走廊');assert.equal(g.journey.crystals,103);assert.deepEqual(g.journey.flags,old.journey.flags);assert(walkable(id,g.state.hero,.32,g.journey.flags));
  const chest=siteOf(id,'chest')!,path=(end:{x:number;z:number},flags:string[])=>pathfind(g.state.hero,end,p=>walkable(id,p,.32,flags),w.bounds,.11);
  assert.throws(()=>path(chest,[]));assert(path(chest,[gate.flag]).length);assert(path(siteOf(id,'updraft')!,[]).length);
  route(g,siteOf(id,'updraft')!);assert(!g.journey.flags.includes(gate.flag));assert.equal(g.journey.crystals,103);
 }finally{g.dispose()}
});
