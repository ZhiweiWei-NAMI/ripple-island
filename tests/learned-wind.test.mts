import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {WORLD} from '../src/game/contract.ts';
import {goSite,route,button,input,fight} from './route-tools.ts';
import {validDiary} from '../src/game/simulation.ts';
await readyPhysics();
const wait=(g:CampaignGame,n:number)=>{for(let k=0;k<n;k++)g.step(input())};
function cut(g:CampaignGame){const t=g.state.tick;button(g,'attack');wait(g,38);const ev=g.state.events.filter(e=>e.tick>t);assert.equal(ev.filter(e=>e.kind==='swing').length,1);return ev;}
function after(g:CampaignGame,n:number){return Array.from({length:n},()=>{const e=cut(g);let s=e.find(v=>v.kind==='swing')!.tick,r=e.find(v=>v.kind==='wind-release');return{beat:g.journey.windBeat,wind:r?r.tick-s:null};});}
function play(n:number){ const g=new CampaignGame('low');g.start();goSite(g,'boss');button(g,'interact');fight(g);wait(g,48);route(g,WORLD.arena.reward,.36);for(let i=0;i<n;i++){assert.equal(cut(g).some(e=>e.kind.startsWith('wind-')),false);assert.equal(g.journey.windBeat,0);}button(g,'interact');assert.deepEqual(g.journey.keys,['morning-moss']);return g;}
for(const n of [0,1,2])test(`a fresh player genuinely beats Morning, adds ${n} ordinary cuts before claiming; only newly learned 3rd/6th release`,()=>{const g=play(n);assert.deepEqual(after(g,6),[{beat:1,wind:null},{beat:2,wind:null},{beat:0,wind:7},{beat:1,wind:null},{beat:2,wind:null},{beat:0,wind:7}]);g.dispose();});
test('two learned swings continue through paused inputs, equipment, exit, native v2 export/reload; stale pre-feature beat begins at zero',()=>{const g=play(1);cut(g);cut(g);g.pause(true);const t=g.state.tick;button(g,'attack');wait(g,45);assert.equal(g.state.tick,t);assert.equal(g.command("equip",0,"armor"),true);assert.equal(g.journey.windBeat,2);g.pause(false);route(g,WORLD.arena.exit,.35);button(g,'interact');assert.equal(g.journey.region,'land');const d=g.diary();assert.ok(validDiary(d));assert.equal(d.journey?.windBeat,2);const q=new CampaignGame('low');assert.ok(q.load(d));q.start();assert.deepEqual(after(q,1),[{beat:0,wind:7}]);const legacy=structuredClone(d);delete legacy.journey!.windBeat;assert.ok(q.load(legacy));assert.equal(q.journey.windBeat,0);q.start();assert.deepEqual(after(q,3).map(e=>e.wind),[null,null,7]);const bad=structuredClone(d);(bad.journey as any).windBeat=3;assert.equal(q.load(bad),false);const root=new CampaignGame('low');const before=root.diary();before.journey!.windBeat=2;assert.equal(q.load(before),false);g.dispose();q.dispose();root.dispose();});
