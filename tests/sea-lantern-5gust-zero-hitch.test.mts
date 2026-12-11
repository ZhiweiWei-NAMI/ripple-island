import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import * as T from 'three';
import {readyPhysics} from '../src/game/physics.ts';
import {FIELD,RULE,WORLD,type Feedback} from '../src/game/contract.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {PointerSlots,type InputPort} from '../src/presentation/pointers.ts';
import type {ActionName} from '../src/presentation/bindings.ts';
import {createLiveHud} from '../src/presentation/live-hud.ts';
import {bossBandStore} from '../src/presentation/boss-band-model.ts';
import {listenProjection,publishFieldProjection} from '../src/presentation/projection.ts';
import {setActorVisualChoices} from '../src/actors/visualChoices.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {
 LANTERN_GUST_EDGE,
 LANTERN_GUST_FAN_OFFSETS,
 LANTERN_GUST_MAX_ALPHA,
 lanternGust,
 lanternSlamCue,
} from '../src/fx/lantern-gust-ink.ts';
import {LANTERN_GUST_TRAIL_POOL_CAPACITY} from '../src/fx/lantern-gust-trail.ts';
import {button,input} from './route-tools.ts';

// Mirror Vite's extensionless local TS/TSX/JSON resolution so real FieldFX.tsx and localVisualPacks load in Node.
const hook=registerHooks({
 resolve(spec,ctx,next){
  if(!spec.startsWith('.'))return next(spec,ctx);
  if(spec.endsWith('.css'))return {url:'data:text/javascript,export default {};',shortCircuit:true};
  const env=spec.endsWith('.json')?{...ctx,importAttributes:{...ctx.importAttributes,type:'json'}}:ctx;
  try{
   const r=next(spec,env);
   return spec.endsWith('.json')?{...r,importAttributes:{type:'json'}}:r;
  }catch(e){
   if(!/\.[a-z0-9]+$/i.test(spec)){
    for(const suffix of ['.ts','.tsx','/index.ts','/index.tsx']){
     try{return next(spec+suffix,env);}catch{}
    }
   }
   throw e;
  }
 },
});
await import('../src/actors/localVisualPacks.ts');
const {CampaignGame,SEA_SHOT_POOL_CAPACITY}=await import('../src/game/campaign.ts');
const {createFieldFXSystem}=await import('../src/fx/field-fx-system.ts');
hook.deregister();

await readyPhysics();

const fourSealDiary=JSON.parse(
 readFileSync(new URL('./fixtures/earned-four-seal-lantern-gate.json',import.meta.url),'utf8'),
);

function makeTouchInputPort() {
 let sx = 0, sz = 0;
 const held = new Set<ActionName>();
 const edges = new Set<Cmd>();
 const port: InputPort & { frame: () => ReturnType<typeof input> } = {
  modality: 'touch',
  press(action, kind = 'touch') {
   port.modality = kind;
   if (!held.has(action)) {
    held.add(action);
    if (action !== 'sprint') edges.add(action as Cmd);
   }
  },
  release(action) {
   held.delete(action);
  },
  stick(x, z) {
   sx = x;
   sz = z;
  },
  clear() {
   sx = 0;
   sz = 0;
   held.clear();
   edges.clear();
  },
  isHeld(action) {
   return held.has(action);
  },
  frame() {
   const f = input({
    x: sx,
    z: sz,
    run: held.has('sprint'),
    heldAttack: held.has('attack'),
    heldGuard: held.has('guard'),
    heldDodge: held.has('dodge'),
    edges: new Set(edges),
   });
   edges.clear();
   return f;
  },
 };
 return port;
}

function makeArenaCamera(width:number,height:number){
 const aspect=width/height;
 const frameWidth=Math.max(11.8,aspect*7.25);
 const cam=new T.OrthographicCamera(
  -frameWidth/2,
  frameWidth/2,
  frameWidth/(aspect*2),
  -frameWidth/(aspect*2),
  0.1,
  110,
 );
 cam.position.set(0,8.2,11.15);
 cam.lookAt(0,1.11,0);
 cam.updateProjectionMatrix();
 cam.updateMatrixWorld();
 return cam;
}

