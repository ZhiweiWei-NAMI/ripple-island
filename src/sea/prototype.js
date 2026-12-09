/* Offline two-berth sample. Everything moves on a single shared world coordinate plane. */
(function(){
'use strict';
const plan=__SEA_PLAN__, sea=createSeaKernel(plan),sim=sea.sim(),st=sim.st;
const cv=document.getElementById('sea'),ctx=cv.getContext('2d',{alpha:false}),
 mini=document.getElementById('mini'), mc=mini.getContext('2d'),
 ui={phase:document.getElementById('phase'),note:document.getElementById('note'),act:document.getElementById('act'),
     coord:document.getElementById('coordinates'),joy:document.getElementById('joy'),knob:document.getElementById('knob')},
 Y=plan.world.yScale,keys=new Set(),J={id:null,ox:0,oy:0,r:32,x:0,y:0},TAU=2*Math.PI;
let CW=800,CH=440,DPR=1,use=false,last=performance.now(),acc=0,guide=-1,lastGuideKey='',view=null;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),pair=p=>({x:p[0],y:p[1]});
const d=sea.distance, pos=(a,dx,dy,s)=>({x:a.x+dx*s,y:a.y+dy*s*Y});
const portIds=Object.keys(plan.ports), mid=pair(plan.midWater.center);
const active=new Set(portIds), ribbonCache=[];
function path(c,ps,fill,stroke,w=1){
 if(!ps.length)return;
 c.beginPath();for(let i=0;i<ps.length;i++){const [x,y]=ps[i];i?c.lineTo(x,y):c.moveTo(x,y);}
 if(fill){c.closePath();c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke();}
}
function dot(c,x,y,rx,ry,f,s,w=1){c.beginPath();c.ellipse(x,y,rx,ry,0,0,TAU);if(f){c.fillStyle=f;c.fill()}if(s){c.strokeStyle=s;c.lineWidth=w;c.stroke()}}
function label(c,txt,x,y,sz=14,fore='#fff3cf'){
 c.textAlign='center';c.textBaseline='middle';c.font='700 '+sz+'px system-ui,sans-serif';
 c.lineWidth=3.2;c.strokeStyle='#23454bcc';c.strokeText(txt,x,y);
 c.fillStyle=fore;c.fillText(txt,x,y);
}
function metricRing(c,x,y,r,s,w=1){dot(c,x,y,r,r*Y,null,s,w);}
function rand(seed){let n=seed;return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);}
function resize(){
 const b=cv.getBoundingClientRect();CW=Math.max(1,b.width);CH=Math.max(1,b.height);
 DPR=Math.min(devicePixelRatio||1,1.65,Math.sqrt(950000/(CW*CH)));
 cv.width=Math.round(CW*DPR);cv.height=Math.round(CH*DPR);
}
function visible(x,y,r=0){return x>=view.x-r&&x<=view.x+view.w+r&&y>=view.y-r&&y<=view.y+view.h+r;}
function validateSeaVisuals(c,t){
 const gr=c.createLinearGradient(view.x,view.y,view.x+view.w,view.y+view.h);
 gr.addColorStop(0,'#398f96');gr.addColorStop(.57,'#2b7788');gr.addColorStop(1,'#215c75');
 c.fillStyle=gr;c.fillRect(view.x,view.y,view.w,view.h);
 for(let row=Math.floor(view.y/67)-1;row<=Math.ceil((view.y+view.h)/67);row++){
  for(let col=Math.floor(view.x/97)-1;col<=Math.ceil((view.x+view.w)/97);col++){
   const r=rand(Math.abs((row+491)*287383+(col+453)*8633));
   const x=col*97+r()*70,y=row*67+r()*48+2*Math.sin(t*.63+r()*9),w=8+r()*38;
   c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+w*.38,y-4,x+w,y-.3);
   c.strokeStyle=r()>.78?'#afe4c362':'#89bec04e';c.lineWidth=.85;c.stroke();
  }
 }
}
function island(c,id,v){
 const color=active.has(id)?v.color:'#79928a',h=v.landHull,x=v.center[0],y=v.center[1];
 if(!visible(x,y,418))return;
 c.save();c.lineJoin='round';
 const foot=h.map(([x,y],i)=>[x+3*Math.sin(2*i),y+25+5*Math.sin(i)]);
 path(c,foot,'#39767b','#6eb3b2',15);path(c,foot,null,'#a5d5bd65',6);
 const walls=['#786776','#8a727a','#745b71','#a18285','#7e6278'];
 for(let i=0;i<h.length;i++){
   const j=(i+1)%h.length,mid=[(h[i][0]+foot[j][0])*.5,(h[i][1]+foot[j][1])*.5];
   path(c,[h[i],h[j],mid,foot[i]],walls[i%5]);path(c,[h[j],foot[j],foot[i],mid],walls[(i+2)%5]);
 }
 path(c,h,color,'#d1ce95',2.4);
 if(active.has(id)){
  c.save();c.beginPath();for(let i=0;i<h.length;i++)i?c.lineTo(...h[i]):c.moveTo(...h[0]);c.closePath();c.clip();
  const r=rand(id===plan.channel.a?88403:30612);
  for(let i=0;i<170;i++){
   const xx=x+(r()-.5)*840,yy=y+(r()-.5)*650,sz=4+r()*19;
   path(c,[[xx-sz,yy],[xx-sz*.31,yy-sz*.37],[xx+sz*.71,yy-sz*.31],[xx+sz,yy+.13*sz]],
        ['#aebc7c5f','#d4c6865e','#68865844','#e9ce9154','#486c4850'][i%5]);
  }
  c.restore();
  for(let i=0;i<5;i++){
   const px=x-144+i*54,py=y-56+10*Math.sin(i*3);dot(c,px,py,19,7,'#324f3e25');
   path(c,[[px-17,py-5],[px,py-57],[px+21,py-7]],i%2?'#587953':'#719560');
   path(c,[[px,py-57],[px+21,py-7],[px+2,py-8]],'#436f5660');
  }
 }
 c.restore();
 if(!active.has(id)&&visible(x,y,35))label(c,v.name+' · 仅岸线',x,y+18,24,'#e5e6b6');
}
function reef(c,v,t){
 const [x,y]=v.xy,r=v.radiusGround;
 if(!visible(x,y,r+8))return;
 metricRing(c,x,y,r+3,'#b7dbc9aa',4);dot(c,x,y+r*.15,r*.96,r*.69,'#5e8384');
 const pts=Array.from({length:9},(_,i)=>{
   const a=i/9*TAU,rr=r*(.82+.14*Math.sin(i));return [x+rr*Math.cos(a),y+rr*Y*Math.sin(a)]});
 path(c,pts,'#8c778e','#b1a2a1',2);
 for(let j=1;j<pts.length-1;j++)path(c,[[x-11,y-15],pts[j],pts[j+1]],['#806681','#a48ba1','#957784'][j%3]);
 c.save();c.globalAlpha=.65+.24*Math.sin(t*2);label(c,v.name,x,y+r*.93,14,'#e6f0cf');c.restore();
}
function deckPoint(q,a,lateral){return [q.a.x+q.ux*a-q.uy*lateral,q.a.y+(q.uy*a+q.ux*lateral)*Y];}
function drawPier(c,id){
 const q=sea.portSpec(id),ln=d(q.a,q.b);
 if(!visible(q.a.x,q.a.y,203))return;
 const approach=st.seam?.port===id, close=st.mode==='pier'&&st.port===id,age=st.seam?.age||0;
 let v=close?1:0;
 if(approach){const f=clamp(age/plan.seam.crossfadeSeconds,0,1);v=st.mode==='launch'?1-f:f;}
 // At equal anchors there is always one world pier; only close detail alpha changes.
 const pad=[deckPoint(q,-142,-52),deckPoint(q,-142,52),deckPoint(q,0,52),deckPoint(q,0,-52)];
 path(c,pad,'#d5b487','#eee1b3',2.6);
 const gang=[deckPoint(q,-10,-21),deckPoint(q,ln+9,-21),deckPoint(q,ln+9,21),deckPoint(q,-10,21)];
 path(c,gang.map(([x,y])=>[x,y+8]),'#52463787');path(c,gang,'#b28360','#ead0a1',2.6);
 for(let i=-4;i<ln+8;i+=8){
   path(c,[deckPoint(q,i,-20),deckPoint(q,i,20)],i%3===0?'#895e4b':'#aa764f',1.2);
 }
 for(const k of [-34,10,ln-1]){
   for(const s of [-20,20]){
    const [x,y]=deckPoint(q,k,s);path(c,[[x-3,y-10],[x+4,y-11],[x+5,y+2],[x-2,y+5]],'#9b755b','#68493b',1.2);
    dot(c,x+.6,y-10,4.5,2.3,'#edd9a4');
   }
 }
 for(const i of [q.a,q.b])metricRing(c,i.x,i.y,i===q.a?16:plan.seam.dockRadiusGround,'#fae3a8c0',i===q.a?2.6:1.6);
 const [sx,sy]=deckPoint(q,-105,-34);
 label(c,q.name+' · 测试泊位',sx,sy-17,17,'#fff0c4');
 if(v>0){
  c.save();c.globalAlpha=v;
  for(let k=-137;k<0;k+=9)path(c,[deckPoint(q,k,-51),deckPoint(q,k,51)],'#a7866233',1);
  const [x,y]=deckPoint(q,-89,25);
  path(c,[[x-16,y-22],[x+15,y-28],[x+21,y-6],[x-9,y-5]],id===plan.channel.a?'#699072':'#d6a564','#f7e4b8',1.4);
  path(c,[[x+4,y-7],[x+5,y+6]],null,'#806047',2);
  c.restore();
 }
}
function waypoints(){
 if(!st.trip)return [];
 const pts=st.trip.from===plan.channel.a?plan.channel.points.slice():plan.channel.points.slice().reverse();
 const dst=sea.portSpec(st.trip.to),resume=pos(dst.b,dst.ux,dst.uy,60);
 pts.splice(-1,0,[resume.x,resume.y]);return pts;
}
function guideUpdate(){
 if(st.mode!=='sea'||!st.trip){guide=-1;lastGuideKey='';return;}
 const a=waypoints(),stamp=st.trip.from+':'+st.events.filter(e=>e.type==='cast-off').length;
 if(stamp!==lastGuideKey){lastGuideKey=stamp;guide=1;}
 const q=a[guide];
 if(q&&d(st.p,pair(q))<Math.max(plan.midWater.radius*.65,72)&&guide<a.length-1)guide++;
}
function drawRoute(c,t){
 const a=plan.channel.points;
 c.save();c.setLineDash([18,15]);path(c,a,null,'#d3ead18a',2);c.setLineDash([]);
 for(let i=1;i<a.length-1;i++)if(visible(...a[i],36))dot(c,...a[i],5,3.7,'#e8d79b','#527b72',1.2);
 if(visible(mid.x,mid.y,90)){
  const r=12+3*Math.sin(t*2.1);
  dot(c,mid.x,mid.y,r,r*.62,'#f2c878','#fff2c5',2.8);
  path(c,[[mid.x,mid.y],[mid.x,mid.y-24]],null,'#923f44',2.8);
  path(c,[[mid.x,mid.y-24],[mid.x+18,mid.y-19],[mid.x+1,mid.y-15]],'#d57954');
  label(c,'航道中点',mid.x,mid.y+31,17);
 }
 c.restore();
}
function ship(c,x,y,bearing,t,moving){
 if(!visible(x,y,59))return;
 c.save();c.translate(x,y);c.scale(1,Y);c.rotate(bearing);
 const bob=.9*Math.sin(t*4.2);
 if(moving){
  const f=clamp(Math.hypot(st.vx,st.vy)/plan.world.boatSpeedAssumption,0,1);
  for(let i=0;i<4;i++){
   const l=47+(i*9),w=10+(i*5);
   c.globalAlpha=f*.35*(1-i/5);
   path(c,[[-l,-w],[-l+8,-w/2],[-l+4,w/2],[-l-2,w]],null,'#e5ead6',1.8);
  }
 }
 c.globalAlpha=1;
 // The painted wood deck fits the same 22u ground disk; wake is cosmetic only.
 const hullScale=plan.world.boatRadius/35.15;
 c.scale(hullScale,hullScale);
 dot(c,2,0,32,15,'#153e4f58');
 const keel=[[-29,-13],[-11,-16],[17,-15],[33,-3],[35,1],[18,13],[-8,16],[-29,10]];
 path(c,keel.map(([x,y])=>[x,y+3]),'#7f5349','#60443e',1.5);
 path(c,keel,'#b4875f','#f4dcad',1.6);
 for(let v=-22;v<21;v+=6)path(c,[[v,-10],[v,10]],null,'#93624a',.8);
 path(c,[[-8,1],[-8,-30+bob]],null,'#6d493c',3.1);
 const a=Math.sin(t*1.8)*2.7;
 path(c,[[-9,-30+bob],[17+a,-26+bob],[22+a,-14+bob],[-9,-9]],'#c96c56','#f3b89a',1.2);
 path(c,[[-7,-29+bob],[15+a,-25],[8+a,-16],[-8,-13]],'#ea9a73');
 dot(c,1,4,6,4,'#44848a');
 c.restore();
}
function walker(c,k,t){
 c.save();c.translate(k.x,k.y);dot(c,0,2,11,4,'#2e483d50');
 path(c,[[-8,-1],[8,-1],[9,-14],[-7,-15]],'#c9974e','#f3d59a',1);
 dot(c,0,-18,9,9,'#418d91','#b1dad0',1);dot(c,3,-18,4.4,3.8,'#ecbb86');
 path(c,[[-10,-20],[-16,-21],[-10,-14]],'#487f84');c.restore();
}
function draw(){
 const t=st.time,k=st.zoom,w=CW/k,h=CH/k;
 view={x:clamp(st.p.x-w*.5,0,Math.max(0,plan.world.width-w)),y:clamp(st.p.y-h*.51,0,Math.max(0,plan.world.height-h)),w,h};
 ctx.setTransform(DPR*k,0,0,DPR*k,-view.x*DPR*k,-view.y*DPR*k);
 ctx.lineJoin='round';ctx.lineCap='round';validateSeaVisuals(ctx,t);drawRoute(ctx,t);
 for(const [id,q] of Object.entries(plan.islands))island(ctx,id,q);
 for(const r of plan.reefs)reef(ctx,r,t);
 for(const id of portIds)drawPier(ctx,id);
 const bp=sea.boatCenter(st),isSailing=st.mode==='sea'||st.seam?.boatMove;
 const q=sea.portSpec(st.seam?.port||st.port);
 ship(ctx,bp.x,bp.y,isSailing?st.heading:Math.atan2(q.uy,q.ux),t,st.mode==='sea');
 if(!isSailing)walker(ctx,st.p,t);
 if(st.mode==='sea'&&guide>=0){
  const a=waypoints()[guide],px=(a[0]-view.x)*k,py=(a[1]-view.y)*k;
  if(px<30||px>CW-30||py<60||py>CH-70){
   const ang=Math.atan2(py-CH*.5,px-CW*.5),xx=clamp(CW*.5+Math.cos(ang)*(CW*.40),18,CW-19),yy=clamp(CH*.5+Math.sin(ang)*CH*.39,62,CH-72);
   ctx.setTransform(DPR,0,0,DPR,0,0);
   ctx.save();ctx.translate(xx,yy);ctx.rotate(ang);path(ctx,[[9,0],[-6,5],[-3,0],[-6,-5]],'#fff0b3','#336a69',1.5);ctx.restore();
  }
 }
}
function drawMini(){
 const c=mc,W=212,H=166,left=390,top=1180,ww=1565,hh=3140;
 c.clearRect(0,0,W,H);
 const X=x=>14+(x-left)/ww*(W-28),Y0=y=>12+(y-top)/hh*(H-24);
 for(const id of portIds){
  const z=plan.islands[id];path(c,z.landHull.map(([x,y])=>[X(x),Y0(y)]),z.color,'#cfcea19c',1);
 }
 path(c,plan.channel.points.map(([x,y])=>[X(x),Y0(y)]),null,'#c4eed3ae',2);
 for(const id of portIds){const p=sea.portSpec(id),x=X(p.b.x),y=Y0(p.b.y);dot(c,x,y,4,4,'#efcc87');label(c,p.name,x+19,y-10,14);}
 dot(c,X(mid.x),Y0(mid.y),3,3,'#e9bd84');
 dot(c,clamp(X(st.p.x),5,W-5),clamp(Y0(st.p.y),5,H-5),5,5,'#fff6d0','#233c50',2);
}
let uiStamp='';
function hud(){
 const port=sea.portSpec(st.port),stage=st.mode==='pier'?port.name+'测试泊位':st.mode==='sea'?'连续海面 · '+sea.portSpec(st.trip.to).name:
     st.mode==='launch'?'从锚点出港':'沿栈桥靠岸';
 const ready=st.mode==='pier'&&d(st.p,port.a)<=plan.seam.landInputRadiusGround;
 const hint=st.mode==='pier'?(ready?'在共同岸锚 · 点「登艇」或按 E':'走到金色岸锚，再登艇。该平台不是岛内游戏。'):
     st.mode==='sea'?(st.lastBlock?'船体碰到岸线或礁石，转舵绕开。':st.lastDeny==='QA-mid-water-not-yet-crossed'?'仅本示范要求先经过画面航道中点。':st.trip.seenMid?'中点已通，向泊位内侧开即可靠岸。':'沿虚线舵行，经过金色航道中点。'):
     '同一坐标，沿栈桥连续移动。';
 const stamp=stage+'|'+ready+'|'+hint;
 if(stamp!==uiStamp){uiStamp=stamp;ui.phase.textContent=stage;ui.note.textContent=hint;ui.act.disabled=!ready;ui.act.classList.toggle('ready',ready);}
 ui.coord.textContent='海图 '+Math.round(st.p.x)+', '+Math.round(st.p.y);
}
function release(){J.id=null;J.x=J.y=0;ui.joy.style.left=ui.joy.style.top=ui.joy.style.bottom=ui.joy.style.transform='';ui.knob.style.transform='';}
function drag(e){const dx=e.clientX-J.ox,dy=e.clientY-J.oy,n=Math.hypot(dx,dy),k=n>0?Math.min(1,n/J.r)/n:0;
 J.x=dx*k;J.y=dy*k;ui.knob.style.transform='translate('+J.x*J.r+'px,'+J.y*J.r+'px)';}
