import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {livePostcardOpening} from "../src/game/postcard-opening.ts";
import {siteOf} from "../src/islands/world.ts";
import {input} from "./route-tools.ts";
import type {Frame, Diary} from "../src/game/simulation.ts";

await readyPhysics();
// Native v2 export: five earned seals at the *unlit* lighthouse; no postcard flag.
const checkpoint:Diary=JSON.parse(readFileSync(new URL("./fixtures/five-seals-before-light.json",import.meta.url),"utf8"));
const post=siteOf("lighthouse-center","postcard")!;
const porch=[[25.5,-34.6],[29.11,-38.4],[29.11,-39.35],[28.92,-41.44],[26.64,-43.15],[26.35,-43.38]];
const inside=[24.99,-43.64], rim=[25.61,-43.53], away=[25.99,-43.47];
function play(book=checkpoint){
  const g=new CampaignGame("low"); assert.equal(g.load(book),true); g.start();
  const s=g.state, j=g.journey, pulses:{id:number,from:number,to:number}[]=[];
  const distance=()=>Math.hypot(s.hero.x-post.x,s.hero.z-post.z);
  function step(f:Partial<Frame>={}){
    const from=distance();g.step(input(f));const e=livePostcardOpening(s);
    if(e && !pulses.some(row=>row.id===e.id))pulses.push({id:e.id,from,to:distance()});
  }
  function walk([x,z]:number[]){
    for(let i=0;i<550;i++){
      const dx=x-s.hero.x,dz=z-s.hero.z,d=Math.hypot(dx,dz);
      if(d<.068)return;
      const scale=Math.min(1,d/.64)/d;step({x:dx*scale,z:dz*scale});
    }
    assert.fail('unreachable test waypoint: '+[x,z,s.hero.x,s.hero.z]);
  }
  const wait=(n=30)=>{for(let i=0;i<n;i++)step()};
  const press=()=>step({edges:new Set(["interact"])});
  const lamp=()=>{walk([23.99,-32.64]);assert.equal(s.context?.id,"lighthouse");press();wait();assert.equal(j.ending,"lit");walk([24.64,-33.32]);};
  return {g,s,j,pulses,walk,wait,press,lamp,distance};
}

test("two real feet enter the bottle's authored reach; hysteresis and manual reopen issue only a view edge",()=>{
  const a=play();try{
    a.lamp();porch.forEach(a.walk); a.wait();assert.ok(a.distance()>1.30);
    assert.equal(a.pulses.length,0);a.walk(inside);
    const crossing=a.pulses[0];assert.ok(crossing,"walking across the radius should open both designs");
    assert.ok(crossing.from>post.reach && crossing.to<=post.reach);
    assert.deepEqual([a.j.keys.length,a.j.crystals,a.j.ending,a.j.postcard],[5,110,"lit",null]);
    assert.equal(a.j.flags.includes("postcard-sent"),false);
    a.g.pause(true);a.g.pause(false);a.wait();a.walk(rim);
    assert.ok(a.distance()>post.reach && a.distance()<1.30);
    a.walk(inside);a.wait();assert.equal(a.pulses.length,1,"cancel, resume and rim jitter must not reopen");
    a.press();assert.equal(a.pulses.length,2,"explicit reopen inside remains available");
    a.g.pause(true);a.g.pause(false);a.wait();a.walk(away);assert.ok(a.distance()>1.3);
    a.walk(inside);a.wait();assert.equal(a.pulses.length,3);
    assert.equal(a.g.command("postcard","boat"),true);assert.equal(a.g.command("postcard","moss"),false);
    a.walk(away);a.walk(inside);a.press();assert.equal(a.pulses.length,3);
    assert.deepEqual([a.j.ending,a.j.postcard,a.j.crystals,a.j.flags.filter(f=>f==="postcard-sent").length],["postcard","boat",110,1]);
  }finally{a.g.dispose();}
});

test("unlit round trip is silent; importing an earned diary at the bottle is not an approach",()=>{
  const a=play();try{
    porch.forEach(a.walk);a.walk(inside);a.wait();
    assert.equal(a.pulses.length,0);assert.equal(a.j.flags.includes("postcard-open"),false);
    a.walk(away);[...porch].reverse().forEach(a.walk);a.lamp();porch.forEach(a.walk);a.walk(inside);
    const saved=a.g.diary(),b=play(saved);
    try{
      assert.equal(b.s.context?.id,"postcard");b.wait();b.g.pause(true);b.g.pause(false);b.wait();
      b.walk(rim);b.walk(inside);b.wait();assert.equal(b.pulses.length,0);
      b.walk(away);b.walk(inside);b.wait();assert.equal(b.pulses.length,1);
      assert.deepEqual([b.j.ending,b.j.postcard,b.j.flags.includes("postcard-sent")],["lit",null,false]);
    }finally{b.g.dispose();}
  }finally{a.g.dispose();}
});
