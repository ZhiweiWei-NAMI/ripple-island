import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import type { Feedback } from "../src/game/contract.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";

await readyPhysics();
const book=(name:string)=>JSON.parse(readFileSync(new URL("./fixtures/"+name+".json",import.meta.url),"utf8"));
const gate=book("earned-break-wind-gate");
const wind=book("wind-fan-boundary-matrix");
const tape=(wind.cases as {name:string;keys:[number,string][];at:number}[]).find(c=>c.name==="fan-inner")!;
const channels=["keys","touch"] as const;
type Channel=(typeof channels)[number];
type Control=ReturnType<typeof rig>;

class ShortKey extends Event {
  readonly altKey=false; readonly ctrlKey=false; readonly metaKey=false; readonly repeat=false;
  constructor(kind:string,readonly code:string){super(kind,{cancelable:true});}
}

function rig(g:CampaignGame,page:EventTarget,ctl:Controls,pointers:PointerSlots){
  const s=g.state,events=new Map<number,Feedback>();
  let nextPointer=10,origin=s.tick;
  const key=(code:string,down:boolean)=>page.dispatchEvent(new ShortKey(down?"keydown":"keyup",code));
  function tap(code:string,mode:Channel="keys",cmd:"attack"|"dodge"="attack"){
    if(mode==="keys"){key(code,true);key(code,false);return;}
    const id=nextPointer++;
    assert.ok(pointers.startButton(id,cmd,"touch"));assert.ok(pointers.end(id));
  }
  function tick(){
    const frame=ctl.frame();
    assert.equal(frame.heldAttack,false,"a short J never becomes a heavy hold");
    g.step(frame);
    for(const e of s.events)events.set(e.id,e);
    return frame.edges;
  }
  return {
    g,s,key,tap,tick,events,
    afterEntry(){origin=s.tick;events.clear();},
    relative:(tick:number)=>tick-origin,
    swings:()=>[...events.values()].filter(e=>e.kind==="swing"&&e.source==="hero").map(e=>e.tick-origin),
  };
}

function play(diary:Parameters<CampaignGame["load"]>[0],fn:(d:Control)=>void){
  const g=new CampaignGame("low"),page=new EventTarget(),s=g.state;
  const globals={window:page,HTMLInputElement:class{},HTMLTextAreaElement:class{},HTMLButtonElement:class{}};
  const previous=Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)] as const);
  for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value});
  // The desktop Escape callback follows the production playing panel: pause
  // and clear Contacts. The click-to-continue calls the game's public resume.
  const ctl:Controls=new Controls(()=>s.playing&&!s.paused,()=>{},()=>{g.pause(true);ctl.clear();});
  const pointers=new PointerSlots(ctl,()=>g.cancelAttackContactIntent());
  const d=rig(g,page,ctl,pointers);
  try{
    assert.ok(g.load(diary));g.start();assert.equal(s.context?.id,"boss");
    d.tap("KeyE");d.tick();
    assert.equal(s.boss?.id,"sea-lantern");assert.equal(g.journey.region,"arena");
    d.afterEntry();fn(d);
  }finally{
    pointers.clear();ctl.dispose();g.dispose();
    for(const [k,old] of previous)if(old)Object.defineProperty(globalThis,k,old);else Reflect.deleteProperty(globalThis,k);
  }
}

test("keyboard J and touch taps queue once in the actual last six beats, including an immediate boundary tap",()=>{
  for(const mode of channels)for(const at of [19,20,21,22,23,24,25])play(gate,d=>{
    for(let t=1;t<=75;t++){
      if(t===1||t===at)d.tap("KeyJ",mode);
      const edge=d.tick();
      if(t===at){
        assert.ok(edge.has("attack"),mode);
        assert.equal(d.swings().includes(t),at===25,"a J on the first recovered beat is immediate, not buffered");
      }
    }
    assert.deepEqual(d.swings(),at===19?[1]:[1,25],`${mode} secondary request on ${at}`);
  });
});

