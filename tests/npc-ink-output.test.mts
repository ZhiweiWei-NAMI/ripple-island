import assert from 'node:assert/strict';
import test from 'node:test';
import {registerHooks} from 'node:module';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {cancelKeeperReading,keeperGlyphCount,keeperSpeech} from '../src/game/npc-dialogue.ts';
import {button,goSite,input} from './route-tools.ts';

await readyPhysics();
let id=0;
const param=()=>({setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
const oscs:{stopAt:number;connected:boolean}[]=[];
const handles=new Set<number>();
const ctx={
 state:'running' as AudioContextState,currentTime:1,resume:()=>Promise.resolve(),
 createOscillator(){
  const o={stopAt:Infinity,connected:false};oscs.push(o);
  return {frequency:param(),type:'sine',onended:null,connect(){o.connected=true;},disconnect(){o.connected=false;},
   start(){},stop(t:number){o.stopAt=t;}};
 },
 createGain(){return {gain:param(),connect(){},disconnect(){}};},
};
const Howler={usingWebAudio:true,ctx:ctx as typeof ctx|null,masterGain:{} as object|null,volume:()=>1};
class Howl {
 own=new Set<number>();
 state(){return 'loaded';}
 play(){const n=++id;this.own.add(n);handles.add(n);return n;}
 volume(){} rate(){} stereo(){} mute(){} fade(){}
 playing(){return this.own.size>0;}
 stop(n?:number){for(const m of this.own)if(n===undefined||n===m){this.own.delete(m);handles.delete(m);}}
 unload(){this.stop();}
}
const shim={Howler,Howl};
(globalThis as typeof globalThis & {__testInkOutput?:unknown}).__testInkOutput=shim;
const stub='data:text/javascript;base64,'+Buffer.from('export const {Howler,Howl}=globalThis.__testInkOutput;').toString('base64');
registerHooks({
 resolve(spec,context,next){
  if(spec==='howler')return {url:stub,shortCircuit:true};
  try{return next(spec,context);}
  catch(err){
   if(spec.startsWith('.')&&!/\.[a-z]+$/i.test(spec))return next(spec+'.ts',context);
   throw err;
  }
 }
});
const {createFieldAudio}=await import('../src/fx/audio.ts');
function play(backend:'web'|'html'|'suspended'){
 const g=new CampaignGame('low');g.start();goSite(g,'trade');button(g,'interact');
 const s=g.state,line=keeperSpeech(s)!;assert.ok(line);
 Howler.usingWebAudio=backend!=='html';
 Howler.ctx=backend==='html'?null:ctx;Howler.masterGain=backend==='html'?null:{};
 ctx.state=backend==='suspended'?'suspended':'running';ctx.currentTime=1;oscs.length=0;handles.clear();
 const listeners=new Map<string,Set<(e:unknown)=>void>>();
 const windowMock={
  addEventListener(type:string,fn:(e:unknown)=>void){if(!listeners.has(type))listeners.set(type,new Set);listeners.get(type)!.add(fn);},
  removeEventListener(type:string,fn:(e:unknown)=>void){listeners.get(type)?.delete(fn);},
  setTimeout(){return 1;},
 };
 const old=['window','document','navigator'].map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 Object.defineProperty(globalThis,'document',{value:{hidden:false},configurable:true});
 Object.defineProperty(globalThis,'navigator',{value:{userActivation:{isActive:true}},configurable:true});
 const w=<T,>(f:()=>T):T=>{
  Object.defineProperty(globalThis,'window',{value:windowMock,configurable:true});
  try{return f();}finally{delete (globalThis as {window?:Window}).window;}
 };
 const audio=w(()=>createFieldAudio());
 const fire=(type:string, extra:Record<string,unknown>={})=>{
  const e={type,isTrusted:true,pointerType:'touch',button:0,...extra};
  for(const f of listeners.get(type)??[])f(e);
 };
 const read=()=>audio.playNpcInk(s,line,keeperGlyphCount(line,s.tick));
 const stepToBeat=()=>{
  // A genuine normal player line; the second non-punctuation visible glyph
  // arrives exactly two simulation ticks after the opening.
  read();g.step(input());read();g.step(input());read();
 };
 const count=()=>audio.inspect().starts.filter(e=>e.pulse).length;
 const close=()=>{
  w(()=>audio.destroy());g.dispose();
  ['window','document','navigator'].forEach((k,i)=>{if(old[i])Object.defineProperty(globalThis,k,old[i]!);else Reflect.deleteProperty(globalThis,k);});
 };
 w(()=>audio.unlock());assert.equal(audio.inspect().unlocked,false);
 fire('pointerup',{isTrusted:false});w(()=>audio.unlock());assert.equal(audio.inspect().unlocked,false);
 fire('pointerup');w(()=>audio.unlock());assert.equal(audio.inspect().unlocked,true);
 return {g,s,line,audio,fire,read,stepToBeat,count,close};
}
test('HTML-only resident audio uses the loaded inline WAV after a valid gesture, not a queued WebAudio graph',()=>{
 const q=play('html');
 try{
  q.stepToBeat();assert.equal(q.count(),1);assert.equal(oscs.length,0);
  assert.equal(handles.size,1);
  q.audio.setMuted(true);assert.equal(handles.size,0);
  for(let k=0;k<8;k++){q.g.step(input());q.read();}
  q.audio.setMuted(false);q.read();
  assert.equal(q.count(),1,'repeat paint does not replay consumed muted glyphs');
 }finally{q.close();}
 const suspended=play('suspended');
 try{suspended.stepToBeat();assert.equal(suspended.count(),0);assert.equal(handles.size,0);assert.equal(oscs.length,0);}
 finally{suspended.close();}
});
test('mute and dismissal both cut a note already connected to the master bus',()=>{
 const q=play('web');
 try{
  q.stepToBeat();assert.equal(q.count(),1);
  assert.equal(oscs.length,2);assert(oscs.every(o=>o.connected&&o.stopAt>ctx.currentTime));
  ctx.currentTime+=.001;
  q.audio.setMuted(true);
  assert(oscs.every(o=>!o.connected&&o.stopAt===ctx.currentTime));
  q.audio.setMuted(false);q.read();assert.equal(q.count(),1);
  for(let k=0;k<9&&q.count()===1;k++){q.g.step(input());q.read();}
  assert.equal(q.count(),2);
  const next=oscs.slice(-2);assert(next.every(o=>o.connected&&o.stopAt>ctx.currentTime));
  ctx.currentTime+=.001;
  assert(cancelKeeperReading(q.s));q.audio.sync(q.g);
  assert(next.every(o=>!o.connected&&o.stopAt===ctx.currentTime));
  assert.equal(q.count(),2);
 }finally{q.close();}
});
test('pagehide releases the playing resident and cannot release late sound on resume',()=>{
 const q=play('web');
 try{
  q.stepToBeat();assert.equal(q.count(),1);
  ctx.currentTime+=.001;q.fire('pagehide');
  assert(oscs.every(o=>!o.connected&&o.stopAt===ctx.currentTime));
  for(let k=0;k<9;k++){q.g.step(input());q.read();}
  q.fire('pageshow');q.read();
  assert.equal(q.count(),1);
 }finally{q.close();}
});
