import test from 'node:test';import assert from 'node:assert/strict';
import {CampaignGame}from'../src/game/campaign.ts';import {readyPhysics}from'../src/game/physics.ts';
import {goSite,button,input,route}from'./route-tools.ts';import{siteOf,ARCHIPELAGO}from'../src/islands/world.ts';
import{keeperSpeech,closeKeeperSpeech,TALKERS}from'../src/game/npc-dialogue.ts';import{OUTER}from'../src/game/campaign-types.ts';
await readyPhysics();
test('no false speech on approach, rest, opening a menu or completing a save; returning to the first keeper does not pay twice',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'trade');assert.equal(keeperSpeech(g.state),null);button(g,'interact');
 const a=keeperSpeech(g.state);assert.equal(a?.name,'阿壳');assert.match(a!.text,/半干的青蛙泳圈/);assert.equal(g.journey.tradeStep,1);const coin=g.journey.crystals,j=g.diary();assert.ok(!JSON.stringify(j).includes('我把线头'));
 closeKeeperSpeech(g.state);button(g,'interact');assert.match(keeperSpeech(g.state)!.text,/月贝岛/);assert.equal(g.journey.tradeStep,1);assert.equal(g.journey.crystals,coin);
 g.pause(true);assert.equal(keeperSpeech(g.state),null);g.pause(false);goSite(g,'rest');button(g,'interact');assert.equal(keeperSpeech(g.state),null);g.dispose();
});
test('each speaking site belongs to its own existing merchant; the lighthouse and night-watch bench are not a new paid trade',()=>{
 assert.deepEqual(Object.keys(TALKERS),[...OUTER]);assert.equal(siteOf('lighthouse-center','trade'),undefined);const g=new CampaignGame('low');g.start();
 for (const [i,id]of OUTER.entries()){
  if(i){goSite(g,'dock');button(g,'interact');for(let t=0;t<34;t++)g.step(input());route(g,ARCHIPELAGO[id].dock.water,.27);button(g,'interact');for(let t=0;t<34;t++)g.step(input());}
  const p=goSite(g,'trade');assert.equal(keeperSpeech(g.state),null);button(g,'interact');const l=keeperSpeech(g.state);assert.equal(l?.name,TALKERS[id].name);assert.equal(l?.asset,TALKERS[id].asset);assert.deepEqual(l?.site,{x:p.x,z:p.z});assert.equal(g.journey.tradeStep,i+1);
  goSite(g,'rest');assert.equal(keeperSpeech(g.state),null);
 }
 g.dispose();
});
