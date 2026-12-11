import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {bellSegmentContact} from "../src/game/bell.ts";
import {WORLD} from "../src/game/contract.ts";
import {button,input} from "./route-tools.ts";

await readyPhysics();
const book=readFileSync(new URL("./fixtures/earned-two-seal-great-bell-gate.json",import.meta.url),"utf8");
function run(route: "open"|"cover"|"edge"|"parry", opened=false){
  const g=new CampaignGame("low");g.load(JSON.parse(book));g.start();button(g,"interact");
  // Explicit state sentinel only: field opens this world ID in another boss encounter,
  // not a demonstrated player-accessible column destruction inside this Bell fight.
  if(opened)g.state.openedCovers=["slate-north"];
  const out=[] as {i:number;hp:number;boss:number;phase:string|undefined;lanes:boolean[]|undefined;stamina:number;shots:number;age:number;events:typeof g.state.events}[];
  try{
    for(let i=1;i<=175;i++){
      const cmd=route==="cover"
        ? i<=24||i>92&&i<=102?{x:1}:i<=92?{x:1,z:-1}:{}
        : i<=105?{x:1,z:route==="edge"&&i<=56?-1:0}:{};
      g.step(input({...cmd,...(route==="parry"&&i>=115&&i<=129?{heldGuard:true,...(i===115?{edges:new Set(["guard" as const])}:{})}:{})}));
      const s=g.state;
      out.push({i,hp:s.hero.hp,boss:s.boss!.hp,phase:s.bell?.phase,lanes:s.bell?.sonic?.map(v=>v.alive),stamina:s.hero.stamina,shots:g.journey.projectiles.length,age:s.hero.phaseT,events:s.events.filter(e=>e.tick===s.tick)});
    }
    return out;
  }finally{g.dispose();}
}
const at=(r:ReturnType<typeof run>,i:number)=>r[i-1];
const hits=(r:ReturnType<typeof run>)=>r.filter(f=>f.events.some(e=>e.kind==="hurt"&&e.target==="hero"));
const crashes=(r:ReturnType<typeof run>)=>r.flatMap(f=>f.events.filter(e=>e.kind==="cover-crash"&&e.sourceId==="great-bell"&&e.targetId==="slate-north").map(e=>({f,e})));
test("earned open lane strikes with original 16 received damage, no annular extra event",()=>{
  const r=run("open");
  assert.deepEqual(at(r,111).lanes,[true,true,true,true]);
  assert.equal(at(r,120).hp,56);
  assert.deepEqual(hits(r).map(f=>[f.i,f.hp]),[[121,40]]);
  assert.deepEqual(at(r,121).lanes,[true,false,false,true]);
  assert.equal(at(r,121).shots,0,"outward lanes must not enter generic projectile integrator");
});
test("earned north cover: stopped lane is extinguished the same tick on the radius, with no shadow damage",()=>{
  const r=run("cover"), c=crashes(r), stone=WORLD.arena.covers[0];
  assert.deepEqual(c.map(({f})=>f.i),[144,147]);
  assert.deepEqual(c[0].f.lanes,[false,true,true,true]);
  assert.deepEqual(c[1].f.lanes,[false,false,true,true]);
  for(const {e} of c)assert.ok(Math.abs(Math.hypot(e.x-stone.x,e.z-stone.z)-stone.r)<1e-8);
  assert.equal(hits(r).length,0);
  assert.equal(at(r,175).hp,56);
});
test("earned edge approach at the old annular hit does not take damage without a real lane",()=>{
  const r=run("edge");
  assert.equal(at(r,127).phase,"wave");
  assert.equal(at(r,150).hp,56);
  assert.equal(hits(r).length,0);
});
test("earned Tide L catches contact once and same clapper authority returns 23",()=>{
  const r=run("parry");
  assert.equal(hits(r).length,0);
  assert.equal(at(r,121).events.filter(e=>e.kind==="tide-parry").length,1);
  assert.equal(at(r,121).stamina,Math.min(100,at(r,120).stamina+7),"successful Tide keeps the original capped stamina return");
  assert.ok(at(r,121).age<9);
  assert.equal(at(r,121).shots,1);
  assert.equal(at(r,140).events.filter(e=>e.kind==="reflect-contact"&&e.targetId==="great-bell").length,1);
  assert.equal(at(r,140).boss,124);
  assert.equal(at(r,140).phase,"stunned");
});
test("opened cover sentinel excludes slate from collision; real geometry tangent and first-hit ordering",()=>{
  const r=run("cover",true);
  assert.equal(crashes(r).length,0);
  assert.deepEqual(at(r,147).lanes,[true,true,true,true]);
  const a={x:0,z:0}, b={x:5,z:0}, pillar={x:1,z:1}, body={x:2,z:0};
  assert.equal(bellSegmentContact(a,b,pillar,1),.2);
  assert.equal(bellSegmentContact(a,b,{x:1,z:1.00001},1),null);
  assert.ok(bellSegmentContact(a,b,pillar,1)!<bellSegmentContact(a,b,body,.4)!);
});
