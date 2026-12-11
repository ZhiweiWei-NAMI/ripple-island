import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {readyPhysics} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {siteOf,walkable} from '../src/islands/world.ts';
import {foldTouch,foldWallRoot,PURPLE_FOLD_WALL as W} from '../src/islands/world-data/purple-fold-wall.ts';
import {
 FOLD_WALL_DEFLECT_HEAVY_NOTE,
 FOLD_WALL_DEFLECT_LOCKED_NOTE,
 FOLD_WALL_ID,
 foldWallDeflectShudder,
} from '../src/game/purple-wall-contact.ts';
import {blades,coverNib,cutTap,inkCoverNib,isBladeNib} from '../src/fx/cover-nib.ts';
import type {Feedback} from '../src/game/contract.ts';
import type {InkPoints} from '../src/fx/frame-ink.ts';
import type {SkillInk} from '../src/fx/skill-ink.ts';
import {input,route} from './route-tools.ts';

await readyPhysics();

const twoSealSave=JSON.parse(readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json',import.meta.url),'utf8'));
const threeSealSave=JSON.parse(readFileSync(new URL('./fixtures/earned-three-seal-fold-unopened.json',import.meta.url),'utf8'));

const site=siteOf('purple-bell','puzzle')!;
const wall=foldWallRoot(site);
const s=Math.sin(W.yaw),c=Math.cos(W.yaw);
const wallDist=(p:{x:number;z:number})=>foldTouch(site,p,99)!.distance;
const at=(d:number)=>({x:wall.x-s*(.07+d),z:wall.z-c*(.07+d)});
const bridgeWaterWitness={x:37.08,z:-77.41};

const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};

function aimTowardWall(g:CampaignGame){
 const h=g.state.hero,a=Math.atan2(wall.x-h.x,wall.z-h.z);
 for(let i=0;i<10;i++)g.step(input({x:.14*Math.sin(a),z:.14*Math.cos(a)}));
}

function aimAwayFromWall(g:CampaignGame){
 const h=g.state.hero,dx=wall.x-h.x,dz=wall.z-h.z;
 const away=Math.hypot(dx,dz)>.02?Math.atan2(-dx,-dz):Math.atan2(-s,-c);
 for(let i=0;i<6;i++)g.step(input({x:.14*Math.sin(away),z:.14*Math.cos(away)}));
 return away;
}

function mountAt(diary:unknown,target:{x:number;z:number}){
 const g=new CampaignGame('low');
 assert.ok(g.load(diary as Parameters<CampaignGame['load']>[0]));
 g.start();
 g.step(input());
 route(g,target,.035);
 wait(g,40);
 assert.ok(!g.journey.flags.includes('purple-wall-open'));
 return g;
}