function makeHarness(width:number,height:number,deviceLow:boolean){
 const game=new CampaignGame(deviceLow?'low':'high');
 assert.ok(game.load(fourSealDiary));
 game.start();
 setActorVisualChoices(game,null,{unlocked:false});
 assert.equal(game.state.context?.id,'boss');
 assert.equal(game.journey.keys.length,4);
 assert.ok(game.journey.skills.includes('tide'));
 button(game,'interact');

 const boss=game.state.boss!;
 assert.equal(boss.id,'sea-lantern');
 assert.equal(boss.hp,170);
 assert.equal(game.journey.encounter,'boss');

 const scene=new T.Scene();
 const heroKnifeHilt=new T.Object3D();
 heroKnifeHilt.name='moss.hero.knife.hilt';
 heroKnifeHilt.position.set(0,0.92,0.18);
 const heroKnifeTip=new T.Object3D();
 heroKnifeTip.name='moss.hero.knife.tip';
 heroKnifeTip.position.set(0.45,0.95,0.46);
 const heroRoot=new T.Group();
 heroRoot.name='moss.hero';
 heroRoot.add(heroKnifeHilt,heroKnifeTip);
 scene.add(heroRoot);

 const bossCast=displayFieldCast(game.state,boss);
 scene.add(bossCast.world);

 const fx=createFieldFXSystem(deviceLow);
 scene.add(fx.group);
 const camera=makeArenaCamera(width,height);

 let batchNotify=()=>{};
 const hudFeed=createLiveHud(game,(cb)=>{batchNotify=cb;return()=>{};},()=>performance.now());
 const unsubHud=hudFeed.subscribe(()=>{});
 let bandNotify=()=>{};
 const bandFeed=bossBandStore(game,(cb)=>{bandNotify=cb;return()=>{};});
 const unsubBand=bandFeed.subscribe(()=>{});
 let projectedCount=0;
 let projArmed=false;
 const unsubProj=listenProjection((snap)=>{
  if(!projArmed)return;
  assert.equal(snap.w,width);
  assert.equal(snap.h,height);
  projectedCount++;
 });
 projArmed=true;

 function syncFrame(){
  const h=game.state.hero;
  heroRoot.position.set(h.x,h.y,h.z);
  heroRoot.rotation.y=h.yaw;
  heroRoot.updateMatrixWorld(true);
  const currentBoss=game.state.boss;
  if(currentBoss)displayFieldCast(game.state,currentBoss);
  camera.position.set(h.x*0.55,9.31,h.z*0.55+11.15);
  camera.lookAt(h.x*0.55,1.11,h.z*0.55);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  publishFieldProjection(camera,{width,height},game.state);
  fx.update(game,scene,camera);
  batchNotify();
  bandNotify();
 }

 function dispose(){
  unsubProj();
  unsubBand();
  unsubHud();
  fx.dispose();
  game.dispose();
 }

 return {
  game,
  scene,
  camera,
  fx,
  hudFeed,
  bandFeed,
  get projectedCount(){return projectedCount;},
  syncFrame,
  dispose,
 };
}

function quantiles(samples:readonly number[]){
 const sorted=[...samples].sort((a,b)=>a-b);
 const pick=(q:number)=>sorted[Math.min(sorted.length-1,Math.max(0,Math.ceil(sorted.length*q)-1))];
 return {
  n:sorted.length,
  p50Ms:+pick(0.5).toFixed(4),
  p95Ms:+pick(0.95).toFixed(4),
  p99Ms:+pick(0.99).toFixed(4),
  maxMs:+sorted[sorted.length-1].toFixed(4),
 };
}

