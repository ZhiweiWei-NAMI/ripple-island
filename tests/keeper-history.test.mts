import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {OUTER,TRADES,NAMES,type OuterId} from '../src/game/campaign-types.ts';
import {keeperSpeech,keeperGlyphCount} from '../src/game/npc-dialogue.ts';
import {parseDiary} from '../src/game/save.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {input,button,goSite,route} from './route-tools.ts';
await readyPhysics();
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
const faces=[/我是阿壳/,/叫我青蛙/,/我是钟壳兽/,/叫我小狐狸/,/学修灯/];
const reunions=[null,/又来陪我/,/你回来得正好/,/我认得你的脚步/,/你回来啦/];
const itinerary=[...OUTER,OUTER[0]];
function approach(g:CampaignGame,id:OuterId){
  if(id!==g.journey.island){
    goSite(g,'dock');button(g,'interact');wait(g,34);assert.equal(g.journey.region,'sea');
    route(g,ARCHIPELAGO[id].dock.water,.27);button(g,'interact');wait(g,34);
    assert.equal(g.journey.region,'land');
  }
  goSite(g,'trade');assert.equal(g.state.context?.id,'trade');assert.equal(keeperSpeech(g.state),null);
}
function speak(g:CampaignGame){
  button(g,'interact');const l=keeperSpeech(g.state);assert.ok(l);
  assert.equal(l.page,0);assert.equal(keeperGlyphCount(l,g.state.tick),1);
  assert.ok(l.pages.length===2||l.pages.length===3);
  const log=structuredClone(g.journey.keeperTalk), step=g.journey.tradeStep;
  const pages:string[]=[];
  while(keeperSpeech(g.state)){
    assert.equal(l.page,pages.length);assert.ok(l.page<3);
    if(keeperGlyphCount(l,g.state.tick)<l.pages[l.page].glyphs.length)button(g,'interact');
    assert.equal(keeperGlyphCount(l,g.state.tick),l.pages[l.page].glyphs.length);
    const p=l.pages[l.page].text;assert.ok([...p].length<=32);pages.push(p);
    button(g,'interact');
  }
  assert.deepEqual(g.journey.keeperTalk,log);assert.equal(g.journey.tradeStep,step);
  assert.ok(g.messageUntil>=g.state.tick);
  return pages;
}
function imported(g:CampaignGame){const d=parseDiary(JSON.stringify(g.diary()));assert.ok(d);assert.ok(g.load(d));wait(g,3);}
const gnew=()=>{const g=new CampaignGame('low');g.start();return g;};
test('five first meetings with the right item settle now, not on a second conversation; six awards total',()=>{
  const g=gnew(),coin=g.journey.crystals;
  try{
    assert.deepEqual(g.journey.keeperTalk,{fromStart:true,spokenTo:[]});
    for(let i=0;i<itinerary.length;i++){
      const id=itinerary[i];approach(g,id);
      assert.deepEqual(g.journey.keeperTalk?.spokenTo,OUTER.slice(0,i));
      button(g,'interact');const l=keeperSpeech(g.state)!;
      assert.ok(l);assert.equal(l.page,0);assert.equal(keeperGlyphCount(l,g.state.tick),1);
      assert.equal(g.journey.tradeStep,i+1);assert.equal(g.message,'换到了「'+TRADES[i]+'」。');
      if(i<5)assert.match(l.pages[0].text,faces[i]);
      assert.ok(l.text.includes(TRADES[i]));assert.ok(i===0||l.text.includes(TRADES[i-1])||/泳圈|海螺|蜂糖|纸翼|眼罩/.test(l.text));
      // Import while the player has read only one glyph. The accepted world
      // action is already in the diary, but the UI and page position are not.
      imported(g);assert.equal(keeperSpeech(g.state),null);
      const r=speak(g);assert.notDeepEqual(r,l.pages.map(p=>p.text));
      assert.equal(g.journey.tradeStep,i+1);
      assert.equal(g.message,i===5?'五岛换物已完成。':'换物下一站：'+NAMES[itinerary[i+1]]+'。');
      assert.deepEqual(g.journey.flags.filter(f=>f.startsWith('trade:')),itinerary.slice(0,i+1).map((_,i)=>'trade:'+i));
      assert.equal(g.journey.crystals,coin);
    }
    for(const id of OUTER){approach(g,id);const chatter=speak(g);assert.deepEqual(speak(g),chatter);assert.equal(g.message,'五岛换物已完成。');}
    assert.deepEqual(g.journey.keeperTalk?.spokenTo,OUTER);assert.deepEqual(g.journey.owned.charm.filter(i=>i===5),[5]);
  }finally{g.dispose();}
});
test('four early arrivals: a real conversation, not landfall/standing/pausing, distinguishes two otherwise identical restored diaries',()=>{
  const g=gnew(),quiet=gnew(),spoke=gnew();
  try{
    for(const [i,id] of OUTER.entries()){
      if(i===0)continue;approach(g,id);assert.ok(g.journey.visited.includes(id));
      const before=g.diary();assert.ok(quiet.load(before));assert.ok(spoke.load(before));
      for(const branch of [quiet,spoke]){branch.pause(true);button(branch,'interact');branch.pause(false);wait(branch,3);}
      assert.deepEqual(quiet.journey.keeperTalk?.spokenTo,[]);assert.deepEqual(spoke.journey.keeperTalk?.spokenTo,[]);
      const first=speak(spoke);assert.match(first[0],faces[i]);assert.ok(first.join('').includes(TRADES[i-1]));
      assert.ok(first.join('').includes(NAMES[OUTER[i-1]])&&first.join('').includes(NAMES[OUTER[0]]));
      assert.equal(spoke.message,'换物下一站：晨苔岛。');
      while(quiet.state.tick<spoke.state.tick)quiet.step(input());
      const a=quiet.diary(),b=spoke.diary();assert.deepEqual(a.journey?.keeperTalk?.spokenTo,[]);
      assert.deepEqual(b.journey?.keeperTalk?.spokenTo,[id]);
      // Isolate that single authored field from all other serialized gameplay.
      const aa=structuredClone(a),bb=structuredClone(b);delete aa.journey!.keeperTalk;delete bb.journey!.keeperTalk;assert.deepEqual(aa,bb);
      imported(quiet);imported(spoke);
      const unseen=speak(quiet),again=speak(spoke);assert.deepEqual(unseen,first);assert.notEqual(again[0],first[0]);assert.match(again[0],reunions[i]!);
      assert.deepEqual(again.slice(1),first.slice(1));assert.equal(spoke.journey.tradeStep,0);assert.deepEqual(spoke.journey.flags,[]);
    }
  }finally{for(const x of [g,quiet,spoke])x.dispose();}
});
test('legacy v2 diary stays untracked until an accepted line; only that role is known on reload',()=>{
  // Genuine earned v2 book already in the baseline suite.
  const g=gnew(),old=JSON.parse(fs.readFileSync(new URL('./fixtures/wind-edge-real-replay.json',import.meta.url),'utf8')).book;
  try{
    assert.equal(old.journey.keeperTalk,undefined);assert.ok(g.load(old));assert.equal(g.diary().journey?.keeperTalk,undefined);
    for(const [i,id] of OUTER.entries()){
      if(!i)continue;approach(g,id);const before=g.diary();
      const intro=speak(g);assert.doesNotMatch(intro[0],faces[i]);assert.doesNotMatch(intro[0],reunions[i]!);
      assert.ok(intro.join('').includes(TRADES[i-1]));assert.deepEqual(g.journey.keeperTalk,{fromStart:false,spokenTo:OUTER.slice(1,i+1)});
      assert.equal(g.journey.tradeStep,0);assert.deepEqual(g.journey.flags,before.journey!.flags);
      imported(g);assert.match(speak(g)[0],reunions[i]!);
    }
  }finally{g.dispose();}
});
test('reject malformed new history without changing a running game; absent history is backward compatible',()=>{
  const g=gnew();try{
    const d=g.diary();const original=g.diary();
    for(const bad of [null,[],{},'yes',{fromStart:1,spokenTo:[]},{fromStart:true,spokenTo:'moon-shell'},
      {fromStart:false,spokenTo:['lighthouse-center']},{fromStart:true,spokenTo:['moon-shell']},
      {fromStart:true,spokenTo:['morning-moss','morning-moss']},{fromStart:false,spokenTo:[null]}]){
      const invalid={...d,journey:{...d.journey,keeperTalk:bad}};assert.equal(parseDiary(JSON.stringify(invalid)),null);
      assert.equal(g.load(invalid as typeof d),false);assert.deepEqual(g.diary(),original);
    }
    delete d.journey!.keeperTalk;assert.equal(parseDiary(JSON.stringify(d)),null);delete d.keeperLogVersion;const legacy=parseDiary(JSON.stringify(d));assert.ok(legacy);assert.ok(g.load(legacy));assert.equal(g.diary().journey?.keeperTalk,undefined);
  }finally{g.dispose();}
});

