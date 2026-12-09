'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const A=require('../../src/animation/actor-adapter.js');
const C=require('../../src/animation/scene-cues.js');
const project=path.resolve(process.argv[2]||'.'),worldPath=path.resolve(process.argv[3]||'src/world/morning-moss.m2.json');
const read=f=>JSON.parse(fs.readFileSync(f,'utf-8'));
const expected={hero:'hero/hero-atlas.json',ake:'harbor/ake-atlas.json',
 'moss-hopper':'morning-moss/moss-hopper-atlas.json','moss-roller':'morning-moss/moss-roller-atlas.json','moss-king':'morning-moss/moss-king-atlas.json'};
const assets={},checked=[];
function test(s,fn){fn();checked.push(s)}
const ns=(a={})=>({simTick:10,x:400,y:260,z:0,id:'actor',direction:'S',phase:'idle',phaseElapsedTicks:0,phaseDurationTicks:50,...a});
test('each registered schema validates every original clip, rect and ground pivot without mutating JSON',()=>{
 for(const [name,loc] of Object.entries(expected)){
  const raw=read(path.join(project,'assets/runtime',loc)),locked=JSON.stringify(raw);
  assets[name]=A.normalize(name,raw);
  assert.equal(JSON.stringify(raw),locked);
  assert.deepEqual(Object.keys(assets[name].directions),A.DIR);
  assert(Object.isFrozen(assets[name]));
 }
});
test('8 vector directions and exact frozen-facing correspondence; never mirror',()=>{
 for(const [i,d] of A.DIR.entries()){
  const a=i*Math.PI/4;const got=A.directionOf(Math.sin(a),Math.cos(a));
  assert.equal(got,d);
  for(const v of Object.values(assets)){
   const result=A.select(v,ns({direction:d}));
   assert.equal(result.requested,d);
   assert.equal(result.frame.direction||result.frame.guideDirection,d);
  }
 }
 assert.equal(A.directionOf(0,0,'NW'),'NW');
});
test('true reference indexing, not interpolated pixels; no review path reachable via live actions',()=>{
 for(const [id,n] of [['hero','turn'],['hero','arena'],['ake','stitch'],['moss-king','combat-reference']]){
  const a=assets[id];
  for(let f=0;f<30;f++){
   const v=A.exactReviewFrame(a,n,f);assert.equal(v.status,'review');assert.equal(v.frame.index,f);assert.equal(v.frame.tMs,f*100);
  }
  assert.equal(A.exactReviewFrame(a,n,30).status,'missing-frame');
  for(let k=0;k<30;k++)assert.notEqual(A.select(a,ns({phase:n,direction:'SW',phaseElapsedTicks:k})).status,'review');
 }
});
test('one available heading may animate; missing gait or heading stays legacy',()=>{
 const h=assets['moss-hopper'], ake=assets.ake;
 assert.equal(A.select(assets.hero,ns({phase:'move'})).status,'legacy-required');
 assert.equal(A.select(assets.hero,ns({phase:'move'}),{allowFacingFallback:true}).status,'facing-only');
 assert.equal(A.select(h,ns({phase:'tell',direction:'NW'})).status,'legacy-required');
 for(let f of [0,1,10,35,50]){
  const s=ns({phase:'tell',phaseElapsedTicks:f});const r=A.select(h,s);assert.equal(r.status,'motion');assert.equal(r.clip,'attack');
  assert([0,1,2,3].includes(r.frame.index));
 }
 assert.equal(A.select(ake,ns({direction:'SW',phaseElapsedTicks:6})).frame.index,1);
 assert.equal(A.select(ake,ns({direction:'W',phaseElapsedTicks:6})).status,'facing-only');
});
test('same game clock yields identical pose under render-rate changes or duplicate paints',()=>{
 const a=assets['moss-hopper'],d=ns({phase:'tell'});
 const ds=[1,3,17,33,49].map(phaseElapsedTicks=>({...d,phaseElapsedTicks}));
 const once=ds.map(s=>A.select(a,s).frame.index);
 const more=ds.map(s=>{A.select(a,s);A.select(a,s);return A.select(a,s).frame.index});
 assert.deepEqual(once,more);assert.notEqual(once[0],once.at(-1));
 const p=Object.freeze({...d,x:431,y:372,z:0,hitCount:41,damage:8});
 A.select(a,p);A.phaseIntent(p);assert.equal(p.hitCount,41);assert.equal(p.damage,8);
 assert.equal(A.select(a,ns({phase:'tell',phaseDurationTicks:0})).reason,'needs-phase-duration-from-sim');
});
test('visual lift never duplicates engine z and review XY never becomes runtime position',()=>{
 const h=assets['moss-hopper'],s=ns({phase:'leap',phaseElapsedTicks:16,z:36});
 assert.equal(A.select(h,s).status,'legacy-required');
 const r=A.select(h,s,{allowFacingFallback:true});assert.equal(r.visualZ,36);assert.equal(r.clip,'directions');
 const op=A.select(h,s,{altitudeMode:'art-only'});assert.equal(op.status,'motion');assert.equal(op.visualZ,0);assert(op.frame.bakedLift>0);
 const boss=assets['moss-king'],f=A.exactReviewFrame(boss,'combat-reference',16);
 assert.notDeepEqual(A.reviewPlacement(boss,f),[0,0]);
 const camera={x:300,y:120,zoom:1.25,ox:7,oy:12};
 const d=A.drawPlan(boss,f,ns({z:90}),camera);assert.deepEqual(d.ground,[132,187]);
 assert.equal(d.sortY,260);
});
test('same feet ground through all 30 source poses and 8 headings, also lifted foreground order',()=>{
 let frames=0;
 const cp={x:6,y:11,zoom:1.7,ox:15,oy:40},ss=ns();
 const expected=[(ss.x-cp.x)*cp.zoom+cp.ox,(ss.y-cp.y)*cp.zoom+cp.oy];
 for(const [id,v] of Object.entries(assets)){
  for(const sg of Object.values(v.clips))for(let i=0;i<sg.frames.length;i++){
   const d=A.drawPlan(v,A.exactReviewFrame(v,sg.name,i),ss,cp);
   const [x,y,w,h]=d.imageRect;
   assert.deepEqual(d.ground,expected);
   assert(Math.abs(x+d.pivot[0]*d.scale-expected[0])<1e-6);
   assert(Math.abs(y+d.pivot[1]*d.scale-expected[1])<1e-6);
   assert(w>0&&h>0);frames++;
  }
 }
 assert(frames>150);
 const ac=assets.ake;
 const behind={...ss,id:'behind',y:201,z:0},front={...ss,id:'front',y:225,z:65};
 const plans=[front,behind].map(v=>A.drawPlan(ac,A.select(ac,v),v,cp));
 assert(plans[0].imageRect[1]<plans[1].imageRect[1],'projected feet lifted above other body');
 assert.deepEqual(A.sortDrawPlans(plans).map(x=>x.orderKey),['behind','front']);
});
const world=read(worldPath);
test('scene pins exactly reuse world lock; camera animation never changes unlock/collision',()=>{
 const copy=JSON.stringify(world);
 const p=C.linkedPins(world);assert.deepEqual(p.fall,world.pins['waterfall-front'].xy);
 assert.deepEqual(p.sail,world.pins['dock-sail'].xy);
 const ss=Object.freeze({simTick:37,region:'mist',flags:Object.freeze({leaves:false,coveRevealed:false})});
 const x=C.sample(world,ss),y=C.sample(world,ss);
 assert.deepEqual(x,y);assert.equal(x.coveHint,false);
 assert.notDeepEqual(C.sample(world,{...ss,simTick:45}).ribbons,y.ribbons);
 assert.equal(JSON.stringify(world),copy);
 assert.equal(C.sample(world,{...ss,flags:{leaves:true,coveRevealed:true}}).leaves.length,3);
});
test('arena visuals reject wrong epoch, OUTSIDE, and stale effects; declared radii capped',()=>{
 const base={simTick:100,region:'arena',activeEncounter:{epoch:7,active:true},events:[
  {epoch:7,type:'impact',xy:[1292,400],startTick:85,durationTicks:20,radius:300},
  {epoch:6,type:'impact',xy:[1292,400],startTick:85,durationTicks:20,radius:80},
  {epoch:7,type:'impact',xy:[1002,400],startTick:85,durationTicks:20,radius:80},
  {epoch:7,type:'impact',xy:[1292,400],startTick:25,durationTicks:20,radius:80}]};
 assert.equal(C.sample(world,base).events.length,1);
 assert.equal(C.sample(world,base).events[0].r,world.encounter.groundEffectRadiusMax);
 assert.equal(C.sample(world,{...base,region:'mist'}).events.length,0);
 assert.equal(C.sample(world,{...base,activeEncounter:{epoch:7,active:false}}).events.length,0);
});
const r={tests:checked.length,passed:checked,atlasActors:Object.keys(assets).length,noGameplayWrites:true};
const proof=path.resolve(__dirname,'../../qa/animation/unit-check.json');
fs.writeFileSync(proof,JSON.stringify(r,null,2)+'\n');
console.log(r);
