/* Moon Shell M2 scene -- original paper-and-shell shore, not a repainted Morning Moss.
   Classic JS, no external image. Actor/physics/tide rules are supplied by runtime.
   All public times in seconds; world y is the projected Y in the locked JSON. */
(function(host){
'use strict';
const TWOPI=2*Math.PI, PI=Math.PI;
const lerp=(a,b,v)=>a+(b-a)*v, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ht=(x,y)=>Math.hypot(x,y);
function rng(seed){return ()=>{let v=seed+=0x6d2b79f5;v=Math.imul(v^v>>>15,v|1);v^=v+Math.imul(v^v>>>7,v|61);return ((v^v>>>14)>>>0)/4294967296;};}
const pick=(x,r)=>x[Math.floor(r()*x.length)];
function pv(ctx,pts,mat){if(!pts.length)return;ctx.beginPath();ctx.moveTo(...pts[0]);for(const b of pts.slice(1))ctx.lineTo(...b);ctx.closePath();ctx.fillStyle=mat;ctx.fill();}
function ln(ctx,pts,mat,w){if(!pts.length)return;ctx.beginPath();ctx.moveTo(...pts[0]);for(const b of pts.slice(1))ctx.lineTo(...b);ctx.strokeStyle=mat;ctx.lineWidth=w;ctx.stroke();}
function ell(ctx,x,y,rx,ry,col,a=0,outline=null,w=1){if(rx<=0||ry<=0)return;ctx.beginPath();ctx.ellipse(x,y,rx,ry,a,0,TWOPI);ctx.fillStyle=col;ctx.fill();if(outline){ctx.strokeStyle=outline;ctx.lineWidth=w;ctx.stroke();}}
function cf(x,y){const c=typeof document==='undefined'?new OffscreenCanvas(x,y):document.createElement('canvas');c.width=x;c.height=y;return c;}
function cp(a,p){const q=a.slice(0);for(let j=0;j<q.length;j++)q[j]=p(q[j],j);return q;}
function geometry(map){
 const Y=map.world.yScale,corr=map.corridors,rs=Object.values(map.regions),segs=corr.flatMap(e=>e.points.slice(1).map((b,i)=>{
    const a=e.points[i],x=a[0],y=a[1]/Y,dx=b[0]-x,dy=b[1]/Y-y,L2=dx*dx+dy*dy;return {x,y,dx,dy,ex:b[0],ey:b[1]/Y,L2,r:e.width*.5};}));
 function disk(p,x,y,r){
    p.moveTo(x+r,y);p.ellipse(x,y,r,r,0,0,TWOPI,false);p.closePath();
 }
 function strokeMask(p,d,r){
    const a=Math.atan2(d.dy,d.dx),u=Math.cos(a+PI*.5),v=Math.sin(a+PI*.5);
    // Clockwise boundary (canvas y-down, arches use positive angles), so union is nonzero.
    p.moveTo(d.x-u*r,d.y-v*r);p.lineTo(d.ex-u*r,d.ey-v*r);
    p.arc(d.ex,d.ey,r,a-PI*.5,a+PI*.5);p.lineTo(d.x+u*r,d.y+v*r);
    p.arc(d.x,d.y,r,a+PI*.5,a+PI*1.5);p.closePath();
 }
 function footprint(pad=0){
    const p=new Path2D();
    for(const s of rs){
        const x=s.anchor[0],y=s.anchor[1]/Y,z=s.walkPad;
        if(z.shape==='disk'){disk(p,x,y,z.radius+pad);}
        else{
          const [a,b,c,d]=z.bounds;
          p.rect(a-pad,b/Y-pad,c-a+2*pad,(d-b)/Y+2*pad);
        }
    }
    for(const z of segs)strokeMask(p,z,z.r+pad);
    const out=new Path2D();out.addPath(p,new DOMMatrix().scale(1,Y));return out;
 }
 function boundary(x,y){
    const q=y/Y;let d=1e12;
    for(const s of rs){
        const k=s.walkPad;
        if(k.shape==='disk'){d=Math.min(d,ht(x-s.anchor[0],q-s.anchor[1]/Y)-k.radius);}
        else{const [a,b,c,f]=k.bounds,dx=Math.max(a-x,x-c),dy=Math.max(b-y,y-f)/Y;d=Math.min(d,ht(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy)));}
    }
    for(const s of segs){
        const t=clamp(((x-s.x)*s.dx+(q-s.y)*s.dy)/s.L2,0,1);
        d=Math.min(d,ht(x-s.x-s.dx*t,q-s.y-s.dy*t)-s.r);
    }
    return d;
 }
 return {footprint,boundary,Y};
}
const PALE=['#d7dec9','#f4dfbb','#d8ccbf','#f3e4ce','#d9c2a4','#bacccc'];
const SEA=['#5ea9aa','#899f9e','#72aeb4','#9fbbb8','#426f83','#54868e'];
const DEEP=['#7a858b','#677a86','#9ca2a4','#a0afb0','#8d929b','#829ba3'];
const CORAL=['#be856f','#d99e84','#d08778','#f1b799','#b66e60','#e7b590'];
function foldShell(ctx,x,y,w,h,s,variant=0,dir=0){
 const r=rng(s),c=variant===0?PALE:variant===1?CORAL:SEA;
 ctx.save();ctx.translate(x,y);ctx.rotate(dir);
 ell(ctx,4,3,w*.69, h*.135,'#31445144');
 const n=9,pts=[],base=[0,-h*.056];
 for(let i=0;i<=n*2;i++){
    const t=i/(n*2),a=PI+t*PI,rr=i%2===0?1:.93;
    pts.push([Math.cos(a)*w*.61*rr, h*.045+Math.sin(a)*h*rr*(.80+.19*Math.sin(PI*t))]);
 }
 pv(ctx,[base,...pts],c[1]);
 for(let i=1;i<pts.length;i+=2){
    const a=pts[i-1],b=pts[i],z=pts[i+1],f0=[base[0]+a[0]*.37,base[1]+a[1]*.43],f1=[b[0]*.56,b[1]*.56];
    pv(ctx,[base,a,b],pick(c,r));pv(ctx,[base,b,z],pick(c,r));pv(ctx,[f0,a,b,f1],c[(i+3)%c.length]);
    ln(ctx,[base,f1,b],variant===0?'#fbecdbb8':'#f5d2ae90',Math.max(.55,w*.015));
 }
 ln(ctx,pts,variant===2?'#d8eee3b0':'#fff3df',Math.max(.8,w*.018));
 ctx.restore();
}
function shale(ctx,x,y,w,h,key,tone=DEEP,sp=0){
 const r=rng(key);const a=[[-1,.08],[-.75,-.41],[-.14,-.66],[.53,-.52],[.94,-.14],[.64,.36],[-.43,.38]],b=cp(a,q=>[x+q[0]*w,y+q[1]*w*.27]);
 const e=cp(b,([u,v],i)=>[x+(u-x)*(.69+r()*.11)+(i%2-.5)*w*.09,v-h*(.86+r()*.23)]),center=[x-w*.09,y-h-w*.20];
 ell(ctx,x+w*.06,y+w*.09,w*1.00,w*.21,'#314a5d39');
 for(let i=0;i<a.length;i++){
    const j=(i+1)%a.length;pv(ctx,[e[i],b[i],b[j],e[j]],pick(tone,r));pv(ctx,[e[i],e[j],center],pick(tone,r));
    if(i===4||i===5)ln(ctx,[[lerp(b[i][0],e[i][0],.42),lerp(b[i][1],e[i][1],.42)],[lerp(b[j][0],e[j][0],.42),lerp(b[j][1],e[j][1],.42)]],i===4?'#dce2c7a3':'#4b7e8d67',1.35);
 }
 if(sp>0)foldShell(ctx,x+sp*.7,y-h*.7,sp,sp*.55,key+771,0,.2);
}
function handCoral(ctx,x,y,h,key,c=CORAL){
 const r=rng(key);ell(ctx,x+h*.04,y,h*.48,h*.12,'#42727d36');
 const st=[[x,y],[x+h*.018,y-h*.32],[x-h*.105,y-h*.69],[x+h*.027,y-h*.87]];
 ln(ctx,st,c[4],h*.057);ln(ctx,st,c[2],h*.039);
 for(let i=0;i<6;i++){
   const u=-.68+i*.26, a=x+u*h,b=y-h*(.6+r()*.32),ny=y-h*(.24+r()*.30),nx=x+u*h*.43;
   ln(ctx,[[x,y],[nx,ny],[a,b]],c[(i+1)%6],h*.071);
   ln(ctx,[[nx,ny],[a-u*h*.1,b-h*.15]],c[(i+3)%6],h*.043);
   ell(ctx,a,b,h*.056,h*.035,c[i%6],u*.12);
 }
}
function arcFrame(ctx,x,y,w,h,kind,wet=0){
 // Faceted clam-arch, central floor hole stays open. There is no opaque plug on the path.
 const n=12, snap=(i,offset=0)=>{
    const a=PI+i*PI/n;
    return [x+Math.cos(a)*(w+offset),y+Math.sin(a)*(h+offset)*1.03];
 };
 const inner=i=>snap(i,-w*.28),outer=i=>snap(i),depth=(p,a)=>[p[0]+a,p[1]+a*.32];
 const c=kind==='echo'?['#9caeb1','#c5cebe','#d8cbae','#c9c3b9','#83a2a8','#f0dccc']:
      ['#d2beb0','#e5ceb1','#ebdbc3','#dad5cf','#adb4b0','#f8e3c6'];
 for(let i=0;i<n;i++){
    const a=outer(i),b=outer(i+1),r=inner(i),s=inner(i+1);
    const m=[lerp(a[0],b[0],.60),lerp(a[1],b[1],.52)-w*.055];
    pv(ctx,[depth(a,8),depth(b,8),b,a],c[4]);pv(ctx,[depth(r,8),depth(s,8),s,r],c[4]);
    pv(ctx,[a,m,r],c[i%6]);pv(ctx,[m,b,s,r],c[(i+2)%6]);
    ln(ctx,[r,a],i%3===0?'#fef5ddaa':'#f0ddc4aa',1.7);
 }
 ln(ctx,Array.from({length:n+1},(_,i)=>outer(i)),kind==='echo'?'#dfddd1':'#fff0d8',1.55);
 for(const [q,d] of [[-1,x-w*.86],[1,x+w*.86]]){
    ell(ctx,d,y+5,w*.24,w*.095,'#6f777553');
    pv(ctx,[[d-w*.16,y],[d+w*.13,y],[d+w*.19,y-w*.18],[d-w*.17,y-w*.16]],c[4]);
    pv(ctx,[[d-w*.17,y-w*.16],[d+w*.19,y-w*.18],[d+w*.084,y-w*.27],[d-w*.09,y-w*.26]],c[2]);
 }
 if(kind==='echo'){
   ell(ctx,x,y-h*.82,w*.088,w*.065,'#ffeeb8',-.1,'#fff5df',1);
   pv(ctx,[[x-9,y-h*.97],[x-2,y-h*1.018],[x+8,y-h*.97],[x+4,y-h*.91],[x-3,y-h*.91]],'#618a94');
 }
}
function tent(ctx,x,y,w,h,r0,t){
 const r=rng(r0),dx=Math.sin(t*1.7)*2.8;
 ell(ctx,x,y+3,w*.67,w*.19,'#4a686c4f');
 for(const q of [-1,1]){
    const xx=x+w*.48*q;ln(ctx,[[xx,y],[xx-q*2,y-h*.73]],'#a17f66',w*.043);
    linemarker(ctx,xx,y-h*.72,w*.054);
    if(q>0){ln(ctx,[[xx+1,y-h*.52],[xx+w*.14,y]],'#ab8469',1.5);}
 }
 const top=[x+w*.03,y-h],a=[x-w*.57,y-h*.62],b=[x+w*.61,y-h*.62];
 pv(ctx,[top,a,b],'#e6ccb0');
 for(let i=0;i<8;i++){const l=[lerp(a[0],b[0],i/8),lerp(a[1],b[1],i/8)],p2=[lerp(a[0],b[0],(i+1)/8),lerp(a[1],b[1],(i+1)/8)];
    pv(ctx,[top,l,p2],pick(['#f4d7a8','#d4beae','#f8e3ba','#dfab93','#d8c7bd'],r));
    pv(ctx,[l,p2,[p2[0]+dx*.5,p2[1]+h*.055],[l[0]+dx*.3,l[1]+h*.085]],pick(['#c58d77','#d0a28e','#dcb692','#bf876b'],r));}
 linemarker(ctx,top[0],top[1],w*.067);
}
function linemarker(ctx,x,y,s){ell(ctx,x,y,s,s*.63,'#e0a66a',-.10,'#ffdfb6',1);}
function paving(ctx,v,metric,width,color){
 ctx.save();ctx.scale(1,metric);ctx.lineCap='round';ctx.lineJoin='round';ln(ctx,cp(v,([a,b])=>[a,b/metric]),color,width);ctx.restore();
}
function seamRope(ctx,x,y,u,v,col='#99755f',d=6){
 ctx.beginPath();ctx.moveTo(x,y);ctx.bezierCurveTo(lerp(x,u,.27),y+d,lerp(x,u,.78),v+d,u,v);ctx.strokeStyle=col;ctx.lineWidth=1.9;ctx.stroke();
}
function createMoonShellArt(map,opts={}){
 const tStart=performance.now();
 if(!map||map.schema!=='ripple.world-layout.v1'||map.id!=='moon-shell')throw TypeError('Expected Moon Shell playfield data');
 const {width:W,height:H}=map.world, G=geometry(map),Y=G.Y;
 const masks={water:G.footprint(25),foam:G.footprint(17),shelf:G.footprint(12),lip:G.footprint(3),dry:G.footprint(),inside:G.footprint(-7)};
 const edges=map.corridors;
 const [ax,ay,bx,by]=map.encounter.zone, [gateX,gateY]=map.encounter.onlyGate.center;
 const [gm0,gm1]=map.encounter.onlyGate.segment;
 const pt=k=>map.pins[k].xy, site=k=>map.regions[k].anchor;
 const [marketX,marketY]=site('market'),[mazeX,mazeY]=site('tide-maze'),[echoX,echoY]=site('echo-cave');
 const [archX,archY0]=pt('shell-arch'), [stairsX,stairsY]=pt('folded-back-stairs'),
 [dockX,dockY]=pt('dock'),[wetX,wetY]=pt('wet-pocket'),[secretX,secretY]=site('secret');
 const depth=[], roofs=[],waves=[],reefs=[];
 const R=rng(9812993);const defaults={tideLevel:.22,phase:'low',secretOpen:false,shortRain:0};let visual={...defaults};
 const getState=(v,arg={})=>{
    const s={...visual,...(v?.state||{}),...arg};
    if(v&&Number.isFinite(v.tideLevel))s.tideLevel=v.tideLevel;
    if((arg.phase||(v?.state)?.phase)&&!Number.isFinite(arg.tideLevel)&&!Number.isFinite(v?.tideLevel)){
      const p=(arg.phase||v.state.phase);
      if(['low','LOW','ebb','Ebb'].includes(p))s.tideLevel=.08;
      if(['high','HIGH','flood','Flood'].includes(p))s.tideLevel=.92;
    }
    s.tideLevel=clamp(Number.isFinite(s.tideLevel)?s.tideLevel:.22,0,1);
    s.shortRain=clamp(Number(s.shortRain)||0,0,1);
    return s;
 };
 function setVisualState(s={}){
    visual=getState(null,s);return {...visual};
 }
 const V=v=>{v=v||{};const x=v.x??v.left??0,y=v.y??v.top??0;return {x,y,w:v.w??v.width??(v.right==null?W:v.right-x),h:v.h??v.height??(v.bottom==null?H:v.bottom-y)};};
 const intersect=(v,a)=>a[2]>=v.x&&a[0]<=v.x+v.w&&a[3]>=v.y&&a[1]<=v.y+v.h;
 const dotBox=(x,y,w,h,d=25)=>[x-w,y-h,x+w,y+d];
 const record=(x,y,w,h,id,draw)=>depth.push({y,id,bounds:dotBox(x,y,w,h),draw});
 const roof=(x,y,w,h,id,draw,fadeAlpha=.33)=>roofs.push({y,id,bounds:dotBox(x,y,w,h),fadeBounds:[x-w*.59,y-h*.47,x+w*.63,y+13],fadeAlpha,draw});
 const inArena=(x,y,margin=0)=>x>=ax-margin&&x<=bx+margin&&y>=ay-margin&&y<=by+margin;
 const inDry=(x,y,r=0)=>G.boundary(x,y)<=-r;
 const wetEllipse=(x,y,s)=>Math.hypot((x-wetX)/s,(y-wetY)/(s*.58))<1;
 function fillTilt(ctx,path,color,dy=0){
    ctx.save();ctx.translate(0,dy);ctx.fillStyle=color;ctx.fill(path);ctx.restore();
 }
 function artificialBank(ctx,x,y,rx,ry,seed,f=true){
    const r=rng(seed),a=[];for(let i=0;i<11;i++){const t=TWOPI*i/11,k=.88+r()*.16;a.push([x+Math.cos(t)*rx*k,y+Math.sin(t)*ry*k]);}
    if(f){
      pv(ctx,cp(a,([x,y])=>[x,y+ry*.51]),'#74bdb9');pv(ctx,cp(a,([x,y])=>[x,y+ry*.43]),'#d3e8d2');
      pv(ctx,cp(a,([x,y])=>[x,y+ry*.32]),'#6c969e');
      pv(ctx,cp(a,([x,y])=>[x,y+ry*.15]),'#bdc4b7');
    }
    pv(ctx,a,pick(['#d7d0ad','#c5c6aa','#d3b997','#bdc3ad'],r));
    for(let i=0;i<a.length;i++)pv(ctx,[a[i],a[(i+1)%a.length],[x-rx*.20,y-ry*.12]],pick(['#d1c7ab40','#f6dfbe63','#c9c4ad6c','#b3b9ac83'],r));
 }
 [
 [562,689,97,54],[673,717,103,48],[754,617,64,40],[645,611,77,44],[631,829,92,38],[181,641,45,23],
 [299,608,62,32],[317,698,70,41],[289,519,46,27],[327,485,31,17],[705,118,34,16],[979,174,42,18],
 [1394,184,138,57],[1520,235,72,40],[1437,900,142,79],[1584,964,88,49],[1601,800,54,26],[960,1114,86,43],
 [799,1167,53,28],[220,1138,90,41],[1285,1092,59,30],[413,135,79,36],[268,213,53,23],[147,204,63,31],
 ].forEach(([x,y,r,h],i)=>{if(G.boundary(x,y)>r+16&&G.boundary(x,y+h*.6)>r+13)reefs.push({x,y,r,h,i,bounds:dotBox(x,y,r+18,h+42)});});
 for(let i=0;i<164;i++){
    const x=R()*W,y=R()*H,r=R()*15+4;
    if(G.boundary(x,y)>50&&!reefs.some(k=>ht(x-k.x,(y-k.y)/Y)<k.r+8))waves.push([x,y,r,R()*TWOPI]);
 }
 // Layered depth records. Fixed footprints for props; NPCs and interactable reward behavior are external.
 record(marketX+20,marketY-52,59,81,'sandbar-large-canopy',(c,t)=>{
    const x=marketX+20,y=marketY-52;tent(c,x,y,91,67,4451,t);
    for(let j=0;j<6;j++){const xx=x-27+(j%3)*19,yy=y-8+Math.floor(j/3)*8;foldShell(c,xx,yy,15,10,441+j,j%3,.20);}
 });
 record(marketX+80,marketY-34,53,80,'sandbar-rope-stall-canopy',(c,t)=>tent(c,marketX+80,marketY-34,59,55,7749,t+.77));
 record(dockX-11,dockY+6,45,61,'market-mooring',(c,t)=>{
    const a=dockX-32,b=dockY+20,posts=[a-17,a+12,a+39,a+60];
    for(let i=0;i<posts.length;i++){const x=posts[i],y=b-i*3.5;pv(c,[[x-4,y],[x+4,y],[x+4,y-25],[x-4,y-25]],'#a16e58');
       ln(c,[[x-2,y-24],[x-2,y-1]],'#d8a678',1.6);ell(c,x,y-25,5,2,'#ebc695');if(i>0)seamRope(c,posts[i-1],b-(i-1)*3.5-15,x,y-15,'#b4845c',7);}
 });
 for(const [i,[x,y]] of [[marketX-73,marketY-68],[marketX+102,marketY+55],[dockX-15,dockY+28],[mazeX+75,mazeY-52],[mazeX+110,mazeY+29],[echoX-55,echoY+63],[archX-56,archY0+37]].entries()){
    record(x,y,31,38,'coquina-chip-'+i,(c,t)=>shale(c,x,y,18+(i%3)*6,13+(i%3)*4,812+i*191,i%2?DEEP:PALE,10));
 }
 const archY=archY0+18,echoArchX=echoX-9,echoArchY=echoY-22;
 // Lower side jambs keep the visible open aperture; top arches can be deferred above an actor.
 const jambs=(x,y,w,name)=>{
    for(let j=0;j<2;j++){
      const sx=x+(j===0?-1:1)*w*.84;
      record(sx,y,29,36,name+'-foot-'+j,(ctx,t)=>shale(ctx,sx,y,21,17,324+j*55,PALE,10));
    }
 };
 jambs(archX,archY,80,'terrace');jambs(echoArchX,echoArchY,68,'echo');
 roof(archX,archY,106,171,'terrace-scallop-overhang',(ctx,t)=>{
     foldShell(ctx,archX,archY-26,164,131,49193,0,.022);
     arcFrame(ctx,archX,archY,80,80,'terrace');
 },.36);
 roof(echoArchX,echoArchY,100,124,'echo-shell-overhang',(ctx,t)=>{
     foldShell(ctx,echoArchX,echoArchY-19,131,95,46767,2,-.14);
     arcFrame(ctx,echoArchX,echoArchY,68,67,'echo');
 },.28);
 // Northern cave pocket: pale wrapped limestone tentacles and split aperture separate it from arena geometry.
 record(secretX-34,secretY-11,41,59,'secret-blue-outcrop-left',(c)=>shale(c,secretX-34,secretY-11,28,34,642538,DEEP,10));
 record(secretX+28,secretY-19,46,67,'secret-blue-outcrop-right',(c)=>shale(c,secretX+28,secretY-19,33,40,642539,DEEP,11));
 roof(secretX,secretY-6,64,83,'secret-backfold-lintel',(c,t)=>
    arcFrame(c,secretX,secretY-6,57,48,'echo'),.42);
 record(stairsX+26,stairsY-11,37,62,'folded-back-stairs-edge',(ctx,t,s)=>{
    shale(ctx,stairsX+28,stairsY-6,20,28,23797,PALE,10);
    if(!s.secretOpen){
      foldShell(ctx,stairsX+20,stairsY-18,35,27,9127,0,-.27);
      ln(ctx,[[stairsX+14,stairsY-30],[stairsX+17,stairsY-22],[stairsX+14,stairsY-17]],'#c28a64',1.4);
    }
 });
 // A distinct angular pair rather than a second scallop arch at the arena entry.
 for(const [i,section] of [gm0,gm1].entries()){
    const x=section[0]+4,y=section[1]+(i===0?-10:11),q=i===0?-1:1;
    record(x,y,62,81,'crab-gate-coral-pier-'+i,(ctx,t)=>{
       shale(ctx,x+4,y,28,40,7749+i*874,DEEP,9);
       handCoral(ctx,x+q*16,y-12,42,1102+i*8);
       foldShell(ctx,x+4,y-38,39,34,16011+i,1,q*.22);
    });
 }
 const seaWall=[[ax+13,ay+10],[ax+49,ay+9],[ax+103,ay+10],[ax+164,ay+8],
     [ax+221,ay+10],[ax+282,ay+11],[bx-62,ay+8],[bx-22,ay+17],[bx-12,ay+64],[bx-14,ay+123],
     [bx-10,by-63],[bx-12,by-16],[bx-57,by-8],[bx-135,by-10],[bx-208,by-10],[ax+112,by-8],
     [ax+57,by-11],[ax+14,by-19],[ax+10,by-60],[ax+11,ay+73]];
 seaWall.forEach(([x,y],i)=>record(x,y,32,63,'arena-tidewall-'+i,(c,t)=>{
    shale(c,x,y,13+(i%4)*3.5,9+(i%4)*4,i*499+718, i%2===0?DEEP:SEA,i%3===0?9:0);
    if(i%4===1)handCoral(c,x+9,y,16+(i%3)*5,433+i*9);
 }));
 function substrate(ctx,view){
    const g=ctx.createLinearGradient(140,90,1600,1190);
    g.addColorStop(0,'#3e899b');g.addColorStop(.52,'#3899a3');g.addColorStop(1,'#237783');
    ctx.fillStyle=g;ctx.fillRect(view.x,view.y,view.w,view.h);
    // Reef books sit wholly off the walk union. Their rims do not form a stepping-stone route.
    for(const q of reefs){
      if(!intersect(view,q.bounds))continue;
      const{x,y,r,h,i}=q;
      artificialBank(ctx,x,y,r,h,i*203+8201);shale(ctx,x+r*.23,y-h*.13,r*.35,h*.57,i*81+734,SEA,r*.11);
      shale(ctx,x-r*.21,y+h*.09,r*.21,h*.41,i*69+17,DEEP,r*.10);
      handCoral(ctx,x-r*.4,y+h*.01,15+(i%3)*5,6001+i*135);
    }
    fillTilt(ctx,masks.water,'#67b3b9',28);
    fillTilt(ctx,masks.foam,'#92cbc6',27);
    fillTilt(ctx,masks.shelf,'#d0ead3',26);
    fillTilt(ctx,masks.shelf,'#6fb0b8',23);
    fillTilt(ctx,masks.lip,'#658999',24);
    fillTilt(ctx,masks.lip,'#8d9ca1',18);
    fillTilt(ctx,masks.lip,'#c2adb1',11);
    fillTilt(ctx,masks.lip,'#b0b8ae',7);
    const grain=ctx.createLinearGradient(.13*W,70,.75*W,.85*H);
    grain.addColorStop(0,'#f1d5ab');grain.addColorStop(.36,'#eed7b3');grain.addColorStop(.65,'#edce95');grain.addColorStop(1,'#f0cb90');
    fillTilt(ctx,masks.dry,grain);
    fillTilt(ctx,masks.inside,'#fff0d526');
 }
 function corridor(ctx){
    ctx.save();ctx.clip(masks.dry);
    for(const e of edges){
      const shelf=e.id==='tide-maze--echo-cave',bay=e.id==='echo-cave--market';
      const folds=e.type==='secret-spur',reach=e.type==='arena-spur',field=e.type==='field-combat-spur';
      const widths=folds?[.84,.72,.64]:[.76,.63,.55];
      paving(ctx,e.points,Y,e.width*widths[0],shelf?'#abbdb3':bay?'#bda998':field?'#b9b1a1':'#d1ad7c');
      paving(ctx,e.points,Y,e.width*widths[1],shelf?'#c5d1b6':bay?'#e0c399':folds?'#cba765':'#e2be82');
      paving(ctx,e.points,Y,e.width*widths[2],shelf?'#e0dfbb':bay?'#f3d59e':folds?'#f3d69d':'#ffe2a8');
      if(folds||shelf||reach){
        // Quiet fixed inlays. Never cyan on the marked dry band, even at high tide.
        let n=0;
        for(let j=1;j<e.points.length;j++){
          const a=e.points[j-1],b=e.points[j],dx=b[0]-a[0],dy=b[1]-a[1],d=ht(dx,dy),angle=Math.atan2(dy,dx);
          for(let t=folds?8:12;t<d-5;t+=folds?15:34){
            const x=a[0]+t*dx/d,y=a[1]+t*dy/d,r=folds?25:18+(n%3)*4; n++;
            ctx.save();ctx.translate(x,y);ctx.rotate(angle);
            if(folds){
               pv(ctx,[[-4,-r],[-3,r],[6,r*.97],[7,-r*.94]],'#c4a16f74');
               ln(ctx,[[-4,-r],[-5,r]],'#f8e1b3',1.35);
            }else if(shelf){
               pv(ctx,[[-11,-r*.70],[10,-r*.60],[13,r*.70],[-10,r*.67]],n%2?'#bcbfa1':'#f5e4bc');
               ln(ctx,[[-9,-r*.62],[9,-r*.53]],'#f7f0c4',1.36);
            }else{
               ln(ctx,[[-11,-r*.78],[-4,-r*.57],[7,-r*.85]],'#ddbd8794',1.2);
            }
            ctx.restore();
          }
        }
      }
    }
    // Sunlit sand circles instead of generic grass slabs.
    const local=[[marketX,marketY,91,71,'#f9d89a'],[mazeX-9,mazeY+8,106,68,'#f8dfaf'],
      [echoX-14,echoY+16,70,41,'#e8d8ac'],[archX-2,archY+3,55,27,'#f6deb0'],
      [secretX,secretY+1,57,38,'#dfd6b4']];
    for(const [x,y,w,h,c] of local)ell(ctx,x,y,w,h,c,.01);
    // The docks, sewn seams and ring-shell tracks are painted on existing ground.
    ctx.save();ctx.translate(dockX-7,dockY+17);ctx.rotate(-.21);
    pv(ctx,[[-48,-17],[53,-18],[50,24],[-46,22]],'#ab886e');
    const lr=rng(641);
    for(let i=0;i<11;i++){
      const a=-45+i*8.7;
      pv(ctx,[[a,-16],[a+8,-16],[a+8,22-norm0(i)*.7],[a+.3,22]],pick(['#c08c62','#d2a978','#deb685','#e4b581','#bc926b'],lr));
      ln(ctx,[[a+1,-13],[a+1,20]],'#e8c18c',1);
      ell(ctx,a+4,17,1.2,.8,'#a17d65');
    }
    ctx.restore();
    for(let i=0;i<18;i++){
      const a=i*TWOPI/18,r=45+(i%2)*.5,x=mazeX-4+Math.cos(a)*r,y=mazeY+22+Math.sin(a)*r*.64;
      pv(ctx,[[x-3.2,y],[x,y-2.4],[x+3.5,y],[x,y+2.4]],i%3?'#dfbb88':'#b6bda6');
    }
    // Keep the small gate fold carved into the existing path, not a separate shortcut.
    for(const p0 of [[marketX+31,marketY+9],[mazeX-58,mazeY-12],[echoX-50,echoY+31],[secretX+19,secretY+17]])
      foldShell(ctx,p0[0],p0[1],13,9,1752,0,.4);
    ctx.restore();
 }
 function arena(ctx,view){
     if(!intersect(view,[ax-20,ay-20,bx+35,by+42]))return;
     ctx.save();ctx.beginPath();ctx.rect(ax,ay,bx-ax,by-ay);ctx.clip();
     const a=ctx.createLinearGradient(ax,ay,ax+(bx-ax)*.7,by);
     a.addColorStop(0,'#eedab4');a.addColorStop(.65,'#f4dfba');a.addColorStop(1,'#e5cca1');
     ctx.fillStyle=a;ctx.fillRect(ax,ay,bx-ax,by-ay);
     // Two thin low-saturation edge wet arcs. Real encounter water and effects are external.
     ctx.lineCap='round';
     for(const [th,cl] of [[30,'#a3c3b18c'],[20,'#a9c9bf91'],[10,'#cbd8b7aa']]){
       ctx.beginPath();ctx.moveTo(ax+31,ay+28);ctx.bezierCurveTo(ax+111,ay+60,bx+7,ay+39,bx-20,by-106);
       ctx.strokeStyle=cl;ctx.lineWidth=th;ctx.stroke();
     }
     for(const b of map.encounter.wallSegments){ln(ctx,b,'#829ca07c',15);ln(ctx,b,'#b6c4b4ac',6.8);}
     const r=rng(8146);
     for(let j=0;j<119;j++){
       const x=lerp(ax+12,bx-10,r()),y=lerp(ay+9,by-7,r()),k=1+r()*4.2;
       pv(ctx,[[x-k,y+k*.13],[x+k*.8,y-k*.26],[x+k*.4,y+k*.45]],j%3===0?'#b4977020':'#c9ab7835');
     }
     // Refraction marks and scallop patterns deliberately low contrast. No mimicked attack indicators.
     for(let i=0;i<3;i++){
       const y=by-54-i*11,x=bx-91-i*6;
       ln(ctx,[[x-30,y+4],[x-16,y+.4],[x+13,y+2],[x+31,y-1]],'#fcf2cc',1.65); 
     }
     const x=lerp(ax,bx,.57),y=lerp(ay,by,.55);
     for(let i=0;i<12;i++){
        const q=-1.02+i*.184,a=[x+Math.sin(q)*83,y+Math.cos(q)*42],b=[x+Math.sin(q+.135)*83,y+Math.cos(q+.135)*42];
        const c=[x+Math.sin(q+.135)*74,y+Math.cos(q+.135)*36],d=[x+Math.sin(q)*74,y+Math.cos(q)*36];
        pv(ctx,[a,b,c,d],i%3?'#d9c09893':'#c4ab8b84');
     }
     ctx.restore();
 }
 const norm0=i=>((i*811)%3)-1;
 function grottoTone(ctx,view){
    if(intersect(view,[echoArchX-101,echoArchY-100,echoArchX+100,echoArchY+75])){
       const c=ctx.createRadialGradient(echoArchX,echoArchY-34,10,echoArchX,echoArchY-34,87);
       c.addColorStop(0,'#79888ba5');c.addColorStop(.59,'#c0b9a48e');c.addColorStop(1,'#e9d4ab00');
       ell(ctx,echoArchX,echoArchY-24,93,57,c);
    }
    if(intersect(view,[secretX-85,secretY-87,secretX+88,secretY+75])){
       ell(ctx,secretX,secretY-15,49,32,'#a2b5ac',-.08);
       ell(ctx,secretX+2,secretY-13,34,19,'#84999d',-.04);
       ell(ctx,secretX+4,secretY-15,17,10,'#c0caa8',-.21);
    }
 }
 const limit=clamp(opts.tileCacheLimit??22,0,48),cell=256,tile=new Map(),pending=new Map();
 const perf={constructMs:0,firstPaintCpuMs:null,latestPaintCpuMs:0,tilesBuilt:0,tileBuildMs:[],tilePassMs:[],scheduledPasses:0,tileBudgetCssPx:cell};
 let queued=false;
 function queue(str,x,y,v){
    if(tile.has(str)||pending.has(str)||limit===0)return;
    pending.set(str,{x,y,step:0,buffer:null,grain:null,sumMs:0});
    if(queued)return;
    queued=true;
    // Bound synchronous work: never create a cache tile in a player draw. One tile per callback.
    (host.requestIdleCallback?fn=>host.requestIdleCallback(fn,{timeout:96}):fn=>host.setTimeout(fn,24))(service);
 }
 function service(){
    queued=false;
    const next=pending.entries().next();
    if(next.done)return;
    const [k,job]=next.value,{x,y}=job;
    const a=performance.now();
    const progress=()=>{
      const ms=performance.now()-a;job.sumMs+=ms;perf.tilePassMs.push(ms);perf.scheduledPasses++;
      if(perf.tilePassMs.length>2048)perf.tilePassMs.shift();
      if(++job.step>=3){
        tile.set(k,job.buffer);pending.delete(k);perf.tilesBuilt++;perf.tileBuildMs.push(job.sumMs);
        if(perf.tileBuildMs.length>512)perf.tileBuildMs.shift();
        while(tile.size>limit){const t=tile.keys().next().value;tile.delete(t);}
      }
      if(pending.size&&!queued){queued=true;(host.requestIdleCallback?fn=>host.requestIdleCallback(fn,{timeout:96}):fn=>host.setTimeout(fn,20))(service);}
    };
    if(job.step===0){
      const buf=cf(cell,cell),z=buf.getContext('2d',{willReadFrequently:true});z.translate(-x,-y);
      substrate(z,{x,y,w:cell,h:cell});job.buffer=buf;progress();return;
    }
    if(job.step===1){
      const z=job.buffer.getContext('2d');
      corridor(z);arena(z,{x,y,w:cell,h:cell});grottoTone(z,{x,y,w:cell,h:cell});
      progress();return;
    }
    const grain=cf(cell,cell),c=grain.getContext('2d',{willReadFrequently:true});
    c.translate(-x,-y);
    const R=rng((x+1)*2731+(y+9)*1831), coastFill=['#a8d6cb70','#70a4ab92','#b7b9ae58','#6a8f9f73','#e7d0ba8a'];
    // Near-water surface scraps. Clip to shelf envelope offset, then cut out true land top exactly.
    c.save();c.translate(0,28);c.clip(masks.water);c.translate(0,-28);
    for(let j=0;j<127;j++){
       const a=x+R()*cell,b=y+R()*cell,d=G.boundary(a,b-23),l=2+11*R();if(d>27||d<-20)continue;
       const alt=R()*.9+3;
       pv(c,[[a-l,b],[a-l*.71,b-alt],[a+l*.21,b-alt*1.3],[a+l,b-alt*.16],[a+l*.35,b+alt*.52]],pick(coastFill,R));
    }
    c.restore();c.globalCompositeOperation='destination-out';c.fillStyle='#000';c.fill(masks.dry);c.globalCompositeOperation='source-over';
    c.save();c.clip(masks.dry);
    for(let j=0;j<246;j++){
       const a=x+R()*cell,b=y+R()*cell,d=G.boundary(a,b),l=1.1+R()*7; 
       if(d>0||wetEllipse(a,b,21)||inArena(a,b,1))continue;
       const fade=d>-13?.52:.33;c.globalAlpha=fade;
       if(j%4===1){pv(c,[[a-l,b],[a-l*.41,b-l*.36],[a+l*.6,b-l*.28],[a+l,b+l*.20],[a,b+l*.23]],pick(['#c5a07b','#b6a393','#f8efcc','#b2bab0','#eca885','#d0ae7a'],R));}
       else {ell(c,a,b, .8*R()+.4,.36+R()*.44,j%2?'#7d867a':'#fffaec',0);}
       if(j%17===0&&d> -19){
         c.globalAlpha=.82;
         if(j%34===0)foldShell(c,a,b,6+R()*4,5+R()*4,14810+j,0,R()-.5);
         else shale(c,a,b,4+R()*5,2+R()*5,1601+j*7,SEA,0);
       }
    }
    c.restore();
    const z=job.buffer.getContext('2d');
    z.drawImage(grain,x,y);
    progress();
 }
 function composeBase(ctx,v){substrate(ctx,v);corridor(ctx);arena(ctx,v);grottoTone(ctx,v);}
 function drawTiles(ctx,v){
    if(limit===0||v.w*v.h>cell*cell*limit*.82)return false;
    const list=[];
    for(let y=Math.max(0,Math.floor(v.y/cell)*cell);y<Math.min(H,v.y+v.h);y+=cell)
      for(let x=Math.max(0,Math.floor(v.x/cell)*cell);x<Math.min(W,v.x+v.w);x+=cell)
        list.push([x,y]);
    if(list.length===0)return false;
    const mid=[v.x+v.w/2,v.y+v.h/2];list.sort((a,b)=>ht(a[0]+cell/2-mid[0],a[1]+cell/2-mid[1])-ht(b[0]+cell/2-mid[0],b[1]+cell/2-mid[1]));
    const active=new Set(list.map(([x,y])=>`${x}:${y}`)), holes=new Path2D(),ready=[];
    for(const k of pending.keys())if(!active.has(k))pending.delete(k);
    let gaps=0;
    for(const [x,y] of list){
       const k=`${x}:${y}`,c=tile.get(k);
       if(c){ready.push([c,x,y]);tile.delete(k);tile.set(k,c);}
       else{holes.rect(x,y,cell,cell);gaps++;queue(k,x,y,v);}
    }
    if(gaps){ctx.save();ctx.clip(holes);composeBase(ctx,v);ctx.restore();}
    if(v.x<0||v.y<0||v.x+v.w>W||v.y+v.h>H){
       // Only camera overscan outside the world; kept behind all cached tiles.
       ctx.fillStyle='#347f90';
       if(v.x<0)ctx.fillRect(v.x,v.y,-v.x,v.h);
       if(v.y<0)ctx.fillRect(v.x,v.y,v.w,-v.y);
       if(v.x+v.w>W)ctx.fillRect(W,v.y,v.x+v.w-W,v.h);
       if(v.y+v.h>H)ctx.fillRect(v.x,H,v.w,v.y+v.h-H);
    }
    for(const [c,x,y] of ready)ctx.drawImage(c,x,y);
    return true;
 }
 function paintGround(ctx,view,t=0,state={}){
    const a=performance.now(),v=V(view);
    if(!drawTiles(ctx,v))composeBase(ctx,v);
    const dur=performance.now()-a;perf.latestPaintCpuMs=dur;if(perf.firstPaintCpuMs===null)perf.firstPaintCpuMs=dur;
 }

 function paintWorld(ctx,view,t=0,state={}){
    const v=V(view),s=getState(view,state),level=s.tideLevel;
    ctx.save();ctx.lineCap='round';
    for(const [x,y,w,phase] of waves){
       if(!intersect(v,dotBox(x,y,w+7,6,7)))continue;
       const u=t*1.02+phase,rr=(w*.50+level*1.4), z=x+6.5*Math.sin(u);
       ctx.globalAlpha=.12+.27*(.5+.5*Math.cos(u));
       ctx.beginPath();ctx.moveTo(z-rr,y+1);ctx.quadraticCurveTo(z,y-2.3,z+rr*1.1,y+1);
       ctx.strokeStyle='#bce5d3';ctx.lineWidth=.9;ctx.stroke();
    }
    ctx.restore();
    // Pin remains untouched. Place the visible tide-tongue off the dry band on its seaward flank.
    const tx=wetX+29,ty=wetY+14;
    if(intersect(v,dotBox(tx,ty,76,43,40))){
       ctx.save();ctx.clip(masks.dry);
       const rx=23+level*7,ry=11+level*3.5;
       ell(ctx,tx,ty,rx+2,ry+1,'#bfcbad',-.27);
       ell(ctx,tx,ty,rx,ry,'#9abab2',-.26);
       ell(ctx,tx+1,ty-2,rx*.83,ry*.78,'#86b9b6',-.20);
       for(let j=0;j<3;j++){
          const f=t*.65+j*1.1,z=tx+3*Math.sin(f),y=ty+3*(j-1);
          ctx.beginPath();ctx.moveTo(z-rx*.52,y);ctx.quadraticCurveTo(z,y-2,z+rx*.54,y-1);
          ctx.strokeStyle=`rgba(225,242,211,${.35+.18*Math.sin(f)})`;ctx.lineWidth=1.06;ctx.stroke();
       }
       if(level<.5){
          const a=1-level/.50;
          ctx.save();ctx.globalAlpha=a*.91;
          [[9,-4],[-8,3],[1,4]].forEach(([i,j],i0)=>foldShell(ctx,tx+i,ty+j,5+i0,4+i0*.54,8261+i0,0,.28*i0));
          ctx.restore();
       }
       for(let j=0;j<6;j++){
         const a=j*.49+.89,x=tx+Math.cos(a)*(rx+5),y=ty+Math.sin(a)*(ry+3);
         ell(ctx,x,y,3.8,1.75,j%2?'#d4ceb2':'#b2b4a6',a*.26);
       }
       ctx.restore();
    }
 }
 function paintAtmosphere(ctx,view,t=0,state={}){
    const v=V(view),s=getState(view,state);if(!s.shortRain)return;
    ctx.save();
    const p=new Path2D();p.rect(v.x,v.y,v.w,v.h);p.rect(ax-10,ay-6,bx-ax+20,by-ay+12);ctx.clip(p,'evenodd');
    ctx.lineCap='round';
    ctx.globalAlpha=.14*s.shortRain;
    ctx.strokeStyle='#f2f5dd';ctx.lineWidth=.8;
    ctx.beginPath();
    for(let j=0;j<42;j++){
        const x=v.x+((j*29.73+t*95)%v.w),y=v.y+((j*41.02+t*182)%v.h);
        ctx.moveTo(x,y);ctx.lineTo(x-3.4,y+6.1);
    }
    ctx.stroke();ctx.restore();
 }
 function getDepthSprites(view,t=0,state={}){
    const v=V(view),s=getState(view,state),visible=depth.concat(view?.externalRoofPass?[]:roofs);
    return visible.filter(q=>intersect(v,q.bounds)).map(z=>({y:z.y,id:z.id,bounds:z.bounds.slice(),draw:c=>z.draw(c,t,s)}));
 }
 function getRoofSprites(view,t=0,state={}){
    const v=V(view),s=getState(view,state);
    return roofs.filter(q=>intersect(v,q.bounds)).map(z=>({y:z.y,id:z.id,bounds:z.bounds.slice(),fadeBounds:z.fadeBounds.slice(),fadeAlpha:z.fadeAlpha,draw:c=>z.draw(c,t,s)}));
 }
 function getTiming(){
    const p=perf.tileBuildMs.slice().sort((a,b)=>a-b);
    const passes=perf.tilePassMs.slice().sort((a,b)=>a-b);
    const percent=(q,s=p)=>s.length?s[Math.min(s.length-1,Math.ceil(s.length*q)-1)]:null;
    return {firstSceneSetupCpuMs:perf.constructMs,firstGroundCpuMs:perf.firstPaintCpuMs,
           latestGroundCpuMs:perf.latestPaintCpuMs,queuedTiles:pending.size,cachetiles:tile.size,
           builtTileCount:perf.tilesBuilt,scheduledPasses:perf.scheduledPasses,
           tilePx:cell,tileBuildCpuP50Ms:percent(.5),tileBuildCpuP95Ms:percent(.95),tileBuildCpuMaxMs:percent(1),
           tilePassCpuP95Ms:percent(.95,passes),tilePassCpuMaxMs:percent(1,passes),
           estimatedTileRgbaBytes:tile.size*cell*cell*4,maxTileRgbaBytes:limit*cell*cell*4,
           wholeWorldRasterAllocated:false};
 }
 perf.constructMs=performance.now()-tStart;
 const worldData=Object.freeze({id:map.id,width:W,height:H,geometry:'art-only union of frozen world capsule/disk/rect footprint',
    regionCount:Object.keys(map.regions).length,corridors:map.corridors.length,openLoops:2,
    depthSprites:depth.length,removableTopShells:roofs.length,gameStateAuthority:'runtime',viewBudget:'bounded asynchronous 256x256 tile decor; 22 cache default'});
 return {paintGround,paintWorld,getDepthSprites,paintAtmosphere,getRoofSprites,setVisualState,getTiming,debugSignedDistance:G.boundary,debugWalkMask:(ctx,x,y)=>ctx.isPointInPath(masks.dry,x,y),worldData};
}
host.createMoonShellArt=createMoonShellArt;
})(globalThis);
