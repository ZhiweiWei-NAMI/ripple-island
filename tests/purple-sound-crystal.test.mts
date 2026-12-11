import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {len,readyPhysics} from '../src/game/physics.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {gatherClaimBatch,gatherClaimVoice,gatheringLand,isGatherPickup} from '../src/fx/gather-claim.ts';
import {createPurpleCrystalHum,fillPurpleCrystalHum,purpleCrystalClaim,purpleCrystalHumGain,PURPLE_HUM_MAX,PURPLE_HUM_RATE,PURPLE_HUM_FRAMES} from '../src/fx/purple-crystal-audio.ts';
import {PURPLE_SOUND_SITE as site,placePurpleCrystalSight,readPurpleCrystalSight} from '../src/islands/purple-bell/sound-crystal.ts';
import {groundHeight,roomAt} from '../src/islands/world.ts';
import {purpleCrystalPaper,PURPLE_CRYSTAL_MESH,PURPLE_SOCKET_MESH} from '../src/scene/purpleCrystalPaper.ts';
import {input,route,goSite} from './route-tools.ts';
const earned=JSON.parse(readFileSync(new URL('./fixtures/purple-heavy-before-award.json',import.meta.url),'utf8'));
await readyPhysics();
const start=(book=earned)=>{const g=new CampaignGame('low');assert.ok(g.load(book));g.start();return g;};
const nudge=(g:CampaignGame,x:number,z:number)=>{route(g,{x:site.x+x,z:site.z+z},.10);for(let i=0;i<7;i++)g.step(input());};
const E=()=>input({edges:new Set(['interact'])});
function harvest(g:CampaignGame){const s=g.state,before=s.tick;g.step(E());const e=s.events.at(-1)!;return {e,b:gatherClaimBatch(s,before,s.epoch,gatheringLand(s)!)};}

test('earned forge route: far E does nothing; near E emits only one localized 12 purple crystal + 8 crystals; repeat and cold E cannot replay',()=>{
 const g=start(),s=g.state,j=g.journey;
 try{
  assert.deepEqual(j.keys,['morning-moss','moon-shell']);assert.equal(j.room,'中段锻钟室');assert.equal(j.materials['purple-bell'],0);
  assert.equal(j.gathered.includes('purple-bell'),false);assert.equal(purpleCrystalHumGain(s),0);
  nudge(g,1.76,-.05);assert.ok(len(s.hero,site)>1.65);assert.notEqual(s.context?.id,'resource');
  const pre=purpleCrystalHumGain(s);assert.ok(pre>0&&pre<.10);
  g.step(E());assert.equal(j.crystals,40);assert.equal(readReceipt(s),null);
  nudge(g,.77,-.06);assert.equal(s.context?.id,'resource');assert.equal(s.context?.label,'采集紫音晶');assert.ok(len(s.hero,site)<.90);
  assert.ok(purpleCrystalHumGain(s)>pre+.06);
  const {e,b}=harvest(g);assert.ok(isGatherPickup(e));assert.deepEqual([e.x,e.z],[site.x,site.z]);assert.equal(gatherClaimVoice(s,e,b),'purple-crystal-claim');
  assert.deepEqual(readReceipt(s)?.lines,[{item:{kind:'material',island:'purple-bell'},quantity:12},{item:{kind:'crystal'},quantity:8}]);
  assert.deepEqual([j.materials['purple-bell'],j.crystals],[12,48]);assert.equal(purpleCrystalHumGain(s),0);
  const r=readReceipt(s)?.id;for(let i=0;i<3;i++)g.step(E());
  assert.equal(s.events.filter(isGatherPickup).length,1);assert.equal(readReceipt(s)?.id,r);assert.equal(gatherClaimVoice(s,e,b),undefined);
  const book=JSON.parse(JSON.stringify(g.diary())),q=start(book);
  try{const s=q.state;assert.equal(purpleCrystalHumGain(s),0);assert.equal(s.context?.id,undefined);q.step(E());
   assert.deepEqual([q.journey.materials['purple-bell'],q.journey.crystals],[12,48]);assert.equal(readReceipt(s),null);
   assert.equal(s.events.filter(isGatherPickup).length,0);assert.equal(gatherClaimVoice(s,e,b),undefined);
  }finally{q.dispose();}
 }finally{g.dispose();}
});