test('T-CHK-076 core negative & tactile rebound: without Shell-Breaker Heavy (2-seal & 0-seal), 1/2/3 normal cuts, Wind Slash, point-blank slashes, and long-held Attack only deflect with dust/thud/light-note and NEVER open purple-wall-open',()=>{
 // 1) Earned 2-seal save (wind + tide, NO break) at normal close distance (~0.45m) and point-blank (~0.02m)
 const g=mountAt(twoSealSave,at(.50));
 try{
  const j=g.journey;
  assert.ok(j.skills.includes('wind'));
  assert.ok(!j.skills.includes('break'));
  const flagsBefore=[...j.flags],crystalsBefore=j.crystals,puzzlesBefore={...j.puzzles};

  aimTowardWall(g);
  const startId=g.state.events.at(-1)?.id??0;
  // Two full 3-swing combos (6 swings -> flat, rising, cleave x2 + 2 wind-release)
  for(let i=0;i<6;i++){
   g.step(input({edges:new Set(['attack'])}));
   wait(g,34);
  }
  const recent=g.state.events.filter(e=>e.id>startId);
  const deflects=recent.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID);
  const swordDeflects=deflects.filter(e=>e.bladeActionId!==undefined);
  const windDeflects=deflects.filter(e=>e.originCutActionId!==undefined);

  // All 3 combo stages (flat / rising / cleave) and Wind Slash hit & deflect cleanly on the wall face
  assert.equal(swordDeflects.length,6);
  assert.deepEqual(new Set(swordDeflects.map(e=>e.normalCut)),new Set(['flat','rising','cleave']));
  assert.equal(windDeflects.length,2);
  assert.ok(deflects.every(e=>wallDist(e)<1e-7 && coverNib(e)==='blade-fold'));
  assert.equal(g.message,FOLD_WALL_DEFLECT_LOCKED_NOTE);
  assert.ok(g.state.tick<(g.messageUntil??0));

  // Walk point-blank ("无论贴墙多近") right onto the wall face and verify both single taps & continuous long-held attack
  route(g,at(.02),.035);
  aimTowardWall(g);
  assert.ok(wallDist(g.state.hero)<.12);
  const pbStartId=g.state.events.at(-1)?.id??0;
  for(let i=0;i<3;i++){
   const yaw=Math.atan2(s,c);
   g.step(input({x:.05*Math.sin(yaw),z:.05*Math.cos(yaw),edges:new Set(['attack'])}));
   if(i===0){
    // Verify physical wall shudder activates right after blade-cover and settles cleanly back to 0
    let peakShudder=0;
    for(let k=0;k<20;k++){
     g.step(input());
     peakShudder=Math.max(peakShudder,Math.abs(foldWallDeflectShudder(g.state)));
    }
    assert.ok(peakShudder>.008,'wall slab exhibits damped physical rebound shudder on deflect');
    wait(g,15);
    assert.equal(foldWallDeflectShudder(g.state),0,'shudder returns strictly to 0');
   }else{
    wait(g,34);
   }
  }
  const pbEvents=g.state.events.filter(e=>e.id>pbStartId);
  const pbSword=pbEvents.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID&&e.bladeActionId!==undefined);
  const pbWind=pbEvents.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID&&e.originCutActionId!==undefined);
  assert.equal(pbSword.length,3,'all 3 combo stages deflect even when pressed point-blank against the fold wall');
  assert.equal(pbWind.length,1,'Wind Slash deflects at point-blank');

  // Hold Attack continuously for 55 ticks (> HEAVY_READY_TICKS) while break is NOT unlocked, then release
  const holdStartId=g.state.events.at(-1)?.id??0;
  for(let i=0;i<55;i++){
   g.step(input({heldAttack:true,edges:i===0?new Set(['attack']):new Set()}));
   assert.equal(g.state.chargeAim,null,'unlearned break never arms chargeAim');
   assert.notEqual(g.state.hero.phase,'charge','unlearned break never enters charge phase');
  }
  g.step(input());
  wait(g,35);
  const holdEvents=g.state.events.filter(e=>e.id>holdStartId);
  assert.ok(!holdEvents.some(e=>e.kind==='heavy-start'||e.kind==='heavy-impact'||(e.kind==='break'&&e.targetId===FOLD_WALL_ID)));

  // 100% intact wall & bridge invariants
  assert.equal(j.flags.includes('purple-wall-open'),false);
  assert.equal(walkable('purple-bell',bridgeWaterWitness,.32,j.flags),false);
  assert.deepEqual(j.flags,flagsBefore);
  assert.equal(j.crystals,crystalsBefore);
  assert.deepEqual(j.puzzles,puzzlesBefore);

  // Cold reload never replays transient shudder
  const cold=new CampaignGame('low');
  try{
   assert.ok(cold.load(g.diary()));
   cold.start();
   assert.equal(foldWallDeflectShudder(cold.state),0);
   assert.equal(cold.journey.flags.includes('purple-wall-open'),false);
  }finally{cold.dispose();}
 }finally{g.dispose();}

 // 2) 0-seal state (neither wind nor break unlocked): repeated flat slashes + held attack deflect and never break
 const zeroSeal=structuredClone(twoSealSave);
 zeroSeal.journey.keys=[];
 zeroSeal.journey.clears=[];
 zeroSeal.journey.skills=[];
 zeroSeal.journey.windBeat=0;
 delete zeroSeal.journey.ordinaryBeat;
 const g0=mountAt(zeroSeal,at(.48));
 try{
  aimTowardWall(g0);
  const id0=g0.state.events.at(-1)?.id??0;
  for(let i=0;i<4;i++){g0.step(input({edges:new Set(['attack'])}));wait(g0,30);}
  for(let i=0;i<45;i++)g0.step(input({heldAttack:true,edges:i===0?new Set(['attack']):new Set()}));
  wait(g0,30);
  const ev0=g0.state.events.filter(e=>e.id>id0);
  const def0=ev0.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID);
  assert.ok(def0.length>=4,'0-seal flat swings deflect off the fold wall instead of whiffing over it');
  assert.ok(!ev0.some(e=>e.kind==='wind-release'||e.kind==='heavy-impact'||e.kind==='break'));
  assert.equal(g0.message,FOLD_WALL_DEFLECT_LOCKED_NOTE);
  assert.equal(g0.journey.flags.includes('purple-wall-open'),false);
 }finally{g0.dispose();}
});

