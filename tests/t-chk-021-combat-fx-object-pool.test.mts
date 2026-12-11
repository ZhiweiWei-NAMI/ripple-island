import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as T from 'three';
import type {SeaShot} from '../src/game/campaign-types.ts';
import type {Feedback,GameState,Pawn} from '../src/game/contract.ts';
import {witness,type RobeWitness} from '../src/fx/a017-surface.ts';
import {createCombatFxPool,MARK_POOL_CAP} from '../src/fx/combat-fx-pool.ts';
import {makeInkLines} from '../src/fx/frame-ink.ts';
import {createSkillInk} from '../src/fx/skill-ink.ts';

function makeAxes(){
 return {
  X:new T.Vector3(1,0,0),
  Y:new T.Vector3(0,1,0),
  N:new T.Vector3(0,0,1),
 };
}

function makeHero(overrides:Partial<Pawn>={}):Pawn{
 return {
  x:0,y:0,z:0,vx:0,vy:0,vz:0,yaw:0,
  hp:10,maxHp:10,stamina:100,maxStamina:100,
  phase:'idle',phaseT:0,phaseDuration:1,progress:0,
  actionId:1,attackYaw:0,variant:0,grounded:true,
  speed:0,
  ...overrides,
 } as Pawn;
}

function makeArmorScene(id='bell-shell',arm='shell.hinge'){
 const sc=new T.Scene();
 const g=new T.BufferGeometry();
 const b=new T.Bone(),b2=new T.Bone();
 b.name=`moss.cast.${id}.${arm}`;
 b2.name=`moss.cast.${id}.unrelated`;
 g.setAttribute('position',new T.Float32BufferAttribute([
  -.35,.56,-.05, .35,.56,-.05, 0,1.07,-.05,
  1.9,.2,.33, 2.3,.23,.34, 2.1,1.35,.33,
 ],3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute([
  0,0,0,0, 0,0,0,0, 0,0,0,0,
  1,0,0,0, 1,0,0,0, 1,0,0,0,
 ],4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute([
  1,0,0,0, 1,0,0,0, 1,0,0,0,
  1,0,0,0, 1,0,0,0, 1,0,0,0,
 ],4));
 const m=new T.SkinnedMesh(g,new T.MeshBasicMaterial());
 m.name=`moss.cast.${id}.folded-and-bound`;
 m.add(b,b2);
 m.bind(new T.Skeleton([b,b2]));
 sc.add(m);
 sc.updateMatrixWorld(true);
 return {scene:sc,mesh:m,dispose(){g.dispose();(m.material as T.Material).dispose();}};
}

function collectMeshResources(group:T.Group){
 const geometries=new Set<T.BufferGeometry>();
 const materials=new Set<T.Material>();
 group.traverse(obj=>{
  if((obj as T.Mesh).isMesh){
   const mesh=obj as T.Mesh;
   geometries.add(mesh.geometry);
   if(Array.isArray(mesh.material))mesh.material.forEach(mat=>materials.add(mat));
   else materials.add(mesh.material);
  }
 });
 return {geometries,materials};
}

test('T-CHK-021: 25 consecutive full skill cycles reuse preallocated geometries/materials/pools with zero leaks and return cleanly to zero',()=>{
 const pool=createCombatFxPool(false);
 const {stroke}=makeInkLines();
 const skillInk=createSkillInk(stroke);
 const axes=makeAxes();
 const armorRig=makeArmorScene('bell-shell','shell.hinge');
 const {geometries:initialGeos,materials:initialMats}=collectMeshResources(pool.group);
 const initialChildren=pool.group.children.length;

 assert.ok(initialGeos.size>=2,'combat FX pool must preallocate shared BufferGeometry instances');
 assert.ok(initialMats.size>=2,'combat FX pool must preallocate shared Material instances');
 assert.equal(initialChildren,2,'combat FX pool group must hold fixed preallocated meshes');

 let tick=10;
 let eventId=1;
 const epoch=1;

 try{
  for(let cycle=0;cycle<25;cycle++){
   const actionId=cycle+1;
   const x=(cycle%5-2)*0.45;
   const z=(Math.floor(cycle/5)-2)*0.35;
   const hero=makeHero({x,y:0,z,yaw:cycle*0.3,phase:'guard',phaseT:2,actionId});

   // 1) Wind release + wind contact
   const windRelease:Feedback={
    id:eventId++,epoch,tick,kind:'wind-release',source:'hero',target:'world',
    x,y:0.05,z,nx:1,nz:0,variant:cycle%3,radius:2.4,halfAngle:0.85,windVisualTicks:10,
   };
   const windContact:Feedback={
    id:eventId++,epoch,tick,kind:'wind-contact',source:'hero',target:'boss',
    x:x+0.8,y:0.7,z,nx:1,nz:0,variant:0,
   };
   pool.wind.begin(windRelease);
   pool.markPool.add(windContact,22);

   // 2) Tide parry + reflect contact
   const tideParry:Feedback={
    id:eventId++,epoch,tick,kind:'tide-parry',source:'hero',target:'boss',
    x:x+0.3,y:0.75,z,nx:-1,nz:0,variant:0,
   };
   const reflectEv:Feedback={
    id:eventId++,epoch,tick,kind:'reflect',source:'hero',target:'boss',
    x:x+0.3,y:0.75,z,nx:1,nz:0,variant:0,
   };
   pool.markPool.add(tideParry,22);

   // 3) Heavy impact + armor break
   const heavyImpact:Feedback={
    id:eventId++,epoch,tick,kind:'heavy-impact',source:'hero',target:'world',
    x,y:0.045,z,nx:1,nz:0,variant:0,radius:2.5,halfAngle:Math.PI,
   };
   const armorBreak:Feedback={
    id:eventId++,epoch,tick,kind:'break',source:'hero',target:'boss',
    sourceId:'hero',targetId:'bell-shell',x:0.11,y:0.84,z:-0.05,nx:0,nz:1,variant:0,
    armorBreak:{material:'bell-skirt',before:1,after:0,actionId,impactEventId:heavyImpact.id,cause:'heavy'},
   };
   const events=[windRelease,windContact,tideParry,reflectEv,heavyImpact,armorBreak];
   pool.breaking.begin(heavyImpact);
   pool.armorPaper.take(armorRig.scene,{epoch,tick,events} as unknown as GameState,armorBreak);

   // 4) Ember 3-mark + ember wave
   const emberMark:Feedback={
    id:eventId++,epoch,tick,kind:'ember-mark',source:'hero',target:'hero',
    x,y:0.8,z,nx:0,nz:1,variant:0,originCutActionId:actionId,
    emberMark:{count:3,via:'ordinary',targetId:'bell-shell'},
   };
   const emberStart:Feedback={
    id:eventId++,epoch,tick,kind:'ember-start',source:'hero',target:'world',
    x,y:0.045,z,nx:0,nz:1,variant:0,radius:2.2,halfAngle:Math.PI,originCutActionId:actionId,
    emberMark:{count:3,via:'ordinary',targetId:'bell-shell'},
   };
   pool.embers.mark(emberMark);
   pool.embers.start(emberStart);

   // 5) Hit / hurt / interrupt sparks & pooled paper shreds
   const hitEv:Feedback={
    id:eventId++,epoch,tick,kind:'hit',source:'hero',target:'boss',
    x:x+0.5,y:0.65,z,nx:1,nz:0,variant:cycle%2,
   };
   pool.markPool.add(hitEv,18);
   for(let p=0;p<4;p++){
    pool.bits.emit(tick,0.35,x,0.6,z,0.5*(p-1.5),1.1,0.3,0.08,p%2===0,p,0.5,2,'#ddbe85');
   }

   // Render 6 frames within this skill cycle
   for(let dt=0;dt<6;dt++){
    const now=tick+dt;
    pool.markPool.prune(now);
    pool.bits.frame(now);
    pool.ink.start();
    pool.wind.draw(pool.ink,now,false,false);
    pool.breaking.charge(pool.ink,hero,{heldTicks:14,readyTicks:18,actionId},2,axes,false,false);
    pool.breaking.impact(pool.ink,now,false,false);
    pool.embers.seeds(pool.ink,hero,0,now,axes,false,false);
    pool.embers.wave(pool.ink,now,false,false);
    pool.tide.shield(pool.ink,hero,axes.N,false,null,0);
    pool.tide.counter(pool.ink,tideParry,reflectEv,dt,false);
    pool.armorPaper.draw(pool.ink,now,axes,false,false);
    skillInk.pluckedCut(pool.ink,windContact,axes.X,axes.Y,axes.N,dt,{x:1,y:0,z:0});
    skillInk.touchedWick(pool.ink,hitEv,axes.X,axes.Y,axes.N,dt);
    pool.ink.end();

    const st=pool.stats();
    assert.ok(st.inkVertices>0,`cycle ${cycle} frame ${dt} must emit real FX vertices`);
    assert.equal(st.sceneChildren,initialChildren,'scene graph child count must stay constant');
    assert.equal(st.marksActive+st.marksFree,st.marksCapacity,'mark pool must strictly conserve slots');
    assert.ok(st.piecesActive<=st.piecesCapacity,'piece pool active count must never exceed capacity');
    assert.ok(st.armorActive<=st.armorCapacity,'armor cast pool must never exceed capacity');

    // Verify zero new BufferGeometry or Material instances exist in the FX group
    const current=collectMeshResources(pool.group);
    assert.equal(current.geometries.size,initialGeos.size,'no new BufferGeometry instances allowed');
    assert.equal(current.materials.size,initialMats.size,'no new Material instances allowed');
    for(const g of current.geometries)assert.ok(initialGeos.has(g),'geometry reference must be preallocated');
    for(const m of current.materials)assert.ok(initialMats.has(m),'material reference must be preallocated');
   }

   tick+=8;
  }

  // Advance past all FX lifetimes and confirm complete idle reclamation
  const settleTick=tick+80;
  pool.markPool.prune(settleTick);
  pool.bits.frame(settleTick);
  pool.ink.start();
  pool.wind.draw(pool.ink,settleTick,false,false);
  pool.breaking.impact(pool.ink,settleTick,false,false);
  pool.embers.wave(pool.ink,settleTick,false,false);
  pool.armorPaper.draw(pool.ink,settleTick,axes,false,false);
  pool.ink.end();

  const settled=pool.stats();
  assert.equal(settled.sceneChildren,initialChildren,'scene children remain constant after settle');
  assert.equal(settled.marksActive,0,'all contact marks must retire after lifetime');
  assert.equal(settled.marksFree,settled.marksCapacity,'all mark slots must return to free list');
  assert.equal(settled.piecesActive,0,'all folded paper shreds must retire after lifetime');
  assert.equal(settled.armorActive,0,'all armor break casts must retire after lifetime');
  assert.equal(settled.windActive,false,'wind FX slot must retire after lifetime');
  assert.equal(settled.breakActive,false,'heavy break FX slot must retire after lifetime');
  assert.equal(settled.emberActive,false,'ember wave FX slot must retire after lifetime');
  assert.equal(settled.inkVertices,0,'idle frame must draw zero ink vertices');
 }finally{
  pool.dispose();
  armorRig.dispose();
 }
});

test('T-CHK-021: lantern gust trail pool caps overflow safely above 32 simultaneous bolts and reclaims cleanly on expiry',()=>{
 const pool=createCombatFxPool(false);
 try{
  const makeState=(tick:number,projectiles:SeaShot[]):GameState=>({
   epoch:2,
   tick,
   mode:'arena',
   defeated:false,
   boss:{id:'sea-lantern',hp:10},
   openedCovers:[],
   journey:{
    region:'arena',
    island:'wind-lantern',
    encounter:'boss',
    projectiles,
   },
  } as unknown as GameState);

  // Inject 48 simultaneous lantern gusts (> TRACK_POOL_CAP = 32)
  const burst:SeaShot[]=Array.from({length:48},(_,i)=>({
   id:i+1,
   kind:'gust',
   source:'sea-lantern',
   reflected:false,
   x:0.5+(i%6)*0.15,
   y:0.5,
   z:-1.5+Math.floor(i/6)*0.3,
   vx:3.2,
   vz:0.4,
   radius:0.25,
   ttl:30,
  } as SeaShot));

  pool.ink.start();
  pool.lanternTrails.draw(pool.ink,makeState(10,burst));
  pool.ink.end();
  assert.ok(pool.lanternTrails.activeCount<=pool.lanternTrails.capacity,'lantern trail pool must stay bounded at capacity under overflow');
  assert.equal(pool.lanternTrails.activeCount,pool.lanternTrails.capacity);

  // Step projectiles forward and reflect half of them (velocity change must mutate in place)
  const stepped=burst.slice(0,24).map((q,i)=>({
   ...q,
   x:q.x+0.25,
   vx:i%2===0?-q.vx:q.vx,
  }));
  pool.ink.start();
  pool.lanternTrails.draw(pool.ink,makeState(11,stepped));
  pool.ink.end();
  assert.ok(pool.lanternTrails.activeCount<=24,'expired projectiles must release their pooled track slots');

  // Empty projectiles -> active count strictly drops to 0
  pool.ink.start();
  pool.lanternTrails.draw(pool.ink,makeState(12,[]));
  pool.ink.end();
  assert.equal(pool.lanternTrails.activeCount,0,'lantern trail pool must reclaim to 0 when projectiles clear');
 }finally{
  pool.dispose();
 }
});

test('T-CHK-021: negative guard — extreme pool saturation safely overwrites oldest slots with zero crashes, finite vertices, and no dirty robe leakage',()=>{
 const pool=createCombatFxPool(false);
 const dummySkin=new T.SkinnedMesh(new T.BufferGeometry(),new T.MeshBasicMaterial());
 try{
  const dummyRobe:RobeWitness={skin:dummySkin,ids:[0,1,2],b:new T.Vector3(0.25,0.25,0.5)};

  // Push 80 marks in a single tick (> MARK_POOL_CAP = 23): first 10 carry robe witness, remaining 70 do not
  for(let i=0;i<80;i++){
   const ev:Feedback={
    id:i+1,epoch:1,tick:50,kind:'hit',source:'hero',target:'boss',
    x:i*0.02,y:0.6,z:0,nx:1,nz:0,variant:i%2,
   };
   const slot=pool.markPool.add(ev,MARK_POOL_CAP,i<10?dummyRobe:undefined);
   assert.equal(slot.e,ev);
  }

  assert.equal(pool.markPool.activeCount,MARK_POOL_CAP);
  assert.equal(pool.markPool.freeCount,0);
  assert.equal(pool.markPool.activeCount+pool.markPool.freeCount,MARK_POOL_CAP);
  // All surviving marks are the newest 23 (ids 58..80) and must NOT inherit stale robe refs from ids 1..10
  assert.equal(pool.markPool.marks[0].e?.id,80-MARK_POOL_CAP+1);
  assert.equal(pool.markPool.marks[pool.markPool.marks.length-1].e?.id,80);
  for(const m of pool.markPool.marks){
   assert.equal(m.robe,undefined,'recycled mark slot must never leak stale RobeWitness from prior occupant');
  }

  // Overflow pieces pool with 140 emissions (> 56) and verify all matrices remain finite
  for(let i=0;i<140;i++){
   pool.bits.emit(50,0.5,i*0.01,0.5,0,0.4,1.2,0.2,0.08,false,0.1,0.2,3,'#ddbe85');
  }
  pool.bits.frame(52);
  assert.equal(pool.bits.activeCount,pool.bits.capacity);
  assert.equal(pool.bits.mesh.count,pool.bits.capacity);
  const matArr=pool.bits.mesh.instanceMatrix.array;
  for(let i=0;i<pool.bits.mesh.count*16;i++){
   assert.ok(Number.isFinite(matArr[i]),'instanced shred matrix entries must stay finite under overflow');
  }
 }finally{
  pool.dispose();
  dummySkin.geometry.dispose();
  (dummySkin.material as T.Material).dispose();
 }
});

test('T-CHK-021: witness() reuses caller-provided RobeWitness slot in place across 25 hits without allocating new Vector3 instances',()=>{
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([
  -0.5,0.2,0, 0.5,0.2,0, 0,1.2,0,
 ],3));
 g.setAttribute('skinIndex',new T.Uint16BufferAttribute([0,0,0,0, 0,0,0,0, 0,0,0,0],4));
 g.setAttribute('skinWeight',new T.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0],4));
 const bone=new T.Bone();
 const skin=new T.SkinnedMesh(g,new T.MeshBasicMaterial());
 skin.add(bone);
 skin.bind(new T.Skeleton([bone]));
 skin.updateMatrixWorld(true);

 const hilt=new T.Object3D();
 const tip=new T.Object3D();
 hilt.position.set(0,0.6,-0.5);
 tip.position.set(0,0.6,0.5);
 hilt.updateMatrixWorld(true);
 tip.updateMatrixWorld(true);

 const out:RobeWitness={skin:null as unknown as T.SkinnedMesh,ids:[0,0,0],b:new T.Vector3()};
 const originalBaryVec=out.b;
 try{
  for(let i=0;i<25;i++){
   const ev:Feedback={
    id:i+1,epoch:1,tick:10+i,kind:'hit',source:'hero',target:'boss',targetId:'sea-lantern',
    x:0,y:0.6,z:0,nx:0,nz:1,variant:0,
   };
   const res=witness(skin,ev,hilt,tip,out);
   assert.equal(res,out,'witness must return the preallocated RobeWitness slot in place');
   assert.equal(res?.b,originalBaryVec,'witness must reuse the preallocated barycentric Vector3 in place');
   assert.equal(res?.skin,skin);
  }
 }finally{
  g.dispose();
  (skin.material as T.Material).dispose();
 }
});