test("the next cut independently accepts the same six-beat window, with no implicit fourth cut",()=>{
  for(const mode of channels)for(const at of [43,44,45,46,47,48,49])play(gate,d=>{
    for(let t=1;t<=90;t++){
      if(t===1||t===21||t===at)d.tap("KeyJ",mode);
      d.tick();
    }
    assert.deepEqual(d.swings(),at===43?[1,25]:[1,25,49],`${mode} third request on ${at}`);
  });
});

test("a real roll or opening the pause panel clears a previously queued short tap",()=>{
  for(const mode of channels)for(const stop of ["roll","pause"] as const)play(gate,d=>{
    for(let t=1;t<=65;t++){
      if(t===1||t===21)d.tap("KeyJ",mode);
      if(t===22&&stop==="roll")d.tap("KeyK",mode,"dodge");
      if(t===22&&stop==="pause"){
        d.tap("Escape");assert.equal(d.s.paused,true);
        d.tap("KeyJ",mode); // the playing input port is inactive
        d.g.pause(false);assert.equal(d.s.paused,false);
      }
      const edge=d.tick();
      if(t===21)assert.ok(edge.has("attack"));
      if(t===22&&stop==="roll")assert.equal(d.s.hero.phase,"dodge");
      if(t===22&&stop==="pause")assert.ok(!edge.has("attack"));
    }
    assert.deepEqual(d.swings(),[1]);
  });
});

function windRoute(d:Control,before:(step:number)=>void,after:(step:number,edges:ReadonlySet<string>)=>void){
  const names={a:"KeyA",d:"KeyD",w:"KeyW",s:"KeyS"} as const;
  let old="",cursor=0;
  for(let t=1;t<=301;t++){
    if(tape.keys[cursor]?.[0]===t-1){
      const next=tape.keys[cursor++][1];
      for(const ch of Object.keys(names) as (keyof typeof names)[])
        if(old.includes(ch)!==next.includes(ch))d.key(names[ch],next.includes(ch));
      old=next;
    }
    before(t);after(t,d.tick());
  }
  const hit=[...d.events.values()].find(e=>e.kind==="hurt"&&d.relative(e.tick)===tape.at&&e.health?.owner==="hero");
  assert.ok(hit,"the archived wind fan must genuinely hit on the pinned beat");
  assert.deepEqual(hit.health,{owner:"hero",before:63,after:50});
}

test("a real wind fan hit does not replay a J that was queued before the hit",()=>{
  for(const mode of channels)play(wind.book,d=>{
    windRoute(d,t=>{
      if(t===237||t===258)d.tap("KeyJ",mode);
      if(t===258){assert.equal(d.s.hero.phase,"attack");assert.equal(d.s.hero.phaseT,20);}
    },(t,edges)=>{
      if(t===258)assert.ok(edges.has("attack"));
      if(t===tape.at){assert.equal(d.s.hero.hp,50);assert.equal(d.s.hero.phase,"hurt");}
    });
    assert.deepEqual(d.swings(),[237]);
  });
});

test("a genuinely new J in the last seven beats of that hurt phase is not a stale tap",()=>{
  for(const mode of channels)for(const left of [8,7,6,5,4,3,2,1])play(wind.book,d=>{
    let tapped=-1;
    windRoute(d,t=>{
      const h=d.s.hero;
      if(t>tape.at&&tapped===-1&&h.phase==="hurt"&&h.phaseDuration-h.phaseT===left){
        d.tap("KeyJ",mode);tapped=t;
      }
    },(t,edges)=>{
      if(t===tapped)assert.ok(edges.has("attack"));
      if(t===tape.at){assert.equal(d.s.hero.phase,"hurt");assert.equal(d.s.hero.phaseDuration,17);}
    });
    assert.ok(tapped>tape.at);
    assert.deepEqual(d.swings(),left===8?[]:[277],`${mode} new tap with ${left} hurt beats remaining`);
  });
});
