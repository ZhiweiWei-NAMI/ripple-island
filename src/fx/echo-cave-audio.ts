import type {GameState} from '../game/contract.ts';
import {echoCaveWeight} from '../scene/echoCaveAtmosphere.ts';

const TAU=Math.PI*2;
export const CAVE_FOOTSTEP_RATE=22050;
export const CAVE_FOOTSTEP_SECONDS=.096;

export interface EchoCaveAudioParams{
 /** Primary cave slapback delay time in seconds (clamped [0.06, 0.45]). */
 readonly delayTime:number;
 /** Secondary diffuse shell reflection delay time in seconds (clamped [0.10, 0.65]). */
 readonly secondaryDelayTime:number;
 /** Feedback loop gain strictly < 0.6 so echoes decay softly without clipping. */
 readonly feedback:number;
 /** Low-pass damping cutoff (Hz) inside the feedback loop for warm stone reflections. */
 readonly dampingHz:number;
 /** Maximum wet echo return gain at full cave depth (clamped [0, 0.45]). */
 readonly maxWetGain:number;
 /** Dry cave stone footstep gain (clamped [0, 0.50]). */
 readonly footstepGain:number;
 /** Wet send gain for sword swings inside the cave (clamped [0, 0.50]). */
 readonly swingEchoSendGain:number;
}

export const DEFAULT_ECHO_CAVE_PARAMS:EchoCaveAudioParams=Object.freeze({
 delayTime:.165,
 secondaryDelayTime:.275,
 feedback:.36,
 dampingHz:1850,
 maxWetGain:.28,
 footstepGain:.24,
 swingEchoSendGain:.34,
});

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v));

export function clampEchoCaveParams(partial?:Partial<EchoCaveAudioParams>):EchoCaveAudioParams{
 const p={...DEFAULT_ECHO_CAVE_PARAMS,...partial};
 return {
  delayTime:clamp(Number.isFinite(p.delayTime)?p.delayTime:DEFAULT_ECHO_CAVE_PARAMS.delayTime,.06,.45),
  secondaryDelayTime:clamp(Number.isFinite(p.secondaryDelayTime)?p.secondaryDelayTime:DEFAULT_ECHO_CAVE_PARAMS.secondaryDelayTime,.10,.65),
  feedback:clamp(Number.isFinite(p.feedback)?p.feedback:DEFAULT_ECHO_CAVE_PARAMS.feedback,0,.58),
  dampingHz:clamp(Number.isFinite(p.dampingHz)?p.dampingHz:DEFAULT_ECHO_CAVE_PARAMS.dampingHz,600,4200),
  maxWetGain:clamp(Number.isFinite(p.maxWetGain)?p.maxWetGain:DEFAULT_ECHO_CAVE_PARAMS.maxWetGain,0,.45),
  footstepGain:clamp(Number.isFinite(p.footstepGain)?p.footstepGain:DEFAULT_ECHO_CAVE_PARAMS.footstepGain,0,.50),
  swingEchoSendGain:clamp(Number.isFinite(p.swingEchoSendGain)?p.swingEchoSendGain:DEFAULT_ECHO_CAVE_PARAMS.swingEchoSendGain,0,.50),
 };
}

/** Synthesizes a short, soft, non-clipping stone footstep suitable for cave acoustics. */
export function synthesizeCaveFootstep(sampleRate=CAVE_FOOTSTEP_RATE):{channels:[Float32Array];sampleRate:number}{
 const n=Math.ceil(sampleRate*CAVE_FOOTSTEP_SECONDS);
 const out=new Float32Array(n);
 let seed=0x3c91a45;
 let low=0,mid=0,ph=0;
 const fadeOut=Math.max(1,sampleRate*.012);
 for(let i=0;i<n;i++){
  const t=i/sampleRate;
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const raw=(seed>>>0)/2147483648-1;
  low+=.12*(raw-low);
  mid+=.42*(raw-mid);
  ph+=TAU*(148+190*Math.exp(-t/.011))/sampleRate;
  const thud=.34*Math.sin(ph)*(1-Math.exp(-t/.0016))*Math.exp(-t/.020);
  const grit=.26*(mid-low)*(1-Math.exp(-t/.0012))*Math.exp(-t/.014);
  const tap=.14*Math.sin(TAU*680*t)*(1-Math.exp(-t/.0009))*Math.exp(-t/.009);
  const edge=clamp((n-1-i)/fadeOut,0,1);
  out[i]=Math.tanh(thud+grit+tap)*.82*edge;
 }
 return {channels:[out],sampleRate};
}

