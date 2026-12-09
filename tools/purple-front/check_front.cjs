'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const own=path.resolve(__dirname,'../..'),ws=path.dirname(own);
const design=path.join(ws,'ripple-island-planning-work/src/world/plans'),world=path.join(ws,'ripple-m2-purple-world-work/src/world');
const shared=path.join(ws,'ripple-m2-front-work/src/ui/m2-front.js');
const file=path.join(own,'src/ui/purple-bell-front.js'), read=p=>JSON.parse(fs.readFileSync(p,'utf8')),
  sha=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const designHash={outside:'49517e62236412ab0206ec3044d6ac680bd43e01e08f0508ede3e10f2216b53f',
  interior:'97cc9992d04107cb724c59687a8110151230247fbf9dd5d93394128b9f3dece2'};
const layouts=Object.fromEntries(Object.keys(designHash).map(k=>{
  const f=path.join(design,'purple-bell-'+k+'.design.json');
  assert.equal(sha(f),designHash[k]);return [k,read(f)];
}));
const geo=path.join(world,'purple-geometry.js'),cfg=path.join(world,'purple-rules.json'),rule=read(cfg);
const {createPurpleGeometry}=require(geo);
const K=createPurpleGeometry(layouts,rule.portal);
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.freeze(x);Object.values(x).forEach(freeze);}return x;};
freeze(layouts);
require(shared);const create=require(file);
const mk=(width=144,height=88)=>{const a=[],m={width,height};
  const base={canvas:m,globalAlpha:1,measureText:t=>({width:Array.from(t).length*9})};
  const c=new Proxy(base,{get:(v,k)=>k in v?v[k]:(...x)=>{a.push([k,...x]);}});
  return {c,a,m};
};
const n=()=>({textContent:'',hidden:false,style:{},classList:{toggle(){}}}),hud={roomLabel:n(),hint:n(),bellLabel:n(),bossHud:n(),bossFill:n()};
const mini=mk(),front=create(layouts,{...hud,mapCanvas:{...mini.m,getContext:()=>mini.c}});
const expected={
 outside:{at:[1065,317],approachFacing:[0,-1],targetSurface:'interior',arrivalAt:[259,909],arrivalFacing:[0,-1]},
 interior:{at:[259,909],approachFacing:[0,1],targetSurface:'outside',arrivalAt:[1065,317],arrivalFacing:[0,1]}
};
const p=(surface,x,y,o={})=>freeze({surface,x,y,mode:'play',dirX:0,dirY:-1,region:surface==='interior'?'vestibule':'entrance',...o});
const fxy=(v,x,y)=>[x*v.scale+v.sx,y*v.scale+v.sy], eps=1e-7;
const eq=(a,b,t=eps)=>assert(Math.abs(a-b)<=t,JSON.stringify({a,b,t}));
function safe(v){
 const l=layouts[v.surface].world;
 assert(v.left>=8-eps&&v.top>=8-eps&&v.right<=l.width-8+eps&&v.bottom<=l.height-8+eps,JSON.stringify(v));
 eq(v.scale*v.w,v.screenW);eq(v.scale*v.h,v.screenH);
 const c=mk(390,844);front.apply(c.c,v,2);const a=c.a.find(a=>a[0]==='setTransform');
 eq(a[1],a[4]);eq(a[1],v.scale*2);
}
let cameraSamples=0,joins=0,ports=[];
for(const k of Object.keys(layouts)){
 const r=front.portalInfo(k),m=front.overviewModel(p(k,0,0));
 for(const [s,x] of Object.entries(expected[k]))assert.deepEqual(r[s],x);
 assert.equal(front.getSurfaceInfo(k).windGain,k==='outside'?1:0);
 assert.equal(m.roads.filter(r=>r.type==='loop').length,5);
 assert.equal(m.roads.filter(r=>r.bossSpur).length,k==='outside'?0:1);
 assert(m.roads.filter(r=>r.type==='loop').every(r=>!r.bossSpur));
 assert.equal(front.routes(p(k,0,0)).filter(r=>r.type==='loop').length,10);
 assert(!m.pads.some(r=>r.id==='secret'));
 const unlocked=front.overviewModel(p(k,0,0,{wall:{open:true}}));
 assert.deepEqual(m.roads.filter(r=>r.type==='loop'),unlocked.roads.filter(r=>r.type==='loop'));
 assert.equal(unlocked.roads.some(r=>r.type==='secret-spur'),k==='interior');
 const t=front.hintFor(p(k,...r.at));
 assert(t.includes(k==='outside'?'穿过石门':'步行返回'));assert(!/按|点选|传送/.test(t));
 assert.equal(front.hintFor(p(k,...r.at),'已有合法互动'),'已有合法互动');
 assert.equal(front.hintFor({...p(k,...r.at),mode:'pause'}),'');
 for(const off of [-11,0,11]){
  const [x,y]=r.at,d=r.approachFacing[1],actor={x:x+off,y:y-d*11,dirX:0,dirY:d};
  const w=K.walk(k,actor,0,d*22);
  assert.equal(w.surface,r.targetSurface);
  assert.equal(w.transfer.forwards,d<0?'north':'south');eq(w.transfer.offset,off);eq(actor.x,r.arrivalAt[0]+off);
  eq(actor.y,r.arrivalAt[1]+d*11);assert.equal(actor.dirY,d);
  const invalid=K.walk(k,{x:x+13,y:y-d*11},0,d*22);assert.equal(invalid.transfer,null);
  ports.push({surface:k,off,to:w.surface,facing:d});
 }
}
for(const [w,h] of [[844,390],[390,844],[896,414],[414,896],[320,568],[1280,720],[960,540],[360,800],[280,1024]]){
 const views={};
 for(const k of Object.keys(layouts)){
  const pr=front.portalInfo(k),[x,y]=pr.at;
  const s=p(k,x,y);
  views[k]=front.camera(s,w,h,1/60,{},s);safe(views[k]);cameraSamples++;
  const xy=fxy(views[k],x,y),sw=front.screenToWorld({x:xy[0],y:xy[1]});
  eq(sw.x,x);eq(sw.y,y);
  for(const dist of [38,61,105,174,175,179,252]){
   const a=p(k,x,y-pr.approachFacing[1]*dist*.78);
   const v=front.camera(a,w,h,1/60,{lookY:pr.approachFacing[1]},a);safe(v);cameraSamples++;
   const f=fxy(v,a.x,a.y);assert(f[0]>0&&f[0]<w&&f[1]>0&&f[1]<h);
  }
 }
 for(const k of Object.keys(layouts)){
  const g=front.portalInfo(k);
  const one=fxy(views[k],...g.at),two=fxy(views[g.targetSurface],...g.arrivalAt);
  eq(one[0],two[0]);eq(one[1],two[1]);eq(views[k].scale,views[g.targetSurface].scale);joins++;
 }
}
const sr=(x=430,y=335,o={})=>p('interior',x,y,{region:'echo-wing',...o});
for(const [id,label,hz,mark] of [['big-chime','大钟 · 低音',220,'低'],['mid-chime','中钟 · 中音',330,'中'],['small-chime','小钟 · 高音',495,'高']]){
 const s=sr(430,335,{bells:{last:id,pulse:.34,step:2}});
 assert.equal(front.bellText(s),label);assert.equal(front.lastNote(s).Hz,hz);
 assert.equal(front.bellText(sr(430,335,{bells:{last:id,pulse:.34,step:0}})),label);
 const c=mk(844,390),v=front.camera(s,844,390,1/60,{},s);front.drawGround(c.c,s,v);
 const a=c.a.filter(v=>v[0]==='fillText').map(v=>v[1]);
 assert.deepEqual(a,['低','中','高']);assert(a.includes(mark));
}
assert.equal(front.bellText(sr(430,335,{bells:{last:'__proto__',pulse:.8}})),'地牢 · 静室');
assert.equal(front.bellText(p('outside',200,400,{bells:{last:'small-chime',pulse:1}})),'外岛 · 海风');
assert.equal(front.bellText(sr(430,335,{bells:{last:'big-chime',pulse:0}})),'地牢 · 静室');
for(const [k,required,forbidden] of [['outside','入口','出口'],['interior','出口','入口']]){
 const a=mk(), s=p(k,...front.portalInfo(k).at,{wall:{open:false}});
 front.drawOverview(a.c,s);
 const t=a.a.filter(v=>v[0]==='fillText').map(v=>v[1]);assert(t.includes(required)&&!t.includes(forbidden)&&!t.some(x=>x.includes('密室')));
 a.a.length=0;
 front.drawOverview(a.c,s,{expanded:true,width:480,height:275});
 const more=a.a.filter(v=>v[0]==='fillText').map(v=>v[1]);
 assert(more.includes(k==='outside'?'门槛 · 步行进地牢':'出口 · 步行回外岛'));
 assert.equal(more.includes('大音钟殿 · 支路'),k==='interior');assert(!more.some(x=>x.includes('密室')));
 front.renderMini(s,4);
 assert(mini.a.some(v=>v[0]==='fillText'&&v[1]===required));
}
assert(front.hintFor(sr(1159,473)).includes('西门可退'));
assert(front.hintFor(sr(1299,465)).includes('从西门走回'));
let clip=0,f=mk();
for(const s of [sr(1140,465,{bossActive:true}),sr(1302,465,{bossActive:true,bossCleared:true}), p('outside',1302,465,{bossActive:true})])
 front.clipCombat(f.c,()=>{clip++;},s);
