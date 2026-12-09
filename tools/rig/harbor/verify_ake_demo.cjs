const { chromium }=require('playwright'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const root=path.resolve(process.argv[2]||'.');
  let options={headless:true,args:['--no-sandbox']};
  if(process.env.RIPPLE_SPARTICUZ_MODULE){
    const {default:c}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
    options={...options,executablePath:await c.executablePath(),args:c.args};
  } else if(process.env.RIPPLE_CHROMIUM) options.executablePath=process.env.RIPPLE_CHROMIUM;
  const browser=await chromium.launch(options),ctx=await browser.newContext({offline:true,hasTouch:true,isMobile:true, viewport:{width:844,height:460}});
  const page=await ctx.newPage();const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message)); page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
  try{
    await page.goto(pathToFileURL(path.join(root,'qa/rig/harbor/ake-offline-demo.html')).href);
    const canvas=()=>page.evaluate(()=>document.querySelector('canvas').toDataURL());
    await page.waitForFunction(()=>document.getElementById('info').value.includes('缝补'));
    await page.locator('#play').tap();
    const scr=page.locator('#seek');
    const seek=async x=>scr.evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input',{bubbles:true}));},x);
    await seek(0);const f0=await canvas();
    for(let n=1;n<30;n++){await page.locator('#next').tap();assert.match(await page.locator('#info').textContent(),new RegExp('F'+String(n).padStart(2,'0')))}
    await page.locator('#next').tap();assert.match(await page.locator('#info').textContent(),/F00/);
    assert.equal(await canvas(),f0);
    await seek(14);assert.match(await page.locator('#info').textContent(),/1400 毫秒/);
    assert.notEqual(await canvas(),f0);
    const facings=new Set();
    for(let i=0;i<8;i++){await page.locator('#dir'+i).tap();facings.add(await canvas());}
    assert.equal(facings.size,8);
    await page.locator('#idle').tap();await page.locator('#play').tap();
    await seek(0);const idle0=await canvas();await seek(11);assert.notEqual(await canvas(),idle0);
    await page.locator('#pins').tap();assert.equal(await page.locator('#pins').getAttribute('aria-pressed'),'true');
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    const proof={fileUrlOffline:true,touchSingleStep30Frames:true,loopBoundary:true,
                 eightDistinctCanvasFacings:facings.size,idleMotion:true,anchorOverlay:true,httpRequests:requests,pageErrors:errors};
    fs.writeFileSync(path.join(root,'qa/rig/harbor/browser-check.json'),JSON.stringify(proof,null,2)+'\n');
    console.log(proof);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
