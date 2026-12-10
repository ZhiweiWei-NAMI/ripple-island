import assert from "node:assert/strict";
import test from "node:test";
import {gatherClaimBatch,gatherClaimIsCurrent,gatheringLand,isGatherPickup} from "../src/fx/gather-claim.ts";
import {CampaignGame} from "../src/game/campaign.ts";
import type {GameState} from "../src/game/contract.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {ARCHIPELAGO} from "../src/islands/world.ts";
import {readReceipt} from "../src/game/pickup-receipt.ts";
import {goSite,input,route} from "./route-tools.ts";

await readyPhysics();
const interact=()=>input({edges:new Set(["interact"])});
function empty(g:CampaignGame,n:number){for(let i=0;i<n;i++)g.step(input());}
function reachResource(g:CampaignGame){
  goSite(g,"resource");
  assert.equal(g.state.context?.id,"resource");
}
function harvest(g:CampaignGame){const s=g.state,old=s.tick,epoch=s.epoch,island=gatheringLand(s)!;
  g.step(interact());
  assert.equal(s.tick,old+1);const e=s.events.at(-1)!;
  assert.ok(isGatherPickup(e));assert.equal(e.tick,s.tick);
  assert.equal(readReceipt(s)?.tick,e.tick);assert.equal(readReceipt(s)?.verb,"采集");
  return {s,old,epoch,island,e};
}
function fresh(){const g=new CampaignGame("low");g.start();reachResource(g);return g;}

test("a true current-batch harvest survives 4/5/14 lag without authorizing the next batch",()=>{
  const g=fresh(),{s,old,epoch,island,e}=harvest(g);
  try{
    for(const delay of [0,4,5,14]){
      empty(g,delay-(s.tick-e.tick));
      const grant=gatherClaimBatch(s,old,epoch,island);
      assert.ok(grant&&gatherClaimIsCurrent(s,e,grant),String(delay));
      assert.equal(gatherClaimIsCurrent(s,{...e,id:e.id+23},grant),false);
      assert.equal(gatherClaimIsCurrent(s,{...e,tick:e.tick+1},grant),false);
      assert.equal(gatherClaimBatch(s,e.tick,epoch,island),undefined);
    }
    const past=gatherClaimBatch(s,old,epoch,island)!;
    empty(g,1);
    assert.equal(gatherClaimBatch(s,old,epoch,island),undefined);
    assert.equal(gatherClaimIsCurrent(s,e,past),false);
  }finally{g.dispose()}
});

test("depleted node, wrong scene, wrong tick and paused/reloaded prior receipt cannot authorize",()=>{
  const g=fresh(),{s,old,epoch,island,e}=harvest(g);
  try{
    empty(g,5);
    const grant=gatherClaimBatch(s,old,epoch,island)!;
    assert.equal(gatherClaimBatch(s,old,epoch+1,island),undefined);
    assert.equal(gatherClaimBatch(s,old,epoch,"purple-bell"),undefined);
    assert.equal(gatherClaimIsCurrent(s,{...e,kind:"ending"},grant),false);
    assert.equal(gatherClaimIsCurrent(s,{...e,kind:"claim"},grant),false);
    assert.equal(gatherClaimIsCurrent(s,{...e,sourceId:"chest:morning-moss"},grant),false);
    assert.equal(gatherClaimIsCurrent(s,{...e,kind:"swing"},grant),false);
    assert.equal(gatherClaimIsCurrent({...s,journey:{...s.journey!,region:"sea"}} as GameState,e,grant),false);
    g.pause(true);
    assert.equal(gatherClaimBatch(s,old,epoch,island),undefined);
    assert.equal(gatherClaimIsCurrent(s,e,grant),false);
    g.pause(false);
    const then=s.tick;
    g.step(interact());
    assert.equal(s.events.filter(isGatherPickup).length,1,"no second genuine pickup at a depleted node");
    assert.equal(gatherClaimBatch(s,then,epoch,island),undefined);
    assert.ok(g.load(g.diary()));g.start();
    assert.notEqual(s.epoch,epoch);assert.equal(readReceipt(s),null);
    assert.equal(gatherClaimIsCurrent(s,e,grant),false);
  }finally{g.dispose()}
});

test("two really acquired island materials get distinct single tokens separated by actual scene changes",()=>{
  const g=fresh(),a=harvest(g);
  try{
    const first=gatherClaimBatch(a.s,a.old,a.epoch,a.island)!;
    goSite(g,"dock");g.step(interact());
    for(let i=0;i<25&&g.journey.transition;i++)g.step(input());
    assert.equal(g.journey.region,"sea");
    route(g,ARCHIPELAGO["moon-shell"].dock.water,.27);
    assert.equal(g.state.context?.id,"dock-in:moon-shell");
    g.step(interact());
    for(let i=0;i<25&&g.journey.transition;i++)g.step(input());
    assert.equal(g.journey.island,"moon-shell");
    assert.equal(gatherClaimIsCurrent(g.state,a.e,first),false);
    reachResource(g);
    const b=harvest(g);empty(g,7);
    const second=gatherClaimBatch(b.s,b.old,b.epoch,b.island)!;
    assert.ok(second);assert.notEqual(first.epoch,second.epoch);assert.notEqual(first.eventId,second.eventId);
    assert.equal(gatherClaimIsCurrent(b.s,a.e,second),false);
    assert.equal(gatherClaimIsCurrent(b.s,b.e,second),true);
    assert.equal(g.journey.materials["morning-moss"],12);assert.equal(g.journey.materials["moon-shell"],12);
  }finally{g.dispose()}
});
