/* Play the actual assembled bytes via CDP physical touchscreen. Never write actor positions or the game clock. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto'),
 {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const base=path.resolve(__dirname,'..'),output=path.join(base,'qa/connected');
const f=path.resolve(process.argv[2]||path.join(base,'dist/ripple-morning-moon-connected-qa.html'));
const sha=crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const mode=process.env.CSL_SOFTWARE==='1'?'software':'default',tag=process.env.CSL_TAG||'round-trip';
const short=process.env.CSL_COLD_ONLY==='1',shots=process.env.CSL_SHOTS==='1';
const M='morning-moss',B='moon-shell',Y=.78,KEY1='ripple.archipelago.m2.v2',KEY2='ripple.m2.moon-shell.v1';
const legacy1={version:2,room:'dock',x:258,y:915,hp:73,tea:1,teaCap:2,shards:5,nodes:['n2'],grove:false,boss:false,clover:false,leaves:false,weapon:true,armor:false,talked:true,patch:false,assist:true,stacks:1,cozy:false,sound:false,seed:17};
const legacy2={schema:'ripple.moon-shell.save.v1',version:1,region:'market',x:275,y:980,hp:31,tea:0,shards:7,nodes:['shell-node-upper'],
 tidePhase:'high',tideRemaining:35,usedWait:0,bossCleared:false,sealEarned:false,guardUnlocked:false,sound:false};
const R={status:'RUNNING',sha,renderer:mode,viewport:[932,430],actualFile:true,network:[],errors:[],consoleErrors:[],stages:[]};
const filename=path.join(output,'browser-'+mode+'-'+tag+'.json');
const save=()=>fs.writeFileSync(filename,JSON.stringify(R,null,2)+'\n');
const step=(name,data={})=>{R.stages.push({name,...data});console.log(name,JSON.stringify(data));save();};
const pair=p=>[p.x,p.y], dist=(p,q)=>Math.hypot(p.x-q[0],(p.y-q[1])/Y);
const distanceToSegment=([x,y],[a,b],[c,d])=>{
 const X=c-a,V=(d-b)/Y,n=X*X+V*V;
 const t=n?Math.min(1,Math.max(0,((x-a)*X+(y-b)/Y*V)/n)):0;
 return Math.hypot(x-a-X*t,(y-b)/Y-V*t);
};
let p,client,held=false,L=null,ctx,br;
const state=()=>p.evaluate(()=>window.__rippleVoyageInspect());
const upper=()=>p.evaluate(()=>document.querySelector('#roomTag')?.textContent||'');
async function snapshot(name){
 if(!shots)return;
 try{await p.screenshot({path:path.join(output,name+'-'+mode+'.jpg'),type:'jpeg',quality:90,timeout:5000});}
 catch(e){(R.screenshotMisses??=[]).push({name,message:String(e).slice(0,360)});save();}
}
function touch(type,pts=[]){return client.send('Input.dispatchTouchEvent',{type,touchPoints:pts});}
async function release(){if(held){await touch('touchEnd');held=false;L=null;}}
async function input(x,y){
 if(!held){
  const r=await p.locator('#joy').boundingBox();
  if(!r)throw Error('cannot find shared joystick');
  L={x:r.x+r.width*.5,y:r.y+r.height*.5,r:Math.max(19,Math.min(37,r.width*.3))};
  await touch('touchStart',[{x:L.x,y:L.y,id:3,radiusX:4,radiusY:4}]);held=true;
 }
 const k=await p.evaluate(()=>{const q=window.__rippleVoyageInspect().jo;return {id:q.id,ox:q.ox,oy:q.oy,r:q.r};});
 assert.notEqual(k.id,null,'left touch lost input ownership');
 await touch('touchMove',[{x:k.ox+k.r*x,y:k.oy+k.r*y,id:3,radiusX:4,radiusY:4}]);
}
async function press(id='#use'){await release();await p.locator(id).tap({timeout:6000});}
async function tape(){return p.evaluate(()=>({counts:window.__rippleVoyageInspect().router.counts,stats:window.__speed.frames.slice(-300),marks:window.__speed.marks}));}
async function wait(stage,timeout=8000){
 const ret=await p.waitForFunction(stage,null,{timeout});
 await ret.dispose();
 return state();
}
async function go(target,{tol=10,sea=false,beforeMoor=false,stop=false,limit=16000}={}){
 let a;const until=Date.now()+limit;
 while(Date.now()<until){
  a=await state();const at=a.current||a.router.boat;
  if(sea&&a.router.phase==='moor'&&beforeMoor)return;
  assert.equal(a.mode,'play','unexpected overlay during movement');
  if(sea&&a.router.phase!=='sea')throw Error('unexpected surface '+a.router.phase+' while steering');
  const n=dist(at,target);
  if(n<=tol){if(stop){await release();await p.waitForTimeout(80);}return a;}
  const power=Math.min(1,n/44);
  await input((target[0]-at.x)/n*power,(target[1]-at.y)/Y/n*power);
  await p.waitForTimeout(n<27?36:63);
 }
 if(!a)return;
 await release();
 throw Error(JSON.stringify({target,owner:a.router.owner,phase:a.router.phase,current:a.current,boat:a.router.boat,settings:a.checks,timing:await tape()},null,2));
}
async function board(id,g){
 const p0=g.ports[id];
 await go(p0.landPinXY,{tol:7,stop:true});
 const s=await state();assert.equal(s.router.owner,id);assert(dist(s.current,p0.landPinXY)<17);
 assert.equal(await p.locator('#use span').textContent(),'登艇');
 await press();
 const b=await wait(()=>window.__rippleVoyageInspect().router.phase==='sea');
 const e=b.router.events.findLast(q=>q.type==='land-to-gangway'&&q.island===id);
 const x=b.router.events.findLast(q=>q.type==='cast-off'&&q.port===id);
 assert(e&&x);assert.equal(e.worldError,0);assert.equal(x.transitionDelta,0);
 assert.equal(e.cleared.activeEffects,0);assert.equal(e.cleared.activeFighters,0);
 assert.deepEqual([x.x,x.y],p0.seaPivot);
 step('physical walk, same action button and exact cast-off anchor',{island:id,foot:e.local,worldStart:e.world,castOff:[x.x,x.y],health:b.save.shared.health,tea:b.save.shared.tea});
 return b;
}
async function voyage(from,to,g){
 const mark=g.midpoint.center,pts=from===M?g.channel.points:g.channel.points.slice().reverse();
 let passed=false;
 for(let j=1;j<pts.length-1;j++){
  if(!passed&&distanceToSegment(mark,pts[j-1],pts[j])<.001){
   const mid=await go(mark,{sea:true,tol:8});
   assert(mid.router.trip.seenMid);
   passed=true;step('steered through physical midwater',{from,to,p:pair(mid.router.boat),distance:dist(mid.router.boat,mark),worldTime:mid.router.clock});
  }
  await go(pts[j],{sea:true});
 }
 assert(passed);
 const a=g.ports[to],dx=a.seaPivot[0]-a.shorePivot[0],dy=(a.seaPivot[1]-a.shorePivot[1])/Y,l=Math.hypot(dx,dy);
 const app=[a.seaPivot[0]+dx/l*60,a.seaPivot[1]+dy/l*60*Y];
 await go(app,{sea:true});
 if((await state()).router.phase==='sea')await go(a.shorePivot,{sea:true,beforeMoor:true,tol:3,limit:5000});
 await release();
 const h=await p.waitForFunction(id=>window.__rippleVoyageInspect().router.owner===id,to,{timeout:9000});
 await h.dispose();
 const s=await state(),r=s.router.events.findLast(k=>k.type==='gangway-to-land'&&k.island===to),t=s.router.events.findLast(k=>k.type==='landed'&&k.port===to);
 assert.equal(r.worldError,0);assert.deepEqual(r.world,{x:a.shorePivot[0],y:a.shorePivot[1]});
 assert.deepEqual(pair(r.engineLocal),a.landPinXY);assert(dist(s.current,a.landPinXY)<9);
 assert(t.completedTrip.seenMid&&t.completedTrip.turns>3);
 assert(s.current.region===('moon-shell'===to?'market':'dock'));
 step('actual land engine resumed after seam',{from,to,position:pair(s.current),enginePin:pair(r.engineLocal),shore:r.world,turns:t.completedTrip.turns,waterDistance:t.completedTrip.waterDistance,hud:await upper(),hp:s.current.hp,tea:s.current.tea,shards:s.current.shards});
 return s;
}
(async()=>{
 const modulePath=process.env.RIPPLE_SPARTICUZ_MODULE||(fs.existsSync('/tmp/moon-anim-chromium/node_modules/@sparticuz/chromium/build/index.js')?'/tmp/moon-anim-chromium/node_modules/@sparticuz/chromium/build/index.js':null);
 let executablePath=process.env.CSL_CHROMIUM,args=[];
 if(modulePath&&!executablePath){const ch=(await import(pathToFileURL(modulePath).href)).default;executablePath=await ch.executablePath();args=[...ch.args];}
 if(mode==='software')args.push('--disable-accelerated-2d-canvas');
 try{
  br=await chromium.launch({headless:true,executablePath,args});
  ctx=await br.newContext({viewport:{width:932,height:430},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true});
  await ctx.addInitScript(({k1,k2,a,b})=>{
   try{if(localStorage.getItem(k1)===null)localStorage.setItem(k1,JSON.stringify(a));if(localStorage.getItem(k2)===null)localStorage.setItem(k2,JSON.stringify(b));}catch(e){}
   const x={frames:[],marks:[],last:null};
   window.__speed=x;
   function tick(t){if(x.last!==null){x.frames.push(t-x.last);if(x.frames.length>600)x.frames.shift();}x.last=t;requestAnimationFrame(tick);}
   requestAnimationFrame(tick);
  },{k1:KEY1,k2:KEY2,a:legacy1,b:legacy2});
  p=await ctx.newPage();client=await ctx.newCDPSession(p);
  p.on('request',r=>{if(/^https?:/i.test(r.url()))R.network.push(r.url());});
  p.on('pageerror',e=>R.errors.push(e.message));
  p.on('console',a=>{if(a.type()==='error')R.consoleErrors.push(a.text().slice(0,380));});
  const t=Date.now();
  await p.goto(pathToFileURL(f).href,{waitUntil:'domcontentloaded',timeout:25000});
  const label=p.getByRole('button',{name:'继续冒险',exact:true}).first();
  await label.tap({timeout:10000});
  const s=await wait(()=>window.__rippleVoyageInspect().mode==='play');
  assert.equal(s.router.owner,M);assert.equal(s.current.hp,73);assert.equal(s.current.tea,1);assert.equal(s.current.shards,5);
  assert.equal(s.save.lands[B].shards,7);
  assert.equal(await p.locator('#hud').count(),1);assert.equal(await p.locator('#game').count(),1);
  assert(await p.locator('#hud').isVisible());
  step('same audited key boots real Morning with isolated Moon archive',{wallMs:Date.now()-t,position:pair(s.current),controls:s.checks.controls,legacyHealth:s.current.hp,legacyTea:s.current.tea});
  await go([338,890],{tol:7,stop:true});
  let q=await state();assert.equal(q.current.context.id,'n1');
  await press();q=await state();assert(q.current.spentNodes.includes('n1'));assert.equal(q.current.shards,9);
  step('Morning real finite node consumed via shared touch',{shards:q.current.shards,nodes:q.current.spentNodes});
  if(short){R.status='PASS_COLD_PLAY_AND_WALK_ONLY';return;}
  const first=await board(M,s.geometry);
  assert(first.save.shared.health===.73&&first.save.shared.tea===1&&first.save.lands[M].shards===9);
  const Moon=await voyage(M,B,s.geometry);
  assert.equal(Moon.current.hp,73);assert.equal(Moon.current.tea,1);assert.equal(Moon.current.shards,7);
  await snapshot('landed-moon');
  await go([235,942],{tol:7,stop:true});
  q=await state();assert.equal(q.current.context.id,'shell-node-west');await press();
  q=await wait(()=>window.__rippleVoyageInspect().current.spentNodes.includes('shell-node-west'));
  assert.equal(q.current.shards,9);assert.equal(q.save.lands[M].shards,9);
  await go([284,981],{tol:7,stop:true});
  q=await state();assert.equal(q.current.context.id,'tide-clock');await press();
  q=await wait(()=>window.__rippleVoyageInspect().mode==='tide-board');
  assert(await p.getByRole('button',{name:/候到/}).isVisible());
  const tide=q.current.tide.phase;await p.getByRole('button',{name:/候到/}).tap();
  q=await wait(()=>window.__rippleVoyageInspect().mode==='play');
  assert.notEqual(q.current.tide.phase,tide);assert.equal(q.current.tide.usedWait,1);
  step('real Moon finite node and tide board consumed via ordinary touch',{tide:q.current.tide.phase,waits:q.current.tide.usedWait,shards:q.current.shards,nodes:q.current.spentNodes});
  await snapshot('moon-real-hud');
  await board(B,s.geometry);
  const back=await voyage(B,M,s.geometry);
  assert.equal(back.current.hp,73);assert.equal(back.current.tea,1);assert.equal(back.current.shards,9);
  assert.deepEqual(back.current.spentNodes,['n2','n1']);assert.equal(back.save.lands[B].usedWait,1);
  assert.deepEqual(back.save.lands[B].nodes,['shell-node-upper','shell-node-west']);
  assert.equal(back.router.events.filter(e=>e.type==='water-midpoint').length,2);
  assert(back.router.counts.legalWater>2400);assert.equal(back.router.counts.illegalWater,0);
  assert(back.router.counts.maxSharedStep<=200/60+1e-5);
  assert.equal(back.checks.unresolvedCenter,true);assert.equal(back.checks.unresolvedGlide,true);
  assert.deepEqual(await p.evaluate(([k1,k2])=>[localStorage.getItem(k1),localStorage.getItem(k2)],[KEY1,KEY2]),[JSON.stringify(legacy1),JSON.stringify(legacy2)]);
  R.continuity=back.router.counts;R.events=back.router.events;R.sameHUD=true;
  await snapshot('returned-morning');
  await p.reload({waitUntil:'domcontentloaded',timeout:25000});
  await p.getByRole('button',{name:'继续冒险',exact:true}).first().tap({timeout:10000});
  const reload=await wait(()=>window.__rippleVoyageInspect().mode==='play');
  assert.equal(reload.router.owner,M);assert.deepEqual(pair(reload.current),s.geometry.ports[M].landPinXY);
  assert.deepEqual(reload.current.spentNodes,['n2','n1']);assert.deepEqual(reload.save.lands[B].nodes,['shell-node-upper','shell-node-west']);
  assert.equal(reload.save.lands[B].usedWait,1);assert.equal(reload.current.hp,73);assert.equal(reload.current.tea,1);
  assert.deepEqual(R.network,[]);assert.deepEqual(R.errors,[]);assert.deepEqual(R.consoleErrors,[]);
  step('reopen exact file keeps both islands, actual dock, no refill or reward',{point:pair(reload.current),morning:reload.save.lands[M],moon:reload.save.lands[B],shared:reload.save.shared});
  R.status='PASS';R.wallSeconds=(Date.now()-t)/1000;
 }catch(e){
  R.status='FAIL';R.error=String(e.stack||e);console.error(R.error);process.exitCode=1;
  if(p)try{R.last=await Promise.race([state(),new Promise((_,no)=>setTimeout(()=>no(Error('read timeout')),2300))]);}catch(_){}
 }finally{
  if(p)try{const b=await Promise.race([tape(),new Promise((_,n)=>setTimeout(()=>n(Error('raf timeout')),1600))]);R.lastRaf={largest:Math.max(0,...b.stats),frames:b.stats.length};}catch(_){}
  try{await br?.close();}finally{save();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
