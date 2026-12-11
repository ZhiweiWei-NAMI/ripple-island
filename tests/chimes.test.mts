import test from "node:test";
import assert from "node:assert/strict";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics, len } from "../src/game/physics.ts";
import { ARCHIPELAGO, walkable } from "../src/islands/world.ts";
import {bronzeRim} from "../src/islands/world-data/chime-layout.ts";
import { CHIME_BEATS, chimeContact } from "../src/game/chimes.ts";
import { goSite,route,input,button } from "./route-tools.ts";
await readyPhysics();
test("GP08 · actual E on three standing bells: struck note, earned/corrected/failed order, non-solving chamber echo with independent pause/epoch, and free play",()=>{
  const g=new CampaignGame("low");g.start();goSite(g,"dock");button(g,"interact");while(g.journey.transition)g.step(input());
  const id="purple-bell";route(g,ARCHIPELAGO[id].dock.water,.25);button(g,"interact");while(g.journey.transition)g.step(input());
  assert.equal(g.journey.island,id);assert.equal(g.journey.keys.length,0,"ordinary outer land stays accessible without a boss or seal");assert.equal(g.state.boss,null);
  const q=ARCHIPELAGO[id].sites.filter(p=>p.kind==="puzzle").sort((a,b)=>a.order!-b.order!);
  const station=(k:1|2|3)=>{
    const p=q[k-1],h=g.state.hero;
    for(const [x,z] of [[-.47,.285],[.47,-.285],[-.32,.185],[.32,-.185],[0,0]]){
      const to={x:p.x+x,z:p.z+z};if(!walkable(id,to,.34,g.journey.flags))continue;
      route(g,to,.035);for(let t=0;t<26;t++)g.step(input());
      if(g.state.context?.id===p.id){assert.ok(len(h,p)<p.reach+.01);return;}
    }
    throw Error("no actual target "+p.id);
  };
  const strike=(k:1|2|3,expected:string)=>{
    const old=g.state.events.at(-1)?.id??0,feet={x:g.state.hero.x,z:g.state.hero.z};button(g,"interact");
    const after=g.state.events.filter(e=>e.id>old&&e.kind==="chime-strike");
    assert.equal(after.length,1);const e=after[0],p=q[k-1],a=chimeContact(p,k,feet);
    assert.equal(e.tick,g.state.tick);assert.equal(e.source,"hero");assert.equal(e.targetId,p.id);assert.equal(e.variant,k-1);assert.equal(e.chimeResult,expected);
    assert.ok(len(e,a)<1e-6&&Math.abs(e.y-a.y)<1e-6);
    const rim=bronzeRim(p,k);
    const geom=Math.min(...rim.map((v,i)=>{const w=rim[(i+1)%rim.length],q=Math.hypot(v.x-e.x,v.z-e.z)+Math.hypot(e.x-w.x,e.z-w.z);return Math.abs(q-Math.hypot(w.x-v.x,w.z-v.z));}));
    assert.ok(geom<1e-8,"A real manual E must land on an actual finite original bronze lip edge");
    return e;
  };
  station(2);const origin=g.diary();const hit=strike(2,"reset"),h0=g.state.tick;assert.equal(g.journey.puzzles[id],0);
  for(let t=0;t<12;t++)g.step(input());
  g.pause(true);const pauseAt=g.state.tick;for(let t=0;t<100;t++)g.step(input());assert.equal(g.state.tick,pauseAt);g.pause(false);
  for(let t=0;t<93;t++)g.step(input());
  const ch=g.state.events.filter(e=>e.id>hit.id&&e.kind==="chime-recall");
  assert.deepEqual(ch.map(e=>e.tick-h0),[...CHIME_BEATS]);assert.deepEqual(ch.map(e=>e.variant),[0,1,2]);assert.deepEqual(ch.map(e=>e.targetId),q.map(p=>p.id));
  assert.ok(ch.every(e=>e.source==="world"));assert.equal(g.journey.puzzles[id],0);assert.ok(!g.journey.flags.includes("puzzle:"+id));assert.equal(g.state.events.filter(e=>e.kind==="chime-strike").length,1,"no phantom held strike");
  const fault=strike(2,"reset");g.step(input());const saved=g.diary();assert.ok(g.load(saved));g.start();for(let i=0;i<100;i++)g.step(input());assert.ok(!g.state.events.some(e=>e.kind==="chime-recall"),"loading a diary must not resume a prior room echo");assert.ok(fault);
  station(1);strike(1,"progress");strike(1,"reset");assert.equal(g.journey.puzzles[id],0,"repeated low bell resets sequence progress to zero");
  // Direct new strikes take priority over a periodic clue. Test at the first true playable point before beat 30.
  for(let t=0;t<2;t++)g.step(input());strike(1,"progress");
  station(2);strike(2,"progress");station(3);strike(3,"complete");const earned=g.diary(), purse=g.journey.crystals;
  assert.deepEqual(g.journey.keys,origin.journey!.keys);assert.ok(g.journey.flags.includes("puzzle:"+id));assert.equal(g.journey.puzzles[id],3);
  strike(3,"free");station(1);strike(1,"free");assert.equal(g.journey.crystals,purse);assert.deepEqual(g.journey.flags,earned.journey!.flags);
  assert.ok(g.load(earned));g.start();station(2);strike(2,"free");
  g.dispose();
});
