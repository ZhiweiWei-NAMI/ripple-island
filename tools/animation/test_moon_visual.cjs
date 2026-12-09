'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const A=require('../../src/animation/moon-actors.js'),T=require('../../src/animation/moon-tide.js');
const M=JSON.parse(fs.readFileSync(process.argv[2],'utf8')),o=path.resolve(process.argv[3]),p=path.resolve(process.argv[4]);
const ids=['dozy-frog','clam','shear','crabking'],db={};let count=0;const tests=[];
const ok=(label,run)=>{run();tests.push(label);};
const s=(x={})=>({id:'hero',x:300,y:400,direction:'S',z:0,simTick:37,fixedHz:60,phase:'idle',phaseDurationTicks:60,phaseElapsedTicks:35,...x});
ok('source clipping, sha, true yaw, timing and grounded pivots',()=>{
 for(const id of ids){const dir=id==='dozy-frog'?p:o,a=JSON.parse(fs.readFileSync(path.join(dir,id+'.json'))),before=JSON.stringify(a);
  const n=A.normalize(id,a);db[id]=n;
  const img=fs.readFileSync(path.join(dir,n.atlas.file));
  assert.equal(crypto.createHash('sha256').update(img).digest('hex'),n.atlas.sha256);
  assert.deepEqual(Object.keys(n.facing),A.dirs);assert.equal(n.gifMatch,'not-applicable');assert.equal(before,JSON.stringify(a));
  for(const c of Object.values(n.sets))for(const a of Object.values(c))count+=a.frames.length;
 }
});
ok('eight true directions, stable footing with camera and z',()=>{
 for(const a of Object.values(db))for(const [i,d] of A.dirs.entries()){
  const fa=i*Math.PI/4;assert.equal(A.fromVector(Math.sin(fa),Math.cos(fa)),d);
  const f=A.sample(a,s({direction:d}));assert.equal(f.frame.direction,d);
  const p=A.plan(a,f,s({direction:d}),{x:50,y:40,zoom:.75,ox:9,oy:11});
  assert.deepEqual(p.ground,[196.5,281]);assert.equal(p.sortY,400);
  assert(Math.abs(p.target[0]+p.pivot[0]*p.scale-p.ground[0])<1e-6);
  assert(Math.abs(p.target[1]+p.pivot[1]*p.scale-p.ground[1])<1e-6);
 }
});
ok('enemy action for authored S or SE, explicitly fall back other six directions',()=>{
 for(const k of ['clam','shear','crabking'])for(const ph of ['move','telegraph','attack','hit','recover']){
  for(const d of ['S','SE'])assert.equal(A.sample(db[k],s({direction:d,phase:ph})).kind,'motion');
  for(const d of ['E','NE','N','NW','W','SW']){
   const inp=s({direction:d,phase:ph});assert.equal(A.sample(db[k],inp).kind,'legacy-required');
   const f=A.sample(db[k],inp,{allowFacingFallback:true});assert.equal(f.kind,'facing-only');assert.equal(f.frame.direction,d);
  }
 }
});
ok('frog story at true S and exact phase progress only',()=>{
 const a=db['dozy-frog'];
 for(const t of [0,10,42,60])assert.equal(A.sample(a,s({phase:'story',phaseElapsedTicks:t})).kind,'motion');
 assert.notEqual(A.sample(a,s({phase:'story',phaseElapsedTicks:0})).frame.index,A.sample(a,s({phase:'story',phaseElapsedTicks:42})).frame.index);
 for(const x of [{direction:'NE'},{phaseDurationTicks:0}])assert.equal(A.sample(a,s({phase:'story',...x})).kind,'legacy-required');
});
ok('fixed sim sampling does not mutate game state or double lift',()=>{
 const a=db.crabking,x=Object.freeze(s({phase:'telegraph',x:400,y:620,hp:80,encounterEpoch:80})),base=JSON.stringify(x);
 assert.equal(new Set(Array.from({length:4},()=>JSON.stringify(A.sample(a,x)))).size,1);assert.equal(JSON.stringify(x),base);
 const b=s({phase:'attack',z:23});assert.equal(A.sample(a,b).kind,'legacy-required');
 const d=A.plan(a,A.sample(a,b,{allowFacingFallback:true}),b);
 assert.equal(d.ground[1],b.y);assert.equal(d.sortY,b.y);
 assert(Math.abs(d.target[1]+d.pivot[1]*d.scale-(b.y-b.z))<1e-6);
});
const lock=T.makeLock(M);
ok('five dry circulation links and untouched World tide',()=>{
 const t={phase:'high',blend:.75,branchOpen:true,egress:true};
 assert.equal(lock.dryLinks.length,5);assert(lock.dryLinks.find(x=>x.id==='tide-maze--echo-cave'));
 const old=JSON.stringify(M),s={t:10,tide:t},f=T.readFrame(lock,s);
 assert.deepEqual(f.tide,{level:.75,phase:'high',branchOpen:true,egress:true});
 assert.equal(JSON.stringify(M),old);assert(!T.readFrame(lock,{tide:t}).valid);
 for(const k of lock.keep)assert(T.dryAt(lock,...k.xy));
});
ok('tells and foam restricted to same epoch, footprint, radius and zone',()=>{
 const q={x:1280,y:555,region:'duel',bossActive:true,epoch:7,t:2,tide:{blend:.3},
 events:[{type:'wave',xy:[1271,555],epoch:7,radius:150,startTick:88,durationTicks:90},
 {type:'bubble',xy:[1269,555],epoch:7,radius:50,startTick:88,durationTicks:90},
 {type:'wave',xy:[1300,555],epoch:4,radius:150,startTick:88,durationTicks:90},
 {type:'wave',xy:[1300,555],epoch:7,radius:150,startTick:430,durationTicks:90}]};
 const f=T.readFrame(lock,q);assert.equal(f.events.length,1);assert.equal(f.events[0].r,100);
 assert.deepEqual(f.events[0].clip,[1270,340,1700,711]);
 for(const changer of [{x:1269},{bossActive:false},{region:'tide-maze'}])assert.equal(T.readFrame(lock,{...q,...changer}).events.length,0);
});
const report={tests:tests.length,decodedMetadataRows:count,matrix:Object.fromEntries(ids.map(k=>[k,A.supports(db[k])])),passed:tests,noGameStateWrites:true};
fs.writeFileSync(path.resolve(__dirname,'../../qa/animation/moon/unit-check.json'),JSON.stringify(report,null,2)+'\n');
console.log(report.tests+' Moon Shell schema/geometry checks, '+count+' actual bakes; all passed.');
