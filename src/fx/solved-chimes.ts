import type {Feedback} from '../game/contract.ts';
export const SOLVED_PITCHES=['chime_low','chime_mid','chime_high'] as const;
export function completesChimePhrase(e:Feedback){return e.kind==='chime-strike'&&e.source==='hero'&&e.sourceId==='hero'&&e.target==='world'&&e.targetId==='puzzle-3'&&e.variant===2&&e.chimeResult==='complete';}

/** Three original instruments, one audio-clock onset, not the teaching arpeggio.
 * Keep the very PCM used for the ordinary Howls; no substitute tune, timers or queued replay. */
export function createSolvedChimes(){
 const tones=new Map<string,{pcm:Float32Array;rate:number}>();
 const active=new Set<AudioBufferSourceNode>(),buses=new Set<GainNode>();
 let context:AudioContext|undefined,buffers:AudioBuffer[]=[];
 function silence(){
  for(const s of active){
   s.onended=null;
   try{s.stop();}catch{/* already ended or context closed */}
   try{s.disconnect();}catch{/* already detached */}
  }
  active.clear();
  for(const bus of buses){
   try{bus.disconnect();}catch{/* already detached */}
  }
  buses.clear();
 }
 return {
  keep(name:string,pcm:Float32Array,rate:number){if(SOLVED_PITCHES.some(k=>k===name))tones.set(name,{pcm,rate});},
  silence,
  play(ctx:AudioContext,dest:AudioNode){
   if(ctx.state!=='running'||!Number.isFinite(ctx.currentTime)||tones.size!==3)return false;
   if(buses.size>=2)silence();
   if(ctx!==context){context=ctx;buffers=SOLVED_PITCHES.map(k=>{const t=tones.get(k)!;
    const b=ctx.createBuffer(1,t.pcm.length,t.rate);b.getChannelData(0).set(t.pcm);return b;});}
   const bus=ctx.createGain();bus.gain.value=.52;bus.connect(dest);buses.add(bus);
   let count=buffers.length;
   const group=buffers.map(b=>{const s=ctx.createBufferSource();s.buffer=b;s.connect(bus);active.add(s);
    s.onended=()=>{
     active.delete(s);
     try{s.disconnect();}catch{/* detached */}
     if(--count===0){buses.delete(bus);try{bus.disconnect();}catch{/* detached */}}
    };
    return s;
   });
   const onset=ctx.currentTime+.048;for(const s of group)s.start(onset);return true;
  },
  inspect:()=>({activeSources:active.size,activeBuses:buses.size}),
 };
}
