import test from 'node:test';import assert from 'node:assert/strict';
import {CampaignGame}from'../src/game/campaign.ts';import {readyPhysics}from'../src/game/physics.ts';
import {goSite,button,input,route}from'./route-tools.ts';import{siteOf,ARCHIPELAGO}from'../src/islands/world.ts';
import{keeperSpeech,closeKeeperSpeech,keeperGlyphCount,keeperStand,KEEPER_RECOVERY_TICKS,TALKERS}from'../src/game/npc-dialogue.ts';import{OUTER}from'../src/game/campaign-types.ts';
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
  goSite(g,'rest');button(g,'interact');assert.equal(keeperSpeech(g.state),null);
 }
 g.dispose();
});

test('one physical E opens a typed NPC page, intermediate E edges only finish/show pages, a held attack cannot survive the lock',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'trade');const s=g.state,book=g.diary();
 const frame=(acts:string[]=[],heldAttack=false)=>({...input(),edges:new Set(acts as ('attack'|'interact')[]),heldAttack});
 g.step(frame(['interact','attack'],true));let l=keeperSpeech(s)!;assert.ok(l&&l.pages.length===2);
 assert.equal(s.hero.phase,"idle");assert.equal(keeperGlyphCount(l,s.tick),1);assert.equal(g.journey.tradeStep,1);
 assert.deepEqual(s.events.filter(e=>e.kind==='npc-talk').map(e=>e.variant),[0]);assert.equal(s.events.filter(e=>e.kind==='swing').length,0);
 const c=g.journey.crystals;g.step(frame(['interact'],true));assert.equal(l.page,0);assert.equal(keeperGlyphCount(l,s.tick),l.pages[0].glyphs.length);
 g.step(frame(['interact','attack'],true));assert.equal(l.page,1);assert.equal(keeperGlyphCount(l,s.tick),1);
 assert.deepEqual(s.events.filter(e=>e.kind==='npc-talk').map(e=>e.variant),[0,1]);assert.equal(g.journey.tradeStep,1);assert.equal(g.journey.crystals,c);
 g.step(frame(['interact'],true));g.step(frame(['interact'],true));assert.equal(keeperSpeech(s),null);
 const at=s.tick,k=KEEPER_RECOVERY_TICKS;
 for(let i=0;i<k+6;i++)g.step(frame([],true));
 assert.equal(s.events.filter(e=>e.tick>=at&&e.kind==='swing').length,0,"held attack needs release");
 g.step(frame());g.step(frame(['attack'],true));assert.equal(s.events.filter(e=>e.tick>=at&&e.kind==='swing').length,1);
 assert.ok(!JSON.stringify(g.diary()).includes(l.text));
 assert.ok(g.load(book));assert.equal(keeperSpeech(g.state),null);
 g.dispose();
});
test('expiring speech is distance to the living paper NPC, and a blocked counter segment cannot exchange',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'trade');const p=siteOf('morning-moss','trade')!,s=g.state;
 route(g,{x:p.x+.625,z:p.z-.70},.025);
 assert.ok(Math.hypot(s.hero.x-p.x,s.hero.z-p.z)<p.reach);assert.notEqual(s.context?.id,'trade');
 button(g,'interact');assert.equal(keeperSpeech(s),null);assert.equal(g.journey.tradeStep,0);
 goSite(g,'trade');button(g,'interact');assert.equal(g.journey.tradeStep,1);
 const n=keeperStand('morning-moss',p);
 route(g,{x:p.x,z:p.z+1.8},.055);assert.ok(Math.hypot(s.hero.x-n.x,s.hero.z-n.z)<3.2);
 assert.notEqual(s.context?.id,'trade');assert.ok(keeperSpeech(s),"must not close on leaving the E range");
 route(g,{x:p.x,z:p.z+3.1},.055);assert.ok(Math.hypot(s.hero.x-n.x,s.hero.z-n.z)>3.2);
 assert.equal(keeperSpeech(s),null);g.dispose();
});
