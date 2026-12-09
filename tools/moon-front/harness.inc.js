/* Input-preserving temporary harness, activated only by the dedicated QA packer. */
const mockMoon=/* MOON_FIXTURE_LAYOUT */null;
const qmDry=globalThis.createM2Kernel({...mockMoon,
  regions:Object.fromEntries(Object.entries(mockMoon.regions).filter(([k])=>k!=='tide-hide')),
  corridors:mockMoon.corridors.filter(e=>e.type!=='tide-spur')});
const qmWet=globalThis.createM2Kernel(mockMoon);
let moonTidePhase='high',moonOnlyExit=false,moonBranch=false,moonCoveSeen=false,mCamReset=true,mViewTime=0;
const moonVisited=new Set(), frontMoonQA=createMoonShellFront(mockMoon,{canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message'),hud:$('hud'),oceanTexture:true});
let moonArtQA=null;
const mwY=mockMoon.world.yScale;
function qaMoonState(){
 let label='road';
 for(const [id,r] of Object.entries(mockMoon.regions)){
   if(qmWet.padContains(id,p.x,p.y)){label=id;break}
 }
 if(mode==='play'){
   if(label!=='road')moonVisited.add(label);
   if(label==='secret')moonCoveSeen=true;
 }
 return {x:p.x,y:p.y,mode,region:label,t:clock,seen:[...moonVisited],dirX:p.dirX,dirY:p.dirY,secretSeen:moonCoveSeen,
   bossActive:label==='duel',bossCleared:false,tide:{phase:moonTidePhase,branchOpen:moonBranch,egress:moonOnlyExit,inside:label==='tide-hide',
     level:moonTidePhase==='high'?.92:.17,area:mockMoon.tide.area}};
}
function setQATide(n,egress=false){
 moonTidePhase=n;moonOnlyExit=egress;moonBranch=n==='low'||egress;refreshHUD();
}
const fmOldRestore=restoreRoom;
restoreRoom=function(){
 fmOldRestore('dock',258,915);[p.x,p.y]=mockMoon.pins.start.xy;
 m2Grove.length=0;mobs=[];room='dock';save.sound=false;mCamReset=true;moonVisited.clear();moonCoveSeen=false;
};
m2Position=function(a,x,y){
 const body=moonBranch?qmWet:qmDry;body.movePlayer(a,x,y,10);
};
m2SyncRegion=function(){qaMoonState()};
constrain=function(){};
nearestCtx=function(){return null};
miniMap=function(){frontMoonQA.renderMini(qaMoonState(),clock,true)};
refreshHUD=function(){
 const live=mode==='play';$('hud').hidden=!live;$('turn').hidden=!live||CH<=CW;
 $('hpFill').style.transform='scaleX('+save.hp/maxHP()+')';$('spFill').style.transform='scaleX('+p.sp/maxSP()+')';
 $('bossHud').hidden=true;frontMoonQA.tick(qaMoonState());
};
titleMenu=function(){panel('title','FRONT TEST · 月贝开发演练','月贝 · 交互验收','此处使用真实双指控制和独立测试状态；不是开放海图或月贝正式关卡。',
 [['进入月贝前端试验',begin,'primary']],'测试专用 · 不授予跨岛进度')};
showChart=function(back){panel('chart','MOON SHELL · 只读示意','月贝路线','只看岛内干路。不能通过这里切换位置。',[['收起示意',back,'primary']]);modalBack=back;};
function qaMoonSketch(c,s){
 for(const a of mockMoon.corridors){
  const wet=a.type==='tide-spur';
  if(wet&&!s.tide.branchOpen)continue;
  c.save();c.scale(1,mwY);c.lineCap='round';c.lineJoin='round';
  const p=a.points.map(([x,y])=>[x,y/mwY]);
  ln(c,p,'#ad794d',a.width+12);ln(c,p,'#ead0a5',a.width+5);
  ln(c,p,wet?'#bc9e64':a.type==='loop'?'#e3c585':'#bd9b76',a.width);c.restore();
 }
 for(const [k,a] of Object.entries(mockMoon.regions)){
  if(k==='tide-hide'&&!s.tide.branchOpen)continue;
  const q=a.walkPad;
  if(q.shape==='rect'){
   const [x,y,z,w]=q.bounds;c.fillStyle='#c0a783';c.fillRect(x,y,z-x,w-y);
   c.strokeStyle='#75584d';c.lineWidth=3;[[[x,y],[z,y],[z,w],[x,w]],[[x,y],[x,511.32]],[[x,598.68],[x,w]]].forEach(e=>ln(c,e,'#795d50',4));
  }else{
   const [x,y]=a.anchor;
   ell(c,x,y+6,q.radius+3,q.radius*mwY+4,'#866c51');
   ell(c,x,y,q.radius,q.radius*mwY,k==='echo-cave'?'#aeb79a':k==='tide-hide'?'#cdb373':'#e5c98e','#f5ddb2',2.4);
  }
 }
}
draw=function(){
 const c=ctx,t=clock,dt=mViewTime?Math.max(0,Math.min(.067,t-mViewTime)):1/60;mViewTime=t;
 const s=qaMoonState();
 if(!moonArtQA&&typeof createMoonShellArt==='function')moonArtQA=createMoonShellArt(mockMoon);
 const v=frontMoonQA.camera(p,CW,CH,dt,{moving:p.moving,lookX:p.dirX,lookY:p.dirY,reset:mCamReset});
 mCamReset=false;frontMoonQA.fillOcean(c,DPR,v,t);frontMoonQA.apply(c,v,DPR);
 if(mode==='chart'){
   c.save();c.setTransform(DPR,0,0,DPR,0,0);c.translate(CW*.25,CH*.12);
   frontMoonQA.drawOverview(c,s,{width:CW*.66,height:CH*.70,expanded:true});c.restore();return;
 }
 const composed={...v,externalRoofPass:!!moonArtQA?.getRoofSprites,tideLevel:s.tide.level,phase:s.tide.phase};
 if(moonArtQA){moonArtQA.paintGround?.(c,composed,t,s);moonArtQA.paintWorld?.(c,composed,t,s);}
 else qaMoonSketch(c,s);
 frontMoonQA.drawGround(c,s,v);
 const depth=moonArtQA?.getDepthSprites?.(composed,t,s)||[];
 frontMoonQA.drawActors(c,[...depth,{y:p.y,draw:c=>hero(c,t)}]);slashArt(c);effects(c,false);
 moonArtQA?.paintAtmosphere?.(c,composed,t,s);
 frontMoonQA.drawRoofAfter(c,moonArtQA?.getRoofSprites?.(composed,t,s)||[],p,v);
};
window.__moonFrontQA=Object.freeze({
 read:()=>({state:qaMoonState(),view:frontMoonQA.view(),swing:p.swing,atk:p.atk,joy:[jo.id,jo.x,jo.y],holdAtk,
  status:$('hud').querySelector('[data-ripple-moon-tide]')?.textContent,hint:$('message').textContent,
  map:$('mini').toDataURL(),stage:mode,scene:!!moonArtQA,syntheticFixture:!!mockMoon.moonFrontFixtureSyntheticTideLane}),
 tide:setQATide,
 at:(x,y)=>{if(!qmWet.walkable(x,y))throw Error('QA point not on fixture');hush();p.x=x;p.y=y;mCamReset=true;refreshHUD()},
 head:()=>frontMoonQA.branchPin(qaMoonState()).slice()
});
