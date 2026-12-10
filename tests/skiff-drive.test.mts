import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {input} from './route-tools.ts';
await readyPhysics();
const diary=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-wind-skiff.json',import.meta.url),'utf8'));
const near=(a:number,b:number)=>assert(Math.abs(a-b)<1e-7,`${a} expected ${b}`);
function atSea(){
 const g=new CampaignGame('low');assert(g.load(diary));g.start();const j=g.journey,h=g.state.hero;
 // Same public inputs as an ordinary sea passage. Earn sub-full stamina and reach open water before testing the skiff.
 for(let i=0;i<14;i++)g.step(input({z:1,heldDodge:true,edges:new Set(i===0?['dodge']:[])}));
 assert(j.gliding);for(let i=0;i<202;i++)g.step(input({x:-1}));
 g.step(input({heldDodge:true,edges:new Set(['dodge'])}));
 assert.equal(j.travel,'boat');assert(!g.state.deckReturn);assert(h.stamina>50&&h.stamina<80);
 return g;
}
test('same heading: ordinary cruise is unchanged, holding trim spends every pull; release underway, turning and stopping recover',()=>{
 const g=atSea(),h=g.state.hero,j=g.journey;
 try{
  for(let i=0;i<75;i++)g.step(input({z:-1}));near(h.speed,6.65);
  const st=h.stamina;
  for(let i=0;i<60;i++){const before=h.stamina;g.step(input({z:-1,run:true}));assert(h.stamina<before,'active acceleration cannot regenerate stamina');}
  near(h.speed,8.6);assert(h.stamina<st-4);
  for(let i=0;i<27;i++){const b=h.stamina;g.step(input({z:-1}));near(h.stamina-b,.14);}
  near(h.speed,6.65);
  const x=h.x;for(let i=0;i<11;i++)g.step(input({x:-1}));assert(h.x<x-.4);
  for(let i=0;i<11;i++)g.step(input({z:-1}));
  const right=h.x;for(let i=0;i<11;i++)g.step(input({x:1}));assert(h.x>right+.4);
  const stop=h.stamina;g.step(input());near(h.stamina-stop,.42);
  for(let i=0;i<170;i++)g.step(input());near(j.boat.speed,0);near(h.stamina,100);
 }finally{g.dispose();}
});
test('an empty trim hold never flaps back on; ordinary propulsion survives and steering + release starts a new pull',()=>{
 const g=atSea(),h=g.state.hero,j=g.journey;
 try{
  // Stay in open water on a small starboard circle, not up against a reef during this long hold.
  const steer=(run:boolean,i:number)=>g.step(input({x:Math.sin(i*.045),z:Math.cos(i*.045),run}));
  let i=0;for(;i<1800&&h.stamina>0;i++)steer(true,i);assert(h.stamina===0&&i<1800,'ordinary sailing can really exhaust the gauge');
  const hp=h.hp;for(let n=0;n<75;n++)steer(true,i++);near(h.stamina,0);near(h.speed,6.65);
  assert.equal(j.travel,'boat');assert.equal(h.locomotion,'helm');assert.equal(hp,h.hp);
  for(let n=0;n<70;n++)steer(false,i++);near(h.stamina,9.8);
  for(let n=0;n<35;n++)steer(true,i++);assert(h.stamina<9.8);near(h.speed,8.6);
  // A speed modifier without a movement command is not an oar pull.
  const sp=h.stamina;g.step(input({run:true}));near(h.stamina-sp,.42);
 }finally{g.dispose();}
});
