import {MOON_SLUICE_SOURCE,MOON_SLUICE_TARGET} from '../game/moon-sluice.ts';
import type {KeeperSpeech} from '../game/npc-dialogue.ts';
import type {Feedback,GameState} from '../game/contract.ts';

/** Drawn glyphs, not per-page timers or simulated speech. Each resident has
 * a different original short paper/reed voice. None is an external recording. */
export const KEEPER_VOICE={
 ake:{voice:'ink_ake',hz:514,seconds:.058,O:.18,bend:.12},
 frog:{voice:'ink_frog',hz:273,seconds:.061,O:.33,bend:.19},
 bell:{voice:'ink_bell',hz:412,seconds:.064,O:.40,bend:.075},
 fox:{voice:'ink_fox',hz:697,seconds:.050,O:.28,bend:.17},
 apprentice:{voice:'ink_apprentice',hz:587,seconds:.054,O:.29,bend:.093},
} as const;
export type KeeperKey=keyof typeof KEEPER_VOICE;
type InkVoice=(typeof KEEPER_VOICE)[KeeperKey]['voice'];
const keys=Object.keys(KEEPER_VOICE) as KeeperKey[];
const byVoice=Object.fromEntries(keys.map(i=>[KEEPER_VOICE[i].voice,KEEPER_VOICE[i]])) as Record<InkVoice,(typeof KEEPER_VOICE)[KeeperKey]>;
export const FOLEY_LENGTHS={ink_ake:.058,ink_frog:.061,ink_bell:.064,ink_fox:.050,ink_apprentice:.054,quest_ping:.154,chest_rope:.216,chest_open:.366,moon_drain:.944} as const;
export type IslandFoley=keyof typeof FOLEY_LENGTHS;
export type NpcPulse=Readonly<{key:KeeperKey;voice:InkVoice;line:number;page:number;letters:number;shown:number;ordinal:number;rate:number}>;

export type NpcSyllableProfile=Readonly<{
 key:KeeperKey;
 hz:number;
 wave:OscillatorType;
 overtoneRatio:number;
 overtoneGain:number;
 duration:number;
 bend:number;
 bellShimmerRatio?:number;
 bellShimmerGain?:number;
}>;
export const NPC_SYLLABLE_PROFILES:Record<KeeperKey,NpcSyllableProfile>={
 ake:{key:'ake',hz:KEEPER_VOICE.ake.hz,wave:'triangle',overtoneRatio:2,overtoneGain:.16,duration:KEEPER_VOICE.ake.seconds,bend:.12},
 frog:{key:'frog',hz:KEEPER_VOICE.frog.hz,wave:'sawtooth',overtoneRatio:2,overtoneGain:.28,duration:KEEPER_VOICE.frog.seconds,bend:-.19},
 bell:{key:'bell',hz:KEEPER_VOICE.bell.hz,wave:'sine',overtoneRatio:2.31,overtoneGain:.26,duration:KEEPER_VOICE.bell.seconds,bend:.075,bellShimmerRatio:3.76,bellShimmerGain:.09},
 fox:{key:'fox',hz:KEEPER_VOICE.fox.hz,wave:'triangle',overtoneRatio:2,overtoneGain:.22,duration:KEEPER_VOICE.fox.seconds,bend:.17},
 apprentice:{key:'apprentice',hz:KEEPER_VOICE.apprentice.hz,wave:'sine',overtoneRatio:2,overtoneGain:.24,duration:KEEPER_VOICE.apprentice.seconds,bend:.093},
};
export type NpcSyllableOptions=Readonly<{muted?:boolean;volume?:number;rate?:number;pan?:number}>;
type SyllableContext=Pick<AudioContext,'state'|'currentTime'|'createOscillator'|'createGain'>&Partial<Pick<AudioContext,'createStereoPanner'>>;

type InkSyllable = Readonly<{stop:()=>void}>;
/** A brief resident voice in a running graph, owned by its current reader.
 * No implicit activation or queue; disconnecting the bus cuts even an active note. */
