/*
Real browser input, full offline file, no simulation time injection or player teleports.
Supported: VERIFY_CASE=all|loop|boss|save; CHROMIUM_EXE if using managed Chromium.
The hook only reads transition/phase info to time touch input.
*/
'use strict';
const { chromium }=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const file=path.resolve(process.argv[2]||'dist/ripple-island-m2-world.html'),root=path.resolve(__dirname,'../..');
const target=path.resolve(process.argv[3]||path.join(root,'qa/world/runtime-audit.json'));
const bossInput=process.env.BOSS_INPUT||'touch',mode=process.env.VERIFY_CASE||'all',want=name=>mode==='all'||name===mode,
      map=JSON.parse(fs.readFileSync(path.join(root,'src/world/morning-moss.m2.json'),'utf8'));
const seed=map.acceptance.seed,Y=map.world.yScale,ID=map.migration.newKey,V1=map.migration.oldKey;
const A=(id)=>map.regions[id].anchor;
const home=[...map.pins['dock-spawn'].xy];
const V={version:2,room:'dock',x:home[0],y:home[1],hp:100,tea:2,teaCap:2,shards:0,nodes:[],
  grove:false,boss:false,clover:false,leaves:false,weapon:false,armor:false,talked:false,patch:false,assist:true,stacks:0,cozy:false,sound:false,seed};
const sh=path.join(path.dirname(target),'playwright-'+path.basename(target,'.json'));fs.mkdirSync(sh,{recursive:true});
const data=fs.readFileSync(file);
const sha=require('node:crypto').createHash('sha256').update(data).digest('hex');
let inx='/* M2_WORLD_QA_HOOK */';
assert.equal(data.toString().split(inx).length,2);
const probe=`
const m2QaEvents=[],m2QaBodies=[];
let m2QaLast=null, m2QaStepMax=0,m2QaSteps=0;
function m2QaStep(){
 if(m2QaLast!==null)m2QaStepMax=Math.max(m2QaStepMax,Math.hypot(p.x-m2QaLast.x,(p.y-m2QaLast.y)/M2.Y));
 m2QaLast={x:p.x,y:p.y};m2QaSteps++;
}
m2Debug=(name,data)=>{
 if(name==='boss-tick')m2QaBodies.push({...data,inside:M2.bodyInArena(data.x,data.y),targetInside:M2.bodyInArena(data.tx,data.ty)});
 else if(name!=='arena-render-clip')m2QaEvents.push({name,...data});
};
window.m2Inspect=()=>({mode,worldTime,room,x:p.x,y:p.y,hp:save.hp,tea:save.tea,shards:save.shards,id:p.swing,st:p.sp,
 atk:p.atk,fixedStep:{maxGroundDistance:m2QaStepMax,count:m2QaSteps},motion:{vx:p.vx,vy:p.vy,joId:jo.id,joX:jo.x,joY:jo.y,ox:jo.ox,oy:jo.oy},bodies:m2QaBodies,events:m2QaEvents,epoch:m2Epoch,worldSensor:{clearance:M2.clearance(p.x,p.y),inArena:M2.inArena(p.x,p.y)},
 ownerFx:fx.filter(e=>e.enc).length,ownerRings:ripples.filter(e=>e.enc).length,
 ownerLabels:labels.filter(e=>e.enc).length,save:{...save},
 boss:m2Boss&&{phase:m2Boss.phase,timer:m2Boss.timer,age:m2Boss.age,landedAt:m2Boss.landedAt,x:m2Boss.x,y:m2Boss.y,tx:m2Boss.tx,ty:m2Boss.ty}});
`;
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'m2-real-gameplay-')), inst=path.join(temp,'m2-qacheck.html');
const step='if((dirtyTime+=dt)>8){dirtyTime=0;write()}';
assert.equal(data.toString().split(step).length,2);
fs.writeFileSync(inst,data.toString().replace(inx,probe).replace(step,'m2QaStep();'+step));
const report={status:'RUNNING',baseSingleFileSha256:sha,scenario:mode,seed,loop:[],boss:[],save:[],errors:[],httpRequests:[]};
const toUrl=pathToFileURL(inst).href, opts={viewport:{width:932,height:430},hasTouch:true,isMobile:true,
                                          deviceScaleFactor:1,offline:true,acceptDownloads:true};
