import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CampaignGame}from'../src/game/campaign.ts';import {readyPhysics}from'../src/game/physics.ts';
import {goSite,button,input,route}from'./route-tools.ts';import{siteOf,ARCHIPELAGO}from'../src/islands/world.ts';
import{keeperSpeech,closeKeeperSpeech,cancelKeeperReading,keeperGlyphCount,keeperStand,KEEPER_MAX_DISTANCE,KEEPER_RECOVERY_TICKS,TALKERS}from'../src/game/npc-dialogue.ts';import{OUTER}from'../src/game/campaign-types.ts';
import{StallKeepers}from'../src/actors/stallKeepers.ts';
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
test('expiring speech is distance to the living paper NPC (>3.5m), stays open <=3.0m and <=3.5m, and a blocked counter segment cannot exchange',()=>{
 assert.equal(KEEPER_MAX_DISTANCE,3.5);
 const g=new CampaignGame('low');g.start();goSite(g,'trade');const p=siteOf('morning-moss','trade')!,s=g.state;
 route(g,{x:p.x+.625,z:p.z-.70},.025);
 assert.ok(Math.hypot(s.hero.x-p.x,s.hero.z-p.z)<p.reach);assert.notEqual(s.context?.id,'trade');
 button(g,'interact');assert.equal(keeperSpeech(s),null);assert.equal(g.journey.tradeStep,0);
 goSite(g,'trade');button(g,'interact');assert.equal(g.journey.tradeStep,1);
 const n=keeperStand('morning-moss',p);
 // Negative case: staying within 3.0m must not dismiss dialogue even after leaving E prompt reach.
 route(g,{x:p.x,z:p.z+2.3},.055);
 const dWithin3=Math.hypot(s.hero.x-n.x,s.hero.z-n.z);
 assert.ok(dWithin3>2.5&&dWithin3<=3.0,`expected <=3.0m, got ${dWithin3}`);
 assert.notEqual(s.context?.id,'trade');assert.ok(keeperSpeech(s),"must not close within 3.0m");
 // Alignment check: between old 3.2m and unified 3.5m must still remain open.
 route(g,{x:p.x,z:p.z+2.65},.055);
 const dMid=Math.hypot(s.hero.x-n.x,s.hero.z-n.z);
 assert.ok(dMid>3.2&&dMid<=KEEPER_MAX_DISTANCE,`expected in (3.2, 3.5], got ${dMid}`);
 assert.ok(keeperSpeech(s),"must stay open until >3.5m");
 // Positive case: walking beyond 3.5m dismisses dialogue.
 route(g,{x:p.x,z:p.z+3.1},.055);
 const dFar=Math.hypot(s.hero.x-n.x,s.hero.z-n.z);
 assert.ok(dFar>KEEPER_MAX_DISTANCE,`expected >3.5m, got ${dFar}`);
 assert.equal(keeperSpeech(s),null);g.dispose();
});

test('T-UIB-004: no countdown auto-dismiss, cancel dismisses, 120ms post-close fresh attack guard, smooth NPC facing & reduced-motion CSS',()=>{
 const g=new CampaignGame('low'),keepers=new StallKeepers();
 try{
  g.start();goSite(g,'trade');const s=g.state;
  const frame=(acts:string[]=[],heldAttack=false)=>({...input(),edges:new Set(acts as ('attack'|'guard'|'dodge'|'interact')[]),heldAttack});
  // Positive: open dialogue has no `until` countdown field and survives 1000+ idle ticks.
  button(g,'interact');const l=keeperSpeech(s)!;assert.ok(l);
  assert.equal('until' in l,false,'countdown `until` field must be removed');
  assert.equal(l.emotion,'thanks');
  // Positive: NPC entity smoothly turns toward hero while talking.
  keepers.update(g.state);
  const startErr=Math.abs((keepers.group.children[0].userData.motion as {yawError:number}).yawError);
  for(let i=0;i<20;i++){g.step(input());keepers.update(g.state);}
  const endErr=Math.abs((keepers.group.children[0].userData.motion as {yawError:number}).yawError);
  assert.ok(endErr<startErr&&endErr<0.15,`expected NPC smooth turn toward hero, startErr=${startErr}, endErr=${endErr}`);
  // Positive: long idle (>1000 ticks) never auto-dismisses; combat inputs stay locked during dialogue.
  for(let i=0;i<1000;i++)g.step(input());
  assert.equal(keeperSpeech(s),l,'dialogue must not auto-dismiss after long idle');
  g.step(frame(['attack','guard','dodge'],true));
  assert.equal(s.events.filter(e=>e.kind==='swing').length,0,'combat attack locked during dialogue');
  assert.equal(s.hero.phase,'idle');
  // Positive: cancel key dismisses dialogue immediately without pausing.
  assert.equal(cancelKeeperReading(s),true);
  assert.equal(keeperSpeech(s),null);
  assert.equal(s.paused,false);
  // Negative: fresh attack taps inside the 120ms (KEEPER_RECOVERY_TICKS) cooldown must NOT swing.
  const closeTick=s.tick;
  assert.ok(KEEPER_RECOVERY_TICKS>=Math.ceil(0.12*60));
  for(let i=0;i<KEEPER_RECOVERY_TICKS;i++){
   g.step(frame(['attack'],false));
  }
  assert.equal(s.events.filter(e=>e.tick>=closeTick&&e.kind==='swing').length,0,'fresh attack inside 120ms guard must not trigger swing');
  // Recovery: once 120ms cooldown elapses, a fresh attack tap works normally.
  g.step(frame(['attack'],false));
  assert.equal(s.events.filter(e=>e.tick>=closeTick&&e.kind==='swing').length,1,'attack resumes after 120ms guard');
  // Gentle scale-down dismiss animation & prefers-reduced-motion compatibility in CSS.
  const css=fs.readFileSync(new URL('../src/presentation/npc-bubble.css',import.meta.url),'utf8');
  assert.match(css,/\[data-phase=leaving\]\s+\.ri-npc-card[\s\S]*scale:\s*\.82/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{[^}]*\[data-phase=leaving\]/);
 }finally{keepers.dispose();g.dispose();}
});
