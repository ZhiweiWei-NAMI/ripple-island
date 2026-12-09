/* Moon Shell cosmetic sidecar. Pass in the World tide; do not call a local clock here. */
(function(g,f){const a=f();if(typeof module==='object'&&module.exports)module.exports=a;else g.MoonTide=a;})(globalThis,function(){
'use strict';
const TAU=Math.PI*2,ok=(s)=>Array.isArray(s)&&s.length===2&&s.every(Number.isFinite);
const clamp=(x,l,h)=>Math.min(h,Math.max(l,x)), val=(x,d)=>Number.isFinite(x)?x:d;
const unit=x=>x-Math.floor(x),mix=(a,b,x)=>a+(b-a)*x;
const DES={foam:'#f1f5ce',outline:'#c8e2bd',sand:'#d7a766',glint:'#8bcebf',water:'#3e9aa8',shallows:'#b4d5ae'};
const eventKinds=new Set(['tell','telegraph','splash','wave','bubble','impact','foam-impact','wake','hit','aftershock']);
function makeLock(raw){
 if(raw?.schema!=='ripple.world-layout.v1'||raw.id!=='moon-shell'||!ok(raw.pins?.['wet-pocket']?.xy))throw Error('Moon Shell layout lock missing');
 const yScale=raw.world.yScale,zone=[...raw.encounter.zone],dryLinks=[];
 if(!(yScale>0)||zone.length!==4||!zone.every(Number.isFinite))throw Error('Moon Shell projected coordinates missing');
 for(const row of raw.corridors){
  // Includes all alternate dry routes, never optional low-tide/secret or boss spurs.
  if(row.type!=='loop'||row.gate!==null)continue;
  if(!row.points.every(ok)||!(row.width>0))throw Error('invalid dry corridor');
  dryLinks.push({id:row.id,r:row.width/2,xy:row.points.map(p=>[...p])});
 }
 const keep=['market','tide-maze','echo-cave','shell-terrace'].map(k=>({id:k,xy:[...raw.regions[k].anchor],r:25}));
 const p=[...raw.pins['wet-pocket'].xy];
 const polygon=raw.tide?.area?.polygon;
 let wet={xy:p,rx:96,ry:64,mode:'design-pocket'};
 if(Array.isArray(polygon)&&polygon.length>=3&&polygon.every(ok)){
  const xs=polygon.map(a=>a[0]),ys=polygon.map(a=>a[1]),X=Math.min(...xs),Y=Math.min(...ys),W=Math.max(...xs),H=Math.max(...ys);
  if(W>X&&H>Y)wet={xy:[(X+W)/2,(Y+H)/2],rx:(W-X)/2,ry:(H-Y)/2,mode:'world-polygon',polygon:polygon.map(v=>[...v])};
 }
 return {zone,yScale,dryLinks,keep,wet,rMax:raw.encounter.groundEffectRadiusMax,dayHz:raw.world.fixedHz};
}
function sdPoint(x,y,a,b,sy){
 const ux=b[0]-a[0],uy=(b[1]-a[1])/sy;
 const ax=x-a[0],ay=(y-a[1])/sy;
 const h=clamp((ax*ux+ay*uy)/(ux*ux+uy*uy||1),0,1);
 return Math.hypot(ax-h*ux,ay-h*uy);
}
function dryAt(lock,x,y,pad=0){
 for(const o of lock.keep)if(Math.hypot(x-o.xy[0],(y-o.xy[1])/lock.yScale)<=o.r+pad)return true;
 for(const s of lock.dryLinks)for(let i=1;i<s.xy.length;i++)if(sdPoint(x,y,s.xy[i-1],s.xy[i],lock.yScale)<=s.r+pad)return true;
 return false;
}
const inRect=(z,x,y)=>x>=z[0]&&x<=z[2]&&y>=z[1]&&y<=z[3];
function readFrame(lock,s){
 const hz=val(s?.fixedHz,lock.dayHz);
 const simTick=val(s?.simTick,Number.isFinite(s?.t)?Math.round(s.t*hz):NaN);
 const rawLevel=val(s?.tide?.level,s?.tide?.blend);
 if(!(hz>0)||!Number.isFinite(simTick)||!Number.isFinite(rawLevel))
    return {valid:false,events:[],why:'requires-world-clock-and-tide',tide:null};
 const tick=simTick,t=tick/hz;
 const tide={level:clamp(rawLevel,0,1), phase:typeof s.tide.phase==='string'?s.tide.phase:'unspecified',
  branchOpen:s.tide.branchOpen===true,egress:s.tide.egress===true};
 const cave=s.wetFootprint;
 // A world-supplied footprint can shrink or replace the design view; it is still cut by the
 // unconditional dry routes and duel quarantine. It is purely a render footprint here.
 const wet=ok(cave?.xy)&&cave.rx>0&&cave.ry>0?{xy:[...cave.xy],rx:clamp(cave.rx,8,160),ry:clamp(cave.ry,8,145),mode:'explicit-overlay'}:lock.wet;
 const meta={valid:true,tick,t,tide,wet,events:[]};
 const e=s.activeEncounter??{active:s.bossActive,epoch:s.epoch},player=s.player??s,z=lock.zone;
 if(s.region!=='duel'||e?.active!==true||!Number.isFinite(e.epoch)||!player||![player.x,player.y].every(Number.isFinite)||!inRect(z,player.x,player.y))return meta;
 for(const a of s.events||[]){
  if(!a||a.epoch!==e.epoch||!eventKinds.has(a.type)||!ok(a.xy)||!Number.isFinite(a.startTick)||!(a.durationTicks>0)||!Number.isFinite(a.durationTicks))continue;
  const q=(tick-a.startTick)/a.durationTicks,r=clamp(val(a.radius,0),0,lock.rMax);
  if(q<0||q>=1||r<=0||!inRect(z,...a.xy))continue;
  meta.events.push({type:a.type,x:a.xy[0],y:a.xy[1],r,q,clip:[...z]});
 }
 return meta;
}
function dryGeometry(ctx,lock,pad=0,clipToBounds) {
 ctx.save();ctx.scale(1,lock.yScale);ctx.lineCap='round';ctx.lineJoin='round';
 for(const s of lock.dryLinks){
  if(clipToBounds&&!s.xy.some(p=>p[0]+600>=clipToBounds[0]&&p[0]-600<=clipToBounds[2]&&p[1]+600>=clipToBounds[1]&&p[1]-600<=clipToBounds[3]))continue;
  ctx.lineWidth=(s.r+pad)*2;ctx.beginPath();
  for(const [i,p] of s.xy.entries())if(i)ctx.lineTo(p[0],p[1]/lock.yScale);else ctx.moveTo(p[0],p[1]/lock.yScale);
  ctx.stroke();
 }
 for(const o of lock.keep){ctx.beginPath();ctx.arc(o.xy[0],o.xy[1]/lock.yScale,o.r+pad,0,TAU);ctx.fill()}
 ctx.restore();
}
function dryMask(ctx,lock,pad=0){
 ctx.save();ctx.fillStyle='#000';ctx.strokeStyle='#000';dryGeometry(ctx,lock,pad);ctx.restore();
}
function makeCanvas(w,h){
 if(typeof OffscreenCanvas==='function')return new OffscreenCanvas(w,h);
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
function waterShape(ctx,X,Y,rx,ry,flow){
 ctx.beginPath();
 for(let i=0;i<43;i++){
  const a=i*TAU/42,d=.96+.035*Math.sin(a*5+.35)+.016*Math.sin(a*9-flow*.3);
  const x=X+Math.cos(a)*rx*d,y=Y+Math.sin(a)*ry*d;
  if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y);
 }
 ctx.closePath();
}
function createCompositor(world,opts={}){
 const lock=makeLock(world);
 const make=opts.canvasFactory||makeCanvas,tile=make(1,1),cx=tile.getContext('2d',{alpha:true});
 let mask=null,gx=0,gy=0,bounds=null,key='',last='',current=null;
 function tileFor(f){
  const w=f.wet,k=w.xy.join(',')+':'+w.rx+':'+w.ry+':'+JSON.stringify(w.polygon||[]);
  if(key===k)return;
  key=k; const [x,y]=w.xy;
  gx=Math.floor(x-w.rx-14);gy=Math.floor(y-w.ry-14);
  tile.width=Math.ceil(w.rx*2+28);tile.height=Math.ceil(w.ry*2+28);
  mask=make(tile.width,tile.height);
  const m=mask.getContext('2d',{alpha:true});
  m.translate(-gx,-gy);
  bounds=[gx,gy,gx+tile.width,gy+tile.height];
  m.fillStyle=m.strokeStyle='#000';
  // Cut a small extra border around all dry lanes for antialias / scaled drawImage spill.
  dryGeometry(m,lock,3,bounds);
  const z=lock.zone;m.fillRect(z[0]-4,z[1]-4,z[2]-z[0]+8,z[3]-z[1]+8);
  last='';
 }
 function repaint(frame){
  if(!frame.valid)return false;
  tileFor(frame);
  const l=frame.tide.level,u=frame.t,cache=[Math.round(l*128),Math.floor(u*18)].join('-');
  if(cache===last)return true;
  last=cache;
  const [x,y]=frame.wet.xy;
  const {rx,ry}=frame.wet;
  cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,tile.width,tile.height);
  cx.save();cx.translate(-gx,-gy);
  // At low tide an ochre damp rim remains, but high tide adds visible aqua volume.
  function outer(){
   if(!frame.wet.polygon){waterShape(cx,x,y,rx,ry,u);return}
   cx.beginPath();
   frame.wet.polygon.forEach((p,i)=>i?cx.lineTo(p[0],p[1]):cx.moveTo(p[0],p[1]));cx.closePath();
  }
  outer();cx.fillStyle='rgba(190,151,89,.22)';cx.fill();
  const X=x+mix(33,0,l), Y=y+mix(14,0,l), wr=rx*mix(.27,.999,l),hr=ry*mix(.28,.998,l);
  cx.save();outer();cx.clip();
  if(frame.wet.polygon){
   const lineY=y+ry*mix(.94,-1.22,l);
   cx.beginPath();cx.moveTo(x-rx-12,lineY);
   for(let j=0;j<=30;j++){const q=j/30;cx.lineTo(x-rx-12+q*(rx*2+24),lineY+3.5*Math.sin(q*15+u*2.1))}
   cx.lineTo(x+rx+12,y+ry+12);cx.lineTo(x-rx-12,y+ry+12);cx.closePath();
  }else waterShape(cx,X,Y,wr,hr,u);
  cx.fillStyle='rgba(66,154,166,'+mix(.18,.53,l)+')';cx.fill();
  cx.strokeStyle='rgba(223,243,205,'+mix(.35,.78,l)+')';cx.lineWidth=mix(.85,2,l);cx.stroke();
  cx.clip();
  for(let i=0;i<10;i++){
   const phi=unit(u*.72+i*.284);
   const yy=Y-hr+i*(2*hr/9)+3*Math.sin(i*2.71+u*1.12);
   const xx=X-wr+2*wr*phi;
   cx.beginPath();cx.moveTo(xx-19,yy);cx.quadraticCurveTo(xx-3,yy-3,xx+21,yy+1);
   cx.strokeStyle=i%3===0?DES.foam:DES.glint;
   cx.globalAlpha=(.08+.25*l)*Math.sin(phi*Math.PI);cx.lineWidth=1.2;cx.stroke();
  }
  for(let j=0;j<9;j++){
   const a=j*TAU/9+(u*.61), q=unit(u*.69+j*.165), ax=X+wr*.85*Math.cos(a),ay=Y+hr*.86*Math.sin(a);
   cx.globalAlpha=(.16+.23*l)*(1-q);
   cx.fillStyle=DES.foam;cx.beginPath();cx.ellipse(ax,ay,1+q*3,.7+q*1.2,a+1.57,0,TAU);cx.fill();
  }
  cx.restore();cx.restore();
  // This composite operation is private to the overlay canvas and never erases the game world.
  cx.save();cx.globalCompositeOperation='destination-out';cx.drawImage(mask,0,0);cx.restore();
  return true;
 }
 function paintBase(context,view,snapshot){
  current=readFrame(lock,snapshot);
  if(!current.valid)return {painted:false,frame:current};
  const w=current.wet;
  if(view&&[view.x,view.y,view.w,view.h].every(Number.isFinite)&&
    (w.xy[0]+w.rx+12<view.x||w.xy[0]-w.rx-12>view.x+view.w||w.xy[1]+w.ry+12<view.y||w.xy[1]-w.ry-12>view.y+view.h))return {painted:false,frame:current};
  repaint(current);
  context.drawImage(tile,gx,gy);
  return {painted:true,frame:current};
 }
 function paintCombat(context,snapshot){const f=readFrame(lock,snapshot);return drawCombat(context,lock,f);}
 return Object.freeze({lock,paintBase,paintCombat,sample:s=>readFrame(lock,s),
  overlay:s=>{const f=readFrame(lock,s);return repaint(f)?{canvas:tile,x:gx,y:gy}:null;}});
}
function drawCombat(ctx,lock,f){
 if(!f?.valid||!f.events.length)return 0;
 const z=lock.zone;
 ctx.save();ctx.beginPath();ctx.rect(z[0],z[1],z[2]-z[0],z[3]-z[1]);ctx.clip();
 // Paint actual impact decoration first. Warnings are always last, never muted by foam.
 const inOrder=f.events.slice().sort((a,b)=>Number(a.type==='tell'||a.type==='telegraph')-Number(b.type==='tell'||b.type==='telegraph'));
 for(const a of inOrder){
  const tell=a.type==='tell'||a.type==='telegraph';
  const r=tell?a.r:a.r*mix(.14,1,a.q), ry=r*lock.yScale;
  ctx.save();ctx.lineWidth=tell?2.8:2.0;ctx.globalAlpha=tell?.83:(1-a.q)*.74;
  ctx.strokeStyle=tell?'#dd6b41':'#f4edbe';
  if(tell)ctx.setLineDash([8,5]);
  ctx.beginPath();ctx.ellipse(a.x,a.y,r,ry,0,0,TAU);ctx.stroke();
  if(tell){
   ctx.setLineDash([]);ctx.beginPath();ctx.ellipse(a.x,a.y,a.r*a.q,a.r*lock.yScale*a.q,0,0,TAU);ctx.stroke();
  }else{
   for(let i=0;i<8;i++){
    const ang=i*TAU/8+a.q*.8;
    ctx.fillStyle=DES.foam;ctx.beginPath();
    ctx.ellipse(a.x+Math.cos(ang)*r,a.y+Math.sin(ang)*ry,2.3,1.1,ang+1.57,0,TAU);ctx.fill();
   }
  }
  ctx.restore();
 }
 ctx.restore();return inOrder.length;
}
return Object.freeze({makeLock,dryAt,dryMask,dryGeometry,readFrame,createCompositor,drawCombat,colors:Object.freeze(DES)});
});