let browser;
function log(name,out) {console.log(name,JSON.stringify(out));}
function final(){fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n');}
async function pageFor(key,s){
 const c=await browser.newContext(opts);
 await c.addInitScript(({key,s})=>{if(key&&!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify(s))},{key,s});
 const p=await c.newPage();
 p.on('pageerror',e=>report.errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))report.httpRequests.push(r.url());});
 p.on('console',m=>{if(m.type()==='error'&&!m.text().startsWith('Failed to load resource'))console.error(m.text());});
 await p.goto(toUrl);await p.getByRole('button',{name:/继续冒险|踏上晨苔岛/}).first().tap({timeout:5000});
 await p.waitForFunction(()=>window.m2Inspect().mode==='play');
 const sC=await c.newCDPSession(p),cv=await p.locator('#game').boundingBox();
 const ox=cv.x+cv.width*.235,oy=cv.y+cv.height*.745,jr=40;
 let held=false;
 const state=()=>p.evaluate(()=>m2Inspect());
 async function tj(type,x=ox,y=oy){await sC.send('Input.dispatchTouchEvent',{type,touchPoints:
   type==='touchEnd'?[]:[{x,y,id:17,radiusX:4,radiusY:4,force:1}]});}
 async function stop(){if(held){await tj('touchEnd');held=false;}}
 async function walk(target,{tol=13,maxMs=9000,leaveHeld=false}={}){
   if(!held){
     await tj('touchStart');held=true;
     await p.waitForFunction(()=>m2Inspect().motion.joId!==null,null,{timeout:1200});
   }
   const start=Date.now();let worst=0,last=await state();
   while(Date.now()-start<maxMs){
     const now=await state();
     const jump=Math.hypot(now.x-last.x,(now.y-last.y)/Y);
     worst=Math.max(worst,jump);last=now;
     assert.equal(now.mode,'play',`Player not playing while walking toward ${target}: ${now.mode}`);
     const dx=target[0]-now.x,dy=(target[1]-now.y)/Y,len=Math.hypot(dx,dy);
     if(len<=tol){
       if(!leaveHeld)await stop();return {worst,now};
     }
     await tj('touchMove',now.motion.ox+dx/len*jr,now.motion.oy+dy/len*jr);
     await p.waitForTimeout(len<22?25:65);
   }
   await stop();throw new Error(`Move timeout at [${last.x},${last.y}], target ${target}, room=${last.room} phase=${last.boss?.phase}, input=${JSON.stringify(last.motion)}`);
 }
 async function neutral(){
   const s=await state();assert(held&&s.motion.joId!==null);
   await tj('touchMove',s.motion.ox,s.motion.oy);
   await p.waitForFunction(()=>Math.abs(m2Inspect().motion.joX)<.06,null,{timeout:1200});
 }
 async function retreat(targetX,{ms=2500}={}){
   await stop();const start=Date.now();let s=null;
   await p.keyboard.down('KeyA');
   try{
     while(Date.now()-start<ms){
       s=await state();
       if(s.x<=targetX)return s;
       await p.waitForTimeout(26);
     }
     throw new Error('Keyboard retreat blocked '+JSON.stringify({x:s.x,y:s.y,room:s.room,boss:s.boss,motion:s.motion}));
   }finally{await p.keyboard.up('KeyA');}
 }
 return {c,p,walk,state,stop,tj,neutral,retreat,viewport:cv};
}
function mergePaths(route){
 const found=[];
 for(let i=1;i<route.length;i++){
   const caseA=route[i-1],caseB=route[i],e=map.corridors.find(q=>q.a===caseA&&q.b===caseB||q.a===caseB&&q.b===caseA);
   assert(e&&e.type==='loop');
   const pts=e.a===caseA?e.points:e.points.slice().reverse();
   found.push(...pts.slice(1));
 }
 return found;
}
function order(s,initial){return [initial,...s.events.filter(e=>e.name==='region').map(e=>e.to)].filter((v,i,a)=>!i||v!==a[i-1]);}
async function loops(){
 for(const [n,route] of [['clockwise',map.acceptance.loopClockwise],['counterclockwise',map.acceptance.loopCounterclockwise]]){
  const t=await pageFor(ID,V);
  try {
   const st=await t.state(),first=Date.now(),pts=mergePaths(route),ref=await t.state();let maxGap=0;
   for(let i=0;i<pts.length;i++){
    const out=await t.walk(pts[i],{tol:i===pts.length-1?17:16,leaveHeld:i<pts.length-1});
    maxGap=Math.max(out.worst,maxGap);
    if(i===3||i===7)await t.p.screenshot({path:path.join(sh,n+'-checkpoint-'+i+'.jpg'),type:'jpeg',quality:85});
   }
   await t.stop();
   const end=await t.state(),seen=order(end,st.room);
   assert.deepEqual(seen,route,n+' traversal order '+seen);
   assert.equal(end.id,0);assert.equal(end.save.boss,false);assert.equal(end.save.grove,false);
   assert(!end.events.some(e=>e.name==='enter-arena'));assert(!end.events.some(e=>e.teleported===true));
   assert(Math.hypot(end.x-A('dock')[0],(end.y-A('dock')[1])/Y)<20);
   const simSeconds=end.worldTime-st.worldTime,wallSeconds=(Date.now()-first)/1000;
   assert(simSeconds>=15&&simSeconds<=30,`non-standard run ${simSeconds}s`);
   assert(end.fixedStep.count>600,`insufficient samples: ${end.fixedStep.count}`);
   const fixedStepSpeedCeiling=map.world.walkSpeed/map.world.fixedHz;
   assert(end.fixedStep.maxGroundDistance<=fixedStepSpeedCeiling+1e-5,
      `simulation actual position jumped ${end.fixedStep.maxGroundDistance} u in one fixed step`);
   assert(wallSeconds<32,`unexpected browser wall time ${wallSeconds}s`);
   const row={route:n,seen,seed:end.save.seed,attacks:end.id,worldSeconds:+simSeconds.toFixed(3),
      wallSeconds:+wallSeconds.toFixed(3),maxExternalPolledFootGap:maxGap,
      maxSimulatedWalkStepU:end.fixedStep.maxGroundDistance,actualSimulationSteps:end.fixedStep.count,enemyClearFlagUnchanged:!end.save.grove,
      hpStart:ref.hp,hpEnd:end.hp,arenaNeverEntered:true,touch:true};
   report.loop.push(row);log('PASS LOOP',row);
  } finally {await t.c.close();}
 }
}
async function bosses(){
 const gate=map.encounter.onlyGate.center,safe=map.pins['arena-return-safe'].xy;
 for(const expected of ['tell','leap','aftershock']){
  const t=await pageFor(ID,{...V,room:'mist',x:safe[0],y:safe[1]});
  try {
   const beforeCross=await t.state();
   const enteredStep=await t.walk([gate[0]+21,gate[1]],{tol:6,leaveHeld:bossInput==='touch'});
   if(bossInput==='touch')await t.neutral();
   const gateState=await t.state();
   assert.equal(gateState.room,'arena',JSON.stringify({entry:{x:beforeCross.x,y:beforeCross.y,room:beforeCross.room},
      reached:{x:enteredStep.now.x,y:enteredStep.now.y,room:enteredStep.now.room},final:{x:gateState.x,y:gateState.y,room:gateState.room,mode:gateState.mode},events:gateState.events,errors:report.errors}));
   await t.p.waitForFunction(kind=>{
    const s=m2Inspect(),m=s.boss;
    return m&&(kind==='aftershock'?Number.isFinite(m.landedAt)&&m.age-m.landedAt<.25&&s.ownerRings>0:m.phase===kind);
   },expected,{timeout:6000,polling:10});
   const before=await t.state();
   const e0=before.events.filter(e=>e.name==='exit-arena').length;
   if(bossInput==='touch')await t.walk([gate[0]-23,gate[1]],{tol:6,maxMs:2300});
   else await t.retreat(gate[0]-23);
   const outside=await t.state();
   const exit=outside.events.filter(e=>e.name==='exit-arena')[e0];
   assert(exit,expected+' did not observe exit');
   assert(exit.x<gate[0]);assert.equal(outside.room,'mist');
   assert.equal(outside.ownerFx+outside.ownerRings+outside.ownerLabels,0,'outside owned visuals');
   assert.equal(outside.boss,null);
   assert.equal(outside.id,0);
   assert.equal(outside.hp,exit.hp,'post-exit HP lost');
   if(expected!=='aftershock')assert.equal(exit.phase,expected,`wanted ${expected}, departed ${exit.phase}`);
   else assert(exit.aftershock&&exit.ownedRings>0,JSON.stringify(exit));
   const bodies=outside.bodies;
   assert(bodies.length>8);
   assert(bodies.every(b=>b.inside&&b.targetInside&&b.playerIn),JSON.stringify(bodies.find(b=>!b.inside||!b.targetInside||!b.playerIn)));
   await t.p.waitForTimeout(650);
   const settled=await t.state();assert.equal(settled.hp,exit.hp);assert.equal(settled.bodies.length,bodies.length);
   assert.equal(settled.ownerFx+settled.ownerRings+settled.ownerLabels,0);
   const row={exitDuring:expected,input:bossInput==='touch'?'continuous touch, neutral at cue then same thumb reverses':'touch walk-in; physical A-key retreat',bossPhaseAtCrossing:exit.phase,withLiveAftershock:!!exit.aftershock,
     exit:[+exit.x.toFixed(2),+exit.y.toFixed(2)],attackCount:settled.id,
     hpBeforeMovingOut:before.hp,hpOnFirstOutsideTick:exit.hp,hp650msAfter: settled.hp,
     ownerEffectsAtCrossing:exit.ownedFx+exit.ownedRings,
     ownerEffectsAfterCrossing:settled.ownerFx+settled.ownerRings+settled.ownerLabels,
     validBossBodyAndTargetSamples:bodies.length,invalidSampleCount:0};
   report.boss.push(row);log('PASS BOSS',row);
   await t.p.screenshot({path:path.join(sh,'exit-'+expected+'.jpg'),type:'jpeg',quality:85});
  } finally {await t.c.close();}
 }
}
async function cove(){
 const d=map.pins.bench.xy,ch=map.pins['clover-chest'].xy;
 const edge=map.corridors.find(e=>e.id==='mist-cove');
 const t=await pageFor(ID,{...V,room:'mist',x:d[0],y:d[1]});
 try{
  for(const k of [...edge.points,ch])await t.walk(k,{tol:11});
  const c=await t.state();assert.equal(c.room,'cove');assert.equal(c.save.clover,false);
  await t.p.locator('#use').tap();
  await t.p.getByRole('button',{name:'把纸签收好'}).tap({timeout:5000});
  assert.equal((await t.state()).save.clover,true);
  for(const q of edge.points.slice().reverse())await t.walk(q,{tol:11});
  const back=await t.state();assert.equal(back.room,'mist');assert.equal(back.shards,4);
  assert.equal(back.id,0);assert(!back.events.some(e=>e.teleported||e.to==='arena'));
  const row={physicalSecretSpurBothDirections:true,zeroAttacks:true,shards:back.shards,flag:back.save.clover};
  report.save.push(row);log('PASS COVE',row);
 }finally{await t.c.close();}
}
async function saves(){
 const gate=map.encounter.onlyGate.center,safe=map.pins['arena-return-safe'].xy;
 const old={...V,version:1,room:'arena',x:548,y:294,shards:13,nodes:['n2','n4'],clover:true,
    leaves:true,weapon:true,armor:true,hp:88,tea:1,teaCap:3,patch:false,stacks:2};
 const player=await pageFor(V1,old);
 try{
   const a=await player.state();assert(a.x<gate[0]);assert.equal(a.room,'mist');assert.equal(a.boss,null);
   for(const k of ['hp','tea','shards','nodes','clover','leaves','weapon','armor','patch','stacks'])assert.deepEqual(a.save[k],old[k]);
   await player.p.locator('#pauseBtn').tap();const all=await player.p.evaluate(([oldK,nowK])=>
     [JSON.parse(localStorage.getItem(oldK)),JSON.parse(localStorage.getItem(nowK))],[V1,ID]);
   assert.deepEqual(all[0],old);assert.equal(all[1].version,2);
   report.save.push({oldRoom:old.room,newRoom:a.room,oldOffset:[old.x,old.y],newOffset:[a.x,a.y],keptOldFile:true,resources:a.save.shards,flagsPreserved:true,startedOutside:true});
   log('PASS LEGACY',report.save.at(-1));
 }finally{await player.c.close();}
 const t=await pageFor(ID,{...V,room:'mist',x:safe[0],y:safe[1],boss:true,patch:true,shards:15,hp:83,tea:1});
 try{
  const prev=await t.state();
  for(let i=0;i<2;i++){
   await t.walk([gate[0]+22,gate[1]],{tol:5});const inS=await t.state();assert.equal(inS.room,'arena');
   assert.equal(inS.boss,null);assert.equal(inS.tea,prev.tea);assert.equal(inS.shards,prev.shards);
   await t.walk([gate[0]-31,gate[1]],{tol:5});assert.equal((await t.state()).room,'mist');
  }
  const after=await t.state();
  for(const k of ['boss','patch','clover','grove','tea','nodes','shards','hp'])assert.deepEqual(after.save[k],prev.save[k]);
  const row={twoPhysicalReentries:true,bossRespawn:false,rewardDuplicated:false,teaRefilled:false,keptClearFlags:true,shards:after.shards};
  report.save.push(row);log('PASS INVARIANTS',row);
 }finally{await t.c.close();}
}
(async()=>{
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXE,args:JSON.parse(process.env.CHROMIUM_ARGS_JSON||'[]')});
 try {
  if(want('loop'))await loops();if(want('boss'))await bosses();if(want('save'))await saves();if(want('cove'))await cove();
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.httpRequests,[]);
  report.status='PASS';final();
 }finally{await browser.close();}
})().catch(e=>{report.status='FAIL';report.error=e.stack;final();console.error(e);process.exitCode=1;});