test('an unmarked older writer cannot leave a stale complete history; preserve previously heard roles only',()=>{
  const g=gnew();try{
    approach(g,OUTER[0]);speak(g);approach(g,OUTER[3]);const fromHere=g.diary();
    assert.equal(fromHere.keeperLogVersion,1);assert.deepEqual(fromHere.journey?.keeperTalk,{fromStart:true,spokenTo:[OUTER[0]]});
    assert.equal(g.load({...fromHere,keeperLogVersion:2} as typeof fromHere),false);
    // Legacy writers reconstruct the top level, carrying unknown journey keys
    // through untouched. An actual old-build round trip is also in the artifact QA.
    delete fromHere.keeperLogVersion;assert.ok(g.load(fromHere));wait(g,3);
    assert.deepEqual(g.journey.keeperTalk,{fromStart:false,spokenTo:[OUTER[0]]});
    const p=speak(g);assert.doesNotMatch(p[0],faces[3]);assert.doesNotMatch(p[0],reunions[3]!);
    imported(g);assert.match(speak(g)[0],reunions[3]!);
    assert.equal(g.journey.tradeStep,1);assert.deepEqual(g.journey.keeperTalk,{fromStart:false,spokenTo:[OUTER[0],OUTER[3]]});
  }finally{g.dispose();}
});
