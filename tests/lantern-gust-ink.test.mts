import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector2,Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {RULE,type Feedback} from '../src/game/contract.ts';
import type {SeaShot} from '../src/game/campaign-types.ts';
import {button,input} from './route-tools.ts';
import {authoredWarningStrike} from '../src/fx/warning-guide.ts';
import {createSkillInk} from '../src/fx/skill-ink.ts';
import {makeInkLines,type SkillInk} from '../src/fx/frame-ink.ts';
import {chargeLanternSwirl,lanternGust,lanternSlamCue,LANTERN_GUST_EDGE} from '../src/fx/lantern-gust-ink.ts';

const fixture=JSON.parse(readFileSync(new URL('./fixtures/wind-fan-boundary-matrix.json',import.meta.url),'utf8'));
const axis=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)] as const;
await readyPhysics();

function capture(q:SeaShot,low:boolean,crowded:boolean){
 const rows:{rgb:string;alpha:number;xyz:number[][]}[]=[];
 const ink:SkillInk={
  tri(a,b,c,rgb,alpha){rows.push({rgb,alpha,xyz:[a,b,c].map(v=>v.toArray())});},
  quad(a,b,c,d,rgb,alpha){rows.push({rgb,alpha,xyz:[a,b,c,d].map(v=>v.toArray())});}
 };
 createSkillInk(makeInkLines().stroke).liveShot(ink,q,...axis,low,crowded);
 return rows;
}
function replay(which:'plain'|'guard'|'dodge'){
 const g=new CampaignGame('low'),s=g.state;
 try{
  assert.ok(g.load(fixture.book));g.start();
  assert.equal(s.context?.id,'boss');button(g,'interact');
  const boss=s.boss!;
  assert.equal(boss.id,'sea-lantern');assert.equal(boss.hp,170);assert.equal(g.journey.encounter,'boss');
  const stream:SeaShot[]=[],reflected:SeaShot[]=[],events:Feedback[]=[],circle:number[]=[],health:number[][]=[],roll:number[][]=[];
  for(let i=1;i<=255;i++){
   const k=which==='guard'&&i===110?'guard':which==='dodge'&&i===108?'dodge':null;
   const x=which==='dodge'&&i>=108?Math.SQRT1_2:i<=111?1:0;
   const z=which==='dodge'&&i>=108?Math.SQRT1_2:0;
   g.step(input({x,z,edges:new Set(k?[k]:[]),heldGuard:which==='guard'&&i>=110&&i<=124}));
   const cue=s.cue, printed=lanternSlamCue(s,boss,cue);
   if(printed){
    assert.equal(cue!.radius,RULE.slamRadius);assert.equal(cue!.kind,'slam');
    assert.equal(lanternSlamCue(s,{...boss},cue),false); // a lookalike is not the committed pawn
    assert.equal(lanternSlamCue(s,boss,{...cue!}),false); // a detached cue cannot imprint
    assert.equal(lanternSlamCue(s,boss,null),false);
    const first=cue!.activeFirst!;
    if(boss.phase==='active'&&boss.phaseT>=first&&boss.grounded&&boss.y<.07){
     // Match FieldFX's actual event gate on the true committed XZ destination.
     if(authoredWarningStrike(s.events,s.tick-(boss.phaseT-first),s.epoch,'slam',cue!.target)!==s.tick)
      assert.ok(!s.events.some(e=>e.tick===s.tick&&e.kind==='slam'));
    }
    circle.push(i);
   }
   if(i===111)stream.push(...g.journey.projectiles.map(q=>({...q})));
   for(const q of g.journey.projectiles)if(q.reflected&&!reflected.some(p=>p.id===q.id))reflected.push({...q});
   for(const e of s.events)if(e.tick===s.tick)events.push({...e});
   if(i<=137){health.push([i,s.hero.hp,boss.hp]);if(s.hero.phase==='dodge')roll.push([i,s.hero.phaseT,s.hero.stamina]);}
  }
  return {stream,reflected,events,circle,health,roll};
 }finally{g.dispose();}
}
const straight=replay('plain'),tide=replay('guard'),roll=replay('dodge');

