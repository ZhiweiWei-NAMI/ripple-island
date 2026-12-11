import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CampaignGame}from'../src/game/campaign.ts';import {readyPhysics}from'../src/game/physics.ts';
import {goSite,button,input,route}from'./route-tools.ts';import{siteOf,ARCHIPELAGO}from'../src/islands/world.ts';
import{
 keeperSpeech,closeKeeperSpeech,keeperGlyphCount,keeperStand,KEEPER_RECOVERY_TICKS,TALKERS,
 DIALOGUE_STATES,NPC_DIALOGUE_TREES,resolveDialogueState,resolveNpcDialogue,
 advanceKeeperSpeech,requestKeeperPage,
}from'../src/game/npc-dialogue.ts';
import{NAMES,OUTER,TRADES}from'../src/game/campaign-types.ts';
import{readPack}from'../src/presentation/pack-ledger.ts';
await readyPhysics();

test('no false speech on approach, rest, opening a menu or completing a save; returning to the first keeper does not pay twice',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'trade');assert.equal(keeperSpeech(g.state),null);button(g,'interact');
 const a=keeperSpeech(g.state);assert.equal(a?.name,'阿壳');assert.equal(a?.dialogueState,'first-meet');assert.match(a!.text,/半干的青蛙泳圈/);assert.equal(g.journey.tradeStep,1);const coin=g.journey.crystals,j=g.diary();assert.ok(!JSON.stringify(j).includes('我把线头'));
 closeKeeperSpeech(g.state);button(g,'interact');assert.equal(keeperSpeech(g.state)?.dialogueState,'missing-item');assert.match(keeperSpeech(g.state)!.text,/月贝岛/);assert.equal(g.journey.tradeStep,1);assert.equal(g.journey.crystals,coin);
 g.pause(true);assert.equal(keeperSpeech(g.state),null);g.pause(false);goSite(g,'rest');button(g,'interact');assert.equal(keeperSpeech(g.state),null);g.dispose();
});

test('each speaking site belongs to its own existing merchant; the lighthouse and night-watch bench are not a new paid trade',()=>{
 assert.deepEqual(Object.keys(TALKERS),[...OUTER]);assert.equal(siteOf('lighthouse-center','trade'),undefined);const g=new CampaignGame('low');g.start();
 for (const [i,id]of OUTER.entries()){
  if(i){goSite(g,'dock');button(g,'interact');for(let t=0;t<34;t++)g.step(input());route(g,ARCHIPELAGO[id].dock.water,.27);button(g,'interact');for(let t=0;t<34;t++)g.step(input());}
  const p=goSite(g,'trade');assert.equal(keeperSpeech(g.state),null);button(g,'interact');const l=keeperSpeech(g.state);assert.equal(l?.name,TALKERS[id].name);assert.equal(l?.asset,TALKERS[id].asset);assert.equal(l?.dialogueState,i===0?'first-meet':'trade-complete');assert.deepEqual(l?.site,{x:p.x,z:p.z});assert.equal(g.journey.tradeStep,i+1);
  goSite(g,'rest');button(g,'interact');assert.equal(keeperSpeech(g.state),null);
 }
 g.dispose();
});

test('Ake first paid E opens a true introduction, then same paper thanks; the bag and diary commit at the opening edge only',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  goSite(g,'trade');const s=g.state,tradeRows=()=>readPack(g.journey,g.tea).filter(r=>r.group==='换物').map(r=>[r.name,r.count]);
  assert.deepEqual(tradeRows(),[]);assert.equal(g.journey.tradeStep,0);
  button(g,'interact');const l=keeperSpeech(s);assert.ok(l);
  assert.equal(g.journey.tradeStep,1);assert.equal(g.message,'换到了「'+TRADES[0]+'」。');
  const paid=g.diary();assert.deepEqual(paid.journey?.flags.filter(f=>f.startsWith('trade:')),['trade:0']);
  assert.deepEqual(tradeRows(),[[TRADES[0],1]]);
  assert.deepEqual([l.page,l.dialogueState,l.emotion],[0,'first-meet','hello']);
  assert.match(l.pages[0].text,/^我是阿壳.*五岛印记/);assert.ok(!l.pages[0].text.includes(TRADES[0]));
  button(g,'interact');assert.equal(keeperSpeech(s),l);assert.equal(l.dialogueState,'first-meet');assert.equal(l.page,0);
  button(g,'interact');assert.equal(keeperSpeech(s),l);assert.deepEqual([l.page,l.dialogueState],[1,'trade-complete']);
  assert.match(l.pages[1].text,/多谢/);assert.ok(l.pages[1].text.includes(TRADES[0])&&l.pages[1].text.includes(NAMES['moon-shell']));
  assert.deepEqual(s.events.filter(e=>e.kind==='npc-talk').map(e=>e.variant),[0,1]);
  assert.deepEqual(g.diary().journey,paid.journey);assert.deepEqual(tradeRows(),[[TRADES[0],1]]);
  // Cold-read the actual opening-edge save, without requiring the thanks page to have been read.
  assert.ok(g.load(JSON.parse(JSON.stringify(paid))));assert.equal(keeperSpeech(s),null);
  goSite(g,'trade');button(g,'interact');assert.equal(keeperSpeech(s)?.dialogueState,'missing-item');
  assert.deepEqual(tradeRows(),[[TRADES[0],1]]);assert.deepEqual(g.diary().journey,paid.journey);
 }finally{g.dispose();}
});