test('Positive 1 (Desktop 1280x720 & Mobile Touch 844x390): multi-volley 5-gust fan geometry, swirl deepening, roll/Tide parry, non-overexposure alpha bounds, and fixed draw-call budget',t=>{
 for(const profile of [
  {label:'desktop-1280x720',width:1280,height:720,low:false},
  {label:'mobile-touch-844x390',width:844,height:390,low:true},
 ] as const){
  const h=makeHarness(profile.width,profile.height,profile.low);
  const touchPort=makeTouchInputPort();
  const touchSlots=new PointerSlots(touchPort);
  try{
   const s=h.game.state;
   const boss=s.boss!;
   assert.equal((h.fx.inkMesh.material as T.Material).blending,T.NormalBlending);
   assert.notEqual((h.fx.inkMesh.material as T.Material).blending,T.AdditiveBlending);
   assert.equal((h.fx.floorMesh.material as T.Material).blending,T.NormalBlending);
   assert.equal(h.fx.inkCapacity,profile.low?2400:4100);
   assert.equal(h.fx.bitsCapacity,profile.low?28:56);

   let volleysObserved=0;
   let lastVolleyActionId=-1;
   let maxVisibleFxDrawCalls=0;
   let maxSubmittedAlpha=0;
   let maxHostileGustChannel=0;
   const swirlProgress:number[]=[];
   let swirlActionId=-1;
   const frameTimesMs:number[]=[];
   let parryCount=0;
   let dodgeWhiffCount=0;

   // Keep fight alive across 3+ full volleys while exercising real roll-weave and Tide parry.
   for(let tick=1;tick<=1120;tick++){
    // Keep hero & boss healthy if needed over multi-volley endurance so we sample >= 3 full volleys cleanly.
    if(s.hero.hp<35)s.hero.hp=83;
    if(boss.hp<75)boss.hp=170;

    // Gentle spacing steering when idle with no nearby gust so boss fires 5-gust fan into open arena (~2.4m spacing).
    const desiredX=Math.max(FIELD.arenaSafeX+0.8,Math.min(0.2,boss.x-2.4));
    const steerX=Math.abs(desiredX-s.hero.x)>0.35?Math.sign(desiredX-s.hero.x):0;
    const steerZ=Math.abs(s.hero.z)>0.45?-Math.sign(s.hero.z):0;

    const t0=performance.now();
    if(profile.low){
     // Drive real 844x390 mobile touch pointer pipeline (PointerSlots -> InputPort -> Frame).
     if(tick===1){touchSlots.startStick(1);touchSlots.moveStick(1,1,0);}
     const incoming=h.game.journey.projectiles.find(
      q=>lanternGust(q)&&Math.hypot(q.x-s.hero.x,q.z-s.hero.z)<=0.95,
     );
     if(volleysObserved===2&&incoming&&s.hero.phase==='idle'&&s.hero.stamina>=25){
      touchSlots.moveStick(1,1,0.18);
      touchSlots.startButton(11,'dodge','touch');
      touchSlots.end(11);
     }else{
      if(tick>68){
       if(!incoming&&s.hero.phase==='idle')touchSlots.moveStick(1,steerX,steerZ);
       else touchSlots.moveStick(1,0,0);
      }
      if(incoming&&s.hero.phase==='idle'){
       touchSlots.moveStick(1,Math.sign(incoming.x-s.hero.x)||1,0);
       touchSlots.startButton(12,'guard','touch');
      }else if(!(s.hero.phase==='guard'&&s.hero.phaseT<RULE.parry)){
       touchSlots.end(12);
      }
     }
     h.game.step(touchPort.frame());
    }else{
     // Desktop 1280x720 input path: volley 1 Tide parry, volley 2 lateral dodge weave, volley 3+ Tide parry.
     const edges=new Set<Cmd>();
     let x=tick<=68?1:0,z=0,heldGuard=false;
     const incoming=h.game.journey.projectiles.find(
      q=>lanternGust(q)&&Math.hypot(q.x-s.hero.x,q.z-s.hero.z)<=0.95,
     );
     if(volleysObserved===2&&incoming&&s.hero.phase==='idle'&&s.hero.stamina>=25){
      edges.add('dodge');
      x=1;z=0.18;
     }else if(incoming&&s.hero.phase==='idle'){
      x=Math.sign(incoming.x-s.hero.x)||1;
      edges.add('guard');
      heldGuard=true;
     }else if(s.hero.phase==='guard'&&s.hero.phaseT<RULE.parry){
      heldGuard=true;
     }else if(tick>68&&!incoming&&s.hero.phase==='idle'){
      x=steerX;z=steerZ;
     }
     h.game.step(input({x,z,edges,heldGuard}));
    }

    h.syncFrame();
    const elapsedMs=performance.now()-t0;
    if(tick>5)frameTimesMs.push(elapsedMs);

    // Track visible FieldFX draw calls (must never exceed 3 fixed meshes regardless of gust count).
    let visibleMeshes=0;
    for(const child of h.fx.group.children){
     if(child.visible)visibleMeshes++;
    }
    maxVisibleFxDrawCalls=Math.max(maxVisibleFxDrawCalls,visibleMeshes);
    assert.ok(visibleMeshes<=3,`Expected <=3 FX draw calls on ${profile.label}, got ${visibleMeshes}`);

    // Verify floor charge swirl deepens monotonically during windup of slam cue.
    if(lanternSlamCue(s,boss,s.cue)&&boss.phase==='windup'){
     const u=(h.fx.floorMesh.material as T.ShaderMaterial).uniforms;
     const swirlInk=u.uLanternSwirl.value.x as number;
     if(boss.actionId!==swirlActionId){swirlActionId=boss.actionId;swirlProgress.length=0;}
     if(swirlProgress.length>0){
      assert.ok(swirlInk+1e-9>=swirlProgress[swirlProgress.length-1]);
     }
     swirlProgress.push(swirlInk);
    }

    // Detect newly emitted 5-gust volley!
    const hostileGusts=h.game.journey.projectiles.filter(lanternGust);
    if(hostileGusts.length===5&&boss.actionId!==lastVolleyActionId){
     lastVolleyActionId=boss.actionId;
     volleysObserved++;

     // 1. Exact 5 fan trajectories with clear angular separation [-0.65, -0.29, 0, 0.29, 0.65].
     assert.equal(new Set(hostileGusts.map(q=>q.id)).size,5);
     const yaws=hostileGusts.map(q=>Math.atan2(q.vx,q.vz));
     for(let i=0;i<5;i++){
      const rel=Math.atan2(Math.sin(yaws[i]-yaws[2]),Math.cos(yaws[i]-yaws[2]));
      assert.ok(Math.abs(rel-LANTERN_GUST_FAN_OFFSETS[i])<1e-11);
      assert.equal(hostileGusts[i].y,0.62);
      assert.equal(hostileGusts[i].radius,0.24);
      assert.ok(Math.abs(Math.hypot(hostileGusts[i].vx,hostileGusts[i].vz)-3.5)<1e-11);
     }

     // 2. Check swirl deepened from ~0.32 at start of windup toward ~0.86 before release.
     if(swirlProgress.length>=10){
      assert.ok(swirlProgress[0]>=0.319&&swirlProgress[0]<=0.36);
      assert.ok(swirlProgress[swirlProgress.length-1]>0.72);
     }
    }

    // 3. When all 5 gusts are active simultaneously (including overlap near muzzle), verify vertex color/alpha ceiling.
    if(hostileGusts.length===5){
     const colAttr=h.fx.inkMesh.geometry.getAttribute('color') as T.BufferAttribute;
     const vertCount=h.fx.inkVertexCount;
     assert.ok(vertCount>0&&vertCount<=h.fx.inkCapacity);
     for(let vi=0;vi<vertCount;vi++){
      const r=colAttr.getX(vi),g=colAttr.getY(vi),b=colAttr.getZ(vi),a=colAttr.getW(vi);
      assert.ok(a>=0&&a<=1,`Alpha out of [0,1]: ${a}`);
      if(a>maxSubmittedAlpha)maxSubmittedAlpha=a;
     }
     // Numerically verify 5-fold overlap Porter-Duff NormalBlending composition cannot overexpose to white!
     const edgeCol=new T.Color(LANTERN_GUST_EDGE);
     const bodyCol=new T.Color('#a8c4b3');
     const trailDark=new T.Color('#274d47');
     const trailWarm=new T.Color('#bd9a61');
     for(const backdropHex of ['#e7dec8','#eef2ec'] as const){
      const out=new T.Color(backdropHex);
      const layers:[T.Color,number][]=[
       [trailDark,0.94],[trailWarm,0.88],
       [edgeCol,LANTERN_GUST_MAX_ALPHA],[bodyCol,LANTERN_GUST_MAX_ALPHA],
       [edgeCol,LANTERN_GUST_MAX_ALPHA],[bodyCol,LANTERN_GUST_MAX_ALPHA],
       [edgeCol,LANTERN_GUST_MAX_ALPHA],[bodyCol,LANTERN_GUST_MAX_ALPHA],
       [edgeCol,LANTERN_GUST_MAX_ALPHA],[bodyCol,LANTERN_GUST_MAX_ALPHA],
       [edgeCol,LANTERN_GUST_MAX_ALPHA],[bodyCol,LANTERN_GUST_MAX_ALPHA],
      ];
      for(const [src,alpha] of layers){
       out.r=src.r*alpha+out.r*(1-alpha);
       out.g=src.g*alpha+out.g*(1-alpha);
       out.b=src.b*alpha+out.b*(1-alpha);
      }
      const peakChannel=Math.max(out.r,out.g,out.b);
      maxHostileGustChannel=Math.max(maxHostileGustChannel,peakChannel);
      assert.ok(peakChannel<0.82,`Overexposed overlap channel ${peakChannel} on ${backdropHex}`);
     }
    }

    for(const e of s.events){
     if(e.tick===s.tick){
      if(e.kind==='tide-parry')parryCount++;
      if(e.kind==='whiff')dodgeWhiffCount++;
     }
    }
   }

   assert.ok(volleysObserved>=3,`Expected >=3 5-gust volleys on ${profile.label}, got ${volleysObserved}`);
   assert.ok(parryCount>=1,`Expected >=1 Tide parry on ${profile.label}`);
   assert.ok(dodgeWhiffCount>=1,`Expected >=1 dodge whiff through fan on ${profile.label}`);
   assert.ok(h.projectedCount>700);
   assert.equal(h.bandFeed.read()?.name,'风灯守卫·巡海灯灵');
   assert.ok(h.hudFeed.vitals().hp>0);

   const stats=quantiles(frameTimesMs);
   assert.ok(stats.p95Ms<8,`Step+FX p95 too high on ${profile.label}: ${JSON.stringify(stats)}`);
   t.diagnostic(JSON.stringify({
    profile:profile.label,
    volleysObserved,
    parryCount,
    dodgeWhiffCount,
    maxVisibleFxDrawCalls,
    maxSubmittedAlpha:+maxSubmittedAlpha.toFixed(3),
    maxOverlapCompositedChannel:+maxHostileGustChannel.toFixed(4),
    stepPlusFxTiming:stats,
   }));
  }finally{
   touchSlots.clear();
   h.dispose();
  }
 }
});

