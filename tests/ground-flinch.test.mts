import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { FIELD, WORLD, type Feedback, type V2 } from "../src/game/contract.ts";
import { floorLegal, readyPhysics, Surface } from "../src/game/physics.ts";
import { safeGroundFlinch } from "../src/game/ground-flinch.ts";
import { button, input } from "./route-tools.ts";
await readyPhysics();
const book=(f:string,k:string)=>JSON.parse(readFileSync(new URL("./fixtures/"+f+".json",import.meta.url),"utf8"))[k].book;
const moon=book("guard-019-moon","moon-first-ordinary-block"),two=book("ordinary-combo-replays","two");
const legs=[[1,1,1],[15,1,0],[84,1,1],[87,1,0],[104,1,-1],[126,1,0],[142,1,1],[183,1,0],[188,0,0],[247,1,1],[248,0,0]];
// The 097 frontal capsule used to charge J247 even when the real moving claw
// and wooden blade were 47 cm apart. Keep that tape intact as a negative.
const livePinch=[...legs.filter(l=>l[0]<188),[188,1,1],[200,0,0],[222,1,0],[223,0,0]];
function run(crab:boolean,start:number,press:boolean,oldTape=false) {
  const g=new CampaignGame("low");
  try{
    assert.ok(g.load(crab?two:moon));g.start();button(g,"interact");assert.equal(g.journey.region,"arena");
    const id=crab?"scissor-crab":"crab-king",rows=[];
    for(let t=1;t<280;t++) {
      const [,x,z]=crab?(oldTape?legs:livePinch).findLast(l=>l[0]<=t)!:(t<=110?[0,1,0]:[0,0,0]);
      const n=Math.max(1,Math.hypot(x,z)),j=press&&t>=start&&t<start+(crab&&!oldTape?1:2);
      g.step(input({x:x/n,z:z/n,run:true,heldAttack:j,edges:new Set(j&&t===start?["attack"]:[])}));
      const s=g.state,b=[s.boss,...(s.adds??[])].find(b=>b?.id===id)!,h=s.hero,c=crab?s.addCues?.[0]:s.cue;
      rows[t]={b:{...b},h:{x:h.x,z:h.z},c:structuredClone(c),events:s.events.filter(e=>e.tick===s.tick)};
    }
    return rows;
  }finally{g.dispose();}
}
for(const [title,small,first,hit,last,hp,nextHurt] of [
  ["crab king at first wind-up step",false,205,211,265,[120,107],248],
  ["scissor crab during active pinch",true,222,230,250,[25,16],235],
  ["same crab king, seven steps earlier while idle",false,198,204,210,[120,107],0],
]as const){
 test(title+": an earned ordinary J physically moves the target away; the matched no-J tape doesn't",()=>{
   const A=run(small,first,true),B=run(small,first,false),id=A[hit].b.id!;
   assert.deepEqual([A[hit-1].b.hp,A[hit].b.hp],hp);assert.equal(B[hit].b.hp,hp[0]);
   const h=A[hit].h,b=A[hit-1].b,x=b.x-h.x,z=b.z-h.z,n=Math.hypot(x,z);
   const d=Array.from({length:8},(_,i)=>{const a=A[hit+i].b,c=B[hit+i].b;return ((a.x-c.x)*x+(a.z-c.z)*z)/n;});
   assert.ok(Math.max(...d.slice(0,5))>(small?.215:.095),JSON.stringify(d));
   assert.ok(Math.max(...d)<(small?.232:.102));
   assert.equal(A[hit].events.filter((e:Feedback)=>e.health?.owner===id && e.kind==="hit").length,1);
   assert.ok(!B.slice(hit-1,last).some(row=>row.events.some((e:Feedback)=>e.health?.owner===id)));
   if(!nextHurt){assert.ok(d[6]>.095,"original free knockback stays in place");return;}
   assert.ok(Math.abs(d[5])<.001,"committed body regains its track; one ordinary hit cannot stall the move");
   // The rune, move clock, committed facing and real damage step stay locked.
   for(let t=hit;t<=last;t++) {
     assert.deepEqual(A[t].c,B[t].c);
     assert.deepEqual([A[t].b.phase,A[t].b.phaseT,A[t].b.actionId,A[t].b.attackYaw],
                      [B[t].b.phase,B[t].b.phaseT,B[t].b.actionId,B[t].b.attackYaw]);
   }
   const hurt=(r:typeof A,t:number)=>r[t].events.filter((e:Feedback)=>e.kind==="hurt"&&e.health?.owner==="hero").map((e:Feedback)=>e.health);
   assert.deepEqual(hurt(A,nextHurt),hurt(B,nextHurt));
   assert.deepEqual(hurt(A,nextHurt),[{before:90,after:small?78:80,owner:"hero"}]);
 });
}
test("former J247 airborne gap gives no damage or flinch; the real pincer still hits on 258",()=>{
 const A=run(true,247,true,true),B=run(true,247,false,true);
 for(let i=253;i<=257;i++){assert.equal(A[i].b.hp,25);assert.equal(B[i].b.hp,25);
  assert.ok(!A[i].events.some((e:Feedback)=>e.health?.owner==="scissor-crab"));}
 const key=(r:typeof A)=>r[258].events.filter((e:Feedback)=>e.kind==="hurt").map((e:Feedback)=>e.health);
 assert.deepEqual(key(A),key(B));assert.deepEqual(key(A),[{before:90,after:78,owner:"hero"}]);
});
test("real arena body cannot be kicked across rock, shoreline, west safe apron or a facing pawn",()=>{
  for(const primary of [true,false]){
    const r=primary?WORLD.metrics.bossRadius:.65,gap=primary?1.215:1.025;
    const rock=WORLD.arena.covers[0],nearRock={x:rock.x+r+rock.r+.009,z:rock.z};
    let z=0;while(floorLegal("arena",{x:1,z:z+.001},r+.004))z+=.001;
    const boundary={x:FIELD.arenaSafeX+(primary?.8:.7)+.008,z:0},cliff={x:1,z};
    const blocked=[{p:nearRock,v:{x:-.19,z:0}},{p:boundary,v:{x:-.19,z:0}},{p:cliff,v:{x:0,z:.19}}];
    for(const {p,v} of blocked) {
      const hero={x:p.x-v.x*9,z:p.z-v.z*9};
      const surface=new Surface("arena",hero,primary?p:null);
      try{
        const extra=primary?null:surface.addExtra(p,r,.46);if(extra)surface.step();
        const target=safeGroundFlinch(p,p,v,primary,WORLD.arena.covers,hero,gap);
        assert.deepEqual(target,p);
        const at=extra?extra.move(target.x-p.x,target.z-p.z):surface.move("boss",target.x-p.x,target.z-p.z,-.065);
        surface.step();assert.ok(Math.hypot(at.x-p.x,at.z-p.z)<.001);
        assert.ok(floorLegal("arena",at,r));assert.ok(at.x>=FIELD.arenaSafeX+(primary?.8:.7));
        assert.ok(Math.hypot(at.x-rock.x,at.z-rock.z)>=r+rock.r-.003);
      }finally{surface.dispose();}
    }
    const p={x:1,z:0},towards={x:.20,z:0},hero={x:p.x+gap+.002,z:0};
    assert.deepEqual(safeGroundFlinch(p,p,towards,primary,[],hero,gap),p);
    assert.deepEqual(safeGroundFlinch(p,p,towards,primary,[],{x:-2,z:0},gap,{x:p.x+1.542,z:0}),p);
    assert.ok(safeGroundFlinch(p,p,towards,primary,[],{x:-2,z:0},gap).x>p.x+.19);
  }
});
test("three live bubbles leave on their original clock and bearing even when steel physically shoves the crab on the launch tick",()=>{
  function launch(press:boolean) {
    const g=new CampaignGame("low");assert.ok(g.load(moon));g.start();button(g,"interact");
    try {
      const t0=g.state.tick,shots:{t:number;pos:V2;v:V2;body:V2}[]=[];
      // Observe the original emitter's actual products before shots() consumes a
      // close-range bubble. Never seed a projectile, or edit a pawn/cue/state.
      const emitter=g as unknown as {fire:(...args:unknown[])=>void},fire=emitter.fire.bind(g);
      emitter.fire=(...args)=>{fire(...args);if(g.state.tick-t0!==248)return;
        const q=g.journey.projectiles.at(-1)!,b=g.state.boss!;
        shots.push({t:g.state.tick-t0,pos:{x:q.x,z:q.z},v:{x:q.vx,z:q.vz},body:{x:b.x,z:b.z}});};
      for(let t=1;t<=248;t++)g.step(input({x:t<=110?1:0,z:0,run:true,
        heldAttack:press&&(t===242||t===243),edges:new Set(press&&t===242?["attack"]:[])}));
      const s=g.state,e=s.events.filter(e=>e.tick===s.tick);
      return {shots,received:e.find(e=>e.health?.owner==="hero")?.health,dealt:e.find(e=>e.health?.owner==="crab-king")?.health};
    } finally {g.dispose();}
  }
  const j=launch(true),n=launch(false);assert.equal(j.shots.length,3);assert.equal(n.shots.length,3);
  assert.deepEqual(j.dealt,{before:120,after:111,owner:"crab-king"});assert.equal(n.dealt,undefined);
  assert.deepEqual(j.received,{before:90,after:80,owner:"hero"});assert.deepEqual(j.received,n.received);
  for(let i=0;i<3;i++){const a=j.shots[i],b=n.shots[i];assert.equal(a.t,b.t);assert.deepEqual(a.v,b.v);
    assert.ok(Math.hypot(a.body.x-b.body.x,a.body.z-b.body.z)>.039);
    assert.ok(Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)<.00002);}
});
