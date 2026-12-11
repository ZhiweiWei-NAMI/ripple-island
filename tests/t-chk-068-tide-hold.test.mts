import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {Controls} from "../src/game/input.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {MossGame,type Diary} from "../src/game/simulation.ts";
import {PointerSlots} from "../src/presentation/pointers.ts";

await readyPhysics();
const loadBook=(name:string):Diary=>JSON.parse(readFileSync(new URL("./fixtures/"+name+".json",import.meta.url),"utf8"));
const earned=()=>loadBook("earned-purple-west-vestibule");
const game=(d:Diary)=>{
  const g=new CampaignGame("low");
  assert.ok(g.load(d));g.start();
  return g;
};
const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
/** Only the DOM delivery shell is emulated. Real bindings/slots drive Rapier
 * and all combat; no test edits hero, ammunition, phase, energy, or progress. */
function drive<T>(g:MossGame,work:(hand:ReturnType<typeof fingers>)=>T):T{
  const w=new EventTarget(),old=Object.getOwnPropertyDescriptors(globalThis);
  const set=(k:string,value:unknown)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
  set("window",w);
  for(const k of ["HTMLInputElement","HTMLTextAreaElement","HTMLButtonElement"])set(k,class{});
  const hand=fingers(g,w);
  try{return work(hand);}finally{
    hand.control.dispose();g.dispose();
    for(const k of ["window","HTMLInputElement","HTMLTextAreaElement","HTMLButtonElement"]){
      if(old[k])Object.defineProperty(globalThis,k,old[k]);else Reflect.deleteProperty(globalThis,k);
    }
  }
}
function fingers(g:MossGame,w:EventTarget){
  const s=g.state,h=s.hero,control=new Controls(()=>s.playing&&!s.paused,()=>{},()=>g.pause(true)),touch=new PointerSlots(control);
  const key=(code:string,held:boolean)=>{
    const e=new Event(held?"keydown":"keyup",{cancelable:true});Object.assign(e,{code,repeat:false});w.dispatchEvent(e);
    if(held)assert.ok(e.defaultPrevented);
  };
  const beat=()=>{
    const f=control.frame();g.step(f);
    return {tick:s.tick,phase:h.phase,age:h.phaseT,stamina:h.stamina,hp:h.hp,x:h.x,held:f.heldGuard,dx:f.x,
      events:s.events.filter(e=>e.tick===s.tick)};
  };
  const wait=(n:number)=>Array.from({length:n},beat);
  return {control,touch,key,beat,wait};
}

