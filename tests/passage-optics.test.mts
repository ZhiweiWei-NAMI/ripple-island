import assert from 'node:assert/strict';
import test from 'node:test';
import {ISLAND_IDS} from '../src/islands/contract.ts';
import {ARCHIPELAGO,dist,mooringEye} from '../src/islands/world.ts';
import {berthActive,BERTH_LIGHT_RADIUS,beaconFoot,bearing,skylineYaw,wrap,horizonView,berthEdge,quayLights} from '../src/scene/passageOptics.ts';
test('all six harbours: inclusive real-water 18m gate in eight bearings, immutable physical shoulders, no land or global highlights',()=>{
 assert.equal(BERTH_LIGHT_RADIUS,18);assert.equal(quayLights.length,6);
 for(const [i,id] of ISLAND_IDS.entries()){
  const d=ARCHIPELAGO[id].dock;assert.deepEqual(quayLights[i].eyes,[mooringEye(id,-1),mooringEye(id,1)]);
  assert.ok(Math.abs(dist(...quayLights[i].eyes as [typeof d.water,typeof d.water])-2.42)<1e-8);
  for(let a=0;a<Math.PI*2;a+=Math.PI/4)for(const r of [0,2.13,17.8,17.999,18,18.001,18.2,28]){
   const at={x:d.water.x+Math.cos(a)*r,z:d.water.z+Math.sin(a)*r};
   assert.equal(berthActive(id,at,true),r<=18,id+' '+a+' '+r);assert.equal(berthActive(id,at,false),false);
  }
  // Buoy hulls are exactly the shoulders of the existing pier, not a
  // mini-map or guide coordinate and not dots near the sailing hero.
  const [a,b]=ARCHIPELAGO[id].routes.find(r=>r.kind==='pier')!.points;
  const n=dist(a,b);
  for(const [j,side] of ([-1,1] as const).entries()){
   const p=quayLights[i].eyes[j];assert.ok(Math.abs(p.x-d.water.x-side*(b.z-a.z)/n*1.21)<1e-8);
   assert.ok(Math.abs(p.z-d.water.z+side*(b.x-a.x)/n*1.21)<1e-8);
  }
 }
});
test('360-degree positions and real helm directions always keep the physical tower within the maritime panorama',()=>{
 for(let x=-40;x<=96;x+=6)for(let z=-105;z<=25;z+=6)for(let yaw=-Math.PI;yaw<Math.PI;yaw+=.35){
  const at={x,z},delta=wrap(bearing(at,beaconFoot)-skylineYaw(at,yaw));
  assert.ok(Math.abs(delta)<=horizonView.maxOffset+1e-8);
 }
 for(const side of [-1,1])for(const helm of [-2.7,-1.2,.2,1.7,2.9]){const at={x:beaconFoot.x-side*60,z:beaconFoot.z};
   const rel=wrap(bearing(at,beaconFoot)-skylineYaw(at,helm));assert.equal(Math.sign(rel),side);}
 const e=berthEdge({x:370,y:218},[{x:200,y:-130},{x:264,y:-99}],844,390,true)!;
 assert.ok(e.x<370&&e.y<218);assert.ok(e.y>130);assert.ok(Math.abs((e.x-370)*e.dy-(e.y-218)*e.dx)<1e-8);
 assert.equal(berthEdge({x:370,y:218},[{x:352,y:188},{x:380,y:210}],844,390,true),null);
});