test('T-CHK-076 post-break guard: with Shell-Breaker Heavy unlocked, light 1/2/3 taps and Wind Slash still only deflect (purple-wall-open stays false) and hint to charge',()=>{
 const g=mountAt(threeSealSave,at(.52));
 try{
  const j=g.journey;
  assert.ok(j.skills.includes('break'));
  assert.ok(j.skills.includes('wind'));
  const flagsBefore=[...j.flags],crystalsBefore=j.crystals;

  aimTowardWall(g);
  const startId=g.state.events.at(-1)?.id??0;
  for(let i=0;i<3;i++){
   g.step(input({edges:new Set(['attack'])}));
   wait(g,34);
  }
  const evs=g.state.events.filter(e=>e.id>startId);
  const sword=evs.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID&&e.bladeActionId!==undefined);
  const wind=evs.filter(e=>e.kind==='blade-cover'&&e.targetId===FOLD_WALL_ID&&e.originCutActionId!==undefined);
  assert.equal(sword.length,3);
  assert.deepEqual(new Set(sword.map(e=>e.normalCut)),new Set(['flat','rising','cleave']));
  assert.equal(wind.length,1);
  assert.equal(g.message,FOLD_WALL_DEFLECT_HEAVY_NOTE);
  assert.ok(!evs.some(e=>e.kind==='break'&&e.targetId===FOLD_WALL_ID));
  assert.equal(j.flags.includes('purple-wall-open'),false);
  assert.deepEqual(j.flags,flagsBefore);
  assert.equal(j.crystals,crystalsBefore);

  // Control: actual charged heavy release breaks the wall once
  for(let i=0;i<38;i++){
   g.step(input({x:s*.09,z:c*.09,heldAttack:true,edges:i===0?new Set(['attack']):new Set()}));
  }
  assert.ok(g.state.chargeAim);
  g.step(input());
  wait(g,30);
  assert.equal(j.flags.includes('purple-wall-open'),true);
  assert.equal(g.state.events.filter(e=>e.kind==='break'&&e.targetId===FOLD_WALL_ID).length,1);
 }finally{g.dispose();}
});

test('T-CHK-076 whiff negative cases: distant swings/wind and close or point-blank back-turned swings/wind never trigger fold-wall dust or deflect feedback',()=>{
 // 1) Far away facing the wall
 const far=mountAt(threeSealSave,{x:35.5,z:-81});
 try{
  assert.ok(wallDist(far.state.hero)>2.6);
  aimTowardWall(far);
  const id0=far.state.events.at(-1)?.id??0;
  for(let i=0;i<3;i++){far.step(input({edges:new Set(['attack'])}));wait(far,34);}
  const evs=far.state.events.filter(e=>e.id>id0);
  assert.equal(evs.filter(e=>e.kind==='swing').length,3);
  assert.ok(evs.some(e=>e.kind==='wind-release'));
  assert.ok(!evs.some(e=>e.targetId===FOLD_WALL_ID));
  assert.equal(foldWallDeflectShudder(far.state),0);
  assert.notEqual(far.message,FOLD_WALL_DEFLECT_HEAVY_NOTE);
  assert.notEqual(far.message,FOLD_WALL_DEFLECT_LOCKED_NOTE);
 }finally{far.dispose();}

 // 2) Close (~0.48m) and Point-blank (~0.03m) facing 180 deg AWAY from the fold wall (背对折墙)
 for(const dist of [.50,.03]){
  const nearBack=mountAt(twoSealSave,at(dist));
  try{
   const awayYaw=aimAwayFromWall(nearBack);
   const id0=nearBack.state.events.at(-1)?.id??0;
   for(let i=0;i<3;i++){
    nearBack.step(input({x:.04*Math.sin(awayYaw),z:.04*Math.cos(awayYaw),edges:new Set(['attack'])}));
    for(let k=0;k<34;k++){
     nearBack.step(input());
     assert.equal(foldWallDeflectShudder(nearBack.state),0);
    }
   }
   const evs=nearBack.state.events.filter(e=>e.id>id0);
   assert.equal(evs.filter(e=>e.kind==='swing').length,3);
   assert.ok(evs.some(e=>e.kind==='wind-release'));
   assert.ok(!evs.some(e=>e.targetId===FOLD_WALL_ID),`back-turned at dist=${dist} must emit 0 fold-wall events`);
   assert.notEqual(nearBack.message,FOLD_WALL_DEFLECT_LOCKED_NOTE);
   assert.equal(nearBack.journey.flags.includes('purple-wall-open'),false);
  }finally{nearBack.dispose();}
 }
});

