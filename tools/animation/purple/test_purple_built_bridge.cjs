'use strict';
/* Verify the integrated local HTML's real art bytes, front camera and fixed tick actor seam without
   opening another browser or rewriting the game's entry point. */
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const {createCanvas,loadImage,DOMMatrix,Path2D}=require('@napi-rs/canvas');
const own=path.resolve(__dirname,'../../..');
const src=path.resolve(process.argv[2]||own+'/../ripple-m2-purple-world-work');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const read=(p)=>fs.readFileSync(p,'utf8');
const resolve=(v,d)=>path.resolve(v||d);
const htmlFile=resolve(process.argv[3],src+'/dist/ripple-purple-bell-local.html');
const buildFile=resolve(process.argv[4],src+'/qa/world/purple-build.json');
const out=resolve(process.argv[5],own+'/qa/animation/purple/actual-built-bridge.json');
const sourceOptions={
 shared:resolve(process.argv[6],own+'/../ripple-m2-front-work/src/ui/m2-front.js'),
 front:resolve(process.argv[7],own+'/../ripple-m2-purple-front-work/src/ui/purple-bell-front.js'),
 scenery:resolve(process.argv[8],own+'/../ripple-m2-purple-scene-work/src/scene/purple-bell-art.js'),
 bridge:resolve(process.argv[9],own+'/dist/purple-bell-visual-bridge.js'),
 geometry:src+'/src/world/purple-geometry.js',mechanics:src+'/src/game/purple-mechanics.js',runtime:src+'/src/game/purple-runtime.js'
};
(async()=>{
 const raw=fs.readFileSync(htmlFile),html=raw.toString(),receipt=JSON.parse(read(buildFile));
 assert.equal(sha(raw),receipt.builtSha256,'report and HTML SHA are different');
 assert.equal(raw.length,receipt.bytes);
 const data=[...html.matchAll(/^globalThis\.RIPPLE_PURPLE_(?:LAYOUTS|RULES|ATLASES|COURIER)=.*;$/gm)];
 // The first config may follow the script tag.
 if(data.length===3){const first=html.match(/(?<=<script>)globalThis\.RIPPLE_PURPLE_LAYOUTS=[^\n]+;/);if(first)data.unshift(first);}
 assert.equal(data.length,4);
 const canvasProxy=(c)=>new Proxy(c,{get(o,n){if(n==='drawImage')return (im,...vel)=>o.drawImage(im?.decodedNative||im,...vel);const t=o[n];return typeof t==='function'?t.bind(o):t;},
   set(o,n,v){o[n]=v;return true}});
 const ctx={performance,console,DOMMatrix,Path2D,setTimeout,clearTimeout,OffscreenCanvas:function(w,h){return createCanvas(w,h);}};
 vm.createContext(ctx);
 for(const d of data)vm.runInContext(d[0],ctx);
 const L=ctx.RIPPLE_PURPLE_LAYOUTS,Q=ctx.RIPPLE_PURPLE_RULES,B=ctx.RIPPLE_PURPLE_ATLASES,ims={},assetRows={};
 assert.equal(Object.keys(B).length,4);
 for(const [k,v] of Object.entries(B)){
   const blob=Buffer.from(v.image.split(',')[1],'base64');assert.equal(sha(blob),receipt.sourceActorWebP[k].sha256);
   const i=await loadImage(blob);ims[v.image]=i;
   assetRows[k]={sha256:sha(blob),width:i.width,height:i.height,byteCount:blob.length};
 }
 ctx.Image=class ImageForLoadedWebP{
    set src(s){this.decodedNative=ims[s];this.complete=!!this.decodedNative;this.naturalWidth=this.decodedNative?.width||0;this.naturalHeight=this.decodedNative?.height||0;}
 };
 const verified={};
 for(const [k,p] of Object.entries(sourceOptions)){
   let s=read(p);if(k==='runtime')s=s.replace('/* PURPLE_CONTROLS_SLOT */',read(src+'/src/game/purple-controls.inc.js'));
   assert(html.includes(s),k+' byte content missing in this exact HTML');
   const m=receipt.moduleSha256[path.basename(p)];if(m)assert.equal(sha(s),m,k+' module SHA');
   verified[k]=sha(s);
   if(k!=='runtime')vm.runInContext(s,ctx);
 }
 const runtime=read(sourceOptions.runtime);
 assert(runtime.includes("createPurpleBellActors(L,G.RIPPLE_PURPLE_ATLASES,{batGroundedHover:true,bossPresentation:'authored-front'})"));
 assert(runtime.includes("visualFrame=visual.update(s,events);"));
 assert(runtime.includes("current,purpleVisual:visualFrame"));
 assert(runtime.includes("const stack=art.getDepthSprites"));
 assert(runtime.includes("effects(s,'boss',true)"));
 const staged=ctx.createPurpleBellActors(L,B,{batGroundedHover:true,bossPresentation:'authored-front'});
 assert.equal(staged.inspect().decoded.length,4);
 const front=ctx.createPurpleBellFront(L,{}),art=ctx.createPurpleBellArt(L,{tileCacheLimit:0});
 const save=(surface,x,y)=>({schema:Q.save.schema,surface,x,y,flags:{},dirX:0,dirY:-1});
 const planner=ctx.PurpleBellScene;
 const scenario=(ss)=>{
   const game=ctx.createPurpleBellMechanics(L,Q,{saved:ss}),vis=ctx.createPurpleBellScene(L);
   let state=game.stage(),vf=vis.update(state),last=null;
   const frames=[],notes=[];
   function tick(i,vp){
     game.step(i);state=game.stage();
     const ev=game.drainEvents();
     for(const e of ev)if(e.type==='portal-crossed'&&last)e.fromView={x:last.x,y:last.y,zoom:last.scale,ox:0,oy:0};
     vf=vis.update(state,ev);
     if(vp){
       const v=front.camera(state,...vp,1/60,{moving:Math.min(1,state.moving/151),lookX:state.dirX,lookY:state.dirY,reset:!last},state);
       for(const e of ev)if(e.type==='portal-crossed'&&last){
          assert(vf.portal,'compiled scene accepted paired portal event');
          const p=(p,co)=>planner.project(p,{x:co.x,y:co.y,zoom:co.scale});
          const a=p(e.fromFoot,last),b=p(e.toFoot,v),u=p(e.footEnd,v);
          notes.push({tick:state.simTick,from:e.fromSurface,to:e.toSurface,facing:e.facing,
            screenThresholdPx:Math.hypot(a[0]-b[0],a[1]-b[1]),screenNextGroundPx:Math.hypot(a[0]-u[0],a[1]-u[1])});
       }
       last=v;
     }
     return {s:state,f:vf,frameState:{...state,purpleVisual:vf},events:ev};
   }
   return {tick,read:()=>({s:state,f:vf,frameState:{...state,purpleVisual:vf}}),frames,notes};
 };
 let portals=[];
 for(const vp of [[932,430],[430,932]]){
    const d=scenario(save('outside',1067,338));d.tick({},vp);
    for(let i=0;i<30&&d.read().s.surface==='outside';i++)d.tick({y:-1},vp);
    assert.equal(d.read().s.surface,'interior');
    for(let i=0;i<42&&d.read().s.surface==='interior';i++)d.tick({y:1},vp);
    assert.equal(d.read().s.surface,'outside');
    assert.equal(d.notes.length,2);assert(d.notes.every(x=>x.screenThresholdPx<1e-6&&x.screenNextGroundPx<18));
    portals.push({viewport:vp,transfers:d.notes});
 }
 // Check the real composite uses native authored props (not the standalone demo paint pass).
 const bellGame=scenario(save('interior',...L.interior.pins['big-chime'].xy));
 const baseBell=bellGame.read(),hitBell=bellGame.tick({act:true});
 const hits=hitBell.events.filter(e=>e.type==='chime-struck');assert.equal(hits.length,1);
 assert.equal(hits[0].frequencyHz,Q.bells.pitch['big-chime']);
 const props={};
 for(const k of ['big-chime','mid-chime','small-chime']){
   const pix=(r)=>{
    const view={x:314,y:223,w:156,h:166,externalRoofPass:true};
    const entry=art.getDepthSprites(view,r.s.t,r.s).find(x=>x.id===k);assert(entry);
    const cv=createCanvas(156,166),zx=cv.getContext('2d');zx.translate(-view.x,-view.y);entry.draw(zx);
    return sha(zx.getImageData(0,0,156,166).data);
   };
   props[k]={actualPixelsMove:pix(baseBell)!==pix(hitBell)};
   assert.equal(props[k].actualPixelsMove,k==='big-chime');
 }
 assert.equal(hitBell.s.wall.open,false);assert.equal(hitBell.f.wallOpen,false);
 const proofPoint=(row,id)=>{
   const a=row.s.actors.find(x=>x.id===id),p=staged.pick(a,row.s.t,row.frameState);return {a,p};
 };
 const a=scenario(save('interior',483,391));
 const npc=a.tick({act:true});const A=proofPoint(npc,'tone-deaf-bell');
 assert.equal(A.p.sourcePhase,'story');assert(A.p.plan);
 const npcCanvas=createCanvas(260,190),cn=canvasProxy(npcCanvas.getContext('2d'));
 cn.translate(130-A.a.x,158-A.a.y);assert(staged.drawActor(cn,A.a,npc.s.t,npc.frameState));
 const alphaCount=(cv)=>cv.getContext('2d').getImageData(0,0,cv.width,cv.height).data.reduce((n,v,i)=>n+(i%4===3&&v>0),0);
 const opaqueNPC=alphaCount(npcCanvas);assert(opaqueNPC>1000,'NPC alpha pixels '+opaqueNPC);
 const d=scenario(save('interior',1246,465));
 for(let i=0;i<37;i++)d.tick({x:1});
 let row=d.read(),phase='none',sp=[],active=null;
 for(let i=0;i<140&&sp.length<4;i++){
   row=d.tick({});if(!row.s.encounter.active)break;
   const r=proofPoint(row,'greatbell');if(r.a.action==='telegraph'&&r.p.frame&&sp.at(-1)?.frame!==r.p.frame.index){
      phase=r.a.phase;sp.push({tick:row.s.simTick,index:r.p.frame.index,frame:r.p.frame.index,yaw:r.p.frame.yawDeg,requested:r.p.requestedDirection});
      active={row,r};
   }
 }
 assert(active&&sp.length===4);assert.equal(phase,'telegraph');
 const king=createCanvas(460,430),kc=canvasProxy(king.getContext('2d'));
 const z=L.interior.encounter.zone;kc.translate(-z[0]+20,-z[1]+10);
 assert(staged.drawActor(kc,active.r.a,active.row.s.t,active.row.frameState));
 const n=alphaCount(king);assert(n>1500);
 for(let i=0;i<155&&d.read().s.encounter.active;i++)d.tick({x:-1});
 const retreat=d.read();
 assert(!retreat.s.encounter.active);
 assert(!retreat.s.actors.some(x=>x.id==='greatbell'));assert(!retreat.s.effects.some(f=>f.scope==='boss'));
 const corpse=createCanvas(460,430),cc=canvasProxy(corpse.getContext('2d'));cc.translate(-z[0]+20,-z[1]+10);
 assert(staged.drawActor(cc,active.r.a,retreat.s.t,retreat.frameState));
 assert.equal(alphaCount(corpse),0);
 const dataOut={verdict:'PASS',mode:'Read-only exact candidate bytes in isolated CPU VM + Canvas; no additional Chromium.',
   htmlSha256:sha(raw),bytes:raw.length,verifiedModules:verified,sourceActors:assetRows,actualFrontPortals:portals,realBellArtAfterOneNativeStrike:props,
   npcStory:{blenderSourceFrame:A.p.frame.sourceBlenderFrame,alphaPixels:opaqueNPC},greatbell:{activePhase:phase,motionFrames:sp,
   alphaWhilePresent:n,alphaAfterExitWithForcedOldBody:0,nativeEffectsAfterExit:0},
   noForeignReference:!/<script[^>]+src=|<img[^>]+src=|\.(gif|mp4)("|')/i.test(html),untouched:digestAgain()};
 function digestAgain(){return sha(fs.readFileSync(htmlFile))===sha(raw);}
 assert(dataOut.untouched&&dataOut.noForeignReference);
 fs.writeFileSync(out,JSON.stringify(dataOut,null,2)+'\n');
 console.log(JSON.stringify(dataOut,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
