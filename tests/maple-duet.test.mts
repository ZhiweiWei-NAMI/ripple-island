import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {bossBandStore} from "../src/presentation/boss-band-model.ts";
import {input,button} from "./route-tools.ts";
import type {Cmd} from "../src/game/simulation.ts";
const book=JSON.parse(readFileSync(new URL("./fixtures/earned-maple-fox-gate.json",import.meta.url),"utf8"));
await readyPhysics();
function enter(){
  const g=new CampaignGame("low");
  assert.ok(g.load(book)); g.start(); assert.equal(g.state.context?.id,"boss");
  button(g,"interact"); assert.equal(g.state.journey?.keys.length,3);
  assert.deepEqual([g.state.boss?.hp,g.state.adds?.[0].hp],[82,63]);
  return g;
}
function record(g:CampaignGame){
  const s=g.state, j=g.journey,N=s.tick;
  const releases:{t:number;end:number;who:string}[]=[], gusts=new Set<number>(), cries:unknown[]=[],clear:number[]=[];
  let cursor=s.events.at(-1)?.id??0;
  return {releases,cries,clear,take(){
    const t=s.tick-N,r=s.boss!;
    if(r.phase==="active"&&r.phaseT===1)
      releases.push({t,end:t,who:"red"});
    if(r.phase==="active" && r.phaseT>=1 && (s.bossMove==="sweep"?r.phaseT<=12:r.y>.065)){
      const red=releases.findLast(v=>v.who==="red"); if(red)red.end=t;
    }
    for(const e of s.events.filter(e=>e.id>cursor)){
      if(e.kind==="fox-lament")cries.push([e.sourceId,e.targetId]);
      if(e.kind==="clear")clear.push(t);
      if(e.kind==="slam"){
        const red=releases.findLast(v=>v.who==="red");if(red)red.end=t;
      }
      cursor=e.id;
    }
    const newGusts=j.projectiles.filter(a=>a.kind==="gust"&&a.source==="gold-fox"&&!a.reflected&&!gusts.has(a.id));
    if(newGusts.length){
      assert.equal(newGusts.length,2); for(const a of newGusts) gusts.add(a.id);
      releases.push({t,end:t,who:"gold"});
    }
  }};
}
for(const initial of ["red","gold"] as const) test("Maple duet: first real release "+initial+", both actual danger windows at least 48 ticks apart",()=>{
  const g=enter(),log=record(g);
  try{
    for(let i=1;i<=500&&g.journey.region==="arena";i++){
      g.step(input({x:initial==="gold"&&i<=42?1:0}));log.take();
    }
    assert.equal(log.releases[0]?.who,initial);
    assert.ok(log.releases.some(v=>v.who==="red")&&log.releases.some(v=>v.who==="gold"));
    for(let i=1;i<log.releases.length;i++) if(log.releases[i-1].who!==log.releases[i].who)
      assert.ok(log.releases[i].t-log.releases[i-1].end>=48,JSON.stringify(log.releases));
  } finally{g.dispose();}
});
for(const fallen of ["red","gold"] as const) test("Maple duet: "+fallen+" falls first, the actual survivor alone cries and keeps its own full bar; last defeat alone clears",()=>{
  const g=enter(),s=g.state,j=g.journey,log=record(g);
  let send=()=>{};const store=bossBandStore(g,cb=>(send=cb,()=>{})),off=store.subscribe(()=>{});
  let first=0;
  try{
    for(let i=1;i<=1600&&j.region==="arena";i++){
      const h=s.hero,r=s.boss!,k=s.adds![0],op=first?(fallen==="red"?k:r):k;
      let dx=0,dz=0,J=false,tea=false;
      if(fallen==="red"&&!first){
        dx=i<=42?1:0; J=i>=150&&(i-150)%24===0;
      } else {
        const x=op.x+(i<=35?.3:0)-h.x, z=op.z+(i<=35?2.5:0)-h.z, a=Math.atan2(z,x), d=Math.hypot(x,z);
        dx=d>.66&&Math.abs(Math.cos(a))>=.382?Math.sign(x):0;
        dz=d>.66&&Math.abs(Math.sin(a))>=.382?Math.sign(z):0;
        J=d<2.05&&i%20===(fallen==="gold"?6:2); tea=h.hp<40&&i%100===0;
      }
      const n=Math.max(1,Math.hypot(dx,dz)),edges=new Set<Cmd>();if(J)edges.add("attack");if(tea)edges.add("tea");
      g.step(input({x:dx/n,z:dz/n,heldAttack:J,edges}));log.take();send();
      if(!first&&(r.hp===0||k.hp===0)){
        first=i;
        const values=fallen==="red"?[[0,82],[63,63]]:[[82,82],[0,63]];
        assert.deepEqual(store.read()?.foxes?.map(v=>[v.hp,v.max]),values);
        assert.deepEqual(log.cries,[fallen==="red"?["gold-fox","red-fox"]:["red-fox","gold-fox"]]);
        assert.deepEqual(log.clear,[]);assert.ok(!s.defeated&&!s.claimed&&!j.clears.includes("red-maple"));
      }
      if(first&&s.defeated){
        assert.ok(r.hp===0&&k.hp===0&&j.clears.includes("red-maple"));assert.equal(log.cries.length,1);
        assert.equal(log.clear.length,1);assert.equal(j.keys.length,3);return;
      }
    }
    assert.fail("last survivor or the second defeat remained unreachable");
  } finally{off();g.dispose();}
});

