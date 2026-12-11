import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {Controls} from '../src/game/input.ts';
import {PointerSlots} from '../src/presentation/pointers.ts';
import {ARCHIPELAGO,walkable} from '../src/islands/world.ts';
import {chimeBody} from '../src/islands/world-data/chime-layout.ts';
import {CHIMES,CHIME_VOICES,type ChimeVoice} from '../src/fx/puzzle-chimes.ts';

await readyPhysics();
const entry=JSON.parse(readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json',import.meta.url),'utf8'));
const island='purple-bell',goals=[[39.35,-80.88],[39.62,-80.48],[40.26,-80.0]];
const puzzle=ARCHIPELAGO[island].sites.filter(p=>p.kind==='puzzle').sort((a,b)=>a.order!-b.order!);
const set=(k:string,value:unknown)=>Object.defineProperty(globalThis,k,{configurable:true,writable:true,value});
const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){}});
type FakeNode={gain:ReturnType<typeof param>;pan:ReturnType<typeof param>;frequency:ReturnType<typeof param>;
 dest:FakeNode|null;connect(dest:FakeNode):void;disconnect():void};
const node=():FakeNode=>({gain:param(),pan:param(),frequency:param(),dest:null,connect(dest){this.dest=dest;},disconnect(){}});
const globals=['window','document','navigator','HTMLInputElement','HTMLTextAreaElement','HTMLButtonElement','__chime073Audio'];
type Pcm={data:Float32Array;rate:number};
type Started={at:number;tick:number;gain:number;pcm:Pcm};

function wave(url:string):Pcm|null{
 if(!url?.startsWith('data:audio/wav;base64,'))return null;
 const raw=Buffer.from(url.split(',')[1],'base64');
 assert.equal(raw.toString('ascii',0,4),'RIFF');assert.equal(raw.readUInt16LE(22),1);assert.equal(raw.readUInt16LE(34),16);
 return {rate:raw.readUInt32LE(24),data:Float32Array.from({length:raw.readUInt32LE(40)/2},(_,i)=>raw.readInt16LE(44+i*2)/32768)};
}
/** The app synthesizes its own audio. Record the real WAV bytes sent to Howler
 * and the real simultaneous BufferSource starts. The audio device/DOM are mocks,
 * and no claim about a human listener or speaker is made by this test. */