export function npc_syllable(
 ctx:SyllableContext|null|undefined,
 dest:AudioNode|null|undefined,
 speaker:string,
 options?:NpcSyllableOptions
):InkSyllable|null{
 if(!ctx||!dest||ctx.state!=='running'||options?.muted)return null;
 const vol=options?.volume??.48;
 if(!(vol>=.001)||!Object.hasOwn(NPC_SYLLABLE_PROFILES,speaker))return null;
 const audio=ctx,p=NPC_SYLLABLE_PROFILES[speaker as KeeperKey];
 const rate=Math.max(.8,Math.min(1.25,options?.rate??1));
 const baseHz=p.hz*rate,at=audio.currentTime,end=at+p.duration;
 const nodes:AudioNode[]=[],voices:OscillatorNode[]=[];
 let ended=false;
 function release(cut:boolean){
  if(ended)return;
  ended=true;
  for(const n of nodes)try{n.disconnect();}catch{/* already disconnected */}
  for(const o of voices){
   o.onended=null;
   if(cut)try{o.stop(audio.currentTime);}catch{/* already ended */}
  }
 }
 try{
  const bus=audio.createGain();nodes.push(bus);
  bus.gain.setValueAtTime(.0001,at);
  bus.gain.linearRampToValueAtTime(.22*vol,at+.004);
  bus.gain.exponentialRampToValueAtTime(.0001,end);
  const pan=options?.pan??0;
  if(Math.abs(pan)>.001&&typeof audio.createStereoPanner==='function'){
   const panner=audio.createStereoPanner();nodes.push(panner);
   panner.pan.setValueAtTime(Math.max(-1,Math.min(1,pan)),at);
   bus.connect(panner);panner.connect(dest);
  }else bus.connect(dest);
  const startOsc=(wave:OscillatorType,f0:number,f1:number,gainVal:number)=>{
   const osc=audio.createOscillator();nodes.push(osc);
   const g=audio.createGain();nodes.push(g);
   osc.type=wave;
   osc.frequency.setValueAtTime(f0,at);
   osc.frequency.exponentialRampToValueAtTime(Math.max(40,f1),end);
   g.gain.setValueAtTime(gainVal,at);
   osc.connect(g);g.connect(bus);
   osc.start(at);voices.push(osc);osc.stop(end);
   return osc;
  };
  const main=startOsc(p.wave,baseHz*(1+p.bend*.6),baseHz*(1-p.bend*.25),1);
  startOsc('sine',baseHz*p.overtoneRatio,baseHz*p.overtoneRatio*(1-p.bend*.15),p.overtoneGain);
  if(p.bellShimmerRatio&&p.bellShimmerGain)
   startOsc('sine',baseHz*p.bellShimmerRatio,baseHz*p.bellShimmerRatio*.995,p.bellShimmerGain);
  main.onended=()=>release(false);
  return {stop:()=>release(true)};
 }catch{
  // Partial construction is possible during a device/context change.
  release(true);
  return null;
 }
}

const significant=/[\p{L}\p{N}]/u;
/** One note for every alternately two/three newly shown non-punctuation
 * characters. On a dropped paint use only its final crossed beat, never
 * queue stale chatter. An explicit reveal consumes text silently. */
