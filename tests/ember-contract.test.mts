import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import type {Feedback} from "../src/game/contract.ts";
import type {Cmd} from "../src/game/simulation.ts";
import {button,input} from "./route-tools.ts";
await readyPhysics();
const load=(n:string)=>JSON.parse(readFileSync(new URL("./fixtures/"+n,import.meta.url),"utf8"));
const books=load("earned-ember-entries.json"),combos=load("ordinary-combo-replays.json");
type InputOne={x:number; z:number; j?:boolean; k?:boolean};
type Seen=Feedback&{rel:number};
const fn=(x=0,z=0,j=false,k=false):InputOne=>({x,z,j,k});
function run(book:any,ctx:string,tape:InputOne[]){
 const g=new CampaignGame("low"),s=g.state;
 try{
  assert.ok(g.load(book));g.start();assert.equal(g.journey.skills.includes("ember"),true);
  assert.equal(s.context?.id,ctx);assert.equal(g.journey.ember,0);
  if(ctx!=="puzzle"){button(g,"interact");assert.equal(g.journey.region,"arena");}
  const ep=s.tick,record=new Map<number,Seen>(),counts:number[][]=[];
  let j=false,k=false,mark=0;
  let atFlare: {id?:string;x:number;z:number}[]=[];
  for(const v of tape){
   const l=Math.max(1,Math.hypot(v.x,v.z)),edges=new Set<Cmd>();
   if(v.j&&!j)edges.add("attack");if(v.k&&!k)edges.add("dodge");
   j=!!v.j;k=!!v.k;g.step(input({x:v.x/l,z:v.z/l,heldAttack:j,heldDodge:k,edges}));
   for(const e of s.events)if(e.tick>=ep&&e.kind!=="enter")record.set(e.id,{...e,rel:e.tick-ep});
   if(s.events.some(e=>e.kind==="ember-start"&&e.tick===s.tick))
    atFlare=[s.boss,...s.adds??[]].flatMap(b=>b?[{id:b.id,x:b.x,z:b.z}]:[]);
   if(g.journey.ember!==mark){mark=g.journey.ember;counts.push([s.tick-ep,mark]);}
  }
  const es=[...record.values()];
  const of=(k:Feedback["kind"])=>es.filter(e=>e.kind===k&&e.source==="hero");
  const honest=es.filter(e=>(e.kind==="hit"||e.kind==="interrupt")&&e.source==="hero"&&e.health&&e.bladeActionId!==undefined);
  return {counts,mark,charge:of("ember-mark"),starts:of("ember-start"),hits:of("ember-contact"),
   of,honest,atFlare,puzzle:g.journey.flags.includes("puzzle:red-maple")};
 }finally{g.dispose();}
}
function decodeCase(q:any){
 let k=0;
 return Array.from({length:q.length},(_,i)=>{
  if(q.inputChanges[k+1]?.[0]===i+1)k++;
  const [,x,z,j,a]=q.inputChanges[k];
  return fn(x,z,!!j,!!a);
 });
}
const decode=(name:string)=>decodeCase(combos[name]);
test("three true ordinary HP hits expose 1, 2, 3; consume three exactly at one ember release",()=>{
 const q=run(combos.wind.book,"boss",decode("wind"));
 assert.deepEqual(q.counts,[[135,1],[159,2],[183,0]]);
 assert.deepEqual(q.charge.map(e=>[e.rel,e.emberMark?.count,e.emberMark?.via]),[[135,1,"ordinary"],[159,2,"ordinary"],[183,3,"ordinary"]]);
 assert.deepEqual(q.charge.map(e=>e.originCutActionId),q.honest.map(e=>e.bladeActionId));
 assert.deepEqual(q.charge.map(e=>e.emberMark?.targetId),["sea-lantern","sea-lantern","sea-lantern"]);
 assert.equal(q.starts.length,1);const r=q.starts[0];
 assert.equal(r.rel,183);assert.equal(r.originCutActionId,q.honest[2].bladeActionId);assert.equal(r.emberMark?.count,3);
 assert.equal(r.radius,3);assert.equal(r.halfAngle,Math.PI);assert.equal(r.skillCoverMask,3);
 assert.equal(q.hits.length,1);assert.equal(q.hits[0].rel,183);
 assert.deepEqual(q.hits[0].health,{owner:"sea-lantern",before:102,after:80});
 assert.equal(q.hits[0].bladeActionId,undefined);assert.equal(q.of("wind-release")[0].rel,184);
});
test("two target receipts in the same step award only one ember mark",()=>{
 const q=run(books.moon,"skirmish",decode("two"));
 assert.equal(q.honest.length,2);assert.equal(q.honest[0].rel,q.honest[1].rel);
 assert.equal(q.honest[0].bladeActionId,q.honest[1].bladeActionId);
 assert.equal(q.mark,1);assert.deepEqual(q.charge.map(e=>[e.rel,e.emberMark?.count]),[[335,1]]);
 assert.equal(q.charge[0].originCutActionId,q.honest[0].bladeActionId);assert.equal(q.starts.length,0);
});
for(const defense of ["backward-air-cut","accepted-roll"] as const)test(defense+" cannot spend two earned ember marks",()=>{
 const t=decode("wind");
 if(defense==="backward-air-cut")for(let i=176;i<t.length;i++) t[i]=fn(i<188?-1:0,0,i===176);
 else for(let i=172;i<t.length;i++)t[i]=i===172?fn(1,0,true,true):fn();
 const q=run(combos.wind.book,"boss",t);
 assert.equal(q.honest.length,2);assert.equal(q.mark,2);assert.equal(q.starts.length,0);
 assert.deepEqual(q.charge.map(e=>e.emberMark?.count),[1,2]);
 assert.ok(defense==="accepted-roll"? q.of("dodge").some(e=>e.rel===173):q.of("whiff").some(e=>e.rel>177));
});
function staticCut(v:number,count:number,len:number){
 return Array.from({length:len},(_,i)=>{
  const t=count>1?0:i<29?0:i<58?29:58;
  return fn(i===t?v:0,0,i>=t&&i<t+count);
 });
}
test("brazier receives only the original ordinary action, not the subsequent charged release",()=>{
 const q=run(books.brazier,"puzzle",staticCut(1,23,60));
 assert.equal(q.of("heavy-start").length,1);assert.equal(q.of("heavy-impact").length,1);
 assert.equal(q.mark,1);assert.equal(q.puzzle,false);assert.equal(q.starts.length,0);
 assert.deepEqual(q.charge.map(e=>[e.rel,e.emberMark?.via,e.emberMark?.targetId]),[[9,"brazier","puzzle:red-maple"]]);
});
test("three actual strikes on the brazier still light the path; facing away does nothing",()=>{
 const q=run(books.brazier,"puzzle",staticCut(1,1,94));
 const after=run(books.brazier,"puzzle",staticCut(1,1,127));
 const away=run(books.brazier,"puzzle",Array.from({length:94},(_,i)=>[0,29,58].includes(i)?fn(-1,0,true):fn()));
 assert.deepEqual(q.charge.map(e=>[e.rel,e.emberMark?.count]),[[9,1],[38,2],[67,3]]);
 assert.equal(q.starts.length,1);assert.equal(q.starts[0].radius,2.28);
 assert.equal(q.puzzle,false,"lit, not yet burned through");assert.equal(after.puzzle,true);
 assert.equal(q.hits[0].targetId,"puzzle:red-maple");assert.equal(q.hits[0].health,undefined);
 assert.equal(away.puzzle,false);assert.equal(away.mark,0);assert.equal(away.starts.length,0);
});

test("the third actual cut also strikes a different real body near the outside of the ember disc",()=>{
 const q=run(books.moon,"skirmish",decodeCase(books.outer));
 assert.equal(q.starts.length,1);
 const f=q.starts[0],other=q.atFlare.find(p=>p.id==="scissor-crab")!;
 assert.equal(f.rel,156);
 const shell=Math.hypot(other.x-f.x,other.z-f.z)-.72;
 assert.ok(shell>2.95&&shell<3);
 assert.equal(q.honest.find(e=>e.rel===f.rel)?.targetId,"bubble-shell");
 assert.equal(f.emberMark?.targetId,"bubble-shell");
 const h=q.hits.filter(e=>e.targetId==="scissor-crab");
 assert.equal(h.length,1);
 assert.equal(h[0].rel,f.rel);
 assert.deepEqual(h[0].health,{owner:"scissor-crab",before:25,after:7});
});