test("earned Tide costs 0.12 every physical L or touch hold, with zero post-release upkeep",()=>{
  for(const mode of ["keyboard","touch"] as const)drive(game(earned()),({key,touch,beat,wait})=>{
    const start=()=>mode==="keyboard"?key("KeyL",true):assert(touch.startButton(9,"guard","touch"));
    const stop=()=>mode==="keyboard"?key("KeyL",false):assert(touch.end(9));
    start();const held=wait(180);
    for(const [i,row] of held.entries()){
      assert.equal(row.phase,"guard");assert(row.held);near(row.stamina,100-.12*(i+1));
      assert.equal(row.events.length,0);
    }
    stop();const off=beat();assert.equal(off.phase,"idle");assert(!off.held);near(off.stamina,78.4);
    near(beat().stamina,78.8);
  });
});
test("one-tick release, same-tick tap, and pointer cancellation cannot leave a guard; another thumb can keep steering",()=>{
  for(const mode of ["keyup","pointerup","cancel","same-key","same-pointer"] as const)drive(game(earned()),({key,touch,beat,wait})=>{
    const viaKeys=mode==="keyup"||mode==="same-key",same=mode.startsWith("same");
    const start=()=>viaKeys?key("KeyL",true):assert(touch.startButton(9,"guard","touch"));
    const stop=()=>viaKeys?key("KeyL",false):assert(mode==="cancel"?touch.cancel(9):touch.end(9));
    start();if(!same)assert.equal(beat().phase,"guard");stop();
    assert(wait(4).every(row=>!row.held&&row.phase!=="guard"));
  });
  drive(game(earned()),({touch,key,beat})=>{
    assert(touch.startStick(8));assert(touch.moveStick(8,1,0));assert(touch.startButton(9,"guard","touch"));key("KeyL",true);
    const first=beat();assert.equal(first.phase,"guard");
    assert(touch.end(9));const still=beat();assert.equal(still.phase,"guard");assert(still.held&&still.dx===1);
    key("KeyL",false);
    const off=beat();assert.equal(off.phase,"walk");assert(!off.held&&off.dx===1&&off.x>still.x);
    assert(touch.end(8));
  });
});
test("true wind-tone rolls reach 4; denial cannot latch, re-press at the old floor can fatigue to 0 without auto-renewal",t=>{
  drive(game(earned()),({key,beat,wait})=>{
    key("KeyD",true);wait(34);key("KeyD",false);wait(4);
    for(const [i,k] of ["KeyD","KeyA","KeyD","KeyA","KeyD","KeyA"].entries()){
      key(k,true);key("KeyK",true);const r=beat();key("KeyK",false);key(k,false);
      assert(r.events.some(x=>x.kind==="dodge"));near(r.stamina,100-16*(i+1));wait(20);
    }
    key("KeyL",true);const low=beat();assert.equal(low.phase,"idle");near(low.stamina,4);
    const recovered=wait(16);assert(recovered.some(x=>x.stamina>=7));assert(recovered.every(x=>x.phase==="idle"));
    key("KeyL",false);beat();key("KeyL",true);
    const held=wait(118),empty=held.findIndex(x=>x.stamina===0);
    assert(held[0].stamina>7&&held[0].stamina<9);assert.equal(held[0].phase,"guard");
    assert(empty>50&&empty<80);assert.equal(held[empty].phase,"idle");
    for(const f of held.slice(empty))assert(f.held&&f.phase==="idle");
    assert(held.at(-1)!.stamina>=7);
    key("KeyL",false);beat();key("KeyL",true);assert.equal(beat().phase,"guard");
    t.diagnostic(JSON.stringify({denied:low.stamina,start:held[0].stamina,zeroTick:held[empty].tick,whileStillHolding:held.at(-1)!.stamina}));
  });
});
test("15-tick guard re-press gate is unchanged; cold import of a genuine active hold only preserves numerical stamina",()=>{
  const g=game(earned());
  const data=drive(g,({key,beat,wait})=>{
    key("KeyL",true);assert.equal(beat().phase,"guard");key("KeyL",false);assert.equal(beat().phase,"idle");
    key("KeyL",true);assert.equal(beat().phase,"idle");key("KeyL",false);
    wait(12);key("KeyL",true);assert.equal(beat().phase,"guard");wait(10);
    return JSON.parse(JSON.stringify(g.diary())) as Diary;
  });
  const cold=game(data);
  near(cold.state.hero.stamina,data.hero.stamina);
  drive(cold,({beat})=>{const r=beat();assert.equal(r.phase,"idle");assert(!r.held);near(r.stamina,data.hero.stamina+.4);});
});
test("unlearned Campaign and independent training default are unchanged",()=>{
  const bank=JSON.parse(readFileSync(new URL("./fixtures/guard-019-moon.json",import.meta.url),"utf8"));
  const unopened=game(bank["moon-first-ordinary-block"].book as Diary);
  assert(!unopened.journey.skills.includes("tide"));
  drive(unopened,({key,wait})=>{key("KeyL",true);assert(wait(18).every(x=>x.phase==="idle"&&x.stamina===100));});
  const practice=new MossGame("low");practice.start();
  drive(practice,({key,beat,wait})=>{
    key("KeyL",true);const f=beat();assert.equal(f.phase,"guard");near(f.stamina,100);key("KeyL",false);
    assert.deepEqual(wait(4).map(r=>r.phase),["guard","guard","guard","idle"]);
  });
});
test("a live Bell lane is still parried inside nine, still pays the original direct block cost, and can't be parried after releasing",t=>{
  for(const mode of ["early-release","held-parry","held-block"] as const){
    const g=game(loadBook("earned-two-seal-great-bell-gate"));
    drive(g,({key,beat})=>{
      key("KeyE",true);beat();key("KeyE",false);
      assert.equal(g.journey.region,"arena");assert.equal(g.state.boss?.id,"great-bell");
      const start=mode==="held-parry"?115:mode==="held-block"?107:119;
      let pre:ReturnType<typeof beat>|null=null,current:ReturnType<typeof beat>|null=null;
      for(let i=1;i<=145;i++){
        if(i===1)key("KeyD",true);if(i===106)key("KeyD",false);
        if(i===start)key("KeyL",true);
        if(i===(mode==="early-release"?120:130))key("KeyL",false);
        const has=beat();
        if(i===120)pre=has;if(i===121)current=has;
      }
      assert(pre&&current);
      t.diagnostic(JSON.stringify({mode,tick:current.tick,phase:current.phase,age:current.age,
        before:pre.stamina,after:current.stamina,hp:current.hp,event:current.events.map(e=>e.kind)}));
      if(mode==="early-release"){
        assert(!current.held);assert.equal(current.hp,40);
        assert(current.events.some(e=>e.kind==="hurt"&&e.sourceId==="great-bell"));
        assert(!g.state.events.some(e=>e.kind==="tide-parry"));
      }else if(mode==="held-parry"){
        assert(current.held&&current.age<9);assert.equal(current.hp,56);
        assert.equal(current.events.filter(e=>e.kind==="tide-parry").length,1);
        near(current.stamina,100);assert.equal(g.state.boss?.hp,124);
      }else{
        assert(current.held&&current.age>=9);assert.equal(current.hp,56);
        assert.equal(current.events.filter(e=>e.kind==="block").length,1);
        near(pre.stamina-current.stamina,.12+(g.journey.tone==="tide"?7:10));
      }
    });
  }
});
