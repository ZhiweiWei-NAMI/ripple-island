/* One active position and owner. Bridges the already tested sea integrator to verified real port pins. */
(function(g){
'use strict';
const finite=Number.isFinite, norm=Math.hypot, M='morning-moss',B='moon-shell', EPS=1e-7;
const q=a=>({x:a[0],y:a[1]});const copy=p=>({x:p.x,y:p.y});
const LOCAL=Object.freeze({[M]:[-.95,.32],[B]:[-.972,.235]});
function createBerthRouter({sea,access,leave,enter,checkpoint,report,policy=sea.plan.rules}){
 const ports=[sea.plan.channel.a,sea.plan.channel.b],sim=sea.sim(policy),st=sim.st,
  keys=new Set(ports), Y=sea.plan.world.yScale, SPEED=sea.plan.world.boatSpeedAssumption;
 let owner=M,eventIndex=0,cooldown=0,clock=0,transitionFrom=null,tick=0,arrivalVisual=null,seaAutosave=0;
 const events=[],routeSnap=[];
 const counts={navSteps:0,legalWater:0,illegalWater:0,maxSharedStep:0,maxWaterStep:0,modeChanges:0};
 const resetCounts=()=>{for(const k of Object.keys(counts))counts[k]=0;};
 const send=(type,d={})=>{
  const x={type,seq:++tick,at:clock,owner,...d};events.push(x);if(events.length>128)events.shift();report?.(type,{...x});
 };
 function up(id){
  const h=sea.portSpec(id),v=LOCAL[id];
  if(!h||!v)return null;
  const z=norm(...v);
  return {...h,lx:v[0]/z,ly:v[1]/z,pin:q(h.landPinXY),scale:h.localScaleAssumption};
 }
 function toWorld(id,p){
  const u=up(id),x=p.x-u.pin.x,y=(p.y-u.pin.y)/Y;
  const f=(x*u.lx+y*u.ly)*u.scale,s=(-x*u.ly+y*u.lx)*u.scale;
  return {x:u.a.x+f*u.ux-s*u.uy,y:u.a.y+(f*u.uy+s*u.ux)*Y};
 }
 function toLand(id,p){
  const u=up(id),x=p.x-u.a.x,y=(p.y-u.a.y)/Y;
  const f=(x*u.ux+y*u.uy)/u.scale,s=(-x*u.uy+y*u.ux)/u.scale;
  return {x:u.pin.x+f*u.lx-s*u.ly,y:u.pin.y+(f*u.ly+s*u.lx)*Y};
 }
 function safeNavigation(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||raw.version!==1||!keys.has(raw.port)||
     !sea.canSail(policy).allowed||!sea.canDock(policy,raw.port).allowed)return null;
  const a=raw.trip;if(!a||a.from!==raw.port||!keys.has(a.to)||a.to===a.from||
     !sea.canDock(policy,a.to).allowed||typeof a.seenMid!=='boolean')return null;
  if(![raw.x,raw.y,raw.vx,raw.vy,raw.heading,a.waterDistance,a.turns,a.lastTurn].every(finite)||
     Math.abs(raw.heading)>Math.PI*4||Math.abs(a.lastTurn)>Math.PI*4||a.waterDistance<0||!Number.isInteger(a.turns)||a.turns<0||
     norm(raw.vx,raw.vy)>SPEED+EPS||sea.blocker(raw.x,raw.y))return null;
  if(raw.clearPort!==null&&raw.clearPort!==raw.port)return null;
  return {version:1,port:raw.port,x:raw.x,y:raw.y,vx:raw.vx,vy:raw.vy,heading:raw.heading,
   clearPort:raw.clearPort,trip:{from:a.from,to:a.to,seenMid:a.seenMid,waterDistance:a.waterDistance,turns:a.turns,lastTurn:a.lastTurn}};
 }
 const angle=z=>Math.atan2(Math.sin(z),Math.cos(z));
 function serial(){
  if(st.mode!=='sea')return null;
  return safeNavigation({version:1,port:st.port,x:st.p.x,y:st.p.y,vx:st.vx,vy:st.vy,heading:angle(st.heading),
   clearPort:st.departurePortAwaitingClear,trip:{...st.trip,lastTurn:angle(st.trip.lastTurn)}});
 }
 function hydrate(id,d){
  if(id==='sea'){
   const a=safeNavigation(d);
   if(!a)throw TypeError('Not a legal water checkpoint');
   Object.assign(st,{p:{x:a.x,y:a.y},heading:a.heading,vx:a.vx,vy:a.vy,mode:'sea',port:a.port,seam:null,
    trip:{...a.trip},lastBlock:null,lastDeny:null,departurePortAwaitingClear:a.clearPort,zoom:.58});
  }else{
   if(!keys.has(id))throw TypeError('Unknown terrain owner');
   const ref=up(id);Object.assign(st,{p:copy(ref.a),heading:Math.atan2(ref.uy,ref.ux),mode:'pier',port:id,seam:null,trip:null,
    vx:0,vy:0,lastBlock:null,lastDeny:null,departurePortAwaitingClear:null,zoom:1.16});
  }
  owner=id;clock=0;cooldown=0;transitionFrom=null;arrivalVisual=null;seaAutosave=.9;
  st.events.length=0;eventIndex=0;routeSnap.length=0;resetCounts();
  send('restore',{surface:id,global:id==='sea'?copy(st.p):null});
 }
 function proximity(id,p){
  if(!keys.has(id)||owner!==id||cooldown>0||!p||!finite(p.x)||!finite(p.y))return false;
  const a=up(id),d=sea.distance(a.pin,p);
  if(d>24+EPS||!sea.canSail(policy).allowed||!sea.canDock(policy,id).allowed)return false;
  if(!access(id,a.pin)||!access(id,p))return false;
  const n=Math.ceil(d/2);
  for(let i=1;i<n;i++)if(!access(id,{x:p.x+(a.pin.x-p.x)*i/n,y:p.y+(a.pin.y-p.y)*i/n}))return false;
  return true;
 }
 function board(id,p){
  if(!proximity(id,p))return false;
  const w=toWorld(id,p),a=up(id);
  const before={p:copy(st.p),port:st.port,mode:st.mode};
  if(sea.distance(w,a.a)>sea.plan.seam.landInputRadiusGround+EPS||sea.blocker(a.b.x,a.b.y))return false;
  // board uses the already validated collision inside the real island, then the sea integrator.
  st.p=w;st.mode='pier';st.port=id;
  if(!sim.board()){Object.assign(st,before);return false;}
  transitionFrom=id;owner='sea';arrivalVisual=null;
  const clearance=leave(id);
  if(!clearance||clearance.activeEffects!==0||clearance.activeFighters!==0)throw Error('Unquiesced surface crossed the seam');
  send('land-to-gangway',{island:id,local:copy(p),world:copy(w),after:copy(st.p),worldError:sea.distance(w,st.p),cleared:clearance});
  drain();return true;
 }
 function drain(){
  while(eventIndex<st.events.length){
   const v=st.events[eventIndex++],island=v.port, at={x:v.x,y:v.y};
   const {type,...detail}=v;send(type,detail);
   if(type==='cast-off'){
    transitionFrom=null;seaAutosave=clock+.9;
    const snap=serial();if(!snap)throw Error('Cast-off has no legal water state');
    checkpoint(snap,'cast-off');
   }
   if(type==='landed'){
    const a=up(island),local=toLand(island,at);
    if(!a||!access(island,local)||sea.distance(a.pin,local)>EPS||sea.distance(at,toWorld(island,local))>EPS)throw Error('Destination does not have a real reachable land anchor');
    const actual=enter(island,local);
    if(!actual||sea.distance(toWorld(island,actual),at)>EPS)throw Error('Destination engine moved an actor off the shared berth');
    owner=island;cooldown=.38;transitionFrom=null;arrivalVisual={island,age:0,world:copy(at)};
    send('gangway-to-land',{island,world:at,local,engineLocal:copy(actual),worldError:sea.distance(toWorld(island,actual),at)});
   }
  }
  // The original sea engine keeps its event array; trim only after all records are consumed.
  if(eventIndex>160){st.events.splice(0,eventIndex-60);eventIndex=60;}
 }
 function step(ix=0,iy=0){
  clock+=sea.DT;cooldown=Math.max(0,cooldown-sea.DT);
  if(arrivalVisual){arrivalVisual.age+=sea.DT;if(arrivalVisual.age>=sea.plan.seam.crossfadeSeconds)arrivalVisual=null;}
  if(owner!=='sea')return;
  const previous=copy(st.p),role=st.mode;
  sim.step(finite(ix)?ix:0,finite(iy)?iy:0,false);
  const delta=sea.distance(previous,st.p),solid=st.mode==='sea'?sea.blocker(st.p.x,st.p.y):null;
  ++counts.navSteps;counts.maxSharedStep=Math.max(counts.maxSharedStep,delta);
  if(st.mode!==role)counts.modeChanges++;
  if(st.mode==='sea'){++counts[solid?'illegalWater':'legalWater'];counts.maxWaterStep=Math.max(counts.maxWaterStep,delta);}
  routeSnap.push({mode:role,x:st.p.x,y:st.p.y,delta,tick:st.tick,vx:st.vx,vy:st.vy,solid});
  if(routeSnap.length>16)routeSnap.shift();
  drain();
  if(owner==='sea'&&st.mode==='sea'&&clock>=seaAutosave){
   seaAutosave=clock+1.4;const snap=serial();if(snap)checkpoint(snap,'autosave');
  }
 }
 function state(){
  return {owner,clock,transitionFrom,phase:owner==='sea'?st.mode:'land',boat:owner==='sea'?copy(st.p):null,port:st.port,localArrival:arrivalVisual&&{...arrivalVisual,world:copy(arrivalVisual.world)},
   bearing:st.heading,counts:{...counts},trip:st.trip&&{...st.trip},events:events.map(x=>({...x})),samples:routeSnap.map(x=>({...x}))};
 }
 return Object.freeze({sea,st,board,step,hydrate,serial,state,safeNavigation,proximity,toLand,toWorld,port:up,owner:()=>owner,arrivalTint:()=>arrivalVisual?.age??null});
}
g.createBerthRouter=createBerthRouter;
if(typeof module==='object')module.exports=createBerthRouter;
})(typeof globalThis==='object'?globalThis:this);
