/* Observation-only bridge smoke against a real M2 single-file game build.
   The production HTML stays bit-identical. The ephemeral copy only adds a read probe. */
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {pathToFileURL}=require('node:url'),A=require('../../src/animation/actor-adapter.js');
(async()=>{
 const wip=path.resolve(process.argv[2]),project=path.resolve(process.argv[3]||'.'),
       out=path.resolve(process.argv[4]||path.join(__dirname,'../../qa/animation/m2-runtime-bridge-check.json'));
 const bytes=fs.readFileSync(wip),hash=createHash('sha256').update(bytes).digest('hex');
 const mk='/* M2_WORLD_QA_HOOK */';assert.equal(bytes.toString().split(mk).length,2);
 const hook=`window.animationBridgeRead=()=>{
 const tick=Math.round(worldTime*60),phase=p.dodge>0?'dodge':p.atk>0?'attack':p.moving>0?'move':'idle',
 full=phase==='dodge'?.36:phase==='attack'?p.atkMax:0,
 remaining=phase==='dodge'?p.dodge:phase==='attack'?p.atk:0,
 damage={hp:save.hp,shards:save.shards,tea:save.tea,swing:p.swing,h:p.hit,inv:p.ifr,sp:p.sp},
 ap=m2Pin('ake');
 return {mode,room,damage,hero:{id:'hero',x:p.x,y:p.y,z:p.z,simTick:tick,phase,dirX:p.dodge>0?p.dx:p.dirX,dirY:p.dodge>0?p.dy:p.dirY,phaseDurationTicks:full*60,phaseElapsedTicks:Math.max(0,(full-remaining)*60)},
       ake:{id:'ake',x:ap.x,y:ap.y,z:0,simTick:tick,phase:'idle',direction:'SW',phaseElapsedTicks:tick}};
 };`;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ripple-m2-anim-bridge-')),testFile=path.join(tmp,'read-probe.html');
 fs.writeFileSync(testFile,bytes.toString().replace(mk,hook));
 const roles={};
 for(const [id,rel] of [['hero','hero/hero-atlas.json'],['ake','harbor/ake-atlas.json']]){
  roles[id]=A.normalize(id,JSON.parse(fs.readFileSync(path.join(project,'assets/runtime',rel),'utf-8')));
 }
 let opts={headless:true,args:['--no-sandbox']};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const {default:b}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);opts={...opts,executablePath:await b.executablePath(),args:b.args};}
 else if(process.env.RIPPLE_CHROMIUM)opts.executablePath=process.env.RIPPLE_CHROMIUM;
 const browser=await chromium.launch(opts),context=await browser.newContext({offline:true,hasTouch:true,isMobile:true,viewport:{width:932,height:430}});
 const page=await context.newPage(),errs=[],requests=[];
 page.on('pageerror',e=>errs.push(e.message));page.on('request',q=>{if(/^https?:/.test(q.url()))requests.push(q.url())});
 const sample=()=>page.evaluate(()=>window.animationBridgeRead());
 function verify(snapshot,key,opts){const s=snapshot[key],asset=roles[key],locked=JSON.stringify(snapshot);
   const c=A.select(asset,s,opts); assert.equal(JSON.stringify(snapshot),locked);
   const p=A.drawPlan(asset,c,s);
   if(p)assert.deepEqual(p.ground,[s.x,s.y]);
   return {id:key,phase:s.phase,position:[s.x,s.y,s.z],visual:c.status,reason:c.reason,dir:c.requested,frame:c.frame?.index??null,ground:p?.ground??null,tick:s.simTick,elapsed:s.phaseElapsedTicks};
 }
 try{
  await page.goto(pathToFileURL(testFile).href);
  await page.getByRole('button',{name:/踏上晨苔岛/}).waitFor({state:'attached',timeout:15000});
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>window.animationBridgeRead().mode==='play');
  const init=await sample(),idle=verify(init,'ake');
  assert.equal(init.room,'dock');assert.equal(idle.visual,'motion');
  const box=await page.locator('#game').boundingBox(),cdp=await context.newCDPSession(page),x=box.x+box.width*.235,y=box.y+box.height*.745;
  const touch=(type,xx=x,yy=y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:xx,y:yy,id:17,radiusX:4,radiusY:4,force:1}]});
  await touch('touchStart');await touch('touchMove',x+40,y);
  await page.waitForFunction(x0=>window.animationBridgeRead().hero.x-x0>22,init.hero.x,{timeout:6000});
  const ew=await sample(),walk=verify(ew,'hero'),walkVisible=verify(ew,'hero',{allowFacingFallback:true});
  assert.equal(walk.phase,'move');assert.equal(walk.dir,'E');assert.equal(walk.visual,'legacy-required');
  await touch('touchMove',x,y-39);
  await page.waitForFunction(y0=>{const s=window.animationBridgeRead().hero;return s.y<y0-8&&s.dirY<-.8},ew.hero.y,{timeout:6000});
  const nw=await sample(),turn=verify(nw,'hero',{allowFacingFallback:true});
  assert.equal(turn.dir,'N');assert.equal(turn.phase,'move');
  assert.equal(turn.visual,'facing-only');
  assert(Math.abs(turn.position[0]-walk.position[0])<34,'no movement jump while turning under touch');
  await touch('touchEnd');
  // Read the attack countdown directly; no frame crossing is allowed to generate hits.
  await page.keyboard.press('KeyJ');
  const attackRaw=await page.evaluate(async()=>{for(let i=0;i<25;i++){const s=window.animationBridgeRead();if(s.hero.phase==='attack')return s;
   await new Promise(requestAnimationFrame)}return window.animationBridgeRead()});
  const attack=verify(attackRaw,'hero');assert.equal(attack.phase,'attack');assert(attackRaw.hero.phaseDurationTicks>attackRaw.hero.phaseElapsedTicks);
  const repeated=JSON.stringify(verify(attackRaw,'hero'));
  for(let i=0;i<5;i++)assert.equal(JSON.stringify(verify(attackRaw,'hero')),repeated);
  await page.waitForFunction(()=>window.animationBridgeRead().hero.phase==='idle');
  const postRaw=await sample(),postAttack=verify(postRaw,'hero');
  assert.equal(postAttack.visual,'facing');assert(postRaw.damage.swing>init.damage.swing);
  assert.equal(postRaw.damage.hp,init.damage.hp);
  await page.keyboard.press('KeyK');
  await page.waitForFunction(()=>window.animationBridgeRead().hero.z>1,{},{timeout:5000});
  const r=await sample(),dodge=verify(r,'hero',{allowFacingFallback:true});
  assert.equal(dodge.phase,'dodge');assert.equal(dodge.visual,'facing-only');
  assert(dodge.position[2]>0);assert.equal(r.damage.hp,init.damage.hp);assert(r.damage.sp<init.damage.sp);
  assert.deepEqual(requests,[]);assert.deepEqual(errs,[]);
  assert.equal(createHash('sha256').update(fs.readFileSync(wip)).digest('hex'),hash,'real M2 input must never be modified');
  const proof={realM2SingleFileSha256:hash,originalUntouched:true,offline:true,source:'Chromium input to M2; probe reads existing game state only',
   enteredDock:true,input:['Space at start','touch joystick','KeyJ','KeyK'],cases:{idle,walk,walkVisible,turn,attack,postAttack,dodge},
   hpBeforeAndAfter:[init.damage.hp,r.damage.hp],staminaBeforeAndAfter:[init.damage.sp,r.damage.sp],requests,errs};
  fs.writeFileSync(out,JSON.stringify(proof,null,2)+'\n');console.log(proof);
 } finally {await browser.close();fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
