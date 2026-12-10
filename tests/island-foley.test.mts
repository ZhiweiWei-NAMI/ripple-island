import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {FOLEY_LENGTHS,KEEPER_VOICE,chestFoley,createInkVoiceClock,islandVoice} from '../src/fx/island-foley.ts';
import type {Feedback,GameState} from '../src/game/contract.ts';
import type {KeeperSpeech} from '../src/game/npc-dialogue.ts';
const speech=(asset:string,pg0='嘘，你看海水。又上来了呀！',pg1='这盏灯留给你！'):KeeperSpeech=>({
 id:101,epoch:9,island:'morning-moss',name:'test',asset,tint:'#abcabc',mark:'shell',text:pg0+' '+pg1,
 until:478,site:{x:2,z:2},speaker:{x:3,z:2},openedAt:13,pageAt:13,page:0,
 pages:[{text:pg0,glyphs:[...pg0]},{text:pg1,glyphs:[...pg1]}],revealed:false,
});
test('The acoustic cursor follows spoken glyphs, not punctuation, repeated paints or page-open jingles',()=>{
 const read=createInkVoiceClock(),s=speech('frog'),beats=[];
 for(let i=0;i<=s.pages[0].glyphs.length;i++){
  const p=read(s,i);if(p)beats.push(p);
  assert.equal(read(s,i),null);
 }
 assert.deepEqual(beats.map(x=>x.letters),[2,5,7,10]);
 assert.equal(beats[0].shown,3);assert.equal(beats[0].key,'frog');assert.equal(beats[0].voice,'ink_frog');
 assert.ok(new Set(beats.map(b=>b.rate)).size>2&&beats.every(b=>b.rate>=.94&&b.rate<=1.06));
});
test('Instant reveal and old punctuation are silent; a real next page restarts its own syllables',()=>{
 const read=createInkVoiceClock(),p=speech('ake');
 assert.equal(read(p,1),null);assert.ok(read(p,3));p.revealed=true;
 assert.equal(read(p,p.pages[0].glyphs.length),null);
 assert.equal(read(p,p.pages[0].glyphs.length),null);
 p.revealed=false;p.page=1;
 assert.equal(read(p,1),null);assert.equal(read(p,2)?.page,1);
 assert.equal(read(speech('another-speaker'),12),null);
 const quick=createInkVoiceClock();assert.equal(quick(p,6)?.ordinal,2);
 assert.equal(quick(p,6),null);
});
test('Five resident voices, task ping, rope snap and chest lid each have distinct finite PCM',()=>{
 const entries=Object.entries(FOLEY_LENGTHS),fs=22050;
 const observed=new Set(entries.map(([v,seconds])=>{
  const a=islandVoice(v as keyof typeof FOLEY_LENGTHS,fs).channels[0];
  assert.equal(a.length,Math.ceil(fs*seconds));assert.ok(a.every(Number.isFinite));assert.ok(a.some(x=>Math.abs(x)>.10));
  assert.ok(a.every(x=>Math.abs(x)<.70));assert.equal(Math.abs(a.at(-1)!),0);
  return createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
 }));
 assert.equal(observed.size,entries.length);
 assert.ok(KEEPER_VOICE.frog.hz<KEEPER_VOICE.ake.hz && KEEPER_VOICE.ake.hz<KEEPER_VOICE.fox.hz);
});
const base={id:19,tick:11,epoch:9,x:5,y:.42,z:9,nx:0,nz:1,variant:0} as const;
const rope:Feedback={...base,kind:'chest-rope',source:'world',target:'world',sourceId:'puzzle:morning-moss',targetId:'chest:morning-moss'};
const pick:Feedback={...base,kind:'pickup',source:'world',target:'hero',sourceId:'chest:morning-moss',targetId:'hero'};
const at=(flags:string[],region='land',epoch=9)=>({epoch,journey:{island:'morning-moss',region,flags}} as GameState);
test('Only true latch and named chest reward have their distinct sounds, not guessed kinds or restored scenes',()=>{
 const unlocked=['puzzle:morning-moss'],opened=[...unlocked,'chest:morning-moss'];
 assert.equal(chestFoley(rope,at([])),undefined);
 assert.equal(chestFoley(rope,at(unlocked)),'chest_rope');
 assert.equal(chestFoley(pick,at(unlocked)),undefined);
 assert.equal(chestFoley(pick,at(opened)),'chest_open');
 assert.equal(chestFoley({ ...pick,sourceId:undefined },at(opened)),undefined);
 assert.equal(chestFoley({...rope,targetId:'chest:purple-bell'},at(opened)),undefined);
 assert.equal(chestFoley(rope,at(opened,'arena')),undefined);
 assert.equal(chestFoley(rope,at(opened,'land',10)),undefined);
});
