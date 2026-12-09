/* Offline Chromium, actual input via CDP or keys, with read-only debug samples. */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url'),pw=require('playwright');
const M=JSON.parse(fs.readFileSync('src/world/moon-shell.working.json')),Y=M.world.yScale;
const cas=process.argv[2]||'high-main', f=path.resolve(process.argv[3]||'dist/ripple-moon-shell-candidate.html');
const raw=fs.readFileSync(f,'utf8'), sha=crypto.createHash('sha256').update(raw).digest('hex');
const debug=`const qaLog=[],qaRaf=[],enc=M.encounter,qaInvariant=[],qaPhase={},qaCounts={steps:0,finiteActorSamples:0,maxFieldOwned:0};
function __moonStepAudit(){
 const a=game.actors(),s=game.stage(mode);qaCounts.steps++;
 const A=[a.player,...a.enemies];for(const e of A){
  qaCounts.finiteActorSamples++;
  (qaPhase[e.id]??=new Set()).add(e.phase);
  if(![e.x,e.y,e.z].every(Number.isFinite)&&qaInvariant.length<30)qaInvariant.push({t:s.t,id:e.id,phase:e.phase,nonFinite:['x','y','z'].filter(k=>!Number.isFinite(e[k]))});
 }
 const own=[...a.shots,...a.rings,...a.marks];
 const leaked=own.filter(e=>(e.scope==='boss'&&!a.arena)||(e.scope==='field'&&!a.field));
 if(leaked.length&&qaInvariant.length<30)qaInvariant.push({t:s.t,outsideVolume:leaked.map(e=>e.scope+':'+(e.type||'projectile'))});
 qaCounts.maxFieldOwned=Math.max(qaCounts.maxFieldOwned,own.filter(e=>e.scope==='field').length);
}
let qaLast=0;
function observeRaf(t){if(qaLast!==0){qaRaf.push(t-qaLast);if(qaRaf.length>360)qaRaf.shift();}qaLast=t;requestAnimationFrame(observeRaf);}
requestAnimationFrame(observeRaf);qaEvent=(k,v)=>qaLog.push({k,...v});
window.__moonEvents=()=>qaLog.slice(-10000);
window.__moonClock=()=>state().t;
window.__moonExitCue=(target)=>{
 const a=game.actors(),v=state(),c=a.enemies.find(e=>e.kind==='boss');
 if(!a.arena||!c||!(v.x>=enc.zone[0]+4&&v.x<=enc.zone[0]+19))return false;
 const shot=a.shots.filter(n=>n.scope==='boss'),ring=a.rings.filter(n=>n.scope==='boss');
 if(target==='windup'&&!(c.phase==='windup'&&c.span-c.age>.25))return false;
 if(target==='bubble'&&!shot.some(e=>e.age<=.20))return false;
 if(target==='wave'&&!ring.some(e=>e.age<=.15))return false;
 return {x:v.x,y:v.y,t:v.t,step:a.steps,epoch:c.epoch,phase:c.phase,variant:c.variant,
   body:{x:c.x,y:c.y},shots:shot.map(e=>e.age),rings:ring.map(e=>e.age),
   rafLatestMs:qaRaf.at(-1),rafRecentMaxMs:qaRaf.length?Math.max(...qaRaf):null};
};
window.__moonExitEvent=({epoch,t})=>qaLog.findLast(e=>e.k==='arena-exit'&&e.epoch===epoch&&e.t>=t)||false;
window.__moon=()=>{const o=game.actors(),v=state();return{...v,inputActions:o.actionCount,steps:o.steps,context:o.context,arena:o.arena,fields:o.field,sampling:{raf:qaRaf.slice(),wallFromNavigation:performance.now(),paused:v.mode!=='play',clock:v.t,visible:!document.hidden},
 obstruction:{door:[...enc.onlyGate.center],bodyRadius:enc.bodyRadius,playerRadius:M.world.playerRadius,
 groundClearance:(v.tide.open?K.low:K.high).clearance(v.x,v.y),nearest:o.enemies.find(x=>x.kind==='boss')?.id||null},
 p:o.player,enemies:o.enemies,qaInvariant:qaInvariant.slice(),qaCounts:{...qaCounts},qaPhase:Object.fromEntries(Object.entries(qaPhase).map(([k,z])=>[k,[...z]])),crab:o.enemies.find(x=>x.kind==='boss')||null,shots:o.shots,rings:o.rings,marks:o.marks,visual:actorsLayer?.inspect?.()||null};};`;
