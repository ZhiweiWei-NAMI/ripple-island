const fs=require('node:fs'),{ chromium }=require('playwright'),assert=require('node:assert/strict');
const path=require('node:path'),{pathToFileURL}=require('node:url');
(async()=>{
 const firstArg=process.argv[2];
 assert(firstArg,'usage: node tools/front/probe_preview.cjs build/m2-front-harness.html');
 let browserOpts={};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const d=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;browserOpts={executablePath:await d.executablePath(),args:d.args};}
 else if(process.env.RIPPLE_CHROMIUM)browserOpts.executablePath=process.env.RIPPLE_CHROMIUM;
 const browser=await chromium.launch({headless:true,...browserOpts});
 const test=[{width:844,height:390,mode:'landscape'},{width:390,height:844,mode:'portrait'}],report={mode:'input-preserving M2 frontend harness, not gameplay integration',checks:[]};
 const out=path.join(__dirname,'../../qa/front/fixture');
 fs.mkdirSync(out,{recursive:true});
 for(const v of test){
   const ctx=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:2,isMobile:true,hasTouch:true});
   await ctx.setOffline(true);
   try{
     const p=await ctx.newPage();
     let exceptions=[],requests=[];
     p.on('pageerror', e=>exceptions.push(e.message));p.on('request',e=>{if(/^https?:/.test(e.url()))requests.push(e.url())});
     await p.goto(pathToFileURL(path.resolve(firstArg)).href);
     await p.getByRole('button',{name:'踏上晨苔岛'}).tap();
     await p.waitForFunction(()=>window.__m2FrontQA.state().world.mode==='play');
     const get=()=>p.evaluate(()=>window.__m2FrontQA.state());
     const one=await get();
     assert.equal(one.label,'码头营地');
     const joy=await p.locator('#joy').boundingBox(),atk=await p.locator('#atk').boundingBox();
     const uiRect=await p.evaluate(()=>Object.fromEntries(['vitals','actions','roomTag','topRight','joy','atk','roll','use','guard'].map(k=>{const {x,y,width,height}=document.getElementById(k).getBoundingClientRect();return [k,{x,y,width,height}]})));
     const within=Object.values(uiRect).every(r=>r.x>=0&&r.y>=0&&r.x+r.width<=v.width+1&&r.y+r.height<=v.height+1);
     assert(within,JSON.stringify(uiRect));
     const patch=uiRect.atk;
     assert(patch.width>=50&&patch.height>=50);
     const fa=await ctx.newCDPSession(p);let a=null,b=null;
     const data=(id,x,y)=>({id,x,y,radiusX:2,radiusY:2,force:1});
     const t=async(type,lift)=>{await fa.send('Input.dispatchTouchEvent',{type,touchPoints:lift?[lift]:[a,b].filter(Boolean)})};
     a=data(11,joy.x+joy.width*.75,joy.y+joy.height*.5); await t('touchStart');
     await p.waitForFunction(()=>window.__m2FrontQA.state().joy[1]>.29);
     b=data(22,atk.x+atk.width*.5,atk.y+atk.height*.5);await t('touchStart');
     await p.waitForFunction(()=>window.__m2FrontQA.state().swing>=1);
     await p.waitForTimeout(140);
     const two=await get();
     assert(two.world.x>one.world.x+4 && two.joy[1]>.29 && two.swing>one.swing && two.holdAtk,JSON.stringify({one:one.swing,two:two.swing,joy:two.joy}));
     await t('touchEnd',b);b=null; await p.waitForFunction(()=>!window.__m2FrontQA.state().holdAtk);
     await p.waitForTimeout(180);
     const stay=await get();
     assert(stay.world.x>two.world.x+7 && stay.joy[1]>.29,JSON.stringify(stay.world));
     await t('touchEnd',a);a=null;await p.waitForTimeout(105);
     assert.equal((await get()).joy[0],null);
     const relativePos=await get();assert(relativePos.cam.left<relativePos.world.x&&relativePos.cam.right>relativePos.world.x);
     assert.notEqual(two.mapHash,one.mapHash);
     await p.evaluate(()=>window.__m2FrontQA.place(398,921));
     await p.waitForFunction(()=>window.__m2FrontQA.state().hint.includes('苔林'));
     await p.screenshot({path:path.join(out,v.mode+'-road.jpg'),type:'jpeg',quality:86});
     const road=await get();
     a=data(11,joy.x+joy.width*.88,joy.y+joy.height*.5);await t('touchStart');
     await p.waitForFunction(()=>window.__m2FrontQA.state().world.x>417);
     await t('touchEnd',a);a=null;
     assert((await get()).world.x>417);
     const pre=await get();
     await p.locator('#mapBtn').tap();
     await p.waitForFunction(()=>window.__m2FrontQA.state().world.mode==='chart');
     const map=await get();
     assert.equal(map.world.x,pre.world.x);assert.equal(map.world.y,pre.world.y);
     const buttons=await p.locator('#sheet button').allTextContents();
     assert(buttons.every(e=>!e.includes('苔冠斗场')&&!e.includes('苔林广场')),buttons.join(','));
     // Configured portal/flag only for clipping/fixture visual check. Not an integrated boss claim.
     await p.keyboard.press('Escape');
     await p.waitForFunction(()=>window.__m2FrontQA.state().world.mode==='play');
     await p.evaluate(()=>{window.__m2FrontQA.place(1110.2,336.52);window.__m2FrontQA.resetView();window.__m2FrontQA.range(true)});
     await p.waitForFunction(()=>window.__m2FrontQA.state().hint.includes('进入才开战'));
     await p.waitForTimeout(90);
     const hall=await get();
     const pixel=await p.evaluate(()=>{
       const a=document.querySelector('#game'),q=a.getContext('2d'),b=window.__m2FrontQA.state();
       const r=a.width/b.cam.screenW;
       const sample=(x,y)=>Array.from(q.getImageData(Math.round((x*b.cam.scale+b.cam.sx)*r),Math.round((y*b.cam.scale+b.cam.sy)*r),1,1).data);
       return {inside:sample(1188,363),outside:sample(1158,363),corner:q.getImageData(0,0,1,1).data[3]};
     });
     assert(pixel.inside[0]-pixel.inside[2]>pixel.outside[0]-pixel.outside[2]+11,JSON.stringify(pixel));
     await p.screenshot({path:path.join(out,v.mode+'-gate.jpg'),type:'jpeg',quality:86});
     assert(!exceptions.length,exceptions.join(';'));assert(!requests.length,requests.join(';'));
     report.checks.push({viewport:[v.width,v.height],physicalSource:'Playwright Chromium mobile CDP genuine dual endpoints; not a phone',touchWalkDelta:Math.round((two.world.x-one.world.x)*100)/100,
       attackDuringMovement:true,nonClickRoadCrossing:true,originalTouchDOMSafeBounds:within,readOnlyChartNoTeleport:true,actualArenaPaintClip:true,liveMapMovement:true,cornerOpaque:pixel.corner===255,guide:[road.hint,hall.hint],pageErrors:exceptions,externalRequests:requests});
   }finally{await ctx.close()}
 }
 fs.writeFileSync(path.join(out,'probe-preview.json'),JSON.stringify(report,null,2)+'\n');
 await browser.close();console.log(JSON.stringify(report));
})().catch(e=>{console.error(e);process.exit(1)});
