import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import type {Cmd} from '../src/game/simulation.ts';
import {readFlair, type Label} from '../src/presentation/combat-receipts-model.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();
const tape=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8')).two;

test('Moon: one real J produces two distinct, correctly owned damage labels on the same tick',t=>{
 const game=new CampaignGame('low');
 try {
  assert.ok(game.load(tape.book));game.start();assert.equal(game.state.context?.id,'skirmish');
  button(game,'interact');const s=game.state;
  assert.equal(game.journey.region,'arena');
  assert.deepEqual([s.boss,...(s.adds??[])].map(b=>b?.id),['bubble-shell','scissor-crab']);
  const hits:{event:number;tick:number;attack:number|undefined;owner:string;before:number;after:number;label:Label}[]=[];
  const seen=new Set<number>();let index=0,heldJ=false,heldK=false,swings=0;
  for(let t=1;t<=tape.length;t++){
   if(tape.inputChanges[index+1]?.[0]===t)index++;
   const [,x,z,j,k]=tape.inputChanges[index],m=Math.max(1,Math.hypot(x,z)),edges=new Set<Cmd>();
   if(j&&!heldJ)edges.add('attack');if(k&&!heldK)edges.add('dodge');
   heldJ=!!j;heldK=!!k;game.step(input({x:x/m,z:z/m,heldAttack:heldJ,heldDodge:heldK,edges}));
   for(const e of s.events){
    if(e.epoch!==s.epoch||e.tick!==s.tick||seen.has(e.id))continue;
    seen.add(e.id);
    if(e.source==='hero'&&e.kind==='swing')swings++;
    if(e.source!=='hero'||e.target!=='boss'||!e.health)continue;
    const label=readFlair(e,s);assert.ok(label,'a settled debit must resolve to a presentation label');
    assert.equal(e.targetId,e.health.owner);
    hits.push({event:e.id,tick:e.tick,attack:e.bladeActionId,owner:e.health.owner,before:e.health.before,after:e.health.after,label});
   }
  }
  t.diagnostic(JSON.stringify(hits));
  assert.equal(swings,1);assert.equal(hits.length,2);
  assert.notEqual(hits[0].event,hits[1].event);assert.equal(hits[0].tick,hits[1].tick);
  assert.notEqual(hits[0].attack,undefined);assert.equal(hits[0].attack,hits[1].attack);
  assert.deepEqual(hits.map(h=>[h.owner,h.before,h.after,h.label.who,h.label.text,h.label.desc]),[
   ['bubble-shell',28,15,'bubble-shell','−13','目标受到伤害13'],
   ['scissor-crab',25,16,'scissor-crab','−9','目标受到伤害9'],
  ]);
 }finally{game.dispose();}
});
