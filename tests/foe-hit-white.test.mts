import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Feedback} from '../src/game/contract.ts';
import {FoeHitWhite,PAPER_HIT_WHITE_MS,paperHitWhite} from '../src/actors/FoeHitWhite.ts';

const hit=(id:number,recipient:string,tick=60,over:Partial<Feedback>={}):Feedback=>({
  id,epoch:7,tick,kind:'hit',source:'hero',target:'boss',targetId:recipient,health:{owner:recipient,before:28,after:15},
  x:0,y:0,z:0,nx:0,nz:1,variant:0,...over
});

test('actual HP receipts drive each foe independently on the simultaneous contact tick',()=>{
  const cue=new FoeHitWhite(),a=hit(1,'bubble'),b=hit(2,'crab');
  cue.observe({epoch:7,tick:59,events:[]});
  assert.equal(cue.weight('bubble',59),0);
  cue.observe({epoch:7,tick:60,events:[a,b]});
  assert.equal(cue.weight('bubble',60),.72);
  assert.equal(cue.weight('crab',60),.72);
  assert.equal(cue.weight('keeper',60),0);
  cue.observe({epoch:7,tick:63,events:[a,b,hit(3,'crab',63)]});
  assert.equal(cue.weight('crab',63),.72);
  assert.equal(cue.weight('bubble',63),paperHitWhite(3));
  cue.observe({epoch:7,tick:68,events:[a,b]});
  assert.equal(cue.weight('bubble',68),0);
});

test('range, armor, wrong owner, same HP, world effects and stale encounter cannot earn a cue',()=>{
  const cue=new FoeHitWhite(),publicFrame=(tick:number,events:Feedback[],epoch=7)=>cue.observe({epoch,tick,events});
  publicFrame(60,[
   hit(1,'range',60,{kind:'whiff',health:undefined,target:null}),
   hit(2,'armor',60,{kind:'block',health:undefined}),
   hit(3,'wrong-owner',60,{health:{owner:'different',before:20,after:10}}),
   hit(4,'same-health',60,{health:{owner:'same-health',before:20,after:20}}),
   hit(5,'healed',60,{health:{owner:'healed',before:20,after:23}}),
   hit(6,'world',60,{source:'world'}),hit(7,'hero',60,{target:'hero',source:'boss'}),
   hit(8,'previous-encounter',60,{epoch:6}),hit(9,'real')
  ]);
  for(const id of ['range','armor','different','wrong-owner','same-health','healed','hero','world','previous-encounter'])assert.equal(cue.weight(id,60),0);
  assert.equal(cue.weight('real',60),.72);
  publicFrame(61,[hit(9,'real')],8);
  assert.equal(cue.weight('real',61),0);
});

test('120ms logical envelope: instant, no second pulse, then zero; reduced motion stays visible',()=>{
  assert.equal(PAPER_HIT_WHITE_MS,120);
  assert.equal(paperHitWhite(-1),0);
  assert.equal(paperHitWhite(0),.72);
  assert.equal(paperHitWhite(1),.72);
  for(let age=2;age<=7;age++){
   assert.ok(0<paperHitWhite(age)&&paperHitWhite(age)<paperHitWhite(age-1));
   assert.ok(0<paperHitWhite(age,true)&&paperHitWhite(age,true)<paperHitWhite(age));
  }
  assert.equal(paperHitWhite(PAPER_HIT_WHITE_MS*60/1000),0);
  assert.equal(paperHitWhite(8),0);
  assert.equal(paperHitWhite(0,true),.34);
});
