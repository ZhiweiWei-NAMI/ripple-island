/*
  npm install --no-save playwright && npx playwright install chromium
  node tools/rig/verify_preview.cjs [demo.html] [report.json]
  Optional: CHROMIUM_EXE=/path/to/chromium, CHROMIUM_ARGS_JSON='["--no-sandbox"]'
*/
const { chromium }=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const url=pathToFileURL(path.resolve(process.argv[2]||'qa/rig/hero-rig-demo.html')).href;
const out=process.argv[3];
const report={status:'PASS',browser:'Chromium',scenarios:[],httpRequests:[],pageErrors:[]};
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXE,args:JSON.parse(process.env.CHROMIUM_ARGS_JSON||'[]')});
 try {
  for(const mobile of [false,true]){
   const viewport=mobile?{width:390,height:844}:{width:1280,height:800};
   const context=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,offline:true});
   try{
    const p=await context.newPage(),get=()=>p.evaluate(()=>window.rippleRig.state());
    p.on('request',r=>{/^https?:/.test(r.url())&&report.httpRequests.push(r.url());});
    p.on('pageerror',e=>report.pageErrors.push(e.message));
    await p.goto(url);
    await p.waitForFunction(()=>window.rippleRig.state().ready);
    const click=id=>mobile?p.locator(id).tap():p.locator(id).click();
    assert.equal((await get()).frame,0);
    await click('#next');assert.equal((await get()).frame,1);
    await click('#prev');assert.equal((await get()).frame,0);
    await p.locator('#slider').evaluate(el=>{el.value=14;el.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.equal((await get()).frame,14);
    assert.match(await p.locator('#readout').textContent(),/F14.*1\.4s/);
    const angles=[];
    for(let i=0;i<8;i++){
      await click('#dir-'+i);const st=await get();
      assert.equal(st.mode,'direction');assert.equal(st.dir,i);
      const b=p.locator('#dir-'+i);
      assert.equal(await b.getAttribute('aria-pressed'),'true');
      angles.push(await p.locator('#yawReadout').textContent());
    }
    assert.equal(new Set(angles).size,8);
    await click('#pivots');assert.equal((await get()).pivots,true);
    await p.evaluate(()=>window.rippleRig.jump(29));
    await click('#play');
    await p.waitForFunction(()=>window.rippleRig.state().frame!==29);
    const during=await get();assert(during.frame<29&&during.playing);
    await click('#play');const stop=await get();await p.waitForTimeout(230);
    assert.equal((await get()).frame,stop.frame);assert.equal((await get()).playing,false);
    await click('#clip-arena');assert.equal((await get()).clip,'arena');
    await p.evaluate(()=>window.rippleRig.jump(22));
    assert.match(await p.locator('#debugMode').textContent(),/向左反冲/);
    await click('#next');assert.equal((await get()).frame,23);
    await click('#clip-turn');assert.equal((await get()).clip,'turn');
    const turnStop=await get();
    if(!mobile){await p.locator('body').click({position:{x:6,y:6}});await p.keyboard.press('ArrowRight');assert.equal((await get()).frame,(turnStop.frame+1)%30);}
    if(process.env.RIG_PREVIEW_SCREENSHOT&&mobile){
      await p.evaluate(()=>window.rippleRig.jump(14));
      await p.screenshot({path:process.env.RIG_PREVIEW_SCREENSHOT,fullPage:true});
    }
    report.scenarios.push({mode:mobile?'emulated phone, touch controls':'desktop, keyboard and pointer',viewport,
       exactLocalFile:true,offline:true,frameStep:true,scrubTo14:true,loopWrapped29To0:true,pause:true,arenaClip:true,eightDirections:true,anchors:true});
   }finally{await context.close();}
  }
 }finally{await browser.close();}
 assert.deepEqual(report.httpRequests,[]);assert.deepEqual(report.pageErrors,[]);
 const json=JSON.stringify(report,null,2)+'\n';
 if(out)fs.writeFileSync(out,json);
 console.log(json);
})().catch(e=>{console.error(e);process.exitCode=1;});
