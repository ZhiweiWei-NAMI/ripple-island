// Chromium verifies the real UI without serving a website or allowing network.
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const { chromium }=require('playwright');
(async()=>{
  const pth=process.env.RIPPLE_SPARTICUZ_MODULE;
  const m=pth?(await import(pathToFileURL(pth).href)).default:null;
  const browser=await chromium.launch(m?{executablePath:await m.executablePath(),args:m.args,headless:true}:{headless:true});
  const p=await browser.newPage({viewport:{width:844,height:457},isMobile:true,hasTouch:true});
  const errors=[],net=[];p.on('pageerror',e=>errors.push(e.message));p.on('request',q=>{if(/^https?:/.test(q.url()))net.push(q.url());});
  await p.context().setOffline(true);
  await p.goto(pathToFileURL(path.resolve(process.argv[2])).href);
  const cn=p.locator('#stage');
  const wait=(condition)=>p.waitForFunction(condition);
  await wait(()=>document.querySelector('#stage').dataset.ready==='true');
  const hash=()=>cn.evaluate(c=>c.toDataURL());
  const seq=await p.evaluate(()=>Array.from(document.querySelector('#actor').options).map(o=>o.value));
  for(const actor of seq){
    await p.locator('#actor').selectOption(actor);await wait(()=>document.querySelector('#stage').dataset.ready==='true');
    const dirs=[];
    for(const x of ['S','SE','E','NE','N','NW','W','SW']){
      await p.locator('#dir-'+x).click();
      await p.waitForFunction(x=>document.querySelector('#dir-'+x).getAttribute('aria-pressed')==='true',x);
      dirs.push(await hash());
    }
    assert.equal(new Set(dirs).size,8,actor);
    for(const clip of actor==='moss-king'?['combat-reference','attack','hit']:actor==='moss-hopper'?['hop','attack','hit']:['roll','attack','hit']){
      await p.locator('#clip').selectOption(clip);await p.waitForFunction(clip=>document.querySelector('#stage').dataset.clip===clip&&document.querySelector('#stage').dataset.ready==='true',clip);await p.locator('#play').click();
      const n=clip==='combat-reference'?30:10;
      const frames=[];
      for(let i=0;i<n;i++){
        await p.locator('#scrub').evaluate((e,i)=>{e.value=i;e.dispatchEvent(new Event('input'))},i);
        await p.waitForFunction(i=>document.querySelector('#stage').dataset.frame===String(i),i);
        frames.push(await hash());
      }
      if(n===10&&frames[0]===frames[n-1])frames.pop(); // expected loop endpoint
      assert.equal(new Set(frames).size,frames.length,actor+' '+clip);
    }
  }
  assert.deepEqual(errors,[]);assert.deepEqual(net,[]);
  console.log('MOSS_PREVIEW_QA',JSON.stringify({actors:seq,distinctDirectionsPerActor:8,networkRequests:net.length,pageErrors:errors.length}));
  await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
