import type {GameState} from '../game/contract.ts';
import {PURPLE_SOUND_ISLAND as island,PURPLE_SOUND_SITE as node,purpleCrystalFull} from '../islands/purple-bell/sound-crystal.ts';

const TAU=2*Math.PI;
export const PURPLE_HUM_RATE=12000,PURPLE_HUM_FRAMES=24000,PURPLE_HUM_MAX=.174;
export const PURPLE_CLAIM_SECONDS=.226;
const clamp=(v:number)=>Math.max(0,Math.min(v,1));
/** Audible only near this live node. A closed quarry cannot idle-hum. */
export function purpleCrystalHumGain(s:GameState){
 const j=s.journey;
 if(!s.playing||s.paused||j?.island!==island||j.region!=='land'||j.travel!=='foot'||j.transition||!purpleCrystalFull(j))return 0;
 const u=clamp((2.45-Math.hypot(node.x-s.hero.x,node.z-s.hero.z))/(2.45-.58));
 return PURPLE_HUM_MAX*u*u*(3-2*u);
}
/** Integer cycle counts across two seconds: no click at the loop wrap. Neither
 * a bell strike nor the score; a small breath and a fine vibration side band. */
export function fillPurpleCrystalHum(out:Float32Array){
 for(let i=0;i<out.length;i++){
   const p=TAU*i/out.length,breath=.78+.11*Math.cos(4*p)+.058*Math.cos(7*p+.21);
   out[i]=breath*(.256*Math.sin(493*p+.09*Math.sin(8*p))+.077*Math.sin(739*p+.24)+.036*Math.sin(1146*p+.71));
 }
}
/** A single papery release and a soft downward glass resonance, no reward
 * chord. The source is the accepted gather transaction, not proximity. */
export function purpleCrystalClaim(rate:number){
 const n=Math.ceil(rate*PURPLE_CLAIM_SECONDS),data=new Float32Array(n);let p=0,seed=23491,low=0;
 for(let i=0;i<n;i++){
   const t=i/rate;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
   const noise=(seed>>>0)/2147483648-1;low+=.23*(noise-low);
   p+=TAU*(690+118*Math.exp(-t/.039))/rate;
   const edge=clamp((n-1-i)/(rate*.016));
   const body=(1-Math.exp(-t/.0035))*(.226*Math.sin(p)*Math.exp(-t/.061)+.083*Math.sin(2.02*p)*Math.exp(-t/.033)+.029*Math.sin(2.88*p)*Math.exp(-t/.017));
   data[i]=edge*Math.tanh(body+.101*(noise-low)*(1-Math.exp(-t/.0025))*Math.exp(-t/.010));
 }
 return {channels:[data],sampleRate:rate};
}

type Sound={source:AudioBufferSourceNode;gain:GainNode;out:AudioNode;epoch:number;since:number;from:number;to:number;end:number};
const RAMP=.055,CHASE=.080;
const current=(b:Sound,now:number)=>{
 const raw=b.to+(b.from-b.to)*Math.exp(-Math.max(0,now-b.since)/CHASE);
 return Number.isFinite(raw)?Math.max(0,Math.min(PURPLE_HUM_MAX,raw)):0;
};
/** One short, native WebAudio loop. Created only on the running, gesture-owned master graph. */
export function createPurpleCrystalHum(report:(err:unknown)=>void){
 let b:Sound|null=null,cache:AudioBuffer|null=null,owner:BaseAudioContext|null=null,failed:BaseAudioContext|null=null,dead=false;
 let starts=0,stops=0,lastStartTick=-1,lastStopTick=-1,tick=-1;
 function drop(v:Sound){
   v.source.onended=null;v.out.context.removeEventListener('statechange',changed);v.source.disconnect();v.gain.disconnect();if(b===v)b=null;
 }
 function changed(){if(b&&b.out.context.state!=='running')silence(true);}
 function silence(hard=false){
   if(!b)return;const v=b,ctx=v.out.context,now=ctx.currentTime;
   if(hard||ctx.state!=='running'||!Number.isFinite(now)){
     if(!v.end){stops++;lastStopTick=tick;}
     try{v.source.stop();}catch{/* Already detached by the audio device. */}
     drop(v);return;
   }
   if(v.end){if(now>=v.end)drop(v);return;}
   v.end=now+RAMP;stops++;lastStopTick=tick;
   const g=v.gain.gain;g.cancelScheduledValues(now);g.setValueAtTime(current(v,now),now);g.linearRampToValueAtTime(0,v.end);v.source.stop(v.end);
 }
 function sync(s:GameState,out:AudioNode|null){
   tick=s.tick;const ctx=out?.context,target=out?purpleCrystalHumGain(s):0;
   if(dead||!out||!ctx||ctx.state!=='running'||target<.0007){silence();return;}
   if(b&&(b.out!==out||b.epoch!==s.epoch||b.end)){silence(b.out!==out||b.epoch!==s.epoch);if(b)return;}
   if(ctx===failed)return;
   try{
     const now=ctx.currentTime;
     if(!Number.isFinite(now)){silence(true);return;}
     if(!b){
       if(!cache||owner!==ctx){cache=ctx.createBuffer(1,PURPLE_HUM_FRAMES,PURPLE_HUM_RATE);fillPurpleCrystalHum(cache.getChannelData(0));owner=ctx;}
       const source=ctx.createBufferSource(),gain=ctx.createGain();const v={source,gain,out,epoch:s.epoch,since:now,from:0,to:0,end:0};b=v;
       source.buffer=cache;source.loop=true;gain.gain.setValueAtTime(0,now);source.connect(gain);gain.connect(out);
       source.onended=()=>{if(b===v)drop(v);};ctx.addEventListener('statechange',changed);source.start();starts++;lastStartTick=tick;
     }
     const clampedTarget=Math.max(0,Math.min(PURPLE_HUM_MAX,target));
     if(Math.abs(clampedTarget-b.to)>.0003){b.from=current(b,now);b.to=clampedTarget;b.since=now;b.gain.gain.setTargetAtTime(clampedTarget,now,CHASE);}
   }catch(err){failed=ctx;silence(true);report(err);}
 }
 const destroy=()=>{dead=true;silence(true);cache=null;owner=null;failed=null;};
 return {sync,silence,destroy,inspect:()=>({active:!!b&&!b.end,retiring:!!b&&!!b.end,gain:b&&!b.end?b.to:0,starts,stops,lastStartTick,lastStopTick})};
}
