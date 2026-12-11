import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();
type Clip={tick:number; rate:number; gain:number; pan:number; data:Float32Array; hz:number; hash:string};
const sha=(b:Uint8Array)=>createHash('sha256').update(b).digest('hex');
function decodeVoice(src:string){
 if(!src.startsWith('data:audio/wav;base64,'))return null; // embedded MP3 music is not this meter's subject
 const w=Buffer.from(src.slice(src.indexOf(',')+1),'base64');
 assert.equal(w.toString('ascii',0,4),'RIFF');assert.equal(w.readUInt16LE(22),1);
 assert.equal(w.readUInt16LE(34),16);
 const p=w.subarray(44),hz=w.readUInt32LE(24);
 return {data:Float32Array.from({length:p.length/2},(_,i)=>p.readInt16LE(2*i)/32768),hz,hash:sha(p)};
}
const encode=(samples:Float32Array)=>{
 const bytes=Buffer.alloc(2*samples.length);
 samples.forEach((v,i)=>{const x=Math.max(-1,Math.min(1,v));bytes.writeInt16LE(Math.trunc((x<0?32768:32767)*x),i*2);});
 return sha(bytes);
};
const param=()=>({value:0,setTargetAtTime(){},setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}});
const node=()=>({gain:param(),pan:param(),frequency:param(),connect(){},disconnect(){},start(){},stop(){}});
function submix(clips:Clip[]){
 // Meter these real, actually scheduled mono WAVs before music, global gain or speaker output.
 const hz=22050,end=Math.ceil(Math.max(...clips.map(v=>v.tick/60+v.data.length/(v.hz*v.rate)))*hz)+2;
 const channels=[new Float32Array(end),new Float32Array(end)];
 for(const v of clips){
  const start=Math.round(v.tick*hz/60),step=v.rate*v.hz/hz,theta=(v.pan+1)*Math.PI/4;
  for(let i=0;i*step+1<v.data.length;i++){
   const at=i*step,j=Math.floor(at),p=at-j,level=(v.data[j]*(1-p)+v.data[j+1]*p)*v.gain;
   channels[0][start+i]+=Math.cos(theta)*level;channels[1][start+i]+=Math.sin(theta)*level;
  }
 }
 return channels.map(a=>{let peak=0,over=0;for(const v of a){const x=Math.abs(v);if(x>peak)peak=x;if(x>=1)over++;}return {peak,over};});
}
const books=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8'));
async function replay(which:'two'|'wind'){
 const g=new CampaignGame('low');assert.ok(g.load(books[which].book));g.start();const s=g.state;
 const clips:Clip[]=[],graph:string[]=[],jobs:Array<()=>void>=[],tracks:number[]=[];
 const listen=new Map<string,Set<(e:unknown)=>void>>();
 const w={performance:{now:()=>s.tick*1000/60},
  addEventListener(k:string,f:(e:unknown)=>void){if(!listen.has(k))listen.set(k,new Set());listen.get(k)!.add(f);},
  removeEventListener(k:string,f:(e:unknown)=>void){listen.get(k)?.delete(f);},
  setTimeout(f:()=>void){jobs.push(f);return jobs.length;},clearTimeout(){}};
 const ctx={state:'running',currentTime:0,destination:{},resume:()=>Promise.resolve(),
  createGain:node,createStereoPanner:node,createOscillator:node,
  createDynamicsCompressor(){graph.push('create');return {...node(),threshold:param(),ratio:param(),knee:param(),attack:param(),release:param()};}};
 const master={...node(),connect(){graph.push('master.connect');},disconnect(){graph.push('master.disconnect');}};
 class Howl{
  active=false;values=new Map<number,Clip>();sequence=0;
  constructor(readonly options:{src:string[];loop?:boolean}){}
  state(){return 'loaded';}playing(){return this.active;}stop(){this.active=false;}unload(){this.active=false;}mute(){}fade(){}
  play(){const id=++this.sequence;this.active=true;if(this.options.loop)tracks.push(s.tick);
   const decoded=decodeVoice(this.options.src[0]);if(decoded){const c={...decoded,tick:s.tick,rate:1,gain:0.7,pan:0};this.values.set(id,c);clips.push(c);}return id;}
  volume(v?:number,id?:number){const c=id===undefined?undefined:this.values.get(id);if(c&&v!==undefined)c.gain=v;return c?.gain??.75;}
  rate(v:number,id:number){const c=this.values.get(id);if(c)c.rate=v;}
  stereo(v:number,id:number){const c=this.values.get(id);if(c)c.pan=v;}
 }
 const globals={__ripple024Howler:{Howl,Howler:{ctx,masterGain:master,volume(){return 1;},usingWebAudio:true}},
  window:w,document:{hidden:false},navigator:{userActivation:{isActive:true}}};
 const saved=Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);
 for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});
 const url='data:text/javascript;base64,'+Buffer.from('export const Howler=new Proxy({},{get:(_,k)=>globalThis.__ripple024Howler.Howler[k]}),Howl=class{constructor(o){return new globalThis.__ripple024Howler.Howl(o);}};').toString('base64');
 const hook=registerHooks({resolve(spec,context,next){if(spec==='howler')return {url,shortCircuit:true};
  try{return next(spec,context);}catch(err){if(spec.startsWith('.')&&!/\.[\w]+$/.test(spec))return next(spec+'.ts',context);throw err;}}});
 let audio:ReturnType<typeof import('../src/fx/audio.ts').createFieldAudio>|undefined;
 try{
  const mod=await import('../src/fx/audio.ts');audio=mod.createFieldAudio();
  for(const f of listen.get('pointerup')??[])f({type:'pointerup',pointerType:'touch',button:0,isTrusted:true});
  audio.unlock();assert.ok(audio.inspect().unlocked);
  let cap=255;while(jobs.length&&cap-->0)jobs.shift()!();assert.ok(cap>0);
  const sync=()=>{ctx.currentTime=s.tick/60;audio!.sync(g);audio!.sync(g);};
  sync();button(g,'interact');sync();assert.equal(g.journey.region,'arena');
  const fix=books[which],hits:Array<[number,string|undefined,number,number]>=[];let at=0,J=false,K=false;
  for(let r=1;r<=fix.length;r++){
   if(fix.inputChanges[at+1]?.[0]===r)at++;
   const [,x,z,j,k]=fix.inputChanges[at],mag=Math.max(1,Math.hypot(x,z)),edges=new Set<'attack'|'dodge'>();
   if(j&&!J)edges.add('attack');if(k&&!K)edges.add('dodge');J=!!j;K=!!k;
   g.step(input({x:x/mag,z:z/mag,heldAttack:J,heldDodge:K,edges}));
   for(const e of s.events)if(e.tick===s.tick&&e.health)hits.push([e.tick,e.health.owner,e.health.before,e.health.after]);sync();
  }
  const hashOf=(k:Parameters<typeof mod.voice>[0])=>encode(mod.voice(k).channels[0]);
  const starts=audio.inspect().starts;
  if(which==='two'){
   assert.deepEqual(hits.filter(e=>e[0]===336),[[336,'bubble-shell',28,15],[336,'scissor-crab',25,16]]);
   assert.equal(starts.filter(e=>e.tick===336&&e.kind==='hit').length,1,'two receipts, exactly one played impact on their shared tick');
   assert.equal(clips.filter(e=>e.tick===336&&e.hash===hashOf('hit')).length,1);
  }else{
   assert.deepEqual(hits.filter(e=>e[0]===184||e[0]===185),[[184,'sea-lantern',131,102],[184,'sea-lantern',102,80],[185,'sea-lantern',80,69]]);
   for(const [kind,tick] of [['hit',184],['ember',184],['wick',184],['wind',185],['breeze',185]] as const){
    assert.equal(starts.filter(e=>e.kind===kind&&e.tick===tick).length,1);
    assert.equal(clips.filter(e=>e.tick===tick&&e.hash===hashOf(kind)).length,1,kind+' is a distinct voice, not duplicate impact');
   }
  }
  assert.ok(tracks.length>0,'the pre-existing music actually started');
  const peaks=submix(clips);for(const p of peaks){assert.ok(p.peak>0.12&&p.peak<0.95);assert.equal(p.over,0);}
  audio.destroy();audio=undefined;
  assert.deepEqual(graph,[],'do not reroute the shared music/ambient/solved-bell master to limit one bracket of impacts');
  return peaks;
 }finally{try{audio?.destroy();}finally{hook.deregister();g.dispose();for(const [k,v] of saved){if(v)Object.defineProperty(globalThis,k,v);else Reflect.deleteProperty(globalThis,k);}}}
}
test('one blade landing on two actual Moon foes has one unclipped digital impact',async()=>{const peaks=await replay('two');console.log('Moon impact WAV submix',peaks);});
test('overlapping Wind and Ember damage keeps each distinct voice within digital headroom',async()=>{const peaks=await replay('wind');console.log('Wind combo WAV submix',peaks);});
