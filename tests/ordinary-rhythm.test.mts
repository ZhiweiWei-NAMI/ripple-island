import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, type Feedback } from "../src/game/contract.ts";
import { input, button } from "./route-tools.ts";
import type { Cmd } from "../src/game/simulation.ts";
await readyPhysics();

// The imported snapshots were made at actual doorways along legitimate island
// progression. All remaining positions, targets and stamina come from inputs.
const fixtures=JSON.parse(readFileSync(new URL("./fixtures/ordinary-combo-replays.json",import.meta.url),"utf8"));
type Seen=Feedback&{rel:number};
const own=(z:Seen[],k:string)=>z.filter(e=>e.kind===k&&e.source==="hero");
const damage=(z:Seen[])=>z.filter(e=>e.source==="hero"&&(e.kind==="hit"||e.kind==="interrupt")&&e.bladeActionId!==undefined&&e.health&&e.health.before>e.health.after);
function run(name:string){
 const d=fixtures[name],g=new CampaignGame("low");try{
 const s=g.state;assert.ok(g.load(d.book));g.start();assert.equal(s.context?.id,d.gate);button(g,"interact");assert.equal(g.journey.region,"arena");
 const origin=s.tick,got:Seen[]=[],ids=new Set<number>(),rows=[];
 let n=0,f=d.inputChanges[0],j=false,k=false;
 for(let t=1;t<=d.length;t++){
  if(d.inputChanges[n+1]?.[0]===t)f=d.inputChanges[++n];
  const [,x,z,fj,fk]=f,mag=Math.max(1,Math.hypot(x,z)),edges=new Set<Cmd>();
  if(fj&&!j)edges.add("attack");if(fk&&!k)edges.add("dodge");
  j=!!fj;k=!!fk;g.step(input({x:x/mag,z:z/mag,edges,heldAttack:j,heldDodge:k}));
  for(const e of s.events)if(e.tick>origin&&!ids.has(e.id)){ids.add(e.id);got.push({...e,rel:e.tick-origin});}
  rows.push({t,style:s.hero.normalCut,phase:s.hero.phase,age:s.hero.phaseT,beat:g.journey.windBeat,ember:g.journey.ember});
 }
 return {got,rows,beat:g.journey.windBeat,ember:g.journey.ember};
 }finally{g.dispose();}
}
test("three true ordinary impacts share the original 6–11 contact interval and one cleave-linked wind release",()=>{
 const{got,rows}=run("wind"),swings=own(got,"swing"),hit=damage(got),wind=own(got,"wind-release");
 assert.deepEqual(swings.map(e=>[e.rel,e.variant,e.normalCut]),[[129,1,"flat"],[153,0,"rising"],[177,1,"cleave"]]);
 assert.deepEqual(hit.map(e=>[e.rel,e.normalCut,e.health?.before,e.health?.after]),[[135,"flat",170,160],[159,"rising",160,131],[183,"cleave",131,102]]);
 assert.deepEqual(hit.map(e=>e.bladeActionId),swings.map(e=>e.bladeActionId));
 for(const [i,sw] of swings.entries()){
  for(let age=0;age<RULE.heroAttack;age++) assert.equal(rows[sw.rel-1+age].style,sw.normalCut);
  assert.ok(hit[i].bladeContactAge!>=RULE.activeStart&&hit[i].bladeContactAge!<=RULE.activeEnd);
 }
 assert.equal(rows[200].style,undefined);
 assert.equal(wind.length,1);assert.equal(wind[0].rel,184);assert.equal(wind[0].originCutActionId,swings[2].bladeActionId);
 assert.equal(wind[0].normalCut,"cleave");assert.equal(wind[0].bladeActionId,undefined);
 assert.deepEqual([135,159,183].map(t=>rows[t-1].beat),[1,2,0]);
 assert.equal(own(got,"wind-start").length,1);
});
test("two same-step target receipts on one ordinary sweep advance exactly one learned beat",()=>{
 const{got,beat}=run("two"),swings=own(got,"swing"),h=damage(got);
 assert.equal(h.length,2);
 assert.deepEqual(h.map(e=>e.targetId).sort(),["bubble-shell","scissor-crab"]);
 assert.equal(swings.length,1);assert.equal(swings[0].normalCut,"flat");
 assert.equal(h[0].rel,h[1].rel);assert.equal(h[0].bladeActionId,h[1].bladeActionId);
 assert.equal(beat,1);assert.equal(own(got,"wind-release").length,0);
});
for(const name of ["rock","back","far"])test("a real "+name+" miss keeps the ordinary style, and only learned Wind counts it",()=>{
 const{got,beat,ember}=run(name),swings=own(got,"swing");
 assert.ok(swings.length>0&&swings.every(e=>e.normalCut==="flat"));
 assert.equal(damage(got).length,0);
 assert.ok(own(got,name==="rock"?"blade-cover":"whiff").length);
 assert.equal(own(got,"wind-release").length,0);assert.equal(beat,name==="back"?0:swings.length);assert.equal(ember,0);
});
