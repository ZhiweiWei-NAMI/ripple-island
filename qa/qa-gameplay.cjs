const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const pw=require('playwright'),touch=require('./qa-touch.cjs');
const src=path.resolve(process.argv[2]||'dist/ripple-island-m1.html'), qa=path.resolve('qa/output');
fs.mkdirSync(qa,{recursive:true});
const raw=fs.readFileSync(src,'utf8');const marker='/* ROOT_QA_HOOK */';
assert(raw.includes(marker),'expected QA marker');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ripple-journey-'));
const temp=path.join(dir,'instrumentation-only.html');
const hook='window.__rippleQA=()=>({room,mode,p:{x:p.x,y:p.y,sp:p.sp,ifr:p.ifr,dodge:p.dodge,atk:p.atk,slash:p.slash,follow:p.follow,dirX:p.dirX,dirY:p.dirY,swing:p.swing},save:{...save},mobs:mobs.map(x=>({...x})),cove:hiddenCove,buttons:contextObj?{...contextObj}:null,storeKind});';
fs.writeFileSync(temp,raw.replace(marker,hook));
const log={passed:[],screenshots:[],errors:[],network:[]};
(async()=>{
 const chromium=require('./chromium-options.cjs');
 const ctx=await pw.chromium.launchPersistentContext(path.join(dir,'profile'),{...await chromium(),headless:true,viewport:{width:932,height:430},deviceScaleFactor:2,hasTouch:true,isMobile:true,acceptDownloads:true});
 try {
  const p=ctx.pages()[0]||await ctx.newPage();const url=pathToFileURL(temp).href;
  p.on('pageerror',e=>log.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))log.network.push(r.url())});
  await ctx.setOffline(true);
  await p.goto(url);await p.waitForFunction(()=>typeof window.__rippleQA==='function');
  const st=()=>p.evaluate(()=>window.__rippleQA());const shot=async n=>{const f=path.join(qa,n+'.png');const base64=await p.evaluate(()=>document.getElementById('game').toDataURL('image/png').split(',')[1]);fs.writeFileSync(f,Buffer.from(base64,'base64'));log.screenshots.push(f)};
  const report=n=>{log.passed.push(n);console.log('PASS',n)};
  async function seek(t,limit=4500){const end=Date.now()+limit;let x;while(Date.now()<end){x=await st();if(t(x))return x;await p.waitForTimeout(45)}throw Error('condition did not resolve: '+JSON.stringify(x).slice(0,800))}
  async function button(labels){for(const s of labels){const q=p.getByRole('button',{name:s,exact:typeof s==='string'});if(await q.count()&&await q.first().isVisible({timeout:250})){await q.first().click();return true}}return false}
  async function move(x,y,tol=21){for(let tries=0;tries<44;tries++){
    const a=await st(),dx=x-a.p.x,dy=y-a.p.y;if(Math.hypot(dx,dy/.78)<=tol)return a;if(a.mode!=='play')throw Error('cannot steer from '+a.mode);
    let k=[];if(Math.abs(dx)>tol*.60)k.push(dx<0?'a':'d');if(Math.abs(dy)>tol*.5)k.push(dy<0?'w':'s');
    for(const v of k)await p.keyboard.down(v);await p.waitForTimeout(Math.min(200,Math.max(45,Math.hypot(dx,dy/.78)*5)));for(const v of k)await p.keyboard.up(v);
   }const a=await st();throw Error('move stuck '+JSON.stringify({target:[x,y],current:a.p,room:a.room,mode:a.mode}))}
  async function act(x,y){await move(x,y,18);await p.keyboard.press('e');await p.waitForTimeout(100);return st()}
  async function dualTouch(){
    const input=await touch(p,p.locator('#game'));const before=await st(),bb=await p.locator('#atk').boundingBox();
    assert(bb);
    const x=(bb.x+bb.width*.5-input.cv.x)/input.cv.width,y=(bb.y+bb.height*.5-input.cv.y)/input.cv.height;
    await input.down(1,.14,.74);await input.move(1,.22,.73);await p.waitForTimeout(150);
    await input.down(2,x,y);await p.waitForTimeout(150);const during=await st();
    assert(during.p.swing>before.p.swing,'right-hand attack did not fire with a second real touch');
    assert(during.p.x>before.p.x+12,'left-hand movement did not fire');
    await input.up(2);await input.up(1);await p.waitForTimeout(550);
    const stop=await st();await p.waitForTimeout(180);assert(Math.abs((await st()).p.x-stop.p.x)<4,'left movement remains after pointerup');
    report('real two-finger Chromium touch: left move + right attack; both release cleanly');
  }
  await shot('journey-title');
  assert(await button([/开始|登岛|踏上|新游戏|出发|开始旅程|上岛|继续/]),'start button unavailable');
  await seek(s=>s.mode==='play');report('start real title button, first room dock');
  await dualTouch();
  await act(452,340);let a=await st();assert(a.save.nodes.includes('n1')&&a.save.shards>0);report('finite harvest through interact button');
  await act(822,307);a=await seek(s=>s.room==='grove');assert.equal(a.mobs.length,2);await shot('journey-grove');report('walked from dock into grove, two distinct live enemies');
  fs.writeFileSync(path.join(qa,'journey-checkpoint.json'),JSON.stringify({log,current:a},null,2));
  const ext=path.resolve('qa/qa-battle-route.cjs');
  if(fs.existsSync(ext))await require(ext)({p,ctx,st,seek,move,act,button,shot,report,assert,log});
  assert.deepEqual(log.errors,[]);assert.deepEqual(log.network,[]);
  fs.writeFileSync(path.join(qa,'journey.json'),JSON.stringify(log,null,2));
  console.log(JSON.stringify(log,null,2));
 }finally{await ctx.close()}
})().catch(e=>{console.error(e);console.error(JSON.stringify(log));process.exitCode=1})
