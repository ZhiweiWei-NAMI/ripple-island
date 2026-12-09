'use strict';
// Browser launch is intentionally opt-in; share the Dot's browser QA slot, never run in parallel with gameplay.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const crypto=require('node:crypto'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
(async()=>{
 const own=path.resolve(__dirname,'../../..'),q=path.join(own,'qa/animation/purple'),html=path.join(q,'purple-bell-animation-lab.html');
 const option={headless:true,args:['--no-sandbox']};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
   const {default:c}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
   Object.assign(option,{args:c.args,executablePath:await c.executablePath()});
 }else if(process.env.RIPPLE_CHROMIUM)option.executablePath=process.env.RIPPLE_CHROMIUM;
 const b=await chromium.launch(option);
 const cx=await b.newContext({offline:true,viewport:{width:932,height:430},isMobile:true,hasTouch:true});
 const page=await cx.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
 const result={fileOffline:true,htmlSha256:sha(fs.readFileSync(html)),viewport:[932,430],handsOn:false};
 try{
  await page.goto(pathToFileURL(html).href);
  await page.waitForFunction(()=>window.PurplePreview?.().loaded,{},{timeout:15000});
  const pv=()=>page.evaluate(()=>window.PurplePreview());
  const tap=async k=>page.locator('#'+k).tap({timeout:12000});
  await tap('pause');
  assert((await pv()).usesScenery);assert((await pv()).source.qaNotGame);
  assert(await page.locator('#bells').isDisabled());
  await page.screenshot({path:path.join(q,'lab-exterior.png')});
  await tap('gate');let P=await pv();assert.equal(P.surface,'purple-bell-interior');assert.equal(P.portal.residualPx,0);
  const portalIn={direction:P.portal.facing,foot:P.portal.targetScreen,residualPx:P.portal.residualPx};
  await tap('bells');
  assert.equal((await pv()).wallOpen,false);
  await tap('big');P=await pv();assert.deepEqual(Object.keys(P.chimes),['big-chime']);
  await tap('mid');P=await pv();assert(P.chimes['mid-chime']===0&&P.chimes['big-chime']>0);
  await tap('small');P=await pv();assert.deepEqual(Object.keys(P.chimes),['big-chime','mid-chime','small-chime']);
  assert.equal(P.wallOpen,false);assert.equal(P.wallPulse,null);
  await tap('nod');P=await pv();assert.equal(P.lastActor[0].id,'tone-deaf-bell');assert.equal(P.lastActor[0].kind,'motion');
  await page.screenshot({path:path.join(q,'lab-three-chimes.png')});
  await tap('latch');P=await pv();assert.equal(P.wallOpen,true);assert.equal(P.wallPulse,0);
  await tap('next');await tap('next');await tap('next');assert.equal((await pv()).wallPulse,null);
  await tap('hall');await tap('fight');P=await pv();assert(P.boss?.active);assert(P.fx.length>0);
  const epoch=P.boss.epoch;
  await page.screenshot({path:path.join(q,'lab-guarded-hall.png')});
  await tap('retreat');P=await pv();assert.equal(P.boss,null);assert.deepEqual(P.fx,[]);assert.equal(P.retired,epoch);
  await tap('fight');assert((await pv()).boss.epoch>epoch);await tap('retreat');
  await tap('actor');
  const byActor={};
  for(const k of ['tone-deaf-bell','bellbeast','bat','greatbell']){
    await page.locator('#who').selectOption(k);await page.locator('#act').selectOption('idle');
    const frames=[],directions=['S','SE','E','NE','N','NW','W','SW'];
    const m=new Set();
    for(const d of directions){
      await page.locator('#dir').selectOption(d);
      const x=(await pv()).lastActor[0];assert.equal(x.id,k);assert.equal(x.direction,d);
      m.add(await page.evaluate(()=>{
        const cv=document.getElementById('stage'),c=document.createElement('canvas');c.width=438;c.height=320;
        c.getContext('2d').drawImage(cv,341,7,438,320,0,0,438,320);return c.toDataURL();
      }));
      frames.push(x.ground.join(','));
    }
    assert.equal(m.size,8);assert.equal(new Set(frames).size,1);
    await page.locator('#act').selectOption(k==='tone-deaf-bell'?'story':'attack');
    await page.locator('#dir').selectOption('S');const first=(await pv()).lastActor[0];assert.equal(first.kind,'motion');
    await tap('next');const second=(await pv()).lastActor[0];
    assert.notEqual(first.frame,second.frame);
    await page.locator('#dir').selectOption('W');assert.equal((await pv()).lastActor[0].kind,'legacy-required');
    byActor[k]={realFacingImages:m.size,sameFoot:true,availableActionAdvances:true,absentActionExplicit:true};
  }
  await tap('gate');P=await pv();assert.equal(P.surface,'purple-bell-outside');assert(P.portal.residualPx<1e-8);
  const portalOut={direction:P.portal.facing,foot:P.portal.targetScreen,residualPx:P.portal.residualPx};
  assert.deepEqual([portalIn.direction,portalOut.direction],[[0,-1],[0,1]]);
  const bounds=await page.locator('#context').boundingBox();assert(bounds.y+bounds.height<=430,'controls fit tested view');
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  Object.assign(result,{verdict:'PASS',sourceScope:'Synthetic preview UI with file-only input; not real game or physical handset',
    nonNetworkRequests:0,requests,errors,portalIn,portalOut,actor:byActor,wallFrameOnlyFromFixtureFlag:true,bossRetiredThenNewEpoch:true});
  fs.writeFileSync(path.join(q,'browser-check.json'),JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result,null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
