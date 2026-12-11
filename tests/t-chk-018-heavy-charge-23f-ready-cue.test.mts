import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {Controls} from '../src/game/input.ts';
import {readyPhysics} from '../src/game/physics.ts';
import type {Feedback} from '../src/game/contract.ts';
import {breakFlashAge,createBreakReadyGate,heldBreak} from '../src/fx/break-charge.ts';
import {createBreakInk} from '../src/fx/break-ink.ts';
import type {SkillInk} from '../src/fx/skill-ink.ts';
import {PAD_BINDINGS} from '../src/presentation/bindings.ts';

await readyPhysics();
const archive=(name:string)=>JSON.parse(readFileSync(new URL('./fixtures/'+name+'.json',import.meta.url),'utf8'));
const wind=archive('wind-fan-boundary-matrix');
const entry=archive('earned-break-wind-gate');
const guard=archive('guard-019-field')['wind-practice-unraised-hit'];
const record=wind.cases.find((row:{name:string})=>row.name==='fan-inner');
const axes={X:new Vector3(1,0,0),Y:new Vector3(0,1,0),N:new Vector3(0,0,1)};

class DesktopKey extends Event {
  readonly repeat=false; readonly altKey=false; readonly metaKey=false; readonly ctrlKey=false;
  constructor(kind:string,readonly code:string){super(kind,{cancelable:true});}
}

// The actual Controls translates each DOM-shaped keyboard input with the normal binding map.
// No Pawn, opponent, resources, phase, stamina, health, charge counter or event is edited.
function play<T>(book:Parameters<CampaignGame['load']>[0],visit:(d:ReturnType<typeof driver>&{padAttack(held:boolean):void;resume():void})=>T,
  encounter={gate:'boss',foe:'sea-lantern'}) {
  const g=new CampaignGame('low'),s=g.state;
  const page=new EventTarget(),buttons=Array.from({length:16},()=>({pressed:false}));
  const gamepad={id:'test-controller',connected:true,axes:[0,0],buttons};
  const globals={window:page,navigator:{getGamepads:()=>[gamepad]},HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLButtonElement:class{}};
  const before=Object.fromEntries(Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value});
  // The playing panel's Escape pauses and clears keyboard/touch, while the
  // actual gamepad state can survive this clear across the pause panel.
  const ctl:Controls=new Controls(()=>s.playing&&!s.paused,()=>{},()=>{g.pause(true);ctl.clear();});
  const d={...driver(g,ctl,page),padAttack:(held:boolean)=>{buttons[PAD_BINDINGS.attack].pressed=held;},
    resume:()=>g.pause(false)};
  try{
    assert.ok(g.load(book));g.start();
    assert.ok(g.journey.skills.includes('break'));
    assert.equal(g.journey.region,'land');
    assert.equal(s.context?.id,encounter.gate);
    d.key('KeyE',true);d.frame();d.key('KeyE',false);
    assert.equal(g.journey.region,'arena');
    assert.equal(s.boss?.id,encounter.foe);
    return visit(d);
  }finally{
    ctl.dispose();g.dispose();
    for(const [k,value] of Object.entries(before)){
      if(value)Object.defineProperty(globalThis,k,value);else Reflect.deleteProperty(globalThis,k);
    }
  }
}

