import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ImpactGate,ORDINARY_IMPACT_MS} from '../src/game/impact-gate.ts';
import {runFixedClock} from '../src/game/scheduler.ts';
import {Controls} from '../src/game/input.ts';
import type {Machine} from '../src/game/GameView.tsx';
import {DT,type Frame} from '../src/game/simulation.ts';
import type {Feedback,GameState} from '../src/game/contract.ts';
import {PAD_BINDINGS} from '../src/presentation/bindings.ts';
import {PointerSlots} from '../src/presentation/pointers.ts';

function hit(id:number,action:number,tick=7,change:Partial<Feedback>={}):Feedback {
  const who=change.targetId??"a";
  return {id,tick,epoch:4,kind:"hit",source:"hero",target:"boss",targetId:who,
    x:0,y:0,z:0,nx:1,nz:0,variant:0,bladeActionId:action,health:{owner:who,before:10,after:5},...change};
}
type Ledger=Pick<GameState,"epoch"|"tick"|"mode"|"events">;
const ledger=(tick:number,events:Feedback[],mode:Ledger["mode"]="arena",epoch=4):Ledger=>({epoch,tick,events,mode});

test('an exact 35ms half-open wall interval: one settled ordinary action, not one per enemy',()=>{
 const g=new ImpactGate(ORDINARY_IMPACT_MS),a=hit(1,2),b=hit(2,2,7,{targetId:"b"});
 assert.deepEqual(g.afterCommittedStep(ledger(7,[a,b]),100),{epoch:4,tick:7,eventId:1,actionId:2,startMs:100,endMs:135});
 for(const [l,r,w] of [[96,108,4],[108,132,0],[132,143,8],[96,143,12],[135,143,8],[101,101,0]])
  assert.equal(g.liveMs(l,r),w);
 assert.ok(g.blocks(100));assert.ok(g.blocks(134.999));assert.ok(!g.blocks(135));assert.ok(!g.blocks(99));
 assert.equal(g.afterCommittedStep(ledger(7,[a,b]),125),null);
 assert.equal(g.afterCommittedStep(ledger(8,[a,b,hit(3,2,8,{targetId:"c"})]),150),null);
 assert.equal(g.afterCommittedStep(ledger(9,[hit(4,3,9)]),167)?.eventId,4);
});

test('non-damage, shield, cover, hostile harm, wind/ember and old receipts cannot take wall time',()=>{
 const g=new ImpactGate(ORDINARY_IMPACT_MS);
 const bad=[
   hit(1,1,7,{kind:"whiff"}),hit(2,1,7,{kind:"blade-cover",target:"world"}),
   hit(3,1,7,{kind:"block",source:"boss",health:undefined}),
   hit(4,1,7,{kind:"hit",health:undefined}),
   hit(5,1,7,{health:{owner:"a",before:10,after:10}}),
   hit(6,1,7,{kind:"wind-contact",originCutActionId:1}),
   hit(7,1,7,{kind:"ember-contact",originCutActionId:1}),
   hit(8,1,7,{kind:"hurt",source:"boss",target:"hero"}),
   hit(9,1,7,{health:{owner:"other",before:10,after:5}}),
   hit(10,1,6),hit(11,1,7,{epoch:3}),hit(12,1,7,{bladeActionId:undefined})
 ];
 assert.equal(g.afterCommittedStep(ledger(7,bad),100),null);
 assert.equal(g.liveMs(98,140),42);
 assert.equal(g.afterCommittedStep(ledger(8,[hit(13,2,8)],"approach"),150),null);
 assert.equal(g.afterCommittedStep(ledger(9,[hit(14,2,9,{kind:"interrupt"})]),167)?.actionId,2);
});

