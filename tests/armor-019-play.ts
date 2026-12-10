import fs from "node:fs";
import assert from "node:assert/strict";
import {CampaignGame} from "../src/game/campaign.ts";
import {input} from "./route-tools.ts";
import type {Cmd,Diary} from "../src/game/simulation.ts";
import {foeArmorRaised} from "../src/game/foe-armor.ts";

export type Leg=[number,number,string?];
export type Replay={book:Diary;legs:Leg[]};
export const fixture=(file:string):Record<string,Replay>=>JSON.parse(fs.readFileSync(new URL("./fixtures/"+file,import.meta.url),"utf8"));
const dirs=[[1,0],[1,-1],[1,1],[0,-1],[0,1],[-1,0],[-1,-1],[-1,1],[0,0]];

export function mount(r:Replay,gate:string){
  const g=new CampaignGame("low");assert.ok(g.load(r.book));g.start();assert.equal(g.state.context?.id,gate);return g;
}

export function replay(g:CampaignGame,legs:Leg[]){
  const s=g.state,t=s.tick,events:typeof s.events=[],motion=[];
  let l="";
  for(const [d,n,keys=""] of legs){
    const [x,z]=dirs[d],length=Math.max(1,Math.hypot(x,z));
    for(let i=0;i<n;i++){
      const e=new Set<Cmd>();
      if(keys.includes("J")&&!l.includes("J"))e.add("attack");
      if(keys.includes("K")&&!l.includes("K"))e.add("dodge");
      if(keys.includes("L")&&!l.includes("L"))e.add("guard");
      g.step(input({x:x/length,z:z/length,heldAttack:keys.includes("J"),heldDodge:keys.includes("K"),heldGuard:keys.includes("L"),edges:e}));l=keys;
      for(const ev of s.events)if(ev.tick===s.tick)events.push({...ev});
      motion.push({tick:s.tick,foes:[s.boss,...s.adds??[]].filter(b=>!!b).map(b=>({id:b.id,
         state:b.phase,duration:b.phaseDuration,hp:b.hp,armor:b.foeArmor?.layers,raised:foeArmorRaised(b)}))});
    }
  }
  return {events,motion,t0:t};
}
