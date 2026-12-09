const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
(async () => {
  const args = []; let extra = {};
  if (process.env.RIPPLE_SPARTICUZ_MODULE) {
    const {default: chromiumLocal} = await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
    extra = {executablePath: await chromiumLocal.executablePath(), args: chromiumLocal.args};
  } else if (process.env.RIPPLE_CHROMIUM) extra.executablePath=process.env.RIPPLE_CHROMIUM;
  const out = path.join(__dirname,'../../../qa/rig/moon-bell');
  const browser = await chromium.launch({args,headless:true,...extra});
  const p = await browser.newPage({viewport:{width: 960,height: 760},deviceScaleFactor:1});
  const out2 = [];
  const errors = [], network = [];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',e=>{if(/^https?:/.test(e.url()))network.push(e.url())});
  await p.context().setOffline(true);
  await p.goto(pathToFileURL(path.join(out,'preview.html')).href);
  const names=await p.locator('#actors button').allTextContents();
  assert(names.length >= (process.argv.includes('--two')?2:6));
  const state=()=>p.evaluate(()=>window.rippleRigPreview());
  for (const animal of names) {
    await p.getByRole('button',{name:animal,exact:true}).click();
    await p.waitForFunction(()=>window.rippleRigPreview().ready);
    await p.getByRole('button',{name:'受击',exact:true}).click();
    await p.getByRole('button',{name:'下一帧',exact:true}).click();
    const h = await state();
    assert(h.ready && h.clip==='hit' && h.frames>5 && h.dir==='S',JSON.stringify(h));
    const a=await p.locator('#stage').evaluate(el=>el.toDataURL());
    await p.getByRole('button',{name:'下一帧',exact:true}).click();
    await p.waitForTimeout(90);
    const b=await p.locator('#stage').evaluate(el=>el.toDataURL());
    assert.notEqual(a,b,animal+' renders same Canvas over animation frames');
    await p.getByRole('button',{name:'NW',exact:true}).click();
    const turn=await state();
    assert(turn.clip==='idle' && turn.dir==='NW' && turn.frames===1,JSON.stringify(turn));
    await p.getByRole('button',{name:'SE',exact:true}).click();
    await p.getByRole('button',{name:'出击',exact:true}).click();
    assert((await state()).frames>=4);
    out2.push({id:h.actor,anatomicalMotionPixels:true,frontHitFrames:h.frames,northWest:true,SEAttackFrames:(await state()).frames});
  }
  await p.getByRole('button',{name:'潮壳王·拍浪蟹',exact:true}).click();
  await p.getByRole('button',{name:'露弱点',exact:true}).click();
  const f=await state();assert(f.frames>8);
  if (!process.argv.includes('--two')) {
    await p.getByRole('button',{name:'紫钟守卫·大音钟',exact:true}).click();
    await p.getByRole('button',{name:'露弱点',exact:true}).click();
    await p.getByRole('button',{name:'下一帧'}).click();
    await p.locator('#scrub').evaluate((e)=>{e.value=6;e.dispatchEvent(new Event('input',{bubbles:true}))});
    await p.screenshot({path:path.join(out,'preview-open.jpg'),type:'jpeg',quality:88});
  }
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  const result={tested:out2,stage:'actual offline Chromium file://',pageErrors:errors,externalRequests:network};
  fs.writeFileSync(path.join(out,process.argv.includes('--two')?'verify-preview-first-two.json':'verify-preview.json'),JSON.stringify(result,null,2)+'\n');
  console.log('PREVIEW_PASS',JSON.stringify(result));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
