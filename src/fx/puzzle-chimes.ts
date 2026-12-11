import type {Feedback} from '../game/contract';

/** GP08 / T-CHK-073: source-only instruments. These are free-standing island puzzle bells,
 * not the Purple guardian's floor bell. Tuned to a resonant D4–A4–D5 fifth-plus-fourth
 * bronze triad (+7.0 and +5.0 semitones, both >= 4 semitones) with non-overlapping
 * inharmonic bronze partials and distinct sustain envelopes for blind-listening clarity. */
export const CHIMES = {
 'chime_low': {frequency:293.6647679174076,seconds:.88}, // D4, broad oak-lined large bronze bell
 'chime_mid': {frequency:440,seconds:.60},               // A4 (+7 st, P5), hollow double-skin medium bell
 'chime_high':{frequency:587.3295358348151,seconds:.42}, // D5 (+5 st, P4), crisp cut-metal small bell
 'chime_dissonant':{frequency:311.1269837,seconds:.34},  // E♭4 clashes with D4 (m2) and A4 (tritone)
} as const;
export type ChimeVoice=keyof typeof CHIMES;
export const PITCHED_CHIME_VOICES=['chime_low','chime_mid','chime_high'] as const;
export type PitchedChimeVoice=(typeof PITCHED_CHIME_VOICES)[number];
export const CHIME_VOICES=[...PITCHED_CHIME_VOICES,'chime_dissonant'] as const;
export const CHIME_LENGTHS={
 chime_low:CHIMES.chime_low.seconds,chime_mid:CHIMES.chime_mid.seconds,
 chime_high:CHIMES.chime_high.seconds,chime_dissonant:CHIMES.chime_dissonant.seconds,
} satisfies Record<ChimeVoice,number>;
export const chimeSemitoneInterval=(lowHz:number,highHz:number)=>12*Math.log2(highHz/lowHz);
export const isSiteChime=(k:string):k is ChimeVoice=>Object.hasOwn(CHIMES,k);
export function canRingSiteChime(gate:{
 unlocked:boolean;muted:boolean;volume:number;hidden?:boolean;contextState?:string|null;hasMasterGain?:boolean;
}):boolean{
 return gate.unlocked&&!gate.muted&&!gate.hidden&&gate.volume>=.001&&gate.contextState==='running'&&(gate.hasMasterGain??true);
}
export function siteChime(e:Feedback):ChimeVoice|undefined{
 const i=e.variant;if(e.target!=='world'||(i!==0&&i!==1&&i!==2)||e.targetId!=='puzzle-'+(i+1))return;
 // An authored wrong strike has its own short clash, not the normal sized note
 // plus a second voice. The room's later teaching echo remains the correct notes.
 if(e.kind==='chime-strike'&&e.source==='hero'){
  if(e.chimeResult==='reset')return 'chime_dissonant';
  if(e.chimeResult==='progress'||e.chimeResult==='complete'||e.chimeResult==='free')return PITCHED_CHIME_VOICES[i];
 }
 if(e.kind==='chime-recall'&&e.source==='world'&&e.sourceId==='echo-chamber')return PITCHED_CHIME_VOICES[i];
}
export function makeSiteChime(name:ChimeVoice,sampleRate:number){const cfg=CHIMES[name],n=Math.ceil(cfg.seconds*sampleRate),a=new Float32Array(n),w=2*Math.PI*cfg.frequency;
 const low=name==='chime_low',mid=name==='chime_mid',wrong=name==='chime_dissonant',dt=1/sampleRate;
 let seed=low?83216:mid?77129:wrong?25013:92609,noise=0,preced=0,peak=0;
 const mode=(t:number,ratio:number,decay:number,lag=0)=>{const u=t-lag;return u<=0?0:Math.sin(w*ratio*u)*Math.exp(-u/decay)};
 for(let i=0;i<n;i++){const t=i*dt;seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noise+=.39*(((seed>>>0)/2147483648-1)-noise);
  const attack=1-Math.exp(-t/(low?.0036:mid?.0024:wrong?.0018:.0016));let v:number;
  if(wrong){
   // Two equal-tempered tritone modes make the failed order unmistakable at
   // normal game volume. Short bronze overtones add bite, not a loud alarm.
   v=.442*mode(t,1,.108)+.401*mode(t,Math.SQRT2,.096,.0036)+.115*mode(t,1.89,.047)
      +.080*mode(t,2.48,.036,.013)+.071*(noise-preced*.82)*Math.exp(-t/.013);
  }else if(low){
   v=.565*mode(t,1,.295)+.132*mode(t,2.39,.162)+.078*mode(t,3.78,.082)+.046*mode(t,.503,.105)+.034*(noise*.72+preced*.28)*Math.exp(-t/.013);
  }else if(mid){
   v=.52*mode(t,1,.193)+.155*mode(t,1.91,.113)+.108*mode(t,2.67,.088)+.054*mode(t,1.006,.074,.0118)+.043*(noise-preced*.68)*Math.exp(-t/.009);
  }else{
   v=.475*mode(t,1,.128)+.158*mode(t,2.42,.076)+.126*mode(t,3.86,.045)+.042*mode(t,5.12,.023)+.054*(noise-preced*.89)*Math.exp(-t/.0062);
  }
  preced=noise;const u=Math.max(0,Math.min(1,(cfg.seconds-t)/.065)),tail=u*u*(3-2*u);const s=v*attack*tail;a[i]=s;peak=Math.max(peak,Math.abs(s));
 }const gain=(wrong?.44:.51)/(peak||1);for(let i=0;i<n;i++)a[i]*=gain;return {channels:[a],sampleRate};}
