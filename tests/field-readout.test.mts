import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldFoeSnapshot, fieldFoePaintStore } from '../src/presentation/field-foes.ts';
import type { GameState } from '../src/game/contract.ts';

test('field group totals subscribe to the whole live roster; input/whiff/guard alone cannot infer injury', () => {
 const state={mode:'arena',journey:{region:'arena',encounter:'field',room:'苔林试手'},hero:{phase:'idle'},boss:{hp:0,maxHp:24},adds:[{hp:21,maxHp:21}],events:[]} as unknown as GameState;
 const read=fieldFoeSnapshot(()=>state), initial=read(); assert.deepEqual(initial,{room:'苔林试手',alive:1,hp:21,max:45,total:2});
 state.hero.phase='attack'; assert.equal(read(),initial);
 state.hero.phase='guard'; assert.equal(read(),initial);
 state.adds![0].hp=12; const hit=read(); assert.notEqual(hit,initial);assert.equal(hit?.hp,12);assert.equal(read(),hit);
 state.adds![0].hp=0;assert.equal(read(),null);
 state.journey!.region='land';state.adds![0].hp=21;assert.equal(read(),null);
 state.journey!.region='arena';state.journey!.encounter='boss';assert.equal(read(),null);
 state.journey!.encounter='field';state.journey!.room='紫珠音庭';state.boss!.hp=24;state.adds![0].maxHp=29; assert.deepEqual(read(),{room:'紫珠音庭',alive:2,hp:45,max:53,total:2});
});


test('a health change appears on the world frame that paints it, never between draws', () => {
 const state={mode:'arena',journey:{region:'arena',encounter:'field',room:'苔林试手'},boss:{hp:0,maxHp:24},adds:[{hp:21,maxHp:21}]} as unknown as GameState;
 let draw=()=>{},count=0;
 const track=fieldFoePaintStore(()=>state,fn=>{draw=fn;return ()=>{draw=()=>{}}});
 const off=track.subscribe(()=>{count++});
 assert.equal(track.read(),null);draw();assert.equal(track.read()?.hp,21);const old=track.read();
 state.adds![0].hp=12;assert.equal(track.read(),old);assert.equal(track.read()?.hp,21);
 draw();assert.equal(track.read()?.hp,12);draw();assert.equal(count,2);
 state.journey!.region='land';assert.equal(track.read()?.hp,12);draw();assert.equal(track.read(),null);off();
});
