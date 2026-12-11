import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import * as T from 'three';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import type {IslandId} from '../src/islands/contract.ts';
import type {GameState} from '../src/game/contract.ts';
import {openDay} from '../src/scene/daylight-palette.ts';

const lookup=registerHooks({resolve(spec,ctx,next){
 try{return next(spec,ctx);}catch(err){
  if((err as NodeJS.ErrnoException).code==='ERR_MODULE_NOT_FOUND'&&/^\.\.?\//.test(spec)&&!spec.split('/').at(-1)?.includes('.'))return next(spec+'.ts',ctx);
  throw err;
 }
}});
const {buildIsle}=await (async()=>{
 try{return await import('../src/scene/campaignLand.ts');}
 finally{lookup.deregister();}
})();
import {
 ECHO_CAVE_LIGHTING,
 ECHO_CAVE_ZONE,
 OUTDOOR_EDGE_POWER,
 echoCaveBlendAt,
 echoCaveWallGlowIntensity,
 echoCaveWeight,
 sampleEchoCaveAtmosphere,
 stepEchoCaveMix,
} from '../src/scene/echoCaveAtmosphere.ts';
import {
 CAVE_FOOTSTEP_RATE,
 DEFAULT_ECHO_CAVE_PARAMS,
 clampEchoCaveParams,
 createEchoCaveAudio,
 synthesizeCaveFootstep,
} from '../src/fx/echo-cave-audio.ts';

const moon=ARCHIPELAGO['moon-shell'];
const caveRoom=moon.rooms.find(r=>r.id==='echo-cave')!;
const marketRoom=moon.rooms.find(r=>r.id==='market')!;
const approachRoute=moon.routes.find(r=>r.id==='tide-maze--echo-cave')!;

function makeState(overrides?:{
 island?:IslandId;
 region?:'land'|'sea'|'arena';
 travel?:'foot'|'boat'|'glide';
 x?:number;
 z?:number;
 speed?:number;
 grounded?:boolean;
 phase?:GameState['hero']['phase'];
 playing?:boolean;
 paused?:boolean;
 epoch?:number;
 tick?:number;
}):GameState{
 return {
  playing:overrides?.playing??true,
  paused:overrides?.paused??false,
  epoch:overrides?.epoch??1,
  tick:overrides?.tick??10,
  elapsed:1.0,
  hero:{
   x:overrides?.x??caveRoom.at.x,
   y:0,
   z:overrides?.z??caveRoom.at.z,
   speed:overrides?.speed??0,
   grounded:overrides?.grounded??true,
   phase:overrides?.phase??'idle',
  },
  journey:{
   island:overrides?.island??'moon-shell',
   region:overrides?.region??'land',
   travel:overrides?.travel??'foot',
  },
 } as GameState;
}

function makeWebAudioFixture(){
 const sources:Array<{buffer:unknown;connected:unknown[];startedAt:number|null;disconnected:boolean;onended:null|(()=>void)}>=[];
 const delays:Array<{delayTime:number;targets:number[];disconnected:boolean}>=[];
 const filters:Array<{type:string;frequency:number;targets:number[];disconnected:boolean}>=[];
 const gains:Array<{value:number;targets:number[];disconnected:boolean;connectedTo:unknown[]}>=[];

 const ctx:any=new EventTarget();
 ctx.state='running';
 ctx.currentTime=1.0;

 ctx.createGain=()=>{
  const g:any={
   context:ctx,
   value:1,
   targets:[] as number[],
   disconnected:false,
   connectedTo:[] as unknown[],
   gain:{
    setValueAtTime(v:number){g.value=v;},
    setTargetAtTime(v:number){g.value=v;g.targets.push(v);},
    cancelScheduledValues(){},
   },
   connect(dest:unknown){g.connectedTo.push(dest);return dest;},
   disconnect(){g.disconnected=true;g.connectedTo.length=0;},
  };
  gains.push(g);
  return g;
 };

 ctx.createDelay=()=>{
  const d:any={
   context:ctx,
   delayTimeValue:0,
   targets:[] as number[],
   disconnected:false,
   delayTime:{
    setValueAtTime(v:number){d.delayTimeValue=v;},
    setTargetAtTime(v:number){d.delayTimeValue=v;d.targets.push(v);},
   },
   connect(dest:unknown){return dest;},
   disconnect(){d.disconnected=true;},
  };
  delays.push({
   get delayTime(){return d.delayTimeValue;},
   get targets(){return d.targets;},
   get disconnected(){return d.disconnected;},
  });
  return d;
 };

 ctx.createBiquadFilter=()=>{
  const f:any={
   context:ctx,
   type:'lowpass',
   freqValue:0,
   targets:[] as number[],
   disconnected:false,
   frequency:{
    setValueAtTime(v:number){f.freqValue=v;},
    setTargetAtTime(v:number){f.freqValue=v;f.targets.push(v);},
   },
   connect(dest:unknown){return dest;},
   disconnect(){f.disconnected=true;},
  };
  filters.push({
   get type(){return f.type;},
   get frequency(){return f.freqValue;},
   get targets(){return f.targets;},
   get disconnected(){return f.disconnected;},
  });
  return f;
 };

 ctx.createBuffer=(channels:number,length:number,sampleRate:number)=>{
  assert.equal(channels,1);
  assert.ok(length>0&&sampleRate>0);
  const data=new Float32Array(length);
  return {getChannelData:()=>data};
 };

 ctx.createBufferSource=()=>{
  const node:any={
   buffer:null,
   playbackRate:{setValueAtTime(){}},
   onended:null as null|(()=>void),
   connected:[] as unknown[],
   startedAt:null as number|null,
   disconnected:false,
   connect(dest:unknown){node.connected.push(dest);return dest;},
   disconnect(){node.disconnected=true;node.connected.length=0;},
   start(when?:number){node.startedAt=when??ctx.currentTime;},
  };
  sources.push(node);
  return node;
 };

 const out={context:ctx} as unknown as AudioNode;
 return {ctx,out,sources,delays,filters,gains};
}

test('T-ISL2-010 zone detection: full weight inside echo-cave, smooth ramp along entry, zero outside and on other islands',()=>{
 // Positive: center & cave landmarks inside echo-cave
 assert.equal(echoCaveBlendAt('moon-shell',caveRoom.at,'land','foot'),1);
 for(const lmId of ['far-bronze-bell','folded-back-stairs']){
  const lm=moon.landmarks.find(l=>l.id===lmId)!;
  assert.equal(echoCaveBlendAt('moon-shell',lm.at,'land','foot'),1,`landmark ${lmId} should be inside echo-cave`);
 }

 // Positive: smooth monotonic transition along the approach route into echo-cave
 const samples:number[]=[];
 for(let i=1;i<approachRoute.points.length;i++){
  const a=approachRoute.points[i-1],b=approachRoute.points[i];
  for(let k=0;k<40;k++){
   const t=k/40;
   samples.push(echoCaveBlendAt('moon-shell',{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},'land','foot'));
  }
 }
 samples.push(echoCaveBlendAt('moon-shell',approachRoute.points.at(-1)!,'land','foot'));
 assert.equal(samples[0],0);
 assert.equal(samples.at(-1),1);
 const midValues=samples.filter(v=>v>0&&v<1);
 assert.ok(midValues.length>=5,'entry feather should have smooth intermediate weights');
 for(let i=1;i<samples.length;i++){
  assert.ok(samples[i]>=samples[i-1]-1e-9,'weight should not drop while approaching cave');
 }

 // Negative: all other moon-shell rooms are outside echo-cave
 for(const r of moon.rooms){
  if(r.id==='echo-cave')continue;
  assert.equal(echoCaveBlendAt('moon-shell',r.at,'land','foot'),0,`room ${r.id} should have zero cave weight`);
 }

 // Negative: other islands, sea, arena, boat, glide, NaN
 for(const other of ['morning-moss','purple-bell','red-maple','wind-lantern','lighthouse-center'] as const){
  assert.equal(echoCaveBlendAt(other,caveRoom.at,'land','foot'),0,`island ${other} must not trigger echo-cave`);
 }
 assert.equal(echoCaveBlendAt('moon-shell',caveRoom.at,'sea','foot'),0);
 assert.equal(echoCaveBlendAt('moon-shell',caveRoom.at,'arena','foot'),0);
 assert.equal(echoCaveBlendAt('moon-shell',caveRoom.at,'land','boat'),0);
 assert.equal(echoCaveBlendAt('moon-shell',caveRoom.at,'land','glide'),0);
 assert.equal(echoCaveBlendAt('moon-shell',{x:NaN,z:caveRoom.at.z},'land','foot'),0);
 assert.equal(echoCaveWeight(makeState({x:caveRoom.at.x,z:caveRoom.at.z})),1);
 assert.equal(echoCaveWeight(makeState({x:marketRoom.at.x,z:marketRoom.at.z})),0);
});

test('T-ISL2-010 lighting & pearlescent wall glow: dims ambient smoothly inside echo-cave and restores outdoor openDay on exit',()=>{
 const outdoor=sampleEchoCaveAtmosphere(0);
 const mid=sampleEchoCaveAtmosphere(.5);
 const indoor=sampleEchoCaveAtmosphere(1);

 // Outdoor baseline matches openDay verbatim with zero cave wall glow
 assert.equal(outdoor.fillPower,openDay.fillPower);
 assert.equal(outdoor.keyPower,openDay.keyPower);
 assert.equal(outdoor.edgePower,OUTDOOR_EDGE_POWER);
 assert.equal(outdoor.sky,openDay.sky);
 assert.equal(outdoor.mist,openDay.mist);
 assert.equal(outdoor.wallEmissiveIntensity,0);
 assert.equal(echoCaveWallGlowIntensity(0,2.5),0);

 // Positive: entering echo-cave smoothly dims ambient/key lighting & boosts pale cyan pearlescent glow
 assert.ok(indoor.fillPower<mid.fillPower&&mid.fillPower<outdoor.fillPower,'ambient fillPower must dim smoothly');
 assert.ok(indoor.keyPower<mid.keyPower&&mid.keyPower<outdoor.keyPower,'directional keyPower must dim smoothly');
 assert.ok(indoor.edgePower<outdoor.edgePower,'rim edgePower must soften inside cave');
 assert.ok(indoor.wallEmissiveIntensity>mid.wallEmissiveIntensity&&mid.wallEmissiveIntensity>0,'cave wall emissive glow must rise smoothly');
 assert.equal(indoor.wallEmissive,ECHO_CAVE_LIGHTING.wallEmissive);

 // Verify pale cyan hue (green & blue channels clearly higher than red)
 const pearl=new T.Color(indoor.wallEmissive);
 assert.ok(pearl.g>pearl.r&&pearl.b>pearl.r,'wall glow must be pale cyan');
 assert.ok(echoCaveWallGlowIntensity(1,1.0)>0);

 // Smooth temporal enter & exit without overshoot
 let mix=0;
 for(let i=0;i<60;i++){
  const next=stepEchoCaveMix(mix,1,1/30);
  assert.ok(next>=mix&&next<=1);
  mix=next;
 }
 assert.ok(mix>.99,'mix should converge close to 1 after entering');
 for(let i=0;i<120;i++){
  const next=stepEchoCaveMix(mix,0,1/30);
  assert.ok(next<=mix&&next>=0);
  mix=next;
 }
 assert.equal(mix,0,'mix must smoothly restore to exact 0 after leaving');

 // Geometry split: moon-shell builds dedicated echo-cave wall geometry; other islands do not
 const moonMesh=buildIsle('moon-shell');
 const mossMesh=buildIsle('morning-moss');
 try{
  assert.ok(moonMesh.caveWalls,'moon-shell must build dedicated caveWalls geometry');
  assert.ok(moonMesh.caveWalls.getAttribute('position').count>60,'echo-cave shell walls should contain real geometry');
  assert.equal(mossMesh.caveWalls,undefined,'other islands must not create echo-cave wall geometry');
 }finally{
  moonMesh.solid.dispose();moonMesh.caveWalls?.dispose();moonMesh.plants.dispose();moonMesh.emit.dispose();moonMesh.wet.dispose();
  mossMesh.solid.dispose();mossMesh.plants.dispose();mossMesh.emit.dispose();mossMesh.wet.dispose();
 }
});

test('T-ISL2-010 audio synthesis & safety bounds: non-clipping footstep PCM and bounded delay/feedback parameters',()=>{
 const a=synthesizeCaveFootstep(CAVE_FOOTSTEP_RATE).channels[0];
 const b=synthesizeCaveFootstep(CAVE_FOOTSTEP_RATE).channels[0];
 assert.deepEqual(a,b,'footstep synthesis must be deterministic');
 let peak=0,sum=0,power=0;
 for(let i=0;i<a.length;i++){
  peak=Math.max(peak,Math.abs(a[i]));
  sum+=a[i];
  power+=a[i]*a[i];
 }
 const rms=Math.sqrt(power/a.length);
 assert.ok(peak>.08&&peak<.90,`footstep peak (${peak}) must be audible and non-clipping`);
 assert.ok(rms>.02&&rms<.35,`footstep rms (${rms}) should stay soft`);
 assert.ok(Math.abs(sum/a.length)<.01,'footstep PCM should have negligible DC offset');
 assert.ok(Math.abs(a.at(-1)!)<1e-4,'footstep PCM should taper cleanly to zero');

 // Extreme parameter clamping prevents feedback runaway / clipping
 const safe=clampEchoCaveParams({
  delayTime:5.0,
  secondaryDelayTime:.01,
  feedback:1.5,
  dampingHz:99999,
  maxWetGain:2.0,
  footstepGain:3.0,
  swingEchoSendGain:3.0,
 });
 assert.ok(safe.feedback<=.58&&safe.feedback<1,'feedback must be strictly capped below 1');
 assert.ok(safe.maxWetGain<=.45,'wet gain must be safely bounded');
 assert.ok(safe.delayTime>=.06&&safe.delayTime<=.45);
 assert.ok(safe.secondaryDelayTime>=.10&&safe.secondaryDelayTime<=.65);
 assert.ok(safe.dampingHz>=600&&safe.dampingHz<=4200);
});

test('T-ISL2-010 WebAudio echo: footsteps & sword swings add soft cave echo inside echo-cave and stop cleanly on exit',()=>{
 const fx=makeWebAudioFixture();
 const audio=createEchoCaveAudio(err=>assert.fail(String(err)));
 const s=makeState({x:caveRoom.at.x,z:caveRoom.at.z,speed:2.4,phase:'walk',tick:20});

 // Positive: entering echo-cave activates echo bus with expected controllable params
 audio.sync(s,fx.out);
 let info=audio.inspect();
 assert.equal(info.active,true);
 assert.equal(info.weight,1);
 assert.equal(info.wetGain,DEFAULT_ECHO_CAVE_PARAMS.maxWetGain);
 assert.equal(info.feedback,DEFAULT_ECHO_CAVE_PARAMS.feedback);
 assert.equal(info.delayTime,DEFAULT_ECHO_CAVE_PARAMS.delayTime);
 assert.equal(info.secondaryDelayTime,DEFAULT_ECHO_CAVE_PARAMS.secondaryDelayTime);
 assert.equal(info.dampingHz,DEFAULT_ECHO_CAVE_PARAMS.dampingHz);
 assert.equal(fx.delays.length,2,'two delay taps (primary + diffuse secondary)');
 assert.equal(fx.filters.length,1,'low-pass damping filter inside feedback loop');
 assert.equal(fx.filters[0].type,'lowpass');

 // Positive: walking inside echo-cave triggers automatic footstep with echo
 fx.ctx.currentTime+=.35;
 s.hero.x+=.85;
 s.tick=40;
 audio.sync(s,fx.out);
 info=audio.inspect();
 assert.equal(info.footstepEchoCount,1,'walking a full stride inside echo-cave triggers echoed footstep');
 assert.equal(info.lastTriggerKind,'footstep');
 assert.equal(info.lastTriggerTick,40);
 assert.equal(fx.sources.length,1);
 assert.equal(fx.sources[0].connected.length,2,'footstep feeds both dry out and wet cave echo bus');

 // Positive: sword swing inside echo-cave triggers wet echo send (dry handled by Howler)
 s.tick=55;
 const swung=audio.triggerSwing(s,fx.out,1.02);
 assert.equal(swung,true);
 info=audio.inspect();
 assert.equal(info.swingEchoCount,1);
 assert.equal(info.lastTriggerKind,'swing');
 assert.equal(info.lastTriggerTick,55);
 assert.equal(fx.sources.length,2);
 assert.equal(fx.sources[1].connected.length,1,'sword swing feeds wet cave echo send without doubling dry');

 // Positive: controllable parameters update cleanly
 audio.setParams({delayTime:.21,feedback:.42,dampingHz:1500});
 info=audio.inspect();
 assert.equal(info.delayTime,.21);
 assert.equal(info.feedback,.42);
 assert.equal(info.dampingHz,1500);

 // Negative: leaving echo-cave to market restores dry outdoor state & disconnects bus
 const beforeCount=fx.sources.length;
 Object.assign(s.hero,marketRoom.at);
 s.tick=90;
 audio.sync(s,fx.out);
 info=audio.inspect();
 assert.equal(info.active,false);
 assert.equal(info.weight,0);
 assert.equal(info.wetGain,0);
 assert.equal(info.feedback,0);
 assert.ok(fx.delays.every(d=>d.disconnected),'delay nodes must disconnect when leaving echo-cave');

 // Negative: footsteps & sword swings outside cave or on other islands produce zero echo
 assert.equal(audio.triggerFootstep(s,fx.out),false);
 assert.equal(audio.triggerSwing(s,fx.out),false);
 const otherIsland=makeState({island:'morning-moss',x:ECHO_CAVE_ZONE.center.x,z:ECHO_CAVE_ZONE.center.z,speed:2.5,phase:'walk'});
 audio.sync(otherIsland,fx.out);
 assert.equal(audio.triggerFootstep(otherIsland,fx.out),false);
 assert.equal(audio.triggerSwing(otherIsland,fx.out),false);
 assert.equal(fx.sources.length,beforeCount,'no echo sources may leak outside echo-cave');

 // Negative: pausing or sea/arena state silences active cave bus cleanly
 Object.assign(s.hero,caveRoom.at);
 audio.sync(s,fx.out);
 assert.equal(audio.inspect().active,true);
 s.paused=true;
 audio.sync(s,fx.out);
 assert.equal(audio.inspect().active,false);
 s.paused=false;
 s.journey!.region='arena';
 audio.sync(s,fx.out);
 assert.equal(audio.inspect().active,false);

 audio.destroy();
});