assert(raw.includes('/* MOON_QA_HOOK */'));
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'moon-audit-')),q=path.join(dir,'offline-local.html');
assert.equal((raw.match(/game\.step\(DT,sample\(\)\);/g)||[]).length,1);
fs.writeFileSync(q,raw.replace('/* MOON_QA_HOOK */',debug).replace('game.step(DT,sample());','game.step(DT,sample());__moonStepAudit();'));
const U=pathToFileURL(q).href, net=[],err=[], passed=[], details={};
const out='qa/world/moon-input-'+cas+'.json';
const sum=x=>JSON.stringify(x,null,2);
let p,browser,cdp,move=false,center=null;
const metric=(s,a)=>Math.hypot(s.x-a[0],(s.y-a[1])/Y);
async function observe(){
 return p.evaluate(()=>window.__moon());
}
async function events(){
 return p.evaluate(()=>window.__moonEvents());
}
async function seek(f,ms=6000){
 const n=Date.now(), trace=[];let prior=0;
 do{
  const o=await observe();
  if(Date.now()-prior>390){
   prior=Date.now();const r=o.sampling?.raf||[],cur=o.crab;
   trace.push({elapsedWallMs:prior-n,worldSec:o.t,step:o.steps,mode:o.mode,hidden:o.sampling?.visible===false,
    remainingPhaseSec:cur?Math.max(0,cur.span-cur.age):null,phase:cur?.phase,variant:cur?.variant,x:o.x,y:o.y,
    body:cur?{x:cur.x,y:cur.y,r:cur.r,gap:metric(o,[cur.x,cur.y])-cur.r-(o.obstruction?.playerRadius||10)}:null,
    arenaWall:o.obstruction,rafLatestMs:r.at(-1)||null,rafRecentMaxMs:r.length?Math.max(...r):null});
  }
  if(f(o)){if(trace.some(a=>a.phase))details.waitTrace=[...(details.waitTrace||[]).slice(-200),...trace];return o;}
  await p.waitForTimeout(32);
 }while(Date.now()-n<ms);
 const o=await observe();details.lastSeekTrace=trace;
 const first=trace[0],end=trace.at(-1);
 details.timeoutType=first&&end&&end.worldSec-first.worldSec<.01?(end.mode!=='play'?'paused':'runtime-stalled'):end?.remainingPhaseSec>0?'wall-deadline-before-phase':end?.phase==='windup'?'investigate-transition':'condition-never-met';
 throw Error('timeout: '+JSON.stringify({time:o.t,xy:[o.x,o.y],phase:o.tide.phase,region:o.region,crab:o.crab?.phase,var:o.crab?.variant,ctx:o.context,analysis:details.timeoutType}));
}
function touch(type,coords){return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:coords})}
async function stop(){
 if(move)await touch('touchEnd',[]);move=false;center=null;
}
async function centerStick(){
 if(!move){
  const a=await p.locator('#joy').boundingBox();center={x:a.x+a.width/2,y:a.y+a.height/2,r:a.width*.40};
  await touch('touchStart',[{x:center.x,y:center.y,id:3}]);move=true;
 }
}
async function left(x,y){
 await centerStick();
 await touch('touchMove',[{x:center.x+x*center.r,y:center.y+y*center.r,id:3}]);
}
async function go(target,tol=20,ms=44000,cap=1){
  const st=Date.now();let last;
  while(Date.now()-st<ms){
   last=await observe();const d=metric(last,target);
   if(d<tol){await stop();return last;}
   assert.equal(last.mode,'play','walk cannot continue in modal');
   const dx=target[0]-last.x,dy=(target[1]-last.y)/Y,k=Math.min(cap,clamp01(d/36));
   await left(dx/d*k,dy/d*k);await p.waitForTimeout(68);
  }
  await stop();details.movementBlocked={target,x:last.x,y:last.y,mode:last.mode,world:last.t,
   door:last.obstruction?.door,body:last.crab?{x:last.crab.x,y:last.crab.y,r:last.crab.r,gap:metric(last,[last.crab.x,last.crab.y])-last.crab.r-M.world.playerRadius}:null,
   groundClearance:last.obstruction?.groundClearance,rafRecentMax:last.sampling?.raf?.length?Math.max(...last.sampling.raf):null};
  throw Error('cannot walk to '+target+' from '+[last.x,last.y]+' mode '+last.mode+' tide '+last.tide.phase);
}
const clamp01=x=>Math.min(1,Math.max(.30,x));
async function walk(pts,tol=21){for(const a of pts)await go(a,tol);}
const link=(a,b)=>{const e=M.corridors.find(e=>e.a===a&&e.b===b||e.a===b&&e.b===a);return e.a===a?e.points:e.points.slice().reverse()};
async function route(loop){for(let i=0;i+1<loop.length;i++)await walk(link(loop[i],loop[i+1]).slice(1),19)}
async function press(k){await p.keyboard.press(k);await p.waitForTimeout(50)}
async function advanceObserved(seconds,from=null,timeout=16000){
 const now=from??await p.evaluate(()=>window.__moonClock());
 const h=await p.waitForFunction(t=>window.__moonClock()>=t,now+seconds,{polling:'raf',timeout});
 await h.dispose();
}
async function lowWait(){
  let o=await observe();if(o.tide.phase==='low')return;
  await go(M.pins['tide-clock'].xy,9);await press('KeyE');
  await p.getByRole('button',{name:'候到低潮'}).click();
  await seek(o=>o.tide.phase==='low'&&o.mode==='play');
}
async function photo(name){
 try{const image=await p.locator('#game').evaluate(x=>x.toDataURL('image/jpeg',.84));fs.writeFileSync('qa/world/moon-'+cas+'-'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))}catch(e){details.photoError=String(e)}
}
async function start(){
 await p.goto(U);
 await p.getByRole('button',{name:'踏上月贝岛（本地）'}).click({timeout:15000});
 await seek(o=>o.mode==='play');
 assert.equal(await p.locator('#actions > button').count(),4);
 assert.deepEqual(await p.locator('#actions > button').evaluateAll(bs=>bs.map(b=>b.id)),['guard','use','roll','atk']);
}
async function loop(){
 const phase=cas.startsWith('low')?'low':'high';
 if(phase==='low')await lowWait();
 const q=await observe(),t0=q.t,loop=cas.endsWith('alt')?M.acceptance.alternateLoop:M.acceptance.loopClockwise;
 assert.equal(q.tide.phase,phase);
 await route(loop);
 const o=await observe(),e=(await events()).filter(x=>x.t>=t0);
 assert.equal(o.tide.phase,phase,'did not complete within same tide');assert.equal(o.region,'market');
 assert.equal(o.inputActions,0);assert(!o.bossActive&&!o.fieldActive&&!o.sealEarned);
 assert(o.tide.open===(phase==='low'));
 assert(!e.some(v=>v.k==='damage'||v.k==='arena-enter'||v.k==='field-enter'||v.teleported));
 const r=e.filter(x=>x.k==='region').map(x=>x.to);
 for(const s of loop.slice(1))assert(r.includes(s),[s,r]);
 details.loop={tide:phase,plan:loop,visited:r,elapsedGameSec:o.t-t0,attackInputFrames:o.inputActions,observable:true};
 passed.push('completed full loop in one tide; zero attack input/damage; no combat trigger, no warp');
 await photo('loop-home');
}
async function tideRun(){
 const e0=link('market','tide-maze'),low=link('tide-maze','tide-hide');
 await walk(e0.slice(1));let s=await observe();assert.equal(s.tide.phase,'high');assert.equal(s.tide.open,false);
 for(const t of low.slice(1,2))await go(t,16);
 await left(.58,.81);await advanceObserved(1.25);await stop();s=await observe();
 assert(s.y<1071&&s.region!=='tide-hide', 'high tide entered hidden spur');
 details.highBlocked=[s.x,s.y];await photo('closed');
 await walk(e0.slice().reverse());await lowWait();
 await walk(e0.slice(1));await walk(low.slice(1),12);
 await go(M.pins['low-cache'].xy,12);await press('KeyE');
 await seek(x=>x.tideCacheOpened);
 const opened=await observe(),store=opened.shards;
 await press('KeyE');assert.equal((await observe()).shards,store);
 await photo('low-cache');
 const deeper=[1106,1195];
 const reached=await go(deeper,9);
 assert(reached.region==='tide-hide'&&reached.tide.phase==='low'&&reached.tide.open);
 await go(M.pins['low-cache'].xy,8);
 const hi=await seek(x=>x.tide.egress&&x.tide.phase==='high',135000);
 assert(hi.tide.open&&hi.region==='tide-hide');
 const [dx,dy]=[deeper[0]-hi.x,(deeper[1]-hi.y)/Y],len=Math.hypot(dx,dy);
 assert(len>=18,'the forbidden inward target must genuinely be deeper at high tide');
 await left(dx/len,dy/len);await advanceObserved(.62);await stop();
 const held=await observe(),progress=((held.x-hi.x)*dx+(held.y-hi.y)/Y*dy)/len;
 assert(held.tide.egress&&held.region==='tide-hide'&&progress<2.0,JSON.stringify({hi:[hi.x,hi.y],held:[held.x,held.y],progress}));
 await walk(low.slice(0,-1).reverse(),16);
 const end=await seek(x=>!x.tide.egress&&!x.tide.open);
 assert.equal(end.region,'tide-maze');assert(end.tideCacheOpened);
 const es=await events();
 assert(es.some(x=>x.k==='tide-flip'&&x.phase==='high'&&x.reason==='natural-clock'&&x.egress));
 assert(es.some(x=>x.k==='tide-retreat-close'&&x.legalHigh));
 details.heldEgress={from:[hi.x,hi.y],reachableAtLow:[reached.x,reached.y],attemptedInward:[held.x,held.y],
   inwardProgressUnits:progress,settled:[end.x,end.y],sameSave:end.tideCacheOpened};
 passed.push('high branch physically blocked; low obtains one cache; natural rise blocks inward touch but permits actual egress, then closes');
}
async function battle(){
 const z=M.encounter.zone,a=M.encounter.onlyGate.center;
 await route(['market','tide-maze']);
 const stem=link('tide-maze','duel').filter(q=>q[0]<z[0]);
 await walk(stem.slice(1));
 let s;
 const eventCopy=details.bossExits=[];
 for(const target of ['windup','bubble','wave']){
   // Approach the real doorway on foot, and use a ready, neutral touch at the left stick.
   // Waiting for early effect frames is observational only; reversal uses the real CDP pointer.
   await go([a[0]-17,a[1]],8);
   let staged;
   for(let tries=0;tries<3;tries++){
    await go([a[0]+11,a[1]],3.7,18000,.15);
    await advanceObserved(.08);
    staged=await observe();
    if(staged.crab!==null&&staged.arena&&staged.x>=a[0]+4&&staged.x<=a[0]+19)break;
   }
   s=staged;
   assert(s.crab!==null&&s.arena&&s.x>=a[0]+4&&s.x<=a[0]+19,
     'could not hold near gate via actual touch: '+JSON.stringify({x:s.x,y:s.y,vx:s.p.vx,vy:s.p.vy}));
   await centerStick();
   const prepared=details.pendingExit={target,stand:{x:s.x,y:s.y},epoch:s.crab.epoch};
   const cue=await p.waitForFunction(kind=>window.__moonExitCue(kind),target,{polling:'raf',timeout:45000});
   const o=await cue.jsonValue();
   assert(o.body.x>=M.encounter.retreatBuffer.untilX+M.encounter.bodyRadius-1e-3,JSON.stringify(o));
   prepared.activeCue=o;
   await left(-1,0);
   const exitHandle=await p.waitForFunction(o=>window.__moonExitEvent(o),{epoch:o.epoch,t:o.t},{polling:'raf',timeout:14000});
   const ev=await exitHandle.jsonValue();
   await stop();
   prepared.observedExit=ev;
   assert(!ev.teleported&&ev.x<a[0]&&ev.t>o.t,JSON.stringify(prepared));
   const x=await seek(o=>!o.arena&&!o.bossActive);
   assert.equal(x.shots.filter(s=>s.scope==='boss').length,0);
   assert.equal(x.rings.filter(s=>s.scope==='boss').length,0);
   assert.equal(x.marks.filter(s=>s.scope==='boss').length,0);
   assert.deepEqual(ev.pendingAfter,{shots:0,rings:0,marks:0});
   if(target==='windup')assert(ev.phase==='windup',JSON.stringify(prepared));
   if(target==='bubble')assert(ev.ownedBefore.shots>0,JSON.stringify(prepared));
   if(target==='wave')assert(ev.ownedBefore.rings>0,JSON.stringify(prepared));
   await go([a[0]-24,a[1]],7);
   await advanceObserved(.85,x.t);assert.equal((await observe()).hp,x.hp);
   eventCopy.push({asked:target,activeCue:o,exit:ev,reactedGameSec:ev.t-o.t,postHp:(await observe()).hp});
   delete details.pendingExit;
   await photo(target+'-exit');
 }
 const ticks=(await events()).filter(e=>e.k==='boss-tick');assert(ticks.length>100);
 assert(ticks.every(e=>e.inside&&e.playerIn));
 details.bossExits=eventCopy;details.bossTicks=ticks.length;passed.push('real retreat on windup, active bubbles and active wave; same-tick epoch/volumes clear with no post-exit damage');

 // Attack adjacent to the crab with actual direction and J, then claim local seal via E.
 await go([1420,552],23);let tries=0;
 for(;tries<42;tries++){
   s=await observe();if(s.bossCleared)break;
   if(s.hp<55&&s.tea>0)await press('KeyH');
   if(!s.crab){await go([a[0]+90,a[1]],15);continue;}
   const q=s.crab,dd=metric(s,[q.x,q.y]);
   if(dd>92){
    const dx=(q.x-s.x)/dd,dy=(q.y-s.y)/Y/dd;
    await go([q.x-dx*72,q.y-dy*Y*72],17).catch(()=>{});
   }
   s=await observe();if(!s.crab)continue;
   const nx=s.crab.x-s.x,ny=(s.crab.y-s.y)/Y,n=Math.hypot(nx,ny);
   if(n>1){await left(nx/n,ny/n);await p.waitForTimeout(88);await stop();}
   await press('KeyJ');await p.waitForTimeout(365);
 }
 s=await observe();assert(s.bossCleared,'actual boss defeat not completed yet, hp '+s.crab?.hp);
 await go(M.pins.seal.xy,19);await press('KeyE');await seek(x=>x.sealEarned&&x.guardUnlocked);
 const shard=(await observe()).shards;
 await press('KeyE');assert.equal((await observe()).shards,shard);
 await go([a[0]-28,a[1]],12);await go([a[0]+26,a[1]],10);
 const preReload=await observe();assert(!preReload.bossActive);
 details.beforeLoadFixedSteps={...preReload.qaCounts,phases:preReload.qaPhase,violations:preReload.qaInvariant};
 assert.deepEqual(preReload.qaInvariant,[],'early combat invariant must also pass before the page is reloaded');
 await p.reload();await p.getByRole('button',{name:'继续月贝存档'}).click();
 const persisted=await seek(o=>o.sealEarned);
 assert(persisted.bossCleared&&persisted.guardUnlocked&&persisted.shards===shard);
 details.victory={shards:shard,guardUnlocked:persisted.guardUnlocked,persisted:true,tries};
 passed.push('actual fight clears once; E claims local seal and guard; retry/reload do not respawn or mint reward');
}
async function fieldCombat(){
 await route(['market','echo-cave']);
 const branch=link('echo-cave','optional-hunt');
 await go(branch[1],16);await go([1054,248],12);
 await left(1,.1);await seek(o=>o.fields,16000);await stop();
 const warm=await seek(o=>o.qaPhase?.clam?.includes('strut')&&o.qaPhase?.shear?.includes('strut'),20000);
 assert(warm.enemies.length===2);
 const fight=await seek(o=>o.qaPhase.clam.includes('commit')&&o.qaPhase.shear.includes('commit'),24000);
 assert(fight.enemies.every(e=>[e.x,e.y,e.z].every(Number.isFinite)));
 await photo('field-active');
 const attackEvents=(await events()).filter(x=>x.scope==='field'&&['telegraph','projectile-spawn'].includes(x.k));
 assert(attackEvents.some(e=>e.variant==='bubbles'&&e.k==='projectile-spawn'&&e.count>0),attackEvents);
 assert(attackEvents.some(e=>e.id==='shear'&&e.variant==='pinch'),attackEvents);
 await go([1041,249],12);const clear=await seek(o=>!o.fields&&!o.fieldActive);
 await p.waitForTimeout(420);
 assert(!(await observe()).enemies.some(n=>n.kind==='field'));
 assert.equal((await observe()).hp,clear.hp);
 details.field={attackEvents,exit:[clear.x,clear.y],hpBefore:clear.hp,hpAfter:(await observe()).hp,maxFieldOwned:fight.qaCounts.maxFieldOwned,
  fieldPhases:fight.qaPhase};
 await photo('field-exit');
 passed.push('entered optional field via real touch; both creatures move and attack; exit clears both enemies and all owned effects');
}
async function dual(){
 const j=await p.locator('#joy').boundingBox(),btn=await p.locator('#atk').boundingBox();
 const x=j.x+j.width*.86,y=j.y+j.height*.53,xx=btn.x+btn.width*.5,yy=btn.y+btn.height*.5;
 const o=await observe();await touch('touchStart',[{x,y,id:31},{x:xx,y:yy,id:32}]);
 const r=await seek(s=>s.inputActions>0&&s.x>o.x+9,7500);
 await touch('touchEnd',[]);await p.waitForTimeout(450);
 const z=await observe(),X=z.x;await p.waitForTimeout(350);
 assert(Math.abs((await observe()).x-X)<2.7,'joy stuck after release');
 assert(r.inputActions>=1);
 details.dual={firstX:o.x,atX:r.x,attackInputSteps:r.inputActions,buttons:['guard','use','roll','atk']};
 await photo('hud');passed.push('same viewport actual two simultaneous fingers: left rim moves while right attack, clean release');
}
(async()=>{
 try{
  const m=process.env.RIPPLE_SPARTICUZ_MODULE;
  const c=m?(await import(pathToFileURL(m).href)).default:null;
  const sw=process.env.RIPPLE_SOFTWARE_CANVAS==='1',flags=[...(c?.args||[]),...(sw?['--disable-accelerated-2d-canvas']:[])];
  details.environment={engine:'Chromium',canvas:sw?'software 2d canvas flag':'default 2d canvas',viewport:[932,430],deviceScaleFactor:1};
  browser=await pw.chromium.launch({...(c?{executablePath:await c.executablePath()}:{}),args:flags,headless:true});
  const ctx=await browser.newContext({viewport:{width:932,height:430},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true,acceptDownloads:true});
  p=await ctx.newPage();cdp=await ctx.newCDPSession(p);
  p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url());});
  p.on('pageerror',e=>err.push(String(e.message)));p.on('console',x=>{if(x.type()==='error')err.push(x.text())});
  await start();
  if(cas==='dual')await dual();
  else if(cas==='tide')await tideRun();
  else if(cas==='field')await fieldCombat();
  else if(cas==='boss')await battle();
  else await loop();
  assert.deepEqual(err,[]);assert.deepEqual(net,[]);
  const a=await observe();assert.deepEqual(a.qaInvariant,[]);
  details.everyFixedStep={...a.qaCounts,phases:a.qaPhase,violations:a.qaInvariant};
  if(details.beforeLoadFixedSteps){
   const b=details.beforeLoadFixedSteps,phases=details.everyFixedStep.phases;
   details.everyFixedStep.steps+=b.steps;details.everyFixedStep.finiteActorSamples+=b.finiteActorSamples;
   details.everyFixedStep.maxFieldOwned=Math.max(details.everyFixedStep.maxFieldOwned,b.maxFieldOwned);
   for(const [id,q] of Object.entries(b.phases))phases[id]=[...new Set([...q,...(phases[id]||[])])];
  }
  fs.writeFileSync(out,sum({pass:true,cas,sha256:sha,passed,details,net,err,
   browser:'Chromium offline touch viewport, not a physical phone',actorLayer:a.visual,worldTime:a.t}));
  console.log('PASS',cas,passed);
 }catch(e){
  details.last=await observe().catch(()=>null);
  if(details.last){delete details.last.marks;details.recentEvents=(await events().catch(()=>[])).filter(x=>x.k!=='boss-tick').slice(-24);}
  fs.writeFileSync(out,sum({pass:false,cas,sha256:sha,passed,details,err,net,error:String(e.stack)}));
  console.error('FAIL',cas,e);process.exitCode=1;
 }finally{await stop().catch(()=>{});await browser?.close().catch(()=>{});}
})()
