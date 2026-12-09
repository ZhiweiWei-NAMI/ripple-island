'use strict';
const pw=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
(async()=>{
 const r=path.resolve(process.argv[2]||'.');
 const q=path.join(r,'qa/animation');
 let args={headless:true,args:['--no-sandbox']};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const {default:ch}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);args={...args,executablePath:await ch.executablePath(),args:ch.args};}
 else if(process.env.RIPPLE_CHROMIUM)args.executablePath=process.env.RIPPLE_CHROMIUM;
 const browser=await pw.chromium.launch(args);
 const c=await browser.newContext({offline:true,isMobile:true,hasTouch:true,viewport:{width:932,height:430},deviceScaleFactor:1});
 const p=await c.newPage(),errors=[],http=[];
 p.on('pageerror',x=>errors.push(x.message));p.on('request',x=>{if(/^https?:/.test(x.url()))http.push(x.url())});
 try{
  await p.goto(pathToFileURL(path.join(q,'m2-animation-lab.html')).href);
  await p.waitForFunction(()=>window.rippleLab?.().loaded);
  const box=await p.locator('#seek').boundingBox();assert(box&&box.y+box.height<=430,'timeline visible in mobile landscape');
  await p.locator('#play').tap();const tap=s=>p.locator('#'+s).tap();
  const read=()=>p.evaluate(()=>window.rippleLab());
  const seek=async n=>p.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input',{bubbles:true}));},n);
  const image=()=>p.evaluate(()=>document.getElementById('stage').toDataURL());
  const sel=async(s,v)=>p.locator('#'+s).selectOption(v);
  const replayClips=[['hero','turn'],['hero','arena'],['ake','stitch'],['moss-king','combat-reference']];
  const report={testedMobileViewport:[932,430],offlineFileUrl:true,reviewSamples:{},orientationSequences:{},live:{},replay:{},world:{},http,errors};
  for(const [id,k] of replayClips){
   await sel('actor',id);await sel('clip',k);await seek(0);
   const drawn=new Set();
   for(let i=0;i<30;i++){
    const st=await read();const g=st.roles[0];
    assert.equal(st.frameI,i);assert.equal(g.id,id);assert.equal(g.frame,i);assert.equal(g.clip,k);assert.equal(g.drew,true);assert.equal(g.mirrored,false);
    drawn.add(createHash('sha256').update(await image()).digest('hex'));
    if(i<29)await tap('next');
   }
   assert.equal(drawn.size,30);
   report.reviewSamples[id+'/'+k]={frames:30,frameChangeCount:drawn.size,groundPinnedCamera:true};
  }
  for(const id of ['hero','ake','moss-hopper','moss-roller','moss-king']){
   await sel('actor',id);await sel('clip','directions');const distinct=new Set(),poses=[];
   for(let dir=0;dir<8;dir++){
    await seek(dir);const st=await read();const g=st.roles[0];
    assert.equal(g.drew,true);poses.push(g.ground.join(','));
    distinct.add(await image());
   }
   assert.equal(distinct.size,8);assert.equal(new Set(poses).size,1);
   report.orientationSequences[id]=distinct.size;
  }
  await tap('live');await sel('face','S');await sel('clip','tell');await seek(49);
  let v=await read();assert.equal(v.roles.length,5);
  assert.equal(v.roles.find(x=>x.id==='moss-hopper').status,'motion');
  assert.equal(v.roles.find(x=>x.id==='hero').status,'facing-only');
  await sel('face','NW');v=await read();assert.equal(v.roles.find(x=>x.id==='moss-hopper').status,'facing-only');
  report.live={roles:5,availableHeadingMotion:true,missingHeadingFacingOnly:true};
  await tap('replay');await seek(120);v=await read();assert(v.replayHash&&v.mode==='replay'&&v.roles.length===2);
  report.replay={hash:v.replayHash,selectedRecord:v.frameI,fromBrowserInputTrace:true};
  await tap('world');await seek(102);v=await read();assert.equal(v.roles.length,5);const a=await image();await seek(115);assert.notEqual(await image(),a);
  report.world={layoutSha256:v.worldHash,phaseChangeVisible:true};
  await p.screenshot({path:path.join(q,'m2-lab-world.png')});
  await tap('review');await sel('actor','ake');await sel('clip','stitch');await seek(14);
  await p.screenshot({path:path.join(q,'m2-lab-review.png')});
  assert.deepEqual(errors,[]);assert.deepEqual(http,[]);
  fs.writeFileSync(path.join(q,'browser-check.json'),JSON.stringify(report,null,2)+'\n');
  console.log(report);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