// Retain the previously earned three-seal approach and the exact original defensive inputs.
// The quiet lane must not be spoiled by a melee hit while the two actual blades pass.
for(const variant of ["stand","roll","gap","shield"] as const) test("Maple gold volley regression, same physical approach: "+variant,()=>{
  const g=enter(),s=g.state,j=g.journey,h=s.hero,keys=new Set<string>();
  let fire=-1,initialHP=0;const seen=new Set<string>(),sides=new Map<number,number>(),last=new Map<number,number>();
  try{
    for(let i=0;i<480&&j.region==="arena";i++){
      const shots=j.projectiles.filter(v=>v.source==="gold-fox"&&!v.reflected);
      if(fire<0&&shots.length===2)fire=s.tick;
      const t=fire<0?-1:s.tick-fire, edges=new Set<Cmd>();
      if(t===2)keys.add("s");
      if(t===14){keys.clear();keys.add("d");}if(t===19)keys.clear();
      if(t===30)initialHP=h.hp;
      if(variant==="roll"){if(t===55){keys.add("d");edges.add("dodge");}if(t===56)keys.clear();}
      if(variant==="shield"){if(t===61){keys.add("d");keys.add("l");edges.add("guard");}if(t===62)keys.delete("d");if(t===71)keys.delete("l");}
      if(variant==="gap"){
        if(t===42)keys.add("w");if(t===54){keys.clear();keys.add("a");}if(t===69)keys.clear();if(t===73)keys.add("d");if(t===84)keys.clear();
        if(t>=42)for(const a of shots){
          const dx=a.x-h.x,dz=a.z-h.z,v=Math.hypot(a.vx,a.vz),forward=(dx*a.vx+dz*a.vz)/v;
          if((last.get(a.id)??forward)<0&&forward>=0)sides.set(a.id,(dz*a.vx-dx*a.vz)/v);
          last.set(a.id,forward);
        }
      }
      if(t>=30)for(const e of s.events)if(e.tick===s.tick){seen.add(e.kind);if(e.health?.owner==="hero"&&variant==="stand"){
        assert.equal(e.sourceId,"gold-fox");assert.equal(e.health.before-e.health.after,9);
      }}
      if(t===85){
        assert.ok(initialHP>0);
        assert.equal(initialHP-h.hp,variant==="stand"?9:0);
        if(variant==="roll"){assert.ok(seen.has("dodge")&&seen.has("whiff"));}
        if(variant==="shield"){assert.ok(seen.has("tide-parry")&&seen.has("reflect")&&seen.has("reflect-contact"));}
        if(variant==="gap"){
          const a=[...sides.values()];assert.equal(a.length,2);assert.ok(a[0]*a[1]<0);assert.ok(a.every(d=>Math.abs(d)>.54));
          assert.ok(!seen.has("dodge")&&!seen.has("reflect")&&!seen.has("block")&&!seen.has("hurt"));
        }return;
      }
      g.step(input({x:Number(keys.has("d"))-Number(keys.has("a")),z:Number(keys.has("s"))-Number(keys.has("w")),heldGuard:keys.has("l"),edges}));
    }assert.fail("the gold volley did not arrive");
  }finally{g.dispose();}
});
