/* Final SHA short frontend check; never start during another integration test's Chrome slot.
 * Unlike the main gameplay route test, this measures cold entry, two simultaneous action
 * touches, HUD bounds, and actual layout of the read-only map text. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'../..'),out=path.join(root,'qa/purple-front');
(async()=>{
 const file=path.resolve(process.argv[2]),expected=process.argv[3],coldOnly=process.argv.includes('--cold-only');
 const software=process.env.RIPPLE_WILL_SOFTWARE==='1',raw=fs.readFileSync(file,'utf8');
 const sourceSha=crypto.createHash('sha256').update(raw).digest('hex');
 assert.equal(sourceSha,expected,'not the agreed final Purple Bell candidate');
 assert.equal(raw.split('/* PURPLE_QA_HOOK */').length,2);
 const h=`
const __P={createdAt:performance.now(),draws:0,firstAt:null,firstCpu:null,lastAt:0,maxGap:0,events:[],labels:[]};
const __render=render;
render=function(dt){const a=performance.now();__render(dt);
 if(!__P.draws++){__P.firstAt=a;__P.firstCpu=performance.now()-a;}
 if(__P.lastAt)__P.maxGap=Math.max(__P.maxGap,a-__P.lastAt);__P.lastAt=a;};
qaEvent=e=>{if(__P.events.length>=50)__P.events.shift();__P.events.push({...e});};
const __ctx=$('chartCanvas').getContext('2d'),__text=__ctx.fillText.bind(__ctx);
__ctx.fillText=function(t,x,y,w){
 const m=__ctx.measureText(t);
 __P.labels.push({t,x,y,rect:[x-m.actualBoundingBoxLeft,y-m.actualBoundingBoxAscent,x+m.actualBoundingBoxRight,y+m.actualBoundingBoxDescent],font:__ctx.font});
 if(w===undefined)return __text(t,x,y);return __text(t,x,y,w);
};
function __ui(id){const a=$(id),r=a.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];}
window.__purpleFrontRelease=()=>{
 const a=game.stage(mode),button=D.querySelector('#menu .primary'),u=button?.getBoundingClientRect(),
  titleHit=!!(u&&u.width>0&&D.elementFromPoint(u.x+u.width*.5,u.y+u.height*.5)===button);
 return {surface:a.surface,mode:a.mode,x:a.x,y:a.y,dirX:a.dirX,dirY:a.dirY,stats:a.stats,simTick:a.simTick,
   focus:a.focus,portal:a.portal,bells:a.bells,drawErr,titleHit,canvas:{w:cv.width,h:cv.height,cw:CW,ch:CH},
   view:lastView,held:{move:tid.has('move'),atk:tid.has('attack')},room:$('roomTag').textContent,bell:$('bellTag').textContent,guide:$('message').textContent,
   boxes:Object.fromEntries(['roomTag','bellTag','joy','guard','atk','roll','use','message','mapBtn'].map(x=>[x,__ui(x)])),
   paint:performance.getEntriesByType('paint').map(m=>[m.name,m.startTime]),frames:{...__P},heroReady:heroSheet.complete&&heroSheet.naturalWidth>0};
};
`;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'purple-realfront-')),probe=path.join(tmp,'validated.html');
 fs.writeFileSync(probe,raw.replace('/* PURPLE_QA_HOOK */',h));
 let executablePath=process.env.RIPPLE_CHROMIUM,args=[];
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
  const b=(await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href)).default;
  executablePath=await b.executablePath();args=b.args;
 }
 if(software)args=[...args,'--disable-accelerated-2d-canvas'];
 const b=await chromium.launch({headless:true,executablePath,args});
 const report={scope:'Actual Purple Bell frontend. CDP touch on mobile emulation; no real-device or sustained-fps claim.',
  sourceSha256:sourceSha,software,graphicsFlags:args.filter(x=>/angle|2d-canvas/.test(x)),tests:[]};
 const collision=(a,b)=>Math.min(a[2],b[2])-Math.max(a[0],b[0])>1.5&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1.5;
 try{
  for(const [width,height] of (coldOnly?[[844,390]]:[[844,390],[390,844]])){
   const ctx=await b.newContext({viewport:{width,height},deviceScaleFactor:2,hasTouch:true,isMobile:true,offline:true});
   try{
    const p=await ctx.newPage(),err=[],renders=[],net=[];let start=performance.now();
    p.on('pageerror',e=>err.push(e.message));p.on('console',m=>{if(m.type()==='error')renders.push(m.text());});
    p.on('request',r=>{if(/^https?:/i.test(r.url()))net.push(r.url());});
    await p.goto(pathToFileURL(probe).href,{waitUntil:'domcontentloaded'});
    const domReadyMs=Math.round(performance.now()-start),read=()=>p.evaluate(()=>window.__purpleFrontRelease());
    const wait=(fn,arg=null)=>p.waitForFunction(fn,arg,{timeout:8500});
    const tap=async l=>{const a=await l.boundingBox({timeout:10000});assert(a);await p.touchscreen.tap(a.x+a.width*.5,a.y+a.height*.5);};
    const record=await read();
    start=performance.now();
    await tap(p.getByRole('button',{name:'走上紫钟岛'}));
    await wait(()=>{const a=window.__purpleFrontRelease();return a.mode==='play'&&a.view?.surface==='outside'&&!!a.room;});
    const live=await read(),entryMs=Math.round(performance.now()-start);
    assert(!live.drawErr&&record.titleHit&&live.surface==='outside');
    const row={viewport:[width,height],domReadyMs,entryMs,firstDrawAtMs:live.frames.firstAt,firstDrawCpuMs:live.frames.firstCpu,
      initialMaxDrawGapMs:live.frames.maxGap,observedPaint:live.paint,actualTitleTap:true,initialHeroReady:live.heroReady,
      pageErrors:err,consoleErrors:renders,network:net};
    report.tests.push(row);
    if(coldOnly){
     assert.deepEqual(err,[]);assert.deepEqual(renders,[]);assert.deepEqual(net,[]);continue;
    }
    const checkUI=async()=>{
     const a=await read(),bb=a.boxes,K=['joy','guard','use','roll','atk','mapBtn'];
     assert.equal((await p.locator('#actions button').count()),4);
     assert(K.every(k=>bb[k][0]>=0&&bb[k][1]>=0&&bb[k][2]<=width&&bb[k][3]<=height),JSON.stringify(bb));
     assert(!collision(bb.roomTag,bb.bellTag),'room and tone labels overlap');
     if(height>width&&a.guide)assert(!['guard','use','roll','atk'].some(k=>collision(bb.message,bb[k])),'portrait text overlaps actions');
     const {w,h,cw,ch}=a.canvas;assert(Math.abs((w/cw)/(h/ch)-1)<.008,'stretched backing canvas');
     return bb;
    };
    row.hud=await checkUI();
    const cd=await ctx.newCDPSession(p),xy=(id,x,y)=>({id,x,y,radiusX:2,radiusY:2,force:1}),
      send=(type,...touchPoints)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints});
    let j=await p.locator('#joy').boundingBox(),atk=await p.locator('#atk').boundingBox();
    const L=xy(7,j.x+j.width*.83,j.y+j.height*.5),R=xy(8,atk.x+atk.width*.5,atk.y+atk.height*.5);
    await send('touchStart',L);
    await wait(()=>window.__purpleFrontRelease().held.move);
    await send('touchStart',L,R);
    await wait(b=>{const r=window.__purpleFrontRelease();return r.held.move&&r.held.atk&&r.stats.attacks>b.stats.attacks&&r.x>b.x+5;},live);
    const both=await read();
    await send('touchEnd',R);await wait(()=>{const r=window.__purpleFrontRelease();return r.held.move&&!r.held.atk;});
    await wait(x=>window.__purpleFrontRelease().x>x+6,both.x);
    await send('touchEnd',L);await wait(()=>!window.__purpleFrontRelease().held.move);
    row.trueDualTouch={otherFingerRemains:true,positionWhileAttacking:[both.x,both.y],attackCounter:both.stats.attacks};
    const load=async (surface,x,y)=>{
     const a={schema:'ripple.purple-bell.save.v1',surface,x,y,dirX:0,dirY:-1,hp:100,stamina:100,tea:2,flags:{sound:false}};
     await p.locator('#load-save').setInputFiles({name:'qa-stage.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(a))});
     await tap(p.getByRole('button',{name:'采用这个档'}));
     await wait(q=>{const r=window.__purpleFrontRelease();return r.mode==='play'&&r.surface===q.surface&&r.x===q.x&&r.y===q.y;},a);
    };
    await load('interior',439,337);
    await checkUI();
    await tap(p.locator('#use'));await wait(()=>{const r=window.__purpleFrontRelease();return r.bells.last==='small-chime'&&r.bell.includes('高音');});
    row.actualHighChimeLabel=(await read()).bell;
    const beforeMap=await read();
    await tap(p.locator('#mapBtn'));
    await wait(()=>window.__purpleFrontRelease().mode==='chart');
    const afterMap=await read();
    assert.deepEqual([afterMap.x,afterMap.y,afterMap.surface],[beforeMap.x,beforeMap.y,beforeMap.surface]);
    const notes=afterMap.frames.labels;
    assert(notes.some(n=>n.t==='出口 · 步行回外岛')&&notes.some(n=>n.t==='大音钟殿 · 支路'));
    assert(notes.every(n=>n.rect.every(Number.isFinite)&&n.rect[2]-n.rect[0]<220),'bad Chinese map font metrics');
    const overlaps=[];
    for(let i=0;i<notes.length;i++)for(let j=i+1;j<notes.length;j++)if(collision(notes[i].rect,notes[j].rect))overlaps.push([notes[i].t,notes[j].t]);
    row.visualMap={frame:notes,overlaps,readOnlyNoWarp:true,status:overlaps.length?'LABEL_OVERLAP':'NO_OVERLAP'};
    try{await p.screenshot({path:path.join(out,'actual-'+width+'-interior-map.jpg'),timeout:2800,type:'jpeg',quality:86});}
    catch(e){row.mapScreenshotError=e.message;}
    assert.deepEqual(err,[]);assert.deepEqual(renders,[]);assert.deepEqual(net,[]);
   }finally{await ctx.close();}
  }
  report.verdict=report.tests.some(q=>q.visualMap?.overlaps.length)?'INPUT_PASS_WITH_VISUAL_FINDING':'PASS';
 }catch(error){report.verdict='FAIL';report.blocker=String(error.stack||error);process.exitCode=1;}
 finally{
  await b.close();fs.rmSync(tmp,{recursive:true,force:true});
  const f=coldOnly?'actual-purple-cold-'+(software?'software':'default')+'.json':'actual-purple-front-'+(software?'software':'default')+'.json';
  fs.writeFileSync(path.join(out,f),JSON.stringify(report,null,2)+'\n');
 }
 console.log(JSON.stringify({sha:sourceSha,verdict:report.verdict,coldOnly,tests:report.tests.map(x=>x.viewport),blocker:report.blocker}));
})().catch(e=>{console.error(e);process.exit(1);});
