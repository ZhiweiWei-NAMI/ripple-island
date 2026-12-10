import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readyPhysics} from '../src/game/physics.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {input,button} from './route-tools.ts';

// Both diaries were exported in the real world, at the same lamp, by walking
// from an earned five-island route. The five-seal diary has not yet calibrated.
await readyPhysics();
const saves=JSON.parse(readFileSync(new URL('./fixtures/wind-vane-earned.json',import.meta.url),'utf8'));
function open(seals:4|5){
 const g=new CampaignGame('low');assert.ok(g.load(saves[seals]));g.start();g.step(input());return g;
}
test('four seals: the physical vane offers no action, and E cannot spend the lock or change the save',()=>{
 const g=open(4);try{
   const before=g.diary(),r=g.saveRevision,notice=g.message;
   assert.equal(g.journey.room,'逆风走廊');assert.equal(g.state.context,null);
   button(g,'interact');assert.deepEqual(g.journey.flags,before.journey!.flags);
   assert.equal(g.journey.puzzles['wind-lantern'],undefined);assert.equal(g.journey.keys.length,4);
   assert.equal(g.saveRevision,r);assert.equal(g.message,notice);assert.equal(g.journey.ending,'unlit');
   assert.ok(!g.state.events.some(e=>e.kind==='chest-rope'||e.kind==='ending'));
 }finally{g.dispose()}
});
test('five seals: one real action opens the original clasp only; the persistent vane cannot repay, re-trigger, or light the tower',()=>{
 const g=open(5),reload=new CampaignGame('low');try{
   assert.equal(g.state.context?.id,'puzzle');assert.equal(g.state.context?.label,'校正风灯');
   const j=g.journey,prior=[...j.flags],crystals=j.crystals;
   button(g,'interact');assert.deepEqual(j.flags,[...prior,'puzzle:wind-lantern']);
   assert.equal(j.puzzles['wind-lantern'],1);assert.equal(j.crystals,crystals);assert.equal(g.state.context,null);
   button(g,'interact');const snap=g.diary();
   assert.equal(g.state.events.filter(e=>e.kind==='chest-rope'&&e.sourceId==='puzzle:wind-lantern'&&e.targetId==='chest:wind-lantern').length,1);
   assert.ok(!g.state.events.some(e=>e.kind==='ending'));assert.equal(j.ending,'unlit');
   assert.ok(reload.load(snap));reload.start();reload.step(input());
   assert.equal(reload.journey.puzzles['wind-lantern'],1);assert.equal(reload.journey.crystals,crystals);
   assert.equal(reload.journey.ending,'unlit');assert.equal(reload.state.context,null);
   assert.ok(!reload.state.events.some(e=>e.kind==='chest-rope'||e.kind==='ending'));
 }finally{g.dispose();reload.dispose()}
});
