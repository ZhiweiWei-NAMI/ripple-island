/* QA adapter only. Uses M1's literal touch DOM, sourceAction handlers, step and title. */
const qaWorld=/* WORLD_FIXTURE */null;
const fxFront=createM2Front(qaWorld,{canvas:cv,mapCanvas:$('mini'),roomLabel:$('roomTag'),hint:$('message'),oceanTexture:true});
const fY=qaWorld.world.yScale,stagePaths=qaWorld.corridors,
  fixtureHistory=new Set(), fR=qaWorld.regions,
  fGate=qaWorld.encounter.onlyGate.segment, fZone=qaWorld.encounter.zone;
let qaLastT=0,qaLastView,qaCove=false,qaRange=false,qaResetCamera=true,qaShowBoss=false,LDraw=null;
const oldRm=restoreRoom;
function fZoneHit(x,y){
 return x>=fZone[0]&&x<=fZone[2]&&y>=fZone[1]&&y<=fZone[3];
}
function fRegion(x,y){
 for(const [id,r] of Object.entries(fR)){
   const w=r.walkPad;
   if(w.shape==='disk'&&Math.hypot(x-r.anchor[0],(y-r.anchor[1])/fY)<w.radius)return id;
   if(w.shape==='rect'&&fZoneHit(x,y))return id;
 }
 return 'road';
}
function nearC(e,x,y){
 let d0=Infinity;
 for(let i=0;i<e.points.length-1;i++){
   const a=e.points[i],b=e.points[i+1],dx=b[0]-a[0],dy=(b[1]-a[1])/fY;
   const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])/fY*dy)/(dx*dx+dy*dy)));
   d0=Math.min(d0,Math.hypot(x-a[0]-dx*t,(y-a[1])/fY-dy*t));
 }
 return d0;
}
function qaFloor(x,y){
 if(fRegion(x,y)!=='road')return true;
 return stagePaths.some(e=>nearC(e,x,y)<e.width*.5-7);
}
function qaCross(x,y,nx,ny){
 if(fZoneHit(x,y)===fZoneHit(nx,ny))return true;
 if((x<fZone[0])===(nx<fZone[0])||x===nx)return false;
 const sy=y+(ny-y)*(fZone[0]-x)/(nx-x);
 return sy>=fGate[0][1]+2&&sy<=fGate[1][1]-2;
}
restoreRoom=function(){
 oldRm('dock',280,309);
 [p.x,p.y]=qaWorld.pins['dock-spawn'].xy;
 save.sound=false;save.talked=true;save.grove=true;qaCove=false;qaResetCamera=true;
 fixtureHistory.clear();
};
advance=function(a,dx,dy,n){
 const x=a.x,y=a.y,nx=x+n*dx,ny=y+n*dy*fY;
 if(qaFloor(nx,ny)&&qaCross(x,y,nx,ny)){a.x=nx;a.y=ny}
 else if(qaFloor(nx,y)&&qaCross(x,y,nx,y)){a.x=nx}
 else if(qaFloor(x,ny)&&qaCross(x,y,x,ny)){a.y=ny}
};
nearestCtx=function(){return null};
function fixture(){
 const r=fRegion(p.x,p.y);
 if(r!=='road')fixtureHistory.add(r);
 if(r==='cove')qaCove=true;
 return {x:p.x,y:p.y,t:clock,dirX:p.dirX,dirY:p.dirY,region:r,mode,seen:[...fixtureHistory],
   bossActive:r==='arena'||qaRange,bossCleared:save.boss,coveFound:qaCove};
}
refreshHUD=function(){
 const s=fixture();
 const hide=mode!=='play';$('hud').hidden=hide;$('turn').hidden=hide||CH<=CW;
 $('hpFill').style.transform='scaleX('+save.hp/maxHP()+')';
 $('spFill').style.transform='scaleX('+p.sp/maxSP()+')';
 $('use').querySelector('span').textContent='互动';
 $('bossHud').hidden=!qaShowBoss;fxFront.tick(s);
};
miniMap=function(){fxFront.renderMini(fixture(),clock,true)};
function testRoads(c,t){
 const cols={loop:'#a9b387','arena-spur':'#b79b79','secret-spur':'#81a8a0'};
 for(const e of stagePaths){
   c.save();c.scale(1,fY);c.lineCap='round';c.lineJoin='round';
   for(const [add,col] of [[16,'#488477'],[5,'#e4cb9c'],[0,cols[e.type]]]){
     ln(c,e.points.map(a=>[a[0],a[1]/fY]),col,e.width+add);
   }c.restore();
 }
 for(const [id,r] of Object.entries(fR)){
   const w=r.walkPad,[x,y]=r.anchor;
   if(w.shape==='rect'){
     const [a,b,cx,cy]=w.bounds;
     c.fillStyle='#c4a784';c.fillRect(a,b,cx-a,cy-b);
     c.strokeStyle='#735858';c.lineWidth=4;c.strokeRect(a,b,cx-a,cy-b);
   }else{
     ell(c,x,y+5,w.radius+4,w.radius*fY+4,'#567875');
     ell(c,x,y,w.radius,w.radius*fY,r.accent,'#f5dea4',3);
     for(let j=0;j<5;j++){const xx=x+Math.cos(j*1.6)*w.radius*.83,yy=y+Math.sin(j*1.6)*w.radius*.58;
        if(id!=='mist'||j>1)stone(c,xx,yy,.59);}
   }
 }
 const [px,py]=qaWorld.pins['waterfall-front'].xy;
 ell(c,px-18,py+3,39,16,'#92c3b7');waterfall(c,px-7,py-19,41,46,t,true);
 for(const col of qaWorld.encounter.terrain.columns)stone(c,col.xy[0],col.xy[1],1.7);
}
draw=function(){
 const s=fixture(), c=ctx,t=clock, dt=qaLastT?clamp(t-qaLastT,0,.067):1/60;qaLastT=t;
 const vv=fxFront.camera(p,CW,CH,dt,{moving:p.moving,lookX:p.dirX,lookY:p.dirY,reset:qaResetCamera});
 qaLastView={...vv};qaResetCamera=false;
 fxFront.fillOcean(c,DPR,vv,t);fxFront.apply(c,vv,DPR);
 if(mode==='chart'){
   c.save();c.setTransform(DPR,0,0,DPR,0,0);c.translate(CW*.09,CH*.20);
   fxFront.drawOverview(c,s,{width:CW*.82,height:CH*.60,expanded:true});c.restore();return;
 }
 testRoads(c,t);fxFront.drawGround(c,s,vv);
 if(qaRange)fxFront.clipCombat(c,()=>{ell(c,fZone[0]+2,363,89,69,'#e78043a3','#fce3a7',4)},s);
 const renderActors=[{y:p.y,draw:a=>hero(a,t)}];
 if(wpHarness(p,qaWorld.pins['waterfall-front'].xy,280)){
   const [x,y]=qaWorld.pins['waterfall-front'].xy;
   renderActors.push({y:y+22,draw:()=>waterfall(c,x-6,y-18,39,45,t,true)});
 }
 fxFront.drawActors(c,renderActors);slashArt(c);effects(c);
};
function wpHarness(a,xy,r){return Math.hypot(a.x-xy[0],a.y-xy[1])<r}
window.__m2FrontQA=Object.freeze({
 state:()=>({world:fixture(),cam:qaLastView,atk:p.atk,swing:p.swing,sp:p.sp,joy:[jo.id,jo.x,jo.y],holdAtk,
             mapHash:$('mini').toDataURL(),hint:$('message').textContent, label:$('roomTag').textContent,
             px:[cv.width,cv.height]}),
 place:(x,y)=>{if(!qaFloor(x,y))throw Error('invalid fixture position');hush();p.x=x;p.y=y;refreshHUD()},
 resetView:()=>{qaResetCamera=true},
 range:on=>{qaRange=on},
 bossHUD:on=>{qaShowBoss=on;refreshHUD()}
});
