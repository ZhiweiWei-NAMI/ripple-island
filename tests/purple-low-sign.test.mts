import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO,dist,walkable} from '../src/islands/world.ts';
import {WIND_SIGN} from '../src/islands/world-data/wind-sign.ts';
import {button,input,route} from './route-tools.ts';

await readyPhysics();
const id='purple-bell',a=ARCHIPELAGO[id],sign=a.sites.find(s=>s.kind==='sign')!;
test('Original two-seal berth: foot arrival, local read/release/re-enter and undisturbed route to the real bronze',()=>{
 const g=new CampaignGame('low'),q=()=>g.state.context,move=(x:number,z:number)=>{route(g,{x,z},.08);for(let i=0;i<6;i++)g.step(input());};
 try{
  assert.deepEqual(a.landmarks.find(l=>l.id===sign.id)?.at,{x:sign.x,z:sign.z});
  assert.ok(walkable(id,sign));assert.ok(g.load(JSON.parse(fs.readFileSync(new URL('./fixtures/earned-two-seal-purple-berth.json',import.meta.url),'utf8'))));
  g.start();assert.equal(q()?.id,'dock-in:'+id);assert.deepEqual(g.journey.visited,['morning-moss','moon-shell']);
  button(g,'interact');for(let i=0;i<50;i++)g.step(input());assert.equal(g.journey.island,id);assert.equal(g.journey.travel,'foot');
  const stable=()=>JSON.stringify([g.journey.flags,g.journey.keys,g.journey.puzzles,g.journey.crystals,g.journey.gathered]);
  const earned=stable();
  move(15.3,-77.14);assert.notEqual(q()?.id,sign.id);button(g,'interact');assert.equal(q()?.paper,undefined);
  move(17,-76.13);assert.equal(q()?.id,sign.id);assert.equal(q()?.paper,'ready');const h={...g.state.hero},rev=g.saveRevision;
  button(g,'interact');assert.equal(q()?.detail,WIND_SIGN.line);assert.equal(q()?.paper,'open');assert.ok(dist(g.state.hero,h)<.02);assert.equal(g.saveRevision,rev);
  move(18.07,-75.66);g.dismissTrailNotice();for(let i=0;i<65;i++)g.step(input());assert.equal(q()?.paper,'dismissed');
  button(g,'interact');assert.equal(q()?.paper,'open');button(g,'interact');assert.equal(q()?.paper,'dismissed');
  move(15.3,-77.14);assert.equal(q()?.paper,undefined);move(17,-76.13);assert.equal(q()?.paper,'ready');
  move(18.07,-75.66);assert.equal(q()?.detail,WIND_SIGN.line);assert.equal(q()?.paper,'auto');
  button(g,'interact');assert.equal(q()?.paper,'open');assert.equal(stable(),earned);
  route(g,a.sites.find(p=>p.id==='puzzle-1')!,.08);assert.equal(q()?.id,'puzzle-1');assert.equal(q()?.paper,undefined);assert.equal(stable(),earned);
 }finally{g.dispose();}
});
