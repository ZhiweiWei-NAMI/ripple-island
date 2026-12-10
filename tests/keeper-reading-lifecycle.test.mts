import test from 'node:test';
import assert from 'node:assert/strict';
import {CampaignGame} from '../src/game/campaign.ts';
import {Controls} from '../src/game/input.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {keeperSpeech,keeperGlyphCount,cancelKeeperReading,closeKeeperSpeech,KEEPER_RECOVERY_TICKS} from '../src/game/npc-dialogue.ts';
import {PAD_BINDINGS} from '../src/presentation/bindings.ts';
import {goSite,input,button} from './route-tools.ts';

await readyPhysics();

test('the active reader survives 960 idle ticks on each actual earned page and closes only on a final E',()=>{
 const g=new CampaignGame('low'),s=g.state;
 try {
  g.start();goSite(g,'trade');button(g,'interact');const l=keeperSpeech(s)!;
  assert.ok(l&&l.pages.length>=2);const earned=g.journey.crystals,trade=g.journey.tradeStep;
  const x=s.hero.x,z=s.hero.z;
  for(let page=0;page<l.pages.length;page++){
   for(let age=1;age<=960;age++){
    g.step(input());assert.equal(keeperSpeech(s),l);assert.equal(l.page,page);
    assert.ok(Math.hypot(s.hero.x-x,s.hero.z-z)<.02);
   }
   assert.equal(s.hero.hp,100);assert.equal(s.hero.stamina,100);
   assert.equal(keeperGlyphCount(l,s.tick),l.pages[page].glyphs.length);
   button(g,'interact');
  }
  assert.equal(keeperSpeech(s),null);assert.equal(g.journey.tradeStep,trade);assert.equal(g.journey.crystals,earned);
  assert.equal(s.events.filter(e=>e.kind==='npc-talk').length,l.pages.length);
  assert.equal(s.events.filter(e=>e.kind==='swing'||e.kind==='dodge').length,0);
 }finally{g.dispose();}
});

test('cancel reads current world ownership: no stale claim after explicit close, atomic pause/resume or diary import',()=>{
 const g=new CampaignGame('low'),s=g.state;
 try{
  assert.equal(cancelKeeperReading(s),false);
  g.start();goSite(g,'trade');const book=g.diary();button(g,'interact');assert.ok(keeperSpeech(s));
  closeKeeperSpeech(s);assert.equal(cancelKeeperReading(s),false);
  button(g,'interact');assert.ok(keeperSpeech(s));g.pause(true);g.pause(false); // neither render nor read between calls
  assert.equal(cancelKeeperReading(s),false);
  button(g,'interact');assert.ok(keeperSpeech(s));g.pause(true);
  assert.equal(cancelKeeperReading(s),false);g.start();
  button(g,'interact');const prior=keeperSpeech(s)!;assert.ok(prior);assert.ok(g.load(book));
  assert.notEqual(s.epoch,prior.epoch);assert.equal(cancelKeeperReading(s),false);
  g.start();button(g,'interact');assert.ok(keeperSpeech(s));assert.ok(cancelKeeperReading(s));
  assert.equal(cancelKeeperReading(s),false);assert.equal(s.paused,false);
 }finally{g.dispose();}
});

test('input arbitration: Esc consumes only a live reader; a stale page and a repeated Escape do not reopen anything; Start still pauses',()=>{
 const g=new CampaignGame('low'),s=g.state,prior=new Map<string,PropertyDescriptor|undefined>();
 const inj=(k:string,v:unknown)=>{prior.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{configurable:true,value:v});};
 const win=new EventTarget(),pad=Array.from({length:17},()=>({pressed:false}));
 inj('window',win);inj('navigator',{getGamepads:()=>[{connected:true,axes:[0,0],buttons:pad}]});
 for(const key of ['HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement'])inj(key,class{});
 let menu=0;
 const c=new Controls(()=>s.playing&&!s.paused,()=>{},()=>{menu++;g.pause(true);c.clear();},()=>cancelKeeperReading(s));
 const key=(name:string,type='keydown',repeat=false)=>{
  const e=new Event(type,{cancelable:true});Object.assign(e,{code:name,repeat});win.dispatchEvent(e);return e.defaultPrevented;
 };
 const frame=()=>g.step(c.frame());
 try{
  g.start();goSite(g,'trade');key('KeyE');frame();key('KeyE','keyup');assert.ok(keeperSpeech(s));
  key('KeyJ');frame(); // action was physically held while reading
  key('KeyE');key('KeyE','keyup'); // queued but not yet delivered as a fixed input
  assert.ok(key('Escape'));assert.equal(keeperSpeech(s),null);assert.equal(menu,0);
  assert.ok(key('Escape','keydown',true));assert.equal(menu,0);
  for(let i=0;i<KEEPER_RECOVERY_TICKS+4;i++)frame();assert.equal(keeperSpeech(s),null);
  assert.equal(s.events.filter(e=>e.kind==='swing').length,0);assert.equal(g.journey.tradeStep,1);
  key('Escape','keyup');key('KeyJ','keyup');frame();key('KeyJ');frame();key('KeyJ','keyup');
  assert.equal(s.events.filter(e=>e.kind==='swing').length,1);
  assert.ok(key('Escape'));assert.equal(menu,1);assert.equal(s.paused,true);
  key('Escape','keyup');g.start();for(let i=0;i<60;i++)frame();
  key('KeyE');frame();key('KeyE','keyup');assert.ok(keeperSpeech(s));
  pad[PAD_BINDINGS.pause].pressed=true;c.pollPad();assert.equal(menu,2);assert.equal(s.paused,true);assert.equal(keeperSpeech(s),null);
 }finally{
  c.dispose();g.dispose();for(const [k,d] of prior)if(d)Object.defineProperty(globalThis,k,d);else Reflect.deleteProperty(globalThis,k);
 }
});