/** Fallback swing transient if no external swing PCM buffer was registered. */
function synthesizeSwingFallback(sampleRate=CAVE_FOOTSTEP_RATE):{channels:[Float32Array];sampleRate:number}{
 const n=Math.ceil(sampleRate*.183);
 const out=new Float32Array(n);
 let seed=0x7712b31;
 let low=0,mid=0,hi=0,ph=0;
 for(let i=0;i<n;i++){
  const t=i/sampleRate;
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const raw=(seed>>>0)/2147483648-1;
  low+=.10*(raw-low);mid+=.37*(raw-mid);hi+=.73*(raw-hi);
  const u=clamp((t-.051)/.125,0,1),edge=Math.sin(Math.PI*u)**1.7;
  ph+=TAU*(1570+1880*Math.sin(Math.PI*u))/sampleRate;
  const v=.145*(hi-low)*edge+.026*Math.sin(ph)*edge+.033*(mid-low)*(1-Math.exp(-t/.0012))*Math.exp(-t/.008);
  out[i]=Math.tanh(v)*clamp((n-1-i)/(sampleRate*.006),0,1);
 }
 return {channels:[out],sampleRate};
}

type EchoBus={
 ctx:BaseAudioContext;
 out:AudioNode;
 input:GainNode;
 delayA:DelayNode;
 delayB:DelayNode;
 filter:BiquadFilterNode;
 feedback:GainNode;
 secondary:GainNode;
 wetReturn:GainNode;
 wetTarget:number;
};

export interface EchoCaveAudioInspection{
 readonly active:boolean;
 readonly weight:number;
 readonly wetGain:number;
 readonly delayTime:number;
 readonly secondaryDelayTime:number;
 readonly feedback:number;
 readonly dampingHz:number;
 readonly footstepEchoCount:number;
 readonly swingEchoCount:number;
 readonly lastTriggerKind:'footstep'|'swing'|null;
 readonly lastTriggerTick:number;
}

const WEIGHT_THRESHOLD=.005;
const RAMP_TAU=.065;
const STRIDE_METERS=.78;
const STEP_COOLDOWN_SEC=.28;

/** WebAudio feedback-delay cave echo processor for footsteps and sword swings inside echo-cave.
 * Strictly gated to Moon Shell Island's echo-cave; smoothly restores dry outdoor state on exit. */