test('T-CHK-021: dispose() cleanly releases all shared GPU geometries/materials once and zeroes every active pool',()=>{
 const pool=createCombatFxPool(false);
 const {geometries,materials}=collectMeshResources(pool.group);
 const disposedGeos=new Map<T.BufferGeometry,number>();
 const disposedMats=new Map<T.Material,number>();

 for(const g of geometries){
  disposedGeos.set(g,0);
  const orig=g.dispose.bind(g);
  g.dispose=()=>{disposedGeos.set(g,(disposedGeos.get(g)??0)+1);orig();};
 }
 for(const m of materials){
  disposedMats.set(m,0);
  const orig=m.dispose.bind(m);
  m.dispose=()=>{disposedMats.set(m,(disposedMats.get(m)??0)+1);orig();};
 }

 // Activate slots before disposal
 pool.markPool.add({id:1,epoch:1,tick:5,kind:'hit',source:'hero',target:'boss',x:0,y:0.5,z:0,nx:1,nz:0,variant:0},18);
 pool.bits.emit(5,0.5,0,0.5,0,0.2,1,0.1,0.08,false,0,0,1,'#ddbe85');
 pool.bits.frame(6);
 assert.ok(pool.stats().marksActive>0);
 assert.ok(pool.stats().piecesActive>0);

 pool.dispose();

 for(const [g,count] of disposedGeos){
  assert.equal(count,1,`shared geometry ${g.uuid} must be disposed exactly once on unmount`);
 }
 for(const [m,count] of disposedMats){
  assert.equal(count,1,`shared material ${m.name} must be disposed exactly once on unmount`);
 }
 const after=pool.stats();
 assert.equal(after.sceneChildren,0,'group must have 0 children after dispose');
 assert.equal(after.marksActive,0);
 assert.equal(after.piecesActive,0);
 assert.equal(after.armorActive,0);
 assert.equal(after.lanternTrailsActive,0);
 assert.equal(after.windActive,false);
 assert.equal(after.breakActive,false);
 assert.equal(after.emberActive,false);
 assert.equal(after.inkVertices,0);
});
