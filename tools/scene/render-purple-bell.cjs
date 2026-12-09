'use strict';
/* Native Canvas visual validation only; no input/portal lifecycle is run. */
const fs=require('node:fs'),p=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {createCanvas,loadImage,Path2D,DOMMatrix,Canvas,GlobalFonts}=require('@napi-rs/canvas');
Object.assign(global,{Path2D,DOMMatrix,OffscreenCanvas:Canvas});
const root=p.resolve(__dirname,'../..'),out=p.join(root,'qa/purple-scene'),src=p.join(root,'src/scene/purple-bell-art.js');
fs.mkdirSync(out,{recursive:true}); require(src);
const font=[process.env.RIPPLE_ZH_FONT,'/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'].find(a=>a&&fs.existsSync(a));
if(!font)throw Error('Set RIPPLE_ZH_FONT for preview HUD');
GlobalFonts.registerFromPath(font,'PurpleHUD');
const entries=process.argv.slice(2);
if(entries.length<2)throw Error('Usage: render-purple-bell.cjs <outside-json> <interior-json> [hero-asset-dir]');
const open=path=>JSON.parse(fs.readFileSync(path,'utf8')),layouts={outside:open(entries[0]),interior:open(entries[1])};
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
let atlas=null,hero=null;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const cam=(surface,x,y,W=960,H=540)=>{const l=layouts[surface].world;return {x:Math.min(l.width-W,Math.max(0,x-W*.5)),y:Math.min(l.height-H,Math.max(0,y-H*.5)),w:W,h:H,externalRoofPass:true};};
const stages=[
 ['outside','wind-overlook',947,848,'外岛风檐路台',{windLevel:.82}],
 ['outside','north-walk-door',1065,332,'外岛地牢实走门',{windLevel:.62}],
 ['outside','western-steps',427,410,'古钟西看台',{windLevel:.85}],
 ['interior','reverse-walk-door',259,899,'序厅南向回门',{}],
 ['interior','three-real-chimes',462,397,'低中高三钟实体大小',{bells:{last:'big-chime',pulse:.76}}],
 ['interior','paper-wall-closed',489,313,'暖白纸墙 合拢',{wall:{open:false,hinted:true}}],
 ['interior','paper-wall-open',489,313,'暖白纸墙 已开',{wall:{open:true}}],
 ['interior','resonance-colonnade',872,929,'共振柱与安静石廊',{}],
 ['interior','greatbell-entry',1251,465,'钟殿西口 门外',{bossActive:false}],
 ['interior','greatbell-inside',1367,453,'钟殿地面预警读色',{bossActive:true}],
];
function heroMark(c,x,y) {
    c.beginPath();c.ellipse(x+2,y+3,14,4,0,0,2*Math.PI);c.fillStyle='#48365173';c.fill();
    if(hero&&atlas){const f=atlas.directions.find(r=>r.direction==='NE')||atlas.directions[0],q=f.rect,z=f.pivot,k=.48;c.drawImage(hero,...q,x-z[0]*k,y-z[1]*k,q[2]*k,q[3]*k);}
    else{c.fillStyle='#c4b397';c.beginPath();c.rect(x-4,y-20,8,20);c.fill();}
}
function rr(c,x,y,w,h,r,fill){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();}
function hud(c,surface,name,v,x,y,ring){
    c.resetTransform();const w=v.w,h=v.h;
    if(ring){
      c.fillStyle='#ee8b513f';c.strokeStyle='#b5533c';c.lineWidth=2.4;c.setLineDash([9.7,5.3]);
      c.beginPath();c.ellipse(x-v.x+17,y-v.y+10,53,38,.01,0,6.29);c.fill();c.stroke();c.setLineDash([]);
    }
    rr(c,16,16,180,17,7,'#423856cf');rr(c,20,20,147,9,4,'#d58b81');rr(c,16,36,180,13,6,'#423856cf');rr(c,20,39,131,7,4,'#9fc0ac');
    rr(c,w/2-155,13,310,28,14,'#423856dd');
    c.font='14px PurpleHUD';c.textAlign='center';c.fillStyle='#fbebd4';c.fillText('紫钟岛     '+name,w/2,32);
    rr(c,w-119,14,103,67,10,'#423856d4');
    const m=layouts[surface],mw=84/m.world.width,mh=48/m.world.height,lx=w-109,ly=25;
    c.lineWidth=1.22;
    for(const e of m.corridors.filter(e=>e.type!=='secret-spur')){
      c.beginPath();
      for(const [i,[x,y]] of e.points.entries()){if(i)c.lineTo(lx+x*mw,ly+y*mh);else c.moveTo(lx+x*mw,ly+y*mh);}
      c.strokeStyle=e.type==='loop'?'#d6cfcb':'#e0ad98';c.stroke();
    }
    c.beginPath();c.arc(lx+x*mw,ly+y*mh,2.5,0,6.3);c.fillStyle='#ffe4ac';c.fill();
    rr(c,17,h-36,164,22,11,'#433952de');c.font='12px PurpleHUD';c.fillStyle='#f3e5d0';c.fillText('站位试摆    非实战',99,h-21);
    rr(c,w/2-85,h-43,170,24,12,'#e7cfc3d3');c.font='13px PurpleHUD';c.fillStyle='#56415a';c.fillText(surface==='outside'?'环境：外岛有风':'环境：地宫静声',w/2,h-27);
    for(const [x,y,r,s] of [[64,h-95,31,'移动'],[w-69,h-63,28,'斩'],[w-135,h-78,24,'闪'],[w-69,h-129,21,'查看']]){
       c.beginPath();c.arc(x,y,r,0,6.3);c.fillStyle='#6a567370';c.fill();c.strokeStyle='#f0ddbf83';c.lineWidth=1.1;c.stroke();
       c.font='13px PurpleHUD';c.fillStyle='#faf0d9';c.fillText(s,x,y+5);
    }
}
function draw(art,V,s,t,x,y,roofs=true){
   const buf=createCanvas(V.w,V.h),c=buf.getContext('2d');
   c.translate(-V.x,-V.y);art.paintGround(c,V,t,s);art.paintWorld(c,V,t,s);
   const parts=art.getDepthSprites({...V,externalRoofPass:roofs},t,s);
   if(Number.isFinite(x))parts.push({y,draw:c=>heroMark(c,x,y)});
   parts.sort((a,b)=>a.y-b.y).forEach(z=>z.draw(c));
   if(roofs)for(const d of art.getRoofSprites(V,t,s)){const [a,b,e,f]=d.fadeBounds;c.save();c.globalAlpha=Number.isFinite(x)&&x>a&&x<e&&y>b&&y<f?d.fadeAlpha:1;d.draw(c);c.restore();}
   art.paintAtmosphere(c,V,t,s);return buf;
}
async function file(c,n){fs.writeFileSync(p.join(out,n+'.webp'),await c.encode('webp',89));}
const clearTiles=async(art,side,timeout=90)=>{for(let j=0;j<timeout&&art.getTiming(side).queuedTiles;j++)await wait(22);return art.getTiming(side).queuedTiles;};
const norm=pts=>pts.filter(e=>e.type==='loop');
function measuredGeometry(art,side){
    const w=layouts[side].world, c=createCanvas(8,8).getContext('2d');let n=0,a=0,m=0;
    for(let y=0;y<w.height;y+=19)for(let x=1;x<w.width;x+=17){
        const d=art.debugSignedDistance(side,x,y);if(Math.abs(d)<.014)continue;n++;
        if(art.debugWalkMask(side,c,x,y)!==(d<0)){a++;m=Math.max(m,Math.abs(d));}
    }
    const main=norm(layouts[side].corridors),loopCount=main.length-(new Set(main.flatMap(x=>[x.a,x.b]))).size+1;
    assert(a===0||m<1,JSON.stringify({n,a,m}));assert.equal(loopCount,2);
    return {sampled:n,maskMismatch:a,largestMetricMismatch:m,cycleRank:loopCount};
}
function changePixels(a,b){let j=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])j++;return j;}
function windProbe(art,surface,x,y){
    const V=cam(surface,x,y),a=[];
    for(const t of [.22,2.96]){
       const q=createCanvas(V.w,V.h),c=q.getContext('2d');c.translate(-V.x,-V.y);
       art.paintWorld(c,V,t,{surface,windLevel:1});art.paintAtmosphere(c,V,t,{surface,windLevel:1});
       a.push(c.getImageData(0,0,V.w,V.h).data);
    } return changePixels(...a);
}
(async()=>{
   if(entries[2]){const a=entries[2];atlas=open(p.join(a,'hero-atlas.json'));hero=await loadImage(p.join(a,atlas.atlases.facing.file));}
   const art=createPurpleBellArt(layouts), full=createPurpleBellArt(layouts,{tileCacheLimit:45});
   const geom={},whole={},compose={};
   for(const s of ['outside','interior']){
      const W=layouts[s].world,V={x:0,y:0,w:W.width,h:W.height,externalRoofPass:true};
      draw(full,V,{surface:s,windLevel:.74},2.3);await clearTiles(full,s,150);
      await file(draw(full,V,{surface:s,windLevel:.74},2.3),'purple-'+s+'-world-1x');
      geom[s]=measuredGeometry(art,s);whole[s]=full.getTiming(s);
   }
   const stageReports=[];
   for(const [surface,name,x,y,label,props] of stages){
      const v=cam(surface,x,y),s={surface,...props},t=2.3,d=art.debugSignedDistance(surface,x,y);
      const at=performance.now(),first=draw(art,v,s,t,x,y);const post=performance.now();
      if(!compose[surface]){first.getContext('2d').getImageData(0,0,v.w,v.h);compose[surface]={drawIssueMs:post-at,forceReadBackMs:performance.now()-post};}
      await clearTiles(art,surface);
      const c=draw(art,v,s,t,x,y);hud(c.getContext('2d'),surface,label,v,x,y,name==='greatbell-inside');
      await file(c,'purple-'+name);
      assert(d<=-9,(surface,name,d));
      stageReports.push({surface,name,pin:[x,y],crop:v,groundDistance:d,label,representativeHud:true,notGameplay:true});
   }
   const wind={outsideChanged:windProbe(art,'outside',947,848),insideChanged:windProbe(art,'interior',407,329)};
   assert(wind.outsideChanged>30&&wind.insideChanged===0);
   const views=cam('interior',484,297),visible=art.getDepthSprites(views,1,{surface:'interior'}).map(e=>e.id),
     external=art.getDepthSprites(views,1,{surface:'interior',externalProps:{chimes:true,wall:true}}).map(e=>e.id);
   assert(visible.includes('big-chime')&&visible.includes('optional-white-foldwall'));
   assert(!external.includes('big-chime')&&!external.includes('optional-white-foldwall'));
   const I=art.getSurfaceInfo('interior'),O=art.getSurfaceInfo('outside');
   assert(I.chimes[0].rimWidth>I.chimes[1].rimWidth&&I.chimes[1].rimWidth>I.chimes[2].rimWidth);
   assert.deepEqual(O.walkDoor.xy,[1065,317]);assert.deepEqual(I.walkDoor.xy,[259,909]);
   const c={moduleSha256:digest(src),outsideMapSha256:digest(entries[0]),insideMapSha256:digest(entries[1]),
      instrument:'Native Canvas software, isolated design silhouette and HUD placement. Not Chromium/fps nor portal traversal.',
      visualOnly:true,geometry:geom,wind,firstCompose:compose,cache:{outside:art.getTiming('outside'),interior:art.getTiming('interior')},
      highCapacityQaCacheOnly:whole,surfaceInfo:{outside:O,interior:I},externalPropsFallbackSuppression:true,stageReports};
   fs.writeFileSync(p.join(out,'purple-scene-audit.json'),JSON.stringify(c,null,2)+'\n');
   console.log(JSON.stringify({geometry:geom,wind,cache:c.cache,stages:stages.length},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
