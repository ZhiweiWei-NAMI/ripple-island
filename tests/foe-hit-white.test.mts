import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Feedback} from '../src/game/contract.ts';
import {FoeHitWhite,PAPER_HIT_WHITE_MS,paperHitWhite,paperHitWhiteMs} from '../src/actors/FoeHitWhite.ts';

const hit=(id:number,recipient:string,tick=60,over:Partial<Feedback>={}):Feedback=>({
  id,epoch:7,tick,kind:'hit',source:'hero',target:'boss',targetId:recipient,health:{owner:recipient,before:28,after:15},
  x:0,y:0,z:0,nx:0,nz:1,variant:0,...over
});

test('actual HP receipts drive each foe independently on the simultaneous contact tick',()=>{
  const cue=new FoeHitWhite('logical'),a=hit(1,'bubble'),b=hit(2,'crab');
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
  const cue=new FoeHitWhite('logical'),publicFrame=(tick:number,events:Feedback[],epoch=7)=>cue.observe({epoch,tick,events});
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

test('120ms from first truly presented hit even while the solver tick is held',()=>{
 const a=hit(1,'bubble'),b=hit(2,'crab'),q=new FoeHitWhite('render-ms');
 const view=(nowMs:number,tick=60)=>q.observe({epoch:7,tick,events:[a,b]},{nowMs,visibleLive:true});
 view(200);assert.equal(q.weight('bubble',60),.72);assert.equal(q.weight('crab',60,true),.34);
 view(235);assert.equal(q.weight('bubble',60),paperHitWhiteMs(35));
 assert.ok(q.weight('bubble',60,true)>0&&q.weight('bubble',60,true)<q.weight('bubble',60));
 view(319.999,64);assert.ok(q.weight('crab',64)>0);
 view(320,64);assert.equal(q.weight('bubble',64),0);assert.equal(q.weight('crab',64,true),0);
 view(355,65);assert.equal(q.weight('bubble',65),0);
});

test('menu/background discard cannot replay a known or newly hidden receipt on return',()=>{
 const q=new FoeHitWhite('render-ms'),a=hit(1,'bubble'),b=hit(2,'crab',61);
 const frame=(nowMs:number,tick:number,events:Feedback[],visibleLive:boolean)=>q.observe({epoch:7,tick,events},{nowMs,visibleLive});
 frame(200,60,[a],true);assert.equal(q.weight('bubble',60),.72);
 frame(225,61,[a,b],false);assert.equal(q.weight('bubble',61),0);assert.equal(q.weight('crab',61),0);
 frame(235,61,[a,b],true);assert.equal(q.weight('bubble',61),0);assert.equal(q.weight('crab',61),0);
 const n=hit(3,'bubble',62);frame(243,62,[a,b,n],true);
 assert.equal(q.weight('bubble',62,true),.34);
 // The browser blur/visibility hook can discard before R3F draws a hidden frame.
 q.discard({epoch:7,tick:62,events:[a,b,n]});
 frame(260,62,[a,b,n],true);assert.equal(q.weight('bubble',62),0);
});

test('older skipped poses, synthetic misses, wrong epoch and backward clock do not paint a new full flash',()=>{
 const q=new FoeHitWhite('render-ms');
 const a=hit(1,'older',60),b=hit(2,'miss',63,{kind:'whiff',target:null,health:undefined}),c=hit(3,'prior-epoch',63,{epoch:6});
 q.observe({epoch:7,tick:63,events:[a,b,c]},{nowMs:85,visibleLive:true});
 for(const id of ['older','miss','prior-epoch'])assert.equal(q.weight(id,63),0);
 const now=hit(4,'real',64);
 q.observe({epoch:7,tick:65,events:[a,b,c,now]},{nowMs:92,visibleLive:true});
 assert.equal(q.weight('real',65),.72);
 q.observe({epoch:7,tick:65,events:[a,b,c,now]},{nowMs:91,visibleLive:true});
 assert.equal(q.weight('real',65),0);
 assert.equal(paperHitWhiteMs(-.01),0);assert.equal(paperHitWhiteMs(120,true),0);
});

test('same target and same committed tick do not restart the wall envelope on a follow-up ID',()=>{
 const q=new FoeHitWhite('render-ms'),a=hit(1,'lantern'),b=hit(2,'lantern',60,{kind:'ember-contact'});
 const frame=(nowMs:number,tick:number,events:Feedback[])=>q.observe({epoch:7,tick,events},{nowMs,visibleLive:true});
 frame(200,60,[a]);assert.equal(q.weight('lantern',60),.72);
 frame(241,60,[a,b]);assert.equal(q.weight('lantern',60),paperHitWhiteMs(41));
 frame(320,60,[a,b]);assert.equal(q.weight('lantern',60),0);
});

test('separately committed owners do not reset one another even with overlapping wall envelopes',()=>{
 const q=new FoeHitWhite('render-ms'),a=hit(1,'bubble',60),b=hit(2,'crab',61);
 const frame=(nowMs:number,tick:number,events:Feedback[])=>q.observe({epoch:7,tick,events},{nowMs,visibleLive:true});
 frame(100,60,[a]);
 frame(133,61,[a,b]);
 assert.equal(q.weight('bubble',61),paperHitWhiteMs(33));assert.equal(q.weight('crab',61),.72);
 frame(220,64,[a,b]);
 assert.equal(q.weight('bubble',64),0);assert.equal(q.weight('crab',64),paperHitWhiteMs(87));
 frame(253,66,[a,b]);assert.equal(q.weight('crab',66),0);
});
