import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Triangle,Vector3,type SkinnedMesh} from 'three';
import {readyPhysics} from '../src/game/physics.ts';
import {button,input} from './route-tools.ts';
import {mount,fixture,replay,type Leg} from './armor-019-play.ts';
import {displayFieldCast} from '../src/actors/fieldContactCast.ts';
import {originalBodySource} from '../src/actors/creatures.ts';
import {bellSkirtBodyReply,bellSkirtRebound,bellSkirtReceipt,drawBellSkirtSparks} from '../src/game/bell-skirt.ts';
import type {CampaignGame} from '../src/game/campaign.ts';
await readyPhysics();
const stage=fixture('guard-019-field.json')['purple-practice-front-windup-direct'];
const keys:Leg[]=JSON.parse(readFileSync(new URL('./fixtures/guard-ordinary-skin-inputs.json',import.meta.url),'utf8')).purple;
const mark=keys.findIndex(x=>x[2]?.includes('J')),before=keys.slice(0,mark),after=keys.slice(mark);
const begin=()=>{const g=mount(stage,'skirmish');assert.equal(g.journey.keys.length,3);button(g,'interact');assert.equal(g.state.boss?.id,'bell-shell');return g;};
function rig(g:CampaignGame){
 const f=g.state.boss!,w=displayFieldCast(g.state,f).world,m=w.getObjectByName('moss.cast.bell-shell.folded-and-bound') as SkinnedMesh;
 return {m,source:originalBodySource(m)!,hinge:m.skeleton.bones.find(b=>b.name.endsWith('.shell.hinge'))!};
}
const contact=new Vector3(),p0=new Vector3(),tr=new Triangle();
test('exact committed fork contacts the genuine raised skirt, rebounds and brings paper sparks but takes no HP',t=>{
 const g=begin();try{
  const run=replay(g,keys),es=run.events.filter(bellSkirtReceipt);assert.equal(es.length,1);const e=es[0],f=g.state.boss!;
  assert.equal(f.hp,32);assert.equal(f.foeArmor?.layers,1);assert.equal(e.health,undefined);assert.equal(f.phase,'windup');assert(f.phaseT*4>=f.phaseDuration);
  const {source,m}=rig(g),n=e.bellSkirtFace!;assert.equal(source.f.length,2342);
  const face=source.f[n];assert(face.slice(0,3).every(i=>source.v[i].length===4&&source.b[source.v[i][3]][0]==='shell.hinge'));
  for(const [i,v] of [tr.a,tr.b,tr.c].entries())m.getVertexPosition(n*3+i,v).applyMatrix4(m.matrixWorld);
  contact.set(e.x,e.y,e.z);assert(tr.closestPointToPoint(contact,p0).distanceTo(contact)<.00001);
  let spark=0;assert(drawBellSkirtSparks(e,2,()=>spark++));assert(spark>=4);
  const old=bellSkirtRebound(g.state,g.state.hero);assert.equal(old?.dt,0);assert(old!.age>=6);
  for(let i=0;i<4;i++)g.step(input());
  const again=bellSkirtRebound(g.state,g.state.hero),body=bellSkirtBodyReply(g.state,f);
  assert(again&&again.age<old!.age);assert.equal(body?.push,0);assert(body!.brace>.6);
  assert.equal(f.hp,32);assert(!g.state.events.some(e=>e.health?.owner==='bell-shell'||e.armorBreak));
  t.diagnostic(JSON.stringify({raised:f.phase,activeAge:e.bladeContactAge,triangle:n,tick:e.tick,closedHP:f.hp,rewind:again.age,spark}));
 }finally{g.dispose();}
});
test('actual recover blade pays 27 once and moves the original skirt away, unlike matched no-J recovery',t=>{
 const g=begin(),q=begin();try{
  const head:Leg[]=[...before,[8,64,'']],without:Leg[]=after.map(([d,n])=>[d,n,'']);
  replay(g,head);replay(q,head);const hit=replay(g,after).events.find(e=>e.health?.owner==='bell-shell');
  replay(q,without);assert.deepEqual(hit?.health,{owner:'bell-shell',before:32,after:5});
  assert.equal(hit?.cutOpening,'recover');assert.equal(g.state.boss?.phase,'recover');assert.equal(q.state.boss?.phase,'recover');
  assert.equal(q.state.boss!.hp,32);assert(!q.state.events.some(e=>e.kind==='swing'||bellSkirtReceipt(e)));
  for(let i=0;i<3;i++){g.step(input());q.step(input());}
  const hitRig=rig(g),normal=rig(q);
  assert(bellSkirtBodyReply(g.state,g.state.boss!)!.push>.8);assert.equal(bellSkirtBodyReply(q.state,q.state.boss!),undefined);
  const move=hitRig.hinge.position.distanceTo(normal.hinge.position),turn=hitRig.hinge.quaternion.angleTo(normal.hinge.quaternion);
  assert(move>.07&&turn>.15);assert(!g.state.events.some(e=>e.armorBreak||bellSkirtReceipt(e)));
  t.diagnostic(JSON.stringify({tick:hit!.tick,pushM:move,extraRadians:turn,normalRecoverHP:q.state.boss!.hp,hitHP:g.state.boss!.hp}));
 }finally{g.dispose();q.dispose();}
});
test('no attack restores the emitted native active skirt to guard and no invisible block/price is emitted',t=>{
 const g=begin();try{
  replay(g,before);const states=new Set(),rots=new Map<string,number[]>();
  for(let i=0;i<160;i++){g.step(input());const b=g.state.boss!,phase=b.phase;states.add(phase);
   if(!rots.has(phase))rots.set(phase,rig(g).hinge.quaternion.toArray());}
  assert(states.has('active')&&states.has('recover')&&states.has('idle'));
  assert.notDeepEqual(rots.get('active'),rots.get('recover'));assert.notDeepEqual(rots.get('recover'),rots.get('idle'));
  assert.equal(g.state.boss?.hp,32);assert(!g.state.events.some(e=>e.kind==='swing'||bellSkirtReceipt(e)||e.health?.owner==='bell-shell'));
  t.diagnostic(JSON.stringify({states:[...states],hingeAngles:[...rots]}));
 }finally{g.dispose();}
});
