import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics } from "../src/game/physics.ts";
import { pawn } from "../src/game/simulation.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD } from "../src/game/contract.ts";
import { firstCutContact, standardCutHeight } from "../src/game/cut-contact.ts";
import { goSite, input, button } from "./route-tools.ts";
await readyPhysics();

test("GP09: from actual hilt choose nearest blade entry, not the candidate nearest the hero's feet",()=>{
 const hero=pawn({x:0,z:0},100,0),r=WORLD.metrics.bossRadius*.91;
 const nearCenter=pawn({x:.78,z:1.10},23,0),nearSurface=pawn({x:0,z:1.50},23,0);
 assert.ok(Math.hypot(nearCenter.x,nearCenter.z)<nearSurface.z);
 for(const cast of [[nearCenter,nearSurface],[nearSurface,nearCenter]]){
  const result=firstCutContact(hero,8,cast,[],nearCenter);assert.equal(result?.type,'body');
  if(result?.type!=='body')throw Error();assert.equal(result.who,nearSurface);
  assert.ok(Math.abs(result.span-(1.50-.26-r))<1e-9);
 }
 // Preference survives genuine coincident bodies but is not an invisible selector.
 const same=pawn({x:0,z:nearSurface.z},12,0);
 assert.equal((firstCutContact(hero,8,[nearSurface,same],[],same) as any)?.who,same);
 // Slightly longer physical blade, unchanged target body, rear, lateral, dead and vertical filters.
 const added=pawn({x:0,z:.26+1.445+r},10,0);assert.equal(firstCutContact(hero,8,[added],[],added)?.type,'body');
 for(const [x,z] of [[0,-1],[r+.061,1.23],[0,.26+1.562+r]]){
  const outside=pawn({x,z},10,0);assert.equal(firstCutContact(hero,8,[outside],[],outside),null);
 }
 assert.equal(firstCutContact(hero,8,[{...nearSurface,y:.87},{...nearSurface,hp:0},{...nearSurface,phase:'dead'}],[],null),null);
 // The old 6cm edge tolerance isn't new extra reach; a bare rim can still graze.
 const graze=pawn({x:r+.04,z:1.02},18,0);
 assert.equal(firstCutContact(hero,8,[graze],[],graze)?.type,'body');
});

test('GP09: a tall real collision face stops the same blade in front of a body, but a lower prop below the blade does not',()=>{
 const hero=pawn({x:0,z:0},100,0),foe=pawn({x:0,z:1.70},25,0);
 const c={x:0,z:.95,id:"slate-north",r:.28,h:1.12};
 const at=firstCutContact(hero,8,[foe],[c],foe);assert.equal(at?.type,'cover');
 assert.ok(at && Math.abs(at.z-(c.z-c.r))<1e-8 && at.nz<-.9999 && at.span>0);
 assert.ok(at.y-.024<c.h && Math.abs(at.y-standardCutHeight(0,8,at.span))<1e-10);
 // Same XZ, below true swept edge; does not block just because another target is near a low prop.
 const below={...c,id:'stump-south',h:.91};
 assert.equal(firstCutContact(hero,8,[foe],[below],foe)?.type,'body');
 assert.equal(firstCutContact(hero,8,[foe],[{...c,z:2.3}],foe)?.type,'body');
});

test('GP09: reproducible ordinary Morning two-foe traversal, one committed cut cannot miss the actual second foe or double-hit the first',()=>{
 const g=new CampaignGame('low');g.start();goSite(g,'skirmish');button(g,'interact');
 const s=g.state,h=s.hero,seed=37,tape=[];const hits=[];
 const n=seed%4;
 for(let t=0;t<150;t++){
  const alive=[s.boss!,...s.adds!].filter(x=>x.hp>0);if(alive.length<2)break;
  const aim=alive[(Math.floor(t/(95+seed%49))+Math.floor(seed/4))%2],frac=n===0?.23:n===1?.61:n===2?.85:0;
  const px=aim.x*frac+(1-frac)*(alive[0].x+alive[1].x)/2,pz=aim.z*frac+(1-frac)*(alive[0].z+alive[1].z)/2;
  const dx=px-h.x,dz=pz-h.z,d=Math.hypot(dx,dz);
  const yaw=Math.atan2(dx,dz)+Math.sin((t+seed*9)*.079)*(.28+(seed%6)*.117);
  const atk=t%(14+seed%7)===0&&d<2.7;tape.push(atk);
  g.step(input({x:Math.sin(yaw),z:Math.cos(yaw),run:true,edges:atk?new Set(['attack']):new Set()}));
  for(const e of s.events.filter(e=>e.tick===s.tick&&['hit','interrupt','whiff'].includes(e.kind)&&e.source==='hero'))hits.push({t,kind:e.kind,id:e.targetId});
 }
 assert.equal(tape[128],true);assert.deepEqual(hits.filter(e=>e.t>=128),[{t:135,kind:'hit',id:'moss-roller'}]);
 assert.equal(s.adds![0].hp,0);assert.equal(s.boss!.hp,24);assert.ok(!g.journey.flags.includes('field:morning-moss'));g.dispose();
});