cv.addEventListener('pointerdown',e=>{
 if(J.id!==null||e.clientX>=CW*.57)return;e.preventDefault();const b=ui.joy.getBoundingClientRect(),cx=b.x+b.width/2,cy=b.y+b.height/2;
 J.id=e.pointerId;J.r=clamp(b.width*.30,19,40);
 if(Math.hypot(e.clientX-cx,e.clientY-cy)<b.width*.51){J.ox=cx;J.oy=cy}
 else{const h=ui.joy.parentElement.getBoundingClientRect();J.ox=e.clientX;J.oy=e.clientY;ui.joy.style.left=(J.ox-h.x)+'px';ui.joy.style.top=(J.oy-h.y)+'px';ui.joy.style.bottom='auto';ui.joy.style.transform='translate(-50%,-50%)';}
 try{cv.setPointerCapture(e.pointerId);}catch(_){}
 drag(e);
});
cv.addEventListener('pointermove',e=>{if(e.pointerId===J.id){e.preventDefault();drag(e);}});
for(const k of ['pointercancel','pointerup','lostpointercapture'])cv.addEventListener(k,e=>{if(e.pointerId===J.id)release();});
ui.act.addEventListener('click',()=>{if(!ui.act.disabled)use=true;});
const accepted=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyE','Space']);
addEventListener('keydown',e=>{if(!accepted.has(e.code))return;e.preventDefault();keys.add(e.code);if(!e.repeat&&['KeyE','Space'].includes(e.code))use=true;});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();release();});
addEventListener('resize',resize);resize();
function input(){return [J.x+(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0),
                         J.y+(keys.has('KeyS')||keys.has('ArrowDown')?1:0)-(keys.has('KeyW')||keys.has('ArrowUp')?1:0)];}
function loop(now){
 acc+=Math.min(.14,(now-last)/1000);last=now;
 let n=0;while(acc>=sea.DT&&n++<10){
  const [x,y]=input();sim.step(x,y,use);use=false;acc-=sea.DT;/* SEA_QA_STEP */
 }
 guideUpdate();draw();hud();
 if((st.tick%6)<3)drawMini();
 requestAnimationFrame(loop);
}
/* SEA_QA_HOOK */
requestAnimationFrame(loop);
})();
