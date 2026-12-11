import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {RULE,WORLD} from '../src/game/contract.ts';
import {goSite,route,button,input,fight} from './route-tools.ts';
import {validDiary} from '../src/game/simulation.ts';
await readyPhysics();
const wait=(g:CampaignGame,n:number)=>{for(let k=0;k<n;k++)g.step(input())};
function cut(g:CampaignGame){const t=g.state.tick;button(g,'attack');wait(g,38);const ev=g.state.events.filter(e=>e.tick>t);assert.equal(ev.filter(e=>e.kind==='swing').length,1);return ev;}
function after(g:CampaignGame,n:number){return Array.from({length:n},()=>{const e=cut(g),s=e.find(v=>v.kind==='swing')!.tick,r=e.find(v=>v.kind==='wind-release');return{beat:g.journey.windBeat,wind:r?r.tick-s:null};});}
function stepOut(g:CampaignGame){route(g,WORLD.arena.exit,.35);button(g,'interact');assert.equal(g.journey.region,'land');}
function claim(g:CampaignGame,before:number){g.start();goSite(g,'boss');button(g,'interact');fight(g);wait(g,48);route(g,WORLD.arena.reward,.36);for(let i=0;i<before;i++){assert.equal(cut(g).some(e=>e.kind.startsWith('wind-')),false);assert.equal(g.journey.windBeat,0);}button(g,'interact');assert.deepEqual(g.journey.keys,['morning-moss']);}
for(const n of [0,1,2])test(`a fresh player beats Morning, adds ${n} ordinary cuts before claim; after unlock both arena and land empty swings earn Wind`,()=>{
 const g=new CampaignGame('low');try{
  claim(g,n);assert.deepEqual(after(g,3),[{beat:1,wind:null},{beat:2,wind:null},{beat:0,wind:RULE.activeEnd+1}]);
  stepOut(g);assert.deepEqual(after(g,6),[{beat:1,wind:null},{beat:2,wind:null},{beat:0,wind:7},{beat:1,wind:null},{beat:2,wind:null},{beat:0,wind:7}]);
 }finally{g.dispose();}
});
test('land beats survive pause and import; arena empty spends Wind without changing the saved blade style',()=>{
 const g=new CampaignGame('low'),q=new CampaignGame('low'),root=new CampaignGame('low');try{
 claim(g,1);stepOut(g);cut(g);cut(g);g.pause(true);const t=g.state.tick;button(g,'attack');wait(g,45);assert.equal(g.state.tick,t);assert.equal(g.command("equip",0,"armor"),true);assert.equal(g.journey.windBeat,2);g.pause(false);
 const d=g.diary();assert.ok(validDiary(d));assert.equal(d.journey?.windBeat,2);assert.ok(q.load(d));q.start();
 goSite(q,'skirmish');button(q,'interact');assert.equal(q.journey.region,'arena');
 const health=[q.state.boss?.hp,q.state.adds?.[0].hp],empty=cut(q);
 assert.deepEqual([q.state.boss?.hp,q.state.adds?.[0].hp],health);assert.ok(empty.some(e=>e.source==='hero'&&e.kind==='whiff'));
 assert.equal(empty.find(e=>e.kind==='wind-release')!.tick-empty.find(e=>e.kind==='swing')!.tick,RULE.activeEnd+1);
 assert.deepEqual([q.journey.windBeat,q.journey.ordinaryBeat],[0,2]);
 stepOut(q);const apart=q.diary();assert.ok(validDiary(apart));assert.deepEqual([apart.journey!.windBeat,apart.journey!.ordinaryBeat],[0,2]);
 assert.ok(q.load(apart));q.start();
 const next=cut(q);assert.equal(next.find(e=>e.kind==='swing')?.normalCut,'cleave');
 assert.equal(q.journey.windBeat,1);assert.ok(!next.some(e=>e.kind==='wind-release'));
 const legacy=structuredClone(d);delete legacy.journey!.windBeat;assert.ok(q.load(legacy));assert.equal(q.journey.windBeat,0);q.start();assert.deepEqual(after(q,3).map(e=>e.wind),[null,null,7]);
 const bad=structuredClone(d);(bad.journey as any).windBeat=3;assert.equal(q.load(bad),false);const badStyle=structuredClone(d);(badStyle.journey as any).ordinaryBeat=3;assert.equal(q.load(badStyle),false);
 const early=root.diary();early.journey!.ordinaryBeat=2;assert.equal(q.load(early),false);
 delete early.journey!.ordinaryBeat;early.journey!.windBeat=2;assert.equal(q.load(early),false);
 }finally{g.dispose();q.dispose();root.dispose();}
});
