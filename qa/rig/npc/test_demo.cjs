/* From repo root: node qa/rig/npc/test_demo.cjs [path to demo]. Browser stays offline. */
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
(async()=>{
  let opt={headless:true};
  if(process.env.RIPPLE_SPARTICUZ_MODULE){
    const {default:m}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
    opt={...opt,args:m.args,executablePath:await m.executablePath()};
  }
  const file=pathToFileURL(path.resolve(process.argv[2]||'qa/rig/npc/npc-rig-demo.html')).href;
  const b=await chromium.launch(opt);
  try{
    const c=await b.newContext({offline:true,viewport:{width:390,height:780},deviceScaleFactor:2,hasTouch:true,isMobile:true});
    const p=await c.newPage(),errors=[],net=[];
    p.on('pageerror',e=>errors.push(String(e)));p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url());});
    await p.goto(file);
    await p.locator('#toggle').tap();
    assert.equal(await p.locator('#toggle').getAttribute('aria-pressed'),'false');
    const results=[];
    const ids=await p.locator('#actor option').evaluateAll(opts=>opts.map(o=>o.value));
    for(const id of ids){
      await p.locator('#actor').selectOption(id);
      const digests={};
      for(const [clip,n] of [['facing',8],['idle',12],['story',20]]){
        await p.locator('#clip').selectOption(clip);
        assert.equal(Number(await p.locator('#frame').getAttribute('max')),n-1);
        const out=[];
        for(const step of [0,1,Math.floor(n/2),n-2]){
          await p.locator('#frame').evaluate((el,k)=>{el.value=String(k);el.dispatchEvent(new Event('input'));},step);
          await p.waitForFunction(k=>document.getElementById('scene').dataset.frame===String(k),step);
          out.push(await p.locator('#scene').evaluate(el=>el.toDataURL()));
        }
        assert.ok(new Set(out).size>=(clip==='facing'?4:3),id+':'+clip);
        digests[clip]=out.length;
      }
      await p.locator('#anchors').click();
      assert.equal(await p.locator('#anchors').getAttribute('aria-pressed'),'true');
      await p.locator('#anchors').click();
      results.push({id,poseChecks:digests});
    }
    await p.locator('#frame').evaluate(el=>{el.value=el.max;el.dispatchEvent(new Event('input'));});
    await p.locator('#next').tap();
    assert.equal(await p.locator('#scene').getAttribute('data-frame'),'0');
    assert.deepEqual(errors,[]);
    assert.deepEqual(net,[]);
    console.log(JSON.stringify({passed:results,requests:net,errors},null,2));
    if(process.env.RIPPLE_QA_SHOT)await p.screenshot({path:process.env.RIPPLE_QA_SHOT});
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
