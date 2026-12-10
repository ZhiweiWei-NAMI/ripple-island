import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {keeperSpeech} from '../src/game/npc-dialogue.ts';
import {ARCHIPELAGO,dist,siteOf} from '../src/islands/world.ts';
import {WalkNotes,objective,pendingTrade,selectedSide} from '../src/presentation/quest.ts';
import {spaceFor,chartPath,guideBeads,prepareGuide} from '../src/presentation/quest-path.ts';
import {button,input,goSite,route} from './route-tools.ts';
const books=JSON.parse(readFileSync(new URL('./fixtures/earned-trade-return.json',import.meta.url),'utf8'));
await readyPhysics();
test('an earned eyemask has a selectable Wind → sea → Moss delivery; following it never pays the recipient',()=>{
 const g=new CampaignGame('low'),s=g.state,notes=new WalkNotes();g.start();
 const wait=(n:number)=>{while(n--)g.step(input())};
 try{
  assert.ok(g.load(books.beforeApprentice.diary));wait(5);const j=g.journey;
  const actual=(kind:'main'|'trade'='trade')=>(notes.observe(s),objective(s,'touch',notes,kind)!);
  assert.equal(s.context?.id,'trade');assert.equal(j.tradeStep,4);assert.equal(pendingTrade(j)?.island,'wind-lantern');assert.equal(actual().id,'trade:4:give:wind-lantern');
  button(g,'interact');assert.ok(keeperSpeech(s)?.text.includes('海风午睡眼罩'));
  while(keeperSpeech(s))button(g,'interact');wait(9);
  assert.equal(pendingTrade(j)?.item,'海风午睡眼罩');assert.equal(actual().id,'trade:5:leave:wind-lantern');assert.equal(actual().target,siteOf('wind-lantern','dock'));
  const flags=[...j.flags],cash=j.crystals,owned=structuredClone(j.owned);
  const leg=(id:string)=>{
   const q=actual();assert.equal(q.id,id);const e=spaceFor(s,q);assert.ok(e);
   const d=j.region==='sea'?1.2:.69,path=chartPath(s.hero,q.target!,q.reach!*.84,e);
   const l=guideBeads(prepareGuide(path,e,d),s.hero,d,18,e);assert.ok(l.length>=2);
  };
  leg('trade:5:leave:wind-lantern');goSite(g,'dock');button(g,'interact');wait(24);
  leg('trade:5:sail:morning-moss');assert.equal(actual().target,ARCHIPELAGO['morning-moss'].dock.water);
  route(g,ARCHIPELAGO['morning-moss'].dock.water,.36);wait(3);assert.equal(s.context?.id,'dock-in:morning-moss');
  button(g,'interact');wait(25);assert.equal(j.island,'morning-moss');assert.equal(selectedSide('trade','wind-lantern',j,j),'trade');assert.equal(selectedSide('secret','wind-lantern',j,j),'main');
  leg('trade:5:give:morning-moss');assert.ok(dist(s.hero,ARCHIPELAGO['morning-moss'].dock.land)<.1);assert.notEqual(actual().id,actual('main').id);
  goSite(g,'trade');assert.deepEqual(j.flags,flags);assert.deepEqual(j.owned,owned);assert.equal(j.crystals,cash);assert.equal(j.tradeStep,5);
  button(g,'interact');assert.equal(j.tradeStep,6);assert.equal(pendingTrade(j),null);assert.equal(selectedSide('trade','wind-lantern',j,j),'main');assert.equal(actual().id,actual('main').id);assert.deepEqual(j.owned.charm.filter(k=>k===5),[5]);
 } finally {g.dispose();}
});
test('a fresh load does not inherit tracking and five genuine seals do not route the eyemask to the lighthouse',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  const previous=g.journey;assert.equal(pendingTrade(previous),null);assert.ok(g.load(books.fiveSealsAtSea.diary));
  const j=g.journey,notes=new WalkNotes(),main=objective(g.state,'keys',notes,'main'),trade=objective(g.state,'keys',notes,'trade');
  assert.equal(selectedSide('trade','wind-lantern',previous,j),'main');assert.equal(selectedSide('main','wind-lantern',j,j),'main');assert.equal(selectedSide('trade','wind-lantern',j,j),'trade');
  assert.equal(main?.id,'sail:lighthouse-center');assert.equal(trade?.id,'trade:5:sail:morning-moss');assert.equal(trade?.target,ARCHIPELAGO['morning-moss'].dock.water);assert.equal(j.tradeStep,5);
 } finally {g.dispose();}
});
