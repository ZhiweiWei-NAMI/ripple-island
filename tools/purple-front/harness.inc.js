/* Private input fixture only. Source geometry walk crosses the pure authored threshold.
 * No encounters, saves imported from other releases, real puzzle, or sea/land progression.
 * Do not include this script in a production build. */
const purpleL=/* PURPLE_FIXTURE_LAYOUTS */null,purpleDoor=/* PURPLE_FIXTURE_GATE */null;
const PK=createPurpleGeometry(purpleL,purpleDoor);
let pLayer='outside',pFade=-1e4,pLast=null,pPulse=-1e4,pReset=true,pShellView=-1;
let pTransfers=0,pRecentCross=null;
const pVisits={outside:new Set(),interior:new Set()};
const labelRoom=document.createElement('span'),labelNote=document.createElement('small');
labelNote.setAttribute('role','status');labelNote.setAttribute('aria-live','polite');
labelNote.style.display='block';labelNote.style.margin='2px 0 0';$('roomTag').replaceChildren(labelRoom,labelNote);
$('bossHud').firstChild.nodeValue='大音钟 · 仅前端标记';
const pFront=createPurpleBellFront(purpleL,{canvas:cv,mapCanvas:$('mini'),roomLabel:labelRoom,bellLabel:labelNote,
  hint:$('message'),bossHud:$('bossHud'),bossFill:$('bossFill')});
let pArt=null;
const sOwn=()=>PK.forSurface(pLayer,false);
function purpleState(){
 const region=sOwn().region(p.x,p.y),progress=clamp((clock-pFade)*60/purpleDoor.transitionTicks,0,1);
 if(mode==='play')pVisits[pLayer].add(region);
 return {surface:pLayer,region,mode,t:clock,x:p.x,y:p.y,dirX:p.dirX,dirY:p.dirY,seen:[...pVisits[pLayer]],
  portal:{active:progress<1, progress, direction:pRecentCross?.forwards,opacity:(1-progress)*.9},
  bells:{step:0,solved:false,last:pLast,pulse:clamp(1-(clock-pPulse)/(.42),0,1)},wall:{open:false},
  bossActive:false,bossCleared:false};
}
const pOriginalRestore=restoreRoom;
restoreRoom=function(){
 pOriginalRestore('dock',258,915);
 pLayer='outside';[p.x,p.y]=purpleL.outside.pins.dock.xy;room='dock';p.dirX=.8;p.dirY=-.6;
 pReset=true;pFade=pPulse=-1e4;pLast=null;pTransfers=0;pRecentCross=null;save.sound=false;
 pVisits.outside.clear();pVisits.interior.clear();m2Grove=[];mobs=[];
};
m2Position=function(a,x,y){
 if(a!==p)return;
 const c=PK.walk(pLayer,p,x-p.x,y-p.y,{wallOpen:false});
 if(c.transfer){pLayer=c.surface;pFade=clock;pTransfers++;pRecentCross=c.transfer;hushFadedParticles();}
};
function hushFadedParticles(){fx.length=0;ripples.length=0;labels.length=0;}
// Handoff intentionally does not clear input/facing or add a cooldown.
m2SyncRegion=function(){};
constrain=function(){};
nearestCtx=function(){
 if(pLayer!=='interior')return null;
 for(const id of ['big-chime','mid-chime','small-chime']){
   const [x,y]=purpleL.interior.pins[id].xy;
   if(sOwn().d(p,{x,y})<24)return {id,x,y,text:'敲钟（声音标签测试）'};
 }
 return null;
};
useAct=function(){
 if(mode!=='play')return;
 const n=nearestCtx();if(!n)return;
 pLast=n.id;pPulse=clock;refreshHUD();
};
miniMap=function(){pFront.renderMini(purpleState(),clock,true);};
refreshHUD=function(){
 const live=mode==='play',o=nearestCtx(),s=purpleState();
 $('hud').hidden=!live;$('turn').hidden=!live||CH<=CW;
 $('hpFill').style.transform='scaleX('+save.hp/maxHP()+')';$('spFill').style.transform='scaleX('+p.sp/maxSP()+')';
 $('use').querySelector('span').textContent=o?'敲钟':'喝茶';
 pFront.tick(o?{...s,contextHint:o.text}:s);
};
begin=function(){audioUnlock();restoreRoom();resumeGame();};
titleMenu=function(){panel('title','FRONT QA · PRIVATE FIXTURE','紫钟 · 双层前端','保留晨苔原触控。按原地图步行穿过石门，核对视角、出入口提示与读图。此台无通关、奖励或海上航行。',
 [['进入前端试验',begin,'primary']],'独立开发用 · 非发行版')};