test('legacy unknown Ake visit still pays its lawful first float but never invents an introduction phase',()=>{
 const g=new CampaignGame('low');g.start();
 try{
  const old=JSON.parse(fs.readFileSync(new URL('./fixtures/wind-edge-real-replay.json',import.meta.url),'utf8')).book;
  assert.ok(g.load(old));assert.equal(g.journey.keeperTalk,undefined);assert.equal(g.journey.tradeStep,0);
  goSite(g,'dock');button(g,'interact');for(let t=0;t<34;t++)g.step(input());assert.equal(g.journey.region,'sea');
  route(g,ARCHIPELAGO['morning-moss'].dock.water,.27);button(g,'interact');for(let t=0;t<34;t++)g.step(input());
  assert.equal(g.journey.island,'morning-moss');assert.equal(g.journey.region,'land');goSite(g,'trade');
  button(g,'interact');const l=keeperSpeech(g.state);assert.ok(l);assert.deepEqual([l.dialogueState,l.emotion],['trade-complete','thanks']);
  assert.equal(g.journey.tradeStep,1);assert.deepEqual(g.journey.keeperTalk,{fromStart:false,spokenTo:['morning-moss']});
  assert.equal(readPack(g.journey,g.tea).filter(r=>r.key==='trade:0').length,1);
 }finally{g.dispose();}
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

test('T-UIB-003: five island traders × four dialogue states have 2–3 non-empty distinct pages with unique character voices',()=>{
 assert.deepEqual(Object.keys(NPC_DIALOGUE_TREES),[...OUTER]);
 assert.deepEqual([...DIALOGUE_STATES],['first-meet','missing-item','trade-complete','after-trade']);

 const ownerByLine=new Map<string,string>();
 for(const id of OUTER){
  const tree=NPC_DIALOGUE_TREES[id];
  assert.equal(tree.island,id);
  assert.equal(tree.speaker,TALKERS[id].name);
  assert.ok(tree.persona.trim().length>=8);

  const stateScripts=new Set<string>();
  for(const state of DIALOGUE_STATES){
   const pages=tree.states[state];
   assert.ok(pages.length>=2&&pages.length<=3,`${id}/${state} must have 2–3 pages`);
   assert.equal(new Set(pages).size,pages.length,`${id}/${state} must not duplicate pages`);
   for(const p of pages){
    assert.ok(p.trim().length>0,`${id}/${state} has empty page`);
    assert.equal(p,p.trim(),`${id}/${state} has stray whitespace`);
    assert.match(p,/[。？！]$/u,`${id}/${state} must end with natural sentence punctuation`);
    assert.ok([...p].length<=32,`${id}/${state} page exceeds bubble width: ${p}`);
    const priorOwner=ownerByLine.get(p);
    assert.ok(!priorOwner||priorOwner===id,`line duplicated across NPCs (${priorOwner} vs ${id}): ${p}`);
    ownerByLine.set(p,id);
   }
   stateScripts.add(pages.join(' '));
  }
  assert.equal(stateScripts.size,4,`${id} must have 4 distinct state scripts`);
 }

 // 阿壳 step-6 eyemask return final thanks must be distinct and name both eyemask & final charm.
 const finalThanks=NPC_DIALOGUE_TREES['morning-moss'].finalThanks!;
 assert.ok(finalThanks&&finalThanks.length>=2&&finalThanks.length<=3);
 assert.notDeepEqual(finalThanks,NPC_DIALOGUE_TREES['morning-moss'].states['trade-complete']);
 const finalJoined=finalThanks.join(' ');
 assert.ok(finalJoined.includes(TRADES[4])&&finalJoined.includes(TRADES[5]));
 for(const p of finalThanks){
  assert.ok(p.trim().length>0&&p===p.trim()&&[...p].length<=32);
  assert.match(p,/[。？！]$/u);
 }
});

test('T-UIB-003: state-tree resolution covers positive transitions and negative edge cases for all 5 NPCs',()=>{
 // Positive transitions across all 5 NPCs: first-meet -> missing-item -> trade-complete -> after-trade.
 for(const [idx,id] of OUTER.entries()){
  const first=resolveNpcDialogue(id,null,0,'first');
  assert.equal(first.state,'first-meet');
  assert.equal(first.emotion,'hello');
  assert.ok(first.pages.length>=2&&first.pages.length<=3);

  const missingStep=idx===0?1:idx-1;
  const missing=resolveNpcDialogue(id,null,missingStep,'repeat');
  assert.equal(missing.state,'missing-item');
  assert.equal(missing.emotion,id==='morning-moss'?'chat':'request');
  assert.ok(missing.pages.length>=2&&missing.pages.length<=3);
  assert.notEqual(missing.pages[0],first.pages[0]);

  const givenItem=TRADES[idx];
  const trade=resolveNpcDialogue(id,givenItem,idx+1,'repeat');
  assert.equal(trade.state,'trade-complete');
  assert.equal(trade.emotion,'thanks');
  assert.ok(trade.pages.length>=2&&trade.pages.length<=3);
  assert.ok(trade.pages.join(' ').includes(givenItem));

  const after=resolveNpcDialogue(id,null,TRADES.length,'repeat');
  assert.equal(after.state,'after-trade');
  assert.equal(after.emotion,'chat');
  assert.ok(after.pages.length>=2&&after.pages.length<=3);
  assert.notDeepEqual(after.pages,trade.pages);
 }

 // 阿壳 midway reminders (steps 1..4) point to the exact next island in the chain.
 const nextIslands=['moon-shell','purple-bell','red-maple','wind-lantern'] as const;
 for(let step=1;step<=4;step++){
  const mid=resolveNpcDialogue('morning-moss',null,step,'repeat');
  assert.equal(mid.state,'missing-item');
  assert.equal(mid.emotion,'chat');
  assert.ok(mid.pages.join(' ').includes(NAMES[nextIslands[step-1]]));
 }

 // 阿壳 step-6 final thanks.
 const finale=resolveNpcDialogue('morning-moss',TRADES[5],TRADES.length,'repeat');
 assert.equal(finale.state,'trade-complete');
 assert.equal(finale.emotion,'thanks');
 assert.ok(finale.pages.join(' ').includes(TRADES[4])&&finale.pages.join(' ').includes(TRADES[5]));

 // Negative cases:
 // 1. Unknown legacy contact must never fabricate a first-meet state.
 for(const id of OUTER){
  assert.equal(resolveDialogueState(id,null,0,'unknown'),'missing-item');
  const legacy=resolveNpcDialogue(id,null,0,'unknown');
  assert.equal(legacy.state,'missing-item');
  assert.equal(legacy.emotion,'request');
  assert.ok(legacy.pages.length>=2&&legacy.pages.length<=3);
 }

 // 2. Out-of-order early visits (step < idx - 1) stay in first-meet / missing-item and append a detour page (3 pages).
 for(const id of ['purple-bell','red-maple','wind-lantern'] as const){
  const earlyFirst=resolveNpcDialogue(id,null,0,'first');
  const earlyRepeat=resolveNpcDialogue(id,null,0,'repeat');
  assert.equal(earlyFirst.state,'first-meet');
  assert.equal(earlyRepeat.state,'missing-item');
  assert.equal(earlyFirst.pages.length,3);
  assert.equal(earlyRepeat.pages.length,3);
  assert.ok(earlyFirst.pages[2]!.includes(NAMES['morning-moss']));
  assert.deepEqual(earlyRepeat.pages.slice(1),earlyFirst.pages.slice(1));
 }

 // 3. Paging & closing guardrails when no active dialogue is open.
 const g=new CampaignGame('low');g.start();
 assert.equal(keeperSpeech(g.state),null);
 assert.equal(advanceKeeperSpeech(g.state),null);
 assert.equal(requestKeeperPage(g.state),false);
 g.dispose();
});
