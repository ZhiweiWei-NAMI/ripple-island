import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';
import {RULE,type Feedback,type GameState} from '../src/game/contract.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {makeInkLines,makeInkPalette,type SkillInk} from '../src/fx/frame-ink.ts';
import {createSkillInk} from '../src/fx/skill-ink.ts';
import {createWindInk} from '../src/fx/wind-ink.ts';
import {
 createLanternGustTrails,
 LANTERN_GUST_TRAIL_POOL_CAPACITY,
 prewarmWindCombatPalette,
 WIND_COMBAT_INK_PALETTE,
} from '../src/fx/lantern-gust-trail.ts';
import {lanternGust} from '../src/fx/lantern-gust-ink.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();

const {book}=JSON.parse(
 readFileSync(new URL('./fixtures/wind-fan-boundary-matrix.json',import.meta.url),'utf8'),
);

/** Zero-allocation ink sink mirroring FieldFX batch vertex cap. */
function makeBatchSink(maxVertices=4100){
 const palette=makeInkPalette();
 prewarmWindCombatPalette(palette);
 let verts=0;
 const sink:SkillInk={
  tri(_a,_b,_c,color,opacity,ba=opacity,ca=opacity){
   if(verts+3>maxVertices||Math.max(opacity,ba,ca)<.007)return;
   palette(color);
   verts+=3;
  },
  quad(_a,_b,_c,_d,color,opacity,end=opacity){
   if(verts+6>maxVertices||Math.max(opacity,end)<.007)return;
   palette(color);
   verts+=6;
  },
 };
 return {
  sink,
  palette,
  start(){verts=0;},
  get vertices(){return verts;},
 };
}

test('T-ISL5-011 positive 1: Wind Lantern 5-gust combat stays zero-hitch (max < 120ms, avg < 15ms, far below 280ms) with steady pooled slots',()=>{
 const g=new CampaignGame('low');
 const batch=makeBatchSink(4100);
 const {stroke}=makeInkLines();
 const skillInk=createSkillInk(stroke);
 const windInk=createWindInk();
 const trails=createLanternGustTrails();
 const camX=new Vector3(1,0,0),camY=new Vector3(0,1,0),camN=new Vector3(0,0,1);

 try{
  assert.ok(g.load(book));
  g.start();
  assert.equal(g.state.context?.id,'boss');
  button(g,'interact');
  const s=g.state;
  assert.equal(s.boss?.id,'sea-lantern');
  assert.equal(s.boss?.hp,170);

  let maxFrameMs=0;
  let totalFrameMs=0;
  let fiveGustFrames=0;
  let reflectedFrames=0;
  let firstWaveFrameMs=-1;

  for(let t=1;t<=260;t++){
   const t0=performance.now();
   // Approach, guard/parry incoming 5-gust fan, then weave attacks across multiple waves
   const guard=t>=110&&t<=126;
   const attack=t===165||t===185||t===210;
   const edges=new Set<'guard'|'attack'>();
   if(t===110)edges.add('guard');
   if(attack)edges.add('attack');
   g.step(input({x:t<=111?1:0,edges,heldGuard:guard}));

   for(const e of s.events){
    if(e.tick===s.tick&&e.kind==='wind-release')windInk.begin(e);
   }

   batch.start();
   const shots=s.journey!.projectiles;
   const crowded=shots.length>9;
   for(const q of shots){
    if(q.ttl>0)skillInk.liveShot(batch.sink,q,camX,camY,camN,false,crowded);
   }
   windInk.draw(batch.sink,s.tick,false,false);
   trails.draw(batch.sink,s);
   const dtMs=performance.now()-t0;

   totalFrameMs+=dtMs;
   if(dtMs>maxFrameMs)maxFrameMs=dtMs;
   const liveHostile=shots.filter(lanternGust).length;
   if(liveHostile===5){
    fiveGustFrames++;
    if(firstWaveFrameMs<0)firstWaveFrameMs=dtMs;
   }
   if(shots.some(q=>q.reflected&&q.ttl>0))reflectedFrames++;
   assert.ok(
    trails.stats().active<=trails.stats().capacity,
    `active pool slots (${trails.stats().active}) must never exceed capacity (${trails.stats().capacity})`,
   );
  }

  assert.ok(fiveGustFrames>0,'must observe real 5-gust Sea Lantern fan frames');
  assert.ok(reflectedFrames>0,'must exercise Tide parry reflection during Wind Lantern combat');
  const avgFrameMs=totalFrameMs/260;
  assert.ok(firstWaveFrameMs>=0&&firstWaveFrameMs<120,`first 5-gust wave frame took ${firstWaveFrameMs.toFixed(2)}ms (must stay far below 280ms)`);
  assert.ok(maxFrameMs<120,`max Wind Lantern combat frame took ${maxFrameMs.toFixed(2)}ms (must stay far below 280ms)`);
  assert.ok(avgFrameMs<15,`avg Wind Lantern combat frame took ${avgFrameMs.toFixed(2)}ms`);
  assert.equal(trails.stats().throttled,0,'normal 5-gust waves must never be throttled');
  assert.ok(trails.stats().peakActive<=10,`steady pool peakActive=${trails.stats().peakActive} must stay bounded`);
 }finally{
  trails.reset();
  windInk.reset();
  g.dispose();
 }
});

