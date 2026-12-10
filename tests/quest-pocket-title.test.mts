import test from 'node:test';
import assert from 'node:assert/strict';
import {pocketGoalTitle} from '../src/presentation/quest-pocket-title.ts';
import {BOSS_NAMES,OUTER} from '../src/game/campaign-types.ts';

test('compact boss goal reads the authored target, not the optional local marker',()=>{
  const named=['苔跳王','潮壳王','大音钟','枫叶双灵','巡海灯灵'];
  for(const [i,island] of OUTER.entries()){
    assert.equal(pocketGoalTitle({id:'boss-fight:'+island,title:'迎战'+BOSS_NAMES[i]}),'战'+named[i]);
    assert.equal(pocketGoalTitle({id:island+':boss',title:'去挑战'+BOSS_NAMES[i]}),named[i]);
  }
});
test('compact bells distinguish the tracked note, the main route and the reward',()=>{
  for(const [i,[body,pitch]] of [['大','低'],['中','中'],['小','高']].entries()){
    const step=i+1;
    assert.equal(pocketGoalTitle({id:'side:puzzle:purple-bell:'+step,title:`选做：第${step}声 · ${body}钟 · ${pitch}音`}),`敲${pitch}音钟`);
  }
  assert.equal(pocketGoalTitle({id:'purple-bell:visit:door',title:'穿过地牢入口'}),'进地牢入口');
  assert.equal(pocketGoalTitle({id:'purple-bell:visit:forge',title:'经过中段锻钟室'}),'过锻钟室');
  assert.equal(pocketGoalTitle({id:'side:purple-bell:chest',title:'选做：打开折纸收藏匣'}),'开收藏匣');
});