function driver(g:CampaignGame,ctl:Controls,page:EventTarget){
  const s=g.state,gate=createBreakReadyGate(),ink=createBreakInk();
  const receipts:Feedback[]=[],seen=new Set<number>(),tones:number[]=[];
  const key=(c:string,pressed:boolean)=>page.dispatchEvent(new DesktopKey(pressed?'keydown':'keyup',c));
  let latchDraws=0;
  const b:SkillInk={
    reset(){},flush(){},dispose(){},
    tri(_a,_b,_c,hex){if(hex==='#fff3c5')++latchDraws;},
    quad(_a,_b,_c,_d,hex){if(hex==='#fff3c5')++latchDraws;},
  };
  function frame(){
    g.step(ctl.frame());
    for(const e of s.events)if(!seen.has(e.id)){seen.add(e.id);receipts.push(e);}
    const charge=heldBreak(g),a=breakFlashAge(g,charge),cue=gate(g,charge);
    if(cue!==null)tones.push(cue);
    latchDraws=0;ink.charge(b,s.hero,charge,a,axes,false,false);
    return {tick:s.tick,phase:s.hero.phase,hp:s.hero.hp,stamina:s.hero.stamina,aim:s.chargeAim,
      read:g.chargeStatus,visual:charge,flash:a,latchDraws,cue};
  }
  function frames(n:number){return Array.from({length:n},frame);}
  return {g,key,frame,frames,receipts,tones,kinds:(kind:Feedback['kind'])=>receipts.filter(e=>e.kind===kind&&e.source==='hero')};
}

test('one actual J tap or lift at 22 is a normal swing; tick 23 latches and releases once',()=>{
  for(const n of [1,22,23])play(entry,d=>{
    d.key('KeyJ',true);const rows=d.frames(n);
    assert.ok(rows.slice(0,22).every(f=>f.flash===-1 && f.latchDraws===0 && f.cue===null));
    assert.equal(rows.at(-1)!.read?.heldTicks,n);
    if(n===23){
      const latch=rows[22];
      assert.equal(latch.cue,latch.tick);assert.equal(latch.flash,0);assert.ok(latch.latchDraws>0);
      assert.ok(latch.aim && latch.read?.ready);
    }
    d.key('KeyJ',false);const after=d.frames(28);
    assert.equal(d.kinds('swing').length,1);assert.equal(d.tones.length,Number(n===23));
    assert.equal(d.kinds('heavy-start').length,Number(n===23));
    assert.equal(d.kinds('heavy-impact').length,Number(n===23));
    if(n===23){
      assert.equal(after[0].stamina,rows[22].stamina-18);
      assert.equal(d.kinds('heavy-impact')[0].tick-d.kinds('heavy-start')[0].tick,13);
      assert.deepEqual(after.slice(0,7).map(f=>f.flash),[1,2,3,4,5,6,-1]);
    }
  });
});

test('real K cancels a ready J without new glow, sound or shock while J stays down',()=>play(entry,d=>{
  d.key('KeyJ',true);const r=d.frames(23).at(-1)!;assert.equal(r.flash,0);
  d.key('KeyK',true);const k=d.frame();d.key('KeyK',false);
  assert.equal(k.phase,'dodge');assert.equal(k.read,null);assert.equal(k.aim,null);
  assert.ok([k,...d.frames(36)].every(f=>f.flash===-1&&f.latchDraws===0 && f.cue===null));
  d.key('KeyJ',false);d.frames(18);assert.equal(d.tones.length,1);
  assert.equal(d.kinds('heavy-start').length,0);assert.equal(d.kinds('heavy-impact').length,0);
}));

test('pausing a physically held pad X freezes time and neither loses nor replays the useful latch',()=>{
  for(const n of [14,23])play(entry,d=>{
    d.padAttack(true);const held=d.frames(n).at(-1)!;assert.equal(held.read?.heldTicks,n);
    d.key('Escape',true);d.key('Escape',false);assert.equal(d.g.state.paused,true);
    const sleeping=d.frames(40);
    assert.ok(sleeping.every(f=>f.tick===held.tick&&f.read===null&&f.flash<0&&f.cue===null));
    d.resume();assert.equal(d.g.state.paused,false);
    if(n===14){
      const waking=d.frames(9);
      assert.ok(waking.slice(0,-1).every(f=>f.flash<0&&f.cue===null));
      assert.equal(waking[8].read?.heldTicks,23);assert.equal(waking[8].flash,0);
      assert.equal(waking[8].cue,held.tick+9);
    }else{
      const wake=d.frame();
      assert.equal(wake.read?.heldTicks,24);assert.equal(wake.flash,1);assert.equal(wake.cue,null);
    }
    d.padAttack(false);d.frames(25);
    assert.equal(d.tones.length,1);assert.equal(d.kinds('heavy-impact').length,1);
  });
});

