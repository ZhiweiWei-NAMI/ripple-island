const fs=require('node:fs'),{ chromium }=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
(async()=>{
 const firstArg=process.argv[2];
 assert(firstArg,'usage: node tools/front/probe_integration.cjs build/m2-front-world.html');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ripple-m2-front-probe-'));
 const original=fs.readFileSync(firstArg,'utf8');
 const hash=crypto.createHash('sha256').update(original).digest('hex');
 assert.equal(original.split('/* M2_WORLD_QA_HOOK */').length,2);
 const code=`
 window.__frontWorldAudit={
 read:()=>({mode,region:room,px:p.x,py:p.y,vx:p.vx,vy:p.vy,atk:p.atk,swing:p.swing,holdAtk,
 joystick:jo.id,joy:[jo.x,jo.y],camera:m2Front?m2Front.view():null,hint:$('message').textContent,
 label:$('roomTag').textContent,mp:$('mini').toDataURL(),boss:!!m2Boss,inside:m2Arena(),state:m2FrontState()}),
 fixturePlace:(x,y)=>{
  if(!M2.walkable(x,y))throw new Error('Probe station not walkable');
  hush();p.x=x;p.y=y;m2SyncRegion();refreshHUD();
 }
 };
 `;
 const local=path.join(tmp,'m2-front-instrumented.html');
 const initProbe=`
 if(typeof globalThis.createMorningMossArt==='function'){
   const maker=globalThis.createMorningMossArt;
   globalThis.createMorningMossArt=(...args)=>{
     const t=performance.now(),r=maker(...args);
     window.__m2SceneBuildMs=performance.now()-t;
     return r;
   };
 }
 `;
 const f=original.replace("'use strict';\n(()=>{",initProbe+"'use strict';\n(()=>{");
 fs.writeFileSync(local,f.replace('/* M2_WORLD_QA_HOOK */',code));
 let browserOpts={};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const d=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;browserOpts={executablePath:await d.executablePath(),args:d.args};}
 else if(process.env.RIPPLE_CHROMIUM)browserOpts.executablePath=process.env.RIPPLE_CHROMIUM;
 if(process.env.RIPPLE_WILL_SOFTWARE==='1')browserOpts.args=[...(browserOpts.args||[]),'--disable-accelerated-2d-canvas'];
 const browser=await chromium.launch({headless:true,...browserOpts});
 const report={sourceSha256:hash,canvasMode:process.env.RIPPLE_WILL_SOFTWARE==='1'?'software Chromium QA flag':'default Chromium',usedScene:original.includes('function createMorningMossArt('),checks:[]},
       out=path.join(__dirname,'../../qa/front');
 for(const v of [{width:844,height:390,name:'landscape'},{width:390,height:844,name:'portrait'}]){
 const ctx=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 await ctx.setOffline(true);
 try{
 const p=await ctx.newPage(),errors=[],network=[];
 p.setDefaultTimeout(8200);
 p.on('pageerror',e=>{errors.push(e.message);process.stderr.write(e.stack+'\n')});
 p.on('request',e=>{if(/^https?:/.test(e.url()))network.push(e.url())});
 const start=performance.now();
 await p.goto(pathToFileURL(local).href,{waitUntil:'domcontentloaded'});
 const title=await p.getByRole('button',{name:'踏上晨苔岛'}).boundingBox({timeout:22000});
 assert(title,'Start button must be present and visible');
 await p.touchscreen.tap(title.x+title.width/2,title.y+title.height/2);
 const get=()=>p.evaluate(()=>window.__frontWorldAudit.read());
 await p.waitForFunction(()=>window.__frontWorldAudit.read().mode==='play',null,{timeout:22000});
 const coldTitleMs=Math.round(performance.now()-start),sceneBuildMs=await p.evaluate(()=>Math.round(window.__m2SceneBuildMs||0));
 const s=await get();assert(s.camera&&s.label.includes('码头营地')&&!s.boss);
 const el=selector=>p.locator(selector);
 const j=await el('#joy').boundingBox(),r=await el('#atk').boundingBox();
 const bounds=await p.evaluate(()=>Object.fromEntries(['vitals','actions','roomTag','topRight','joy','atk','roll','use','guard'].map(k=>{const b=document.getElementById(k).getBoundingClientRect();return[k,[b.x,b.y,b.right,b.bottom]]})));
 assert(Object.values(bounds).every(b=>b[0]>=0&&b[1]>=0&&b[2]<=v.width+1&&b[3]<=v.height+1));
 const cdp=await ctx.newCDPSession(p), pt=(id,x,y)=>({id,x,y,radiusX:2,radiusY:2,force:1});
 const dispatch=(type,...ps)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:ps});
 const j0=pt(1,j.x+j.width*.81,j.y+j.height*.50), a=pt(2,r.x+r.width*.50,r.y+r.height*.50);
 const w=(predicate,t=8500)=>p.waitForFunction(predicate,null,{timeout:t});
 await dispatch('touchStart',j0);
 await w(()=>window.__frontWorldAudit.read().joy[0]>.65);
 await dispatch('touchStart',j0,a);
 await w(()=>window.__frontWorldAudit.read().swing>=1);
 await p.waitForTimeout(160);
 const after=await get();assert(after.px>s.px+7&&after.holdAtk&&after.swing>s.swing&&after.camera);
 await dispatch('touchEnd',a);
 await w(()=>{const a=window.__frontWorldAudit.read();return !a.holdAtk&&a.joy[0]>.65});
 await p.waitForTimeout(140);assert((await get()).px>after.px+6);
 await dispatch('touchEnd',j0);await w(()=>window.__frontWorldAudit.read().joystick===null);
 assert.notEqual(s.mp,after.mp);
 assert(after.camera.left>=7.98&&after.camera.right<=1592.02&&after.camera.top>=7.98&&after.camera.bottom<=1192.02,JSON.stringify(after.camera));
 await p.evaluate(()=>window.__frontWorldAudit.fixturePlace(399,921));
 await w(()=>window.__frontWorldAudit.read().hint.includes('苔林'));
 await p.waitForTimeout(130);
 const atRoad=await get();
 await p.screenshot({path:path.join(out,'integrated-'+v.name+'-road.jpg'),type:'jpeg',quality:86});
 await dispatch('touchStart',j0);
 await w(()=>window.__frontWorldAudit.read().px>426);
 await dispatch('touchEnd',j0);
 await w(()=>Math.abs(window.__frontWorldAudit.read().vx)<.03);
 const bMap=await get();
 await el('#mapBtn').tap();
 await w(()=>window.__frontWorldAudit.read().mode==='chart');
 const m=await get();
 assert.equal(m.px,bMap.px);assert.equal(m.py,bMap.py);
 await p.keyboard.press('Escape');await w(()=>window.__frontWorldAudit.read().mode==='play');
 await p.evaluate(()=>window.__frontWorldAudit.fixturePlace(1110.2,336.52));
 await w(()=>window.__frontWorldAudit.read().hint.includes('进入才开战'));
 await p.waitForTimeout(440);
 await p.screenshot({path:path.join(out,'integrated-'+v.name+'-gate.jpg'),type:'jpeg',quality:86});
 const gate=await get();
 assert(!gate.inside&&!gate.boss);
 // Camera correction is visual only. Real runtime movement through mouth, no press of E.
 const testKeys=['KeyD','KeyS'];await p.keyboard.down(testKeys[0]);await p.keyboard.down(testKeys[1]);
 await p.waitForTimeout(330);await p.keyboard.up(testKeys[1]);
 await w(()=>window.__frontWorldAudit.read().inside);
 const inside=await get();
 assert(inside.boss&&inside.px>=1170,'boss does not activate across true gate');
 await p.keyboard.up(testKeys[0]);
 await p.keyboard.down('KeyA');
 await w(()=>!window.__frontWorldAudit.read().inside);
 await p.keyboard.up('KeyA');
 const outside=await get();
 assert(!outside.boss&&outside.px<1170);
 assert(!errors.length,errors.join(';'));assert(!network.length,network.join(';'));
 report.checks.push({viewport:[v.width,v.height],phoneEmulationOnly:true,coldTitleMs,sceneBuildMs,actualRuntime:true,uiSafeBounds:true,camera8WorldUnitOverscan:true,
   simultaneousTouchAndAttack:true,touchAttackMovedPx:Math.round(100*(after.px-s.px))/100,
   releaseSecondWhileFirstMoves:true,mapTracksPlayer:true,chartDidNotWarp:true,roadWalkX:[atRoad.px,bMap.px],
   gateWalkX:[gate.px,inside.px,outside.px],hint:[atRoad.hint,gate.hint],
   requiresNoAttackAtGate:true,bossActiveOnlyInside:true,errors,network});
 }finally{await ctx.close()}
 }
 fs.writeFileSync(path.join(out,'probe-integration.json'),JSON.stringify(report,null,2)+'\n');
 await browser.close();console.log('M2_FRONT_REAL_PASS',JSON.stringify(report));
})().catch(e=>{console.error(e);process.exit(1)});