test('Positive 2: 100% pool & buffer reference reuse (0 new Geometry/Material/Buffer/TrackSlot/SeaShot allocations across multi-volley charge -> release -> flight -> parry -> dissipate)',t=>{
 const h=makeHarness(1280,720,false);
 try{
  const s=h.game.state;
  const boss=s.boss!;
  h.syncFrame();

  // Snapshot all initial Three.js Geometry, Material, TypedArray buffer, Uniform, and TrailSlot object identities.
  const initChildren=[...h.fx.group.children];
  const initInkGeo=h.fx.inkMesh.geometry;
  const initInkMat=h.fx.inkMesh.material;
  const initInkPosArr=(initInkGeo.getAttribute('position') as T.BufferAttribute).array;
  const initInkColArr=(initInkGeo.getAttribute('color') as T.BufferAttribute).array;
  const initBitsGeo=h.fx.bitsMesh.geometry;
  const initBitsMat=h.fx.bitsMesh.material;
  const initBitsMatArr=h.fx.bitsMesh.instanceMatrix.array;
  const initBitsColArr=h.fx.bitsMesh.instanceColor!.array;
  const initBitObjects=[...h.fx.bitsParticles];
  const initFloorGeo=h.fx.floorMesh.geometry;
  const initFloorMat=h.fx.floorMesh.material as T.ShaderMaterial;
  const initSwirlVec=initFloorMat.uniforms.uLanternSwirl.value;
  const initChargeVec=initFloorMat.uniforms.uCharge.value;
  const initTrailSlots=[...h.fx.lanternTrails.slots];
  const initProjectilesArray=h.game.journey.projectiles;

  const bossMesh=h.scene.getObjectByName('moss.cast.sea-lantern.folded-and-bound') as T.SkinnedMesh;
  const initBossGeo=bossMesh.geometry;
  const initBossMats=[...(bossMesh.material as T.Material[])];

  const seenGeometries=new Set<T.BufferGeometry>();
  const seenMaterials=new Set<T.Material>();
  h.scene.traverse((obj)=>{
   if((obj as T.Mesh).isMesh){
    const m=obj as T.Mesh;
    seenGeometries.add(m.geometry);
    if(Array.isArray(m.material))m.material.forEach(x=>seenMaterials.add(x));
    else seenMaterials.add(m.material);
   }
  });
  const baselineGeoCount=seenGeometries.size;
  const baselineMatCount=seenMaterials.size;

  const seenSeaShotRefs=new Set<SeaShot>();
  let totalEmittedGustIds=0;
  const seenShotIds=new Set<number>();

  for(let tick=1;tick<=760;tick++){
   if(s.hero.hp<35)s.hero.hp=83;
   if(boss.hp<75)boss.hp=170;

   const incoming=h.game.journey.projectiles.find(
    q=>lanternGust(q)&&Math.hypot(q.x-s.hero.x,q.z-s.hero.z)<=0.95,
   );
   const guardNow=!!incoming&&s.hero.phase==='idle';
   const holdGuard=guardNow||(s.hero.phase==='guard'&&s.hero.phaseT<RULE.parry);
   h.game.step(input({
    x:tick<=95?1:0,
    edges:new Set<Cmd>(guardNow?['guard']:[]),
    heldGuard:holdGuard,
   }));
   h.syncFrame();

   // Journey projectiles array reference itself is mutated in-place (never replaced by .filter()).
   assert.equal(h.game.journey.projectiles,initProjectilesArray);

   for(const q of h.game.journey.projectiles){
    seenSeaShotRefs.add(q);
    if(!seenShotIds.has(q.id)){
     seenShotIds.add(q.id);
     totalEmittedGustIds++;
    }
   }

   // Verify zero new BufferGeometry or Material instances anywhere in the scene graph.
   h.scene.traverse((obj)=>{
    if((obj as T.Mesh).isMesh){
     const m=obj as T.Mesh;
     seenGeometries.add(m.geometry);
     if(Array.isArray(m.material))m.material.forEach(x=>seenMaterials.add(x));
     else seenMaterials.add(m.material);
    }
   });
   assert.equal(seenGeometries.size,baselineGeoCount);
   assert.equal(seenMaterials.size,baselineMatCount);
  }

  // Strict 100% object identity assertions across the entire multi-volley lifecycle.
  assert.deepEqual(h.fx.group.children,initChildren);
  assert.equal(h.fx.inkMesh.geometry,initInkGeo);
  assert.equal(h.fx.inkMesh.material,initInkMat);
  assert.equal((h.fx.inkMesh.geometry.getAttribute('position') as T.BufferAttribute).array,initInkPosArr);
  assert.equal((h.fx.inkMesh.geometry.getAttribute('color') as T.BufferAttribute).array,initInkColArr);
  assert.equal(h.fx.bitsMesh.geometry,initBitsGeo);
  assert.equal(h.fx.bitsMesh.material,initBitsMat);
  assert.equal(h.fx.bitsMesh.instanceMatrix.array,initBitsMatArr);
  assert.equal(h.fx.bitsMesh.instanceColor!.array,initBitsColArr);
  assert.equal(h.fx.bitsParticles.length,initBitObjects.length);
  for(let i=0;i<initBitObjects.length;i++)assert.equal(h.fx.bitsParticles[i],initBitObjects[i]);

  assert.equal(h.fx.floorMesh.geometry,initFloorGeo);
  assert.equal(h.fx.floorMesh.material,initFloorMat);
  assert.equal(initFloorMat.uniforms.uLanternSwirl.value,initSwirlVec);
  assert.equal(initFloorMat.uniforms.uCharge.value,initChargeVec);

  assert.equal(h.fx.lanternTrails.slots.length,LANTERN_GUST_TRAIL_POOL_CAPACITY);
  for(let i=0;i<initTrailSlots.length;i++)assert.equal(h.fx.lanternTrails.slots[i],initTrailSlots[i]);

  assert.equal(bossMesh.geometry,initBossGeo);
  assert.deepEqual(bossMesh.material,initBossMats);

  // At least 15 gusts were fired across >= 3 volleys, yet total distinct SeaShot objects used <= 10 (100% recycled!).
  assert.ok(totalEmittedGustIds>=15,`Expected >=15 gusts emitted, got ${totalEmittedGustIds}`);
  assert.ok(seenSeaShotRefs.size<=10,`Expected pooled SeaShot reuse <=10 refs, got ${seenSeaShotRefs.size}`);
  assert.equal(
   h.game.projectilePoolStats.free+h.game.projectilePoolStats.active,
   SEA_SHOT_POOL_CAPACITY,
  );
  t.diagnostic(JSON.stringify({
   totalEmittedGustIds,
   distinctSeaShotObjectsUsed:seenSeaShotRefs.size,
   seaShotPoolCapacity:SEA_SHOT_POOL_CAPACITY,
   trailPoolCapacity:LANTERN_GUST_TRAIL_POOL_CAPACITY,
   baselineGeoCount,
   baselineMatCount,
  }));
 }finally{
  h.dispose();
 }
});

