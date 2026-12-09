/** Static full-world proof and actual offline player footage stills. No game state mutation. */
"use strict";
const nodepath=require('node:path'),fs=require('node:fs'),os=require('node:os'),{pathToFileURL}=require('node:url');
const pw=require('playwright'),assert=require('node:assert/strict');
const root=nodepath.resolve(__dirname,'../..');
const base=process.argv[2]||nodepath.join(root,'dist/ripple-island-m2-scene.html');
const out=nodepath.join(root,'qa');fs.mkdirSync(out,{recursive:true});
function gameCandidate(){
    const text=fs.readFileSync(base,'utf8'),token='/* M2_WORLD_QA_HOOK */';
    assert(text.includes(token));
    const input=text.replace(token,'window.__sceneQA=()=>({x:p.x,y:p.y,room,mode,h:p.hp,clock,view:m2View().view,art:!!m2Art});');
    const p=nodepath.join(root,'misc','camera-qa.local.html');fs.writeFileSync(p,input);return p;
}
async function drawOverview(context){
    const html=fs.readFileSync(base,'utf8');
    const exp=html.indexOf('globalThis.MORNING_MOSS_LAYOUT=');
    const json=JSON.parse(html.slice(exp).split('\n')[0].replace('globalThis.MORNING_MOSS_LAYOUT=','').replace(/;$/,''));
    const js=fs.readFileSync(nodepath.join(root,'src/scene/morning-moss-art.js'),'utf8');
    const name=nodepath.join(root,'misc','same-scale-overview.local.html');
    fs.writeFileSync(name,`<!doctype html><meta charset="utf-8"><body style="margin:0;background:#306e78"><canvas id="atlas" width="1600" height="1200"></canvas><script>const MAP=${JSON.stringify(json)}; ${js} const art=createMorningMossArt(MAP); const C=document.getElementById('atlas'),ctx=C.getContext('2d',{willReadFrequently:true}),view={x:0,y:0,w:C.width,h:C.height}; const T=5.2; art.paintGround(ctx,view,T);art.paintWorld(ctx,view,T);art.getDepthSprites(view,T).sort((a,b)=>a.y-b.y).forEach(z=>z.draw(ctx));art.paintAtmosphere(ctx,view,T);window.W=art.worldData;window.foamT=0;</script>`);
    const p=await context.newPage();await p.setViewportSize({width:1600,height:1200});await p.goto(pathToFileURL(name).href);
    await p.waitForFunction(()=>window.W);
    const topology=await p.evaluate(()=>{
        const a=createMorningMossArt(MAP),Y=MAP.world.yScale;
        // Footprint edge exactness, unrelated to collision lifecycle.
        const disk=(t,x,y)=>Math.hypot(x-t.anchor[0],(y-t.anchor[1])/Y)-t.walkPad.radius;
        const rect=(t,x,y)=>{const [l,q,r,b]=t.walkPad.bounds;
            if(x>=l&&x<=r&&y>=q&&y<=b)return -Math.min(x-l,r-x,(y-q)/Y,(b-y)/Y);
            return Math.hypot(x-Math.max(l,Math.min(r,x)),(y-Math.max(q,Math.min(b,y)))/Y);};
        const ref=(x,y)=>{
            let v=Math.min(...Object.values(MAP.regions).map(t=>(t.walkPad.shape==='disk'?disk:rect)(t,x,y)));
            for(const c of MAP.corridors)for(let i=1;i<c.points.length;i++){
                const [ax,ay]=c.points[i-1], [bx,by]=c.points[i],dx=bx-ax,dy=(by-ay)/Y;
                const t=Math.max(0,Math.min(1,((x-ax)*dx+((y-ay)/Y)*dy)/(dx*dx+dy*dy)));
                const nx=ax+t*dx,ny=ay+t*dy*Y;
                v=Math.min(v,Math.hypot(x-nx,(y-ny)/Y)-c.width*.5);
            }
            return v;
        };
        let n=0,e=0;
        for(let y=0;y<1200;y+=17)for(let x=0;x<1600;x+=13){e=Math.max(e,Math.abs(a.debugSignedDistance(x,y)-ref(x,y)));n++;}
        const wf=a.getDepthSprites({x:630,y:148,w:180,h:163},1.0).find(x=>x.id==='cove-water-curtain');
        const mask=document.createElement('canvas');mask.width=1600;mask.height=1200;
        const c=mask.getContext('2d',{willReadFrequently:true});
        a.paintGround(c,{x:0,y:0,w:1600,h:1200},0);
        const [l,u,r,d]=MAP.encounter.zone,checksum=im=>Array.from(im.data).reduce((a,b)=>(a+b)>>>0,0);
        const before=checksum(c.getImageData(l,u,r-l,d-u));
        a.paintAtmosphere(c,{x:0,y:0,w:1600,h:1200},1.3);
        const after=checksum(c.getImageData(l,u,r-l,d-u));
        return {sampleCount:n,maxDistanceDelta:e,arenaMistPixelSumUnchanged:before===after,curtainSortY:wf?.y};
    });
    assert(topology.sampleCount>8000&&topology.maxDistanceDelta<1e-7);
    assert(topology.arenaMistPixelSumUnchanged&&Number.isFinite(topology.curtainSortY));
    const wm=await p.evaluate(()=>window.W);
    const data=await p.evaluate(()=>document.querySelector('canvas').toDataURL());
    fs.writeFileSync(nodepath.join(out,'m2-world-1x.png'),Buffer.from(data.split(',')[1],'base64'));
    await p.close();
    return {...wm,topology};
}
async function gameWalk(context){
    const p=await context.newPage();const err=[],remote=[];p.on('pageerror',e=>err.push(e.message));p.on('request',r=>{if(r.url().startsWith('http'))remote.push(r.url())}); 
    await p.setViewportSize({width:1160,height:668});await p.goto(pathToFileURL(gameCandidate()).href);
    await p.getByRole('button',{name:'踏上晨苔岛'}).click();
    await p.waitForFunction(()=>{const q=window.__sceneQA?.();return q&&q.art&&q.mode==='play'});
    const pts=await p.evaluate(()=>MORNING_MOSS_LAYOUT.corridors);
    const read=()=>p.evaluate(()=>window.__sceneQA());
    const snaps=[];
    const snap=async id=>{
        await p.waitForTimeout(250);
        await p.screenshot({path:nodepath.join(out,'m2-walk-'+id+'.png')});
        const q=await read();snaps.push({id,...q});
        console.log('VIEW',id,q.x.toFixed(2),q.y.toFixed(2),q.room);
    };
    async function go(x,y,near=19){
        for(let i=0;i<90;i++){
            const q=await read();
            assert.equal(q.mode,'play');
            if(Math.hypot(q.x-x,(q.y-y)/.78)<near)return;
            const dx=x-q.x,dy=y-q.y;
            const ds=[];
            if(Math.abs(dx)>near*.48) ds.push(dx>0?'d':'a');
            if(Math.abs(dy)>near*.38) ds.push(dy>0?'s':'w');
            if(!ds.length)return;
            for(const k of ds)await p.keyboard.down(k);
            await p.waitForTimeout(Math.min(390,Math.max(62,Math.hypot(dx,dy/.78)*5.72)));
            for(const k of ds)await p.keyboard.up(k);
        }
        throw Error('Real movement stalled toward '+[x,y]+' current='+JSON.stringify(await read()));
    }
    await snap('dock');
    for(const n of ['dock-grove','grove-mist','mist-cove']){
        const a=pts.find(z=>z.id===n);
        for(const [i,pt] of a.points.slice(1).entries()){
            await go(...pt,n==='mist-cove'?16:23);
            if(n==='dock-grove'&&i===1)await snap('wood-bridge');
            if(n==='mist-cove'&&i===0)await snap('water-curtain');
            if(n==='mist-cove'&&i===1){await go(672,229,11);await snap('behind-water-curtain');}
        }
        await snap(a.b);
    }
    const cv=pts.find(z=>z.id==='mist-cove');
    for(const k of cv.points.slice(0,-1).reverse())await go(...k,18);
    for(const k of pts.find(z=>z.id==='mist-arena').points.slice(1,5))await go(...k,19);
    await snap('arena');
    assert.equal(snaps.find(s=>s.id==='cove').room,'cove');
    assert.equal(snaps.find(s=>s.id==='arena').room,'arena');
    assert.deepEqual(err,[]);assert.deepEqual(remote,[]);
    await p.close();return {snaps,requestCount:0,pageErrors:0,positionReadOnly:true};
}
(async()=>{
    let launch={};
    if(process.env.RIPPLE_SPARTICUZ_MODULE){const {default:c}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);launch={channel:undefined,executablePath:await c.executablePath(),args:[...c.args,'--disable-accelerated-2d-canvas']};}
    else if(process.env.RIPPLE_CHROMIUM){launch={executablePath:process.env.RIPPLE_CHROMIUM};}
    const br=await pw.chromium.launch({headless:true,...launch});
    try{
        const ctx=await br.newContext({hasTouch:true,offline:true});
        const r=await drawOverview(ctx);console.log('ART',r);
        if(process.env.OVERVIEW_ONLY==='1')return;
        const walk=await gameWalk(ctx);
        fs.writeFileSync(nodepath.join(out,'m2-scene-smoke.json'),JSON.stringify({art:r,...walk},null,2)+'\n');
    }finally{await br.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
