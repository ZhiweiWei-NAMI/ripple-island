import test from "node:test";
import assert from "node:assert/strict";
import { createLateWarning, lateWarningHz, startWarningTone, type WarningStart } from "../src/fx/late-warning.ts";
import type { BellMeasure, CombatCue, GameState, Pawn } from "../src/game/contract.ts";

function make(wind=46, first=18){
  const p={id:"boss-one",hp:104,x:2,phase:"windup",phaseT:0,phaseDuration:wind,actionId:8} as Pawn;
  const clip={kind:"slam",activeFirst:first,progress:0} as CombatCue;
  const s={tick:200,epoch:1,mode:"arena",playing:true,paused:false,hero:{hp:100},boss:p,cue:clip} as GameState;
  const log:{start:WarningStart;pitches:number[];stopped:boolean}[]=[];
  const a=createLateWarning(e=>{
    const r={start:e,pitches:[e.hz],stopped:false};log.push(r);
    return {tune:(n)=>{r.pitches.push(n);return true;},stop:()=>{r.stopped=true}};
  });
  const move=(i:number,audible=true)=>{
    p.phase=i<wind?"windup":"active";p.actionId=i<wind?8:9;p.phaseT=i<wind?i:i-wind;
    clip.progress=Math.min(1,i/wind);
    s.tick=200+i;a.sample(s,audible);
  };
  return {s,p,clip,a,log,move};
}
test("one genuine late glide follows takeoff-to-contact, not raw 100% windup",()=>{
  const {s,move,a,log}=make();
  for(let i=0;i<64;i++){
    move(i);a.sample(s,true);a.sample(s,true);
    if(i<=54)assert.equal(log.length,0);
  }
  assert.equal(log.length,1);
  const r=log[0];
  assert.equal(r.start.tick,255);assert.equal(r.start.id,8);
  assert.equal(r.start.remaining,9);assert.equal(r.start.hz,lateWarningHz(55/64));
  assert.equal(r.pitches.length,9);assert.ok(r.pitches.every((n,i)=>i===0||n>r.pitches[i-1]));
  move(64);move(65);assert.equal(log.length,1);assert.ok(r.stopped);
  assert.equal(a.inspect()?.reason,"release");assert.equal(a.inspect()?.endTick,264);
});
test("unobserved late windows, stale cues, detached phase and skipped release are silent",()=>{
  const late=make();late.move(58);late.move(59);assert.equal(late.log.length,0);
  const skipped=make();skipped.move(20);skipped.move(64);skipped.move(65);assert.equal(skipped.log.length,0);
  const tooLate=make();tooLate.move(43);tooLate.move(63);assert.equal(tooLate.log.length,0);
  const stolen=make();stolen.move(43);stolen.s.cue={...stolen.clip};stolen.move(56);assert.equal(stolen.log.length,0);
  const frozen=make();frozen.move(40);frozen.s.tick+=17;frozen.a.sample(frozen.s,true);frozen.move(58);assert.equal(frozen.log.length,0);
  const roller=make();roller.clip.lane={} as CombatCue["lane"];roller.move(31);roller.move(57);assert.equal(roller.log.length,0);
});
test("pause, mute or suspended context do not backfill or repeat old warnings",()=>{
  const z=make();z.move(40);
  z.s.paused=true;z.move(40);z.s.paused=false;z.move(57);assert.equal(z.log.length,0);
  const faded=make();faded.move(40);faded.move(55);assert.equal(faded.log.length,1);
  faded.a.silence();assert.ok(faded.log[0].stopped);faded.move(57);assert.equal(faded.log.length,1);
  const off=make();off.move(40,false);off.move(56,true);assert.equal(off.log.length,0);
  const pulse=make();pulse.move(43);pulse.move(55);pulse.move(56,false);
  assert.ok(pulse.log[0].stopped);assert.equal(pulse.a.inspect()?.reason,"silence");
});
test("interruptions actually kill a voice, never replay it on obsolete cues or across epoch",()=>{
  const z=make();z.move(40);z.move(55);assert.equal(z.log.length,1);
  z.s.tick++;z.p.phase="hurt";z.a.sample(z.s,true);
  assert.ok(z.log[0].stopped);assert.equal(z.a.inspect()?.reason,"cancel");
  z.move(59);assert.equal(z.log.length,1);
  const jump=make();jump.move(40);jump.move(55);jump.s.epoch++;
  jump.move(56);assert.ok(jump.log[0].stopped);assert.equal(jump.log.length,1);
});
test("Bell strike/lead tie honours the actual ring and caps overlapping calls",()=>{
  const {s,p,a,log}=make();s.cue=null;p.id="great-bell";p.phaseDuration=55;
  const bell={phase:"windup",duration:55,age:0,strikeId:p.actionId} as BellMeasure;
  s.bell=bell;
  const secondary={id:"echo-bat",hp:21,phase:"windup",phaseDuration:54,phaseT:0,actionId:7} as Pawn;
  const echo={kind:"sweep",activeFirst:2,progress:0} as CombatCue;
  s.adds=[secondary];s.addCues=[echo];
  for(let i=0;i<=56;i++){
    s.tick=200+i;bell.age=i<55?i:i-55;p.phaseT=bell.age;
    if(i>=55){p.phase="active";p.actionId=9;bell.phase="wave";bell.duration=34;}
    if(i<54)secondary.phaseT=i;else {secondary.phase="active";secondary.actionId=8;secondary.phaseT=i-54;}
    a.sample(s,true);
  }
  assert.equal(log.length,1);assert.equal(log[0].start.tick,248);
  assert.equal(log[0].start.owner,"great-bell");assert.equal(a.inspect()?.endTick,256);
});
test("one oscillator uses the existing bus; pitch automation and finite stop are real WebAudio calls",()=>{
  const params:{kind:string;freq:number;at:number}[]=[];
  let stopped:number[]=[];let started:number[]=[];let expectedBus:string[]=[];let ctxTime=19;
  const param={setValueAtTime:(freq:number,at:number)=>params.push({kind:"set",freq,at}),
    setTargetAtTime:(freq:number,at:number)=>params.push({kind:"target",freq,at})};
  const g={gain:{setValueAtTime(){},linearRampToValueAtTime(){},cancelAndHoldAtTime(){}},
    connect:(bus)=>expectedBus.push(bus),disconnect(){}};
  const o={frequency:param,type:"",onended:()=>{},connect:()=>{},disconnect:()=>{},
    start:(t:number)=>started.push(t),stop:(t:number)=>stopped.push(t)};
  const ctx={state:"running",get currentTime(){return ctxTime;},createOscillator:()=>o,createGain:()=>g};
  const r=startWarningTone(ctx as unknown as AudioContext,"existing master" as unknown as GainNode,
    {id:9,epoch:1,tick:0,owner:"warden",progress:.86,hz:488,remaining:10});
  assert.ok(r);ctxTime+=.033;r.tune(561);ctxTime+=.02;r.tune(613);r.stop();
  assert.equal(o.type,"triangle");assert.equal(expectedBus[0],"existing master");assert.equal(started.length,1);
  assert.deepEqual(params.map(i=>i.freq),[488,561,613]);
  assert.ok(stopped[0]-started[0]<.195&&stopped.length===2&&stopped[1]-ctxTime<.007);
  assert.equal(r.tune(721),false);
  ctx.state="suspended";assert.equal(startWarningTone(ctx as unknown as AudioContext,"existing master" as unknown as GainNode,
    {id:9,epoch:1,tick:0,owner:"warden",progress:.86,hz:488,remaining:10}),null);
});