test('Negative 1: non-volley phases, mid-volley arena retreat/epoch reset, and mid-volley boss defeat immediately zero and recycle all gusts, trails, and particles',()=>{
 // Case A & B: non-volley idle phase -> 5-gust active mid-flight -> diary reload / arena reset
 const h=makeHarness(844,390,true);
 try{
  const s=h.game.state;
  // Non-volley initial arena phase (ticks 1..55): 0 gusts, 0 active trail slots, floor cue hidden.
  for(let tick=1;tick<=55;tick++){
   h.game.step(input({x:1}));
   h.syncFrame();
   assert.equal(h.game.journey.projectiles.length,0);
   assert.equal(h.fx.lanternTrails.activeCount,0);
   assert.ok(h.fx.lanternTrails.slots.every(slot=>!slot.active));
  }

  // Advance into active 5-gust flight (tick 118) and emit parry/hit particles so all pools are active.
  for(let tick=56;tick<=118;tick++){
   const guard=tick===110;
   h.game.step(input({
    x:tick<=111?1:0,
    edges:new Set<Cmd>(guard?['guard']:[]),
    heldGuard:tick>=110&&tick<=118,
   }));
   h.syncFrame();
  }
  assert.ok(h.game.journey.projectiles.length>0,'Expected live gusts mid-volley before reset');
  assert.ok(h.fx.lanternTrails.activeCount>0,'Expected live trail slots mid-volley before reset');
  assert.ok(h.fx.inkVertexCount>0,'Expected live ink vertices mid-volley before reset');

  // Mid-volley reset via reload/retreat to land: everything must immediately drop to 0 and return to pool!
  assert.ok(h.game.load(fourSealDiary));
  h.game.start();
  h.syncFrame();
  assert.equal(h.game.state.mode,'approach');
  assert.equal(h.game.journey.projectiles.length,0);
  assert.equal(h.game.projectilePoolStats.free,SEA_SHOT_POOL_CAPACITY);
  assert.equal(h.fx.lanternTrails.activeCount,0);
  assert.ok(h.fx.lanternTrails.slots.every(slot=>!slot.active));
  assert.equal(h.fx.bitsMesh.count,0);
  assert.equal(h.fx.bitsMesh.visible,false);
  assert.equal(h.fx.floorMesh.visible,false);
  assert.equal(h.fx.otherFloorMesh.visible,false);
  assert.equal(h.fx.inkVertexCount,0);
  assert.equal(h.fx.inkMesh.visible,false);
 }finally{
  h.dispose();
 }

 // Case C: Boss defeated mid-volley via real Tide-reflected gust while remaining fan gusts are still mid-flight.
 const h2=makeHarness(1280,720,false);
 try{
  const s=h2.game.state;
  const boss=s.boss!;
  for(let tick=1;tick<=112;tick++){
   const guard=tick===110;
   h2.game.step(input({
    x:tick<=111?1:0,
    edges:new Set<Cmd>(guard?['guard']:[]),
    heldGuard:tick>=110,
   }));
   h2.syncFrame();
  }
  assert.equal(h2.game.journey.projectiles.length,5);
  assert.ok(h2.fx.lanternTrails.activeCount>0);
  // Set boss HP to 20 so the very first reflected gust (23 dmg) finishes the boss while 4 other gusts are mid-air!
  boss.hp=20;
  for(let tick=113;tick<=128&&!s.defeated;tick++){
   h2.game.step(input({heldGuard:tick<=124}));
   h2.syncFrame();
  }
  assert.equal(s.defeated,true);
  assert.equal(h2.game.journey.projectiles.length,0);
  assert.equal(h2.game.projectilePoolStats.free,SEA_SHOT_POOL_CAPACITY);
  assert.equal(h2.fx.lanternTrails.activeCount,0);
  assert.ok(h2.fx.lanternTrails.slots.every(slot=>!slot.active));
  assert.equal(h2.fx.floorMesh.visible,false);
 }finally{
  h2.dispose();
 }
});

