/* Production-byte verified. Test copy only adds read-only snapshots and trusted-input counters. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const R=path.resolve(__dirname,'../..'),loc=(s)=>path.join(R,s),P=process.argv;
const cas=P[2]||'seam-loops',file=path.resolve(P[3]||loc('dist/ripple-purple-bell-local.html'));
const L={outside:require(loc('src/world/purple-bell-outside.design.json')),interior:require(loc('src/world/purple-bell-interior.design.json'))};
const expected=require(loc('qa/world/purple-build.json')).builtSha256,raw=fs.readFileSync(file,'utf8'),sha=crypto.createHash('sha256').update(raw).digest('hex');
assert.equal(sha,process.env.PURPLE_SHA||expected);
const hook=`
const log=[],snapSeams=[],trusted={pointer:0,key:0},intervals=[],moves=[];
const project=(view,p)=>[(p[0]-view.x)*view.scale,(p[1]-view.y)*view.scale];
qaEvent=e=>{const row={...e};if(e.type==='portal-crossed'&&lastView)row.viewSource=project(lastView,e.fromFoot);log.push(row);};
for(const type of ['pointerdown','pointermove','pointerup','keydown','keyup'])document.addEventListener(type,e=>{if(e.isTrusted){trusted[type.startsWith('key')?'key':'pointer']++;if(type==='pointermove'){moves.push({tick:current.simTick,y:e.clientY,surface:current.surface});if(moves.length>4000)moves.shift();}}},true);
let prevRAF=0;
function observeFrame(t){
 if(prevRAF){intervals.push(t-prevRAF);if(intervals.length>1000)intervals.shift();}prevRAF=t;
 const e=log.findLast(q=>q.type==='portal-crossed');
 if(e?.viewSource&&current.surface===e.toSurface&&lastView?.surface===e.toSurface&&!snapSeams.some(r=>r.tick===e.tick)){
  const q=project(lastView,e.toFoot),ax=e.viewSource; snapSeams.push({tick:e.tick,fromSurface:e.fromSurface,toSurface:e.toSurface,
    old:ax,new:q,delta:Math.hypot(ax[0]-q[0],ax[1]-q[1]),scale:lastView.scale});
  window.__purpleRelay?.({tick:e.tick,surface:e.toSurface,renderTick:current.simTick}).catch(()=>{});
 }
 requestAnimationFrame(observeFrame);
}
requestAnimationFrame(observeFrame);
window.__purple=()=>({...current,mode,trusted:{...trusted},view:lastView,visual:actorsLayer.inspect(),storageMode:storage});
window.__purpleQ=()=>({events:log,seams:snapSeams,intervals,moves,anim:actorsLayer.inspect(),art:{outside:art.getTiming('outside'),interior:art.getTiming('interior')},visible:!document.hidden});
`;
assert.equal(raw.split('/* PURPLE_QA_HOOK */').length,2);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'purp-input-')),f=path.join(dir,'offline-probe.html');fs.writeFileSync(f,raw.replace('/* PURPLE_QA_HOOK */',hook));
const U=pathToFileURL(f).href, viewport=cas==='portrait'?{width:390,height:844}:{width:844,height:390}, Y=L.outside.world.yScale;
const args=JSON.parse(process.env.CHROMIUM_ARGS_JSON||'["--no-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--disable-accelerated-2d-canvas"]');
const report={cas,sha,viewport,emulatedTouch:true,realDevice:false,input:'Playwright trusted keyboard + CDP trusted touch; render clock untouched',browserFlags:args,passed:[],networkRequests:[],errors:[]};
let b,p,cdp,moving=false,ctrl,reverseArmed=false,relayAt=null;
const goDist=(a,q)=>Math.hypot(a.x-q[0],(a.y-q[1])/Y);
const get=()=>p.evaluate(()=>window.__purple());
const data=()=>p.evaluate(()=>window.__purpleQ());
const slim=s=>({surface:s.surface,at:[s.x,s.y],dir:[s.dirX,s.dirY],tick:s.simTick,mode:s.mode,boss:s.encounter.phase,focus:s.focus,hp:s.hp});
async function until(pred,limit=9000){
 const t=Date.now();let s;
 do{s=await get();if(pred(s))return s;await p.waitForTimeout(24);}while(Date.now()<t+limit);
 throw Error('condition timed out '+JSON.stringify(slim(s)));
}
async function ticks(n){const t=(await get()).simTick;return until(s=>s.simTick>=t+n,10000);}
const td=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
async function stick(x,y){
 if(!moving){
  const r=await p.locator('#joy').boundingBox();assert(r);
  ctrl={x:r.x+r.width/2,y:r.y+r.height/2,r:Math.min(37,r.width*.30)};
  await td('touchStart',[{x:ctrl.x,y:ctrl.y,id:15}]);moving=true;
 }
 await td('touchMove',[{x:ctrl.x+ctrl.r*x,y:ctrl.y+ctrl.r*y,id:15}]);
}
async function stop(){if(moving)await td('touchEnd',[]);moving=false;ctrl=null;}
async function go(q,{tol=10,max=12000,cap=1,surface=null}={}){
 const t=Date.now();let s;
 do{
  s=await get();const d=goDist(s,q);
  if(d<tol){await stop();return s;}
  assert.equal(s.mode,'play');
  if(surface)assert.equal(s.surface,surface,'unexpected transfer before requested door crossing');
  const m=Math.min(cap,Math.max(.24,d/28));
  await stick((q[0]-s.x)/d*m,(q[1]-s.y)/Y/d*m);
  await p.waitForTimeout(65);
 }while(Date.now()<t+max);
 await stop();throw Error('Cannot reach '+q+' '+JSON.stringify(slim(s)));
}
const pin=(S,id)=>L[S].pins[id].xy;
const edge=(S,a,b)=>{
 const e=L[S].corridors.find(e=>e.a===a&&e.b===b||e.b===a&&e.a===b);
 return e.a===a?e.points:e.points.slice().reverse();
};
async function loop(S,label){
 const a=L[S].acceptance[label],begin=(await get()).simTick;
 await go(L[S].regions[a[0]].anchor,{surface:S});
 for(let i=1;i<a.length;i++)for(const q of edge(S,a[i-1],a[i]).slice(1))await go(q,{surface:S});
 const s=await get();for(const id of a)assert(s.seenAll.includes(S+':'+id),JSON.stringify(s.seenAll));
 assert.equal(s.stats.attacks,0);assert.equal(s.stats.damage,0);assert(!s.bossActive&&!s.field.active);assert.equal(s.region,a[0]);
 return {surface:S,type:label,visited:a,elapsedSimTicks:s.simTick-begin,at:[s.x,s.y],zeroAttack:true,zeroDamage:true,source:'trusted touch'};
}
async function photo(label){await p.screenshot({path:loc('qa/world/purple-'+cas+'-'+label+'.jpg'),type:'jpeg',quality:88});}
async function keyboard(key){await p.keyboard.press(key);await ticks(5);}
function saved(S,x,y){return {schema:'ripple.purple-bell.save.v1',surface:S,x,y,dirX:0,dirY:-1,hp:100,stamina:100,tea:2,flags:{}};}
async function start(s=null){
 await p.goto(U);await p.waitForFunction(()=>typeof window.__purple==='function');
 if(s){
  await p.locator('#load-save').setInputFiles({name:'purple.save.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(s))});
  await p.getByRole('button',{name:'采用这个档'}).tap();
 }else await p.getByRole('button',{name:'走上紫钟岛'}).tap();
 await until(q=>q.mode==='play'&&q.view&&q.visual.decoded.length===4);
 assert.deepEqual(await p.locator('#actions > button').evaluateAll(a=>a.map(b=>b.id)),['guard','use','roll','atk']);
}
async function ctrlMap(){
 const s=await get();await p.locator('#mapBtn').tap();
 await p.locator('#chartCanvas').tap({position:{x:55,y:53}});
 const t=await get();assert.equal(t.mode,'chart');assert.equal(t.x,s.x);assert.equal(t.y,s.y);
 await p.getByRole('button',{name:'回到脚下'}).tap();assert.equal((await get()).surface,s.surface);
}
async function seam(){
 // Fresh legal outside checkpoint; the entry itself and all later steps use CDP.
 await start(saved('outside',1065,330));
 const q=await get();await ctrlMap();await keyboard('KeyE');
 assert.equal((await get()).surface,'outside');assert.equal((await get()).stats.transfers,0);
 await photo('before-door');
 reverseArmed=true;await stick(0,-1);
 const out=await until(s=>s.surface==='outside'&&s.stats.transfers===2);
 const joyCY=ctrl.y;await stop();await ticks(1);
 const qa=await data(),ev=qa.events.filter(e=>e.type==='portal-crossed');
 assert.equal(ev.length,2);
 const flip=qa.moves.find(m=>m.surface==='interior'&&m.tick>=ev[0].tick&&m.y>joyCY+14);
 const deltaTicks=ev[1].tick-ev[0].tick;
 report.seam={old:slim(q),out:slim(out),events:ev,screenAxis:qa.seams,actualTrustedReversal:flip,relayAt,
  deltaTicks,readOnlyMap:true,eKeyNoPass:true};
 assert(flip&&flip.tick-ev[0].tick<18,JSON.stringify(report.seam));
 assert.equal(out.stats.transfers,2);assert(deltaTicks<18,JSON.stringify(report.seam));
 for(const e of ev)assert.deepEqual(e.facing,[0,e.fromSurface==='outside'?-1:1]);
 const observed=new Map(qa.seams.map(s=>[s.tick,s]));
 assert.equal(observed.size,2);for(const v of observed.values())assert(v.delta<1,JSON.stringify(v));
 report.passed.push('two actual map layers; walks north then reverses south before overlay completion, paired door axes/framing match');
 await ticks(26);await photo('reversed-to-outside');
 await go([1065,332],{tol:5,surface:'outside'});
 await stick(0,-1);await until(s=>s.surface==='interior');await stop();
 await ticks(23);await photo('inside-landing');
}
async function allLoops(){
 await p.reload();await p.getByRole('button',{name:'走上紫钟岛'}).tap();
 const confirm=p.getByRole('button',{name:'确认重开'});
 if(await confirm.isVisible())await confirm.tap();
 await until(q=>q.mode==='play');
 report.loops=[];
 report.loops.push(await loop('outside','loopClockwise'));await photo('outside-ring');
 report.loops.push(await loop('outside','alternateLoop'));
 for(const q of edge('outside','stairs','entrance').slice(1))await go(q,{surface:'outside'});
 await go([1065,331],{tol:4,surface:'outside'});await stick(0,-1);await until(q=>q.surface==='interior');await stop();
 report.loops.push(await loop('interior','loopClockwise'));await photo('inside-ring');
 report.loops.push(await loop('interior','alternateLoop'));
 await alignDoor('interior');await stick(0,1);await until(q=>q.surface==='outside');await stop();
 const s=await get();assert.equal(s.stats.transfers,2);assert(!s.wall.open&&s.bells.step===0&&!s.bossCleared);assert(s.trusted.pointer>100);
 report.passed.push('outer and subterranean real main and alternate complete CDP loops; no puzzle or fight on either; normal world entry and exit');
}
async function alignDoor(S){
 const d=pin(S,S==='interior'?'outside-seam':'dungeon-seam'),q=[d[0],d[1]+(S==='interior'?-23:23)];
 for(let i=0;i<4;i++){
  await go(q,{tol:2.3,cap:.30,max:13000,surface:S});await ticks(8);
  const s=await get();
  if(s.surface===S&&Math.abs(s.x-q[0])<4&&Math.abs(s.y-q[1])<7)return s;
 }
 throw Error('Could not realign via normal controls '+JSON.stringify(slim(await get())));
}
async function egress(){
 // Reproduce the exact legal entrance-adjacent foot snapshot left by the
 // long route. Loading it through normal import is not a portal or an input.
 const blockedPlan=[245.2520432532674,904.2503289298879],center=pin('interior','outside-seam');
 await start(saved('interior',...blockedPlan));
 await stick(0,1);await ticks(30);await stop();const blocked=await ticks(6);
 assert.equal(blocked.surface,'interior');assert.equal(blocked.stats.transfers,0);
 assert(Math.abs(blocked.x-center[0])>12&&Math.abs(blocked.x-center[0])<16);
 assert(blocked.y<=center[1]&&blocked.y>center[1]-12);
 await photo('off-axis-blocked');
 const recentered=await alignDoor('interior');
 assert(goDist(blocked,[recentered.x,recentered.y])>15&&recentered.stats.transfers===0);
 await photo('aligned-at-actual-frame');
 await stick(0,1);const destination=await until(s=>s.surface==='outside'&&s.stats.transfers===1);await stop();await ticks(24);
 const qa=await data(),e=qa.events.find(q=>q.type==='portal-crossed');
 assert(e&&e.fromSurface==='interior'&&e.toSurface==='outside');
 assert.deepEqual(e.facing,[0,1]);assert(Math.abs(e.relative)<5);
 assert.equal(e.fromPin,'outside-seam');assert.equal(e.toPin,'dungeon-seam');
 assert(qa.seams.some(r=>r.tick===e.tick&&r.delta<1),JSON.stringify(qa.seams));
 assert.equal(destination.stats.attacks,0);assert.equal(destination.stats.damage,0);
 await photo('outside-after-correction');
 report.egress={savedInputSnapshot:blockedPlan,blocked:slim(blocked),recentered:slim(recentered),
   absoluteBlockedOffset:Math.abs(blocked.x-center[0]),projectedBodyGateHalfWidth:12,sceneVisibleGateWidth:44,
   pass:slim(destination),event:e,axis:qa.seams.find(r=>r.tick===e.tick),
   attackCount:destination.stats.attacks,damage:destination.stats.damage};
 report.passed.push('real off-centre touch confirmed collision; same player walked back to line and crossed the original gate with no action button or widened aperture');
}
async function portrait(){
 await seam();
 const rects=await p.evaluate(()=>Object.fromEntries(['roomTag','bellTag','guard','use','roll','atk','message'].map(id=>{
  const r=document.getElementById(id).getBoundingClientRect();return [id,{top:r.top,right:r.right,bottom:r.bottom,left:r.left}];
 })));
 assert(rects.roomTag.bottom+2<rects.bellTag.top,JSON.stringify(rects));
 assert(rects.message.bottom<Math.min(rects.guard.top,rects.use.top));
 for(const id of ['guard','use','roll','atk'])assert(rects[id].left>=0&&rects[id].right<=viewport.width&&rects[id].bottom<=viewport.height);
 report.portrait=rects;
}
async function boss(){
 await start(saved('interior',1249,465));await go([1285,465],{tol:3,max:13000,surface:'interior'});
 const initial=await get();assert(initial.bossActive&&initial.x>1278);
 const armed=await until(s=>s.effects.some(e=>e.scope==='boss'&&s.simTick>=e.live&&s.simTick<e.end-8),16000);
 await stick(-1,0);const out=await until(s=>!s.bossActive&&s.x<1270);await stop();
 const ev=(await data()).events.find(e=>e.type==='encounter-end'&&e.epoch===armed.encounter.epoch);
 assert(ev?.clearedEffects>=1,JSON.stringify({armed:slim(armed),out:slim(out),event:ev}));
 assert(out.effects.every(e=>e.scope!=='boss')&&!out.actors.find(a=>a.id==='greatbell'));
 const coast=await ticks(84);assert.equal(coast.hp,out.hp);assert.equal(await p.locator('#bossHud').isVisible(),false);
 report.activeExit={armed:slim(armed),live:armed.effects.filter(e=>e.scope==='boss'),exit:ev,after:slim(coast),sameOutsideHp:true};
 await photo('west-gate-exit');
 await go([1330,465],{tol:7,surface:'interior'});const back=await get();
 assert(back.bossActive&&back.encounter.epoch>initial.encounter.epoch&&back.bossHp===120);
 const A=(s,enemy)=>{
  const ax=s.x-enemy.x,ay=(s.y-enemy.y)/Y,r=Math.hypot(ax,ay),vx=enemy.dirX,vy=enemy.dirY,
    dot=(ax*vx+ay*vy)/(r||1),L=Math.hypot(enemy.weakX-s.x,(enemy.weakY-s.y)/Y);
  if(enemy.weakOpen&&dot<-.40&&L<49&&r>46)return {x:(enemy.weakX-s.x)/(L||1)*.15,y:(enemy.weakY-s.y)/Y/(L||1)*.15,attack:true,guard:true};
  if((enemy.phase==='attack'||enemy.phase==='telegraph')&&dot<-.72&&r>56&&r<79)return {x:0,y:0,guard:true};
  let q=[enemy.x-vx*69,enemy.y-vy*69*Y];
  if(dot>-.80){
   const aa=Math.atan2(ay,ax),target=Math.atan2(-vy,-vx),turn=((target-aa+3*Math.PI)%(2*Math.PI)-Math.PI)>0?1:-1;
   q=[enemy.x+79*Math.cos(aa+turn*.40),enemy.y+79*Y*Math.sin(aa+turn*.40)];
  }
  const dx=Math.max(1302,Math.min(1640,q[0]))-s.x,dy=(Math.max(295,Math.min(638,q[1]))-s.y)/Y,d=Math.hypot(dx,dy)||1,k=Math.min(1,d/8);
  return {x:dx/d*k,y:dy/d*k,guard:enemy.phase!=='recover'&&s.stamina>29};
 };
 let kept={},weakShot=false;
 const hold=async(k,v)=>{if(!!kept[k]===!!v)return;kept[k]=!!v;if(v)await p.keyboard.down(k);else await p.keyboard.up(k);};
 const untilWin=Date.now()+60000;let s;
 try{
  while(Date.now()<untilWin){
   s=await get();if(s.bossCleared)break;
   const e=s.actors.find(a=>a.id==='greatbell');
   if(!e){await stop();await go([1317,465],{tol:6});continue;}
   const a=A(s,e);await hold('KeyL',a.guard);await hold('KeyJ',a.attack);
   if(s.hp<43&&s.tea>0)await p.keyboard.press('KeyH');
   await stick(a.x||0,a.y||0);
   if(e.weakOpen&&!weakShot){weakShot=true;await photo('weakness');}
   await p.waitForTimeout(32);
  }
 }finally{await stop();await hold('KeyL',false);await hold('KeyJ',false);}
 assert(s.bossCleared,JSON.stringify({at:slim(s),boss:s.bossHp,stats:s.stats}));
 assert.equal(s.stats.awards,1);assert(s.stats.weakHits>0);assert(!s.bossActive);
 const read=await data(),won=read.events.filter(e=>e.type==='seal-awarded');assert.equal(won.length,1);
 await photo('won-once');
 await p.evaluate(()=>location.reload());await p.getByRole('button',{name:'继续紫钟存档'}).tap();
 const re=await until(q=>q.mode==='play');assert(re.bossCleared&&re.sealEarned&&!re.bossActive);
 await go([1284,465],{tol:5});await go([1240,465],{tol:5});await go([1320,465],{tol:6});
 await keyboard('KeyE');
 assert((await get()).bossCleared&&!(await get()).bossActive);assert.equal((await data()).events.filter(e=>e.type==='seal-awarded').length,0);
 report.victory={attackStats:s.stats,actualReward:won[0],survivesReload:true,noRespawn:true,secondAwardAbsent:true};
 report.passed.push('leaves while matched-epoch effect live; no outside HP/effect; real-input weak-point fight pays once, preserved after reload');
}
async function optional(){
 await start(saved('interior',407,365));
 const use=async id=>{await go(pin('interior',id),{tol:7,surface:'interior'});await ticks(5);await keyboard('KeyE');};
 await use('secret-wall');assert(!(await get()).wall.open);await photo('cold-wall');
 await use('mid-chime');await use('small-chime');assert.equal((await get()).bells.step,0);
 for(const n of ['big-chime','small-chime','mid-chime'])await use(n);
 assert((await get()).bells.solved&&!((await get()).wall.open));await photo('three-sizes');
 await use('secret-wall');assert((await get()).wall.open);
 for(const q of edge('interior','echo-wing','secret').slice(1))await go(q,{surface:'interior'});
 await use('optional-box');await use('optional-box');
 const e=(await data()).events;assert.equal(e.filter(x=>x.type==='finite-paid'&&x.id==='optional-box').length,1);
 report.notes=e.filter(x=>x.type==='chime-struck').map(x=>[x.chime,x.frequencyHz,x.step]);
 await photo('open-cache');report.passed.push('actual interaction, three tone entities, optional wall transition, collection only once');
}
(async()=>{
 const t=Date.now();
 b=await chromium.launch({executablePath:process.env.CHROMIUM_EXE||'/tmp/chromium',headless:true,args});
 try{
  p=await b.newPage({viewport,hasTouch:true,isMobile:true,deviceScaleFactor:1.45});
  p.on('request',r=>{if(/^https?:/.test(r.url()))report.networkRequests.push(r.url());});p.on('pageerror',e=>report.errors.push(e.message));p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  cdp=await p.context().newCDPSession(p);
  await p.exposeBinding('__purpleRelay',async (_source,event)=>{if(event.surface==='interior'&&reverseArmed){reverseArmed=false;relayAt=event;await stick(0,1);}});
  if(cas==='seam-loops'){await seam();await allLoops();}else if(cas==='boss')await boss();else if(cas==='portrait')await portrait();else if(cas==='optional')await optional();else if(cas==='egress')await egress();else if(cas==='seam')await seam();else throw Error('case');
  const a=await data(),sorted=a.intervals.slice().sort((x,y)=>x-y);
  const p95=sorted[Math.floor(sorted.length*.95)]||0;
  report.observed={trusted:(await get()).trusted,frameCount:sorted.length,rafP95Ms:p95,rafMaxMs:sorted.at(-1)||0,visual:a.anim,art:a.art,realVisibleCanvas:a.visible};
  assert.deepEqual(report.networkRequests,[]);assert.deepEqual(report.errors,[]);
  report.verdict='PASS';
 }catch(e){report.error=String(e.stack||e);report.verdict='FAIL';if(p){try{report.final=slim(await get());await photo('fail');}catch{}}process.exitCode=1;
 }finally{
  report.durationWallMs=Date.now()-t;fs.writeFileSync(loc('qa/world/purple-input-'+cas+'.json'),JSON.stringify(report,null,2)+'\n');
  await b.close();fs.rmSync(dir,{recursive:true,force:true});
 }
 console.log(JSON.stringify({cas,sha,verdict:report.verdict,passed:report.passed,error:report.error,timeMs:report.durationWallMs}));
})().catch(e=>{console.error(e);process.exit(1);});
