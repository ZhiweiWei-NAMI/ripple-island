'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {createCanvas,Image,loadImage,DOMMatrix,Path2D}=require('@napi-rs/canvas');
(async()=>{
const base=path.resolve(__dirname,'../../..'),out=path.join(base,'qa/animation/purple'),share=base+'/../';
const read=fs.readFileSync,sha=(data)=>crypto.createHash('sha256').update(data).digest('hex');
const J=x=>JSON.parse(read(x,'utf8'));
const A=require(base+'/src/animation/purple-actors.js'),S=require(base+'/src/animation/purple-scene.js');
const {createPurpleBellActors:Actors,createPurpleBellScene:Scene}=require(base+'/src/animation/purple-runtime-bridge.js');
const layouts={outside:J(share+'ripple-island-planning-work/src/world/plans/purple-bell-outside.design.json'),
               interior:J(share+'ripple-island-planning-work/src/world/plans/purple-bell-interior.design.json')};
const artifact=path.join(out,'purple-bell-animation-lab.html');
const lab=read(artifact,'utf8'),config=JSON.parse(lab.match(/id="labConfig" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const P=Scene(layouts),spec=P.spec,hall=spec.zone;const layoutDigest=sha(JSON.stringify(layouts));
const rgba=c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data;
const drawCanvas=(w,h,fn)=>{const c=createCanvas(w,h),x=c.getContext('2d');fn(x);return c;};
const im=key=>loadImage(Buffer.from(config.bundle[key].image.split(',')[1],'base64'));
const pixels=(c)=>sha(rgba(c));
const report={verdict:'PASS',testType:'native Canvas CPU + pure fixed-tick source, not browser or a playtest',layoutDigest,labSha256:sha(lab),assets:{},logic:{},raster:{}};
const R=report.logic,V=report.raster;
for(const [key,d] of Object.entries(config.bundle)){
  const b=Buffer.from(d.image.split(',')[1],'base64'), raw=d.manifest;
  const a=A.normalize(key,raw),pic=await im(key);const hashes=new Set();let pins=0,maxErr=0,maxOutsideY=0;
  assert.equal(sha(b),a.atlas.sha256);assert.equal(pic.width,a.atlas.width);assert.equal(pic.height,a.atlas.height);
  for(const [ph,dirs] of Object.entries(a.sets))for(const [di,set] of Object.entries(dirs)){
   for(const f of set.frames){
    const p=A.plan(a,{kind:'review',frame:f},{x:125,y:149}),g=p.ground;
    const er=Math.hypot(p.target[0]+f.pivot[0]*p.scale-g[0],p.target[1]+f.pivot[1]*p.scale-g[1]);
    maxErr=Math.max(maxErr,er);pins++;maxOutsideY=Math.max(maxOutsideY,f.pivot[1]-f.rect[3]);
    assert(er<1e-10);assert.equal(f.direction,di);assert(!A.sample(a,{x:0,y:0,simTick:0,direction:'W',phase:'attack',phaseDurationTicks:20}).frame);
   }
  }
  for(const d of A.dirs){
    const c=drawCanvas(244,222,ctx=>A.paint(ctx,A.plan(a,{kind:'review',frame:a.facing[d]},{x:122,y:180}),pic));
    hashes.add(pixels(c));
  }
  assert.equal(hashes.size,8);
  const ph=key==='tone-deaf-bell'?'story':'attack';
  for(const i of [0,20,40,59])assert.equal(A.sample(a,{x:0,y:0,simTick:i,direction:'S',phase:ph,phaseStartTick:0,phaseDurationTicks:60}).kind,'motion');
  const expected=['bellbeast','bat','greatbell'].includes(key)?'motion':'legacy-required';
  assert.equal(A.sample(a,{x:0,y:0,simTick:20,direction:'SE',phase:ph,phaseStartTick:0,phaseDurationTicks:60}).kind,expected);
  report.assets[key]={uniqueActualFacingPixels:hashes.size,framesWithRootGround:pins,maxAnchorErrorPx:maxErr,maxFootBelowCropPx:maxOutsideY,
    actions:A.supports(a),reference:'no confirmed GIF appearance'};
}
const snap=(simTick,surface,wallOpen=false,encounter=null)=>({surface,simTick,puzzle:{wallOpen},encounter});
const ch=(chime,tick,frequencyHz)=>({type:'chime-struck',chime,tick,frequencyHz});
const wall=(tick)=>({type:'paper-wall-changed',open:true,tick});
const eBoss=(phase,player,x,fx=[])=>({id:'greatbell',region:'bell-hall',active:phase,epoch:x?.[0]??0,enteredTick:x?.[1]??0,playerFoot:player,fx});
const fx=(epoch,start,end,kind='telegraph',x=1280,y=444,r=120)=>({scope:'greatbell',epoch,startTick:start,endTick:end,kind,x,y,radius:r});
{
 const E=Scene(layouts),out0=E.update(snap(0,S.OUT)),out1=E.update(snap(60,S.OUT));let a=0,b=0;
 const c0=drawCanvas(1440,1100,c=>a=E.paintAmbient(c,out0)),c1=drawCanvas(1440,1100,c=>b=E.paintAmbient(c,out1));
 assert.equal(a,12);assert.equal(b,12);assert.notEqual(pixels(c0),pixels(c1));
 const i0=E.update(snap(61,S.IN),[ch('big-chime',60,220),wall(61)]);
 const i1=E.update(snap(150,S.IN));assert.equal(i0.wallOpen,false);assert.equal(i0.wallPulse,null);assert.deepEqual(i0.chimes,{});
 const d0=drawCanvas(1200,1100,c=>assert.equal(E.paintAmbient(c,i0),0)),d1=drawCanvas(1200,1100,c=>E.paintAmbient(c,i1));
 assert.equal(pixels(d0),pixels(d1));
 const width=[];
 for(const [j,k] of ['big-chime','mid-chime','small-chime'].entries()){
  const xyz=spec.chimes[k].xy,prop=E.getPropDepthSprites(i0).find(x=>x.id===k);
  const p=drawCanvas(108,106,c=>{c.translate(54-xyz[0],70-xyz[1]);prop.draw(c)});
  const dat=rgba(p);let min=108,max=0,count=0;
  for(let y=25;y<76;y++)for(let x=0;x<108;x++){
   const u=(y*108+x)*4;if(dat[u+3]>150&&dat[u]>180){min=Math.min(min,x);max=Math.max(max,x);count++}
  }
  assert(count>50);width[j]=max-min+1;
 }
 assert(width[0]>width[1]&&width[1]>width[2]);
 const a1=E.update(snap(151,S.IN),[ch('big-chime',151,220),ch('big-chime',151,220),ch('not-a-bell',151,99)]);
 assert.deepEqual(a1.chimes,{'big-chime':0});assert.deepEqual(a1.newTones,[{chime:'big-chime',tick:151,frequencyHz:220}]);
 assert.equal(E.update(snap(151,S.IN),[ch('small-chime',151,495)]),a1);
 assert.equal(E.update(snap(149,S.OUT)),a1);
 const bad=E.update(snap(152,S.IN),[wall(152)]);assert.equal(bad.wallPulse,null);assert.equal(bad.wallOpen,false);
 const good=E.update(snap(153,S.IN,true),[wall(153),{type:'hint',id:'npc',tick:153}]);
 assert.equal(good.wallPulse,0);assert.equal(good.npcStoryP,0);
 const goodAfter=E.update(snap(179,S.IN,true),[wall(179)]);assert.equal(goodAfter.wallPulse,null);assert(goodAfter.npcStoryP>0);
 const noRepeat=E.update(snap(275,S.IN,true));assert.equal(noRepeat.wallPulse,null);assert.equal(noRepeat.npcStoryP,null);
 const reload=Scene(layouts).update(snap(0,S.IN,true),[wall(0)]);assert.equal(reload.wallOpen,true);assert.equal(reload.wallPulse,null);
 R.ambient={outdoorMovingStrokes:a,indoorStaticPixelHash:pixels(d0),stillAtTicks:[61,150]};
 R.props={chimeWidthsPx:width,pulseOnlyOnRealEvent:true,repeatAndStaleBatchesDiscarded:true,wallOpenReloadNoReplay:true,npcStoryFromActualHint:true};
}
const portal=(t,from,fromFoot,fromView,dir)=>{
 const to=spec.portals[from].to;
 return {type:'portal-crossed',tick:t,fromSurface:from,toSurface:to,fromPin:spec.portals[from].key,toPin:spec.portals[to].key,
  fromFoot,toFoot:spec.portals[to].xy.map((x,i)=>x+[7,-11][i]),facing:dir,fromView,toZoom:1.231,toOrigin:[473,239]};
};
{
 const E=Scene(layouts);let a=E.update(snap(2,S.OUT));let residual=0;
 for(const [k,from] of [S.OUT,S.IN,S.OUT,S.IN].entries()){
  const fromView={x:719-k*42,y:303+k*10,zoom:[.64,1.18,.9,1.32][k],ox:442,oy:231},facing=k%2?[.17,.97]:[-.17,-.97];
  const e=portal(k+3,from,[spec.portals[from].xy[0]+11,spec.portals[from].xy[1]],fromView,facing);
  const before=JSON.stringify(e),f=E.update(snap(k+3,e.toSurface),[e]);assert(f.portal);
  assert.deepEqual(f.portal.facing,facing);assert.deepEqual(f.portal.targetFoot,e.toFoot);assert.equal(JSON.stringify(e),before);
  residual=Math.max(residual,f.portal.residualPx);assert(f.portal.residualPx<1e-8);
 }
 assert.equal(P.portalPlan({...portal(9,S.OUT,spec.portals[S.OUT].xy,{zoom:1},[0,-1]),toPin:'boss'}),null);
 assert.equal(P.portalPlan({...portal(9,S.OUT,[1,1],{zoom:1},[0,-1])}),null);
 R.portal={syntheticOffsetCrossings:4,maxScreenResidualPx:residual,sameFrameDirectionsAndFoot:true,badPinsRejected:true};
}
function alphaBoundary(f){
 const view=[1140,230,1740,710],c=drawCanvas(600,480,z=>{z.translate(-view[0],-view[1]);P.paintCombat(z,f,view);}), d=rgba(c);
 let inside=0,outside=0;
 for(let y=0;y<480;y++)for(let x=0;x<600;x++){if(!d[(y*600+x)*4+3])continue;
  if(S.inside([x+view[0]+.5,y+view[1]+.5],hall))inside++;else outside++;
 }
 return {inside,outside};
}
{
 const E=Scene(layouts);
 E.update(snap(0,S.IN,false,eBoss(false,[1159,473],[0,0])));
 const src=[fx(1,8,66),fx(1,9,66,'ring',1300,289,92),fx(1,10,66,'dust',1281,625,93),fx(1,8,66),fx(1,3,99),
   fx(0,8,66),fx(1,8,66,'ring',1268,445),fx(1,61,89)];
 const feed=snap(31,S.IN,false,eBoss(true,[1320,475],[1,8],src)),receipt=JSON.stringify(feed),f=E.update(feed);
 assert.equal(JSON.stringify(feed),receipt);
 assert.equal(f.fx.length,3);assert.equal(f.fx[0].radius,92);
 assert(alphaBoundary(f).inside>3000);assert.equal(alphaBoundary(f).outside,0);
 // Visual footprint crossing a rim hides paint without altering or prematurely cancelling the same active epoch.
 const rim=E.update(snap(32,S.IN,false,eBoss(true,[1271,475],[1,8],src)));
 assert(!rim.boss);assert.equal(rim.fx.length,0);
 const again=E.update(snap(33,S.IN,false,eBoss(true,[1320,475],[1,8],src)));assert(again.boss);
 const exit=E.update(snap(34,S.IN,false,eBoss(false,[1159,473],[1,8],src)));
 assert.deepEqual(alphaBoundary(exit),{inside:0,outside:0});
 const stale=E.update(snap(35,S.IN,false,eBoss(true,[1320,475],[1,8],src)));assert(!stale.boss);assert.equal(stale.retiredEpoch,1);
 const re=E.update(snap(36,S.IN,false,eBoss(true,[1320,475],[2,36],[...src,fx(2,36,52)])));
 assert.equal(re.fx.length,1);assert.equal(re.boss.epoch,2);
 const wrongLayer=E.update(snap(37,S.OUT,false,eBoss(true,[1320,475],[2,36],[fx(2,36,52)])));
 assert.deepEqual(alphaBoundary(wrongLayer),{inside:0,outside:0});
 const late=E.update(snap(38,S.IN,false,eBoss(true,[1320,475],[2,36],[fx(2,36,52)])));
 assert.equal(late.fx.length,0);
 V.boss={phaseOne:{staleOrInvalidRejected:src.length-f.fx.length,...alphaBoundary(f)},afterExit:alphaBoundary(exit),
   reentryAccepted:re.fx.length,wrongSurface:alphaBoundary(wrongLayer),afterReturningStale:alphaBoundary(late)};
}
{
 const fake={createCanvas,OffscreenCanvas:function(w,h){return createCanvas(w,h)},DOMMatrix,Path2D,Image,performance,setTimeout,clearTimeout};
 vm.createContext(fake);
 const scripts=[...lab.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x=>x[1]);assert.equal(scripts.length,3);new vm.Script(scripts[2]);
 vm.runInContext(scripts[0],fake);vm.runInContext(scripts[1],fake);
 assert.equal(typeof fake.createPurpleBellActors,'function');assert.equal(typeof fake.createPurpleBellScene,'function');
 assert.equal(typeof fake.createPurpleBellArt,'function');
 const scene=fake.createPurpleBellArt(layouts,{tileCacheLimit:0});const ca=drawCanvas(1120,540,c=>{
  c.scale(1.31,1.31);c.translate(-720,-130);
  const v={x:720,y:130,w:880,h:425,externalRoofPass:true};
  const s={surface:'outside',externalProps:true,windLevel:.6};
  scene.paintGround(c,v,1,s);scene.paintWorld(c,v,1,s);
  for(const f of scene.getDepthSprites(v,1,s))f.draw(c);
  for(const f of scene.getRoofSprites(v,1,s))f.draw(c);
 });
 const artBytes=ca.toBuffer('image/png');fs.writeFileSync(path.join(out,'cpu-doorview.png'),artBytes);
 V.actualScenery={assetIncluded:true,backgroundHash:sha(artBytes),noChromium:true};
}
{
 const E=Scene(layouts),d=Actors(layouts,config.bundle),can=Actors(layouts,config.bundle,{bossPresentation:'authored-front',batGroundedHover:true});
 const f=E.update(snap(61,S.IN,false,eBoss(true,[1320,463],[2,40],[])));
 const feed={simTick:61,surface:S.IN,purpleVisual:f};
 const w={id:'greatbell',x:1512,y:445,z:0,epoch:2,dirX:-1,dirY:0,action:'attack',actionProgress:.5,weakOpen:true,weakX:1510,weakY:418};
 assert.equal(d.pick(w,0,feed).kind,'legacy-required');const ok=can.pick(w,0,feed);
 assert.equal(ok.kind,'motion');assert.equal(ok.requestedDirection,'W');assert.equal(ok.presentationDirection,'S');
 assert.equal(ok.poseContract,'fixed-front-rig-purposefully-not-aim');
 const w0={...w,epoch:1};assert.equal(can.pick(w0,0,feed).kind,'hidden-by-visual-scope');
 const b={id:'bat',x:1077,y:197,z:4,dirX:.7,dirY:.7,action:'attack',actionProgress:.5};
 assert.equal(d.pick(b,0,feed).kind,'legacy-required');assert.equal(can.pick(b,0,feed).kind,'motion');
 assert.equal(can.pick({...b,z:7},0,feed).kind,'legacy-required');assert.equal(can.pick(b,0,feed).plan.drawEllipse[1],b.y);
 assert.equal(can.drawActor(createCanvas(10,10).getContext('2d'),w0,0,feed),true);
 R.explicitPresets={bossFixedFrontDoesNotRelabelW:true,batKnownZ4AbsorbedOnly:true,expiredBossBodySuppressed:true};
}
assert.equal(sha(JSON.stringify(layouts)),layoutDigest);
const rev=path.join(out,'unit-check.json');fs.writeFileSync(rev,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({verdict:report.verdict,actorFrames:Object.values(report.assets).reduce((s,a)=>s+a.framesWithRootGround,0),
  checks:Object.keys(R),battle:V.boss,out:rev}));

})().catch(e=>{console.error(e);process.exitCode=1});
