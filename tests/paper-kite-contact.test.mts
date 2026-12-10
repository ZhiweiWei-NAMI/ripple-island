import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Box3,Ray,Triangle,Vector3,type SkinnedMesh} from 'three';
import {KITE_PAPER_EDGE,KiteContactSurface} from '../src/actors/kiteContactSurface.ts';
import {NativeCreature} from '../src/actors/creatures.ts';
import {displayFieldCast,isPaperKiteField} from '../src/actors/fieldContactCast.ts';
import {CampaignGame} from '../src/game/campaign.ts';
import {pawn} from '../src/game/simulation.ts';
import {type Pawn} from '../src/game/contract.ts';
import {ORDINARY_CUT} from '../src/game/ordinary-geometry.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {button,input} from './route-tools.ts';
await readyPhysics();
const sampleBook=JSON.parse(readFileSync(new URL('./fixtures/paper-kite-cases.json',import.meta.url),'utf8'));
const make=()=>{
 const g=new CampaignGame('low');
 assert.ok(g.load(sampleBook.save));g.start();assert.equal(g.state.context?.id,'skirmish');button(g,'interact');assert.ok(isPaperKiteField(g.state));return g;
};
const p=(a:Vector3)=>({x:a.x,y:a.y,z:a.z});
const start=(a:Vector3,n:Vector3)=>({...p(a),dx:n.x,dy:n.y,dz:n.z});

test('True weighted torso and wing poses are used from both headings and at game-relevant flying heights',()=>{
 const g=make();let direct=0,close=0,airy=0;
 try{
 for(const yaw of [-Math.PI/2,Math.PI/2])for(const y of [0,.609,1.245])for(const phase of ['windup','active'] as const){
  const actor=new NativeCreature('paper-kite','paper-kite');
  try{
   const foe:Pawn={...pawn({x:.70,z:-.46},40,yaw),id:'paper-kite',look:'paper-kite',y,yaw,attackYaw:yaw,
    phase,phaseT:phase==='windup'?33:4,phaseDuration:36,progress:phase==='windup'?.92:.11};
   // An explicit posed unit test, not a claimed player-input record.
   actor.update({...g.state,tick:57,elapsed:57/60},foe);
   const m=actor.rig.skin,sur=new KiteContactSurface(actor),data=actor.fieldTopology();
   assert.equal(sur.bodyFaces,258);assert.ok(sur.bodyVertices>0&&sur.bodyVertices<185);
   const tags=(face:number)=>data.f[face].slice(0,3).map(i=>data.b[data.v[i][3]][0]);
   const triangles=data.f.flatMap((_,f)=>tags(f).every(x=>x==='body'||x==='nose'||x==='rim.L'||x==='rim.R')
    ?[[f,new Triangle(...[0,1,2].map(j=>m.getVertexPosition(3*f+j,new Vector3()).applyMatrix4(m.matrixWorld)) as [Vector3,Vector3,Vector3])]] as const:[]);
   const B=new Box3();triangles.forEach(([,v])=>{B.expandByPoint(v.a).expandByPoint(v.b).expandByPoint(v.c)});
   const C=new Vector3(),ray=new Ray(),d=new Vector3(1,0,0),last=new Vector3();
   const direction=yaw>0?1:-1;d.x=direction;
   for(let j=0;j<9;j++)for(let k=0;k<9;k++){
    const a=new Vector3(direction>0?B.min.x-.40:B.max.x+.40,B.min.y-.16+(B.max.y-B.min.y+.32)*j/8,B.min.z-.14+(B.max.z-B.min.z+.28)*k/8);
    const blade=start(a,d);ray.set(a,d);
    const exact=triangles.some(([,t])=>!!ray.intersectTriangle(t.a,t.b,t.c,false,last)&&last.distanceTo(a)<ORDINARY_CUT.radius);
    const result=sur.touch(57,blade,ORDINARY_CUT.radius,foe);
    if(exact){++direct;assert.ok(result,'missed an actually intersected face');}
    if(result){
     const f=triangles.find(([i])=>i===result.face)?.[1];assert.ok(f);
     C.set(result.sheet.x,result.sheet.y,result.sheet.z);
     assert.ok(f.closestPointToPoint(C,last).distanceTo(C)<.0000005);
     const offset=C.clone().sub(a);assert.ok(Math.abs(offset.dot(d)-result.span)<.0000004);
     assert.ok(offset.addScaledVector(d,-result.span).length()<=KITE_PAPER_EDGE+1e-7);
     assert.ok(result.span<ORDINARY_CUT.radius&&result.span>=.027-1e-7);if(!exact)++close;
    }
   }
   const c=new Vector3();B.getCenter(c);
   assert.equal(sur.touch(57,start(new Vector3(B.min.x-.40,c.y,B.min.z-.075),new Vector3(1,0,0)),ORDINARY_CUT.radius,foe),null);
   assert.equal(sur.touch(57,start(new Vector3(B.min.x-.40,c.y,c.z),new Vector3(1,0,0)),.3999,foe),null,'no forward tip padding');
   assert.equal(sur.touch(57,start(new Vector3(B.min.x-.40,c.y,c.z),new Vector3(1,0,0)),ORDINARY_CUT.radius,foe,()=>false),null);
   if(y>.61){assert.equal(sur.touch(57,start(new Vector3(B.min.x-.40,1.04,c.z),new Vector3(1,0,0)),ORDINARY_CUT.radius,foe),null);++airy;}
  }finally{actor.dispose();}
 }
 assert.ok(direct>100&&close>10&&airy===4,{direct,close,airy});
 }finally{g.dispose();}
});

