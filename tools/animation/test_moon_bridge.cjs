/* Real World bridge sanity, no publishing. Adds one observation-only getter to a temp file. */
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
(async()=>{
 const f=path.resolve(process.argv[2]),out=path.resolve(process.argv[3]||'qa/animation/moon/runtime-bridge-check.json');
 const b=fs.readFileSync(f),sum=buf=>createHash('sha256').update(buf).digest('hex'),hash=sum(b);
 const mark='/* MOON_QA_HOOK */';assert.equal(b.toString().split(mark).length,2);
 const hook=`G.moonBridgeRead=()=>{const s=state(),g=game.actors(),p=M.pins.frog.xy,vis={id:'frog',x:p[0],y:p[1],z:0,action:'idle',dirX:0,dirY:1};
 const a=actorsLayer?.pick(vis,g.time,s),w=water?.sample(s),v=actorsLayer?.inspect(),np=actorsLayer?.pick({...vis,action:'story',actionProgress:.60,dirX:-1,dirY:0},g.time,s),
 st=actorsLayer?.pick({...vis,action:'story',actionProgress:.60},g.time,s);
 return {mode:s.mode,clock:s.simTick,t:s.t,tide:s.tide,frog:a&&{kind:a.kind,frame:a.selection?.frame?.index,ground:a.plan?.ground},
 storySouth:st?.kind,storyWest:np?.kind,bridge:v,tideSample:w&&{valid:w.valid,level:w.tide?.level,phase:w.tide?.phase,wetMode:w.wet?.mode},hero:g.player,
 hp:s.hp,stamina:s.stamina,actionCount:g.actionCount,region:s.region};};`;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'moon-shell-vis-bridge-')),probe=path.join(tmp,'view.html');
 fs.writeFileSync(probe,b.toString().replace(mark,hook));
 let opts={headless:true,args:['--no-sandbox']};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){const{default:q}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);opts={...opts,executablePath:await q.executablePath(),args:q.args};}
 else if(process.env.RIPPLE_CHROMIUM)opts.executablePath=process.env.RIPPLE_CHROMIUM;
 const browser=await chromium.launch(opts),ctx=await browser.newContext({offline:true,hasTouch:true,isMobile:true,viewport:{width:932,height:430}});
 const page=await ctx.newPage(),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 try{
  await page.goto(pathToFileURL(probe).href);
  const start=page.getByRole('button',{name:/踏上月贝岛/});
  await start.waitFor({state:'attached',timeout:16000});await start.focus();
  await page.keyboard.press('Space');
  await page.waitForFunction(()=>globalThis.moonBridgeRead().mode==='play'&&globalThis.moonBridgeRead().bridge?.decoded?.length===4,null,{timeout:25000})
  const read=()=>page.evaluate(()=>globalThis.moonBridgeRead()),w=await read();
  assert.equal(w.region,'market');assert.equal(w.tideSample.wetMode,'world-polygon');assert.equal(w.tideSample.level,w.tide.level);
  assert.equal(w.frog.kind,'motion');assert.deepEqual(w.frog.ground,[319,923]);assert(w.bridge.draws>0);
  assert.equal(w.storySouth,'motion');assert.equal(w.storyWest,'legacy-required');
  await page.keyboard.down('KeyD');await page.waitForFunction(x=>globalThis.moonBridgeRead().hero.x>x+10,w.hero.x);await page.keyboard.up('KeyD');
  const moved=await read();assert.equal(moved.hp,w.hp);
  assert.equal(moved.actionCount,w.actionCount);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  assert.equal(sum(fs.readFileSync(f)),hash);
  const r={candidateSha256:hash,offline:true,realKeyboardStartedAndWalked:true,before:[w.hero.x,w.hero.y],
   after:[moved.hero.x,moved.hero.y],frogwipStoryReadOnly:{S:w.storySouth,W:w.storyWest},frogGround:w.frog.ground,
   drawnFromRealAtlas:w.bridge.draws,actualWorldTideHook:w.tideSample,
   status:'tech bridge only: full route/retreat certification not covered',requests,errors};
  fs.writeFileSync(out,JSON.stringify(r,null,2)+'\n');console.log(r);
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
