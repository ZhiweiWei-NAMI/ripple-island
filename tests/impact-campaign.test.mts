import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {runFixedClock} from '../src/game/scheduler.ts';
import type {Machine} from '../src/game/GameView.tsx';
import type {Cmd} from '../src/game/simulation.ts';
import type {Feedback} from '../src/game/contract.ts';
import {button,input} from './route-tools.ts';
await readyPhysics();

const cases=JSON.parse(readFileSync(new URL('./fixtures/ordinary-combo-replays.json',import.meta.url),'utf8'));
const clocks=(name:string,ms:number,earlyK=false)=>{
 const g=new CampaignGame('low'),d=cases[name];
 const before=new Map<string,PropertyDescriptor|undefined>(),replace=(k:string,v:unknown)=>{before.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{value:v,configurable:true});};
 const inner=g.step.bind(g);let now=0,f=()=>{},stop:undefined|(()=>void);
 try{
  assert.ok(g.load(d.book));g.start();assert.equal(g.state.context?.id,d.gate);
  button(g,'interact');assert.equal(g.journey.region,'arena');
  const origin=g.state.tick,rows:unknown[]=[],tape:number[]=[],got:(Feedback&{rel:number})[]=[],seen=new Set<number>();
  let i=0,current=d.inputChanges[0],wasJ=false,wasK=false;schedule();
  const frame=()=>{
   const tick=g.state.tick-origin+1;
   if(d.inputChanges[i+1]?.[0]===tick)current=d.inputChanges[++i];
   let [,x,z,j,k]=current;
   if(earlyK&&tick>=136){j=0;k=0;}
   const mag=Math.max(1,Math.hypot(x,z)),edges=new Set<Cmd>();
   if(j&&!wasJ)edges.add('attack');if(k&&!wasK||earlyK&&tick===136)edges.add('dodge');
   wasJ=!!j;wasK=!!k;return input({x:x/mag,z:z/mag,heldAttack:wasJ,heldDodge:wasK,edges});
  };
  g.step=(fr)=>{
   inner(fr);tape.push(now);rows.push(structuredClone({state:g.state,physics:g.physics,save:g.diary()}));
   for(const e of g.state.events)if(e.tick>origin&&!seen.has(e.id)){seen.add(e.id);got.push({...e,rel:e.tick-origin});}
  };
  stop=runFixedClock({game:g,keys:{frame,pollPad(){},modality:'keys'},audio:{sync(){}},save(){}} as unknown as Machine,ms);
  for(now=0;g.state.tick-origin<d.length&&now<15000;now+=8)f();
  assert.equal(rows.length,d.length);
  return {tape,rows,got};
 }finally{
  stop?.();g.dispose();
  for(const [k,v]of before){if(v)Object.defineProperty(globalThis,k,v);else Reflect.deleteProperty(globalThis,k);}
 }
 function schedule(){replace('window',{setInterval(fn:()=>void){f=fn;return 0;}});replace('performance',{now:()=>now});replace('document',{hidden:false});}
};
function pair(name:string,n:number,k=false){
 const off=clocks(name,0,k),on=clocks(name,35,k);
 for(let i=0;i<off.rows.length;i++)assert.deepEqual(off.rows[i],on.rows[i],name+' settled tick '+(i+1));
 assert.deepEqual(off.got,on.got);
 const diff=on.tape.at(-1)!-off.tape.at(-1)!;
 assert.ok(Math.abs(diff-35*n)<=8,[name,diff,n].join(','));
 return on;
}
test('real earned Moon dual receipt and Wind full three-cut have the same settled physics/diary with a 1 and 3 hold delay',()=>{
 const moon=pair('two',1),wind=pair('wind',3);
 const damage=(r:typeof moon)=>r.got.filter(e=>e.source==='hero'&&e.target==='boss'&&e.health);
 assert.deepEqual(damage(moon).map(e=>[e.rel,e.health!.before,e.health!.after]),[[335,28,15],[335,25,16]]);
 assert.deepEqual(damage(wind).map(e=>[e.rel,e.kind,e.health!.before,e.health!.after]),[
  [135,'hit',170,160],[159,'hit',160,131],[183,'hit',131,102],[183,'ember-contact',102,80],[184,'wind-contact',80,69]
 ]);
});
test('earned Wind K buffer/cancel, real rock cover and out-of-range whiff preserve the logical result',()=>{
 const k=pair('wind',1,true),cover=pair('rock',0),far=pair('far',0);
 assert.deepEqual(k.got.filter(e=>e.source==='hero'&&e.kind==='dodge').map(e=>e.rel),[142]);
 assert.ok(cover.got.some(e=>e.source==='hero'&&e.kind==='blade-cover'));
 assert.ok(far.got.some(e=>e.source==='hero'&&e.kind==='whiff'));
});
