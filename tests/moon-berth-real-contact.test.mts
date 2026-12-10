import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import R from '@dimforge/rapier3d-compat';import {Vector3} from 'three';
import {Surface,readyPhysics} from '../src/game/physics.ts';import {CampaignGame} from '../src/game/campaign.ts';import {input} from './route-tools.ts';
import {ARCHIPELAGO,groundHeight,walkable,surfaceAt} from '../src/islands/world.ts';import {plankAt} from '../src/islands/harbour-planks.ts';
import {MOON_QUAY as q,moonShoeFloor,moonQuayTerrain,moonShoeStart} from '../src/islands/moon-berth.ts';
import {makeCourier} from '../src/actors/courier.ts';import {CourierPose} from '../src/actors/pose.ts';
const id='moon-shell',isle=ARCHIPELAGO[id],at=(t:number,w=0)=>({x:q.a.x+t*q.ux+w*q.uz,z:q.a.z+t*q.uz-w*q.ux});
await readyPhysics();
test('both outer plank edges, square ends, the actual seam and dry sand vs open water; real Rapier rays including the empty-water misses',()=>{
 const a=isle.rooms.find(n=>n.id==='market')!,s=new Surface('approach',a.at,null,{bounds:isle.bounds,walk:(p,r)=>walkable(id,p,r),
  height:p=>groundHeight(id,p),surface:p=>surfaceAt(id,p),colliders:isle.colliders,quay:q,localCap:moonQuayTerrain(),spawnHeight:p=>moonShoeStart(p.x,p.z)});
 const ray=(p:{x:number;z:number})=>{const hit=s.world.castRay(new R.Ray({x:p.x,z:p.z,y:1},{x:0,y:-1,z:0}),2,true,undefined,undefined,s.heroCollider);return hit?1-hit.timeOfImpact:-Infinity;};
 try{
  for(let i=0;i<=q.n;i++){
   for(const w of [-q.width/2+.001,0,q.width/2-.001]){const p=at(i*q.spacing,w);assert.ok(plankAt(q,p.x,p.z));assert.ok(Math.abs(ray(p)-q.top)<.00002);}
   for(const w of [-q.width/2-.001,q.width/2+.001]){const p=at(i*q.spacing,w);assert.equal(plankAt(q,p.x,p.z),false);assert.ok(ray(p)<q.top-.002);}
   if(i<q.n){const p=at((i+.5)*q.spacing);assert.equal(plankAt(q,p.x,p.z),false);assert.ok(ray(p)<q.top-.002);assert.ok(Math.abs(ray(p)-moonShoeFloor(p.x,p.z))<.00002);}
  }
  for(const t of [-q.depth/2-.001,q.len+q.depth/2+.001]){const p=at(t);assert.equal(plankAt(q,p.x,p.z),false);assert.ok(ray(p)<q.top-.002);}
  const wet=[isle.dock.water,at(q.len+.98),at(q.len+1.2,.35)];for(const p of wet){assert.equal(walkable(id,p,0),false);assert.equal(moonShoeFloor(p.x,p.z),-Infinity);assert.equal(ray(p),-Infinity);}
  const dry=at(-.40);assert.ok(walkable(id,dry,.2));assert.equal(plankAt(q,dry.x,dry.z),false);assert.ok(Math.abs(ray(dry)-moonShoeFloor(dry.x,dry.z))<.00002);
 }finally{s.dispose();}
});
test('two unedited official diaries: twenty distinct physical steps; leading sole lands before trailing sole, both feet really plant, then walk the wood/sand lip both ways',()=>{
 for(const [file,assist] of [['first',false],['revisit',true]] as const){
  const g=new CampaignGame('low'),r=makeCourier(),pose=new CourierPose(r),s=g.state,h=s.hero;
  const save=JSON.parse(fs.readFileSync(new URL('./fixtures/official-native-before-moon-'+file+'.json',import.meta.url),'utf8'));const soles=[[],[]] as number[][],V=new Vector3(),geo=r.skin.geometry,a=geo.getAttribute('position');
  for(const [i,side] of ['L','R'].entries()){const range=geo.userData.courierSourceParts['Boot • grounded layered sole '+side],seen=new Set<string>();
   for(let k=range[0];k<range[1];k++){const key=[a.getX(k),a.getY(k),a.getZ(k)].join();if(!seen.has(key)){soles[i].push(k);seen.add(key);}}assert.equal(soles[i].length,32);}
  try{g.start();assert.ok(g.load(save));if(assist){assert.ok(g.command('assist'));assert.equal(g.journey.assist,true);}
   const step=(f={})=>{g.step(input(f));pose.update(s);r.world.updateMatrixWorld(true);r.skin.skeleton.update();
    return soles.map(ids=>{let gap=Infinity;for(const k of ids){r.skin.getVertexPosition(k,V).applyMatrix4(r.skin.matrixWorld);gap=Math.min(gap,V.y-moonShoeFloor(V.x,V.z));}
     assert.ok(gap>-.00085,'actual boot under finite shore '+gap);return gap;});};
   for(let i=0;i<32;i++)step();const pri={...h},startingKeys=g.journey.keys.slice();let supported=0,free=0;const key={edges:new Set(['interact'])};
   step(key);assert.equal(g.journey.transition?.progress,0);
   for(let i=1;i<=20;i++){const d=step();if(i<20)assert.equal(g.journey.transition?.progress,i/20);
    if(i===18){assert.ok(Math.abs(d[0])<.001);assert.ok(d[1]>.002);supported++;}
    if(Number.isFinite(d[0])&&d[0]>.05)free++;
   }assert.equal(supported,1);assert.ok(free>1);assert.equal(g.journey.region,'land');
   assert.deepEqual(g.journey.keys,startingKeys);assert.ok(Math.hypot(h.x-pri.x,h.z-pri.z)>1.45);
   let gap=step();for(let i=0;i<16;i++)gap=step();assert.ok(gap.every(v=>Math.abs(v)<.001));
   const row=s.events.findLast(e=>e.kind==='landfall');assert.equal(row?.landfall?.via,'boat');assert.equal(row?.landfall?.firstVisit,file==='first');
   const walk=(p:{x:number;z:number})=>{let length=0;for(let n=0;n<135;n++){
    const dx=p.x-h.x,dz=p.z-h.z,d=Math.hypot(dx,dz);if(d<.16)break;const old={x:h.x,z:h.z};step({x:dx/d,z:dz/d});length+=Math.hypot(h.x-old.x,h.z-old.z);
   }assert.ok(Math.hypot(h.x-p.x,h.z-p.z)<.16);assert.ok(length>3);for(let i=0;i<28;i++)gap=step();assert.ok(gap.every(v=>Math.abs(v)<.001));};
   walk({x:-25.6,z:-44.02});assert.ok(h.y<.004);walk(isle.dock.land);assert.ok(Math.abs(h.y-q.top)<.003);
   step(key);for(let i=0;i<20;i++)step();assert.equal(g.journey.region,'sea');assert.equal(g.journey.transition,undefined);
  }finally{r.dispose();g.dispose();}
 }
});
