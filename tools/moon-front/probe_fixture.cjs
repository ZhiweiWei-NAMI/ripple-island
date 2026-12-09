const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const file=path.resolve(process.argv[2]),sha256=crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
 const software=process.env.RIPPLE_WILL_SOFTWARE==='1';
 let xopt={args:[]};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
   const {default:d}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
   xopt={executablePath:await d.executablePath(),args:d.args};
 }else if(process.env.RIPPLE_CHROMIUM)xopt.executablePath=process.env.RIPPLE_CHROMIUM;
 if(software)xopt.args=[...xopt.args,'--disable-accelerated-2d-canvas'];
 const b=await chromium.launch({headless:true,...xopt});
 try{
 const qa=path.join(__dirname,'../../qa/moon-front'),out={kind:'isolated fixture, actual locked 6dd touch handlers; not world release',sha256,software,tests:[]};
 for(const [width,height] of [[844,390],[390,844]]){
  const c=await b.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,offline:true});
  try{
   const p=await c.newPage(),error=[],net=[];
   p.on('pageerror',e=>error.push(e.message));p.on('request',r=>{if(/^http/i.test(r.url()))net.push(r.url())});
   await p.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'});
   const q=await p.getByRole('button',{name:'进入月贝前端试验'}).boundingBox();
   assert(q);await p.touchscreen.tap(q.x+q.width/2,q.y+q.height/2);
   const state=()=>p.evaluate(()=>window.__moonFrontQA.read());
   const w=(f,t=6500)=>p.waitForFunction(f,null,{timeout:t});
   await w(()=>window.__moonFrontQA.read().stage==='play');
   const before=await state(),bb=await p.locator('#atk').boundingBox(),j=await p.locator('#joy').boundingBox();
   assert(before.status.includes('涨潮'));
   const rect=await p.evaluate(()=>Object.fromEntries(['joy','actions','topRight','atk','use','vitals'].map(k=>{
    const b=document.getElementById(k).getBoundingClientRect();return[k,[b.left,b.top,b.right,b.bottom]]
   })));
   assert(Object.values(rect).every(r=>r[0]>=0&&r[1]>=0&&r[2]<=width+1&&r[3]<=height+1));
   const cdp=await c.newCDPSession(p),touch=(i,x,y)=>({id:i,x,y,radiusX:2,radiusY:2,force:1});
   const t=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
   const left=touch(1,j.x+j.width*.86,j.y+j.height*.50),right=touch(2,bb.x+bb.width*.50,bb.y+bb.height*.50);
   await t('touchStart',left);await w(()=>window.__moonFrontQA.read().joy[1]>.65);
   await t('touchStart',left,right);await w(()=>window.__moonFrontQA.read().swing>0);
   await p.waitForTimeout(115);
   const active=await state();assert(active.state.x>before.state.x+7&&active.holdAtk);
   await t('touchEnd',right);await w(()=>!window.__moonFrontQA.read().holdAtk);
   await p.waitForTimeout(120);assert((await state()).state.x>active.state.x+6);
   await t('touchEnd',left);await w(()=>window.__moonFrontQA.read().joy[0]===null);
   await p.evaluate(()=>{window.__moonFrontQA.at(942,1008);window.__moonFrontQA.tide('high')});
   await w(()=>window.__moonFrontQA.read().hint.includes('旱路'));
   const a=await state();
   assert(a.hint.includes('涨潮'));await p.screenshot({path:path.join(qa,`fixture-${width}-high.jpg`),type:'jpeg',quality:88});
   await p.keyboard.down('d');await p.keyboard.down('s');await p.waitForTimeout(560);await p.keyboard.up('d');await p.keyboard.up('s');
   const blocked=await state();
   await p.evaluate(()=>{window.__moonFrontQA.at(942,1008);window.__moonFrontQA.tide('low')});
   await w(()=>window.__moonFrontQA.read().hint.includes('支路开放'));
   const lo=await state();assert.deepEqual([a.state.x,a.state.y],[lo.state.x,lo.state.y]);assert.notEqual(a.map,lo.map);
   await p.screenshot({path:path.join(qa,`fixture-${width}-low.jpg`),type:'jpeg',quality:88});
   await p.keyboard.down('d');await p.keyboard.down('s');
   await w(()=>window.__moonFrontQA.read().state.y>=1045);
   await p.keyboard.up('d');await p.keyboard.up('s');
   const walk=await state();assert(walk.state.y>blocked.state.y+17,[walk.state.y,blocked.state.y].join(','));
   await p.evaluate(()=>window.__moonFrontQA.tide('high',true));
   assert((await state()).status.includes('沿岸撤出'));
   await p.evaluate(()=>{window.__moonFrontQA.at(394,1012);window.__moonFrontQA.tide('high')});
   await w(()=>window.__moonFrontQA.read().hint.includes('潮上堤'));
   const dry=await state();
   assert(dry.hint.includes('旱路'));
   await p.locator('#mapBtn').tap();await w(()=>window.__moonFrontQA.read().stage==='chart');
   const chart=await state();assert.equal(chart.state.x,dry.state.x);assert.equal(chart.state.y,dry.state.y);
   assert.equal((await p.locator('#sheet button').allTextContents()).length,1);
   assert(!error.length,error.join('|'));assert(!net.length,net.join('|'));
   out.tests.push({viewport:[width,height],concurrentTouchMovementAndAttack:true,releaseRightMovementContinues:true,originalButtonsInBounds:true,
      actualTouchWalkDelta:Math.round((active.state.x-before.state.x)*100)/100,
      highTideY:blocked.state.y,lowTideY:walk.state.y,lowTideMarkerChanged:true,highEgressText:true,
      highDryRouteText:dry.hint,chartNotTravel:true,error,net,scene:a.scene,syntheticFixture:a.syntheticFixture});
  }finally{await c.close()}
 }
 fs.writeFileSync(path.join(qa,software?'fixture-software-audit.json':'fixture-default-audit.json'),JSON.stringify(out,null,2)+'\n');
 console.log('MOON_FRONT_FIXTURE_PASS',JSON.stringify(out));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)});