test('T-CHK-076 offline FX & muffled thud audio contract: blade-fold dust puff triangles and cutTap PCM envelope',()=>{
 const ev:Feedback={
  id:42,tick:100,epoch:1,kind:'blade-cover',source:'hero',sourceId:'hero',
  target:'world',targetId:FOLD_WALL_ID,x:wall.x,y:.42,z:wall.z,nx:-s,nz:-c,variant:0,
 };
 assert.equal(isBladeNib('blade-fold'),true);
 assert.equal(coverNib(ev),'blade-fold');
 assert.equal(coverNib({...ev,source:'boss'}),undefined);
 assert.equal(coverNib({...ev,kind:'whiff'}),undefined);

 // Verify inkCoverNib renders both surface rebound nick and 3 outward chalk-dust puffs across ages 0..11
 const tris:{a:Vector3;b:Vector3;c:Vector3;color:string;alpha:number}[]=[];
 const mockInk={
  tri(a:Vector3,b:Vector3,c:Vector3,color:string,alpha=1){
   tris.push({a:a.clone(),b:b.clone(),c:c.clone(),color,alpha});
  },
 } as unknown as SkillInk;
 const mockPoints:InkPoints={
  rewind(){},
  set:(x:number,y:number,z:number)=>new Vector3(x,y,z),
 } as unknown as InkPoints;

 inkCoverNib(mockInk,ev,2,mockPoints);
 assert.equal(tris.length,5,'2 surface nick facets + 3 outward dust/paper puff facets');
 for(const t of tris){
  for(const v of [t.a,t.b,t.c]){
   const outward=(v.x-ev.x)*ev.nx+(v.z-ev.z)*ev.nz;
   assert.ok(outward>-.005,'all dust/rebound vertices stay on the outward side of the wall face');
  }
 }
 tris.length=0;
 inkCoverNib(mockInk,ev,12,mockPoints);
 assert.equal(tris.length,0,'dust puff expires cleanly after age 11');

 // Verify muffled thud audio PCM synthesis (100% offline, anti-pop, lower frequency than metallic stone clink)
 const rate=22050;
 const foldPcm=cutTap('blade-fold',rate).channels[0];
 const stonePcm=cutTap('blade-stone',rate).channels[0];
 assert.equal(foldPcm.length,Math.ceil(blades['blade-fold']*rate));
 assert.ok(foldPcm.every(Number.isFinite));
 assert.equal(Math.abs(foldPcm[0]),0,'zero pop at attack sample 0');
 assert.ok(Math.abs(foldPcm.at(-1)!)<1e-3,'smooth release envelope at tail');
 const rms=(arr:Float32Array)=>Math.sqrt(arr.reduce((acc,v)=>acc+v*v,0)/arr.length);
 const zcr=(arr:Float32Array)=>{let z=0;for(let i=1;i<arr.length;i++)if((arr[i]>=0)!==(arr[i-1]>=0))z++;return z/arr.length;};
 assert.ok(rms(foldPcm)>.025&&foldPcm.every(v=>Math.abs(v)<.85));
 assert.ok(zcr(foldPcm)<zcr(stonePcm)*.75,'muffled fold-wall thud has lower zero-crossing rate than bright stone clink');
});