assert.equal(clip,0);
const s=sr(1310,465,{bossActive:true,bossHp:59,bossMaxHp:120});
front.clipCombat(f.c,()=>{clip++;},s);assert.equal(clip,1);
assert(f.a.some(x=>JSON.stringify(x)===JSON.stringify(['rect',1270,266,400,399])));
front.tick(s);assert(!hud.bossHud.hidden&&hud.bossFill.style.transform==='scaleX(0.4917)');
front.tick(p('outside',1310,465,{bossActive:true,bossHp:59,bossMaxHp:120}));assert(hud.bossHud.hidden);
f=mk();front.drawTransition(f.c,p('interior',259,909,{portal:{active:true,opacity:.9}}),{reducedMotion:true});assert.equal(f.a.length,0);
front.drawTransition(f.c,p('interior',259,909,{portal:{active:false,opacity:.9}}),{reducedMotion:false});assert.equal(f.a.length,0);
front.drawTransition(f.c,p('interior',259,909,{portal:{active:true,opacity:.9}}),{reducedMotion:false});assert(f.a.some(a=>a[0]==='fillRect'));
const report={verdict:'PASS',scope:'Node mathematical/drawing trace; no browser or complete gameplay',
 frontendSha256:sha(file),sharedSha256:sha(shared),geometrySha256:sha(geo),worldRulesSha256:sha(cfg),frozenLayoutHashes:designHash,
 cameraSamples,identicalDoorScreenAndScale:joins,physicalPortalSamples:ports,
 loopsPerSurface:5,alwaysWalkableMouthsPerSurface:10,drawChecks:['Chinese pitch labels + canonical sound identity','no secret before actual wall opens','exit readability at mini and overview sizes','boss side route distinct','no combat pixels outside arena','HUD only reflects active fight','optional pure canvas fade and reduced motion']};
fs.writeFileSync(path.join(own,'qa/purple-front/node-frontend.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