test('lifting a ready J inside pause does not release a historical charge on resume',()=>play(entry,d=>{
  d.key('KeyJ',true);const ready=d.frames(23).at(-1)!;assert.equal(ready.flash,0);
  d.key('Escape',true);d.key('Escape',false);assert.equal(d.g.state.paused,true);
  d.key('KeyJ',false);d.frames(9);
  d.resume();assert.equal(d.g.state.paused,false);
  const next=d.frames(29);
  assert.ok(next.every(f=>f.read===null&&f.flash<0&&f.aim===null));
  assert.equal(d.tones.length,1);assert.equal(d.kinds('heavy-start').length,0);assert.equal(d.kinds('heavy-impact').length,0);
}));

test('rejected K and L do not cancel a hold: only the actual action can',()=>play(entry,d=>{
  d.key('KeyJ',true);d.frames(1);
  d.key('KeyK',true);d.frame();d.key('KeyK',false); // too early to enter the roll or reach its buffer
  const made=d.frames(21);
  assert.ok(made.every(f=>f.phase!=='dodge'));
  assert.equal(d.kinds('dodge').length,0);
  assert.equal(made.at(-1)!.read?.heldTicks,23);assert.equal(made.at(-1)!.flash,0);
  d.key('KeyL',true);const during=d.frame();d.key('KeyL',false); // a fully held charge cannot enter guard
  assert.equal(during.phase,'charge');assert.equal(during.read?.heldTicks,24);
  assert.equal(during.cue,null);assert.equal(during.flash,1);
  d.key('KeyJ',false);d.frames(24);
  assert.equal(d.tones.length,1);assert.equal(d.kinds('heavy-impact').length,1);
}));

for(const action of ['KeyK','KeyL'])test(`genuine ${action==='KeyK'?'early roll':'early shield'} cancels a partial hold, not the next press`,()=>play(entry,d=>{
  d.key('KeyJ',true);const prev=d.frames(15).at(-1)!;
  assert.equal(prev.read?.heldTicks,15);
  d.key(action,true);const entered=d.frame();
  assert.equal(entered.phase,action==='KeyK'?'dodge':'guard');
  const block=action==='KeyL'?d.frames(25):[];
  d.key(action,false);
  const after=[entered,...block,...d.frames(43)];
  assert.ok(after.some(f=>f.phase==='idle'));
  assert.ok(after.every(f=>f.read===null&&f.aim===null&&f.flash<0&&f.cue===null));
  assert.equal(d.tones.length,0);
  d.key('KeyJ',false);d.frames(16);
  assert.equal(d.kinds('heavy-start').length,0);assert.equal(d.kinds('heavy-impact').length,0);
  d.key('KeyJ',true);const fresh=d.frames(23);
  assert.ok(fresh.slice(0,22).every((f,i)=>f.read?.heldTicks===i+1&&f.flash<0&&f.cue===null));
  assert.equal(fresh[22].read?.heldTicks,23);assert.equal(fresh[22].flash,0);assert.equal(fresh[22].cue,fresh[22].tick);
  d.key('KeyJ',false);d.frames(24);
  assert.equal(d.kinds('heavy-start').length,1);assert.equal(d.kinds('heavy-impact').length,1);
}));

function walkDamage(d:ReturnType<typeof driver>,off:number){
  const {at,keys}=record as {at:number;keys:[number,string][]};
  const rows:ReturnType<typeof d.frame>[]=[];
  let old='',ki=0;
  const map={w:'KeyW',a:'KeyA',s:'KeyS',d:'KeyD'} as const;
  for(let t=1;t<=at+44;t++){
    if(keys[ki]?.[0]===t-1){
      const next=keys[ki++][1];
      for(const k of Object.keys(map) as (keyof typeof map)[])if(old.includes(k)!==next.includes(k))d.key(map[k],next.includes(k));
      old=next;
    }
    if(t===at-off+1)d.key('KeyJ',true);
    rows.push(d.frame());
  }
  const hit=d.receipts.find(e=>e.tick===rows[at-1].tick&&e.kind==='hurt'&&e.health?.owner==='hero');
  assert.ok(hit);assert.equal(hit.source,'boss');
  assert.deepEqual(hit.health,{owner:'hero',before:63,after:50});
  assert.equal(hit.tick,rows[at-1].tick);
  return {hit,rows,after:rows.slice(at-1),before:rows.slice(at-off,at-1)};
}

