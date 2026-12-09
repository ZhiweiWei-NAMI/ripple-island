/* Owns conditional geometry only: the audited M2 kernel is embedded verbatim upstream. */
(function(G){
'use strict';
G.createMoonShellKernel=(m)=>{
 const Y=m.world.yScale,T=m.tide,K=G.createM2Kernel(m),hz=T.branchRegion;
 const hRegions=Object.fromEntries(Object.entries(m.regions).filter(([k])=>k!==hz));
 const hEdges=m.corridors.filter(e=>e.gate!==T.gateId);
 const H=G.createM2Kernel({...m,regions:hRegions,corridors:hEdges});
 const pos=(x,y)=>({x,y});
 const d=K.d, inArena=K.inArena;
 const metrics=(t)=>t&&t.branchOpen?K:H;
 const legalHigh=(x,y,r=m.world.playerRadius)=>H.walkable(x,y,r);
 const legal=(x,y,t,r=m.world.playerRadius)=>metrics(t).walkable(x,y,r);
 const branch=K.edges.find(e=>e.gate===T.gateId);
 const near=(x,y,e)=>{
  let best={dist:Infinity,along:0};
  for(const q of e.segs){
   const u=(x-q.x),v=(y-q.y)/Y,t=Math.max(0,Math.min(1,(u*q.dx+v*q.dy)/q.w2));
   const dd=Math.hypot(u-q.dx*t,v-q.dy*t);
   if(dd<best.dist)best={dist:dd,along:q.start+t*q.len};
  }
  return best;
 };
 function region(x,y,t){
  const layout=metrics(t).layout;
  if(inArena(x,y))return m.encounter.region;
  let best=null;
  for(const [k,r] of Object.entries(layout.regions)){
   if(k===m.encounter.region)continue;
   const l=d(pos(x,y),pos(...r.anchor));
   if(!best||l<best.dist)best={id:k,dist:l};
   if(metrics(t).padContains(k,x,y))return k;
  }
  let eBest=null;
  for(const e of metrics(t).edges){
   const n=near(x,y,e);
   if(n.dist<=e.width*.5&&(!eBest||n.dist<eBest.dist))eBest={e,...n};
  }
  if(eBest){
   const {e,along}=eBest;
   if(e.type==='arena-spur')return e.a;
   return along<=e.len/2?e.a:e.b;
  }
  return best?.id||'market';
 }
 const last=branch.segs.at(-1);
 function progress(x,y){
  const q=near(x,y,branch);
  // Continue progress beyond the last authored polyline vertex so entering
  // deeper into the end pad is not misclassified as retreat on a clamped t=1.
  const ex=x-(last.x+last.dx),ey=(y-(last.y+last.dy*Y))/Y;
  const far=q.along>=branch.len-.02?Math.max(0,(ex*last.dx+ey*last.dy)/last.len):0;
  return q.along+far+.03*q.dist;
 }
 function movePlayer(p,x,y,t,obstacle){
  const A=metrics(t),pre={x:p.x,y:p.y};
  const gates=(nx,ny,px,py)=>{
   if(t.egress&&!legalHigh(nx,ny)&&progress(nx,ny)>progress(px,py)+.003)return false;
   return !obstacle||obstacle(nx,ny,px,py);
  };
  const r=A.movePlayer(p,x,y,m.world.playerRadius,gates);
  return {...r,from:pre};
 }
 function savePosition(s,t){
  if(!Number.isFinite(s.x)||!Number.isFinite(s.y)||!legal(s.x,s.y,t))return K.pin('start');
  if(inArena(s.x,s.y)&&!s.bossCleared)return K.pin('arena-safe');
  if(metrics(t).padContains('optional-hunt',s.x,s.y)&&!s.fieldCleared)return K.pin('encounter-safe');
  return pos(s.x,s.y);
 }
 return {m,Y,high:H,low:K,region,near,savePosition,pin:K.pin,bodyInArena:K.bodyInArena,
  legal,legalHigh,movePlayer,inArena,d,boundBoss:K.boundBoss,camera:K.camera,insideMouth:K.insideMouth,
  field(x,y){return K.padContains('optional-hunt',x,y);},within(x,y,r=0){return K.padContains(m.encounter.region,x,y,r);}};
};
})(globalThis);
