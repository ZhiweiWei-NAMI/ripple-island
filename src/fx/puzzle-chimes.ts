import type {Feedback} from '../game/contract';

/** GP08: source-only instruments. These are free-standing island puzzle bells, not the
 * Purple guardian's floor bell. There is no timer, pitch guessing, MIDI, sample URI,
 * camera effect or ability to change puzzle state in this file. */
export const CHIMES = {
 'chime_low': {frequency:261.6255653,seconds:.84}, // C4, broad oak-lined bronze
 'chime_mid': {frequency:349.2282314,seconds:.60}, // F4, hollow double skin
 'chime_high':{frequency:440,seconds:.43},          // A4, small cut metal edge
 'chime_dissonant':{frequency:311.1269837,seconds:.34}, // E♭4 clashes with A4, then dies away
} as const;
export type ChimeVoice=keyof typeof CHIMES;
const voices=['chime_low','chime_mid','chime_high'] as const;
export const CHIME_VOICES=[...voices,'chime_dissonant'] as const;
export const CHIME_LENGTHS={
 chime_low:CHIMES.chime_low.seconds,chime_mid:CHIMES.chime_mid.seconds,
 chime_high:CHIMES.chime_high.seconds,chime_dissonant:CHIMES.chime_dissonant.seconds,
} satisfies Record<ChimeVoice,number>;
export const isSiteChime=(k:string):k is ChimeVoice=>Object.hasOwn(CHIMES,k);
export function siteChime(e:Feedback):ChimeVoice|undefined{
 const i=e.variant;if(e.target!=='world'||(i!==0&&i!==1&&i!==2)||e.targetId!=='puzzle-'+(i+1))return;
 // An authored wrong strike has its own short clash, not the normal sized note
 // plus a second voice. The room's later teaching echo remains the correct notes.
 if(e.kind==='chime-strike'&&e.source==='hero'){
  if(e.chimeResult==='reset')return 'chime_dissonant';
  if(e.chimeResult==='progress'||e.chimeResult==='complete'||e.chimeResult==='free')return voices[i];
 }
 if(e.kind==='chime-recall'&&e.source==='world'&&e.sourceId==='echo-chamber')return voices[i];
}
export function makeSiteChime(name:ChimeVoice,sampleRate:number){const cfg=CHIMES[name],n=Math.ceil(cfg.seconds*sampleRate),a=new Float32Array(n),w=2*Math.PI*cfg.frequency;
 const low=name==='chime_low',mid=name==='chime_mid',wrong=name==='chime_dissonant',dt=1/sampleRate;
 let seed=low?83216:mid?77129:wrong?25013:92609,noise=0,preced=0,peak=0;
 const mode=(t:number,ratio:number,decay:number,lag=0)=>{const u=t-lag;return u<=0?0:Math.sin(w*ratio*u)*Math.exp(-u/decay)};
 for(let i=0;i<n;i++){const t=i*dt;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noise+=.39*(((seed>>>0)/2147483648-1)-noise);
  const attack=1-Math.exp(-t/(low?.0034:mid?.0024:.0018));let v:number;
  if(wrong){
   // Two equal-tempered tritone modes make the failed order unmistakable at
   // normal game volume. Short bronze overtones add bite, not a loud alarm.
   v=.442*mode(t,1,.108)+.401*mode(t,Math.SQRT2,.096,.0036)+.115*mode(t,1.89,.047)
      +.080*mode(t,2.48,.036,.013)+.071*(noise-preced*.82)*Math.exp(-t/.013);
  }else if(low){v=.55*mode(t,1,.271)+.118*mode(t,2.39,.154)+.074*mode(t,3.78,.080)+.042*mode(t,.503,.088)+.035*(noise*.71+preced*.29)*Math.exp(-t/.012);}
  else if(mid){v=.51*mode(t,1,.193)+.155*mode(t,1.91,.113)+.11*mode(t,2.67,.090)+.052*mode(t,1.006,.072,.0118)+.043*(noise-preced*.68)*Math.exp(-t/.009);}
  else{v=.465*mode(t,1,.133)+.16*mode(t,2.77,.081)+.143*mode(t,4.14,.048)+.044*mode(t,5.28,.024)+.056*(noise-preced*.89)*Math.exp(-t/.0065);}
  preced=noise;const u=Math.max(0,Math.min(1,(cfg.seconds-t)/.065)),tail=u*u*(3-2*u);const s=v*attack*tail;a[i]=s;peak=Math.max(peak,Math.abs(s));
 }const gain=(wrong?.44:.51)/(peak||1);for(let i=0;i<n;i++)a[i]*=gain;return {channels:[a],sampleRate};}
