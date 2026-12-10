import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {Triangle,Vector3} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ORDINARY_CUT} from '../src/game/ordinary-geometry.ts';
import {ARCHIPELAGO,walkable} from '../src/islands/world.ts';
import {chimeBody} from '../src/islands/world-data/chime-layout.ts';
import {makeChimes} from '../src/scene/puzzleChimes.ts';
import {siteChime} from '../src/fx/puzzle-chimes.ts';
import type {Feedback} from '../src/game/contract.ts';
import {input,button} from './route-tools.ts';
await readyPhysics();
const purple='purple-bell';
// Produced by physical walking from the older legitimate two-seal west approach;
// no tests edit this file, a pawn, an input event, a ward, a reward or puzzle state.
const saved=JSON.parse(fs.readFileSync(new URL('./fixtures/earned-purple-west-vestibule.json',import.meta.url),'utf8'));
const sites=ARCHIPELAGO[purple].sites.filter(p=>p.kind==='puzzle'),bronze=sites.map(s=>chimeBody(s,s.order as 1|2|3));
const paths=[[39.35,-80.88],[39.62,-80.48],[40.26,-80.0]];
const wait=(g:CampaignGame,n:number)=>{for(let i=0;i<n;i++)g.step(input());};
function fresh(){const g=new CampaignGame('low');assert.ok(g.load(saved));g.start();assert.equal(g.journey.keys.length,2);assert.equal(g.journey.room,'序厅');return g;}
function walk(g:CampaignGame,x:number,z:number,station?:number){
 const h=g.state.hero;for(let t=0;t<240;t++){
  const dx=x-h.x,dz=z-h.z,d=Math.hypot(dx,dz);if(station?g.state.context?.id==='puzzle-'+station:d<.065){wait(g,7);return;}
  g.step(input({x:dx/d,z:dz/d}));assert.ok(walkable(purple,h,.21,g.journey.flags));assert.ok(!g.journey.flags.includes('purple-wall-open'));
 }assert.fail(`blocked going to ${x}, ${z}`);
}
function go(g:CampaignGame,n:number){const p=paths[n-1];walk(g,p[0],p[1],n);assert.equal(g.state.context?.id,'puzzle-'+n);}
const toward=(g:CampaignGame,n:number)=>Math.atan2(bronze[n-1].x-g.state.hero.x,bronze[n-1].z-g.state.hero.z);
function slash(g:CampaignGame,yaw:number){
 const start=g.state.tick,h=g.state.hero;g.step(input({x:Math.sin(yaw),z:Math.cos(yaw),edges:new Set(['attack'])}));const action=h.actionId,committed=g.state.tick;
 assert.equal(h.phase,'attack');assert.ok(g.state.events.some(e=>e.kind==='swing'&&e.bladeActionId===action&&e.tick===committed));
 for(let n=0;n<ORDINARY_CUT.activeFirst;n++){assert.ok(!g.state.events.some(e=>e.kind==='chime-strike'&&e.bladeActionId===action));g.step(input());}
 wait(g,19);const entries=g.state.events.filter(e=>e.tick>start),hits=entries.filter(e=>e.kind==='chime-strike'),whiff=entries.filter(e=>e.kind==='whiff');assert.ok(hits.length<=1,'one physical blade cannot silently ring the rest of the rack');assert.equal(whiff.length,hits.length?0:1);
 if(hits.length){const e=hits[0];assert.equal(e.bladeActionId,action);assert.ok(e.bladeContactAge!>=6&&e.bladeContactAge!<=11);assert.equal(e.tick-committed,Math.ceil(e.bladeContactAge!-1e-7));assert.ok(e.bladeHilt);const span=new Vector3(e.x,e.y,e.z).distanceTo(new Vector3(e.bladeHilt!.x,e.bladeHilt!.y,e.bladeHilt!.z));assert.ok(span>0&&span<=ORDINARY_CUT.radius+1e-8);}
 assert.equal(g.journey.crystals,54);assert.ok(!g.journey.flags.includes('purple-wall-open'));return {hits,entries,action};
}
// Independent of the gameplay intersection routine: compare reported contact with
// actual Faceted Paper's Three geometry buffer, posed by the production scene.
function nativeSurfaceDistance(mesh:ReturnType<typeof makeChimes>,e:Feedback,age:number,previous?:Feedback){
 const i=e.variant,r=mesh.range[i];mesh.pose(i,age,previous?.kind==='chime-recall',previous&&previous.nx<-.12?-1:1);
 const attr=mesh.geom.getAttribute('position'),tri=new Triangle(),p=new Vector3(e.x,e.y,e.z),q=new Vector3();let best=Infinity;
 // First 16 triangles form the wire; the bronze body is the following 108, then comes the tongue.
 for(let v=r.start+48;v<r.mid;v+=3){tri.a.fromBufferAttribute(attr,v);tri.b.fromBufferAttribute(attr,v+1);tri.c.fromBufferAttribute(attr,v+2);best=Math.min(best,tri.closestPointToPoint(p,q).distanceTo(p));}
 return best;
}
test('West approach: three real ordinary sweep styles hit the native bronze and original puzzle once; ringing metal remains hittable on its moving face',()=>{
 const g=fresh(),mesh=makeChimes();try{walk(g,36.12,-81.16);const e:Feedback[]=[];
  for(let n=1;n<=3;n++){
   go(g,n);const cut=slash(g,toward(g,n));assert.equal(cut.hits.length,1);const q=cut.hits[0];e.push(q);
   assert.equal(q.targetId,'puzzle-'+n);assert.equal(q.chimeResult,n===3?'complete':'progress');assert.equal(siteChime(q),['chime_low','chime_mid','chime_high'][n-1]);assert.ok(nativeSurfaceDistance(mesh,q,-1)<.00001);
   assert.equal(g.journey.puzzles[purple],n);assert.equal(cut.entries.filter(e=>e.kind==='chest-rope').length,n===3?1:0);
  }
  assert.deepEqual(e.map(v=>v.normalCut),['flat','rising','cleave']);assert.ok(g.journey.flags.includes('puzzle:purple-bell'));assert.ok(!g.journey.flags.includes('chest:purple-bell'));
  // Re-strike this still-moving bell, not an enlarged rest hitbox. An E stroke
  // makes a much stronger comparison than the nearly settled ordinary cadence.
  const last=g.state.events.at(-1)!.id;button(g,'interact');const manual=g.state.events.find(e=>e.id>last&&e.kind==='chime-strike')!;assert.ok(manual);assert.equal(manual.bladeActionId,undefined);
  const again=slash(g,toward(g,3));assert.equal(again.hits.length,1);const hit=again.hits[0];assert.equal(hit.targetId,'puzzle-3');assert.equal(hit.chimeResult,'free');assert.equal(again.entries.filter(e=>e.kind==='chest-rope').length,0);
  const t=hit.tick-manual.tick+hit.bladeContactAge!-Math.ceil(hit.bladeContactAge!-1e-7);
  assert.ok(nativeSurfaceDistance(mesh,hit,t,manual)<.00001);assert.ok(nativeSurfaceDistance(mesh,hit,-1)>.001,'rest mesh must measurably differ from this actually ringing copper');
 }finally{mesh.geom.dispose();g.dispose();}
});
test('No range substitute: remote, reverse, between-bell miss; three overlapping E discs never make the neighbor ring without metal',()=>{
 const g=fresh();try{walk(g,36.12,-81.16);assert.equal(slash(g,toward(g,1)).hits.length,0);go(g,1);
  assert.equal(slash(g,toward(g,1)+Math.PI).hits.length,0);assert.equal(g.journey.puzzles[purple]??0,0);go(g,2);
  const near=sites.filter(v=>Math.hypot(v.x-g.state.hero.x,v.z-g.state.hero.z)<v.reach);assert.equal(near.length,3);assert.equal(g.state.context?.id,'puzzle-2');
  assert.equal(slash(g,0).hits.length,0);assert.equal(g.journey.puzzles[purple]??0,0);assert.ok(!g.journey.flags.includes('puzzle:purple-bell'));
 }finally{g.dispose();}
});
test('The E candidate, expected note and far neighbor do not choose what the real directional sword reaches first',()=>{
 const g=fresh();try{walk(g,36.12,-81.16);go(g,1);assert.equal(g.state.context?.id,'puzzle-1');
  const wanted=3,cut=slash(g,toward(g,wanted));assert.equal(cut.hits.length,1);assert.equal(cut.hits[0].targetId,'puzzle-2','physical middle blocked the farther high, despite the nearer E accepting low');assert.equal(cut.hits[0].chimeResult,'reset');
  assert.equal(g.journey.puzzles[purple],0);assert.ok(!g.journey.flags.includes('puzzle:purple-bell'));assert.ok(!cut.entries.some(e=>e.kind==='chest-rope'));const after=g.state.events.at(-1)!.id;
  button(g,'interact');const genuine=g.state.events.find(e=>e.id>after&&e.kind==='chime-strike')!;assert.equal(genuine.targetId,'puzzle-1');assert.equal(genuine.bladeActionId,undefined);assert.equal(genuine.chimeResult,'progress');assert.equal(g.journey.puzzles[purple],1);
 }finally{g.dispose();}
});

test('Only the actual bronze of the ringing instrument reflects brief impact light; wire, neighbours, free-vibrating metal, and teaching echo retain their real colours',()=>{
 const ch=makeChimes();try{
  const color=ch.geom.getAttribute('color'),base=Array.from(color.array),r=ch.range[1],delta=()=>base.map((v,i)=>Math.abs(v-color.array[i])),changed=(a:number,b:number)=>delta().slice(a*3,b*3).filter(x=>x>.001).length;
  ch.pose(1,0,false);const count=(r.mid-r.copper)*3;
  assert.ok(changed(r.copper,r.mid)>.92*count);assert.equal(changed(0,r.copper),0);assert.equal(changed(r.mid,color.count),0);
  const peak=Math.max(...delta());ch.pose(1,4,false);const trail=Math.max(...delta());assert.ok(trail>0&&trail<peak*.6);
  ch.pose(1,8,false);assert.deepEqual(Array.from(color.array),base);ch.pose(1,0,true);assert.deepEqual(Array.from(color.array),base);
  for(const age of [5,14,40]){ch.pose(1,age,true);assert.deepEqual(Array.from(color.array),base);}
 }finally{ch.geom.dispose();}
});
