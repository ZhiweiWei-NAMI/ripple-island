// Read-only instrumentation of the SHA under test, apart from validated staging saves.
// The published artifact is never changed.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),os=require('node:os');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const file=path.resolve(process.argv[2]),q=fs.readFileSync(file,'utf8'),sha256=crypto.createHash('sha256').update(q).digest('hex');
 const software=process.env.RIPPLE_WILL_SOFTWARE==='1',onlyCold=process.argv.includes('--cold-only');
 assert.equal(q.split('/* MOON_QA_HOOK */').length,2);
 const inj=`
 const cold={firstDrawAt:null,firstDrawMs:null,maxGap:0,lastDraw:null,draws:0},baseRender=render;
 render=function(){const a=performance.now();baseRender();if(!cold.draws++){cold.firstDrawAt=a;cold.firstDrawMs=performance.now()-a;}
 if(cold.lastDraw!==null)cold.maxGap=Math.max(cold.maxGap,a-cold.lastDraw);cold.lastDraw=a;};
 window.__moonReleaseFront={
   read:()=>{
    const s=state(),g=game.actors(),vr=front?.view?.(),b=cv.getBoundingClientRect(),u=D.querySelector('#menu .primary');
    const qq=u?.getBoundingClientRect(),titleHit=qq?.width&&D.elementFromPoint(qq.x+qq.width/2,qq.y+qq.height/2)===u;
    return {s,view:vr,drawErr,cold:{...cold},p:g.player,acts:g.actionCount,context:g.context,notice:g.notice,
      tideTag:$('tideTag').textContent,msg:$('message').textContent,room:$('roomTag').textContent,
      joy:!!tid.get('move'),attack:tid.has('attack'),canvas:{w:cv.width,h:cv.height,cw:b.width,ch:b.height},
      titleHit:!!titleHit,paint:performance.getEntriesByType('paint').map(x=>[x.name,x.startTime])};
   },
   loadStage:(x,y,phase,remain)=>{
     const raw={...game.serialize(),x,y,tidePhase:phase,tideRemaining:remain??25,tideEgress:false};
     const cf=game.parse(raw);if(!cf||Math.hypot(cf.x-x,cf.y-y)>1e-6)throw Error('QA staging save fails public parse: '+JSON.stringify(cf));
     clearInput();begin(cf);
   }
 };
 `;
 const local=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'moon-realfront-')),'test.html');
 fs.writeFileSync(local,q.replace('/* MOON_QA_HOOK */',inj));
 let xopt={args:[]};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
  const d=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;
  xopt={executablePath:await d.executablePath(),args:d.args};
 }else if(process.env.RIPPLE_CHROMIUM)xopt.executablePath=process.env.RIPPLE_CHROMIUM;
 if(software)xopt.args=[...xopt.args,'--disable-accelerated-2d-canvas'];
 const b=await chromium.launch({headless:true,...xopt}),out=path.join(__dirname,'../../qa/moon-front');
 try {
  const report={scope:onlyCold?'cold startup & actual touch only':'integrated Moon front and actual input',sourceSha256:sha256,
   software,graphicsFlags:xopt.args.filter(v=>v.includes('angle')||v.includes('2d-canvas')),tests:[]};
  for(const [width,height] of (onlyCold?[[844,390]]:[[844,390],[390,844]])){
   const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,offline:true});
   try {
    const p=await ctx.newPage(),err=[],renderErrors=[],net=[];
    p.on('pageerror',e=>err.push(e.message));p.on('console',x=>{if(x.type()==='error'&&/moon scene failed/i.test(x.text()))renderErrors.push(x.text())});
    p.on('request',r=>{if(/^https?:/i.test(r.url()))net.push(r.url())});
    const t0=performance.now();
    await p.goto(pathToFileURL(local).href,{waitUntil:'domcontentloaded',timeout:20000});
    const domReady=Math.round(performance.now()-t0);
    const s=()=>p.evaluate(()=>window.__moonReleaseFront.read());
    const w=(fn,timeout=7700)=>p.waitForFunction(fn,null,{timeout});
    const start=await p.getByRole('button',{name:'踏上月贝岛（本地）'}).boundingBox({timeout:15000});
    assert(start);const first=await s();
    const el=performance.now();
    await p.touchscreen.tap(start.x+start.width/2,start.y+start.height/2);
    await w(()=>window.__moonReleaseFront.read().s.mode==='play');
    const open=await s();
    assert(open.view&&open.s.region==='market'&&!open.drawErr,JSON.stringify(open.s));
    const entryMs=Math.round(performance.now()-el);
    if(onlyCold){
     report.tests.push({viewport:[width,height],domReady,entryMs,first,after:open,pageErrors:err,renderErrors,network:net});continue;
    }
    const [dx,dy]=[open.canvas.w/open.canvas.cw,open.canvas.h/open.canvas.ch];
    assert(Math.abs(dx/dy-1)<.008,'the fixed backing viewport stretches aspect ratio: '+JSON.stringify(open.canvas));
    const names=await p.locator('#actions button').evaluateAll(xs=>xs.map(x=>x.id).sort());
    assert.deepEqual(names,['atk','guard','roll','use']);
    const boxes=await p.evaluate(()=>Object.fromEntries(['joy','actions','topRight','mapBtn','atk','use','vitals'].map(k=>{const a=document.getElementById(k).getBoundingClientRect();return[k,[a.left,a.top,a.right,a.bottom]]})));
    assert(Object.values(boxes).every(v=>v[0]>=0&&v[1]>=0&&v[2]<=width+1&&v[3]<=height+1),JSON.stringify(boxes));
    // Actual tide-board region at initial dock. Do not fake toggle or wait-at-clock with JS.
    const wc=await p.locator('#use').boundingBox();
    await p.touchscreen.tap(wc.x+wc.width*.5,wc.y+wc.height*.5);
    await w(()=>window.__moonReleaseFront.read().s.mode==='board');
    const board=await s();assert.equal(board.s.tide.phase,'high');
    const wt=await p.getByRole('button',{name:'候到低潮',exact:true}).boundingBox();
    await p.touchscreen.tap(wt.x+wt.width*.5,wt.y+wt.height*.5);
    await w(()=>{const r=window.__moonReleaseFront.read();return r.s.mode==='play'&&r.s.tide.phase==='low'&&/低潮/.test(r.tideTag)});
    const low=await s();assert.deepEqual([board.s.x,board.s.y],[low.s.x,low.s.y]);assert.equal(low.s.tide.usedWait,board.s.tide.usedWait+1);
    const j=await p.locator('#joy').boundingBox(),r=await p.locator('#atk').boundingBox(),cdp=await ctx.newCDPSession(p);
    const pt=(id,x,y)=>({id,x,y,radiusX:2,radiusY:2,force:1}), send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const L=pt(1,j.x+j.width*.82,j.y+j.height*.5),A=pt(2,r.x+r.width*.5,r.y+r.height*.5);
    await send('touchStart',L);await w(()=>window.__moonReleaseFront.read().joy);
    await send('touchStart',L,A);await w(()=>window.__moonReleaseFront.read().p.attack);
    await p.waitForTimeout(135);const live=await s();assert(live.s.x>low.s.x+6&&live.attack&&live.acts>low.acts);
    await send('touchEnd',A);await w(()=>!window.__moonReleaseFront.read().attack);
    await p.waitForTimeout(105);assert((await s()).s.x>live.s.x+5);
    await send('touchEnd',L);await w(()=>!window.__moonReleaseFront.read().joy);
    await p.waitForTimeout(90);const pre=await s();
    const m=await p.locator('#mapBtn').boundingBox();
    await p.touchscreen.tap(m.x+m.width*.5,m.y+m.height*.5);
    await w(()=>window.__moonReleaseFront.read().s.mode==='chart');
    const during=await s();assert.deepEqual([pre.s.x,pre.s.y],[during.s.x,during.s.y]);
    assert.deepEqual(await p.locator('#menu button').allTextContents(),['回到脚下']);
    await p.keyboard.press('Escape');await w(()=>window.__moonReleaseFront.read().s.mode==='play');
    const load=(x,y,phase,remain)=>p.evaluate(a=>window.__moonReleaseFront.loadStage(...a),[x,y,phase,remain]);
    await load(1188,555,'high');await w(()=>window.__moonReleaseFront.read().msg.includes('进门才开战'));
    const gate=await s();assert(!gate.s.bossActive);
    await p.screenshot({path:path.join(out,`final-${width}-gate.jpg`),quality:86,type:'jpeg'});
    await p.keyboard.down('d');await w(()=>window.__moonReleaseFront.read().s.bossActive);
    await p.keyboard.up('d');await p.keyboard.down('a');
    await w(()=>!window.__moonReleaseFront.read().s.bossActive&&window.__moonReleaseFront.read().s.x<1270);
    await p.keyboard.up('a');const exit=await s();
    assert(exit.s.hp===gate.s.hp);
    await load(942,1008,'high');await w(()=>window.__moonReleaseFront.read().msg.includes('涨潮'));
    const high=await s();
    await load(942,1008,'low');await w(()=>window.__moonReleaseFront.read().msg.includes('支路开放'));
    const lGuide=await s();
    await load(1074,1169,'low',.08);await w(()=>{
       const z=window.__moonReleaseFront.read();return z.s.tide.egress&&z.s.tide.phase==='high'&&z.tideTag.includes('沿岸撤出');
    });
    const egress=await s();assert.deepEqual([egress.s.x,egress.s.y],[1074,1169]);
    assert(!err.length&&!renderErrors.length&&!net.length,JSON.stringify({err,renderErrors,net}));
    report.tests.push({viewport:[width,height],domReady,entryMs,canvas:open.canvas,tideBoardWaitFromHighAtSameXY:true,
       actualTouchBothAndIndependentRelease:true,actionButtons:names,noMapWarp:true,gate:{entry:gate.msg,exitX:exit.s.x,hp:exit.s.hp},
       tideHints:[high.msg,lGuide.msg,egress.tideTag],egressRetainedPosition:true,tideBoardOwnedByGame:true,
       errors:err,renderErrors,network:net});
   }finally{await ctx.close()}
  }
  const name=onlyCold?(software?'actual-cold-software.json':'actual-cold-default.json'):(software?'actual-software-qa.json':'actual-default-qa.json');
  fs.writeFileSync(path.join(out,name),JSON.stringify(report,null,2)+'\n');
  console.log('MOON_RELEASE_FRONT_PASS',JSON.stringify(report));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
