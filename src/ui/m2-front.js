/* Morning Moss connected-world frontend.
 * Layout in authored/projected world XY; yScale is a distance effect, not a second paint transform.
 * No simulation, inputs, save writes or screen-to-world travel decisions in this module.
 */
(function (global) {
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const q=(a,b,t)=>a+(b-a)*t;
  const pi=Math.PI, TAU=pi*2;
  const finite=(x,y)=>Number.isFinite(x)?x:y;
  const inRect=(x,y,r)=>x>=r[0]&&x<=r[2]&&y>=r[1]&&y<=r[3];
  const path=(c,pts)=>{
    c.beginPath();
    c.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)c.lineTo(pts[i][0],pts[i][1]);
  };
  const stroke=(c,pts,color,width)=>{
    path(c,pts);c.strokeStyle=color;c.lineWidth=width;c.stroke();
  };
  const ell=(c,x,y,rx,ry,fill,edge,width=1)=>{
    c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);
    if(fill){c.fillStyle=fill;c.fill()}if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
  };
  const flat=(c,pts,fill,border,width=1)=>{
    path(c,pts);c.closePath();if(fill){c.fillStyle=fill;c.fill()}
    if(border){c.strokeStyle=border;c.lineWidth=width;c.stroke()}
  };
  function rr(c,x,y,w,h,r){
    const d=Math.min(r,h/2,w/2);c.beginPath();c.moveTo(x+d,y);
    c.lineTo(x+w-d,y);c.quadraticCurveTo(x+w,y,x+w,y+d);c.lineTo(x+w,y+h-d);
    c.quadraticCurveTo(x+w,y+h,x+w-d,y+h);c.lineTo(x+d,y+h);c.quadraticCurveTo(x,y+h,x,y+h-d);
    c.lineTo(x,y+d);c.quadraticCurveTo(x,y,x+d,y);
  }
  function newCanvas(w,h){
    let out;
    if(typeof OffscreenCanvas==='function')out=new OffscreenCanvas(w,h);
    else if(global.document){out=global.document.createElement('canvas');out.width=w;out.height=h}
    return out;
  }
  const wp=(v,x,y,pad=9)=>x>=v.left-pad&&x<=v.right+pad&&y>=v.top-pad&&y<=v.bottom+pad;
  function createM2Front(map,opt={}){
    if(!map || !map.world || !map.encounter || !map.regions || !Array.isArray(map.corridors))
      throw new TypeError('Missing Morning Moss layout');
    const {width:WW,height:WH,yScale:proj}=map.world;
    const region=map.regions,gz=map.encounter.zone,gate=map.encounter.onlyGate.segment;
    const main=map.corridors.filter(e=>e.type==='loop');
    const spur=map.corridors.find(e=>e.type==='arena-spur');
    const secret=map.corridors.find(e=>e.type==='secret-spur');
    const nav=[],names={
      dock:{title:region.dock.name,icon:'dock'},
      grove:{title:region.grove.name,icon:'grove'},
      mist:{title:region.mist.name,icon:'mist'},
      arena:{title:region.arena.name,icon:'arena'},
      cove:{title:region.cove.name,icon:'cove'}
    };
    const v={x:0,y:0,left:0,top:0,right:0,bottom:0,w:0,h:0,width:0,height:0,scale:1,sx:0,sy:0,cx:0,cy:0,screenW:1,screenH:1};
    const cam={live:false,cx:0,cy:0,lookX:0,lookY:0};
    const mini=opt.mapCanvas, mctx=mini?.getContext('2d');
    let mapPlate=[],lastMini='',lastRegion='',lastHint='',lastMiniClock=-99;
    function metric(x,y){return Math.hypot(x,y/proj)}
    function distTo(x,y,p){return metric(x-p[0],y-p[1])}
    // Intersect source plan mouths with their polyline. Route arrow follows the path tangent,
    // not the straight bearing to a room anchor (which can point right through empty sea).
    function tangent(e,start,way){
      let best=1e99,d=[1,0];
      for(let j=0;j<e.points.length-1;j++){
        const a=e.points[j],b=e.points[j+1],dx=b[0]-a[0],dy=(b[1]-a[1])/proj,rr=dx*dx+dy*dy,
          t=rr?clamp(((start[0]-a[0])*dx+(start[1]-a[1])*dy/proj)/rr,0,1):0,
          r=distTo(start[0],start[1],[a[0]+dx*t,a[1]+dy*proj*t]);
        if(r<best&&rr){const m=Math.sqrt(rr)*way;best=r;d=[dx/m,dy*proj/m]}
      }
      return d;
    }
    for(const e of [...main,spur].filter(Boolean)){
      for(const [way,point,src,dst] of [[1,e.mouthA,e.a,e.b],[-1,e.mouthB,e.b,e.a]]){
        const [dx,dy]=tangent(e,point,way),nx=-dy/proj,ny=dx*proj,
          loc=[point[0]+dx*9,point[1]+dy*9],
          off=(e.type==='arena-spur'?26:30)*way;
        // Sign is set beside the walking centerline. No wall, hitbox or input interception.
        const post=[point[0]+nx*off-10*dx,point[1]+ny*off-10*dy];
        nav.push({id:e.id+':'+src,point:loc,source:src,target:dst,type:e.type,dx,dy,nx,ny,post});
      }
    }
    const lateral=n=>n.type==='loop'?'环路':'斗场支路';
    const labelFor=n=>names[n.target].title;
    function updateCamera(actor,CW,CH,dt=1/60,o={}){
      v.screenW=Math.max(1,finite(CW,1));v.screenH=Math.max(1,finite(CH,1));
      const portrait=v.screenH>v.screenW;
      const preferred=portrait? Math.max(v.screenW/565,v.screenH/1160) : Math.max(v.screenW/940,v.screenH/568);
      // One scalar for both axes, including the map's already projected Y.
      const floorZoom=Math.max(v.screenW/(WW-18),v.screenH/(WH-18));
      v.scale=Math.max(floorZoom,clamp(finite(o.zoom,preferred),.46,1.62));
      v.w=v.width=v.screenW/v.scale;v.h=v.height=v.screenH/v.scale;
      const bound = (x,len,size,margin)=>len>=size+2*margin?size*.5:clamp(x,len*.5-margin,size+margin-len*.5);
      // Keep a small world overscan for attack shake. This prevents the world-cache edge
      // from becoming a dark vertical seam on a wide or portrait screen.
      const marginX=-8,marginY=-8;
      const ax=finite(actor?.x,map.pins['dock-spawn'].xy[0]),ay=finite(actor?.y,map.pins['dock-spawn'].xy[1]);
      const amt=finite(o.moving,1),lookTargetX=clamp(finite(o.lookX,0),-1,1)*35*amt,
        lookTargetY=clamp(finite(o.lookY,0),-1,1)*25*amt;
      const d=clamp(finite(dt,1/60),0,.067), snap=!cam.live||o.reset===true;
      const lk=1-Math.exp(-d*5.8), k=1-Math.exp(-d*8.5);
      cam.lookX=snap?0:q(cam.lookX,lookTargetX,lk);
      cam.lookY=snap?0:q(cam.lookY,lookTargetY,lk);
      // Actor sits around mid-screen. A small vertical framing bias leaves room for health HUD
      // while keeping the left/right lower touch controls independent of the camera.
      const targetX=bound(ax+cam.lookX,v.w,WW,marginX);
      const targetY=bound(ay+cam.lookY+v.h*.028,v.h,WH,marginY);
      cam.cx=bound(snap?targetX:q(cam.cx,targetX,k),v.w,WW,marginX);
      cam.cy=bound(snap?targetY:q(cam.cy,targetY,k),v.h,WH,marginY);
      cam.live=true;v.cx=cam.cx;v.cy=cam.cy;v.left=v.x=cam.cx-v.w*.5;v.top=v.y=cam.cy-v.h*.5;
      v.right=v.left+v.w;v.bottom=v.top+v.h;v.sx=-v.left*v.scale;v.sy=-v.top*v.scale;
      return v;
    }
    function apply(c,view,dpr=1,shakeX=0,shakeY=0){
      const d=finite(dpr,1),sc=view.scale*d;
      c.setTransform(sc,0,0,sc,(view.sx+finite(shakeX,0))*d,(view.sy+finite(shakeY,0))*d);
    }
    function fillOcean(c,dpr=1,view=v,t=0){
      const base=opt.seaColor||'#2d7180';
      c.save();c.setTransform(1,0,0,1,0,0);c.fillStyle=base;c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore();
      // Optional backdrop fill for non-scenic harness or loading; regular world art supplies sea.
      if(opt.oceanTexture!==true)return;
      c.save();apply(c,view,dpr);
      c.lineCap='round';c.lineWidth=1.1;
      for(let y=Math.floor(view.top/70)*70-34;y<=view.bottom+44;y+=70){
        for(let x=Math.floor(view.left/98)*98-76;x<=view.right+83;x+=98){
          const h=Math.sin(x*3.15+y*.92),px=x+39*h,py=y+20*Math.cos(y*.77+x*2.11),l=9+Math.abs(h)*21,
            a=.105+.065*Math.sin(t*1.13+h*6);
          c.strokeStyle='rgba(199,230,211,'+a.toFixed(3)+')';
          c.beginPath();c.moveTo(px-l,py);c.quadraticCurveTo(px,py-3,px+l,py);c.stroke();
        }
      }
      c.restore();
    }
    function ar(c,cx,cy,dx,dy,w){
      const dn=Math.hypot(dx,dy)||1;dx/=dn;dy/=dn;
      const sx=-dy,sy=dx;
      path(c,[[cx-dx*w*.48+sx*w*.55,cy-dy*w*.48+sy*w*.55],
              [cx+dx*w*.31,cy+dy*w*.31],
              [cx-dx*w*.48-sx*w*.55,cy-dy*w*.48-sy*w*.55]]);
    }
    function marker(c,type,x,y,r,color,edge){
      if(type==='arena'){
        flat(c,[[x,y-r],[x+r*.93,y+r*.70],[x-r*.93,y+r*.70]],color,edge,1.1);
      }else if(type==='grove'){ // paper-leaf cluster; still reads at the reduced minimap size.
        flat(c,[[x,y-r],[x+r,y+r*.1],[x+r*.56,y+r*.9],[x-r*.51,y+r*.9],[x-r,y+r*.1]],color,edge,1);
      }else if(type==='cove'){flat(c,[[x,y-r],[x+r*.81,y],[x,y+r],[x-r*.81,y]],color,edge,1.1)
      }else if(type==='dock'){flat(c,[[x-r,y-r*.54],[x+r*.72,y-r*.54],[x+r,y+r*.6],[x-r,y+r*.6]],color,edge,1.1)
      }else {ell(c,x,y,r*.82,r*.82,color,edge,1.05)}
    }
    function nearestSigns(s,max=127){
      if(s.mode!=='play'||!Number.isFinite(s.x)||!Number.isFinite(s.y))return [];
      const pool=nav.filter(n=>n.source!=='arena'&&n.source!=='cove'), candidates=[];
      // Rank by proximity to mouths, not the paper peg which may sit on either shoulder.
      for(const n of pool){
        const r=distTo(s.x,s.y,n.point);
        if(r>max)continue;
        const entry={...n,dist:r};
        if(n.type==='arena-spur'&&s.x<gz[0]-102&&!s.bossCleared)entry.dist+=17;
        candidates.push(entry);
      }
      candidates.sort((a,b)=>a.dist-b.dist);
      return candidates;
    }
    function hintFor(state,interaction=''){
      // Interactions supplied by gameplay always win. Route text never substitutes an "enter" action.
      if(interaction||state.mode!=='play')return interaction;
      if(state.region==='cove')return '密室支路 · 从水帘原路返回';
      if(inRect(state.x,state.y,gz)){
        const at=distTo(state.x,state.y,map.encounter.onlyGate.center);
        if(at<89)return state.bossCleared?'斗场已清理 · 从原入口返回':'斗场内 · 从原入口可退出';
        return '';
      }
      const exit=distTo(state.x,state.y,map.encounter.onlyGate.center);
      if(exit<147&&state.x<gz[0])
        return state.bossCleared?'支路 · 苔冠斗场已清理':'斗场支路 · 进入才开战，可原路退出';
      const near=nearestSigns(state);
      if(!near.length)return '';
      const safe=near.filter(n=>n.type==='loop'&&n.source===near[0].source);
      if(safe.length>1&&safe[1].dist-safe[0].dist<26)
        return '环路 · '+labelFor(safe[0])+' / '+labelFor(safe[1]);
      if(near[0].type==='arena-spur')return state.bossCleared?'斗场支路已清理 · 环路无需进场':'斗场是支路 · 环路无需进场';
      return '沿环路走 · '+labelFor(near[0]);
    }
    function sign(c,n,state,view){
      const [x,y]=n.point,[px,py]=n.post;
      if(!wp(view,x,y,46))return;
      const boss=n.type==='arena-spur',
        clear=boss&&state.bossCleared,
        close=distTo(state.x,state.y,n.point)<142,
        floor=boss?(clear?'#c6bd7a':'#d9945e'):'#c3da99',
        lit=boss?(clear?'#f4e3a2':'#ffda92'):'#e6f1ba';
      if(n.source==='arena'&&!inRect(state.x,state.y,gz))return;
      c.save();c.lineCap='round';c.lineJoin='round';
      // Two short paper chevrons in the source path; no solid line implies a barrier.
      const [dx,dy,nx,ny]=[n.dx,n.dy,n.nx,n.ny];
      c.globalAlpha=close?.9:.62;
      ell(c,x,y,15,10,'#3445314d');
      for(let j=0;j<2;j++){
        const x1=x+dx*(j*8.8-4),y1=y+dy*(j*8.8-4);
        c.lineWidth=4;c.strokeStyle='#4a5b4a';ar(c,x1,y1,dx,dy,6.3);c.stroke();
        c.lineWidth=1.8;c.strokeStyle=lit;ar(c,x1,y1,dx,dy,6.3);c.stroke();
      }
      c.globalAlpha=close?1:.77;
      ell(c,px,py+2,9,4,'#443d3655');stroke(c,[[px,py+1],[px,py-15]],'#655440',3.2);
      stroke(c,[[px-.86,py],[px-.86,py-16]],'#dfc894',1);
      marker(c,boss?'arena':(names[n.target]?.icon||'mist'),px,py-19,6.1,floor,'#fff2bd');
      c.restore();
    }
    function zoneMarks(c,state,view){
      if(!wp(view,gate[0][0],(gate[0][1]+gate[1][1])*.5,180))return;
      const isCleared=state.bossCleared,e=isCleared?'#d5d49a':'#e4a56d',
        f=isCleared?'#777f58':'#867053';
      const x=gate[0][0],y0=gate[0][1],y1=gate[1][1];
      c.save();c.lineCap='round';c.lineJoin='round';
      // Brick lip sits only on x >= zone edge. Only interruption is the approved opening.
      for(const [a,b] of [[gz[1]+8,y0-6],[y1+6,gz[3]-8]]){
        stroke(c,[[x+1,a],[x+1,b]],'#623c30a6',4);
        c.setLineDash([4,7]);stroke(c,[[x+3.8,a],[x+3.8,b]],e,1.8);c.setLineDash([]);
      }
      for(const y of [y0,y1]){
        ell(c,x+3,y,8,4,'#6a513f91');
        flat(c,[[x,y],[x+8,y+.8],[x+10,y-13],[x+2,y-15]],f,'#edd6a2');
        flat(c,[[x+2,y-15],[x+9,y-14],[x+11,y-20],[x+4,y-21]],e,'#f9e8b5');
      }
      for(let j=0;j<5;j++){
        const y=q(y0+8,y1-8,j/4);
        stroke(c,[[x+5,y-2],[x+12,y+1]],e,1.5);
      }
      c.restore();
    }
    function drawGround(c,state,view=v){
      for(const n of nav)sign(c,n,state,view);
      zoneMarks(c,state,view);
    }
    function clipCombat(c,fn,state){
      // Canvas-only fence. Gameplay must still enforce target/epoch/damage checks.
      if(state && (!state.bossActive||state.bossCleared))return;
      c.save();try{
        c.beginPath();c.rect(gz[0],gz[1],gz[2]-gz[0],gz[3]-gz[1]);c.clip();return fn(c);
      }finally{c.restore()}
    }
    function sortActors(list){
      const y=o=>Array.isArray(o)?o[0]:o.y;
      // Sort a shallow copy; actors from the game and foreground from art share world feet Y.
      return list.slice().sort((a,b)=>finite(y(a),0)-finite(y(b),0));
    }
    function drawActors(c,list){
      for(const r of sortActors(list))if(Array.isArray(r))r[1](c);else if(typeof r.draw==='function')r.draw(c);
    }
    function roofAlpha(o,p){
      if(!o.fadeBounds||!p)return 1;
      const [x0,y0,x1,y1]=o.fadeBounds;
      if(!inRect(p.x,p.y,[x0,y0,x1,y1]))return 1;
      const edge=Math.min(p.x-x0,p.y-y0,x1-p.x,y1-p.y),k=clamp(edge/12,0,1);
      return q(1,clamp(finite(o.fadeAlpha,.40),.16,.95),k*k*(3-2*k));
    }
    function drawRoofAfter(c,roof,p,view=v){
      // Only last-pass roof sheets: normal trunks/actors go through depth sorting.
      for(const o of sortActors(roof||[])){
        if(typeof o.draw!=='function')continue;
        const b=o.bounds;
        if(b&&!(b[2]>=view.left&&b[0]<=view.right&&b[3]>=view.top&&b[1]<=view.bottom))continue;
        const a=roofAlpha(o,p);c.save();c.globalAlpha*=a;o.draw(c);c.restore();
      }
    }
    function miniProject(w,h){
      // Tight read-only overview; use margins derived from the authored map, not screenshots.
      const b=[112,90,1549,1118],s=Math.min((w-16)/(b[2]-b[0]),(h-12)/(b[3]-b[1]));
      return {s,xy:(x,y)=>[(w-(b[2]-b[0])*s)*.5+(x-b[0])*s,(h-(b[3]-b[1])*s)*.5+(y-b[1])*s]};
    }
    function overviewPlate(c,w,h,s,expand){
      const {xy,s:scale}=miniProject(w,h);
      const selected=Array.isArray(s.seen)?new Set(s.seen):new Set();
      const water=expand?'#205764':'#214e58', oldRoad='#87a88b', walk='#afc7a0',
        muted='#8da18b', border='#b9c9a373', red=s.bossCleared?'#badc94':'#e7ac75';
      c.clearRect(0,0,w,h);rr(c,1,1,w-2,h-2,Math.max(6,Math.min(w,h)*.1));
      c.fillStyle=water;c.fill();
      c.save();c.clip();
      if(expand){
        c.strokeStyle='#4d7b795c';c.lineWidth=1;
        for(let y=16;y<h;y+=19)stroke(c,[[0,y],[w,y]],'#45757664',.7);
      }
      const roads=[...main,spur];
      if(s.coveFound)roads.push(secret);
      for(const e of roads.filter(Boolean)){
        const coords=e.points.map(a=>xy(...a)),b=e.type==='loop',z=e.type==='secret-spur';
        c.lineCap='round';c.lineJoin='round';stroke(c,coords,'#254f51',Math.max(4,e.width*scale*.84+1.8));
        if(z)c.setLineDash([3,3]);
        stroke(c,coords,b?(expand?walk:oldRoad):z?'#9bbcaf':red,Math.max(2,e.width*scale*.59));c.setLineDash([]);
      }
      const reg=['dock','grove','mist','arena',...(s.coveFound?['cove']:[])];
      for(const k of reg){
        const x=region[k],p=x.walkPad,[cx,cy]=xy(...x.anchor);
        if(k==='arena'){
          const b=p.bounds,a=xy(b[0],b[1]),f=xy(b[2],b[3]);
          rr(c,a[0],a[1],f[0]-a[0],f[1]-a[1],3);
          c.fillStyle=s.bossCleared?'#78906f':'#94614f';c.fill();
          c.strokeStyle=red;c.lineWidth=1.0;c.stroke();
          const py=xy(...gate[0]),qy=xy(...gate[1]);
          stroke(c,[py,qy],'#ffdf9a',expand?2:1.3);
        }else{
          ell(c,cx,cy,p.radius*scale,p.radius*scale*proj,selected.has(k)?x.accent:muted,border,.8);
        }
        marker(c,names[k].icon,cx,cy,expand?6.4:3.7,k==='arena'?red:'#f8e7b8','#466866');
        if(expand){
          c.textAlign='center';c.font='700 12px system-ui,"Noto Sans CJK SC",sans-serif';
          const ty=cy+(k==='arena'?31:28);
          c.lineWidth=3;c.strokeStyle=water;c.strokeText(x.name,cx,ty);
          c.fillStyle='#ffefcb';c.fillText(x.name,cx,ty);
        }
      }
      c.restore();
      return xy;
    }
    function overviewPointer(c,w,h,state,xy,expand){
      if(!Number.isFinite(state.x)||!Number.isFinite(state.y))return;
      const [a,b]=xy(state.x,state.y),x=clamp(a,5,w-5),y=clamp(b,5,h-5),r=expand?7.2:4.8;
      ell(c,x,y,r,r,'#f9e4a3','#28555b',expand?2:1.5);
      const ang=Math.atan2(finite(state.dirY,0)*proj,finite(state.dirX,1));
      c.save();c.translate(x,y);c.rotate(ang);flat(c,[[r+.5,0],[-1.8,-r*.62],[-1.8,r*.62]],'#fff8db','#446c61',.65);c.restore();
    }
    function drawOverview(c,state,opts={}){
      const w=opts.width||c.canvas.width,h=opts.height||c.canvas.height;
      const xy=overviewPlate(c,w,h,state,opts.expanded===true);
      overviewPointer(c,w,h,state,xy,opts.expanded===true);
    }
    function renderMini(state,t=0,force=false){
      if(!mini||!mctx)return;
      const w=mini.width,h=mini.height,mapKey=[w,h,Boolean(state.coveFound),Boolean(state.bossCleared),Array.isArray(state.seen)?state.seen.slice().sort().join(','):''].join(':');
      const xy=miniProject(w,h).xy,[x,y]=xy(state.x,state.y);
      const angle=Math.atan2(finite(state.dirY,0)*proj,finite(state.dirX,1));
      const drawKey=mapKey+':'+Math.round(x*2)+':'+Math.round(y*2)+':'+Math.round(angle*3);
      if(!force && (drawKey===lastMini || t>0&&t-lastMiniClock<.075&&mapPlate[0]===mapKey))return;
      const st=(force||mapPlate[0]!==mapKey);
      if(st){
        const plate=(mapPlate[1]&&mapPlate[1].width===w&&mapPlate[1].height===h)?mapPlate[1]:newCanvas(w,h);
        if(!plate){drawOverview(mctx,state);return}
        overviewPlate(plate.getContext('2d'),w,h,state,false);mapPlate=[mapKey,plate];
      }
      mctx.setTransform(1,0,0,1,0,0);mctx.clearRect(0,0,w,h);
      mctx.drawImage(mapPlate[1],0,0);overviewPointer(mctx,w,h,state,xy,false);
      lastMini=drawKey;lastMiniClock=t;
    }
    function tick(state){
      if(state.mode!=='play')return;
      if(opt.roomLabel){
        const text=names[state.region]?.title||'晨苔岛 · 岸间小径';
        if(lastRegion!==text||opt.roomLabel.textContent!==text){
          opt.roomLabel.textContent=text;lastRegion=text;
        }
      }
      if(opt.hint&&state.hudOwnsHint!==true){
        const text=hintFor(state,state.contextHint||'');
        if(lastHint!==text||opt.hint.textContent!==text){
          opt.hint.textContent=text;opt.hint.classList.toggle('empty',!text);lastHint=text;
        }
      }
      renderMini(state,finite(state.t,0));
    }
    function screenToWorld(p,view=v){
      return {x:(p.x-view.sx)/view.scale,y:(p.y-view.sy)/view.scale};
    }
    return Object.freeze({
      camera:updateCamera,apply,fillOcean,drawGround,clipCombat,sortActors,drawActors,drawRoofAfter,roofAlpha,
      drawOverview,renderMini,tick,hintFor,screenToWorld,view:()=>({...v}),getSigns:()=>nav.map(o=>({...o,point:o.point.slice(),post:o.post.slice()}))
    });
  }
  global.createM2Front=createM2Front;
})(globalThis);