async function scene(invited=true){
 const g=new CampaignGame('low');assert.ok(g.load(entry));g.start();assert.equal(g.journey.keys.length,2);
 const s=g.state,j=g.journey,single:{tick:number;pcm:Pcm;speed:number}[]=[],chord:Started[]=[];
 const listeners=new Map<string,Set<(e:any)=>void>>();
 const page={hidden:false};
 const w={
  addEventListener(k:string,f:(e:any)=>void){let l=listeners.get(k);if(!l)listeners.set(k,l=new Set());l.add(f);},
  removeEventListener(k:string,f:(e:any)=>void){listeners.get(k)?.delete(f);},
  setTimeout(){return 1;},
  fire(k:string,info:object={}){const ev={type:k,isTrusted:invited,repeat:false,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;},...info};
   for(const f of listeners.get(k)??[])f(ev);return ev;}
 };
 const ctx={
  state:'running',currentTime:0,resume:()=>Promise.resolve(),createGain:node,createStereoPanner:node,
  createOscillator(){return {...node(),start(){},stop(){}};},
  createBuffer(_count:number,n:number,rate:number){const data=new Float32Array(n);return {pcm:{data,rate},getChannelData:()=>data};},
  createBufferSource(){return {...node(),buffer:null as {pcm:Pcm}|null,stop(){},start(at:number){
   assert.ok(this.buffer&&this.dest);chord.push({at,tick:s.tick,gain:this.dest.gain.value,pcm:this.buffer.pcm});
  }}}
 };
 class Howl {
  private last:{tick:number;pcm:Pcm;speed:number}|undefined;
  private live=false;
  constructor(private opt:{src:string[]}){}
  state(){return 'loaded';}playing(){return this.live;}
  play(){this.live=true;const pcm=wave(this.opt.src[0]);if(pcm){this.last={tick:s.tick,pcm,speed:0};single.push(this.last);}return single.length;}
  stop(){this.live=false;}unload(){this.live=false;}mute(){}volume(){return .75;}stereo(){}fade(){}
  rate(speed:number){if(this.last)this.last.speed=speed;}
 }
 const previous=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k));
 const restore=()=>globals.forEach((k,i)=>previous[i]?Object.defineProperty(globalThis,k,previous[i]!):Reflect.deleteProperty(globalThis,k));
 set('__chime073Audio',{Howler:{ctx,masterGain:node(),volume(){return 1;},usingWebAudio:true},Howl});
 set('window',w);set('document',page);set('navigator',{userActivation:{isActive:invited},getGamepads:()=>[]});
 for(const k of globals.slice(3,6))set(k,class{});
 // Keep the file runnable under the pinned Node test runner without Vite or
 // installing a browser. No production module is rewritten.
 const howler='data:text/javascript;base64,'+Buffer.from('export const Howler=new Proxy({}, {get:(_,k)=>globalThis.__chime073Audio.Howler[k]}),Howl=class {constructor(o){return new globalThis.__chime073Audio.Howl(o);}};').toString('base64');
 const hook=registerHooks({resolve(spec,context,next){
  if(spec==='howler')return {url:howler,shortCircuit:true};
  try{return next(spec,context);}catch(err){
   if(spec.startsWith('.')&&!/\.[\w]+$/.test(spec))return next(spec+'.ts',context);
   throw err;
  }
 }});
 const {createFieldAudio,voice}=await import('../src/fx/audio.ts');
 hook.deregister();
 const controls=new Controls(()=>s.playing&&!s.paused,()=>{},()=>{}),touch=new PointerSlots(controls),audio=createFieldAudio();
 const sync=()=>{ctx.currentTime=s.tick/60;audio.sync(g);};
 const step=()=>{g.step(controls.frame());sync();};
 const neutral=(n:number)=>{touch.end(1);while(n--)step();};
 const steer=(x:number,z:number)=>{if(!touch.wasStick(1))assert(touch.startStick(1));assert(touch.moveStick(1,x,z));};
 function walk(x:number,z:number,n?:number){
  const h=s.hero;
  for(let i=0;i<240;i++){
   const dx=x-h.x,dz=z-h.z,r=Math.hypot(dx,dz);
   if(n?s.context?.id==='puzzle-'+n:r<.065){neutral(7);return;}
   steer(dx/r,dz/r);step();assert(walkable(island,h,.21,j.flags));
  }
  assert.fail('blocked going to a standing chime');
 }
 const go=(n:1|2|3)=>{walk(goals[n-1][0],goals[n-1][1],n);assert.equal(s.context?.id,'puzzle-'+n);};
 function strike(n:1|2|3,by:'blade'|'E'){
  const before=s.events.at(-1)?.id??0,h=s.hero,b=chimeBody(puzzle[n-1],n)!;
  if(by==='blade'){
   const dx=b.x-h.x,dz=b.z-h.z,r=Math.hypot(dx,dz);
   steer(dx/r,dz/r);assert(touch.startButton(2,'attack','touch'));step();assert(touch.end(2));neutral(24);
  }else{
   assert(w.fire('keydown',{code:'KeyE'}).defaultPrevented);step();w.fire('keyup',{code:'KeyE'});
  }
  const hits=s.events.filter(e=>e.id>before&&e.kind==='chime-strike');
  assert.equal(hits.length,1);assert.equal(hits[0].targetId,'puzzle-'+n);
  if(by==='blade')assert(hits[0].bladeContactAge!==undefined);
  return hits[0];
 }
 const starts=()=>audio.inspect().starts.filter(e=>e.kind.startsWith('chime_'));
 function actualPcm(tick:number,k:ChimeVoice){
  const raw=voice(k).channels[0],match=single.filter(x=>x.tick===tick&&x.pcm.data.length===raw.length);
  assert.equal(match.length,1);assert.equal(match[0].speed,1);
  const wav=match[0].pcm;assert.equal(wav.rate,voice(k).sampleRate);
  for(let i=0;i<raw.length;i++)assert.equal(wav.data[i],(Math.trunc((raw[i]<0?32768:32767)*raw[i])||0)/32768);
  return wav;
 }
 function close(){audio.destroy();controls.dispose();g.dispose();restore();}
 if(invited){w.fire('pointerup',{pointerType:'touch',button:0});audio.unlock();assert(audio.inspect().unlocked);}
 else{audio.unlock();assert(!audio.inspect().unlocked);}
 sync();walk(36.12,-81.16);
 return {g,s,j,go,strike,neutral,starts,actualPcm,chord,voice,ctx,page,audio,sync,close};
}