test('0ms consumes nothing; background disarm cancels wall debt without replaying the same blade',()=>{
 const s=ledger(7,[hit(1,1)]),off=new ImpactGate(0),on=new ImpactGate(35);
 assert.equal(off.afterCommittedStep(s,100),null);
 assert.equal(off.liveMs(89,143),54);
 assert.ok(on.afterCommittedStep(s,100));
 on.disarm(s);
 assert.ok(!on.blocks(110));
 assert.equal(on.liveMs(100,120),20);
 assert.equal(on.afterCommittedStep(ledger(8,[...s.events,hit(2,1,8)]),140),null);
 on.align(5);
 assert.ok(!on.blocks(145));
 assert.ok(on.afterCommittedStep(ledger(1,[hit(3,1,1,{epoch:5})],"arena",5),160));
});

function withClock(ms:number,model:(w:ReturnType<typeof install>)=>void){
 const prev=new Map<string,PropertyDescriptor|undefined>();
 const replace=(k:string,value:unknown)=>{prev.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{value,configurable:true});};
 const w=install(ms,replace);
 try{model(w);}finally{w.end();for(const [k,d]of prev){if(d)Object.defineProperty(globalThis,k,d);else Reflect.deleteProperty(globalThis,k);}}
}
function install(ms:number,replace:(k:string,v:unknown)=>void) {
 const doc={hidden:false},w=new EventTarget(),buttons=Array.from({length:16},()=>({pressed:false}));
 let now=0,callback=()=>{},menuCalls=0;
 const gamepad={id:"test hardware snapshot",connected:true,axes:[0,0],buttons};
 Object.assign(w,{setInterval(f:()=>void,n:number){assert.equal(n,8);callback=f;return 25;}});
 replace("window",w);replace("document",doc);replace("performance",{now:()=>now});
 replace("navigator",{getGamepads:()=>[gamepad]});replace("HTMLInputElement",class{});
 replace("HTMLTextAreaElement",class{});replace("HTMLButtonElement",class{});
 const keys=new Controls(()=>!s.paused,()=>{},()=>{menuCalls++;s.paused=true;keys.clear();});
 const pointer=new PointerSlots(keys),s={
   ...ledger(0,[]),playing:true,paused:false,hero:{hp:72,stamina:100,x:0,phase:"idle"},
   boss:{hp:170,maxHp:170,phase:"idle"},adds:[],claimed:false
 };
 const frames:{wall:number,tick:number,input:Frame}[]=[];
 const game={state:s,quality:"low",muted:false,tea:3,uiVersion:0,step(input:Frame){
   frames.push({wall:now,tick:++s.tick,input});
   if(s.tick===2)s.events.push(hit(1,1,2),hit(2,1,2,{targetId:"b"}));
   if(s.tick===3)s.events.push(hit(3,1,3,{kind:"wind-contact",originCutActionId:1}));
 }};
 let syncs=0;
 const done=runFixedClock({game,keys,save:()=>{},audio:{sync:()=>{syncs++;}}} as unknown as Machine,ms);
 function key(ty:"keydown"|"keyup",code:string){
  const e=new Event(ty,{cancelable:true});Object.assign(e,{code,repeat:false});w.dispatchEvent(e);
 }
 return {doc,s,keys,pointer,buttons,key,frames,poll(wall:number){now=wall;callback();},
  menuCalls:()=>menuCalls,syncs:()=>syncs,end(){keys.dispose();done();}};
}

