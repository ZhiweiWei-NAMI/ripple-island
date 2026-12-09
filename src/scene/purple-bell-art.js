/* Purple Bell — original violet slate and bronze paper scenery for two exact map surfaces.
   Only metric path/cache infrastructure is shared with Moon Shell. No external textures or collision hooks. */
(function(host){
'use strict';
const PI=Math.PI, TAU=2*PI;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),lerp=(a,b,f)=>a+(b-a)*f,ht=(x,y)=>Math.hypot(x,y);
const cp=(a,f)=>a.map(f);
function rng(seed){return ()=>{let t=seed+=0x6D2B79F5;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}
const pick=(a,r)=>a[Math.floor(r()*a.length)];
function cf(x,y){const c=typeof document==='undefined'?new OffscreenCanvas(x,y):document.createElement('canvas');c.width=x;c.height=y;return c;}
function ply(c,v,f,o=null,w=1){if(!v.length)return;c.beginPath();c.moveTo(...v[0]);for(const a of v.slice(1))c.lineTo(...a);c.closePath();c.fillStyle=f;c.fill();if(o){c.strokeStyle=o;c.lineWidth=w;c.stroke();}}
function drawline(c,ps,f,w=1){if(!ps.length)return;c.beginPath();c.moveTo(...ps[0]);for(const a of ps.slice(1))c.lineTo(...a);c.strokeStyle=f;c.lineWidth=w;c.stroke();}
function ell(c,x,y,r,z,f,a=0,st=null,w=1){if(r<=0||z<=0)return;c.beginPath();c.ellipse(x,y,r,z,a,0,TAU);c.fillStyle=f;c.fill();if(st){c.strokeStyle=st;c.lineWidth=w;c.stroke();}}
function bound(v){const x=v?.x??v?.left??0,y=v?.y??v?.top??0;return {x,y,w:v?.w??v?.width??((v?.right??x)-x),h:v?.h??v?.height??((v?.bottom??y)-y)};}
const contains=(view,b)=>view.x+view.w>=b[0]&&view.y+view.h>=b[1]&&view.x<=b[2]&&view.y<=b[3];
function bpp(x,y,w,h,z=25){return [x-w,y-h,x+w,y+z];}
// Shared exact path infrastructure, not artwork: graph capsules in player ground metric, drawn in projected world Y.
function geometry(map){
 const Y=map.world.yScale,corr=map.corridors,rs=Object.values(map.regions),segs=corr.flatMap(e=>e.points.slice(1).map((b,i)=>{
    const a=e.points[i],x=a[0],y=a[1]/Y,dx=b[0]-x,dy=b[1]/Y-y,L2=dx*dx+dy*dy;return {x,y,dx,dy,ex:b[0],ey:b[1]/Y,L2,r:e.width*.5};}));
 function disk(p,x,y,r){
    p.moveTo(x+r,y);p.ellipse(x,y,r,r,0,0,TAU,false);p.closePath();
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
const VIOLET=['#715a83','#967790','#7e6687','#513c67','#a181a0','#c4a2a9','#68547d','#86728d'];
const DARK=['#362c50','#655079','#584269','#483557','#806183','#a589aa','#493856','#6f597d'];
const CUT=['#d1bdab','#d8beb4','#af9aa9','#c7abb6','#a48fa6','#c2a5ad','#e5c7aa'];
const BRONZE=['#a77a55','#c49468','#d9b079','#af8460','#e7bd85','#7a5670','#885e56','#b68f67'];
const HONEY=['#f0d5a7','#e6c394','#e2b782','#d6ab7c','#f3d9b2','#ce9f73'];
function fillOffset(c,p,col,dy=0){c.save();c.translate(0,dy);c.fillStyle=col;c.fill(p);c.restore();}
function pillar(c,x,y,w,h,col,seed,metal=false){
 const r=rng(seed);ell(c,x+3,y+1,w*.70,w*.22,'#2c263c6a');
 const n=Math.floor(h/11+.25);
 for(let j=0;j<n;j++){
   const yy=y-j*h/n,top=yy-h/n,random=(r()-.5)*3;
   const u=x-w*.49+random,v=x+w*.48+random,k=x-w*.13;
   const p=[u,top],q=[v,top+1.7],z=[v-.2,yy],g=[u+.1,yy+2.8];
   ply(c,[p,q,z,g],col[(j+1)%col.length]);
   ply(c,[p,[k,top+1],[k,yy+3],g],col[(j+3)%col.length]);
   ply(c,[[x+w*.14,top+2],q,z,[x+w*.16,yy+2]],col[(j+4)%col.length]);
   drawline(c,[p,[k,top+1],q],metal?'#edc28f8f':'#ccabb797',.92);
 }
 ply(c,[[x-w*.52,y-h],[x-w*.39,y-h-w*.15],[x+w*.43,y-h-w*.14],[x+w*.53,y-h],
      [x+w*.17,y-h+w*.083],[x-w*.17,y-h+w*.09]],col[2]);
 if(metal)ell(c,x,y-h+w*.015,w*.27,w*.097,'#e8c791',-.1,'#c39465',1);
}
function shale(c,x,y,rx,h,s,tone){
 const r=rng(s);
 const n=7,base=[],rim=[];
 for(let i=0;i<n;i++){const th=i*TAU/n,k=.8+r()*.23;const px=x+Math.cos(th)*rx*k,py=y+Math.sin(th)*rx*.30*k;base.push([px,py]);rim.push([x+.70*(px-x)+(r()-.5)*rx*.20,py-h*(.82+.19*r())]);}
 ell(c,x+rx*.2,y+rx*.13,rx*.88,rx*.18,'#27223b72');
 const peak=[x-rx*.20,y-h-rx*.16];
 for(let j=0;j<n;j++){
    const k=(j+1)%n;
    ply(c,[base[j],base[k],rim[k]],pick(tone,r));ply(c,[base[j],rim[k],rim[j]],pick(tone,r));
    ply(c,[rim[j],rim[k],peak],pick(tone,r));
    if(j%3===2)drawline(c,[[lerp(base[j][0],rim[j][0],.41),lerp(base[j][1],rim[j][1],.41)],[lerp(base[k][0],rim[k][0],.41),lerp(base[k][1],rim[k][1],.41)]],'#d0aec175',1.1);
 }
}
const pathLine=(c,ps,Y,col,w)=>{
 c.save();c.scale(1,Y);c.lineCap='round';c.lineJoin='round';drawline(c,ps.map(a=>[a[0],a[1]/Y]),col,w);c.restore();
};
function cutArch(c,x,y,w,h,col,which=0){
 // Open arch: eight differently bevelled masonry wedges, light on the upper lip.
 const N=12, u=i=>PI+(i*PI/N);
 const cur=(i,v)=>[x+Math.cos(u(i))*(w-v),y+Math.sin(u(i))*(h-v*.76)];
 for(let j=0;j<N;j++){
    const a=cur(j,0),b=cur(j+1,0),d=cur(j,13),e=cur(j+1,13),m=[lerp(a[0],b[0],.43),lerp(a[1],b[1],.52)-2.5];
    ply(c,[[a[0]+4,a[1]-6],[b[0]+4,b[1]-6],b,a],col[1]);
    ply(c,[a,m,e,d],col[(j+2)%col.length]);ply(c,[m,b,e],col[(j+4)%col.length]);
    drawline(c,[a,d],col[1],1.4);
 }
 drawline(c,Array.from({length:N+1},(_,i)=>cur(i,1)),which===2?'#e9c99eaf':'#dec1c6b7',2.0);
}
function scriptSigil(c,x,y,r,f,opacity=1){
 c.save();c.globalAlpha=opacity;c.translate(x,y);
 const pairs=[[[0,-r],[r*.82,0],[0,r],[-r*.82,0],[0,-r]],
 [[-r*.47,0],[0,-r*.59],[r*.47,0],[0,r*.57],[-r*.47,0]],[[0,-r*.30],[0,r*.31]],
 [[-r*.30,0],[r*.3,0]]];
 for(const z of pairs)drawline(c,z,f,Math.max(1.1,r*.061));
 c.restore();
}
function lantern(c,x,y,s,lit=1){
 ell(c,x,y+s*.23,s*.64,s*.17,'#2521386f');
 ply(c,[[x-s*.42,y-s*.59],[x-s*.25,y-s*.86],[x+s*.32,y-s*.89],[x+s*.49,y-s*.61]],'#866a63');
 const a=Math.max(.26,lit);
 ply(c,[[x-s*.33,y-s*.58],[x+s*.32,y-s*.57],[x+s*.38,y-s*.07],[x-s*.37,y-s*.05]],a>.51?'#ebc685':'#bf9875','#9b7668',1.25);
 drawline(c,[[x-s*.34,y-s*.34],[x+s*.32,y-s*.34]],'#a47962',s*.058);drawline(c,[[x,y-s*.59],[x,y-s*.07]],'#b08463',s*.067);
 drawline(c,[[x-s*.45,y-s*.04],[x+s*.45,y-s*.04]],'#8c6466',s*.065);
}
function bronze(c,x,y,r,phase=0,rank=0){
 const sw=clamp(phase,-1,1)*.19;
 c.save();c.translate(x,y);c.rotate(sw);
 const lip=r*.93, top=-r*1.40;
 ell(c,0,r*.42,r*.62,r*.17,'#25303b66');
 const contour=[[-lip,0],[-r*.68,-r*.32],[-r*.56,-r*1.05],[-r*.37,top],[r*.36,top],[r*.59,-r*1.02],[r*.70,-r*.37],[lip,0],[r*.69,r*.135],[-r*.61,r*.135]];
 ply(c,contour,'#c29261','#7c5666',1.2);
 const a=r*.04;
 ply(c,[[-lip,0],[-r*.68,-r*.32],[-r*.56,-r*1.05],[-r*.37,top],[a,top],[a,0]],'#dfb67b');
 ply(c,[[a,top],[r*.36,top],[r*.59,-r*1.02],[r*.70,-r*.37],[lip,0],[a,0]],'#b1845d');
 ply(c,[[-r*.38,top],[-r*.17,top],[r*.07,-r*.34],[-r*.22,0],[-r*.32,0],[-r*.24,-r*.41]],'#edc89983');
 ell(c,0,0,r*.87,r*.24,'#755366',.02,'#eac58e',1.6);
 ell(c,0,r*.10,r*.16,r*.138,'#d89f68');ell(c,-r*.05,r*.06,r*.06,r*.052,'#f4c684');
 drawline(c,[[-r*.78,-r*.24],[-r*.39,-r*.21],[r*.36,-r*.21],[r*.81,-r*.28]],'#ebc28a',Math.max(1,r*.082));
 for(let j=0;j<rank+1;j++){
    const num=(rank+1),xx=(j+.5-num*.5)*r*.37,yy=-r*.8;
    ply(c,[[xx,yy-2],[xx+1.8,yy],[xx,yy+2.3],[xx-1.75,yy]],'#72596c');
 }
 c.restore();
}
function buildSurface(map,inside,options={}){
  const now=performance.now();
  const {width:W,height:H}=map.world,G=geometry(map),Y=G.Y;
  const masks={dry:G.footprint(),shelf:G.footprint(11),under:G.footprint(19),edge:G.footprint(3),inner:G.footprint(-11)};
  const depth=[],roofs=[],edges=map.corridors.map(e=>({...e,box:[Math.min(...e.points.map(p=>p[0]))-89,Math.min(...e.points.map(p=>p[1]))-89,
    Math.max(...e.points.map(p=>p[0]))+89,Math.max(...e.points.map(p=>p[1]))+89]}));
  const pt=k=>map.pins[k]?.xy,at=k=>map.regions[k]?.anchor,record=(x,y,w,h,id,fun)=>depth.push({y,id,bounds:bpp(x,y,w,h),fun});
  const roof=(x,y,w,h,id,fun,a=.35)=>roofs.push({y,id,bounds:bpp(x,y,w,h),fadeBounds:[x-w*.51,y-h*.56,x+w*.51,y+16],fadeAlpha:a,fun});
  const mainDoor=pt(inside?'outside-seam':'dungeon-seam');
  const [D0,D1]=mainDoor;
  const arena=inside?map.encounter.zone:null;
  const rect=(x,y,m=0)=>arena&&x>=arena[0]-m&&x<=arena[2]+m&&y>=arena[1]-m&&y<=arena[3]+m;
  function holeGround(c,x,y,direction,bright=false){
     // North/south floor contrast changes direction but never adds a step or closes a pin.
     const t=c.createLinearGradient(x,y-direction*30,x,y+direction*76);
     t.addColorStop(0,bright?'#9e788075':'#7c656f36');
     t.addColorStop(.36,bright?'#635d78':'#504668');
     t.addColorStop(.77,'#42364c');t.addColorStop(1,'#382e47');
     ply(c,[[x-22,y-direction*17],[x+22,y-direction*17],[x+27,y+direction*55],[x-27,y+direction*55]],t);
     drawline(c,[[x-22,y],[x+22,y]],'#c9b398',2.8);
     drawline(c,[[x-21,y-direction*7],[x+21,y-direction*7]],'#eee4bf9b',1.3);
     for(let i=1;i<=3;i++){
        const yy=y+direction*(i*12+4);
        drawline(c,[[x-22+i*.16,yy],[x+22-i*.16,yy]],'#bca69563',1.15);
     }
  }
  // Both doorway jambs are visible from the exterior path and from the foyer.
  for(const q of [-1,1]){
     const x=D0+q*34,y=D1+2;
     record(x,y,36,96,(inside?'inside':'outside')+'-door-jamb'+q,c=>{
         pillar(c,x,y,23,74,inside?DARK:VIOLET,143+q*318);
         lantern(c,x-q*6,y-36,16,1);
         shale(c,x+q*15,y+9,17,10,91+q*173,inside?DARK:VIOLET);
     });
  }
  roof(D0,D1,80,117,'physical-walk-door-lintel',(c,t,state)=>{
     const layer=inside?DARK:VIOLET;
     cutArch(c,D0,D1-15,37,83,layer,inside?2:1);
     ply(c,[[D0-73,D1-59],[D0-57,D1-94],[D0-23,D1-117],[D0+28,D1-113],[D0+60,D1-88],[D0+78,D1-57],[D0+61,D1-59],[D0+21,D1-96],[D0-30,D1-96],[D0-58,D1-59]],layer[3]);
     scriptSigil(c,D0-1,D1-102,8,inside?'#dfbf93':'#e9c09c',.90);
  },.32);
  function banner(c,x,y,s,t,id,wind){
     c.save();c.lineCap='round';ell(c,x,y,s*.55,s*.14,'#28283155');
     drawline(c,[[x,y],[x-1,y-s*1.42]],'#705263',s*.098);
     drawline(c,[[x-2,y-s*1.40],[x+2,y-s*1.47]],'#cea77d',s*.08);
     const e=Math.sin(t*.85+id),a=Math.cos(t*2.1+id)*s*.25*wind, z=.11*e*wind;
     const p=[x-1,y-s*1.36],q=[x+s*.82+a,y-s*1.23+s*z],r=[x+s*.55+a*.76,y-s*.99-s*z*.16],b=[x+s*.65+a*.68,y-s*.87+s*z];
     ply(c,[p,q,r,b,[x,y-s*.84]],id%2?'#ae7b6e':'#b294a5');
     ply(c,[p,q,r,[x+s*.23,y-s*.94]],id%2?'#cd9a78':'#c6a1b0');
     drawline(c,[p,q], '#e6c1b4ab',1.1);
     c.restore();
  }
  let chimes=[], wallPin=null,pillarPin=null;
  if(!inside){
     const dock=pt('dock'),sign=pt('wind-sign'),rail=pt('bell-rail');
     const [sx,sy]=at('stairs'), [tx,ty]=at('terrace');
     record(rail[0],rail[1]+5,83,131,'bell-terrace-watch-frame',(c,t)=>{
       const [x,y]=rail;
       pillar(c,x-42,y,25,112,VIOLET,903);pillar(c,x+43,y+3,24,109,VIOLET,904);
       ply(c,[[x-61,y-99],[x-29,y-128],[x+32,y-126],[x+65,y-97],[x+54,y-93],[x+11,y-111],[x-32,y-108]],'#95768d','#684e76',1.3);
       drawline(c,[[x-39,y-95],[x+42,y-94]],'#bc9b9d',7);
       drawline(c,[[x-3,y-98],[x-3,y-78]],'#b3a080',2);
       bronze(c,x+2,y-32,32,Math.sin(t*1.39)*.52,1);
     });
     for(const [i,[x,y,s]] of [[sign[0]-10,sign[1]+2,34],[sign[0]+35,sign[1]-11,31],
           [dock[0]-25,dock[1]-17,33],[sx+47,sy+24,40],[tx-45,ty+42,39],[D0-77,D1-19,38]].entries()){
         record(x,y,54,72,'outside-wind-pennant-'+i,(c,t,state)=>banner(c,x,y,s,t,i,clamp(state.windLevel??.72,0,1)));
     }
     for(const [i,[x,y,r,h]] of [[sx-104,sy-34,35,39],[sx+93,sy+3,30,56],[tx-45,ty-48,28,46],[D0+74,D1+31,27,49],[sign[0]+64,sign[1]+20,28,39]].entries())
       record(x,y,r+14,h+31,'slate-faceted-'+i,(c)=>shale(c,x,y,r,h,i*17+490,VIOLET));
  }else{
     const [ax,ay,bx,by]=arena, g0=map.encounter.onlyGate.segment;
     // Three distinct volume silhouettes use the actual gameplay pins. Resting visuals produce no tones.
     chimes=['big-chime','mid-chime','small-chime'].map((id,i)=>{
       const [x,y]=pt(id); const r=[19,13,9][i];return {id,x,y,r,rank:i,body:[r*1.86,r*1.54]};
     });
     const left=chimes[0].x-36,right=chimes[2].x+36,beamY=chimes[0].y-70;
     record((left+right)/2,beamY+37,91,70,'chime-iron-rack',(c)=>{
       pillar(c,left,beamY+54,19,69,DARK,66);pillar(c,right,beamY+52,20,68,DARK,67);
       ply(c,[[left-7,beamY-8],[right+7,beamY-8],[right+12,beamY-1],[right+2,beamY+4],[left-8,beamY+4]],'#907789');
       drawline(c,[[left-6,beamY-7],[right+4,beamY-7]],'#cfaba3',1.4);
     });
     for(const q of chimes){
       record(q.x,q.y,q.r+8,q.r*1.63+65,q.id,(c,t,state)=>{
          const z=state.bells||{},active=z.last===q.id||z.last===q.rank+(z.indexBase===1?1:0);
          const pulse=active?clamp(Number(z.pulse)||0,0,1):0;
          drawline(c,[[q.x,beamY],[q.x,q.y-q.r*1.37]], '#b59778',2.06);
          bronze(c,q.x,q.y,q.r,Math.sin(t*12)*pulse,q.rank);
          if(pulse>.16){
             c.save();c.globalAlpha=pulse*.37;ell(c,q.x-1,q.y-3,q.r*1.13,q.r*.32,'#efd18f9e');c.restore();
          }
       });
     }
     wallPin=pt('secret-wall');
     const [xw,yw]=wallPin;
     record(xw,yw,55,100,'optional-white-foldwall',(c,t,s)=>{
       const op=Boolean(s.wall?.open);
       // Offset slab positions, don't mutate walk gate or forward secret state.
       if(!op){
         const q=[[xw-39,yw+5],[xw-43,yw-39],[xw-27,yw-69],[xw+21,yw-65],[xw+40,yw-43],[xw+37,yw+3]];
         ell(c,xw,yw+5,43,9,'#31253881');
         ply(c,q,'#efe1c9','#b6a9a5',1.6);
         ply(c,[q[1],q[2],q[3],[xw-1,yw-41],q[0]],'#ddd5c5');
         ply(c,[[xw-1,yw-41],q[3],q[4],q[5],[xw+14,yw-24]],'#f3e8d0');
         drawline(c,[[xw-2,yw-62],[xw+7,yw-47],[xw-4,yw-32],[xw+10,yw-20],[xw-1,yw+1]],'#907b8e',1.9+(s.wall?.hinted ? .5 : 0));
         drawline(c,[[xw+7,yw-47],[xw+25,yw-42],[xw+25,yw-32]],'#b4a097',1.3);
         drawline(c,[[xw-4,yw-32],[xw-21,yw-27],[xw-18,yw-18]],'#b4a097',1.2);
       }else{
         const shards=[[-44,-17],[-32,3],[26,-4],[41,-9]];
         for(let q=0;q<shards.length;q++){
           const [dx,dy]=shards[q],x=xw+dx,y=yw+dy;
           ply(c,[[x-6,y],[x+4,y-10-(q%3)*2],[x+8,y-3],[x+8,y+2]],q%2?'#ebdbc2':'#dcc9bc');
         }
       }
     });
     pillarPin=pt('pillar-group');
     const [xp,yp]=pillarPin;
     for(const [i,[dx,dy,r,h]] of [[-40,-7,22,79],[7,-32,26,106],[50,-7,23,83]].entries()){
        const x=xp+dx,y=yp+dy;
        record(x,y,35,h+14,'resonance-pillar-'+i,(c,t,s)=>{
           pillar(c,x,y,r,h,BRONZE,639+i*92,true);
           scriptSigil(c,x,y-h*.52,r*.25,'#e3bf86',.88);
           lantern(c,x+7,y-19,12,.4);
        });
     }
     const l=pt('drop-ladder');
     record(l[0]+12,l[1]+3,32,93,'forge-folded-ladder',(c,t,s)=>{
        const has=Boolean(s.ladder?.open),x=l[0]+12,y=l[1]+3;
        c.save();c.translate(x,y);c.rotate(has?-.07:.30);const h=has?68:53;
        drawline(c,[[-11,1],[-11,-h]],'#806267',3.2);
        drawline(c,[[11,1],[11,-h]],'#947582',3.2);
        for(let j=0;j<6;j++){const y=-2-j*h/6;drawline(c,[[-11,y],[11,y]],j%2?'#d7ae8a':'#a88d82',3);}
        c.restore();
     });
     for(const [i,s] of g0.entries()){
        const x=s[0]+1,y=s[1]+(i?11:-11),k=i?1:-1;
        record(x,y,63,105,'greatbell-west-gate-shoulder-'+i,c=>{
           pillar(c,x,y,37,85,DARK,81+i*48,true);
           ply(c,[[x-24,y-82],[x-16,y-97],[x+14,y-96],[x+28,y-85],[x+19,y-79]],'#ac899a');
           scriptSigil(c,x-3,y-62,8,'#e2c09d',.75);
           lantern(c,x+k*14,y-34,18,.9);
        });
     }
     const rim=[[ax+28,ay+24],[ax+77,ay+15],[ax+157,ay+13],[ax+247,ay+15],[bx-23,ay+35],
     [bx-13,ay+106],[bx-16,by-42],[bx-71,by-15],[ax+161,by-13],[ax+87,by-13],[ax+23,by-22]];
     for(const [j,[x,y]] of rim.entries())record(x,y,35,64,'greatbell-rim-'+j,c=>{
        shale(c,x,y,13+(j%3)*4,13+(j%4)*7,351+j*27,DARK);
        if(j%3===2)lantern(c,x+12,y-12,15,.71);
     });
     for(const [i,[x,y]] of [at('vestibule'),at('middle-forge'),at('secret')].entries()){
         record(x-49,y-30,34,66,'quiet-lantern-'+i,c=>{
            pillar(c,x-47,y-27,20,47,DARK,318+i*318);
            lantern(c,x-48,y-62,21,1);
         });
     }
  }
  const rand=rng(5842+(inside?3:0)),offshores=[];
  const candidates=inside?[[601,487,57,39],[554,817,74,54],[1040,984,77,51],[1215,760,63,51],[1223,317,58,42],[709,845,53,32],[762,382,44,39]]:
    [[547,439,117,69],[621,390,88,61],[796,322,71,46],[646,851,73,55],[713,794,44,37],[938,608,75,49],[535,569,69,38],
    [181,317,68,49],[239,249,60,38],[1182,233,83,49],[1324,369,63,52],[1272,850,85,51],[1219,924,47,33],[327,1006,54,35]];
  for(const [i,[x,y,rx,ry]] of candidates.entries()){
    if(G.boundary(x,y)<rx+23)continue;offshores.push({x,y,rx,ry,i,vis:bpp(x,y,rx+12,ry+71,ry+27)});
  }
  function underProp(c,q){
    const {x,y,rx,ry,i}=q,r=rng(i*67+8917);
    const a=[];
    for(let j=0;j<12;j++){const f=.86+r()*.13,t=j*TAU/12;a.push([x+Math.cos(t)*rx*f,y+Math.sin(t)*ry*f]);}
    if(!inside){
      ply(c,cp(a,([x,y])=>[x,y+14]),'#6b8997');ply(c,cp(a,([x,y])=>[x,y+11]),'#adc5c5');
      ply(c,cp(a,([x,y])=>[x,y+8]),'#605e7a');
    }
    ply(c,a,inside?'#403751':'#9b849b');
    for(let j=0;j<4;j++){
       const z=x+(r()-.5)*rx*.94,y1=y+(r()-.5)*ry*.74,h=ry*(.18+r()*.65);
       shale(c,z,y1,rx*(.21+r()*.21),h,i*278+j*71,inside?DARK:VIOLET);
    }
  }
  const cutsteps=edges.map((e,i)=>{
    const pts=[];
    if(!inside||e.id==='resonance--middle-forge'){
       for(const [j,b] of e.points.slice(1).entries()){
         const a=e.points[j],dx=b[0]-a[0],dy=(b[1]-a[1])/Y, L=ht(dx,dy),uq=dx/L,vq=dy/L;
         for(let d=13;d<L-10;d+=(i===4?16:30)){
           const t=d/L,x=lerp(a[0],b[0],t),y=lerp(a[1],b[1],t),w=e.width*(i===4?.255:.215);
           pts.push([[x-w*vq,y+w*uq*Y],[x+w*vq,y-w*uq*Y]]);
         }
       }
    }
    return pts;
  });
  function floors(c,v){
    const sky=c.createLinearGradient(44,110,.81*W,.98*H);
    sky.addColorStop(0,inside?'#2b253d':'#546778');sky.addColorStop(.54,inside?'#322943':'#5f7582');sky.addColorStop(1,inside?'#231e33':'#425e72');
    c.fillStyle=sky;c.fillRect(v.x,v.y,v.w,v.h);
    c.lineCap='round';c.lineJoin='round';
    for(const q of offshores)if(contains(v,q.vis))underProp(c,q);
    if(!inside){
       fillOffset(c,masks.under,'#78919d',34);fillOffset(c,masks.shelf,'#a4b7b8',35);
       fillOffset(c,masks.shelf,'#688692',31);fillOffset(c,masks.edge,'#655673',31);
       fillOffset(c,masks.edge,'#816b8c',22);fillOffset(c,masks.edge,'#ad8d9b',10);
       fillOffset(c,masks.dry,'#8e7992');
    }else{
       fillOffset(c,masks.under,'#302840',22);fillOffset(c,masks.shelf,'#4e3e61',19);fillOffset(c,masks.edge,'#634f73',14);
       fillOffset(c,masks.edge,'#8c7190',6);fillOffset(c,masks.dry,'#826e8d');
    }
    const plate=c.createLinearGradient(92,117,W*.84,H*.76);
    plate.addColorStop(0,inside?'#908198':'#b8a2b2');plate.addColorStop(.51,inside?'#a18ca1':'#a38da8');plate.addColorStop(1,inside?'#977b9b':'#b3a0b8');
    fillOffset(c,masks.inner,plate);
  }
  function road(c,v){
    c.save();c.clip(masks.dry);
    for(const [i,e] of edges.entries()){
       if(!contains(v,e.box))continue;
       const col=inside?e.type==='secret-spur'?['#937f92','#b9a39f','#c6b2ad']:
          e.type==='arena-spur'?['#765e79','#9f8090','#bfa49d']:['#746079','#a0899d','#b3a0aa']:
          e.id==='stairs--entrance'?['#73587d','#9a7990','#be9f9f']:['#7f6e89','#9b889c','#c2abb2'];
       pathLine(c,e.points,Y,col[0],e.width*.79);pathLine(c,e.points,Y,col[1],e.width*.65);pathLine(c,e.points,Y,col[2],e.width*.53);
       for(const q of cutsteps[i]){
           drawline(c,q,inside?'#b09ca5':'#90768da1',inside?2.0:2.4);
           drawline(c,q.map(([x,y])=>[x,y-2]),inside?'#d0b7ad96':'#dfc3c09d',1.31);
       }
    }
    c.restore();
    // Structural strips and district seal inlaid in each region, never opaque walls.
    c.save();c.clip(masks.dry);
    if(!inside){
      const [x,y]=pt('dock');
      if(contains(v,bpp(x,y,68,36,43))){
        c.save();c.translate(x-6,y+20);c.rotate(-.22);
        ply(c,[[-57,-22],[54,-22],[54,25],[-57,25]],'#7f676a');
        for(let j=0;j<13;j++){
          const u=-56+j*8.4;ply(c,[[u,-21],[u+7,-21],[u+7,23],[u,24]],j%2?'#b58c71':'#c49573');
          drawline(c,[[u+1,-21],[u+1,23]],'#d0a181',.9);
        }
        c.restore();
      }
      const terr=at('terrace');
      if(contains(v,bpp(...terr,79,68)))ell(c,...terr,62,43,'#d0b8b161',0,'#baa3b1',1.3);
    }else{
      const forge=at('middle-forge');
      if(contains(v,bpp(...forge,113,100))){
        ell(c,...forge,101,62,'#9c8292',0,'#c2969d',3);
        ell(c,...forge,71,46,'#aa8b94',0,'#bc9d9e',2.5);
        for(let j=0;j<19;j++){
           const a=j*TAU/19,o=101,y=forge[1]+Math.sin(a)*64,x=forge[0]+Math.cos(a)*o;
           ply(c,[[x-3,y],[x,y-2.6],[x+4,y],[x,y+2.6]],j%2?'#dfb892':'#776b88');
        }
        scriptSigil(c,...forge,26,'#caa599',.68);
      }
      const reson=at('resonance');
      if(contains(v,bpp(...reson,104,76))){
        ell(c,...reson,76,51,'#a08b9d',0,'#be9eaa',2);
        scriptSigil(c,...reson,23,'#d1a98d',.59);
      }
      if(contains(v,bpp(...wallPin,72,65))){
        ell(c,wallPin[0],wallPin[1]-4,55,33,'#bbaeae68');
      }
    }
    if(contains(v,bpp(D0,D1,83,80,83)))holeGround(c,D0,D1,inside?1:-1,!inside);
    c.restore();
  }
  function palace(c,v){
    if(!inside||!contains(v,arena))return;
    const[a,b,d,e]=arena;const xOff=d-a,yOff=e-b;
    c.save();c.beginPath();c.rect(a,b,xOff,yOff);c.clip();
    const t=c.createLinearGradient(a,b,d,e);
    t.addColorStop(0,'#ae96a7');t.addColorStop(.63,'#b8a1ac');t.addColorStop(1,'#a7899f');
    c.fillStyle=t;c.fillRect(a,b,xOff,yOff);
    for(const z of map.encounter.wallSegments){drawline(c,z,'#6a576e',16);drawline(c,z,'#8c6f8f',8);drawline(c,z,'#bf9ca6',3);}
    const x=a+xOff*.54,y=b+yOff*.57;
    const arc=new Path2D();arc.ellipse(x,y,114,71,0,0,TAU);c.strokeStyle='#d3aaa79c';c.lineWidth=1.7;c.stroke(arc);
    for(let j=0;j<26;j++){
      const aa=j*TAU/26,xx=x+Math.cos(aa)*129,yy=y+Math.sin(aa)*77;
      c.save();c.translate(xx,yy);c.rotate(aa+PI*.5);
      ply(c,[[-6,0],[-5,-5],[5,-5],[6,0]],j%3?'#9c7d9562':'#cbb0ad91');
      c.restore();
    }
    scriptSigil(c,x,y,29,'#8f768e',.57);
    // Gold panel ends are visual only and leave the real west gate open.
    const yy=map.encounter.onlyGate.center[1];
    ply(c,[[a,yy-26],[a+49,yy-26],[a+49,yy+27],[a,yy+27]],'#bf9fa18c');
    for(let i=1;i<5;i++)drawline(c,[[a+i*8,yy-25],[a+i*8,yy+24]],'#d7b5a584',1);
    c.restore();
  }
  const decor=(c,v,r)=>{
     const {x,y,w,h}=v;
     // One bounded tile only. Smoke slate and scroll edges are paper triangles, not composited source images.
     c.save();c.clip(masks.dry);
     for(let i=0;i<110;i++){
        const xx=x+w*r(),yy=y+h*r(),d=G.boundary(xx,yy),sz=1.1+r()*10;
        if(d>0||rect(xx,yy,0)||ht(xx-D0,yy-D1)<78)continue;
        ply(c,[[xx-sz,yy+.15*sz],[xx-sz*.48,yy-sz*.24],[xx+sz*.75,yy-sz*.29],[xx+sz*.81,yy+.12*sz],[xx+sz*.12,yy+sz*.27]],pick(inside?['#5d52672c','#66546941','#debdac35','#b8a0af75','#6d5f742f','#a6899e50']:['#ccadb06d','#debaa85a','#685d7943','#8d78914f','#b19caa56','#ead0be4f'],r));
        if(i%17===0&&d>-22)shale(c,xx,yy,6+r()*5,4+r()*4,7190+i,inside?DARK:VIOLET);
     }
     c.restore();
  };
  const compose=(c,v)=>{floors(c,v);road(c,v);palace(c,v);};
  const cell=240, max=clamp(options.tileCacheLimit??20,0,45),cache=new Map(),waiting=new Map(),passTimes=[],tileTimes=[];
  const timing={constructCpuMs:0,firstGroundCpuMs:null,lastGroundCpuMs:0,built:0,passes:0};
  let queued=false;
  const defer=f=>{if(host.requestIdleCallback)host.requestIdleCallback(f,{timeout:95});else host.setTimeout(f,18);};
  function tick(){
     queued=false;const next=waiting.entries().next();if(next.done)return;
     const [key,job]=next.value,{x,y}=job,v={x,y,w:cell,h:cell},t=performance.now();
     if(job.stage===0){job.canvas=cf(cell,cell);job.ctx=job.canvas.getContext('2d',{willReadFrequently:true});job.ctx.translate(-x,-y);floors(job.ctx,v);}
     else if(job.stage===1){road(job.ctx,v);palace(job.ctx,v);}
     else decor(job.ctx,v,rng((x+4)*911+(y+9)*783+(inside?31:45)));
     let dt=performance.now()-t;job.sum+=dt;passTimes.push(dt);timing.passes++;
     if(passTimes.length>700)passTimes.shift();
     if(++job.stage===3){cache.set(key,job.canvas);waiting.delete(key);tileTimes.push(job.sum);timing.built++;
        if(tileTimes.length>256)tileTimes.shift();
        while(cache.size>max)cache.delete(cache.keys().next().value);}
     if(waiting.size&&!queued){queued=true;defer(tick);}
  }
  function paintGround(c,raw){
     const v=bound(raw),t=performance.now();
     if(max<1||v.w*v.h>cell*cell*max*.83){compose(c,v);}
     else{
        const list=[];
        for(let y=Math.max(0,Math.floor(v.y/cell)*cell);y<Math.min(v.y+v.h,H);y+=cell)
           for(let x=Math.max(0,Math.floor(v.x/cell)*cell);x<Math.min(v.x+v.w,W);x+=cell)list.push([x,y]);
        list.sort((a,b)=>ht(a[0]+cell/2-v.x-v.w/2,a[1]+cell/2-v.y-v.h/2)-ht(b[0]+cell/2-v.x-v.w/2,b[1]+cell/2-v.y-v.h/2));
        const keys=new Set(list.map(([x,y])=>`${x}:${y}`));
        for(const k of waiting.keys())if(!keys.has(k))waiting.delete(k);
        const blank=new Path2D(),ready=[];let misses=0;
        for(const [x,y] of list){
           const k=`${x}:${y}`;
           if(cache.has(k)){const v=cache.get(k);cache.delete(k);cache.set(k,v);ready.push([x,y,v]);}
           else{misses++;blank.rect(x,y,cell,cell);if(!waiting.has(k))waiting.set(k,{x,y,stage:0,canvas:null,ctx:null,sum:0});}
        }
        if(!list.length||v.x<0||v.y<0||v.x+v.w>W||v.y+v.h>H)compose(c,v);
        else if(misses){c.save();c.clip(blank);compose(c,v);c.restore();}
        for(const [x,y,im] of ready)c.drawImage(im,x,y);
        if(waiting.size&&!queued){queued=true;defer(tick);}
     }
     const ms=performance.now()-t;if(timing.firstGroundCpuMs===null)timing.firstGroundCpuMs=ms;timing.lastGroundCpuMs=ms;
  }
  const gust=[];
  if(!inside){
     const r=rng(19227);
     for(let i=0;i<101;i++){
       const x=r()*W,y=r()*H;
       if(G.boundary(x,y)>54)gust.push([x,y,9+r()*26,r()*TAU]);
     }
  }
  function paintWorld(c,view,t=0,state={}){
     if(inside)return;
     const v=bound(view),n=clamp(state.windLevel??.72,0,1);if(n===0)return;
     c.save();c.lineCap='round';const col='#bacdd2';
     for(const [x,y,w,k] of gust){
       if(!contains(v,bpp(x,y,w+9,8,8)))continue;
       const a=Math.sin(t*.91+k),xx=x+a*8;
       c.globalAlpha=(.17+.16*(.5+a*.5))*n;
       drawline(c,[[xx-w*.57,y+1],[xx-w*.21,y-.4],[xx+w*.63,y-2]],col,.8);
     }
     c.restore();
  }
  function distFog(c,view,t,state={}){
     if(inside||state.externalProps?.wind||state.externalProps===true)return;
     const v=bound(view),n=clamp(state.windLevel??.72,0,1);if(n===0)return;
     const near=pt('wind-sign'),mx=near[0],my=near[1];
     if(!contains(v,bpp(mx,my,150,95,75)))return;
     c.save();c.globalAlpha=n*.24;c.lineCap='round';
     for(let i=0;i<4;i++){
       const f=t*.67+i*.31,x=mx-86+i*28+13*Math.sin(f),y=my-24+i*5+Math.cos(f)*4;
       c.beginPath();c.moveTo(x,y);c.bezierCurveTo(x+9,y-4,x+19,y-1,x+23,y-5);c.strokeStyle='#e8e1d3';c.lineWidth=.75;c.stroke();
     }
     c.restore();
  }
  function exportDraws(arr,v,t,s){
     const vis=bound(v),external=s.externalProps;
     const oldChime=new Set(['big-chime','mid-chime','small-chime']);
     return arr.filter(z=>contains(vis,z.bounds)&&!(inside&&((external===true||external?.chimes)&&oldChime.has(z.id)))&&
        !(inside&&(external===true||external?.wall)&&z.id==='optional-white-foldwall')).map(({y,id,bounds,fadeBounds,fadeAlpha,fun})=>({y,id,bounds:[...bounds],fadeBounds:fadeBounds?.slice(),fadeAlpha,draw:c=>fun(c,t,s)}));
  }
  const info={id:map.id,width:W,height:H,routeEdges:edges.length,liveWind:!inside,walkDoor:{xy:[...mainDoor],facing:[...(map.pins[inside?'outside-seam':'dungeon-seam'].facingXY)],visibleMouthWidth:44},
      chimes:chimes.map(e=>({id:e.id,xy:[e.x,e.y],rimWidth:e.body[0],height:e.body[1]})),closures:'read-only visual state'};
  timing.constructCpuMs=performance.now()-now;
  function getTiming(){
     const sort=qs=>qs.slice().sort((a,b)=>a-b),a=sort(passTimes),b=sort(tileTimes),p=(a,z)=>a.length?a[Math.max(0,Math.ceil(a.length*z)-1)]:null;
     return {...timing,queuedTiles:waiting.size,cacheTiles:cache.size,tileSize:cell,tilePassCpuP95Ms:p(a,.95),tilePassCpuMaxMs:p(a,1),tileAggregateCpuP95Ms:p(b,.95),
        cacheRgbaMaxBytes:max*cell*cell*4,wholeWorldRasterAllocated:false};
  }
  return {paintGround,paintWorld,paintAtmosphere:distFog, getDepthSprites:(v,t=0,s={})=>exportDraws(v?.externalRoofPass?depth:[...depth,...roofs],v,t,s),
     getRoofSprites:(v,t=0,s={})=>exportDraws(roofs,v,t,s),debugSignedDistance:G.boundary,debugWalkMask:(c,x,y)=>c.isPointInPath(masks.dry,x,y),getTiming,info};
}
function createPurpleBellArt(layouts,opts={}){
 const {outside,interior}=layouts;
 if(outside?.id!=='purple-bell-outside'||interior?.id!=='purple-bell-interior'||outside.schema!=='ripple.world-layout.v1'||interior.schema!=='ripple.world-layout.v1')
   throw TypeError('Expected both frozen Purple Bell layouts');
 const layers={outside:buildSurface(outside,false,opts),interior:null};
 function which(state){return state?.surface==='interior'?(layers.interior??=buildSurface(interior,true,opts)):layers.outside;}
 function both(i){return which(typeof i==='string'?{surface:i}:i);}
 return {paintGround:(c,v,t,s)=>which(s).paintGround(c,v,t,s),
    paintWorld:(c,v,t,s)=>which(s).paintWorld(c,v,t,s),getDepthSprites:(v,t,s)=>which(s).getDepthSprites(v,t,s),
    getRoofSprites:(v,t,s)=>which(s).getRoofSprites(v,t,s),paintAtmosphere:(c,v,t,s)=>which(s).paintAtmosphere(c,v,t,s),
    getTiming:(surface='outside')=>both(surface).getTiming(),getSurfaceInfo:(surface='outside')=>both(surface).info,
    debugSignedDistance:(surface,x,y)=>both(surface).debugSignedDistance(x,y),debugWalkMask:(surface,c,x,y)=>both(surface).debugWalkMask(c,x,y)};
}
host.createPurpleBellArt=createPurpleBellArt;
})(globalThis);