pauseGame=function(){panel('pause','FRONT QA · PRIVATE FIXTURE','暂停','仅测试前端显示和输入。',[['继续',resumeGame,'primary']]);modalBack=resumeGame;};
showChart=function(back){panel('chart','PURPLE BELL · 只读','本层地图','地图只表示目前这一层，必须步行到门槛才能换层。',
 [['收起示意',back,'primary']]);modalBack=back;};
function purpleSketch(c,s){
 const m=purpleL[s.surface],y=m.world.yScale;
 for(const e of m.corridors){
  if(e.type==='secret-spur')continue;
  c.save();c.scale(1,y);c.lineCap='round';c.lineJoin='round';
  const p=e.points.map(([x,b])=>[x,b/y]);
  ln(c,p,'#51445c',e.width+8);ln(c,p,e.type==='loop'?'#9a839b':'#8b7183',e.width);c.restore();
 }
 for(const [k,b] of Object.entries(m.regions)){
   if(k==='secret')continue;
   const f=b.walkPad;
   if(f.shape==='rect'){
    const [x,y,z,w]=f.bounds;c.fillStyle='#806777';c.fillRect(x,y,z-x,w-y);
    const g=m.encounter?.wallSegments||[];for(const a of g)ln(c,a,'#594654',4);
   }else ell(c,b.anchor[0],b.anchor[1],f.radius,f.radius*y,'#a68d9e','#c8b7b2',2);
 }
 const {anchor:[x,q],jambs}=PK.doors[s.surface];
 for(const j of jambs)ln(c,j,'#432f4a',5);
 ln(c,[[x-22,q],[x+22,q]],'#e5d2b6',2.9);
 if(s.surface==='interior'){
   for(const [id,w] of [['big-chime',35],['mid-chime',24],['small-chime',17]]){
     const [x,y]=m.pins[id].xy;ell(c,x,y-w*.35,w*.5,w*.53,'#8b638d','#dac7a2',2);
   }
 }
}
draw=function(){
 const s=purpleState(),c=ctx,dt=pShellView<0?1/60:Math.min(.067,Math.max(0,clock-pShellView));pShellView=clock;
 const v=pFront.camera(p,CW,CH,dt,{moving:p.moving,lookX:p.dirX,lookY:p.dirY,reset:pReset},s);pReset=false;
 pFront.fillOcean(c,DPR,v,clock);pFront.apply(c,v,DPR);
 if(mode==='chart'){
   c.save();c.setTransform(DPR,0,0,DPR,CW*.1*DPR,CH*.52*DPR);
   pFront.drawOverview(c,s,{width:CW*.8,height:CH*.43,expanded:true});c.restore();return;
 }
 if(!pArt&&typeof createPurpleBellArt==='function')pArt=createPurpleBellArt(purpleL);
 const vArt={...v,externalRoofPass:typeof pArt?.getRoofSprites==='function'};
 if(pArt){pArt.paintGround?.(c,vArt,clock,s);pArt.paintWorld?.(c,vArt,clock,s);}
 else purpleSketch(c,s);
 pFront.drawGround(c,s,v);
 const depth=pArt?.getDepthSprites?.(vArt,clock,s)||[];
 pFront.drawActors(c,[...depth,{y:p.y,draw:c=>hero(c,clock)}]);slashArt(c);effects(c,false);
 pFront.drawRoofAfter(c,pArt?.getRoofSprites?.(vArt,clock,s)||[],p,v);
 pArt?.paintAtmosphere?.(c,vArt,clock,s);
 pFront.drawTransition(c,s);
};
window.__purpleFrontFixture=Object.freeze({
 read:()=>({s:purpleState(),view:pFront.view(),n:pTransfers,recent:pRecentCross,joy:jo.id!==null,holdAtk,atk:p.atk,
  label:labelNote.textContent,hint:$('message').textContent,canvas:[cv.width,cv.height,CW,CH],scene:!!pArt,fixture:true}),
 at:(layer,x,y)=>{
   if(!['outside','interior'].includes(layer)||!PK.forSurface(layer,false).walkable(x,y))throw Error('Bad local test pose');
   hush();pLayer=layer;p.x=x;p.y=y;pReset=true;pFade=-1e4;pTransfers=0;pRecentCross=null;refreshHUD();
 }
});