test('T-ISL5-011 positive 2: exiting Wind Lantern arena or resetting combat cleanly returns all pooled slots with zero leak',()=>{
 const g=new CampaignGame('low');
 const batch=makeBatchSink(4100);
 const trails=createLanternGustTrails();

 try{
  assert.ok(g.load(book));
  g.start();
  button(g,'interact');
  const s=g.state;
  for(let t=1;t<=125;t++){
   g.step(input({x:t<=85?1:0}));
   batch.start();
   trails.draw(batch.sink,s);
  }
  assert.ok(trails.stats().active>0,'expected active pooled gust trails during live 5-gust fan');

  // Simulate exiting the Wind Lantern boss arena (defeated / leaving region)
  const leftArena:GameState={...s,defeated:true};
  batch.start();
  trails.draw(batch.sink,leftArena);
  assert.equal(trails.stats().active,0,'leaving Wind Lantern arena must release all active pool slots');

  // Re-entering and then bumping epoch resets cleanly too
  batch.start();
  trails.draw(batch.sink,s);
  assert.ok(trails.stats().active>0);
  const nextEpoch:GameState={...s,epoch:s.epoch+1,journey:{...s.journey!,projectiles:[]}};
  batch.start();
  trails.draw(batch.sink,nextEpoch);
  assert.equal(trails.stats().active,0,'epoch reset must release all active pool slots');
  assert.ok(trails.stats().resets>=2);

  // FieldFX wires prewarm and reset in both epoch-reset and dispose paths
  const fxSrc=readFileSync(new URL('../src/fx/FieldFX.tsx',import.meta.url),'utf8');
  assert.match(fxSrc,/prewarmWindCombatPalette\(rgb\)/);
  assert.match(fxSrc,/lanternTrails\.reset\(\)/);
  assert.ok(WIND_COMBAT_INK_PALETTE.length>=5);
 }finally{
  trails.reset();
  g.dispose();
 }
});

test('T-ISL5-011 negative guard: 20 concurrent 5-gust waves (100 simultaneous gusts) safely cap, throttle, and stay well under 280ms',()=>{
 const g=new CampaignGame('low');
 const batch=makeBatchSink(4100);
 const {stroke}=makeInkLines();
 const skillInk=createSkillInk(stroke);
 const windInk=createWindInk();
 const trails=createLanternGustTrails(LANTERN_GUST_TRAIL_POOL_CAPACITY);
 const camX=new Vector3(1,0,0),camY=new Vector3(0,1,0),camN=new Vector3(0,0,1);

 try{
  assert.ok(g.load(book));
  g.start();
  button(g,'interact');
  const s=g.state;
  const j=s.journey!;

  // Inject 20 concurrent 5-gust waves = 100 simultaneous Sea Lantern gusts
  const stressShots:SeaShot[]=[];
  for(let wave=0;wave<20;wave++){
   for(let k=0;k<5;k++){
    const angle=-0.52+k*0.26+(wave%3-1)*0.03;
    const speed=3.6+(wave%4)*0.25;
    stressShots.push({
     id:1000+wave*5+k,
     kind:'gust',
     source:'sea-lantern',
     reflected:false,
     x:2.6-wave*0.18,
     y:0.62,
     z:(k-2)*0.42,
     vx:-Math.cos(angle)*speed,
     vz:Math.sin(angle)*speed,
     radius:0.24,
     ttl:90,
    });
   }
  }
  assert.equal(stressShots.length,100);

  const windEvt:Feedback={
   id:999,tick:s.tick,epoch:s.epoch,kind:'wind-release',source:'hero',target:'world',
   x:-1.5,y:0.2,z:0,nx:1,nz:0,variant:0,radius:2.6,halfAngle:0.85,windVisualTicks:14,skillCoverMask:3,
  };
  windInk.begin(windEvt);

  let maxStressFrameMs=0;
  for(let f=0;f<60;f++){
   for(const q of stressShots){
    q.x+=q.vx/RULE.hz;
    q.z+=q.vz/RULE.hz;
    q.ttl=Math.max(1,q.ttl-1);
   }
   const stressState:GameState={...s,tick:s.tick+f+1,journey:{...j,projectiles:stressShots}};
   const t0=performance.now();
   batch.start();
   for(const q of stressShots){
    skillInk.liveShot(batch.sink,q,camX,camY,camN,false,true);
   }
   windInk.draw(batch.sink,stressState.tick,false,false);
   trails.draw(batch.sink,stressState);
   const dtMs=performance.now()-t0;
   if(dtMs>maxStressFrameMs)maxStressFrameMs=dtMs;

   const st=trails.stats();
   assert.ok(st.active<=LANTERN_GUST_TRAIL_POOL_CAPACITY,'active pool slots must stay strictly capped under 100-gust stress');
   assert.ok(batch.vertices<=4100,'vertex batch must never overflow cap');
  }

  assert.ok(trails.stats().throttled>0,'excess gusts beyond pool capacity must be cleanly throttled');
  assert.ok(maxStressFrameMs<120,`max 100-gust stress frame took ${maxStressFrameMs.toFixed(2)}ms (must stay far below 280ms)`);

  // Clearing projectiles immediately frees all pooled slots back to 0
  const clearedState:GameState={...s,tick:s.tick+100,journey:{...j,projectiles:[]}};
  batch.start();
  trails.draw(batch.sink,clearedState);
  assert.equal(trails.stats().active,0,'pool must return to 0 active slots after stress wave clears');
 }finally{
  trails.reset();
  windInk.reset();
  g.dispose();
 }
});
