import test from 'node:test';
import assert from 'node:assert/strict';
import {freshJourney, NAMES, OUTER, TRADES} from '../src/game/campaign-types.ts';
import {exchange} from '../src/game/progression.ts';
import {keeperStory} from '../src/game/keeper-stories.ts';

const itinerary = [...OUTER,OUTER[0]];
const needs = ['','阿壳','青蛙','钟壳兽','小狐狸'];
test('every real stall × unmodified trade step yields 2–3 authored pages, correct predecessor and actual next stop',()=>{
  const progress=freshJourney(), handoffs:string[]=[], completed=new Set<string>(), missing=new Set<string>();
  let pageMax=0, observed=0;
  for(let tier=0;tier<=TRADES.length;tier++){
    for(const [idx,id] of OUTER.entries()){
      // Branch by cloning the real earned progression; do not write fake trade flags.
      const branch=structuredClone(progress), item=exchange(branch,id), afterExchange=structuredClone(branch);
      const lines=keeperStory(id,item,branch.tradeStep,'unknown'), line=lines.join(' ');
      assert.deepEqual(branch,afterExchange);
      assert.ok(lines.length===2||lines.length===3);
      assert.equal(new Set(lines).size,lines.length);
      for(const p of lines){
        assert.equal(p,p.trim());assert.match(p,/[。？！]$/u);
        pageMax=Math.max(pageMax,[...p].length);
      }
      assert.ok(!line.includes('交换物得去')&&!line.includes('undefined'));
      if(item!==null){
        assert.equal(itinerary[tier],id);assert.equal(item,TRADES[tier]);assert.equal(branch.tradeStep,tier+1);
        assert.ok(line.includes(item));assert.equal(handoffs.includes(line),false);
        if(tier<5)assert.ok(line.includes(NAMES[itinerary[tier+1]]));
        handoffs.push(line);
      }else if(id==='morning-moss'&&tier>0&&tier<5){
        assert.equal(branch.tradeStep,tier);assert.ok(line.includes(NAMES[itinerary[tier]]));
      }else if(tier<idx){
        assert.ok(line.includes(TRADES[idx-1]));
        assert.ok(line.includes(NAMES[OUTER[idx-1]])&&line.includes(needs[idx]));
        assert.ok(line.includes(NAMES[itinerary[tier]])); // also explains the first link on a detour
        missing.add(id);
      }else{
        const after=keeperStory(id,null,6,'unknown').join(' ');
        assert.equal(line,after);assert.equal(branch.tradeStep,tier);
        if(tier===6)completed.add(line);
      }
      observed++;
    }
    if(tier<TRADES.length) assert.equal(exchange(progress,itinerary[tier]),TRADES[tier]);
  }
  assert.equal(observed,35);assert.ok(pageMax<=32);
  assert.equal(handoffs.length,6);assert.equal(completed.size,5);assert.equal(missing.size,4);
  assert.equal(progress.owned.charm.filter(i=>i===5).length,1);
});
test('unknown legacy history never claims an encounter or an unpaid trade; a paid opening and the final return really differ',()=>{
  const voyage=freshJourney();
  for(const id of OUTER.slice(1)){
    const a=exchange(voyage,id);
    assert.equal(a,null);
    const first=keeperStory(id,a,voyage.tradeStep,'unknown');
    assert.deepEqual(keeperStory(id,exchange(voyage,id),voyage.tradeStep,'unknown'),first);
    assert.ok(!first.join('').includes('第一次'));
    assert.ok(!voyage.flags.some(f=>f.startsWith('trade:')));
  }
  const intro=keeperStory(OUTER[0],exchange(voyage,OUTER[0]),voyage.tradeStep,'unknown');
  assert.match(intro[0],/阿壳/);assert.match(intro.join(''),/五岛.*印记/);
  for(const id of OUTER.slice(1))exchange(voyage,id);
  const final=keeperStory(OUTER[0],exchange(voyage,OUTER[0]),voyage.tradeStep,'unknown');
  assert.match(final.join(''),/眼罩/);assert.match(final.join(''),/晴雨草挂坠·真/);
  for(const id of OUTER){
    const chit=keeperStory(id,exchange(voyage,id),voyage.tradeStep,'unknown');
    assert.ok(!chit.join('').includes('拿，「')&&!chit.join('').includes('「晴雨草挂坠·真」'));
  }
  assert.deepEqual(voyage.flags,itinerary.map((_,i)=>'trade:'+i));
});