/** Isolated, windowed PCM spectral measurement, not a perceptual test. */
function magnitude(p:Pcm){
 const n=32768,r=new Float64Array(n),j=new Float64Array(n),source=p.data;
 for(let i=0;i<source.length;i++)r[i]=source[i]*(.5-.5*Math.cos(2*Math.PI*i/(source.length-1)));
 for(let a=1,b=0;a<n;a++){
  let m=n>>1;for(;b&m;m>>=1)b^=m;b^=m;if(a<b)[r[a],r[b]]=[r[b],r[a]];
 }
 for(let l=2;l<=n;l*=2)for(let start=0;start<n;start+=l)for(let a=0;a<l/2;a++){
  const t=-2*Math.PI*a/l,q=start+a,k=q+l/2,c=Math.cos(t),s=Math.sin(t),u=r[k]*c-j[k]*s,v=r[k]*s+j[k]*c;
  r[k]=r[q]-u;j[k]=j[q]-v;r[q]+=u;j[q]+=v;
 }
 return Float64Array.from({length:n/2},(_,i)=>Math.hypot(r[i],j[i]));
}
function fromPcm(p:Pcm,lo=160,hi=1600){
 const spec=magnitude(p),step=p.rate/(2*spec.length);
 let k=Math.ceil(lo/step);
 for(let i=k+1;i<hi/step;i++)if(spec[i]>spec[k])k=i;
 const [left,top,right]=[Math.log(spec[k-1]),Math.log(spec[k]),Math.log(spec[k+1])];
 return (k+.5*(left-right)/(left-2*top+right))*step;
}
test('Three real bronze blade contacts route the original distinct score and one unchanged, simultaneous solved chord',async t=>{
 const a=await scene();
 try{
  const [low,mid,high]=CHIME_VOICES;
  a.go(1);const first=a.strike(1,'blade');
  a.go(2);const second=a.strike(2,'blade');
  a.go(3);const final=a.strike(3,'blade');const free=a.strike(3,'E');
  assert.deepEqual([first.chimeResult,second.chimeResult,final.chimeResult,free.chimeResult],['progress','progress','complete','free']);
  assert.deepEqual(a.starts().map(x=>[x.id,x.kind]),[[first.id,low],[second.id,mid],[final.id,low],[final.id,mid],[final.id,high],[free.id,high]]);
  const frequencies=[a.actualPcm(first.tick,low),a.actualPcm(second.tick,mid),a.actualPcm(free.tick,high)].map(p=>fromPcm(p));
  const expected=[261.6255653,349.2282314,440];
  assert.deepEqual([CHIMES[low].frequency,CHIMES[mid].frequency,CHIMES[high].frequency],expected);
  frequencies.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<.15));
  const intervals=frequencies.slice(1).map((x,i)=>12*Math.log2(x/frequencies[i]));
  assert.ok(intervals.every(x=>x>3.99)); // original fourth and major third, not a retune to fifth-plus-fourth
  assert.equal(a.chord.length,3);assert.equal(new Set(a.chord.map(x=>x.at)).size,1);
  assert.ok(a.chord.every(x=>x.tick===final.tick));
  for(const [i,k] of [low,mid,high].entries())assert.deepEqual(a.chord[i].pcm.data,a.voice(k).channels[0]);
  const n=Math.max(...a.chord.map(x=>x.pcm.data.length));
  let peak=0;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(a.chord.reduce((m,x)=>m+(x.pcm.data[i]??0)*x.gain,0)));
  assert(peak>.5&&peak<1);
  assert(a.j.flags.includes('puzzle:purple-bell')&&!a.j.flags.includes('chest:purple-bell'));assert.equal(a.j.crystals,54);
  t.diagnostic(JSON.stringify({frequencies,intervals,peak,ticks:[first.tick,second.tick,final.tick,free.tick]}));
 }finally{a.close();}
});

test('A real wrong order uses one dissonant PCM and a separate three-note clue without reward or solved chord',async ()=>{
 const a=await scene();
 try{
  a.go(1);assert.equal(a.strike(1,'E').chimeResult,'progress');
  a.go(3);const fail=a.strike(3,'E');assert.equal(fail.chimeResult,'reset');
  const wrong=a.actualPcm(fail.tick,'chime_dissonant');
  assert.ok(Math.abs(fromPcm(wrong,290,328)-311.127)<.15);
  assert.ok(Math.abs(fromPcm(wrong,418,460)-440)<.15);
  a.neutral(102);
  assert.deepEqual(a.starts().filter(x=>x.tick===fail.tick).map(x=>x.kind),['chime_dissonant']);
  const recalls=a.s.events.filter(e=>e.kind==='chime-recall');
  assert.deepEqual(recalls.map(x=>x.targetId),['puzzle-1','puzzle-2','puzzle-3']);
  assert.deepEqual(recalls.map(x=>x.tick-fail.tick),[30,55,80]);
  assert.equal(a.chord.length,0);assert.equal(a.j.puzzles[island],0);assert.equal(a.j.crystals,54);
  assert(!a.j.flags.includes('puzzle:purple-bell'));
 }finally{a.close();}
});
test('Actual strikes still change puzzle logic, but inactive output never starts or replays the notes',async ()=>{
 for(const mode of ['uninvited','muted','volume','hidden','suspended'] as const){
  const a=await scene(mode!=='uninvited');
  try{
   a.go(1);
   if(mode==='muted')a.audio.setMuted(true);
   if(mode==='volume')assert(a.g.command('volume',0));
   if(mode==='hidden')a.page.hidden=true;
   if(mode==='suspended')a.ctx.state='suspended';
   assert.equal(a.strike(1,'E').chimeResult,'progress');
   assert.deepEqual(a.starts(),[],mode);
   if(mode==='muted')a.audio.setMuted(false);
   if(mode==='volume')assert(a.g.command('volume',1));
   if(mode==='hidden')a.page.hidden=false;
   if(mode==='suspended')a.ctx.state='running';
   a.neutral(6);
   assert.deepEqual(a.starts(),[],mode+' must not backfill');
  }finally{a.close();}
 }
});
