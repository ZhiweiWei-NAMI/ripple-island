import {BellBreathGate} from '../game/bell-parcel.ts';
import {offkeyConch} from './offkey-conch.ts';
import type {VoyageEdge,VoyageSurface} from '../presentation/voyage-surfaces';
import {keeperSpeech,type KeeperSpeech} from '../game/npc-dialogue';
import {FOLEY_LENGTHS,KEEPER_VOICE,NPC_SYLLABLE_PROFILES,createInkVoiceClock,chestFoley,moonDrainFoley,isIslandFoley,islandVoice,npc_syllable,type IslandFoley,type NpcSyllableOptions,type NpcSyllableProfile} from './island-foley';
export {NPC_SYLLABLE_PROFILES,npc_syllable,type NpcSyllableOptions,type NpcSyllableProfile};
import {createBreakReadyGate,heldBreak} from './break-charge';
import {clapperSeconds,copperLoad,strikesHangingCopper,isPlantedBellSound,isBronzeStop} from './clapper-contact';
import {coverNib,cutTap,blades,type BladeNib} from './cover-nib';
import {Howl,Howler,type HowlOptions} from 'howler';
import type {GameState,Runtime,Feedback} from '../game/contract';
import {MUSIC} from './music-inline';
import {CHIME_LENGTHS,CHIME_VOICES,isSiteChime,makeSiteChime,siteChime,type ChimeVoice} from './puzzle-chimes';
import {completesChimePhrase,createSolvedChimes,SOLVED_PITCHES} from './solved-chimes';
import { SiteNoteWindow } from './site-note-window';
import {canWakeAudio,onAudioActivation} from './audio-activation';
import {createHeadwindBed} from './headwind-bed';
import {gatherClaimVoice,isGatherPickup,type GatherClaimBatch} from './gather-claim';
import {createPurpleCrystalHum,purpleCrystalClaim,PURPLE_CLAIM_SECONDS} from './purple-crystal-audio';
import {createLateWarning,startWarningTone,type WarningStart} from './late-warning';

/* Original little score: a four-bar headland hum and a separate, metered lantern dance.
   Notes and microfoley are synthesized into memory exactly once. Howler's Web Audio
   data-WAV path decodes the base64 bytes directly: no assets, fetch, XHR or CDNs.
   No Howl/AudioContext is created by this module before the caller's real gesture. */
