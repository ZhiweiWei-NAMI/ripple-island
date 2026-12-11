import test from 'node:test';
import assert from 'node:assert/strict';
import {readyPhysics,len} from '../src/game/physics.ts';
import {ECHO_DIVE,echoBatWarning} from '../src/game/echo-bat.ts';
import {fixture,mount} from './armor-019-play.ts';
import {button,input} from './route-tools.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
await readyPhysics();
const saved=fixture('guard-019-field.json')['purple-practice-front-windup-direct'];
const entry=()=>{const g=mount(saved,'skirmish');assert.equal(g.journey.keys.length,3);button(g,'interact');assert.equal(g.state.adds?.[0].id,'echo-bat');return g;};
const angle=12*Math.PI/180;
test('actual glowing echo precursor exists while the bat is still, and the physical dive follows the emitted real wave',t=>{
 const g=entry(),s=g.state,b=s.adds![0];
 try{
  let first=0,last=0,release=0,cue,previousAge=-1,firstWave=-1,maxLateral=0,lastStation=0,prevD=0;
  const pts:number[][]=[];
  for(let i=1;i<=142;i++){
   g.step(input(i<110?{x:1}:{}));const warning=echoBatWarning(s,b);
   if(warning){first||=i;last=i;assert(warning.progress>=previousAge);previousAge=warning.progress;
    assert(Math.hypot(b.x-warning.x,b.z-warning.z)<.003);assert(!g.journey.projectiles.some(q=>q.source==='echo-bat'));
    cue=warning;
   }
   const q=g.journey.projectiles.find(q=>q.source==='echo-bat');
   if (q&&firstWave<0){firstWave=q.id;release=i;assert.equal(b.phaseT,ECHO_DIVE.fire);assert.equal(warning,undefined);assert(Math.abs(Math.hypot(q.vx,q.vz)-4.15)<1e-9);lastStation=Math.hypot(b.x-cue!.x,b.z-cue!.z);}
   if(cue&&b.phase==='active'&&b.phaseT>=ECHO_DIVE.first&&b.phaseT<=ECHO_DIVE.last){
    const x=b.x-cue.x,z=b.z-cue.z,along=x*Math.sin(cue.yaw)+z*Math.cos(cue.yaw),lat=x*Math.cos(cue.yaw)-z*Math.sin(cue.yaw);
    assert(along>=prevD-.002);prevD=along;maxLateral=Math.max(maxLateral,Math.abs(lat));pts.push([i,b.phaseT,along,lat]);
   }
  }
  assert(first>0&&last>first&&release>last);assert(lastStation<.003);
  assert.equal(pts.length,13);assert(maxLateral<.004);assert(prevD>1);
  t.diagnostic(JSON.stringify({first,last,release,firstWave,lastStation,moved:prevD,maxLateral,firstDive:pts[0]}));
 }finally{g.dispose();}
});
test('same real staged approach: standing takes the actual bat wave, a side roll leaves the route unharmed',t=>{
 for(const arm of ['stand','roll'] as const){
  const g=entry(),s=g.state,h=s.hero;
  try{
   let solidWave=-1,pre=0,escape=0,beforeHP=0,id=-1,seenWave=false;
   for(let i=1;i<=194;i++){
    const q=g.journey.projectiles.find(q=>q.source==='echo-bat');
    if(q&&!seenWave){seenWave=true;id=q.id;}
    if(i===168){pre=h.z;beforeHP=h.hp;}
    g.step(input(i<110?{x:1}:arm==='roll'&&i===168?{z:-1,edges:new Set(['dodge']),heldDodge:true}:{}));
    const hurt=s.events.find(e=>e.kind==='hurt'&&e.sourceId==='echo-bat'&&e.echoWaveId===id);if(hurt)solidWave=hurt.tick;
    if(i===190)escape=Math.abs(h.z-pre);
   }
   assert(beforeHP>0&&seenWave);
   const hit=s.events.find(e=>e.kind==='hurt'&&e.sourceId==='echo-bat'&&e.echoWaveId===id);
   if(arm==='stand'){assert.equal(solidWave,177);assert.deepEqual(hit?.health,{owner:'hero',before:88,after:76});}
   else{assert(escape>1);assert(s.events.some(e=>e.kind==='dodge'));assert.equal(hit,undefined);assert.equal(h.hp,beforeHP);}
   t.diagnostic(JSON.stringify({arm,id,beforeHP,after:h.hp,solidWave,escape}));
  }finally{g.dispose();}
 }
});
test('true Tide edge returns the same bat projectile into the actual bat and forces a grounded hurt reply',t=>{
 const g=entry(),s=g.state,b=s.adds![0],h=s.hero;let id=-1;
 try{
  let health=-1;const evidence=[];
  for(let i=1;i<=142;i++){
   const q=g.journey.projectiles.find(q=>q.source==='echo-bat');
   if(q&&id<0){id=q.id;health=h.hp;}
   const held=i>=129&&i<146,edges=new Set<Cmd>(i===129?['guard']:[]);
   g.step(input({x:i<=120?Math.cos(angle):0,z:i<=120?Math.sin(angle):0,heldGuard:held,edges}));
   if(i>=132&&i<=137)evidence.push([i,s.tick,b.hp,b.phase,b.y,displayFieldCast(s,b).world.userData.motion.phase]);
  }
  const reflect=s.events.find(e=>e.kind==='reflect'&&e.echoWaveId===id),parry=s.events.find(e=>e.kind==='tide-parry'&&e.echoWaveId===id),hit=s.events.find(e=>e.kind==='reflect-contact'&&e.echoWaveId===id);
  assert(reflect&&parry&&hit);assert.equal(reflect.tick,parry.tick);assert.equal(hit.targetId,'echo-bat');assert(hit.tick>reflect.tick);assert.deepEqual(hit.health,{owner:'echo-bat',before:29,after:6});assert.equal(h.hp,health);
  assert(evidence.some(x=>x[3]==='hurt'));assert(!g.journey.projectiles.some(q=>q.id===id));
  t.diagnostic(JSON.stringify({id,reflect:reflect.tick,arrival:hit.tick,evidence,hp:h.hp}));
 }finally{g.dispose();}
});