test('Real same Wind-room approach: miss the old empty shell, hit a real body/edge exactly once and not the skill ledger on empty',()=>{
 for(const c of sampleBook.cases){
  const g=make();try{
   const s=g.state, t0=s.tick, foe=s.boss!;const relevant=[], sightings=new Set<number>();
   for(const f of c.tape){
    const mag=Math.max(1,Math.hypot(f.x,f.z));
    g.step(input({x:f.x/mag,z:f.z/mag,run:f.run,heldAttack:f.j,edges:f.j?new Set(['attack']):new Set()}));
    for(const e of s.events){
     if(e.tick<=t0||e.source!=='hero'||sightings.has(e.id))continue;
     sightings.add(e.id);
     if(e.kind==='hit'||e.kind==='whiff'||e.kind==='swing')relevant.push({...e,rel:e.tick-t0});
    }
   }
   const live=relevant.filter(e=>e.kind!=='swing');
   assert.equal(relevant.filter(e=>e.kind==='swing').length,1);
   assert.deepEqual(live.map(t=>[t.rel,t.kind,t.targetId??null,t.health?.after??null]),c.expected);
   assert.deepEqual([g.journey.windBeat,g.journey.ember],c.mark);
   assert.equal(foe.hp,c.hp);
  }finally{g.dispose();}
 }
});

test('Leaving through real E or importing then re-entering uses a fresh native body instance, never an old scene epoch',()=>{
 const g=make();
 try{
  const s=g.state,old=displayFieldCast(s,s.boss!).world,oldTick=s.tick,epoch=s.epoch;
  const m=old.children[0] as SkinnedMesh;
  let disposed=0;m.geometry.addEventListener('dispose',()=>disposed++);
  assert.equal(displayFieldCast(s,s.boss!).world,old);
  for(let i=0;i<100&&s.context?.id!=='return';i++)g.step(input({x:-1,run:true}));
  assert.equal(s.context?.id,'return');button(g,'interact');assert.equal(s.journey?.region,'land');assert.equal(disposed,1);assert.equal(isPaperKiteField(s),false);
  assert.equal(s.context?.id,'skirmish');button(g,'interact');assert.ok(s.epoch>epoch&&s.tick>oldTick&&isPaperKiteField(s));
  const fresh=displayFieldCast(s,s.boss!).world;assert.notEqual(fresh,old);assert.equal(fresh.userData.motion.look,'paper-kite');
  let imported=0;(fresh.children[0] as typeof m).geometry.addEventListener('dispose',()=>imported++);
  assert.ok(g.load(sampleBook.save));assert.equal(imported,1);
  button(g,'interact');assert.notEqual(displayFieldCast(s,s.boss!).world,fresh);
 }finally{g.dispose();}
});