for(const off of [14,25])test(`genuine Sea Lantern arena hit clears a ${off===14?'building':'ready'} hold until J is lifted`,()=>play(wind.book,d=>{
  const z=walkDamage(d,off);
  assert.equal(z.after[0].phase,'hurt');
  assert.ok(z.before.some(f=>f.read?.heldTicks===Math.min(13,off-1)));
  assert.ok(z.after.some(f=>['idle','walk'].includes(f.phase)),'recovery period must actually finish under the same held J');
  assert.ok(z.after.every(f=>f.read===null&&f.aim===null&&f.flash<0&&f.latchDraws===0&&f.cue===null),
    'the still held button is cancelled at the action source, even after recovery');
  assert.equal(d.tones.length,Number(off===25));
  d.key('KeyJ',false);d.frames(19);assert.equal(d.kinds('heavy-start').length,0);assert.equal(d.kinds('heavy-impact').length,0);
  d.key('KeyJ',true);const fresh=d.frames(23);
  assert.ok(fresh.slice(0,22).every((f,i)=>f.read?.heldTicks===i+1&&f.flash<0&&f.cue===null));
  assert.equal(fresh[22].read?.heldTicks,23);assert.equal(fresh[22].flash,0);assert.equal(fresh[22].cue,fresh[22].tick);
  assert.ok(fresh[22].latchDraws>0);
  d.key('KeyJ',false);d.frames(24);
  assert.equal(d.kinds('heavy-start').length,1);assert.equal(d.kinds('heavy-impact').length,1);
}));

for(const from of [108,107])test(`genuine early guard-arena injury ${from===108?'allows the normal 23rd beat':'cancels only the missed 23rd beat'}`,()=>play(guard.book,d=>{
  // Same original route: 91 ticks east, 16 south, then stand. Pressing J one
  // tick earlier is the sole change. The real fan hurts at the same tick.
  const rows:ReturnType<typeof d.frame>[]=[];
  for(let t=1;t<=166;t++){
    if(t===1)d.key('KeyD',true);
    if(t===92){d.key('KeyD',false);d.key('KeyS',true);}
    if(t===108)d.key('KeyS',false);
    if(t===from)d.key('KeyJ',true);
    if(t===(from===108?131:148))d.key('KeyJ',false);
    rows.push(d.frame());
  }
  const hit=d.receipts.find(e=>e.tick===rows[111].tick&&e.kind==='hurt'&&e.health?.owner==='hero');
  assert.deepEqual(hit?.health,{owner:'hero',before:100,after:81});
  assert.equal(rows[111].phase,'hurt');
  assert.equal(rows[127].phase,'hurt');
  assert.equal(rows[128].phase,'idle'); // fixed beat 129 recovers after the charge eligibility check
  if(from===108){
    assert.equal(rows[129].read?.heldTicks,23);
    assert.equal(rows[129].flash,0);
    assert.deepEqual(d.tones,[rows[129].tick]);
    assert.ok(d.receipts.some(e=>e.health?.owner==='wind-guard'&&e.health.before===37&&e.health.after===6));
    assert.equal(d.kinds('heavy-impact').length,1);
  }else{
    assert.ok(rows.slice(128,147).every(f=>f.read===null&&f.aim===null&&f.flash<0&&f.latchDraws===0));
    assert.deepEqual(d.tones,[]);
    assert.equal(d.kinds('heavy-start').length,0);
    assert.equal(d.kinds('heavy-impact').length,0);
  }
},{gate:'skirmish',foe:'paper-kite'}));