test('same earned Wind room: cue deepens, five real shots, then actual landing; no swirl on the later sweep',()=>{
 assert.deepEqual([straight.circle[0],straight.circle.at(-1)],[61,135]);
 assert.equal(straight.stream.length,5);
 assert.equal(new Set(straight.stream.map(q=>q.id)).size,5);
 const yaw=straight.stream.map(q=>Math.atan2(q.vx,q.vz));
 assert.ok(yaw.every((a,i)=>Math.abs(Math.atan2(Math.sin(a-yaw[2]),Math.cos(a-yaw[2]))-[-.65,-.29,0,.29,.65][i])<1e-12));
 assert.ok(straight.stream.every(q=>lanternGust(q)&&q.y===.62&&q.radius===.24&&Math.abs(Math.hypot(q.vx,q.vz)-3.5)<1e-12));
 const ground=straight.events.find(e=>e.kind==='slam')!;
 assert.ok(ground);assert.equal(ground.tick,129); // step 128 after the real enter frame
 assert.equal(authoredWarningStrike(straight.events,ground.tick,ground.epoch,'slam',ground),ground.tick);
 assert.equal(authoredWarningStrike(straight.events,ground.tick,ground.epoch+1,'slam',ground),-1);
 assert.equal(authoredWarningStrike(straight.events,ground.tick,ground.epoch,'slam',{x:ground.x+.05,z:ground.z}),-1);
 const normal=[0,.25,.5,.75,1].map(p=>{const v=new Vector2();chargeLanternSwirl(p,yaw[2],false,v);return v;});
 const calm=normal.map((_,i)=>{const v=new Vector2();chargeLanternSwirl(i*.25,yaw[2],true,v);return v;});
 assert.equal(normal[0].x,.32);assert.ok(Math.abs(normal.at(-1)!.x-.86)<1e-12);
 for(let n=0;n<normal.length;n++){
  assert.equal(normal[n].x,calm[n].x);assert.equal(calm[n].y,calm[0].y);
  if(n){assert.ok(normal[n].x>normal[n-1].x);assert.ok(normal[n].y>normal[n-1].y);}
 }
});

test('all five visible hostile rims gain contrast without new primitives, changed width, alpha or center',()=>{
 for(const low of [false,true])for(const crowd of [false,true])for(const q of straight.stream){
  const live=capture(q,low,crowd),old=capture({...q,source:'generic-gust'},low,crowd);
  assert.deepEqual(live.map(({rgb,...v})=>v),old.map(({rgb,...v})=>v));
  const diffs=live.map((v,i)=>v.rgb===old[i].rgb?null:v.rgb).filter(v=>v!==null);
  assert.equal(diffs.length,crowd?6:low?9:13);
  assert.ok(diffs.every(v=>v===LANTERN_GUST_EDGE));
  assert.equal(lanternGust({...q,ttl:0}),false);
  assert.equal(lanternGust({...q,kind:'wave'}),false);
  assert.ok(capture({...q,kind:'wave'},low,crowd).every(v=>v.rgb!==LANTERN_GUST_EDGE));
  assert.ok(capture({...q,source:'gold-fox'},low,crowd).every(v=>v.rgb!==LANTERN_GUST_EDGE));
 }
});

test('a real diagonal K avoids the interior shots and the later landing while preserving the actual slam',()=>{
 assert.deepEqual(roll.events.filter(e=>e.kind==='whiff').slice(0,3).map(e=>e.tick),[112,112,113]);
 assert.equal(roll.events.filter(e=>e.kind==='slam').length,1);
 assert.ok(roll.health.every(([,hp,boss])=>hp===72&&boss===170));
 assert.deepEqual(roll.roll.find(([t])=>t===111)?.slice(1),[3,84]);
});

test('three live tide returns keep the usual ink, and breaking the real slam prevents a fictitious landing',()=>{
 assert.deepEqual(tide.reflected.map(q=>q.id),[3,2,4]);
 assert.ok(tide.reflected.every(q=>q.source==='sea-lantern'&&q.ttl>0&&!lanternGust(q)));
 assert.deepEqual(tide.events.filter(e=>e.kind==='tide-parry').map(e=>e.tick),[113,116,117]);
 assert.deepEqual(tide.events.filter(e=>e.kind==='reflect-contact').map(e=>e.health?.after),[147,124,101]);
 for(const q of tide.reflected)for(const low of [false,true])for(const crowd of [false,true]){
  assert.deepEqual(capture(q,low,crowd),capture({...q,source:'generic-gust'},low,crowd));
 }
 assert.ok(tide.circle.at(-1)!<128);assert.ok(!tide.events.some(e=>e.kind==='slam'));
 assert.ok(tide.health.every(([,hp])=>hp===72));
});
