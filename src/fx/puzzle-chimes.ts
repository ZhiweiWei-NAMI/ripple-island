import type {Feedback} from '../game/contract';

/** GP08: source-only instruments. These are free-standing island puzzle bells, not the
 * Purple guardian's floor bell. There is no timer, pitch guessing, MIDI, sample URI,
 * camera effect or ability to change puzzle state in this file. */
export const CHIMES = {
 'site-low': {frequency:261.6255653,seconds:.84}, // C4, broad oak-lined bronze
 'site-mid': {frequency:349.2282314,seconds:.60}, // F4, hollow double skin
 'site-high':{frequency:440,seconds:.43}           // A4, small cut metal edge
} as const;
export type ChimeVoice=keyof typeof CHIMES;
const voices=['site-low','site-mid','site-high'] as const;
export const isSiteChime=(k:string):k is ChimeVoice=>k==='site-low'||k==='site-mid'||k==='site-high';
export function siteChime(e:Feedback):ChimeVoice|undefined{
 const name:string=e.kind,i=e.variant;if((name!=='chime-strike'||e.source!=='hero')&&(name!=='chime-recall'||e.source!=='world'))return;
 if(e.target!=='world'||![0,1,2].includes(i)||e.targetId!=='puzzle-'+(i+1))return;return voices[i];
}
export function makeSiteChime(name:ChimeVoice,sampleRate:number){const cfg=CHIMES[name],n=Math.ceil(cfg.seconds*sampleRate),a=new Float32Array(n),w=2*Math.PI*cfg.frequency;
 const low=name==='site-low',mid=name==='site-mid',dt=1/sampleRate;let seed=low?83216:mid?77129:92609,noise=0,preced=0,peak=0;
 const mode=(t:number,ratio:number,decay:number,lag=0)=>{const u=t-lag;return u<=0?0:Math.sin(w*ratio*u)*Math.exp(-u/decay)};
 for(let i=0;i<n;i++){const t=i*dt;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noise+=.39*(((seed>>>0)/2147483648-1)-noise);
  const attack=1-Math.exp(-t/(low?.0034:mid?.0024:.0018));let v:number;
  if(low){v=.55*mode(t,1,.271)+.118*mode(t,2.39,.154)+.074*mode(t,3.78,.080)+.042*mode(t,.503,.088)+.035*(noise*.71+preced*.29)*Math.exp(-t/.012);}
  else if(mid){v=.51*mode(t,1,.193)+.155*mode(t,1.91,.113)+.11*mode(t,2.67,.090)+.052*mode(t,1.006,.072,.0118)+.043*(noise-preced*.68)*Math.exp(-t/.009);}
  else{v=.465*mode(t,1,.133)+.16*mode(t,2.77,.081)+.143*mode(t,4.14,.048)+.044*mode(t,5.28,.024)+.056*(noise-preced*.89)*Math.exp(-t/.0065);}
  preced=noise;const u=Math.max(0,Math.min(1,(cfg.seconds-t)/.065)),tail=u*u*(3-2*u);const s=v*attack*tail;a[i]=s;peak=Math.max(peak,Math.abs(s));
 }const gain=.51/(peak||1);for(let i=0;i<n;i++)a[i]*=gain;return {channels:[a],sampleRate};}
