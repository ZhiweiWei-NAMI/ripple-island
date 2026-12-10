import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../src/game/contract.ts';
// Locked 6e3b combat geometry. The distinct island-site values are unchanged, not the comparison baseline.
const shipped={ordinary:1.29954,wind:2.80,heavy:2.26,ember:2.50};
import {PLAYER_REACH as R,SITE_REACH as S,skillRange,skillHalf,skillIntersects,clearReach,exposed,intactMask} from '../src/game/player-reach.ts';
test('player only: all three skills add an actual edge band, never enlarge any island puzzle or the rear of a directional wind cut',()=>{
 const c={x:0,z:0};
 for(const kind of ['wind','heavy','ember'] as const){
  const radius=skillRange(kind,true),old=shipped[kind],band={x:0,z:(old+radius)/2};
  assert.equal(skillRange(kind,false),S[kind]);assert.equal(radius,R[kind]);assert.ok(radius/old>1.18&&radius/old<1.22);
  assert.equal(skillIntersects(c,0,band,0,old,skillHalf(kind,false)),false);
  assert.equal(skillIntersects(c,0,band,0,radius,skillHalf(kind,true)),true);
  assert.equal(skillIntersects(c,0,{x:0,z:radius+.02},0,radius,skillHalf(kind,true)),false);
  assert.equal(skillIntersects(c,0,{x:0,z:-band.z},0,radius,skillHalf(kind,true)),kind!=='wind');
 }
 const q={x:2.5*Math.sin(.905),z:2.5*Math.cos(.905)};
 assert.equal(skillIntersects(c,0,q,0,S.wind,S.windHalf),false);
 assert.equal(skillIntersects(c,0,q,0,R.wind,R.windHalf),true);
 assert.equal(skillIntersects(c,0,{x:2.5*Math.sin(.955),z:2.5*Math.cos(.955)},0,R.wind,R.windHalf),false);
 assert.ok(Math.abs(R.ordinary/shipped.ordinary-1.2)<1e-9);
 assert.equal(skillHalf('wind',true),.93);
 assert.deepEqual(S,{wind:2.55,windHalf:.88,heavy:2.05,ember:2.28});
});
test('height-independent ground skill rays and ink use the same intact arena covers, including a very small added reach directly behind true rock',()=>{
 for(const a of WORLD.arena.covers){
  const from={x:a.x-a.r-.59,z:a.z},to={x:from.x+2.68,z:a.z},mask=intactMask();
  assert.ok(Math.abs(clearReach(from,1,0,2.8,mask)-.59)<1e-7);
  assert.equal(exposed(from,{x:from.x+.38,z:from.z},mask),true);
  assert.equal(exposed(from,to,mask),false);
  assert.equal(exposed(from,to,intactMask([a.id])),true);
  assert.equal(exposed(from,{x:from.x-2.68,z:from.z},mask),true);
 }
});