test('the real slate mesh has a recessed empty cavity; only the actual A053-inspired prisms vibrate and disappear',()=>{
 const g=start(),s=g.state,m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),paper=purpleCrystalPaper(m,m);
 try{
  assert.equal(roomAt('purple-bell',site),'中段锻钟室');assert.deepEqual(paper.root.position.toArray(),[site.x,groundHeight('purple-bell',site),site.z]);
  assert.equal(paper.root.getObjectByName(PURPLE_CRYSTAL_MESH),paper.oreBody);assert.equal(paper.root.getObjectByName(PURPLE_SOCKET_MESH),paper.socket);
  nudge(g,.77,-.06);paper.present(s,false);const before=paper.oreBody.quaternion.clone();
  for(let i=0;i<8;i++)g.step(input());paper.present(s,false);assert.ok(before.angleTo(paper.oreBody.quaternion)>.016);
  assert.ok(paper.oreBody.visible);assert.equal(paper.oreBody.position.y,.156);
  paper.present(s,true);assert.ok(paper.oreBody.quaternion.equals(new T.Quaternion()));
  paper.root.updateMatrixWorld(true);const shown=new T.Box3().setFromObject(paper.oreBody),base=new T.Box3().setFromObject(paper.socket);
  assert.ok(shown.max.y-base.max.y>.66);assert.ok(shown.max.x-shown.min.x>.66);
  const lightToHeavy=shown.getSize(new T.Vector3());assert.ok(lightToHeavy.y>lightToHeavy.z*2.1);
  assert.ok(paper.oreBody.geometry.getAttribute('position').count>400,'independent folded prism faces, not an octahedron marker');
  const fromTop=(x:number)=>{const r=new T.Raycaster(new T.Vector3(site.x+x,4,site.z),new T.Vector3(0,-1,0));return r.intersectObject(paper.socket,false)[0]?.point.y;};
  assert.ok(fromTop(0)!-paper.root.position.y<.095);assert.ok(fromTop(.36)!-fromTop(0)!>.15);
  const clear=placePurpleCrystalSight(s,paper.sight);assert.deepEqual(readPurpleCrystalSight(s),paper.sight);clear();assert.equal(readPurpleCrystalSight(s),undefined);
  harvest(g);paper.present(s,false);assert.equal(paper.oreBody.visible,false);assert.equal(paper.socket.visible,true);assert.equal(fromTop(0)!-paper.root.position.y<.095,true);
  const q=start(g.diary());try{paper.present(q.state,false);assert.ok(!paper.oreBody.visible&&paper.socket.visible);}finally{q.dispose();}
 }finally{paper.dispose();m.dispose();g.dispose();}
});

