'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const plan=require('../src/sea/morning-moon.qa.json'),api=require('../src/sea/sea-kernel.js')(plan);
const {distance:d,portSpec,vecY}=api,R=plan.world.boatRadius, Y=plan.world.yScale;
const xy=(x,y)=>({x,y}),at=a=>xy(...a),M='morning-moss',N='moon-shell';
const tests=[];
const ok=(test,x={})=>tests.push({test,...x});
assert.equal(api.canSail(plan.rules).allowed,true);
assert.equal(api.canSail(plan.rules,'moon-shell--purple-bell').allowed,false);
assert.equal(api.canSail({}).unresolved,true);
assert.equal(api.canDock(plan.rules,M).allowed,true);
assert.equal(api.canDock(plan.rules,'purple-bell').allowed,false);
assert.equal(api.canLandCenter(plan.rules).unresolved,true);
assert.equal(api.canGlide(plan.rules).unresolved,true);
const all=plan.rules.requiredFiveSealIds;
assert.equal(api.fiveSealReward(all).allowed,true);
assert.equal(api.fiveSealReward(Array(5).fill(all[0])).allowed,false);
assert.equal(api.canLandCenter({...plan.rules,requiredFiveSealIds:all}).unresolved,true);
assert.equal(api.canGlide({...plan.rules,requiredFiveSealIds:all}).unresolved,true);
assert.equal(api.canLandCenter({centralBerthUnlocked:true}).allowed,true);
assert.equal(api.canGlide({glideAbilityUnlocked:true}).allowed,true);
assert.equal(api.canDock({permittedBerths:[],glideAbilityUnlocked:true},M).allowed,false);
ok('five independent policies, no guessed story unlocks');
for(const id of [M,N]){
 const p=portSpec(id),A=at(p.landPinXY);
 assert(d(api.landToWorld(id,A),p.a)<1e-6);
 assert(d(api.worldToLand(id,p.a),A)<1e-6);
 const q=xy(A.x-43,A.y+13);assert(d(q,api.worldToLand(id,api.landToWorld(id,q)))<1e-6);
 assert.equal(api.blocker(p.b.x,p.b.y),null);
}
ok('same local/water berth anchor; inverse transform and safe mouth');
const {reefs:[reef]}=plan;
let x=xy(reef.xy[0]-220,reef.xy[1]);
assert.equal(api.blocker(x.x,x.y),null);
assert.equal(api.moveBoat(x,reef.xy[0]+160,reef.xy[1]),'reef:'+reef.id);
assert.equal(api.blocker(x.x,x.y),null);
assert(x.x<=reef.xy[0]-reef.radiusGround-R+0.0001);
ok('swept circle held on reef, giant step cannot tunnel',{boatCenter:x});
x=xy(1630,3680);
assert.equal(api.blocker(x.x,x.y),null);
assert.equal(api.moveBoat(x,700,3680),'land:morning-moss');
assert.equal(api.blocker(x.x,x.y),null);
assert(x.x>1500);
ok('swept hull touches island without crossing, and center remains water',{boatCenter:x});
x=xy(6390-R-4,4600);assert.equal(api.blocker(x.x,x.y),null);
assert.equal(api.moveBoat(x,6472,4800),'world-edge');
assert.equal(api.blocker(x.x,x.y),null);
ok('full 6400 × 4800 world bounds');
const blockMid=api.sim();
function drive(s,target,{tol=5,timeout=1300,expectedMode='any'}={}) {
 for(let i=0;i<timeout;i++){
  if(expectedMode==='sea'&&s.st.mode==='moor')return;
  const [x,y,v]=api.vec(s.st.p,target);
  if(v<=tol)return;
  const q=Math.min(1,v/46);advance(s,x*q,y*q);
 }
 throw Error('cannot reach '+JSON.stringify({target,p:s.st.p,mode:s.st.mode,port:s.st.port,block:s.st.lastBlock}));
}
let largest=0,totalBoat=0,midDistance=Infinity;
function advance(s,x=0,y=0,use=false){
 const old={...s.st.p},mode=s.st.mode;
 s.step(x,y,use);
 largest=Math.max(largest,d(old,s.st.p));
 assert(d(old,s.st.p)<=plan.world.boatSpeedAssumption*api.DT+1e-5,'world position discontinuity');
 if(s.st.mode==='sea'){assert.equal(api.blocker(s.st.p.x,s.st.p.y),null);totalBoat++;midDistance=Math.min(midDistance,d(s.st.p,at(plan.midWater.center)));}
}
function stage(s,mode,max=260){for(let i=0;i<max&&s.st.mode!==mode;i++)advance(s);assert.equal(s.st.mode,mode);}
function launch(s){
 const p=portSpec(s.st.port);
 drive(s,p.a,{tol:6});
 assert.equal(s.st.mode,'pier');
 advance(s,0,0,true);assert.equal(s.st.mode,'launch');stage(s,'sea');assert(d(s.st.p,p.b)<1e-5);
}
function route(s,to){
 const from=s.st.port,dock=portSpec(to);
 const seq=(from===M?plan.channel.points.slice():plan.channel.points.slice().reverse()).slice(1,-1);
 const mark=at(plan.midWater.center);
 // Insert the actual arclength midpoint in its route segment (pure steering, named waypoints test-only).
 let prev=at(from===M?plan.channel.points[0]:plan.channel.points.at(-1)),did=false;
 for(let i=0;i<seq.length;i++){
  const q=at(seq[i]);
  if(!did&&api.pointSeg(mark.x,mark.y,prev,q)<.01){drive(s,mark,{tol:3});did=true;}
  drive(s,q,{tol:9,expectedMode:'sea'});prev=q;
 }
 assert(did&&s.st.trip.seenMid);
 const approach=xy(dock.b.x+dock.ux*60,dock.b.y+dock.uy*60*Y);
 assert.equal(api.blocker(approach.x,approach.y),null);
 // Marked turn before the final inward run; no phase/pos writes.
 drive(s,approach,{tol:9,expectedMode:'sea'});
 const [ix,iy]=[-dock.ux,-dock.uy];
 for(let i=0;i<100&&s.st.mode==='sea';i++)advance(s,ix*.68,iy*.68);
 assert.equal(s.st.mode,'moor',JSON.stringify({to,p:s.st.p,denied:s.st.lastDeny}));
 stage(s,'pier');assert.equal(s.st.port,to);assert(d(s.st.p,dock.a)<1e-5);
}
launch(blockMid);
for(const q of [[1721,3925],[2130,3612],[2120,2250],[2060,1830],[2000,1680],[1675,1730],[1290,1750]]){
 drive(blockMid,at(q),{tol:12,expectedMode:'sea'});
}
for(let i=0;i<60;i++)advance(blockMid,0,-.65);
assert.equal(blockMid.st.mode,'sea');
assert.equal(blockMid.st.trip.seenMid,false);
assert(blockMid.st.events.some(e=>e.type==='berth-denied'&&e.reason==='QA-mid-water-not-yet-crossed'));
ok('out-of-route water is freely navigable, but QA destination requires observed physical midpoint');
largest=0;totalBoat=0;midDistance=Infinity;
const sum=api.sim();
assert.equal(sum.st.mode,'pier');advance(sum,0,0,true);assert.equal(sum.st.mode,'pier');
launch(sum);const out=+sum.st.time.toFixed(3);route(sum,N);
const moonTime=+sum.st.time.toFixed(3);launch(sum);const out2=+sum.st.time.toFixed(3);route(sum,M);
const trace=sum.st.events,land=trace.filter(e=>e.type==='landed'),mid=trace.filter(e=>e.type==='water-midpoint'),seams=trace.filter(e=>e.type==='seam-begin');
assert.deepEqual(land.map(e=>e.port),[N,M]);
assert.deepEqual(land.map(e=>e.landedLocal),[plan.ports[N].landPinXY,plan.ports[M].landPinXY]);
assert.deepEqual(mid.map(e=>[e.from,e.to]),[[M,N],[N,M]]);
assert(seams.length===4&&seams.every(e=>e.transitionDelta===0));
assert(land.every(e=>e.completedTrip.seenMid&&e.completedTrip.turns>=3&&e.transitionDelta===0));
assert(trace.filter(r=>/anchor-match/.test(r.type)).length===8);
assert(trace.filter(r=>/anchor-match/.test(r.type)).every(e=>e.worldAnchorError===0));
ok('both voyages fully steered, the midpoint is sampled twice, both local/world moor and return anchors match',
   {outboundActiveWaterAndBerthSeconds:+(moonTime-out).toFixed(3),
    returnActiveWaterAndBerthSeconds:+(sum.st.time-out2).toFixed(3),largestStep:largest,legalBoatSamples:totalBoat,
    minObservedWaterMidpointDistance:midDistance,turns:land.map(e=>e.completedTrip.turns),landing:land.map(e=>e.landedLocal)});
const report={status:'PASS',ticks:sum.st.tick,tests,trace};
const dump=JSON.stringify(report,null,2)+'\n';
if(process.argv[2])fs.writeFileSync(process.argv[2],dump);console.log(JSON.stringify(report.tests,null,2));
