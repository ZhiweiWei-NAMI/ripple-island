/* Cold diagnostics for the real integrated single file; not a game optimization. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const { chromium }=require('playwright'),{pathToFileURL}=require('node:url');
(async()=>{
 const target=path.resolve(process.argv[2]),raw=fs.readFileSync(target,'utf8');
 const t=performance.now(),sid=crypto.createHash('sha256').update(raw).digest('hex');
 const forceSoftware=process.env.RIPPLE_WILL_SOFTWARE==='1';
 const probe=`
 const coldStart={sceneBuildMs:null,firstDrawMs:null,firstDrawAt:null,draws:0,lastDraw:null,maxDrawGapMs:0,maxDrawCallMs:0};
 if(typeof globalThis.createMorningMossArt==='function'){
  const make=globalThis.createMorningMossArt;
  globalThis.createMorningMossArt=(...x)=>{
   const now=performance.now();const v=make(...x);
   coldStart.sceneBuildMs=performance.now()-now;return v;
  };
 }
 const beforeDraw=draw;
 draw=function(){
  const now=performance.now(); beforeDraw();
  const ms=performance.now()-now;
  if(!coldStart.draws++){coldStart.firstDrawAt=now;coldStart.firstDrawMs=ms;}
  if(coldStart.lastDraw!==null)coldStart.maxDrawGapMs=Math.max(coldStart.maxDrawGapMs,now-coldStart.lastDraw);
  coldStart.lastDraw=now;coldStart.maxDrawCallMs=Math.max(coldStart.maxDrawCallMs,ms);
 };
 window.__coldFrontAudit=()=>{
  const n=document.querySelector('#sheet .link.primary'),r=n?.getBoundingClientRect(),style=n?getComputedStyle(n):null;
  const rr=r?[r.x,r.y,r.width,r.height]:null;
  return {mode,scene:!!m2Art,state:{...coldStart},
    button:rr,buttonVisible:!!n&&!n.disabled&&r.width&&r.height&&style.visibility==='visible'&&style.display!=='none',
    frontHit:!!n&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===n,
    paintEntries:performance.getEntriesByType('paint').map(o=>[o.name,o.startTime])};
 };
 `;
 assert.equal(raw.split('/* M2_WORLD_QA_HOOK */').length,2);
 const dest=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'m2-cold-')),'app.html');
 fs.writeFileSync(dest,raw.replace('/* M2_WORLD_QA_HOOK */',probe));
 let args=[],exec;
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
   const d=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;
   exec=await d.executablePath();args=d.args;
 }else if(process.env.RIPPLE_CHROMIUM)exec=process.env.RIPPLE_CHROMIUM;
 if(forceSoftware)args=[...args,'--disable-accelerated-2d-canvas'];
 const b=await chromium.launch({headless:true,executablePath:exec,args});
 const p=await b.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true,offline:true});
 const errors=[],net=[],out={mode:forceSoftware?'Chromium forced software 2D Canvas (test only)':'Chromium default graphics',viewport:[844,390],sha256:sid,
   rendererNotes:args.filter(x=>x.includes('angle')||x.includes('disable-accelerated-2d-canvas')),
   sharedBrowserLoad:process.env.RIPPLE_SERIAL_QA==='1'?'serial project browser slot':'not certified exclusive'};
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))net.push(r.url())});
 const file=path.join(__dirname,'../../qa/front',forceSoftware?'cold-software.json':'cold-default.json');
 const persist=(stage)=>{out.stage=stage;fs.writeFileSync(file,JSON.stringify(out,null,2)+'\n');};
 const titleStart=performance.now();persist('navigating');
 try{
   await p.goto(pathToFileURL(dest).href,{waitUntil:'domcontentloaded',timeout:15000});
   out.domContentLoadedMs=Math.round(performance.now()-titleStart);
   const query=()=>p.evaluate(()=>window.__coldFrontAudit());
   out.initial=await query();persist('DOM and element hit-test observed');
   const start=p.getByRole('button',{name:'踏上晨苔岛'});
   const stage=performance.now();
   try{
     await start.tap({trial:true,timeout:4200});
     out.playwrightStableTrial='pass';
   }catch(e){out.playwrightStableTrial=e.name==='TimeoutError'?'timeout 4.2s':String(e).slice(0,200)}
   out.stableTrialMs=Math.round(performance.now()-stage);persist('stable trial resolved');
   const before=out.beforeCoordinateTap=await query();
   assert(before.buttonVisible&&before.frontHit,'title button missing or covered');
   const q=before.button,coordinate=performance.now();
   await p.touchscreen.tap(q[0]+q[2]*.5,q[1]+q[3]*.5);
   await p.waitForFunction(()=>window.__coldFrontAudit().mode==='play',null,{timeout:13000});
   out.coordinateTapToPlayObservationMs=Math.round(performance.now()-coordinate);
   out.after=await query();out.ready=true;
 }catch(e){
   out.ready=false;out.error=String(e).slice(0,650);
 }
 out.errors=errors;out.network=net;out.elapsedMs=Math.round(performance.now()-t);
 persist('complete');
 console.log(JSON.stringify(out));
 await b.close();
 if(!out.ready||errors.length||net.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
