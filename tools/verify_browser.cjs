/* Full local-file Chrome touch round trip. Read-only probes, no game steering or coordinate writes. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {chromium}=require('playwright');
const file=path.resolve(process.argv[2]||'dist/ripple-morning-moon-navigation-lab.html');
const root=path.resolve(process.argv[3]||'qa/sea');fs.mkdirSync(root,{recursive:true});
const raw=fs.readFileSync(file),sha=crypto.createHash('sha256').update(raw).digest('hex');
const data=require('../src/sea/morning-moon.qa.json'),Y=data.world.yScale,M=data.channel.a,N=data.channel.b,fixture=require('../src/sea/sea-kernel.js')(data);
const box=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'ripple-sea-proof-')),'nav.html');
const probe=`
let qaPrev=null,qaMaxDelta=0,qaBoatFrames=0,qaNonWater=0,qaTicks=0;
function observeQa(){
 if(qaPrev)qaMaxDelta=Math.max(qaMaxDelta,sea.distance(qaPrev,st.p));
 qaPrev={...st.p};qaTicks++;
 if(st.mode==='sea'){qaBoatFrames++;if(sea.blocker(st.p.x,st.p.y))qaNonWater++;}
}
window.seaInspect=()=>({x:st.p.x,y:st.p.y,mode:st.mode,port:st.port,vx:st.vx,vy:st.vy,simSeconds:st.time,trip:st.trip,blocked:st.lastBlock,
  visited:[...st.visited],events:[...st.events],view,joy:{...J},qa:{maxStep:qaMaxDelta,boatFrames:qaBoatFrames,blockedFrames:qaNonWater,steps:qaTicks}});
`;
const src=raw.toString();
assert.equal(src.split('/* SEA_QA_HOOK */').length,2);assert.equal(src.split('/* SEA_QA_STEP */').length,2);
fs.writeFileSync(box,src.replace('/* SEA_QA_HOOK */',probe).replace('/* SEA_QA_STEP */','observeQa();'));
const software=process.env.SEA_SOFTWARE==='1',shots=process.env.SEA_SHOTS!=='0';
const report={status:'RUNNING',sha,viewport:[932,430],network:[],errors:[],stages:[],touch:true,renderer:software?'Chromium test-only unaccelerated Canvas':'Chromium default',screenCapturesDuringMovement:shots};
function put(name,info){report.stages.push({name,...info});store();console.log(name,JSON.stringify(info));}
function store(){fs.writeFileSync(path.join(root,'screen-round-trip.json'),JSON.stringify(report,null,2)+'\n');}
const dist=(a,b)=>Math.hypot(a.x-b[0],(a.y-b[1])/Y);
(async()=>{
 const defaultModule='/tmp/ripple-chrome/node_modules/@sparticuz/chromium/build/index.js';
 const local=process.env.RIPPLE_SPARTICUZ_MODULE||(fs.existsSync(defaultModule)?defaultModule:null);
 let executablePath=process.env.SEA_CHROMIUM,args=[];
 if(local){const mod=(await import(pathToFileURL(local).href)).default;executablePath=await mod.executablePath();args=mod.args;}
 if(software)args=[...args,'--disable-accelerated-2d-canvas'];
 const b=await chromium.launch({headless:true,executablePath,args});
 try{
  const c=await b.newContext({viewport:{width:932,height:430},deviceScaleFactor:1,isMobile:true,hasTouch:true,offline:true});
  const p=await c.newPage();p.on('pageerror',e=>report.errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))report.network.push(r.url());});
  await p.goto(pathToFileURL(box).href);await p.waitForFunction(()=>window.seaInspect().qa.steps>6);
  const cx=await c.newCDPSession(p),bb=await p.locator('#sea').boundingBox();
  const sx=bb.x+bb.width*.235,sy=bb.y+bb.height*.744;
  let finger=false;
  const state=()=>p.evaluate(()=>window.seaInspect());
  const shot=async name=>{if(!shots&&name!=='landed-'+M)return;try{
   return await p.screenshot({path:path.join(root,name+'.jpg'),type:'jpeg',quality:91,timeout:8500});
  }catch(e){(report.unavailableScreenshots??=[]).push({name,reason:String(e).slice(0,300)});store();}
  };
  async function touch(kind,x=sx,y=sy){await cx.send('Input.dispatchTouchEvent',{type:kind,touchPoints:kind==='touchEnd'?[]:[{x,y,id:17,radiusX:4,radiusY:4,force:1}]});}
  async function release(){if(finger){await touch('touchEnd');finger=false;}}
  async function take(){if(!finger){await touch('touchStart');finger=true;await p.waitForFunction(()=>seaInspect().joy.id!==null,null,{timeout:1800});}}
  async function move(x,y){
   const s=await state(),n=Math.hypot(x,y),t=n?Math.min(1,n)/n:0;
   assert(s.joy.id!==null,'lost pointer capture while steering');
   await touch('touchMove',s.joy.ox+x*t*s.joy.r,s.joy.oy+y*t*s.joy.r);
  }
  async function go(q,{tol=11,hold=true,limit=13000,mode='any'}={}){
   await take();const until=Date.now()+limit;
   let s;
   while(Date.now()<until){
    s=await state();
    if(mode==='sea'&&s.mode==='moor')break;
    assert(mode==='any'||s.mode===mode,JSON.stringify({mode,got:s.mode,p:s,target:q}));
    const n=dist(s,q);
    if(n<=tol)break;
    const f=Math.min(1,n/45);
    await move((q[0]-s.x)/n*f,(q[1]-s.y)/Y/n*f);
    await p.waitForTimeout(n<28?37:80);
   }
   if(!hold)await release();
   assert(s&&(dist(s,q)<=tol||mode==='sea'&&s.mode==='moor'),
       JSON.stringify({stuck:s&&{x:s.x,y:s.y,mode:s.mode,block:s.blocked,joy:s.joy},target:q}));
   return s;
  }
  async function board(){
   const s=await state(),q=data.ports[s.port];
   assert.equal(s.mode,'pier');await go(q.shorePivot,{tol:8,hold:false,mode:'pier'});
   await p.locator('#act').tap({timeout:4500});
   await p.waitForFunction(()=>seaInspect().mode==='sea',null,{timeout:7000});
   const later=await state();assert(later.events.some(e=>e.type==='cast-off'&&e.port===s.port));
   put('walk to anchor and cast off',{port:s.port,at:[later.x,later.y],simSeconds:later.simSeconds});
  }
  async function bump(q,id){
   await take();const stop=Date.now()+3200;
   let s;
   while(Date.now()<stop){
    s=await state();assert.equal(s.mode,'sea');
    if(s.blocked===id)break;
    const l=dist(s,q); if(l<1)break;await move((q[0]-s.x)/l,(q[1]-s.y)/Y/l);
    await p.waitForTimeout(64);
   }
   await release();
   assert.equal(s.blocked,id,'solid was not observed');
   assert.equal(fixture.blocker(s.x,s.y),null);
   put('physical contact leaves vessel in water',{blocked:id,waterPoint:[s.x,s.y]});
  }
  async function voyage(to){
   const o=await state(),from=o.port,mark=data.midWater.center;
   const source=from===M?data.channel.points:data.channel.points.slice().reverse();
   let inserted=false;
   for(let j=1;j<source.length-1;j++){
    if(!inserted&&fixture.pointSeg(mark[0],mark[1],{x:source[j-1][0],y:source[j-1][1]},{x:source[j][0],y:source[j][1]})<.01){
      inserted=true;const v=await go(mark,{mode:'sea',tol:9,hold:true});
      assert(v.trip.seenMid);put('continuous water midpoint',{from,to,xy:[v.x,v.y],distance:dist(v,mark),wall:Date.now()});
      await shot('midwater-'+from);
    }
    await go(source[j],{mode:'sea',hold:true});
   }
   assert(inserted);
   if(process.env.SEA_BUMP==='1'&&from===M){
    const reef=data.reefs[0];await go([1664,1818],{mode:'sea',hold:true});
    await bump(reef.xy,'reef:'+reef.id);
    await shot('reef-contact');
   }
   const port=fixture.portSpec(to),ap=[port.b.x+port.ux*61,port.b.y+port.uy*61*Y];
   await go(ap,{mode:'sea'});
   if((await state()).mode==='sea'){
    await go([port.a.x,port.a.y],{mode:'sea',tol:3,hold:false,limit:4000});
   }else await release();
   await p.waitForFunction(id=>seaInspect().mode==='pier'&&seaInspect().port===id,to,{timeout:8000});
   const s=await state();
   const land=s.events.filter(e=>e.type==='landed').at(-1);
   assert.deepEqual(land.landedLocal,data.ports[to].landPinXY);
   assert.equal(land.transitionDelta,0);assert(land.completedTrip.seenMid&&land.completedTrip.turns>3);
   put('physical berth and land',{from,to,localAnchor:land.landedLocal,worldAnchor:[land.x,land.y],
      simTripSeconds: +(s.simSeconds-o.simSeconds).toFixed(3),seamZeroJump:land.transitionDelta,turnCount:land.completedTrip.turns});
   await shot('landed-'+to);
  }
  await shot('morning-pier');
  const T=Date.now();
  await board();
  if(process.env.SEA_BUMP==='1'){
   await go([1590,3870],{mode:'sea'});await go([1635,3780],{mode:'sea'});await go([1628,3680],{mode:'sea'});
   await bump([1450,3680],'land:morning-moss');
   await go([1635,3780],{mode:'sea'});await go([1600,3940],{mode:'sea'});
  }
  await voyage(N);await board();await voyage(M);
  const end=await state();
  assert.deepEqual(end.visited,[M,N]);assert.equal(end.port,M);
  assert(end.qa.boatFrames>2400);assert.equal(end.qa.blockedFrames,0);
  assert(end.qa.maxStep<=data.world.boatSpeedAssumption/60+1e-5);
  assert.equal(end.events.filter(e=>e.type==='water-midpoint').length,2);
  assert.equal(end.events.filter(e=>e.type==='seam-begin').length,4);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.network,[]);
  Object.assign(report,{status:'PASS',testElapsedWallSeconds:(Date.now()-T)/1000,qa:end.qa,transitionEvents:end.events});
  store();await c.close();
 }finally{await b.close();fs.rmSync(path.dirname(box),{recursive:true,force:true});}
})().catch(e=>{report.status='FAIL';report.error=String(e.stack).slice(0,4500);store();console.error(e);process.exitCode=1;});
