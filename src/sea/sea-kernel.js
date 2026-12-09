/* Continuous water / berth seam simulator. Pure deterministic world logic. */
(function(global){
'use strict';
function createSeaKernel(plan){
 if(plan.schema!=='ripple.sea-berth-slice.v1')throw TypeError('QA sea layout required');
 const {width:W,height:H,yScale:Y,boatRadius:R,boatSpeedAssumption:maxSpeed}=plan.world, D=plan.seam, DT=1/60;
 const norm=(a,b)=>Math.hypot(a,b),CL=(x,a,b)=>Math.max(a,Math.min(b,x));
 const XY=(x,y)=>({x,y}), pair=a=>XY(a[0],a[1]), copy=p=>XY(p.x,p.y);
 const distance=(a,b)=>norm(a.x-b.x,(a.y-b.y)/Y);
 const vec=(a,b)=>{const x=b.x-a.x,y=(b.y-a.y)/Y,z=norm(x,y);return z>1e-8?[x/z,y/z,z]:[0,0,0]};
 const pos=(a,ux,uy,u)=>XY(a.x+ux*u,a.y+uy*u*Y);
 function pointSeg(x,y,a,b){const dx=b.x-a.x,dy=(b.y-a.y)/Y,den=dx*dx+dy*dy;
  const t=den?CL(((x-a.x)*dx+(y-a.y)/Y*dy)/den,0,1):0;return norm(x-a.x-t*dx,(y-a.y)/Y-t*dy);}
 const regions=Object.entries(plan.islands).map(([id,z])=>{const g=z.landHull.map(pair);
  return {id,g,x0:Math.min(...g.map(q=>q.x)),x1:Math.max(...g.map(q=>q.x)),y0:Math.min(...g.map(q=>q.y)),y1:Math.max(...g.map(q=>q.y))};
 });
 function inPoly(x,y,g){let hit=false;for(let i=0,j=g.length-1;i<g.length;j=i++){
  const a=g[i],b=g[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)hit=!hit;
 }return hit;}
 function blocker(x,y,r=R){
  if(!Number.isFinite(x+y)||x<r||x>W-r||y<r*Y||y>H-r*Y)return 'world-edge';
  for(const z of regions){
   if(x<z.x0-r||x>z.x1+r||y<z.y0-r*Y||y>z.y1+r*Y)continue;
   if(inPoly(x,y,z.g))return 'land:'+z.id;
   for(let i=0,j=z.g.length-1;i<z.g.length;j=i++)if(pointSeg(x,y,z.g[i],z.g[j])<r-1e-7)return 'land:'+z.id;
  }
  for(const z of plan.reefs)if(z.blocking&&norm(x-z.xy[0],(y-z.xy[1])/Y)<z.radiusGround+r-1e-7)return 'reef:'+z.id;
  return null;
 }
 function moveBoat(f,tx,ty){
  let blocked=null;const ddx=tx-f.x,ddy=ty-f.y,n=Math.max(1,Math.ceil(norm(ddx,ddy/Y)/3.25));
  if(!Number.isFinite(n)||n>4096)return 'unsafe-step';
  const dx=ddx/n,dy=ddy/n;for(let i=0;i<n;i++){
   const stop=blocker(f.x+dx,f.y+dy);
   if(!stop){f.x+=dx;f.y+=dy;continue;}
   blocked=blocked||stop;
   if(!blocker(f.x+dx,f.y))f.x+=dx;
   if(!blocker(f.x,f.y+dy))f.y+=dy;
  }
  return blocked;
 }
 const status=(allowed,reason,extra={})=>({allowed,reason,...extra});
 function canSail(policy,channel=plan.channel.id){
  if(policy?.boatEnabled==null)return status(false,'unresolved-boat-authorization',{unresolved:true});
  if(!policy.boatEnabled)return status(false,'boat-not-allowed');
  if(policy.scenario==='QA fixture'&&channel!==policy.proofChannel)return status(false,'outside-qa-sample');
  return status(true,'boat-allowed');
 }
 function canDock(policy,port){
  if(port==='lighthouse')return canLandCenter(policy);
  if(!Array.isArray(policy?.permittedBerths))return status(false,'unresolved-berth-authorization',{unresolved:true});
  if(!policy.permittedBerths.includes(port))return status(false,'berth-not-authorized');
  return status(true,'berth-allowed');
 }
 function canLandCenter(policy){
  const f=policy?.centralBerthUnlocked;
  return f==null?status(false,'unresolved-central-landing',{unresolved:true}):status(!!f,f?'center-berth-allowed':'center-berth-locked');
 }
 function canGlide(policy){
  const f=policy?.glideAbilityUnlocked;
  return f==null?status(false,'unresolved-glide-ability',{unresolved:true}):status(!!f,f?'glide-allowed':'glide-locked');
 }
 function fiveSealReward(earned,policy=plan.rules){
  const need=policy?.requiredFiveSealIds;
  if(!Array.isArray(need)||need.length!==5||new Set(need).size!==5)return status(false,'unresolved-five-seal-reward',{unresolved:true});
  const have=new Set(earned||[]),missing=need.filter(k=>!have.has(k));
  return status(!missing.length,missing.length?'seals-missing':'five-seal-reward-eligible',{missing});
 }
 function portSpec(id){const q=plan.ports[id];if(!q)return null;
  const a=pair(q.shorePivot),b=pair(q.seaPivot),[ux,uy]=vec(a,b);
  return {...q,a,b,ux,uy};
 }
 function landToWorld(id,local){
  const p=portSpec(id),dx=(local.x-p.landPinXY[0])*p.localScaleAssumption,dy=(local.y-p.landPinXY[1])*p.localScaleAssumption/Y;
  return XY(p.a.x+p.ux*dx-p.uy*dy,p.a.y+(p.uy*dx+p.ux*dy)*Y);
 }
 function worldToLand(id,world){
  const p=portSpec(id),d=[world.x-p.a.x,(world.y-p.a.y)/Y];
  return XY(p.landPinXY[0]+(d[0]*p.ux+d[1]*p.uy)/p.localScaleAssumption,
            p.landPinXY[1]+(-d[0]*p.uy+d[1]*p.ux)*Y/p.localScaleAssumption);
 }
 function boatCenter(t){return t.mode==='sea'?copy(t.p):t.seam?.boatMove?copy(t.p):copy(portSpec(t.seam?.port||t.port).b);}
 function sim(policy={...plan.rules}){
  const p0=portSpec(plan.channel.a);
  const st={p:pos(p0.a,p0.ux,p0.uy,-109),heading:Math.atan2(p0.uy,p0.ux),vx:0,vy:0,tick:0,time:0,
     mode:'pier',port:plan.channel.a,seam:null,trip:null,visited:[plan.channel.a],events:[],lastBlock:null,lastDeny:null,departurePortAwaitingClear:null,zoom:1.16,policy};
  function emit(type,detail={}){
   st.events.push({type,frame:st.tick,seconds:st.time,x:st.p.x,y:st.p.y,...detail});
  }
  function arriveStep(target,travel){
   const [ux,uy,d]=vec(st.p,target);
   if(d<=travel+1e-8){st.p.x=target.x;st.p.y=target.y;return true;}
   st.p=pos(st.p,ux,uy,travel);return false;
  }
  function startSeam(to,port,points){
   const last=copy(st.p);st.mode=to;st.vx=st.vy=0;
   st.seam={port,points:points.map(copy),index:0,age:0,boatMove:to==='moor'};
   emit('seam-begin',{direction:to,port,transitionDelta:distance(last,st.p),localPin:plan.ports[port].landPinXY,sharedShore:plan.ports[port].shorePivot,sharedSea:plan.ports[port].seaPivot});
  }
  function board(){
   if(st.mode!=='pier')return false;
   const d=portSpec(st.port);
   if(distance(st.p,d.a)>D.landInputRadiusGround)return false;
   const allowed=canSail(policy);
   if(!allowed.allowed){st.lastDeny=allowed.reason;return false;}
   st.trip={from:st.port,to:st.port===plan.channel.a?plan.channel.b:plan.channel.a,seenMid:false,waterDistance:0,turns:0,lastTurn:st.heading};
   startSeam('launch',st.port,[d.a,d.b]);return true;
  }
  function touchBerth(inX,inY){
   for(const [id,v] of Object.entries(plan.ports)){
    const d=portSpec(id),ds=distance(st.p,d.b),inward=-inX*d.ux-inY*d.uy;
    if(st.departurePortAwaitingClear===id){
      if(ds>D.dockRadiusGround+R+14){st.departurePortAwaitingClear=null;emit('departure-cleared',{port:id});}
      continue;
    }
    if(ds>D.dockRadiusGround||inward<D.minInwardDot||norm(st.vx,st.vy)<18)continue;
    const p=canDock(policy,id);
    if(!p.allowed){if(st.lastDeny!==p.reason){st.lastDeny=p.reason;emit('berth-denied',{port:id,reason:p.reason});}return;}
    if(st.trip&&id!==st.trip.from&&!st.trip.seenMid){
     const s='QA-mid-water-not-yet-crossed';
     if(st.lastDeny!==s){st.lastDeny=s;emit('berth-denied',{port:id,reason:s});}return;
    }
    st.lastDeny=null;startSeam('moor',id,[d.b,d.a]);return;
   }
  }
  function advanceSeam(dt){
   const x=st.seam;x.age+=dt;
   const k=CL(x.age/D.crossfadeSeconds,0,1),s=k*k*(3-2*k);
   st.zoom=1.16*(st.mode==='launch'?1-(1-D.relativeScale)*s:D.relativeScale+(1-D.relativeScale)*s);
   const q=x.points[x.index];
   const prev=copy(st.p);
   const good=arriveStep(q,D.physicalGangwaySpeedUPerSec*dt);
   if(x.boatMove&&blocker(st.p.x,st.p.y)){
    st.p=prev;throw new Error('Physical approach to seaPivot entered blocking geography');
   }
   if(!good)return;
   const p=portSpec(x.port);
   emit(x.index===0?(st.mode==='launch'?'shore-anchor-match':'sea-anchor-match'):(st.mode==='launch'?'sea-anchor-match':'shore-anchor-match'),
       {port:x.port,worldAnchorError:distance(st.p,q)});
   if(++x.index<x.points.length){if(st.mode==='moor')x.boatMove=false;return;}
   const last=copy(st.p),dir=st.mode;
   st.mode=dir==='launch'?'sea':'pier';st.port=x.port;st.seam=null;st.vx=st.vy=0;
   st.zoom=st.mode==='sea'?.58:1.16;
   if(st.mode==='sea'){st.heading=Math.atan2(p.uy,p.ux);st.lastBlock=null;st.departurePortAwaitingClear=x.port;emit('cast-off',{port:p.landSurface,transitionDelta:distance(last,st.p)});}
   else {
    st.heading=Math.atan2(-p.uy,-p.ux);
    if(!st.visited.includes(x.port))st.visited.push(x.port);
    const local=worldToLand(x.port,st.p);
    emit('landed',{port:x.port,landPin:p.landPinId,landedLocal:[local.x,local.y],transitionDelta:distance(last,st.p),completedTrip:st.trip&&{...st.trip}});
   }
  }
  function step(ix=0,iy=0,use=false){
   const dt=DT;st.tick++;st.time=st.tick*dt;
   const r=norm(ix,iy),inv=r>1?1/r:1;ix*=inv;iy*=inv;
   if(st.mode==='launch'||st.mode==='moor'){advanceSeam(dt);return;}
   if(st.mode==='pier'){
    if(use&&board())return;
    const p=portSpec(st.port),su=ix*p.ux+iy*p.uy,side=-ix*p.uy+iy*p.ux,vt=151*p.localScaleAssumption;
    const kx=st.p.x-p.a.x,ky=(st.p.y-p.a.y)/Y;
    const u=CL(kx*p.ux+ky*p.uy+su*vt*dt,-142,0),v=CL(-kx*p.uy+ky*p.ux+side*vt*dt,-52,52);
    st.p=XY(p.a.x+p.ux*u-p.uy*v,p.a.y+(p.uy*u+p.ux*v)*Y);
    if(r>.08)st.heading=Math.atan2(iy,ix);return;
   }
   const b=copy(st.p),dx=ix*maxSpeed-st.vx,dy=iy*maxSpeed-st.vy,mag=norm(dx,dy);
   const fac=mag>1e-7?Math.min(1,(r>.04?870:1120)*dt/mag):0;
   st.vx+=dx*fac;st.vy+=dy*fac;
   const stop=moveBoat(st.p,b.x+st.vx*dt,b.y+st.vy*dt*Y);
   if(stop){
    if(Math.abs(st.p.x-b.x)<Math.abs(st.vx*dt)*.30)st.vx*=.30;
    if(Math.abs(st.p.y-b.y)<Math.abs(st.vy*dt*Y)*.30)st.vy*=.30;
    if(st.lastBlock!==stop)emit('boat-blocked',{solid:stop});
   }
   st.lastBlock=stop;
   const [ux,uy,z]=vec(b,st.p);
   if(z>.04){
    const target=Math.atan2(uy,ux),diff=Math.atan2(Math.sin(target-st.heading),Math.cos(target-st.heading));
    st.heading+=CL(diff,-5.8*dt,5.8*dt);
    if(st.trip){
     st.trip.waterDistance+=z;
     const a=Math.abs(Math.atan2(Math.sin(st.heading-st.trip.lastTurn),Math.cos(st.heading-st.trip.lastTurn)));
     if(a>.55){st.trip.turns++;st.trip.lastTurn=st.heading;}
    }
   }
   if(st.trip&&!st.trip.seenMid&&pointSeg(plan.midWater.center[0],plan.midWater.center[1],b,st.p)<=plan.midWater.radius){
    st.trip.seenMid=true;emit('water-midpoint',{channel:plan.channel.id,from:st.trip.from,to:st.trip.to,hitRadius:plan.midWater.radius});
   }
   if(z>.02)touchBerth(ux,uy);
  }
  return {st,step,board};
 }
 return {plan,sim,portSpec,landToWorld,worldToLand,blocker,moveBoat,boatCenter,inPoly,pointSeg,vec,distance,canSail,canDock,canLandCenter,canGlide,fiveSealReward,DT};
}
global.createSeaKernel=createSeaKernel;
if(typeof module==='object')module.exports=createSeaKernel;
})(typeof globalThis!=='undefined'?globalThis:this);