export function createEchoCaveAudio(
 report:(reason:unknown)=>void,
 initialParams?:Partial<EchoCaveAudioParams>
){
 let params=clampEchoCaveParams(initialParams);
 let bus:EchoBus|null=null;
 let failed:BaseAudioContext|null=null;
 let dead=false;
 let weight=0;
 let epoch=-1;
 let lastX=NaN,lastZ=NaN,strideDist=0,lastStepTime=-10;
 let footstepPcm:{samples:Float32Array;sampleRate:number}|null=null;
 let swingPcm:{samples:Float32Array;sampleRate:number}|null=null;
 let footstepBuf:AudioBuffer|null=null,footstepOwner:BaseAudioContext|null=null;
 let swingBuf:AudioBuffer|null=null,swingOwner:BaseAudioContext|null=null;
 let footstepEchoCount=0,swingEchoCount=0;
 let lastTriggerKind:'footstep'|'swing'|null=null,lastTriggerTick=-1;

 function dropBus(b:EchoBus){
  b.ctx.removeEventListener('statechange',onStateChange);
  for(const n of [b.input,b.delayA,b.delayB,b.filter,b.feedback,b.secondary,b.wetReturn]){
   try{n.disconnect();}catch{/* already disconnected */}
  }
  if(bus===b)bus=null;
 }

 function onStateChange(){
  if(bus&&bus.ctx.state!=='running')silence(true);
 }

 function ensureBus(out:AudioNode):EchoBus|null{
  const ctx=out.context;
  if(dead||!ctx||ctx.state!=='running'||ctx===failed)return null;
  if(bus&&(bus.out!==out||bus.ctx!==ctx))dropBus(bus);
  if(bus)return bus;
  try{
   const now=ctx.currentTime;
   const input=ctx.createGain();
   const delayA=ctx.createDelay(1.0);
   const delayB=ctx.createDelay(1.0);
   const filter=ctx.createBiquadFilter();
   const feedback=ctx.createGain();
   const secondary=ctx.createGain();
   const wetReturn=ctx.createGain();

   input.gain.setValueAtTime(1,now);
   delayA.delayTime.setValueAtTime(params.delayTime,now);
   delayB.delayTime.setValueAtTime(params.secondaryDelayTime,now);
   filter.type='lowpass';
   filter.frequency.setValueAtTime(params.dampingHz,now);
   feedback.gain.setValueAtTime(params.feedback,now);
   secondary.gain.setValueAtTime(.45,now);
   wetReturn.gain.setValueAtTime(0,now);

   input.connect(delayA);
   input.connect(delayB);
   delayA.connect(filter);
   filter.connect(feedback);
   feedback.connect(delayA);
   filter.connect(wetReturn);
   delayB.connect(secondary);
   secondary.connect(wetReturn);
   wetReturn.connect(out);

   ctx.addEventListener('statechange',onStateChange);
   bus={ctx,out,input,delayA,delayB,filter,feedback,secondary,wetReturn,wetTarget:0};
   return bus;
  }catch(err){
   failed=ctx;
   report(err);
   return null;
  }
 }

 function updateBusParams(b:EchoBus,w:number){
  const now=b.ctx.currentTime;
  const wet=w>WEIGHT_THRESHOLD?clamp(w*params.maxWetGain,0,.45):0;
  const fb=w>WEIGHT_THRESHOLD?params.feedback:0;
  if(Math.abs(wet-b.wetTarget)>.0004||(wet===0&&b.wetTarget!==0)){
   b.wetTarget=wet;
   b.wetReturn.gain.setTargetAtTime(wet,now,RAMP_TAU);
   b.feedback.gain.setTargetAtTime(fb,now,RAMP_TAU);
  }
  b.delayA.delayTime.setTargetAtTime(params.delayTime,now,RAMP_TAU);
  b.delayB.delayTime.setTargetAtTime(params.secondaryDelayTime,now,RAMP_TAU);
  b.filter.frequency.setTargetAtTime(params.dampingHz,now,RAMP_TAU);
 }

 function getBuffer(ctx:BaseAudioContext,kind:'footstep'|'swing'):AudioBuffer{
  if(kind==='footstep'){
   if(!footstepPcm){
    const s=synthesizeCaveFootstep(CAVE_FOOTSTEP_RATE);
    footstepPcm={samples:s.channels[0],sampleRate:s.sampleRate};
   }
   if(!footstepBuf||footstepOwner!==ctx){
    footstepBuf=ctx.createBuffer(1,footstepPcm.samples.length,footstepPcm.sampleRate);
    footstepBuf.getChannelData(0).set(footstepPcm.samples);
    footstepOwner=ctx;
   }
   return footstepBuf;
  }
  if(!swingPcm){
   const s=synthesizeSwingFallback(CAVE_FOOTSTEP_RATE);
   swingPcm={samples:s.channels[0],sampleRate:s.sampleRate};
  }
  if(!swingBuf||swingOwner!==ctx){
   swingBuf=ctx.createBuffer(1,swingPcm.samples.length,swingPcm.sampleRate);
   swingBuf.getChannelData(0).set(swingPcm.samples);
   swingOwner=ctx;
  }
  return swingBuf;
 }

 function playEchoedSource(
  b:EchoBus,
  kind:'footstep'|'swing',
  dryGainVal:number,
  wetSendVal:number,
  rate:number,
  tick:number
 ):boolean{
  try{
   const ctx=b.ctx,now=ctx.currentTime;
   const src=ctx.createBufferSource();
   src.buffer=getBuffer(ctx,kind);
   src.playbackRate.setValueAtTime(clamp(rate,.82,1.18),now);

   const nodes:AudioNode[]=[src];
   if(dryGainVal>.001){
    const dry=ctx.createGain();
    dry.gain.setValueAtTime(clamp(dryGainVal,0,.55),now);
    src.connect(dry);
    dry.connect(b.out);
    nodes.push(dry);
   }
   if(wetSendVal>.001){
    const send=ctx.createGain();
    send.gain.setValueAtTime(clamp(wetSendVal,0,.55),now);
    src.connect(send);
    send.connect(b.input);
    nodes.push(send);
   }
   src.onended=()=>{
    src.onended=null;
    for(const n of nodes)try{n.disconnect();}catch{/* already disconnected */}
   };
   src.start(now);
   if(kind==='footstep')footstepEchoCount++;
   else swingEchoCount++;
   lastTriggerKind=kind;
   lastTriggerTick=tick;
   return true;
  }catch(err){
   failed=b.ctx;
   silence(true);
   report(err);
   return false;
  }
 }

 function setSwingBuffer(samples:Float32Array,sampleRate:number){
  swingPcm={samples,sampleRate};
  swingBuf=null;
  swingOwner=null;
 }

 function setParams(partial:Partial<EchoCaveAudioParams>){
  params=clampEchoCaveParams({...params,...partial});
  if(bus&&bus.ctx.state==='running')updateBusParams(bus,weight);
 }

 function silence(hard=false){
  weight=0;
  strideDist=0;
  lastX=NaN;
  lastZ=NaN;
  if(!bus)return;
  const b=bus;
  if(hard||b.ctx.state!=='running'){
   dropBus(b);
   return;
  }
  const now=b.ctx.currentTime;
  b.wetTarget=0;
  b.wetReturn.gain.cancelScheduledValues(now);
  b.wetReturn.gain.setValueAtTime(0,now);
  b.feedback.gain.cancelScheduledValues(now);
  b.feedback.gain.setValueAtTime(0,now);
  dropBus(b);
 }

 function triggerFootstep(s:GameState,out:AudioNode|null,rate=1):boolean{
  const w=out&&s.playing&&!s.paused?echoCaveWeight(s):0;
  if(w<=WEIGHT_THRESHOLD||!out)return false;
  const b=ensureBus(out);
  if(!b)return false;
  weight=w;
  updateBusParams(b,w);
  const stepDry=params.footstepGain*(.65+.35*w);
  const stepWet=params.footstepGain*w;
  return playEchoedSource(b,'footstep',stepDry,stepWet,rate,s.tick);
 }

 function triggerSwing(s:GameState,out:AudioNode|null,rate=1):boolean{
  const w=out&&s.playing&&!s.paused?echoCaveWeight(s):0;
  if(w<=WEIGHT_THRESHOLD||!out)return false;
  const b=ensureBus(out);
  if(!b)return false;
  weight=w;
  updateBusParams(b,w);
  // Dry swing is already played by Howler; feed only the controlled wet echo send.
  return playEchoedSource(b,'swing',0,params.swingEchoSendGain*w,rate,s.tick);
 }

 function sync(s:GameState,out:AudioNode|null){
  const ctx=out?.context;
  if(dead||!s.playing||s.paused||!out||!ctx||ctx.state!=='running'){
   silence();
   return;
  }
  if(epoch!==s.epoch){
   epoch=s.epoch;
   strideDist=0;
   lastX=s.hero.x;
   lastZ=s.hero.z;
   lastStepTime=-10;
   if(bus)silence(true);
  }
  const w=echoCaveWeight(s);
  weight=w;
  if(w<=WEIGHT_THRESHOLD){
   if(bus)silence();
   else{strideDist=0;lastX=s.hero.x;lastZ=s.hero.z;}
   return;
  }
  const b=ensureBus(out);
  if(!b)return;
  updateBusParams(b,w);

  const h=s.hero,j=s.journey;
  const walking=!!j&&j.region==='land'&&j.travel==='foot'&&h.grounded&&h.speed>.35&&(h.phase==='walk'||h.phase==='idle');
  if(!walking){
   lastX=h.x;lastZ=h.z;
   return;
  }
  if(Number.isFinite(lastX)&&Number.isFinite(lastZ)){
   const moved=Math.hypot(h.x-lastX,h.z-lastZ);
   if(moved<2.5)strideDist+=moved;
  }
  lastX=h.x;lastZ=h.z;
  const now=b.ctx.currentTime;
  if(strideDist>=STRIDE_METERS&&now-lastStepTime>=STEP_COOLDOWN_SEC){
   strideDist%=STRIDE_METERS;
   lastStepTime=now;
   const jitter=.96+((s.tick%5)-2)*.018;
   playEchoedSource(b,'footstep',params.footstepGain*(.65+.35*w),params.footstepGain*w,jitter,s.tick);
  }
 }

 function destroy(){
  dead=true;
  silence(true);
  footstepBuf=null;footstepOwner=null;
  swingBuf=null;swingOwner=null;
  failed=null;
 }

 function inspect():EchoCaveAudioInspection{
  const active=!!bus&&weight>WEIGHT_THRESHOLD;
  return {
   active,
   weight,
   wetGain:active?clamp(weight*params.maxWetGain,0,.45):0,
   delayTime:params.delayTime,
   secondaryDelayTime:params.secondaryDelayTime,
   feedback:active?params.feedback:0,
   dampingHz:params.dampingHz,
   footstepEchoCount,
   swingEchoCount,
   lastTriggerKind,
   lastTriggerTick,
  };
 }

 return {sync,triggerFootstep,triggerSwing,setSwingBuffer,setParams,silence,destroy,inspect};
}