test('real scheduler branch: short keyboard, independent touch fingers and sampled pad edges survive until the next single consumption',()=>{
 withClock(35,w=>{
  for(const t of [0,8,16,24,32,40,48])w.poll(t);
  assert.deepEqual(w.frames.map(f=>[f.wall,f.tick]),[[24,1],[40,2]]);
  w.key("keydown","KeyJ");w.key("keyup","KeyJ");
  assert.ok(w.pointer.startStick(20));assert.ok(w.pointer.moveStick(20,.9,-.1));
  assert.ok(w.pointer.startButton(21,"guard","touch"));
  assert.ok(w.pointer.startButton(22,"interact","touch"));
  w.pointer.end(21);w.pointer.end(22);
  w.buttons[PAD_BINDINGS.dodge].pressed=true;
  w.poll(56);w.poll(64);
  assert.equal(w.frames.length,2);assert.equal(w.menuCalls(),0);assert.equal(w.s.paused,false);
  w.buttons[PAD_BINDINGS.dodge].pressed=false;
  w.poll(72);
  w.buttons[PAD_BINDINGS.tea].pressed=true;
  w.poll(80); // hold expired, but the remainder is not a full fixed step yet
  w.buttons[PAD_BINDINGS.tea].pressed=false;
  assert.equal(w.frames.length,2); // no hitstop time was repaid as new subject ticks
  w.poll(88);assert.equal(w.frames.length,3);
  const f=w.frames[2].input;
  assert.deepEqual([...f.edges],["attack","guard","interact","dodge","tea"]);
  assert.equal(f.heldAttack,false);assert.equal(f.heldDodge,false);assert.equal(f.heldGuard,false);
  assert.equal(f.x,.9);assert.equal(f.z,-.1);assert.equal(w.s.tick,3);
  w.poll(96);w.poll(104);
  assert.equal(w.frames.length,4);assert.equal(w.frames[3].input.edges.size,0);assert.equal(w.syncs(),14);
 });
});

test('default-disabled scheduler keeps the old timetable; hiding mid-hold resets without catch-up or stale re-trigger',()=>{
 const times=[0,8,16,24,32,40,48,56,64,72,80,88,96,104,112,120];
 withClock(0,w=>{
  const expected:number[]=[];let acc=0,last=0;
  for(const t of times){acc+=Math.min(.25,(t-last)*.001);while(acc+1e-10>=DT){expected.push(t);acc-=DT;}last=t;w.poll(t);}
  assert.deepEqual(w.frames.map(x=>x.wall),expected);
 });
 withClock(35,w=>{
  for(const t of [0,8,16,24,32,40,48])w.poll(t);
  w.doc.hidden=true;w.s.paused=true;w.keys.clear();w.poll(56);w.poll(600);
  assert.equal(w.frames.length,2);
  w.doc.hidden=false;w.s.paused=false;w.poll(608);w.poll(616);w.poll(624);w.poll(632);
  assert.deepEqual(w.frames.map(x=>x.wall),[24,40,632]);
  assert.equal(w.frames[2].input.edges.size,0);
 });
});

test('pre-existing slow-browser debt is preserved; only the overlapped 35ms is withheld',()=>{
 withClock(35,w=>{
  w.poll(0);w.poll(100);
  assert.deepEqual(w.frames.map(f=>[f.wall,f.tick]),[[100,1],[100,2]]);
  for(const t of [108,116,124,132,134])w.poll(t);
  assert.equal(w.frames.length,2);
  w.poll(136);
  assert.deepEqual(w.frames.map(f=>[f.wall,f.tick]),[[100,1],[100,2],[136,3],[136,4],[136,5],[136,6]]);
 });
});
test('the mouse button path preserves a released edge through an actual scheduler hold without changing modality',()=>{
 withClock(35,w=>{
  for(const t of [0,8,16,24,32,40,48])w.poll(t);
  assert.ok(w.pointer.startButton(39,'interact','keys'));w.pointer.end(39);
  for(const t of [56,64,72,80])w.poll(t);
  assert.equal(w.frames.length,2);
  w.poll(88);assert.deepEqual([...w.frames.at(-1)!.input.edges],['interact']);
  assert.equal(w.keys.modality,'keys');
  w.poll(104);assert.equal(w.frames.at(-1)!.input.edges.size,0);
 });
});
test('the real pad menu remains a separate action and can clear a hold without advancing simulation',()=>{
 withClock(35,w=>{
  for(const t of [0,8,16,24,32,40,48])w.poll(t);
  w.buttons[PAD_BINDINGS.pause].pressed=true;
  w.poll(56);assert.equal(w.menuCalls(),1);assert.equal(w.s.paused,true);
  assert.equal(w.frames.length,2);w.poll(64);assert.equal(w.menuCalls(),1);
 });
});
