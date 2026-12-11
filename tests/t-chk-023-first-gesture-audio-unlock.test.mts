import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {registerHooks} from 'node:module';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {MUSIC} from '../src/fx/music-inline.ts';
import {input} from './route-tools.ts';
await readyPhysics();
const sha=(s:string)=>createHash('sha256').update(Buffer.from(s.slice(s.indexOf(',')+1),'base64')).digest('hex');
// Unit boundary: the OS/Howler lifecycle is modeled here. An actual touchscreen,
// a decoder, and a branch reaching AudioDestinationNode are separate native checks.
async function firstJourney(replaceContext:boolean){
 const g=new CampaignGame('low'),list=new Map<string,Set<(e:unknown)=>void>>(),jobs:Array<()=>void>=[];
 const resume:number[]=[],created:number[]=[],silent:{ctx:number;ended:boolean;detached:boolean}[]=[],played:{sample:string;loop:boolean;tick:number}[]=[],fades:number[]=[];
 let active=false,hidden=false,wrote=false;
 const fresh=()=>{
  const id=created.length+1;created.push(id);
  const ctx={id,state:'suspended',sampleRate:id===1&&replaceContext?48000:44100,currentTime:0,
   destination:{},resume(){resume.push(id);return Promise.resolve().then(()=>{if(ctx.state!=='closed')ctx.state='running';});},
   createBuffer(_c:number,n:number,rate:number){return {length:n,sampleRate:rate,getChannelData:()=>new Float32Array(n)};},
   createBufferSource(){const row={ctx:id,ended:false,detached:false};return {connect(){},disconnect(){row.detached=true;},
     buffer:null,onended:null as null|(()=>void),start(){silent.push(row);},stop(){row.ended=true;}};}};
  return ctx;
 };
 let current:ReturnType<typeof fresh>|null=null;
 const Howler={get ctx(){return current;},get usingWebAudio(){return true;},get masterGain(){return current?{}:null;},
  volume(){current??=fresh();return .8;}};
 class Howl{
  state(){return 'loaded';}live=false; playing(){return this.live;}stop(){this.live=false;}unload(){this.live=false;}mute(){}rate(){}stereo(){}
  constructor(readonly opts:{src:string[];loop?:boolean}){
   // Howler's own mobile sample-rate path can swap the context when constructing its first Howl.
   if(!wrote&&replaceContext){assert.ok(current);current.state='closed';current=fresh();}wrote=true;
  }
  play(){assert.equal(current?.state,'running','game may not enqueue its first soundtrack on a closed device');
   this.live=true;played.push({sample:sha(this.opts.src[0]),loop:!!this.opts.loop,tick:g.state.tick});return played.length;}
  volume(){return 0;}fade(_from:number,to:number){if(this.opts.loop&&to>0)fades.push(to);}
 }
 const windowMock={performance:globalThis.performance,setTimeout(f:()=>void){jobs.push(f);return jobs.length;},clearTimeout(){},
  addEventListener(k:string,f:(e:unknown)=>void){if(!list.has(k))list.set(k,new Set());list.get(k)!.add(f);},
  removeEventListener(k:string,f:(e:unknown)=>void){list.get(k)?.delete(f);}};
 const fire=(kind:string,properties:object)=>{for(const f of list.get(kind)??[])f({type:kind,isTrusted:true,button:0,repeat:false,...properties});};
 const defs={window:windowMock,document:{get hidden(){return hidden;}},navigator:{userActivation:{get isActive(){return active;}}},__ripple023:{Howler,Howl}};
 const saved=Object.keys(defs).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);
 for(const [k,v] of Object.entries(defs))Object.defineProperty(globalThis,k,{value:v,configurable:true,writable:true});
 const url='data:text/javascript;base64,'+Buffer.from('export const Howler=new Proxy({},{get:(_,k)=>globalThis.__ripple023.Howler[k]}),Howl=class {constructor(o){return new globalThis.__ripple023.Howl(o);}};').toString('base64');
 const hook=registerHooks({resolve(spec,ctx,next){if(spec==='howler')return {url,shortCircuit:true};try{return next(spec,ctx);}catch(e){if(spec.startsWith('.')&&!/\.[\w]+$/.test(spec))return next(spec+'.ts',ctx);throw e;}}});
 let a:ReturnType<typeof import('../src/fx/audio.ts').createFieldAudio>|undefined;
 try{
  const mod=await import('../src/fx/audio.ts');a=mod.createFieldAudio();a.unlock();a.sync(g);
  active=true;fire('click',{isTrusted:false});fire('pointerdown',{pointerType:'touch'});hidden=true;fire('pointerup',{pointerType:'touch'});hidden=false;
  assert.deepEqual(created,[]);assert.equal(a.inspect().unlocked,false);assert.equal(played.length,0);
  fire('pointerup',{pointerType:'touch'});assert.deepEqual(created,[1]);assert.deepEqual(resume,[1]);
  assert.equal(played.length,0,'the trusted invitation itself is silent');
  const before=g.state.tick;g.start();a.setMuted(g.muted);a.unlock(); // same single permitted start as the cover
  active=false;await Promise.resolve();
  assert.equal(current?.state,'running');assert.equal(a.inspect().unlocked,true);assert.deepEqual(created,replaceContext?[1,2]:[1]);
  assert.ok((resume as number[]).includes(current!.id));
  let cap=200;while(jobs.length&&cap-->0)jobs.shift()!();assert.ok(cap>0);
  for(let frame=0;frame<3;frame++){g.step(input());a.sync(g);}
  assert.ok(g.state.tick>before&&g.state.playing);const tracks=played.filter(q=>q.loop);
  assert.equal(tracks.length,1);assert.equal(tracks[0].sample,sha(MUSIC.approach));assert.ok(fades.some(v=>v>0));
  assert.equal(a.inspect().starts.length,0,'the unlocked cover did not invent combat, UI or reward cues');
  assert.equal(silent.length,0,'the game must not allocate extra silent sources over the library-owned unlock');
 }finally{try{a?.destroy();}finally{hook.deregister();g.dispose();for(const [k,v] of saved){if(v)Object.defineProperty(globalThis,k,v);else Reflect.deleteProperty(globalThis,k);}}}
}
test('first valid touch silently starts the genuine new-journey soundtrack without another gesture',()=>firstJourney(false));
test('the same tap wakes a replacement audio context instead of playing only on the old one',()=>firstJourney(true));
