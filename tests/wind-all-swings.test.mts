import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { RULE } from '../src/game/contract.ts';
import { button, input } from './route-tools.ts';
import { fixture, mount, replay } from './armor-019-play.ts';
import { readFileSync } from 'node:fs';
import { learnedAction } from '../src/presentation/learned-action.ts';
await readyPhysics();
const loop=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8'));
const wait=(g:CampaignGame,n:number)=>{for(let k=0;k<n;k++)g.step(input());};
test('three empty committed swings against live opponents release Wind once, not Ember, without extra roll or rejected J credit',()=>{
 const g=new CampaignGame('low');
 try{
  assert.ok(g.load(loop.wind.book));g.start();assert.equal(g.state.context?.id,'boss');button(g,'interact');
  const s=g.state,foe=s.boss!;assert.equal(foe.hp,170);
  for(let i=0;i<3;i++){
   const t=s.tick;
   // Aim away from the Boss while standing at the actual west entry.
   g.step(input({x:-1,edges:new Set(['attack']),heldAttack:true}));wait(g,26);
   const e=s.events.filter(x=>x.tick>t&&x.source==='hero'),sw=e.filter(x=>x.kind==='swing'),w=e.filter(x=>x.kind==='wind-release');
   assert.equal(sw.length,1);assert.equal(sw[0].normalCut,'flat');
   assert.ok(e.some(x=>x.kind==='whiff'&&x.bladeActionId===sw[0].bladeActionId));
   assert.ok(!e.some(x=>x.health||x.kind==='ember-mark'));assert.deepEqual([foe.hp,g.journey.ember],[170,0]);
   assert.equal(g.journey.windBeat,(i+1)%3);
   assert.equal(w.length,i===2?1:0);
   if(w[0]){const anticipation=e.find(x=>x.kind==='wind-start')!;assert.equal(w[0].tick-sw[0].tick,RULE.activeEnd+1);
    assert.equal(w[0].tick-anticipation.tick,1);assert.equal(w[0].originCutActionId,sw[0].bladeActionId);}
   if(i===0){
    const at=s.tick;g.step(input({x:-1,edges:new Set(['dodge']),heldDodge:true}));
    button(g,'attack');wait(g,RULE.dodge+5);
    assert.ok(s.events.some(x=>x.tick>at&&x.kind==='dodge'&&x.source==='hero'));assert.ok(!s.events.some(x=>x.tick>at&&x.kind==='swing'));
    assert.deepEqual([g.journey.windBeat,g.journey.ordinaryBeat],[1,0]);
   }
  }
 }finally{g.dispose();}
});
test('a real long J has one ordinary followed by one separate full heavy; later normal whiff counts but no heavy debit',()=>{
 const b=fixture('guard-019-field.json')['wind-practice-owned-plate-hit'],g=mount(b,'skirmish');
 try{
  assert.equal(g.journey.windBeat,0);button(g,'interact');
  const started=replay(g,b.legs);const ordinary=started.events.filter(e=>e.kind==='swing');
  assert.equal(ordinary.length,1);assert.ok(started.events.some(e=>e.kind==='hit'&&e.health?.owner==='paper-kite'&&e.bladeActionId===ordinary[0].bladeActionId));
  assert.equal(started.events.filter(e=>e.kind==='heavy-impact').length,1);assert.ok(started.events.some(e=>e.armorBreak?.cause==='heavy'));
  assert.deepEqual([g.journey.windBeat,g.journey.ordinaryBeat,g.journey.ember],[1,undefined,1]);
  const miss=replay(g,[[5,1,'J'],[8,25]]).events;assert.ok(miss.some(e=>e.kind==='swing')&&miss.some(e=>e.kind==='whiff'&&e.source==='hero'));
  assert.ok(!miss.some(e=>e.kind==='wind-release'||e.kind==='ember-mark'));
  assert.deepEqual([g.journey.windBeat,g.journey.ordinaryBeat,g.journey.ember],[2,1,1]);
 }finally{g.dispose();}
});
for(const [mode,hasHeavy,prefix] of [
 ['keys',false,'按 J'],['pad',false,'按 X'],['touch',false,'点「挥击」'],['touch',true,'点「攻 / 蓄」'],
] as const)test('Wind hint keeps '+prefix+' and covers both regions and whiffs',()=>{
 assert.equal(learnedAction('wind',mode,{skills:hasHeavy?['wind','break']:['wind']}),
  prefix+'：普通挥刀三次出风刃，野外和斗场空挥都算。');
});