const TAU=Math.PI*2,FS=16000,SFX_FS=22050;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const rng=(s:number)=>()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return(s>>>0)/4294967296};
const hz=(m:number)=>440*2**((m-69)/12);
function waveURL(channels:Float32Array[],sampleRate:number){const samples=channels[0].length,ch=channels.length,b=new Uint8Array(44+samples*ch*2),v=new DataView(b.buffer);const word=(at:number,s:string)=>{for(let j=0;j<s.length;j++)b[at+j]=s.charCodeAt(j)};word(0,'RIFF');v.setUint32(4,b.length-8,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,ch,true);v.setUint32(24,sampleRate,true);v.setUint32(28,sampleRate*ch*2,true);v.setUint16(32,ch*2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,samples*ch*2,true);for(let j=0,k=44;j<samples;j++)for(let c=0;c<ch;c++,k+=2){const f=clamp(channels[c][j],-1,1);v.setInt16(k,(f<0?32768:32767)*f,true)}let binary='';for(let s=0;s<b.length;s+=8192)binary+=String.fromCharCode(...b.subarray(s,s+8192));return 'data:audio/wav;base64,'+btoa(binary)}
type Instrument='felt'|'reed'|'thumb'|'drum'|'tick';
export function score(mode:'approach'|'arena'){
 const fight=mode==='arena',beat=fight?.52:.66,n=Math.round(16*beat*FS),L=new Float32Array(n),R=new Float32Array(n),rnd=rng(fight?81291:30091);let lp=0,deep=0;
 for(let i=0;i<n;i++){const t=i/FS,w=i/n*TAU;lp+=.056*((rnd()*2-1)-lp);deep+=.0055*(lp-deep);const sea=(lp-deep*.8)*(.014+.018*(.5-.5*Math.cos(2*w)));const hum=(Math.sin(TAU*hz(38)*t)*.009+Math.sin(TAU*hz(45)*t)*.0045)*(.62-.22*Math.cos(w));const edge=clamp(i/48)*clamp((n-1-i)/52);L[i]=(hum+sea)*edge;R[i]=(hum+sea*.77)*edge;}
 function note(at:number,midi:number,dur:number,amp:number,ins:Instrument,pan=0){const start=Math.floor(at*beat*FS),samples=Math.ceil(dur*beat*FS),f=hz(midi),l=.72-.27*pan,r=.72+.27*pan;let lo=0,ph=0;
  for(let j=0;j<samples;j++){const t=j/FS,u=j/samples,env=Math.sin(Math.PI*.5*clamp((samples-j)/(.08*FS))),noise=rnd()*2-1;lo+=.28*(noise-lo);let a=0;
    if(ins==='felt'){const damp=Math.exp(-t/(dur*beat*.24));ph+=TAU*f/FS;a=(Math.sin(ph)+.41*Math.sin(ph*2.003)*Math.exp(-t/.20)+.15*Math.sin(ph*3.014)*Math.exp(-t/.075))*damp*(1-Math.exp(-t/.004))+.12*lo*Math.exp(-t/.009)}
    else if(ins==='reed'){ph+=TAU*f*(1+.0025*Math.sin(TAU*4.1*t))/FS;a=(Math.sin(ph)+.20*Math.sin(2*ph)+.075*Math.sin(3*ph))*(1-Math.exp(-t/.11))*Math.exp(-t/(dur*beat*.56))*(.92+.08*Math.sin(6*t))}
    else if(ins==='thumb'){ph+=TAU*f*(1+.018*Math.exp(-t/.016))/FS;a=(Math.sin(ph)+.32*Math.sin(ph*1.98)*Math.exp(-t/.11))*(1-Math.exp(-t/.005))*Math.exp(-t/(dur*beat*.29))}
    else if(ins==='drum'){ph+=TAU*(47+83*Math.exp(-t/.029))/FS;a=(.87*Math.sin(ph)*Math.exp(-t/.092)+.46*lo*Math.exp(-t/.017))*(1-Math.exp(-t/.003))}
    else{ph+=TAU*f/FS;a=(lo+.28*Math.sin(ph)*Math.exp(-t/.008))*Math.exp(-t/.017)*(1-Math.exp(-t/.002))}
    a*=amp*env;const k=(start+j)%n;L[k]+=a*l;R[k]+=a*r;if(ins==='felt'||ins==='reed'){const echo=(k+Math.round(.28*beat*FS))%n;L[echo]+=.12*a*r;R[echo]+=.16*a*l;}}
 }
 if(!fight){
  // Call and space for the waves; answered one octave down at the fourth bar.
  for(const [t,m,d,v,p] of [[0,62,1.8,.165,-.16],[1.5,69,1.35,.108,.27],[2.75,67,1.7,.104,-.08],[4.5,65,1.6,.14,.21],[6.25,69,.8,.076,.31],[7,72,1.55,.112,-.24],[8.5,69,1.45,.119,.24],[10,67,1.4,.108,-.28],[11,64,.80,.08,.2],[12,62,2.12,.145,-.18],[14.5,57,1.4,.084,.21]])note(t,m,d,v,'felt',p);
  for(const [t,m,d] of [[.15,50,3.3],[4.08,53,2.9],[8.15,48,3.1],[12.08,50,3.1]])note(t,m,d,.056,'reed',-.20);
  for(const [t,m] of [[0,38],[4,41],[8,36],[12,38],[14,45]])note(t,m,1.8,.108,'thumb',.02);
 }else{
  // The same D–A–G contour in a clipped 3+3+2 rowing rhythm, rather than a generic combat drone.
  for(let bar=0;bar<4;bar++){const root=[38,41,36,38][bar];for(const [b,v] of [[0,.23],[1.5,.14],[3,.175]])note(bar*4+b,root,.56,v,'drum');for(const [b,v] of [[.5,.095],[2,.083],[2.75,.054],[3.5,.079]])note(bar*4+b,bar%2?77:74,.24,v,'tick',bar%2?.29:-.23);for(const [b,off,len] of [[0,0,1.12],[1.5,7,.6],[3,0,.63]])note(bar*4+b,root+off,len,.128,'thumb',-.18)}
  for(const [t,m,d] of [[.74,62,.62],[1.5,69,.86],[2.75,67,.61],[4.0,65,1.22],[5.5,72,.85],[6.75,69,1.10],[8.75,67,.67],[9.5,62,.88],[11,60,.70],[12,62,1.12],[13.5,57,.62],[14.5,64,.67],[15.25,62,.75]])note(t,m,d,.112,'felt',.21);
  note(6.9,53,1.6,.044,'reed',-.27);note(14.8,50,1.12,.047,'reed',-.29);
 }
 return {channels:[L,R],sampleRate:FS};
}
export type PackMenuVoice='ui_open'|'ui_tab';
export type QuestDoneSound=Readonly<{from:string;to:string;epoch:number;tick:number}>;
type Voice='offkey-conch'|'purple-crystal-claim'|PackMenuVoice|'fox-lament'|'tea-empty'|'ui_close'|'ui_deny'|'quest_done'|'ui_equip'|'npc_syllable'|IslandFoley|'clapper-load'|'swing'|'hit'|'parry'|'block'|'interrupt'|'hurt'|'slam'|'dodge'|'claim'|'warn'|'claw-clack'|'wind'|'breeze'|'tide'|'reflect'|'pearl'|'heavy-ready'|'strain'|'heavy'|'shell'|'ember'|'wick'|'unfold'|'settle'|'updraft'|'bell-lo'|'bell-hi'|'bronze-stop'|'stump-snap'|'slate-knock'|ChimeVoice|BladeNib;
export const UI_TACTILE_VOICES=['ui_open','ui_close','ui_tab','ui_equip','ui_deny','npc_syllable','quest_done'] as const;
export type UiTactileVoice=(typeof UI_TACTILE_VOICES)[number];
type KeeperInkPulse=NonNullable<ReturnType<ReturnType<typeof createInkVoiceClock>>>;
const uiOneShots=UI_TACTILE_VOICES.filter(k=>k!=='npc_syllable');
export type NpcSyllableHint=Readonly<{speaker?:string;pitch?:number;seed?:number}>;
export type UiSfxOptions=Readonly<{tick?:number;volume?:number;gain?:number;pan?:number;rate?:number;semantic?:"hat_preview";face?:"guide"|"diary"|"quests"|"settings";hint?:string|NpcSyllableHint}>;
const UI_VOLUME:Readonly<Record<UiTactileVoice,number>>={ui_open:.51,ui_close:.49,ui_tab:.43,ui_equip:.67,ui_deny:.57,npc_syllable:.48,quest_done:.61};
function hashSpeaker(name:string){let h=2166136261>>>0;for(let i=0;i<name.length;i++){h^=name.charCodeAt(i);h=Math.imul(h,16777619)>>>0;}return h>>>0;}
function parseNpcHint(hint?:string|NpcSyllableHint){
 if(typeof hint==='string')return {speaker:hint.trim().toLowerCase()||'default',pitch:1,seed:undefined};
 return {speaker:(hint?.speaker??'').trim().toLowerCase()||'default',pitch:clamp(hint?.pitch??1,.65,1.55),seed:hint?.seed};
}
export function resolveNpcSyllableRate(hint?:string|NpcSyllableHint,random:()=>number=Math.random):{voice:Voice;rate:number;speaker:string}{
 const {speaker,pitch,seed}=parseNpcHint(hint);
 const next=seed===undefined?random:rng((seed^hashSpeaker(speaker)^0x9e3779b9)||1);
 const jitter=(next()*2-1)*.07;
 if(Object.hasOwn(KEEPER_VOICE,speaker)){
  const k=speaker as keyof typeof KEEPER_VOICE;
  return {voice:KEEPER_VOICE[k].voice,rate:clamp((1+jitter)*pitch,.72,1.45),speaker};
 }
 const h=hashSpeaker(speaker);
 const baseRate=speaker==='default'?1:.86+((h%31)/30)*.30;
 return {voice:'npc_syllable',rate:clamp((baseRate+jitter)*pitch,.72,1.45),speaker};
}
export function synthesizeNpcSyllable(hint?:string|NpcSyllableHint,sampleRate=SFX_FS){
 const {speaker,pitch,seed}=parseNpcHint(hint);
 const preset=Object.hasOwn(KEEPER_VOICE,speaker)?KEEPER_VOICE[speaker as keyof typeof KEEPER_VOICE]:null;
 const h=hashSpeaker(speaker);
 const r=rng((seed===undefined?(h^0x517cc1b7):(seed^h^0x9e3779b9))||1);
 const jitter=seed===undefined?0:(r()*2-1)*.07;
 const baseHz=preset?preset.hz:speaker==='default'?468:340+((h%341));
 const seconds=preset?preset.seconds:lengths.npc_syllable;
 const overtone=preset?preset.O:.24+((h>>>8)%13)*.01;
 const bend=preset?preset.bend:.11+((h>>>16)%8)*.01;
 const f0=clamp(baseHz*(1+jitter)*pitch,180,1280);
 const n=Math.ceil(sampleRate*seconds),a=new Float32Array(n);
 let ph=0,noise=0,soft=0;
 const fadeOut=Math.max(1,sampleRate*.008);
 for(let i=0;i<n;i++){
  const t=i/sampleRate,raw=r()*2-1;
  noise+=.46*(raw-noise);soft+=.14*(raw-soft);
  ph+=TAU*f0*(1+bend*(Math.exp(-t/.016)-.24))/sampleRate;
  const env=i===0?0:(1-Math.exp(-t/.0032))*Math.exp(-t/(seconds*.42));
  const v=(.38*(.80*Math.sin(ph)+overtone*Math.sin((speaker==='bell'?2.31:2)*ph)+.065*Math.sin(3*ph))+.048*(noise-soft))*env;
  a[i]=Math.tanh(v)*clamp((n-1-i)/fadeOut);
 }
 return {channels:[a] as [Float32Array],sampleRate,pitch:f0,speaker};
}
const lengths:Record<Voice,number>={'purple-crystal-claim':PURPLE_CLAIM_SECONDS,'offkey-conch':.58,'fox-lament':.538,'tea-empty':.164,ui_open:.164,ui_tab:.113,ui_close:.137,ui_deny:.199,npc_syllable:.062,quest_done:.337,ui_equip:.246,...FOLEY_LENGTHS,'clapper-load':clapperSeconds,swing:.183,hit:.139,parry:.285,block:.139,interrupt:.236,hurt:.150,slam:.307,dodge:.143,claim:.440,warn:.202,'claw-clack':.215,wind:.290,breeze:.152,tide:.35,reflect:.19,pearl:.21,'heavy-ready':.236,strain:.15,heavy:.32,shell:.27,ember:.35,wick:.19,unfold:.31,settle:.20,updraft:.31,'bell-lo':.60,'bell-hi':.51,'bronze-stop':.205,'stump-snap':.228,'slate-knock':.146,...blades,...CHIME_LENGTHS};
export function voice(kind:Voice){if(kind==='npc_syllable'){const s=synthesizeNpcSyllable(undefined,SFX_FS);return {channels:s.channels,sampleRate:s.sampleRate};}if(kind==='purple-crystal-claim')return purpleCrystalClaim(SFX_FS);if(kind==='offkey-conch')return offkeyConch(SFX_FS);if(isIslandFoley(kind))return islandVoice(kind,SFX_FS);if(kind==='clapper-load')return copperLoad(SFX_FS);if(kind==='blade-wood'||kind==='blade-stone')return cutTap(kind,SFX_FS);if(isSiteChime(kind))return makeSiteChime(kind,SFX_FS);const n=Math.ceil(SFX_FS*lengths[kind]),a=new Float32Array(n),r=rng((kind.charCodeAt(0)<<14)^(kind.length*96117));let low=0,mid=0,hi=0,ph=0;const env=(t:number,d:number,atk=.0012)=>t<0?0:(1-Math.exp(-t/atk))*Math.exp(-t/d);const tone=(t:number,f:number,d:number,atk=.001)=>t<0?0:Math.sin(TAU*f*t)*env(t,d,atk);
 for(let i=0;i<n;i++){const t=i/SFX_FS,x=r()*2-1;low+=.10*(x-low);mid+=.37*(x-mid);hi+=.73*(x-hi);let v=0;
  switch(kind){case 'swing':{const u=clamp((t-.051)/.125),edge=Math.sin(Math.PI*u)**1.7;ph+=TAU*(1570+1880*Math.sin(Math.PI*u))/SFX_FS;v=.145*(hi-low)*edge+.026*Math.sin(ph)*edge+.033*(mid-low)*env(t,.008);break}
   case 'tea-empty':{
    // Two dry knocks from a folded hollow shell; no liquid tone and no reward chord.
    const b=t-.055, tap=(u:number)=>.34*tone(u,388,.019,.0014)+.17*tone(u,827,.012)+.09*tone(u,1363,.008);
    v=tap(t)+.60*tap(b)+.16*(hi-low)*(env(t,.013)+.50*env(b,.009));break;
   }
   case 'hit':ph+=TAU*(88+165*Math.exp(-t/.016))/SFX_FS;v=.49*Math.sin(ph)*env(t,.026)+.37*(hi-low)*env(t,.007,.00045)+.17*tone(t,612,.015);break;
   case 'parry':v=.22*(hi-low)*env(t,.005,.0005)+.24*tone(t,1102,.060)+.16*tone(t,1875,.039)+.085*tone(t,2739,.028)+.09*tone(t-.018,892,.059);break;
   case 'block':v=.26*(mid-low)*env(t,.019)+.18*tone(t,366,.026)+.079*tone(t,883,.014);break;
   case 'interrupt':ph+=TAU*(65+100*Math.exp(-t/.022))/SFX_FS;v=.46*Math.sin(ph)*env(t,.035)+.28*(hi-low)*(env(t,.009)+.72*env(t-.025,.015))+.145*tone(t-.029,356,.036)+.064*tone(t-.045,511,.025);break;
   case 'fox-lament':{
    // A breathy, falling two-syllable call; neither the percussive hit nor the ascending warning.
    const second=t>.29,u=second?t-.29:t,span=second?.248:.29,w=Math.sin(Math.PI*clamp(u/span));
    const pitch=(second?362:470)+(second?64:155)*Math.sin(Math.PI*clamp(u/span*1.6))-(second?75:95)*u/span;
    ph+=TAU*pitch*(1+.013*Math.sin(TAU*6.3*t))/SFX_FS;
    v=(second?.74:1)*w*(.32*Math.sin(ph)+.105*Math.sin(2*ph)+.042*Math.sin(3*ph)+.085*(mid-low));break;
   }
   case 'hurt':ph+=TAU*(66+124*Math.exp(-t/.020))/SFX_FS;v=.32*Math.sin(ph)*env(t,.032)+.23*(mid-low)*env(t,.017);break;
   case 'slam':ph+=TAU*(42+72*Math.exp(-t/.038))/SFX_FS;v=.46*Math.sin(ph)*env(t,.064,.003)+.33*(mid-low)*(env(t,.025)+.37*env(t-.038,.025))+.08*low*env(t-.07,.055);break;
   case 'dodge':{const u=clamp(t/.115);v=(.21*(mid-low)+.055*(hi-mid))*Math.sin(Math.PI*u)**1.3;break}
   case 'claim':v=.18*tone(t,587.3,.088,.006)+.13*tone(t-.080,880,.09,.005)+.114*tone(t-.16,1174.6,.073,.004);break;
   case 'wind':{const u=clamp(t/.274),w=Math.sin(Math.PI*u)**1.7;ph+=TAU*(1240+1350*Math.sin(Math.PI*u))/SFX_FS;v=.37*(mid-low)*w+.11*(hi-mid)*w+.033*Math.sin(ph)*w;break}
   case 'breeze':v=.24*(mid-low)*env(t,.025)+.074*tone(t,756,.018);break;
   case 'tide':v=.26*tone(t,862,.061)+.16*tone(t,1282,.048)+.12*tone(t-.028,1439,.079)+.088*tone(t-.041,1058,.062)+.16*(hi-low)*env(t,.008);break;
   case 'reflect':v=.17*tone(t,1318.5,.043)+.105*tone(t-.020,1975.5,.052)+.095*(hi-mid)*env(t,.014);break;
   case 'pearl':v=.16*(hi-low)*env(t,.015)+.18*tone(t,311,.034)+.14*tone(t-.013,1023,.051);break;
   case 'heavy-ready':v=.15*tone(t,612,.041)+.205*tone(t-.019,951,.067)+.10*tone(t-.036,1346,.048)+.080*(hi-mid)*env(t,.009);break;
   case 'strain':v=.13*tone(t,179,.046,.008)+.11*(mid-low)*env(t,.033,.006);break;
   case 'heavy':ph+=TAU*(46+89*Math.exp(-t/.029))/SFX_FS;v=.40*Math.sin(ph)*env(t,.051)+.24*(mid-low)*env(t,.017)+.12*tone(t-.03,218,.028);break;
   case 'shell':v=.31*(hi-low)*(env(t,.009)+.88*env(t-.019,.012)+.36*env(t-.046,.015))+.17*tone(t,203,.045)+.114*tone(t-.025,491,.041);break;
   case 'ember':v=.25*(mid-low)*(env(t,.019)+.73*env(t-.047,.036))+.18*tone(t,293.7,.052)+.13*tone(t-.022,370,.069)+.11*tone(t-.045,440,.075);break;
   case 'wick':v=.26*(hi-low)*env(t,.011)+.13*tone(t-.009,766,.035)+.065*(mid-low)*env(t-.024,.043);break;
   case 'unfold':v=(.22*(mid-low)+.055*(hi-mid))*(env(t,.035,.008)+env(t-.068,.059,.012))+.075*tone(t-.095,527,.053,.012);break;
   case 'settle':v=.22*(mid-low)*env(t,.031)+.09*tone(t,.5*329.6,.026);break;
   case 'updraft':{
    // One breath through a paper reed, not a rising volume on a fixed note.
    // Integrate instantaneous frequency to keep the glissando phase-continuous.
    const u=clamp(t/.305),lift=u*u*(3-2*u),w=Math.sin(Math.PI*u)**.84;
    ph+=TAU*(392+488*lift)/SFX_FS;
    v=w*(.148*Math.sin(ph)+.018*Math.sin(2*ph)+.105*(mid-low));break;
   }
   case 'bell-lo':case 'bell-hi':{const root=kind==='bell-lo'?176:220,env1=env(t,.165,.004),stem=Math.sin(TAU*root*t+.95*Math.sin(TAU*root*2.64*t)*Math.exp(-t/.075));v=.31*stem*env1+.13*tone(t,root*2.402,.208,.003)+.085*tone(t,root*3.844,.10,.0018)+.115*(hi-low)*env(t,.009,.00065);break;}
   case 'stump-snap':v=.39*(mid-low)*env(t,.012,.0011)+.31*tone(t,96,.061,.0018)+.14*tone(t,158,.038)+.18*(hi-mid)*env(t-.018,.014,.0017)+.075*(mid-low)*env(t-.043,.037);break;
   case 'slate-knock':v=.32*(hi-mid)*env(t,.0047,.0007)+.23*tone(t,219,.035,.001)+.17*tone(t,647,.018,.0015)+.084*tone(t-.009,828,.026,.0016);break;
   case 'bronze-stop':{const f=347;v=.24*(hi-low)*env(t,.006,.0005)+.23*tone(t,f,.049)+.14*tone(t,f*2.71,.036)+.053*tone(t-.009,f*4.22,.027);break;}
   case 'ui_open':{
    const f=env(t,.043,.009)+.38*env(t-.031,.048,.012);
    v=.18*(mid-low)*f+.097*tone(t-.018,366,.031,.007)+.065*tone(t-.054,484,.030,.006);break;
   }
   case 'ui_close':{
    const f=.72*env(t,.027,.006)+env(t-.027,.021,.003);
    v=.22*(mid-low)*f+.098*tone(t-.024,274,.033,.004)+.035*tone(t-.046,183,.029,.008);break;
   }
   case 'ui_tab':
    v=.18*(mid-low)*env(t,.007,.0012)+.16*tone(t,241,.021,.0019)+.055*tone(t-.004,658,.014,.003);break;
   case 'ui_deny':{
    // Muted, falling “hm”: rounded onset, low formants audible on small speakers.
    // No sharp buzz or minor chord that could be mistaken for combat or a reward.
    ph+=TAU*(156+89*Math.exp(-t/.042))/SFX_FS;
    v=env(t,.063,.008)*(.185*Math.sin(ph)+.078*Math.sin(2*ph+.22)+.042*Math.sin(3*ph)+.034*(mid-low))
      +.039*tone(t-.035,313,.039,.008);break;
   }
   case 'quest_done':{
    // Soft rubber/paper emphasis, then two distinct felt tones. Not the loot
    // score, paper opening, wooden tab click or equipment clasp.
    v=.150*(mid-low)*env(t,.013,.0008)+.13*tone(t,196,.027,.003)
      +.11*tone(t-.040,523.25,.046,.004)+.10*tone(t-.102,659.25,.062,.006)
      +.062*tone(t-.125,783.99,.081,.006);break;
   }
   case 'ui_equip':{
    // A paper clasp followed by a small resolved chime. One clip, not a hit or loot sound.
    const a=t-.006,b=t-.066;
    v=.055*(mid-low)*env(a,.011,.0016)+.152*tone(a,659.25,.033,.003)
      +.055*tone(a,1318.5,.021,.003)+.128*tone(b,987.77,.052,.006)
      +.036*tone(b,1975.54,.026,.004);break;
   }
   case 'warn':v=.11*tone(t,329.63,.072,.011)+.06*tone(t-.041,494,.050,.009);break;
   case 'claw-clack':{
    // Two crisp chitin-shell pincer snaps ("ka-ta") during scissor-crab windup.
    const t2=t-.088;
    const snap1=.34*(hi-mid)*env(t,.0055,.0005)+.26*tone(t,1180,.014,.0006)+.17*tone(t,2260,.009,.0005)+.09*tone(t,3410,.006,.0004);
    const snap2=.38*(hi-mid)*env(t2,.0050,.00045)+.28*tone(t2,1360,.013,.00055)+.19*tone(t2,2540,.0085,.00045)+.10*tone(t2,3780,.0055,.0004);
    v=snap1+snap2;break;
   }
  }a[i]=Math.tanh(v)*clamp((n-1-i)/(SFX_FS*.006));
 }return {channels:[a],sampleRate:SFX_FS};}