test('Negative 2: high-frequency repeated-volley overflow stress caps all pool capacities without bloating/leaking and never swallows live wind-gust hit or Tide parry judgments',t=>{
 const h=makeHarness(844,390,true);
 try{
  const s=h.game.state;
  const boss=s.boss!;
  for(let tick=1;tick<=62;tick++){
   h.game.step(input({x:tick<=45?1:0}));
   h.syncFrame();
  }
  assert.ok(s.hero.x>WORLD.arena.spawn.x+1.0);
  const initialTrailSlotRefs=[...h.fx.lanternTrails.slots];
  const initialInkBuffer=(h.fx.inkMesh.geometry.getAttribute('position') as T.BufferAttribute).array;

  // Burst 9 consecutive forced 5-gust volleys (45 simultaneous gusts > SEA_SHOT_POOL_CAPACITY=32 and > TRAIL_POOL_CAPACITY=24)!
  for(let wave=0;wave<9;wave++){
   boss.phase='active';
   boss.phaseT=1;
   boss.phaseDuration=37;
   boss.actionId=200+wave;
   boss.attackYaw=-Math.PI/2;
   h.game.step(input({x:0}));
   h.syncFrame();
  }

  const peakActive=h.game.journey.projectiles.length;
  assert.ok(peakActive>SEA_SHOT_POOL_CAPACITY,`Expected overflow > ${SEA_SHOT_POOL_CAPACITY}, got ${peakActive}`);
  assert.ok(peakActive>LANTERN_GUST_TRAIL_POOL_CAPACITY);

  // 1. Trail pool & Ink vertex buffer remain strictly capped with zero reallocation!
  assert.equal(h.fx.lanternTrails.capacity,LANTERN_GUST_TRAIL_POOL_CAPACITY);
  assert.equal(h.fx.lanternTrails.slots.length,LANTERN_GUST_TRAIL_POOL_CAPACITY);
  assert.ok(h.fx.lanternTrails.activeCount<=LANTERN_GUST_TRAIL_POOL_CAPACITY);
  for(let i=0;i<LANTERN_GUST_TRAIL_POOL_CAPACITY;i++){
   assert.equal(h.fx.lanternTrails.slots[i],initialTrailSlotRefs[i]);
  }
  assert.ok(h.fx.inkVertexCount>0&&h.fx.inkVertexCount<=h.fx.inkCapacity);
  assert.equal((h.fx.inkMesh.geometry.getAttribute('position') as T.BufferAttribute).array,initialInkBuffer);

  // 2. Under peak pool overflow (>32 live gusts), verify a newly arriving gust's Tide parry judgment is NOT swallowed!
  const hero=s.hero;
  assert.ok(hero.x>FIELD.arenaSafeX+0.5,'Hero must be inside arena combat zone via KCC');
  s.hero.hp=83;
  s.hero.stamina=100;
  const parryProbe:SeaShot={
   id:99001,
   kind:'gust',
   x:hero.x+0.36,
   z:hero.z,
   y:0.62,
   vx:-3.5,
   vz:0,
   radius:0.24,
   ttl:90,
   reflected:false,
   source:'sea-lantern',
  };
  h.game.journey.projectiles.push(parryProbe);
  h.game.step(input({x:1,edges:new Set<Cmd>(['guard']),heldGuard:true}));
  h.syncFrame();
  assert.equal(parryProbe.reflected,true,'Overflow must not swallow Tide parry reflection on live gust');
  assert.ok(parryProbe.vx>0,'Reflected gust must reverse velocity toward Sea Lantern');
  assert.ok(s.events.some((e:Feedback)=>e.tick===s.tick&&e.kind==='tide-parry'));

  // Release guard until hero returns to idle (preserving >32 live gusts via fresh 5-gust burst), then test direct hit judgment!
  for(let wait=0;wait<28&&hero.phase!=='idle';wait++){
   boss.phase='idle';boss.phaseT=0;
   h.game.step(input({}));h.syncFrame();
  }
  boss.phase='active';boss.phaseT=1;boss.phaseDuration=37;boss.actionId=350;boss.attackYaw=-Math.PI/2;
  h.game.step(input({}));h.syncFrame();
  boss.phase='idle';boss.phaseT=0;
  assert.equal(hero.phase,'idle');
  assert.ok(h.game.journey.projectiles.length>SEA_SHOT_POOL_CAPACITY);

  // 3. Under continued overflow (>32 live gusts), verify an unguarded live gust's damage judgment is NOT swallowed!
  const hpBefore=hero.hp;
  const hitProbe:SeaShot={
   id:99002,
   kind:'gust',
   x:hero.x+0.34,
   z:hero.z,
   y:0.62,
   vx:-3.5,
   vz:0,
   radius:0.24,
   ttl:90,
   reflected:false,
   source:'sea-lantern',
  };
  h.game.journey.projectiles.push(hitProbe);
  h.game.step(input({}));
  h.syncFrame();
  assert.ok(hero.hp<hpBefore,'Overflow must not swallow direct gust hit damage on hero');
  assert.ok(s.events.some((e:Feedback)=>e.tick===s.tick&&e.kind==='hurt'&&e.sourceId==='sea-lantern'));

  // 4. Let all overflow gusts expire naturally: verify SeaShot pool caps strictly at SEA_SHOT_POOL_CAPACITY (no bloat, no leak) and trails return to 0!
  boss.phase='idle';
  boss.phaseT=0;
  for(let drain=0;drain<130;drain++){
   if(s.hero.hp<40)s.hero.hp=83;
   boss.phase='idle';
   boss.phaseT=0;
   h.game.step(input({x:-1}));
   h.syncFrame();
  }
  assert.equal(h.game.journey.projectiles.length,0);
  assert.equal(h.game.projectilePoolStats.free,SEA_SHOT_POOL_CAPACITY);
  assert.equal(h.fx.lanternTrails.activeCount,0);
  assert.ok(h.fx.lanternTrails.slots.every(slot=>!slot.active));

  t.diagnostic(JSON.stringify({
   peakSimultaneousGusts:peakActive,
   cappedSeaShotPoolFree:h.game.projectilePoolStats.free,
   cappedTrailPoolCapacity:h.fx.lanternTrails.capacity,
   postDrainActiveTrails:h.fx.lanternTrails.activeCount,
  }));
 }finally{
  h.dispose();
 }
});
