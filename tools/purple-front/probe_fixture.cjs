/* Run only in the assigned serial Chrome slot. Fixture only, never release evidence. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const html=path.resolve(process.argv[2]||'build/purple-front-harness.html');
 const src=fs.readFileSync(html),hash=crypto.createHash('sha256').update(src).digest('hex');
 assert(src.includes('FRONT QA · PRIVATE FIXTURE')&&src.includes('window.__purpleFrontFixture'));
 const flags=[];
 let executablePath=process.env.RIPPLE_CHROMIUM;
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
  const c=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;
  executablePath=await c.executablePath();flags.push(...c.args);
 }
 if(process.env.RIPPLE_WILL_SOFTWARE==='1')flags.push('--disable-accelerated-2d-canvas');
 const b=await chromium.launch({headless:true,executablePath,args:flags}),rows=[];
 try{
  for(const [width,height] of [[844,390],[390,844]]){
   const ctx=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2,offline:true});
   try{
    const p=await ctx.newPage(),err=[],net=[];
    p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{if(/^https?:/i.test(r.url()))net.push(r.url());});
    await p.goto(pathToFileURL(html).href,{waitUntil:'domcontentloaded'});
    const w=(f,arg)=>p.waitForFunction(f,arg,{timeout:8000}),tap=async l=>{
     const v=await l.boundingBox();assert(v);await p.touchscreen.tap(v.x+v.width*.5,v.y+v.height*.5);
    };
    const read=()=>p.evaluate(()=>window.__purpleFrontFixture.read());
    const at=(...a)=>p.evaluate(a=>window.__purpleFrontFixture.at(...a),a);
    await tap(p.getByRole('button',{name:'进入前端试验'}));
    await w(()=>window.__purpleFrontFixture.read().s.mode==='play');
    assert.deepEqual(await p.locator('#actions button').evaluateAll(n=>n.map(b=>b.id).sort()),['atk','guard','roll','use']);
    const layout=await read();
    assert(Math.abs((layout.canvas[0]/layout.canvas[2])/(layout.canvas[1]/layout.canvas[3])-1)<.008);
    const cdp=await ctx.newCDPSession(p),t=(id,x,y)=>({id,x,y,force:1,radiusX:2,radiusY:2}),
      send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
    const vec=async (direction,also)=>{
     const j=await p.locator('#joy').boundingBox(),rr=await p.locator('#atk').boundingBox();
     const move=t(1,j.x+j.width*.5,j.y+j.height*(.5+direction*.36)),
       act=t(2,rr.x+rr.width*.5,rr.y+rr.height*.5);
     await send('touchStart',move);
     await w(()=>window.__purpleFrontFixture.read().joy);
     if(also){
      await send('touchStart',move,act);
      await w(()=>window.__purpleFrontFixture.read().holdAtk);
      await send('touchEnd',act);await w(()=>!window.__purpleFrontFixture.read().holdAtk&&window.__purpleFrontFixture.read().joy);
     }
     await w(dir=>{
      const a=window.__purpleFrontFixture.read();
      return a.s.surface===(dir<0?'interior':'outside')&&a.n===1;
     },direction);
     const moved=await read();
     assert(Math.abs(moved.recent.offset)<.8);
     assert.equal(Math.sign(moved.s.dirY),direction);
     await send('touchEnd',move);
     await w(()=>!window.__purpleFrontFixture.read().joy);
     return moved.recent;
    };
    await at('outside',1065,354);
    const go=await vec(-1,true);
    await at('interior',259,872);
    const back=await vec(1,false);
    await at('interior',439,337);
    await tap(p.locator('#use'));
    await w(()=>window.__purpleFrontFixture.read().label.includes('高音'));
    const before=await read();
    await tap(p.locator('#mapBtn'));
    await w(()=>window.__purpleFrontFixture.read().s.mode==='chart');
    const map=await read();
    assert.deepEqual([map.s.surface,map.s.x,map.s.y],[before.s.surface,before.s.x,before.s.y]);
    assert.deepEqual(await p.locator('#sheet button').allTextContents(),['收起示意']);
    assert.deepEqual(err,[]);assert.deepEqual(net,[]);
    rows.push({viewport:[width,height],go,back,layout:layout.canvas,actualSimultaneousInput:true,fixtureChimeText:true,noWarp:true,errors:err,net});
   }finally{await ctx.close();}
  }
  const report={scope:'PRIVATE frontend fixture; real touch but not integrated Purple gameplay',sourceSha256:hash,flags,rows};
  const out=path.join(__dirname,'../../qa/purple-front/fixture-touch.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