const skillVoices:Partial<Record<Feedback['kind'],Voice>>={'wind-release':'wind','wind-contact':'breeze','tide-parry':'tide',reflect:'reflect','reflect-contact':'pearl','heavy-start':'strain','heavy-impact':'heavy',break:'shell','ember-start':'ember','ember-contact':'wick','glide-start':'unfold','glide-end':'settle',updraft:'updraft',pickup:'claim',landfall:'settle',sail:'unfold',ending:'claim'};
export function createFieldAudio(){let open=false,dead=false,muted=false,epoch=-1,cursor=-1,mode='',volume=1,cueId=-1,addCueId=-1,lastSfx=-1;const music:Partial<Record<'approach'|'arena',Howl>>={},sounds:Partial<Record<Voice,Howl>>={};let pending=0,menuSequence=0,doneEpoch=-1;const doneInScene=new Set<string>();const problems:string[]=[];const starts:{id:number,tick:number,kind:string,semantic?:'bag_open'|'equip_click'|'hat_preview',face?:UiSfxOptions['face'],pulse?:KeeperInkPulse,switch?:'on'|'off'|'route',paper?:VoyageSurface}[]=[];const heardTick=new Map<Voice,number>();const bellWindow=new SiteNoteWindow(),foxWindow=new SiteNoteWindow();const dryKettleWindow=new SiteNoteWindow(),noteWindow=new SiteNoteWindow(),chestWindow=new SiteNoteWindow(),inkVoice=createInkVoiceClock();
 const conchGate=new BellBreathGate();

 const breakReady=createBreakReadyGate(),solvedChimes=createSolvedChimes();
 const ctxReady=()=>Howler.usingWebAudio&&Howler.ctx?.state==='running'&&!!Howler.masterGain;
 const usableOutput=()=>!Howler.usingWebAudio||ctxReady();
 const windBed=createHeadwindBed(err=>{if(problems.length<4)problems.push(String(err));});
 const purpleHum=createPurpleCrystalHum(err=>{if(problems.length<4)problems.push(String(err));});
 let pageAway=false;
 let inkOutput:{epoch:number;line:number;page:number;stop:()=>void}|null=null;
 const stopInk=()=>{const old=inkOutput;inkOutput=null;old?.stop();};
 const shortInk=()=>{stopInk();for(const k of [...UI_TACTILE_VOICES,...Object.values(KEEPER_VOICE).map(k=>k.voice),'quest_ping' as const])sounds[k]?.stop();};
 const leavePage=()=>{pageAway=true;shortInk();windBed.silence();purpleHum.silence(true);solvedChimes.silence();},backToPage=()=>{pageAway=false;};
 window.addEventListener('pagehide',leavePage);window.addEventListener('pageshow',backToPage);
 let invited=false,requestedContext:AudioContext|null=null;
 function wakeContext(){
  // The Howler getter lazily opens its graph without loading or playing a cue.
  if(!Howler.ctx)Howler.volume();
  const ctx=Howler.ctx;
  if(!ctx||ctx.state==='closed'||(requestedContext===ctx&&ctx.state==='running'))return;
  requestedContext=ctx;
  try{void ctx.resume().catch(()=>{/* A browser that refuses can be retried by another real input. */});}catch{/* Audio is optional; the game is not. */}
 }
 const stopWake=onAudioActivation(()=>{invited=true;wakeContext();});
 const lateWarning=createLateWarning((e:WarningStart)=>{
  if(!ctxReady()||muted||volume<.001)return null;
  try{
   const tone=startWarningTone(Howler.ctx,Howler.masterGain,e);
   if(tone){starts.push({id:e.id,tick:e.tick,kind:'warn-late'});if(starts.length>75)starts.shift();}
   return tone;
  }catch(err){if(problems.length<4)problems.push(String(err));return null;}
 });

 function make(w:{channels:Float32Array[];sampleRate:number},loop:boolean,volume:number){const opt:HowlOptions & {stereo:number}={src:[waveURL(w.channels,w.sampleRate)],format:['wav'],html5:false,preload:true,stereo:.00001,loop,volume,mute:muted,onloaderror:(_id,msg)=>{if(problems.length<4)problems.push(String(msg))},onplayerror:(_id,msg)=>{if(problems.length<4)problems.push(String(msg))}};return new Howl(opt)}
 function unlock(){if(dead||!invited||pageAway||document.hidden)return;if(!open){open=true;const basic:Voice[]=['purple-crystal-claim','offkey-conch','fox-lament','tea-empty','swing','hit','parry','block','interrupt','hurt','slam','dodge','claim','warn','claw-clack',...uiOneShots,'heavy-ready','bronze-stop','unfold',...CHIME_VOICES,...Object.keys(FOLEY_LENGTHS) as IslandFoley[]];for(const k of basic){const w=voice(k);solvedChimes.keep(k,w.channels[0],w.sampleRate);sounds[k]=make(w,false,.70);}
    // Hand-authored score() is encoded off the hot path. Loading these inline bytes does not fetch.
    const track=(n:'approach'|'arena')=>new Howl({src:[MUSIC[n]],format:['mp3'],preload:true,html5:false,loop:true,volume:0,mute:muted,onload:()=>{mode=''},onloaderror:(_id,msg)=>{if(problems.length<4)problems.push(String(msg))}});
    const jobs:(()=>void)[]=[()=>music.approach=track('approach'),()=>music.arena=track('arena'),...(Object.keys(lengths) as Voice[]).filter(k=>k!=='npc_syllable'&&!basic.includes(k)).map(k=>()=>{if(!sounds[k])sounds[k]=make(voice(k),false,.70)})];let loadedJobs=0;const run=()=>{if(dead)return;const j=jobs.shift();j?.();if(++loadedJobs<=2)mode='';if(jobs.length)pending=window.setTimeout(run,25)};pending=window.setTimeout(run,0);
   }
   // Howler may replace its context when choosing a device sample rate.
   if(canWakeAudio())wakeContext();
 }
 function setMuted(m:boolean){muted=!!m;if(muted){shortInk();lateWarning.silence();windBed.silence();purpleHum.silence(true);solvedChimes.silence();}for(const q of [...Object.values(music),...Object.values(sounds)])q?.mute(muted)}
 function play(k:Voice,e:Feedback,heroX:number){const q=sounds[k];if(muted||document.hidden||volume<.001||!q||q.state()!=='loaded'||!usableOutput()||(isSiteChime(k)&&!ctxReady())||(k!=='ui_equip'&&heardTick.get(k)===e.tick))return;if(k!=='ui_equip')heardTick.set(k,e.tick);if(['hit','parry','block','interrupt','hurt','shell','heavy'].includes(k)&&lastSfx>=0){sounds.swing?.fade(.60,0,11,lastSfx);lastSfx=-1}const id=q.play();q.volume(isSiteChime(k)?(e.source==='world'?.51:.84):k==='blade-wood'||k==='blade-stone'?.57:k==='chest_rope'?.66:k==='chest_open'?.72:k==='purple-crystal-claim'?.64:k==='ui_equip'?.67:k==='warn'?.59:k==='claw-clack'?.66:k==='swing'?.74:.77,id);q.rate(k==='tea-empty'||isSiteChime(k)||k==='chest_rope'||k==='chest_open'||k==='claim'||k==='purple-crystal-claim'||k==='warn'||k==='claw-clack'||k==='ui_equip'?1:.98+(e.id%5)*.011,id);q.stereo(clamp((e.x-heroX)*.114,-.38,.38),id);if(k==='swing')lastSfx=id;starts.push({id:e.id,tick:e.tick,kind:k,semantic:k==='ui_equip'?'equip_click':undefined});if(starts.length>75)starts.shift();}
 const outputReady=(liveVolume=volume)=>open&&!dead&&!muted&&!pageAway&&volume>=.001&&liveVolume>=.001&&!document.hidden;
 const uiReady=(liveVolume=volume)=>outputReady(liveVolume)&&ctxReady();
 // These taps are called by real visual/command commits, not by render or hover.
 // They have no shared wall-clock semaphore; two different accepted sheets at
 // the same paused simulation tick each own their own paper sound.
 function playUiSfx(kind:UiTactileVoice,options?:UiSfxOptions,ink?:{pulse:KeeperInkPulse;epoch:number}):boolean{
  // Only a live keeper's visible ink can provide this private receipt.
  const pulse=ink?.pulse;
  if((kind==='npc_syllable')!==!!pulse||
     !(pulse?outputReady(options?.volume)&&usableOutput():uiReady(options?.volume)))return false;
  const gain=clamp(options?.gain??UI_VOLUME[kind]),rate=clamp(pulse?.rate??options?.rate??1,.65,1.55),pan=clamp(options?.pan??0,-.38,.38);
  // A beat owns exactly one backend. A running synth never also plays the
  // preloaded role WAV; an unavailable graph can use those same fallback bytes.
  if(pulse)stopInk();
  let stop=pulse&&ctxReady()?npc_syllable(Howler.ctx,Howler.masterGain,pulse.key,{volume:gain,rate,pan})?.stop:undefined;
  if(!stop){
   const q=sounds[pulse?.voice??kind];if(!q||q.state()!=='loaded')return false;
   const ch=q.play();q.volume(gain,ch);q.rate(rate,ch);q.stereo(pan,ch);
   if(pulse)stop=()=>q.stop(ch);
  }
  if(ink&&stop)inkOutput={epoch:ink.epoch,line:ink.pulse.line,page:ink.pulse.page,stop};
  const event={id:-(++menuSequence),tick:options?.tick??0,kind};
  starts.push(pulse?{...event,pulse}:{...event,semantic:options?.semantic,face:options?.face});if(starts.length>75)starts.shift();
  return true;
 }
 function playNpcInk(s:GameState,line:KeeperSpeech,visible:number){
  const pulse=inkVoice(line,visible);
  if(!pulse||!s.playing||s.paused||keeperSpeech(s)!==line)return;
  playUiSfx('npc_syllable',{tick:s.tick,volume:s.journey?.volume,pan:clamp((line.speaker.x-s.hero.x)*.114,-.28,.28)},{pulse,epoch:s.epoch});
 }
 function playQuestPing(s:GameState,kind:'on'|'off'|'route'){
  if(!s.playing||s.paused||!uiReady(s.journey?.volume))return;
  const q=sounds.quest_ping;if(!q||q.state()!=='loaded')return;
  const channel=q.play();q.volume(.62,channel);q.rate(kind==='off'?.92:kind==='on'?1.045:1,channel);q.stereo(0,channel);
  starts.push({id:-(++menuSequence),tick:s.tick,kind:'quest_ping',switch:kind});if(starts.length>75)starts.shift();
 }
 // Driven by a committed pack surface/page, not the paused simulation clock.
 // Deliberately no queue: a blocked, hidden or muted gesture never plays later.
 function playPackMenu(k:PackMenuVoice,tick:number,liveVolume?:number){
  if(!uiReady(liveVolume))return;
  const q=sounds[k];if(!q||q.state()!=='loaded')return;
  const channel=q.play();q.volume(k==='ui_open'?.51:.43,channel);q.rate(1,channel);q.stereo(0,channel);
  starts.push({id:-(++menuSequence),tick,kind:k,semantic:k==='ui_open'?'bag_open':undefined});if(starts.length>75)starts.shift();
 }
 // Called only by an existing menu rejection, never from a disabled control,
 // a render, or a cancelled preview. No wall-clock state is written while muted.
 function playUiDeny(s:GameState){
  if(!open||dead||!s.playing||!s.paused)return;
  if(!uiReady()||(s.journey?.volume??1)<.001)return;
  const q=sounds.ui_deny;if(!q||q.state()!=='loaded')return;
  const id=q.play();q.volume(.57,id);q.rate(1,id);q.stereo(0,id);
  starts.push({id:-(++menuSequence),tick:s.tick,kind:'ui_deny'});if(starts.length>75)starts.shift();
 }
 // The committed visible face, never the world-post hover, determines paper audio.
 // No delayed queue on resume or unmute. The successful send keeps its unique quest_done source.
 function playVoyagePaper(edge:VoyageEdge,s:GameState){
  if(!s.playing||!uiReady(s.journey?.volume)||(edge.stage==='open'&&!s.paused))return;
  if(edge.sheet==='postcard'&&(s.journey?.keys.length!==5||!s.journey.flags.includes('postcard-open')))return;
  const k=edge.stage==='open'?'ui_open':'ui_close',q=sounds[k];if(!q||q.state()!=='loaded')return;
  const rate=edge.sheet==='chart'?.92:edge.sheet==='postcard'?1.08:1;
  const channel=q.play();q.volume(edge.stage==='open'?.51:.49,channel);q.rate(rate,channel);q.stereo(0,channel);
  starts.push({id:-(++menuSequence),tick:s.tick,kind:k,paper:edge.sheet});if(starts.length>75)starts.shift();
 }
 // Accept only a proven completion from this live scene. The one paused
 // exception is the terminal postcard command, acknowledged at its commit
 // tick. Hidden or muted receipts are consumed, not played on resume.
 function playQuestDone(c:QuestDoneSound,s:GameState){
  const age=s.tick-c.tick;
  if(c.epoch!==s.epoch||age<0||age>15||c.from===c.to)return;
  const postcard=c.from==='choose-postcard'&&c.to==='done';
  const j=s.journey;
  if(postcard&&(!s.paused||age!==0||j?.ending!=='postcard'||j.keys.length!==5||!j.flags.includes('postcard-sent')||
    (j.postcard!=='boat'&&j.postcard!=='moss')))return;
  if(doneEpoch!==c.epoch){doneEpoch=c.epoch;doneInScene.clear();}
  const key=postcard?'postcard-commit':[c.tick,c.from,c.to].join('|');
  if(doneInScene.has(key))return;doneInScene.add(key);
  if(!s.playing||(s.paused&&!postcard)||!uiReady(s.journey?.volume))return;
  const q=sounds.quest_done;if(!q||q.state()!=='loaded')return;
  const channel=q.play();q.volume(.61,channel);q.rate(1,channel);q.stereo(0,channel);
  starts.push({id:-(++menuSequence),tick:c.tick,kind:'quest_done'});if(starts.length>75)starts.shift();
 }
 function sync(rt:Runtime,gatherBatch?:GatherClaimBatch){
  if(!open||dead)return;
  const s=rt.state,show=s.playing&&!s.paused;
  const requested=s.journey?.volume??1;
  if(Math.abs(volume-requested)>.001){volume=clamp(requested);Howler.volume(volume)}
  if(inkOutput){
   const reader=show&&outputReady(requested)&&usableOutput()?keeperSpeech(s):null;
   if(!reader||reader.revealed||inkOutput.epoch!==s.epoch||inkOutput.line!==reader.id||inkOutput.page!==reader.page)stopInk();
  }
  // A scene may start before decoding or after audio has been suspended.
  // Only live ambient music may start once available; never queue game receipts.
  const desired=show&&!document.hidden&&!muted&&volume>=.001&&usableOutput()?
   (s.journey?(s.journey.region==='arena'?'arena':'approach'):s.mode):'rest';
  if(mode!==desired){mode=desired;for(const name of ['approach','arena'] as const){
   const m=music[name];if(!m||m.state()!=='loaded')continue;
   const to=name===desired?(name==='arena'?.56:.64):0;
   if(to>0&&!m.playing()){m.volume(0);m.play()}
   const old=Number(m.volume())||0;m.fade(old,to,show?570:210);
  }}
  const localOut=show&&!pageAway&&!document.hidden&&!muted&&volume>=.001&&ctxReady()?Howler.masterGain:null;
  windBed.sync(s,localOut);purpleHum.sync(s,localOut);
  if(epoch!==s.epoch){epoch=s.epoch;cursor=-1;cueId=-1;addCueId=-1;lastSfx=-1;heardTick.clear();solvedChimes.silence();for(const q of Object.values(sounds))q?.stop();}
  const landLive=!!(show&&!document.hidden&&s.journey?.island==='purple-bell'&&s.journey.region==='land');
  const horn=sounds['offkey-conch'],call=conchGate.take(s,keeperSpeech(s)?.id,landLive&&!pageAway&&!muted&&volume>=.001&&ctxReady()&&horn?.state()==='loaded');
  if(call&&horn){const ch=horn.play();horn.volume(.65,ch);horn.rate(1,ch);horn.stereo(clamp((call.actor.x-s.hero.x)*.114,-.38,.38),ch);starts.push({id:-(++menuSequence),tick:s.tick,kind:'offkey-conch'});if(starts.length>75)starts.shift();}
  if(!landLive||volume<.001)solvedChimes.silence();
  noteWindow.advance(s.epoch,s.tick,landLive);
  dryKettleWindow.advance(s.epoch,s.tick,show&&!document.hidden&&!muted&&volume>=.001&&ctxReady());
  const landAudio=!!(show&&!document.hidden&&s.journey?.region==='land');
  chestWindow.advance(s.epoch,s.tick,landAudio);
  // A foreground fixed-clock batch can contain 15 physical steps before the first audio callback.
  // Do not drop an actual shield/copper contact merely because it was early in that same batch.
  // Hidden, paused, exited and previous-epoch histories do not get replay permission.
  const bellLive=!!(show&&!document.hidden&&s.journey?.island==='purple-bell'&&s.journey.region==='arena'&&s.journey.encounter==='boss'&&s.boss?.id==='great-bell');
  bellWindow.advance(s.epoch,s.tick,bellLive);
  foxWindow.advance(s.epoch,s.tick,show&&!document.hidden&&s.journey?.region==='arena'&&s.journey.encounter==='boss'&&s.journey.island==='red-maple');
  lateWarning.sample(s,show&&!document.hidden&&!muted&&volume>=.001&&ctxReady());
  // A committed latch is consumed even when muted; it can never replay on
  // unmute, after pause, from a long held state, or from heavy-start on keyup.
  const readyAt=breakReady(rt,heldBreak(rt));
  if(readyAt!==null&&show&&!document.hidden&&!muted&&volume>=.001&&ctxReady()){
   const q=sounds['heavy-ready'];
   if(q?.state()==='loaded'){
    const h=q.play();q.volume(.61,h);q.rate(1,h);q.stereo(0,h);
    starts.push({id:-(++menuSequence),tick:readyAt,kind:'heavy-ready'});if(starts.length>75)starts.shift();
   }
  }
  for(const e of s.events){if(e.epoch!==epoch||e.id<=cursor)continue;cursor=e.id;
   // Inventory is used while paused. Its own real command id (cursor), not the
   // frozen simulation tick, distinguishes two different accepted changes.
   if(e.kind==='equip-change'){
    const d=e.equipment;
    if(uiReady(s.journey?.volume)&&e.source==='hero'&&e.target==='hero'&&d&&d.before!==d.after&&e.tick===s.tick)
     play('ui_equip',e,s.hero.x);
    continue;
   }
   // The page-open receipt is kept for gameplay/inspection, not a generic
   // three-note jingle. Audible chatter follows only visible new glyphs.
   if(e.kind==='npc-talk')continue;
   if(e.kind==='fox-lament'){
    if(foxWindow.contains(e.tick))play('fox-lament',e,s.hero.x);
    continue;
   }
   if(e.kind==='tea-empty'){
    if(e.source==='hero'&&e.target===null&&dryKettleWindow.contains(e.tick))play('tea-empty',e,s.hero.x);
    continue;
   }
   const drain=moonDrainFoley(e,s);
   if(drain){if(landAudio&&chestWindow.contains(e.tick)&&ctxReady())play(drain,e,s.hero.x);continue;}
   const chest=chestFoley(e,s);
   if(chest){if(landAudio&&chestWindow.contains(e.tick)&&ctxReady())play(chest,e,s.hero.x);continue;}
   // Discrete resource feedback belongs to this fixed batch, not a short
   // combat animation. Cursor is advanced even if the speaker cannot play.
   if(isGatherPickup(e)){
    const voice=gatherClaimVoice(s,e,gatherBatch);if(voice)play(voice,e,s.hero.x);
    continue;
   }
   const jtone=landLive?siteChime(e):undefined;if(!show||(isPlantedBellSound(e)?!bellWindow.contains(e.tick):jtone?!noteWindow.contains(e.tick):s.tick-e.tick>4))continue;if(e.kind==='hurt'&&s.events.some(q=>q.kind==='interrupt'&&q.epoch===e.epoch&&q.tick===e.tick&&q.source===e.source&&q.target===e.target))continue;const kind=e.kind;
   if(jtone&&completesChimePhrase(e)&&s.journey?.flags.includes('puzzle:purple-bell')){
    if(!muted&&volume>=.001&&ctxReady())try{
     if(solvedChimes.play(Howler.ctx,Howler.masterGain))for(const pitch of SOLVED_PITCHES){
      starts.push({id:e.id,tick:e.tick,kind:pitch});if(starts.length>75)starts.shift();
     }
    }catch(err){if(problems.length<4)problems.push(String(err));}
    continue; // The high voice is already in the chord. Never double the last strike.
   }
   if(kind==='break'&&e.target==='world'&&e.targetId&&s.events.some(v=>v.tick===e.tick&&v.kind==='cover-crash'&&v.sourceId===e.targetId))continue;
   if((kind==='parry'&&s.events.some(q=>q.tick===e.tick&&q.kind==='tide-parry'))||(kind==='reflect'&&s.events.some(q=>q.tick===e.tick&&q.kind==='tide-parry')))continue;
   const special:Partial<Record<Feedback['kind'],Voice>>=skillVoices;const k:Voice|undefined=jtone??(kind==='blade-cover'?coverNib(e):kind==='cover-crash'&&e.source==='world'&&e.targetId==='moss-roller'?(e.sourceId==='stump-south'?'stump-snap':e.sourceId==='slate-north'?'slate-knock':undefined):kind==='bell-ring'?(e.variant?'bell-hi':'bell-lo'):isBronzeStop(e)?'bronze-stop':strikesHangingCopper(e,s)?'clapper-load':special[kind]??(kind in lengths?kind as Voice:undefined));if(k)play(k,e,s.hero.x);}
  if(s.boss?.phase==='windup'&&(s.cue||s.bell?.phase==='windup')&&s.boss.actionId!==cueId&&show){cueId=s.boss.actionId;play('warn',{id:cueId,tick:s.tick,epoch,kind:'swing',source:'boss',target:null,x:s.boss.x,y:s.boss.y,z:s.boss.z,nx:0,nz:1,variant:0},s.hero.x)}
  const add=s.adds?.[0];
  if(add?.look==='scissor-crab'&&add.hp>0&&add.phase==='windup'&&s.addCues?.[0]){
   if(add.actionId!==addCueId){
    addCueId=add.actionId;
    if(show&&add.phaseT<=4)play('claw-clack',{id:addCueId,tick:s.tick,epoch,kind:'swing',source:'boss',target:null,x:add.x,y:add.y,z:add.z,nx:0,nz:1,variant:0},s.hero.x);
   }
  }else if(add?.look==='scissor-crab'&&add.phase==='dead'){
   sounds['claw-clack']?.stop();
  }
 }
 function destroy(){dead=true;stopInk();solvedChimes.silence();stopWake();lateWarning.silence();window.removeEventListener('pagehide',leavePage);window.removeEventListener('pageshow',backToPage);windBed.destroy();purpleHum.destroy();clearTimeout(pending);for(const q of [...Object.values(music),...Object.values(sounds)])q?.unload()}
 return {unlock,sync,setMuted,destroy,playUiSfx:(kind:UiTactileVoice,options?:UiSfxOptions)=>playUiSfx(kind,options),playPackMenu,playUiDeny,playVoyagePaper,playQuestDone,playQuestPing,playNpcInk,inspect:()=>({unlocked:open,uiVoices:[...UI_TACTILE_VOICES],contextState:Howler.ctx?.state??null,muted,mode,tracks:Object.fromEntries(Object.entries(music).map(([k,v])=>[k,{state:v?.state(),playing:v?.playing()}])),starts:starts.slice(),purpleHum:purpleHum.inspect(),lateWarning:lateWarning.inspect(),errors:problems.slice()})};}
