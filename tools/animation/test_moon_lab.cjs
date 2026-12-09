'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
(async()=>{
 const root=path.resolve(process.argv[2]||'.'),q=path.join(root,'qa/animation/moon'),html=path.join(q,'moon-shell-animation-lab.html');
 let opt={headless:true,args:['--no-sandbox']};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const {default:c}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);opt={...opt,args:c.args,executablePath:await c.executablePath()};}
 else if(process.env.RIPPLE_CHROMIUM)opt.executablePath=process.env.RIPPLE_CHROMIUM;
 const b=await chromium.launch(opt),c=await b.newContext({offline:true,viewport:{width:932,height:430},isMobile:true,hasTouch:true});
 const page=await c.newPage(),errors=[],requests=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 try{
  await page.goto(pathToFileURL(html).href);await page.waitForFunction(()=>window.MoonLab?.().loaded);
  const lab=()=>page.evaluate(()=>window.MoonLab());const phases=[];
  for(const k of ['first-high','first-low','second-high','second-low']){
   await page.locator('#'+k).tap();const st=await lab();phases.push({tick:st.tick,phase:st.phase});}
  assert.deepEqual(phases.map(x=>x.phase),['high','low','high','low']);
  const view=await page.locator('#day').boundingBox();assert(view&&view.y+view.height<=430,'clock on mobile screen');
  const visited={};
  for(const id of ['dozy-frog','clam','shear','crabking']){
   await page.locator('#who').selectOption(id);await page.locator('#action').selectOption('idle');
   const dirs=['S','SE','E','NE','N','NW','W','SW'],seen=new Set();
   for(const d of dirs){
    await page.locator('#dir').selectOption(d);const st=await lab();
    assert.equal(st.sample[0].id,id);assert.equal(st.sample[0].direction,d);
    assert.deepEqual(st.sample[0].ground,[915,328]);
    // Mask out UI labels: hash only actor-bearing art pixels of the right-hand stage.
    seen.add(await page.evaluate(()=>{
      const a=document.getElementById('plate'),t=document.createElement('canvas');t.width=390;t.height=226;
      t.getContext('2d').drawImage(a,718,153,390,226,0,0,390,226);return t.toDataURL();
    }));
   }
   assert.equal(seen.size,8);
   await page.locator('#action').selectOption(id==='dozy-frog'?'story':'attack');
   await page.locator('#dir').selectOption('S');assert.equal((await lab()).sample[0].kind,'motion');
   await page.locator('#dir').selectOption('W');assert.equal((await lab()).sample[0].kind,'facing-only');
   visited[id]={trueFacings:seen.size,availableDirectionMotion:true,absentDirectionFallback:true};
  }
  const detail=await page.evaluate(()=>window.MoonLabProof());
  assert(detail.wetChangedPixels>500);
  assert(detail.forcedOverlapMaskStress.protectedPixels>1000);assert.equal(detail.forcedOverlapMaskStress.leaks,0);
  assert.equal(detail.worldMechanics.steps,detail.sampledFixedTicks);assert.equal(detail.worldMechanics.actions,0);
  assert.deepEqual(detail.worldMechanics.origin,detail.worldMechanics.end);
  assert(detail.worldMechanics.natural.every(x=>x.reason==='natural-clock'));
  assert.equal(detail.dryOverlayLeaks,0);assert.equal(detail.changedLegal,0);assert.equal(detail.blockedDry,0);
  assert.equal(detail.optionalHigh,false);assert.equal(detail.optionalLow,true);
  assert(detail.combatActive.inside>0);assert.equal(detail.combatActive.accepted,2);assert.equal(detail.combatActive.outside,0);
  assert.deepEqual(detail.combatAfterExit,{accepted:0,outside:0,inside:0});
  await page.locator('#who').selectOption('crabking');await page.locator('#dir').selectOption('SE');
  await page.locator('#first-high').tap();await page.locator('#fight').tap();await page.screenshot({path:path.join(q,'lab-high-tide.png')});
  await page.locator('#fight').tap();await page.locator('#first-low').tap();await page.locator('#who').selectOption('dozy-frog');
  await page.locator('#action').selectOption('story');await page.locator('#dir').selectOption('S');await page.screenshot({path:path.join(q,'lab-low-tide.png')});
  assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
  const proof={offlineFileUrl:true,viewport:[932,430],phases,visited,detail,requests,errors};
  fs.writeFileSync(path.join(q,'browser-check.json'),JSON.stringify(proof,null,2)+'\n');console.log(JSON.stringify(proof,null,2));
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