export function createInkVoiceClock(){
 let id=-1,page=-1,visible=0,letters=0,next=2,ordinal=0;
 return (l:KeeperSpeech,shown:number):NpcPulse|null=>{
  if(l.id!==id||l.page!==page){id=l.id;page=l.page;visible=letters=ordinal=0;next=2;}
  const chars=l.pages[page]?.glyphs;
  if(!chars||!Object.hasOwn(KEEPER_VOICE,l.asset))return null;
  let arrived=false;
  const until=Math.min(chars.length,Math.max(0,Math.floor(shown)));
  for(;visible<until;visible++){
   if(significant.test(chars[visible])&&++letters===next){ordinal++;next+=ordinal%2?3:2;arrived=true;}
  }
  if(!arrived||l.revealed)return null;
  const key=l.asset as KeeperKey,seed=((l.id*31+page*19+ordinal*37+KEY_SEED[key])*2654435761)>>>0;
  return {key,voice:KEEPER_VOICE[key].voice,line:l.id,page,letters,shown:until,ordinal,rate:1+((seed%13)-6)*.010};
 };
}
const KEY_SEED:Record<KeeperKey,number>={ake:7,frog:31,bell:213,fox:36,apprentice:113};
const TAU=2*Math.PI;
function env(t:number,decay:number,attack=.002){return t<=0?0:(1-Math.exp(-t/attack))*Math.exp(-t/decay);}
export const isIslandFoley=(k:string):k is IslandFoley=>Object.hasOwn(FOLEY_LENGTHS,k);
export function islandVoice(voice:IslandFoley,fs:number){
 const n=Math.ceil(fs*FOLEY_LENGTHS[voice]),a=new Float32Array(n);
 let seed=14615,noise=0,soft=0,w=0;
 const piece=Object.hasOwn(byVoice,voice)?byVoice[voice as InkVoice]:null;
 const tone=(t:number,f:number,d:number,attack?:number)=>Math.sin(TAU*f*t)*env(t,d,attack);
 for(let i=0;i<n;i++){
  const t=i/fs;
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;
  const raw=(seed>>>0)/2147483648-1;
  noise+=.48*(raw-noise);soft+=.13*(raw-soft);
  let v=0;
  if(piece){
   w+=TAU*piece.hz*(1+piece.bend*(Math.exp(-t/.017)-.25))/fs;
   v=.39*(Math.sin(w)*.83+piece.O*Math.sin((voice==='ink_bell'?2.31:2)*w))*
     env(t,voice==='ink_frog'?.033:.023,.0032)+.05*(noise-soft)*env(t,.012);
  }else if(voice==='quest_ping'){
   v=.23*tone(t,523.25,.045,.0042)+.17*tone(t-.048,698.46,.038,.0031)+.031*(noise-soft)*env(t,.015);
  }else if(voice==='moon_drain'){
   // A quick latch followed by falling, broken water; no bell or reward tone.
   const rush=env(t-.075,.25,.045),swell=.62+.24*Math.sin(TAU*9*t)+.11*Math.sin(TAU*17*t);
   w+=TAU*(116+125*Math.exp(-t*3.4))/fs;
   v=.19*(noise-soft)*env(t,.023,.002)+rush*(.36*(noise-.30*soft)*swell+.062*Math.sin(w))
     +.086*tone(t-.345,341,.033,.006)+.064*tone(t-.480,282,.031,.004)+.038*tone(t-.643,210,.043,.006);
  }else if(voice==='chest_rope'){
   const slide=env(t-.009,.058,.018)+.67*env(t-.069,.031,.009),knot=env(t-.112,.018,.0009);
   w+=TAU*(423-808*Math.max(0,t-.037))/fs;
   v=.32*(noise-soft)*slide+.12*Math.sin(w)*slide+.29*(noise-.25*soft)*knot+.16*tone(t-.125,228,.025,.0016);
  }else{
   // Soft lid corner, then the two-bell reward sheen. Not a generic pickup or
   // a duplicate claim. The original crystal award still happens in the same step.
   v=.22*tone(t,151,.028,.0031)+.16*(noise-soft)*env(t,.029,.0015)+.245*tone(t-.051,659.25,.082,.0035)
       +.193*tone(t-.118,987.77,.070,.0045)+.06*tone(t-.121,1318.5,.053,.004);
  }
  a[i]=v*Math.min(1,(n-1-i)/(fs*(piece?.008:.027)));
 }
 return {channels:[a],sampleRate:fs};
}

/** These are committed, named game effects. A reward of the same amount from
 * another source, a locked touch or a note's incorrect order is not a chest cue. */
export function chestFoley(e:Feedback,s:GameState):'chest_rope'|'chest_open'|undefined{
 const j=s.journey;if(j?.region!=='land'||e.epoch!==s.epoch||!j.flags.includes('puzzle:'+j.island))return;
 const id='chest:'+j.island;
 if(e.kind==='chest-rope'&&e.source==='world'&&e.target==='world'&&e.targetId===id)return 'chest_rope';
 if(e.kind==='pickup'&&e.source==='world'&&e.target==='hero'&&e.sourceId===id&&e.targetId==='hero'&&j.flags.includes(id))return 'chest_open';
}

export function moonDrainFoley(e:Feedback,s:GameState):'moon_drain'|undefined{
 const j=s.journey;if(e.kind==='moon-sluice'&&e.epoch===s.epoch&&e.source==='world'&&e.target==='world'
  &&e.sourceId===MOON_SLUICE_SOURCE&&e.targetId===MOON_SLUICE_TARGET&&j?.island==='moon-shell'
  &&j.region==='land'&&j.flags.includes(MOON_SLUICE_SOURCE))return 'moon_drain';
}
