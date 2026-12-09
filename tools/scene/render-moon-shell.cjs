/* Standalone fixed-camera stance/projection validation, not playable movement. 
   Uses native headless canvas to avoid changing shared Chromium performance runs.
   node tools/scene/render-moon-shell.cjs <same frozen JSON> [hero-atlas-directory] */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),p=require('node:path'),sha=require('node:crypto');
const nac=require('@napi-rs/canvas');
const {createCanvas,loadImage,Path2D,DOMMatrix,Canvas,GlobalFonts}=nac;
const font=[process.env.RIPPLE_ZH_FONT,'/usr/share/fonts/truetype/droid/DroidSansFallbackFull.ttf','/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'].find(path=>path&&fs.existsSync(path));
if(!font)throw Error('Set RIPPLE_ZH_FONT to a Chinese TTF/OTF/TTC to render reliable HUD labels.');
GlobalFonts.registerFromPath(font,'RippleHUD');
Object.assign(global,{Path2D,DOMMatrix,OffscreenCanvas:Canvas});
const root=p.resolve(__dirname,'../..'),out=p.join(root,'qa/moon-scene');
const scene=p.join(root,'src/scene/moon-shell-art.js');require(scene);
if(!process.argv[2])throw Error('Pass the exact moon-shell.design.json used for the scene.');
const file=p.resolve(process.argv[2]),map=JSON.parse(fs.readFileSync(file,'utf8'));
const dir=process.argv[3];const digest=f=>sha.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
fs.mkdirSync(out,{recursive:true});const sleep=t=>new Promise(r=>setTimeout(r,t));
let carrier=null,heroImage=null;
function hero(ctx,x,y){ 
    ctx.save();
    ctx.beginPath();ctx.ellipse(x+2,y+4,16,5.7,0,0,Math.PI*2);ctx.fillStyle='#51696666';ctx.fill();
    if(heroImage){
      const f=carrier.directions.find(r=>r.direction==='SE')||carrier.directions[0],r=f.rect,k=.49,z=f.pivot;
      ctx.drawImage(heroImage,...r,x-z[0]*k,y-z[1]*k,r[2]*k,r[3]*k);
    } else{
      // Visible position witness only -- not interpreted as the game's animated hero.
      ctx.fillStyle='#28606a';ctx.beginPath();ctx.ellipse(x,y-22,10,16,0,0,7);ctx.fill();
    }
    ctx.restore();
}
const ws=map.world;
const camera=(x,y,w=960,h=540)=>({x:Math.max(0,Math.min(ws.width-w,x-w*.5)),y:Math.max(0,Math.min(ws.height-h,y-h*.5)),w,h});
function painter(ctx,art,view,s,t,x,y,roofs=false){
    ctx.setTransform(1,0,0,1,-view.x,-view.y);
    art.paintGround(ctx,view,t,s);art.paintWorld(ctx,view,t,s);
    const d=art.getDepthSprites({...view,externalRoofPass:roofs},t,s);
    if(Number.isFinite(x))d.push({y,draw:c=>hero(c,x,y)});
    d.sort((a,b)=>a.y-b.y).forEach(z=>z.draw(ctx));
    if(roofs)for(const o of art.getRoofSprites(view,t,s)){
        ctx.save();
        const [a,b,c,d]=o.fadeBounds;
        ctx.globalAlpha=Number.isFinite(x)&&x>=a&&x<=c&&y>=b&&y<=d?o.fadeAlpha:1;
        o.draw(ctx);ctx.restore();
    }
    art.paintAtmosphere(ctx,view,t,s);
}
async function write(c,name,q=88){fs.writeFileSync(p.join(out,name+'.webp'),await c.encode('webp',q));}
function paintAt(art,view,s,t,x,y,roofs=false){
    const c=createCanvas(view.w,view.h),ctx=c.getContext('2d');
    painter(ctx,art,view,s,t,x,y,roofs);return c;
}
function representativeHud(c,name,tide,previewWarn,view,x,y){
    const ctx=c.getContext('2d');
    ctx.resetTransform();
    const w=c.width,h=c.height;
    const round=(a,b,f,g,r,fill,stroke=null)=>{
      ctx.beginPath();ctx.roundRect(a,b,f,g,r);ctx.fillStyle=fill;ctx.fill();
      if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
    };
    if(previewWarn){
       const gx=x-view.x+17,gy=y-view.y+3;
       // Fixed illustrative warning, never represented as live hazard logic.
       ctx.fillStyle='#ec875344';ctx.strokeStyle='#bb6441';ctx.lineWidth=2.4;ctx.setLineDash([11,5]);
       ctx.beginPath();ctx.ellipse(gx,gy,54,41,-.045,0,2*Math.PI);ctx.fill();ctx.stroke();ctx.setLineDash([]);
    }
    round(16,16,191,14,7,'#315c68','#a9c9bc');
    round(19,19,163,8,4,'#e08969');
    round(16,34,191,12,6,'#315c68','#a9c9bc');
    round(19,37,149,6,3,'#7bc5b2');
    round(w*.5-146,15,292,28,14,'#285464dc','#87b7b5');
    ctx.fillStyle='#fff5d4';ctx.font='13px RippleHUD';ctx.textAlign='center';
    ctx.fillText('月贝岛     '+name,w*.5,33.5);
    round(w-112,13,89,60,9,'#244b56e6','#bacfc2b8');
    const xi=w-104,yi=20,sx=71/map.world.width,sy=47/map.world.height;
    for(const e of map.corridors){
       if(e.type==='secret-spur')continue;
       ctx.beginPath(); for(const [i,[x,y]] of e.points.entries())i?ctx.lineTo(xi+x*sx,yi+y*sy):ctx.moveTo(xi+x*sx,yi+y*sy);
       ctx.strokeStyle=e.type==='loop'?'#c3e3c4':'#d8c08e';ctx.lineWidth=1.12;ctx.stroke();
    }
    ctx.beginPath();ctx.arc(xi+x*sx,yi+y*sy,2.45,0,6.4);ctx.fillStyle='#fff0bb';ctx.fill();
    round(18,h-35,163,22,11,'#234c58c7');
    ctx.font='12px RippleHUD';ctx.fillStyle='#fff5d3';ctx.fillText('站位试摆    非实战',100,h-20);
    round(w*.5-93,h-44,186,25,12,'#eedcb9df','#e6f1c97a');
    ctx.font='14px RippleHUD';ctx.fillStyle='#305367';ctx.fillText(tide>.5?'月贝潮位：高    干路仍开放':'月贝潮位：低    可选侧袋',w*.5,h-27);
    const ghost=(x0,y0,r,s)=>{
       ctx.beginPath();ctx.arc(x0,y0,r,0,6.3);ctx.fillStyle='#2c687d80';ctx.fill();ctx.strokeStyle='#f0edc989';ctx.lineWidth=1.15;ctx.stroke();
       ctx.fillStyle='#f8eed2';ctx.fillText(s,x0,y0+4);
    };
    ghost(68,h-101,35,'移动');ghost(w-56,h-60,31,'斩');ghost(w-124,h-78,25,'闪');ghost(w-56,h-129,25,'查看');
}
const frames=[
 ['market',275,980,'低潮集市',.12],['dry-lane',1029,727,'高水位干岩路',.96],['shell-terrace',428,503,'巨贝拱门脚底',.26,true],
 ['echo-under-shell',806,312,'回音贝洞壳下，透明层开启',.18,true],['secret-backfold',825,197,'背折梯侧支',.07,true],
 ['low-tide-pocket',950,861,'低潮可选侧袋',.08],['high-tide-pocket',950,861,'高水位对比，站位不变',.95],
 ['arena-gate',1245,555,'拍浪浅滩西门，与侧袋不同',.82],['arena-dry-refuge',1518,645,'斗场南角',.38],
];
(async()=>{
 if(dir){carrier=JSON.parse(fs.readFileSync(p.join(dir,'hero-atlas.json'),'utf8'));heroImage=await loadImage(p.join(dir,carrier.atlases.facing.file));}
 const full=createMoonShellArt(map,{tileCacheLimit:48});
 const V={x:0,y:0,w:ws.width,h:ws.height};
 const posterLow={tideLevel:.13,shortRain:0,secretOpen:true};
 paintAt(full,V,posterLow,1.5);
 let finalFull=full.getTiming();
 for(let i=0;i<155&&full.getTiming().queuedTiles>0;i++)await sleep(28);
 const plate=paintAt(full,V,posterLow,1.5);
 const qq=plate.getContext('2d');
 let mask=0,checked=0,worst=0;
 for(let y=0;y<ws.height;y+=23)for(let x=0;x<ws.width;x+=17){
    const d=full.debugSignedDistance(x,y);
    if(Math.abs(d)<.012)continue;checked++;
    if(full.debugWalkMask(qq,x,y)!==(d<0)){mask++;worst=Math.max(worst,Math.abs(d));}
 }
 // NAPI and browsers may differ in antialiasing under 1 px, but the mathematical path itself may not gain walkable regions.
 assert(mask===0||worst<1.1,JSON.stringify({mask,worst,checked}));
 await write(plate,'moon-world-1x');
 const art=createMoonShellArt(map);
 const firstV=camera(275,980);
 const timer=performance.now();
 // Measurement covers fresh allocation, procedural calls, forced raster read-back (CPU) separately.
 const first=paintAt(art,firstV,{tideLevel:.13},0,275,980);
 const firstIssued=performance.now()-timer;
 const r0=performance.now();first.getContext('2d').getImageData(0,0,firstV.w,firstV.h);const firstReadBack=performance.now()-r0;
 const stages=[];
 for(const [name,x,y,label,tide,roofs] of frames){
   const q=camera(x,y),s={tideLevel:tide,shortRain:name==='arena-dry-refuge'?1:0,secretOpen:true};
   paintAt(art,q,s,1.5,x,y,roofs);
   for(let i=0;i<69&&art.getTiming().queuedTiles;i++)await sleep(27);
   const c=paintAt(art,q,s,1.5,x,y,roofs);
   representativeHud(c,label,tide, name==='arena-dry-refuge',q,x,y);
   await write(c,'moon-'+name);
   stages.push({name,stance:[x,y],crop:q,label,level:tide,groundDistance:art.debugSignedDistance(x,y),roofFadeTest:Boolean(roofs),representativeHud:true,liveCombat:false,
                localDepthCount:art.getDepthSprites(q,1.5,s).length});
 }
 const protectedRoute=[[900,895],[1029,727],[1037,516],[908,400],[806,340]];
 const w=960,h=540,q=camera(950,861,w,h),lo=paintAt(art,q,{tideLevel:.08},1.5,950,861),
     hi=paintAt(art,q,{tideLevel:.95},1.5,950,861);
 const A=lo.getContext('2d'),B=hi.getContext('2d');
 let pixels=0,diff=0;
 for(let i=1;i<protectedRoute.length;i++){
    const a=protectedRoute[i-1],b=protectedRoute[i],d=Math.hypot(b[0]-a[0],(b[1]-a[1])/ws.yScale);
    for(let z=0;z<d;z+=2){
      const x=Math.round(a[0]+(b[0]-a[0])*z/d-q.x),y=Math.round(a[1]+(b[1]-a[1])*z/d-q.y);
      if(x<0||y<0||x>=w||y>=h)continue;
      const a0=A.getImageData(x,y,1,1).data,b0=B.getImageData(x,y,1,1).data;
      pixels++;if(a0.some((v,j)=>v!==b0[j]))diff++;
    }
 }
 assert(pixels>=90&&diff===0,JSON.stringify({pixels,diff}));
 const main=map.corridors.filter(e=>e.type==='loop');
 assert(main.length-new Set(main.flatMap(e=>[e.a,e.b])).size+1===2);
 assert(stages.every(x=>x.groundDistance<=-10));
 const bench={authority:'Design-plan geometry and art; no gameplay control, no true traversal proof.', engine:'@napi-rs/canvas software output, timings are CPU-only in Dot cloud.',
      mapSha256:digest(file),moduleSha256:digest(scene),world:art.worldData,wholeWorldPosterPx:[ws.width,ws.height],rasterizedMask:{confirmedChecked:checked,mismatch:mask,maxMetricMismatch:worst},
      dryLaneUnderDifferentTide:{pixels,diff},firstScene:{firstComposeWithOutputCanvasMs:firstIssued,forceReadbackMs:firstReadBack},visibleTileSchedule:art.getTiming(),
      fullProofCacheSetting:'48 subtiles for QA only', fullProofSchedule:full.getTiming(),stanceValidation:stages,heroArtActuallyUsed:Boolean(heroImage)};
 fs.writeFileSync(p.join(out,'moon-scene-audit.json'),JSON.stringify(bench,null,2)+'\n');
 console.log(JSON.stringify({checked,mask,worst,dryLanePixels:pixels,first:bench.firstScene,baked:bench.visibleTileSchedule,outputs:stages.length+1},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});
