/* Chromium projection smoke test for the standalone scene, not the game runtime. */
'use strict';
const fs=require('node:fs'),p=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const root=p.resolve(__dirname,'../..'),scenePath=p.join(root,'src/scene/moon-shell-art.js'),out=p.join(root,'qa/moon-scene'),work=p.join(root,'private');
fs.mkdirSync(work,{recursive:true});fs.mkdirSync(out,{recursive:true});
const map=JSON.parse(fs.readFileSync(p.resolve(process.argv[2]),'utf8')),src=fs.readFileSync(scenePath,'utf8'); 
const fixture=p.join(work,'moon-local-browser.html'); 
const preview=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>月贝场景试摆</title><style>body{margin:0;background:#31697c}canvas{width:960px;height:540px;} #hud{position:fixed;top:12px;left:33%;font:14px system-ui;background:#2f5464;color:#f7e9cb;border:1px solid #5e9394;border-radius:20px;padding:5px 20px}#status{position:fixed;bottom:10px;left:8px;font:12px system-ui;color:#fff1d2;background:#2c5a6a;padding:5px 12px;border-radius:18px}</style>
<canvas id="surface" width="960" height="540"></canvas><div id="hud">月贝场景 · 技术试摆</div><div id="status">纯场景 · 冻结地图／未接正式玩法</div>
<script>
${src}
const map=${JSON.stringify(map)};
const ctx=document.querySelector('#surface').getContext('2d',{willReadFrequently:true}); const art=createMoonShellArt(map); window.instance=art;
const far=(x,y)=>({x:Math.max(0,Math.min(820,x-480)),y:Math.max(0,Math.min(760,y-270)),w:960,h:540,externalRoofPass:true});
window.frame=(spot,level)=>{const [x,y,txt]=spot,v=far(x,y),q={tideLevel:level,secretOpen:true,shortRain:0};window.v=v;window.stepped=spot;
ctx.setTransform(1,0,0,1,-v.x,-v.y);
art.paintGround(ctx,v,1.5,q);art.paintWorld(ctx,v,1.5,q);
const ds=art.getDepthSprites(v,1.5,q);
ds.push({y,draw(cc){cc.beginPath();cc.ellipse(x,y,12,6,0,0,6.29);cc.fillStyle='#54485b9d';cc.fill();
cc.beginPath();cc.moveTo(x,y);cc.lineTo(x,y-31);cc.lineWidth=4;cc.strokeStyle='#324b60';cc.stroke();cc.beginPath();cc.arc(x,y-31,6,0,6.3);cc.fillStyle='#ffdaab';cc.fill();}});
ds.sort((a,b)=>a.y-b.y).forEach(z=>z.draw(ctx));
for(const z of art.getRoofSprites(v,1.5,q)){const[a,b,c,d]=z.fadeBounds;ctx.save();ctx.globalAlpha=x>a&&x<c&&y>b&&y<d?z.fadeAlpha:1;z.draw(ctx);ctx.restore();}
art.paintAtmosphere(ctx,v,1.5,q);
document.getElementById('hud').textContent=txt;return ds.length;};
window.frame([275,980,'月贝沙洲 · 站位投影'],.16);window.ready=true;
</script>`;
fs.writeFileSync(fixture,preview);
const positions=[
 ['market',[275,980,'月贝岛 · 沙洲集市'],.16],['echo',[806,312,'月贝岛 · 回音贝洞上盖'],.14],
 ['dry-high',[1029,727,'月贝岛 · 高潮干岩线'],.96],['west-gate',[1245,555,'月贝岛 · 西口珊瑚桩'],.13],
];
(async()=>{
 const path=process.env.RIPPLE_CHROMIUM, mod=process.env.RIPPLE_SPARTICUZ_MODULE;
 const software=Boolean(mod)||process.env.RIPPLE_SOFTWARE_2D==='1';
 let settings={headless:true,...(path?{executablePath:path}:{}),args:software?['--disable-accelerated-2d-canvas','--disable-gpu']:[]};
 if(mod){const {default:c}=await import(pathToFileURL(mod).href);settings={headless:true,executablePath:await c.executablePath(),args:[...c.args, '--disable-accelerated-2d-canvas']};}
 const b=await chromium.launch(settings);
 try{
    const c=await b.newContext({hasTouch:true,offline:true,viewport:{width:960,height:540}});
    const q=await c.newPage(),errors=[],http=[];
    q.on('pageerror',e=>errors.push(e.message));q.on('request',r=>{if(r.url().startsWith('http'))http.push(r.url());});
    await q.goto(pathToFileURL(fixture).href);await q.waitForFunction(()=>window.ready,{},{timeout:15000});
    const evidence=[];
    for(const [id,x,t] of positions){
       await q.evaluate(([x,t])=>window.frame(x,t),[x,t]);
       await q.waitForFunction(()=>window.instance.getTiming().queuedTiles===0,{},{timeout:15000});
       const r=await q.evaluate(([x,t])=>{
          const count=window.frame(x,t),a=window.instance.getTiming();
          const s=document.getElementById('surface'),data=s.toDataURL('image/webp',.89);
          return {count,a,data};
       },[x,t]);
       assert(r.data.startsWith('data:image/webp;base64,'));
       // Native HUD art evidence is stored separately and identified as stance-only.
       const dest=p.join(out,'moon-browser-'+id+'.webp');fs.writeFileSync(dest,Buffer.from(r.data.split(',')[1],'base64'));
       evidence.push({id,stance:x,t,depthItems:r.count,...r.a});
    }
    assert.deepEqual(errors,[]);assert.deepEqual(http,[]);
    assert(evidence.every(a=>a.cachetiles<=22&&a.wholeWorldRasterAllocated===false));
    fs.writeFileSync(p.join(out,'moon-browser-audit.json'),JSON.stringify({
        status:'CHROMIUM_ART_ONLY',viewport:[960,540],hasTouch:true,offline:true,
        software2DOnCloud:software,exactInput:p.basename(process.argv[2]),
        excludes:'No gameplay or movement; headless stance with depth pole, native hero and HUD references are separate.',
        pageErrors:0,externalRequests:0,positions:evidence},null,2)+'\n');
    console.log(JSON.stringify(evidence.map(({id,firstSceneSetupCpuMs,firstGroundCpuMs,latestGroundCpuMs,tilePassCpuP95Ms,tilePassCpuMaxMs})=>({id,firstSceneSetupCpuMs,firstGroundCpuMs,latestGroundCpuMs,tilePassCpuP95Ms,tilePassCpuMaxMs}))));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