const rms=(data:Float32Array)=>Math.sqrt(data.reduce((p,v)=>p+v*v,0)/data.length);
function magnitude(data:Float32Array,hz:number,rate:number){let a=0,b=0;for(let i=0;i<data.length;i++){const u=2*Math.PI*hz*i/rate;a+=data[i]*Math.cos(u);b+=data[i]*Math.sin(u);}return Math.hypot(a,b)*2/data.length;}
test('small native PCM resonance loops continuously; separate harvest voice is nonzero, short, and not a bell pitch',()=>{
 const loop=new Float32Array(PURPLE_HUM_FRAMES);fillPurpleCrystalHum(loop);
 assert.ok(rms(loop)>.136&&rms(loop)<.19);
 const crossing=loop[0]-loop.at(-1)!; // Compare derivatives, not the naturally nonzero adjacent sample increment.
 for(const flank of [loop.at(-1)!-loop.at(-2)!,loop[1]-loop[0]])assert.ok(Math.abs(crossing-flank)<.004);
 assert.ok(magnitude(loop,246.5,PURPLE_HUM_RATE)>.19);assert.ok(magnitude(loop,369.5,PURPLE_HUM_RATE)>.053);
 for(const hz of [261.626,349.228,440])assert.ok(magnitude(loop,hz,PURPLE_HUM_RATE)<.005);
 const {channels,sampleRate}=purpleCrystalClaim(22050);const data=channels[0];assert.ok(rms(data)>.048&&rms(data)<.13);
 assert.equal((data.length/sampleRate).toFixed(3),'0.226');assert.equal(Math.abs(data[0]),0);assert.equal(Math.abs(data.at(-1)!),0);
 assert.ok(rms(data.slice(0,1200))>rms(data.slice(-1200))*8);
});
function webAudio(){
 const log:string[]=[],buffers:Float32Array[]=[],started:{loop:boolean;ended:boolean;params:number[]}[]=[];
 let gainTarget=0;
 const ctx={state:'running',currentTime:0,createBuffer(_n:number,frames:number,rate:number){assert.equal(rate,PURPLE_HUM_RATE);const pcm=new Float32Array(frames);buffers.push(pcm);return {getChannelData:()=>pcm};},
  createGain(){return {connect:()=>log.push('gain-connected'),disconnect:()=>log.push('gain-disconnected'),gain:{setValueAtTime:()=>{},setTargetAtTime:(x:number)=>{gainTarget=x;},cancelScheduledValues:()=>{},linearRampToValueAtTime:(to:number)=>{assert.equal(to,0);log.push('release');}}};},
  createBufferSource(){const n={loop:false,ended:false,params:[] as number[],connect:()=>log.push('source-connected'),disconnect:()=>log.push('source-disconnected'),start(){started.push(n);},stop(t?:number){n.params.push(t??-1);},onended:null as null|(()=>void)};return n;},
  addEventListener:()=>{},removeEventListener:()=>{},
 };
 return {ctx,out:{context:ctx} as unknown as AudioNode,log,buffers,started,gainTarget:()=>gainTarget};
}
test('running output receives precisely one live looping source; collection or pause retires it, never churning beside an empty socket',()=>{
 const g=start(),s=g.state,native=webAudio(),mix=createPurpleCrystalHum(e=>{throw e;});
 try{
  mix.sync(s,native.out);assert.equal(native.started.length,0);
  nudge(g,1.76,-.05);mix.sync(s,null);assert.equal(native.started.length,0);
  mix.sync(s,native.out);assert.ok(mix.inspect().active);assert.equal(native.started.length,1);assert.equal(native.started[0].loop,true);
  const low=native.gainTarget();assert.ok(low>0&&low<.1);nudge(g,.77,-.06);mix.sync(s,native.out);
  assert.ok(native.gainTarget()>low+.06&&native.gainTarget()<PURPLE_HUM_MAX);assert.equal(native.started.length,1);assert.equal(native.buffers.length,1);
  g.pause(true);const a=native.ctx.currentTime;mix.sync(s,native.out);assert.ok(mix.inspect().retiring);assert.deepEqual(native.started[0].params,[a+.055]);
  g.pause(false);mix.sync(s,native.out);assert.equal(native.started.length,1);
  native.ctx.currentTime+=.060;mix.sync(s,native.out);assert.equal(native.started.length,2);assert.ok(native.log.includes('source-disconnected'));assert.equal(native.buffers.length,1);
  const {e,b}=harvest(g);mix.sync(s,native.out);assert.equal(gatherClaimVoice(s,e,b),'purple-crystal-claim');
  assert.equal(mix.inspect().lastStopTick,s.tick);assert.equal(mix.inspect().active,false);assert.ok(mix.inspect().retiring);
  for(let i=0;i<78;i++){native.ctx.currentTime+=1/60;g.step(i%6===0?E():input());mix.sync(s,native.out);}
  assert.deepEqual([mix.inspect().starts,mix.inspect().stops],[2,2]);assert.ok(!mix.inspect().active&&!mix.inspect().retiring);
  assert.equal(gatherClaimVoice(s,e,b),undefined);assert.ok(g.load(g.diary()));g.start();mix.sync(s,native.out);assert.equal(native.started.length,2);
 }finally{mix.destroy();g.dispose();}
});

test('other real resource still selects its original claim, not the purple sound',()=>{
 const g=new CampaignGame('low');g.start();
 try{goSite(g,'resource');const {e,b}=harvest(g);assert.equal(gatherClaimVoice(g.state,e,b),'claim');assert.equal(purpleCrystalHumGain(g.state),0);}
 finally{g.dispose();}
});
