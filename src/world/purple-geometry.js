/* Projected ground collision and reversible threshold. Pure, 60 Hz caller owns game clocks. */
(function(G){
'use strict';
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n)), EPS=1e-7, STEP=2.5;
const P=([x,y])=>({x,y}), xy=p=>[p.x,p.y];
function createProjectedWalk(layout,{disabledEdges=[],disabledRegions=[],walls=[]}={}){
 const W=layout.world,Y=W.yScale,R=W.playerRadius,A=layout.encounter||null;
 const d=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/Y);
 function toSegment(a,b,x,y){
  const dx=b[0]-a[0],dy=(b[1]-a[1])/Y,u=x-a[0],v=(y-a[1])/Y,L2=dx*dx+dy*dy;
  const q=L2?clamp((u*dx+v*dy)/L2,0,1):0;
  return [Math.hypot(u-q*dx,v-q*dy),q];
 }
 function rectGap(x,y,r){
  const [a,b,c,e]=r;
  return x>=a&&x<=c&&y>=b&&y<=e?Math.min(x-a,c-x,(y-b)/Y,(e-y)/Y):-Math.hypot(x-clamp(x,a,c),(y-clamp(y,b,e))/Y);
 }
 const regions=Object.entries(layout.regions).filter(([id])=>!disabledRegions.includes(id));
 const edges=layout.corridors.filter(e=>!disabledEdges.includes(e.id)).map(e=>{
  let at=0;const segs=e.points.slice(1).map((b,i)=>{const a=e.points[i],len=d(P(a),P(b)),s={a,b,len,start:at};at+=len;return s;});
  return {...e,segs,len:at};
 });
 function padGap(r,x,y){return r.walkPad.shape==='rect'?rectGap(x,y,r.walkPad.bounds):r.walkPad.radius-d(P(r.anchor),{x,y})}
 const padContains=(id,x,y,r=0)=>!disabledRegions.includes(id)&&layout.regions[id]!=null&&padGap(layout.regions[id],x,y)>=r-EPS;
 function clearance(x,y){
  // Conservative erosion of the union: never grants a radius outside any authored pad/strip.
  let b=-Infinity;
  for(const [,r] of regions)b=Math.max(b,padGap(r,x,y));
  for(const e of edges)for(const s of e.segs)b=Math.max(b,e.width/2-toSegment(s.a,s.b,x,y)[0]);
  return Math.min(b,x,W.width-x,y/Y,(W.height-y)/Y);
 }
 function walkable(x,y,r=R){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(r)||r<0||clearance(x,y)<r-EPS)return false;
  for(const [a,b] of walls)if(toSegment(a,b,x,y)[0]<r-EPS)return false;
  if(A)for(const [a,b] of A.wallSegments)if(toSegment(a,b,x,y)[0]<r-EPS)return false;
  return true;
 }
 const inArena=(x,y,r=0)=>!!A&&rectGap(x,y,A.zone)>=r-EPS;
 const insideMouth=(y,r=R)=>!!A&&y>=A.onlyGate.segment[0][1]+r*Y-EPS&&y<=A.onlyGate.segment[1][1]-r*Y+EPS;
 function step(ax,ay,bx,by,r=R){
  if(!walkable(bx,by,r))return false;
  if(A&&inArena(ax,ay)!==inArena(bx,by)){
   const hit=plane(A.onlyGate.center,[1,0],ax,ay,bx,by,Y);
   // Crossing an authored Rect edge is not itself a portal. Only the one west
   // opening and its collision-clear foot width admit a change of encounter.
   if(!hit||!insideMouth(hit.y,r))return false;
  }
  return true;
 }
 function move(p,dx,dy,{r=R,obstacle=null,onStep=null}={}){
  if(![dx,dy,p.x,p.y].every(Number.isFinite))return {dx:0,dy:0,steps:0,stopped:false};
  const x=p.x,y=p.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy/Y)/STEP));
  if(n>1024)return {dx:0,dy:0,steps:0,stopped:false};
  const qx=dx/n,qy=dy/n;
  let accepted=0,i=0;
  const tryStep=(tx,ty)=>{
   const ax=p.x,ay=p.y;
   if(Math.abs(tx-ax)+Math.abs(ty-ay)<EPS||!step(ax,ay,tx,ty,r)||obstacle?.(tx,ty,ax,ay)===false)return 0;
   p.x=tx;p.y=ty;accepted++;
   return onStep?.(ax,ay,tx,ty,qx*(n-i-1),qy*(n-i-1))===false?2:1;
  };
  for(i=0;i<n;i++){
   let k=tryStep(p.x+qx,p.y+qy);
   if(k===2)return {dx:p.x-x,dy:p.y-y,steps:accepted,stopped:true};
   if(k)continue;
   const order=Math.abs(qx)>Math.abs(qy)/Y?[[qx,0],[0,qy]]:[[0,qy],[qx,0]];
   for(const [u,v] of order)if(tryStep(p.x+u,p.y+v)===2)return {dx:p.x-x,dy:p.y-y,steps:accepted,stopped:true};
  }
  return {dx:p.x-x,dy:p.y-y,steps:accepted,stopped:false};
 }
 function region(x,y){
  if(inArena(x,y))return A.region;
  let nearest=[regions[0][0],Infinity],bestEdge=null;
  for(const [id,r] of regions){
   const dist=d(P(r.anchor),{x,y});
   if(dist<nearest[1])nearest=[id,dist];
   if(padContains(id,x,y))return id;
  }
  for(const e of edges)for(const s of e.segs){
   const [D,q]=toSegment(s.a,s.b,x,y);
   if(D<=e.width/2+EPS&&(!bestEdge||D<bestEdge.D))bestEdge={D,e,along:s.start+q*s.len};
  }
  if(!bestEdge)return nearest[0];
  const {e,along}=bestEdge;
  return e.type==='arena-spur'?e.a:along<=e.len/2?e.a:e.b;
 }
 const pin=id=>layout.pins[id]?P(layout.pins[id].xy):null;
 function boundBoss(p,r=A?.bodyRadius||R){
  const [a,b,c,e]=A.zone;return {x:clamp(p.x,a+r,c-r),y:clamp(p.y,b+r*Y,e-r*Y)};
 }
 return {layout,Y,R,d,clearance,walkable,step,move,region,inArena,insideMouth,padContains,pin,boundBoss,edges,rectGap};
}
function plane(o,n,ax,ay,bx,by,Y){
 const d=(x,y)=>{const z=(x-o[0])*n[0]+(y-o[1])/Y*n[1];return Math.abs(z)<EPS?0:z;};
 const a=d(ax,ay),b=d(bx,by);
 if((a<0&&b<0)||(a>0&&b>0)||Math.abs(b-a)<EPS)return null;
 const f=clamp(-a/(b-a),0,1);
 return {f,a,b,x:ax+(bx-ax)*f,y:ay+(by-ay)*f};
}
function createPurpleGeometry(L,profile){
 const canonicalKeys=['outside','interior'], pairs={outside:'interior',interior:'outside'};
 if(canonicalKeys.some(k=>!L[k]))throw Error('two frozen surfaces are required');
 const Y=L.outside.world.yScale,R=L.outside.world.playerRadius;
 const doorKeys={outside:'dungeon-seam',interior:'outside-seam'}, doors={},width=profile.halfWidth;
 for(const key of canonicalKeys){
  if(L[key].world.yScale!==Y||L[key].world.playerRadius!==R||L[key].world.fixedHz!==60)throw Error('two surfaces must share the 60Hz coordinate contract');
  const p=L[key].pins[doorKeys[key]],anchor=p.xy,normal=p.facingXY,tangent=[1,0];
  if(normal[0]!==0||Math.abs(normal[1])!==1||!(width>R+1&&profile.jambExtent>width))throw Error('this exact portal is N/S and wider than the foot');
  const [x,y]=anchor;
  doors[key]={id:doorKeys[key],anchor,normal,tangent,halfWidth:width,clearHalfWidth:width-R,
   jambs:[[[x-profile.jambExtent,y],[x-width,y]],[[x+width,y],[x+profile.jambExtent,y]]]};
 }
 if(doors.outside.normal[1]!==-doors.interior.normal[1])throw Error('reciprocal portal normals required');
 const outside=createProjectedWalk(L.outside,{walls:doors.outside.jambs});
 const hasSecret=L.interior.corridors.find(e=>e.gate==='optional-paper-wall');
 if(!hasSecret)throw Error('the fold-paper spur must match its plan');
 const open=createProjectedWalk(L.interior,{walls:doors.interior.jambs});
 const closed=createProjectedWalk(L.interior,{walls:doors.interior.jambs,disabledEdges:[hasSecret.id],disabledRegions:[hasSecret.b]});
 const forSurface=(surface,wallOpen)=>surface==='outside'?outside:wallOpen?open:closed;
 function crossing(surface,ax,ay,bx,by,r=R){
  const door=doors[surface], hit=plane(door.anchor,door.normal,ax,ay,bx,by,Y);
  if(!hit||hit.a>EPS||hit.b<=EPS||hit.b<=hit.a||Math.abs(hit.x-door.anchor[0])>width-r+EPS)return null;
  const to=pairs[surface],[x,y]=doors[to].anchor,offs=hit.x-door.anchor[0];
  const localX=bx-door.anchor[0],localY=by-door.anchor[1],next={x:x+localX,y:y+localY};
  if(!forSurface(to,false).walkable(next.x,next.y,r))return null;
  return {surface,to,crossFrom:[hit.x,hit.y],crossTo:[x+offs,y],sourceEnd:[bx,by],newEnd:xy(next),f:hit.f,
   offset:offs,forwards:door.normal[1]<0?'north':'south'};
 }
 function walk(surface,p,dx,dy,{wallOpen=false,obstacle=null,portal=true}={}){
  const K=forSurface(surface,wallOpen), chunks=[];
  let transfer=null;
  K.move(p,dx,dy,{obstacle,onStep:(ax,ay,bx,by,rX,rY)=>{
   chunks.push({surface,a:[ax,ay],b:[bx,by]});
   if(portal)transfer=crossing(surface,ax,ay,bx,by);
   if(!transfer)return;
   // K.move accepts steps on the original surface; the remaining physical
   // motion is consumed at the paired entrance, not lost or remapped to target.
   transfer.remainder=[rX,rY];return false;
  }});
  if(transfer){
   [p.x,p.y]=transfer.newEnd;
   forSurface(transfer.to,wallOpen).move(p,...transfer.remainder,{onStep:(ax,ay,bx,by)=>{chunks.push({surface:transfer.to,a:[ax,ay],b:[bx,by]});}});
  }
  return {surface:transfer?.to||surface,transfer,chunks};
 }
 return {layouts:L,Y,R,doors,outside,closed,open,forSurface,walk,crossing};
}
G.createProjectedWalk=createProjectedWalk;G.createPurpleGeometry=createPurpleGeometry;
if(typeof module==='object'&&module.exports)module.exports={createProjectedWalk,createPurpleGeometry};
})(globalThis);
