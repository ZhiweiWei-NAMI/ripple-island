import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';import {readyPhysics} from '../src/game/physics.ts';import {input} from './route-tools.ts';
await readyPhysics();
// Raw west-door saves earned by walking with two seals, no open wall, real A027.
// Inputs below are regression witnesses, not angles used anywhere in the game.
function strike(save:string,angle:number){
 const g=new CampaignGame('low'),v=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-purple-'+save+'-fork.json',import.meta.url),'utf8'));
 try{assert.ok(g.load(v));g.start();const h=g.state.hero,j=g.journey;
  for(let i=0;i<15;i++)g.step(input());assert.equal(j.keys.length,2);assert.equal(j.equipment.weapon,3);
  const context=g.state.context?.id??null,head=g.state.events.at(-1)?.id??0,a=angle*Math.PI/180;
  g.step(input({x:.8*Math.sin(a),z:.8*Math.cos(a),edges:new Set(['attack'])}));const act=h.actionId;
  for(let i=0;i<22;i++)g.step(input());
  const events=g.state.events.filter(q=>q.id>head&&q.bladeActionId===act),out=events.filter(q=>q.kind==='chime-strike'||q.kind==='whiff');
  assert.equal(events.filter(q=>q.kind==='swing').length,1);assert.equal(out.length,1);assert.equal(j.crystals,54);assert.ok(!j.flags.includes('purple-wall-open'));
  return {context,e:out[0]};
 }finally{g.dispose();}
}
test('Both the visible tuning-fork edge and an in-between-frame metal crossing ring; a verified full-stroke gap does not',()=>{
 for(const angle of [210.24,210.95,212.20,212.55,213.05,214.98]){
  const {context,e}=strike('close',angle);assert.equal(context,'puzzle-3');assert.equal(e.targetId,'puzzle-1');assert.equal(e.kind,'chime-strike');assert.ok(e.bladeContactAge!>7&&e.bladeContactAge!<8);assert.equal(e.normalCut,'rising');
 }
 const miss=strike('close',215.30);assert.equal(miss.context,'puzzle-3');assert.equal(miss.e.kind,'whiff');
});
test('Same initial subpose crosses two real copper bodies: only the nearer physical one rings, without any E hint',()=>{
 const {e,context}=strike('overlap',241);assert.equal(context,null);assert.equal(e.kind,'chime-strike');assert.equal(e.targetId,'puzzle-3');assert.equal(e.bladeContactAge,6);
});
test('A farther cast met earlier in one tick wins over the physically nearer second cast',()=>{
 // Same earned no-E station. Directly intersecting the submitted fork and
 // shell facets finds middle near 10.6813, then the nearer high near 10.7900.
 const {e,context}=strike('overlap',162);assert.equal(context,null);assert.equal(e.targetId,'puzzle-2');assert.ok(e.bladeContactAge!>10.67&&e.bladeContactAge!<10.70);
});
