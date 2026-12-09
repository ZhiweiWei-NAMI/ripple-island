// Pure movement geometry for a projected, mutually traversable world.
// No DOM, no persistence, and no visual art. Exposes a browser/Node test seam.
(function (host) {
  'use strict';
  function createM2Kernel(layout) {
    const W=layout.world, Y=W.yScale, radius=W.playerRadius, {zone,bodyRadius}=layout.encounter;
    const clip=(v,a,b)=>Math.max(a,Math.min(b,v)), sq=x=>x*x;
    const [zx,zy,ex,ey]=zone, bossSafeMin=layout.encounter.retreatBuffer?.untilX??zx;
    const regions=Object.entries(layout.regions);
    function d(a,b){return Math.hypot(a.x-b.x,(a.y-b.y)/Y)}
    function rectGap(x,y,[x0,y0,x1,y1]) {
      if(x>=x0&&x<=x1&&y>=y0&&y<=y1) return Math.min(x-x0,x1-x,(y-y0)/Y,(y1-y)/Y);
      return -Math.hypot(x-clip(x,x0,x1),(y-clip(y,y0,y1))/Y);
    }
    const edges=layout.corridors.map(edge=>{
      let until=0;
      return {...edge,segs:edge.points.slice(1).map(([ex,ey],i)=>{
        const [x,y]=edge.points[i],dx=ex-x,dy=(ey-y)/Y,w2=sq(dx)+sq(dy),len=Math.sqrt(w2),start=until;
        until+=len;return {x,y,dx,dy,len,w2,start};
      }),len:until};
    });
    function segmentDistance(x,y,e){
      const dx=x-e.x,dy=(y-e.y)/Y,t=clip((dx*e.dx+dy*e.dy)/e.w2,0,1);
      return {dist:Math.hypot(dx-e.dx*t,dy-e.dy*t),along:e.start+e.len*t};
    }
    function padGap(x,y,r) {
      const p=r.walkPad;
      return p.shape==='rect'?rectGap(x,y,p.bounds):p.radius-Math.hypot(x-r.anchor[0],(y-r.anchor[1])/Y);
    }
    function padContains(r,x,y,eps=0){const a=layout.regions[r];return a&&padGap(x,y,a)>=eps;}
    function clearance(x,y){
      let s=-Infinity;
      for(const [,r] of regions)s=Math.max(s,padGap(x,y,r));
      for(const e of edges)for(const l of e.segs)s=Math.max(s,e.width*.5-segmentDistance(x,y,l).dist);
      return s;
    }
    function walkable(x,y,r=radius){
      if(!Number.isFinite(x)||!Number.isFinite(y)||x<r||x>W.width-r||y<r*Y||y>W.height-r*Y)return false;
      return clearance(x,y)>=r-1e-7;
    }
    const pin=id=>{const p=layout.pins[id].xy;return {x:p[0],y:p[1]}};
    function inArena(x,y){
      return x>=zx&&x<=ex&&y>=zy&&y<=ey;
    }
    function bodyInArena(x,y,r=bodyRadius){
      return x>=bossSafeMin+r-1e-7&&x<=ex-r+1e-7&&y>=zy+r*Y-1e-7&&y<=ey-r*Y+1e-7;
    }
    function boundBoss(a,r=bodyRadius) {
      a.x=clip(a.x,bossSafeMin+r,ex-r);a.y=clip(a.y,zy+r*Y,ey-r*Y);return a;
    }
    function insideMouth(y,r=0){
      const [[,low],[,high]]=layout.encounter.onlyGate.segment;
      return y>=low+r*Y-1e-6&&y<=high-r*Y+1e-6;
    }
    function legalStep(ax,ay,bx,by,r){
      const was=inArena(ax,ay),now=inArena(bx,by);
      if(was!==now) {
        // Players may cross the arena wall only along the single specified gate.
        if((ax<zx)===(bx<zx)||Math.abs(bx-ax)<1e-8)return false;
        const at=ay+(by-ay)*((zx-ax)/(bx-ax));
        if(!insideMouth(at,r))return false;
      }
      // No radius slop through non-mouthed segments even when both centres are inside.
      if(now&&rectGap(bx,by,zone)<r-1e-6){
        if(bx>zx+r||!insideMouth(by,r)||by<zy+r*Y||by>ey-r*Y)return false;
      }
      return walkable(bx,by,r);
    }
    function movePlayer(a,tx,ty,r=radius,obstacle=null) {
      const startX=a.x,startY=a.y,n=Math.max(1,Math.ceil(Math.hypot(tx-a.x,(ty-a.y)/Y)/4.0));
      if(!Number.isFinite(n)||n>1024)return {crossed:false,dx:0,dy:0};
      const dx=(tx-a.x)/n,dy=(ty-a.y)/n;
      const pass=(xx,yy)=>legalStep(a.x,a.y,xx,yy,r)&&(!obstacle||obstacle(xx,yy,a.x,a.y));
      for(let i=0;i<n;i++){
        if(pass(a.x+dx,a.y+dy)){a.x+=dx;a.y+=dy;continue;}
        const order=Math.abs(dx)>Math.abs(dy)/Y?['x','y']:['y','x'];
        for(const axis of order){
          const xx=a.x+(axis==='x'?dx:0),yy=a.y+(axis==='y'?dy:0);
          if(pass(xx,yy)){a.x=xx;a.y=yy}
        }
      }
      return {crossed:inArena(startX,startY)!==inArena(a.x,a.y),dx:a.x-startX,dy:a.y-startY};
    }
    function markRegion(x,y) {
      if(inArena(x,y))return 'arena';
      if(padContains('cove',x,y,0))return 'cove';
      let closest=['dock',Infinity];
      for(const [k,r] of regions){
        if(k==='arena'||k==='cove')continue;
        const dist=Math.hypot(x-r.anchor[0],(y-r.anchor[1])/Y);
        if(dist<closest[1])closest=[k,dist];
        if(dist<=r.walkPad.radius)return k;
      }
      let best=null;
      for(const e of edges)for(const seg of e.segs){
        const rd=segmentDistance(x,y,seg);
        if(best===null||rd.dist<best.dist)best={...rd,e};
      }
      if(best&&best.dist<=best.e.width*.5){
        if(best.e.type!=='loop')return 'mist';
        return best.along<=best.e.len*.5?best.e.a:best.e.b;
      }
      return closest[0];
    }
    function anchorFor(old,boss) {
      if(old==='arena')return pin(boss?'seal':'arena-return-safe');
      const k=layout.migration.legacyRoomAnchors[old];
      if(k)return pin(k);
      if(old==='cove')return pin('clover-chest');
      return pin('dock-spawn');
    }
    function savedPosition(id,x,y,boss,isLegacy=false){
      if(isLegacy||!walkable(x,y))return anchorFor(id,boss);
      if(inArena(x,y)&&!boss)return pin('arena-return-safe');
      // Never trust a forged room label over world geometry.
      return {x,y};
    }
    function camera(x,y,w,h){
      w=Math.min(W.width,w);h=Math.min(W.height,h);
      return {x:clip(x-w*.5,0,W.width-w),y:clip(y-h*.5,0,W.height-h),w,h};
    }
    return {layout,Y,edges,walkable,clearance,movePlayer,markRegion,inArena,bodyInArena,boundBoss,savedPosition,pin,insideMouth,padContains,camera,d,rectGap};
  }
  host.createM2Kernel=createM2Kernel;
  if(typeof module!=='undefined'&&module.exports)module.exports=createM2Kernel;
})(typeof globalThis!=='undefined'?globalThis:this);
