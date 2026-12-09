/* Purple Bell presentation. Receives confirmed world state; cannot open a wall, pick a destination,
   start a fight, advance gameplay, do damage or move an actor. Map axes are already projected. */
(function(g,f){const e=f();if(typeof module==='object'&&module.exports)module.exports=e;else g.PurpleBellScene=e;})(globalThis,function(){
'use strict';
const OUT='purple-bell-outside',IN='purple-bell-interior',BOSS='greatbell',HALL='bell-hall';
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const tickOK=n=>Number.isSafeInteger(n)&&n>=0;
const point=p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const rect=r=>Array.isArray(r)&&r.length===4&&r.every(Number.isFinite)&&r[0]<r[2]&&r[1]<r[3];
const inside=(p,r,padX=0,padY=padX)=>point(p)&&p[0]>=r[0]+padX&&p[0]<=r[2]-padX&&p[1]>=r[1]+padY&&p[1]<=r[3]-padY;
const freeze=(x)=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const number=(x,d=0)=>Number.isFinite(x)?x:d;
const names=freeze({'big-chime':{name:'低音',size:1.11,col:'#f8d499'},'mid-chime':{name:'中音',size:.78,col:'#ffe2a8'},'small-chime':{name:'高音',size:.55,col:'#fff0c0'}});
function surface(s){return s===OUT||s==='outside'?OUT:s===IN||s==='interior'||s==='dungeon'?IN:null;}
function build(layouts){
  const a=layouts?.[OUT]||layouts?.outside,b=layouts?.[IN]||layouts?.interior||layouts?.dungeon;
  const pp=['dungeon-seam','outside-seam'];
  if(a?.id!==OUT||b?.id!==IN||a.world.fixedHz!==b.world.fixedHz||a.world.fixedHz!==60||
    a.world.yScale!==b.world.yScale||!Number.isFinite(a.world.yScale)||a.world.yScale<=0||
    a.porchToInterior?.pin!==pp[0]||a.porchToInterior?.toPin!==pp[1]||a.porchToInterior.toSurface!==IN||
    b.porchToExterior?.pin!==pp[1]||b.porchToExterior?.toPin!==pp[0]||b.porchToExterior.toSurface!==OUT||
    b.encounter?.id!==BOSS||b.encounter?.region!==HALL||!rect(b.encounter?.zone)||!(b.encounter.groundEffectRadiusMax>0)||
    !(b.encounter.bodyRadius>0)||!(b.world.playerRadius>0)){
    throw Error('Purple Bell visual layout contract mismatch');
  }
  const pin=(layout,id)=>{const p=layout.pins?.[id]?.xy;if(!point(p))throw Error('Purple Bell visual missing pin '+id);return [...p]};
  return freeze({hz:a.world.fixedHz,yScale:b.world.yScale,zone:b.encounter.zone.slice(),bodyRadius:b.encounter.bodyRadius,
     maxRadius:b.encounter.groundEffectRadiusMax,playerRadius:b.world.playerRadius,
     portals:{[OUT]:{key:pp[0],xy:pin(a,pp[0]),to:IN},[IN]:{key:pp[1],xy:pin(b,pp[1]),to:OUT}},
     chimes:Object.fromEntries(Object.keys(names).map(k=>[k,{...names[k],xy:pin(b,k)}])),
     wall:pin(b,'secret-wall'),pillar:pin(b,'pillar-group'),
     wind:[pin(a,'wind-sign'),pin(a,'bell-rail'),pin(a,'dock'),pin(a,'dungeon-seam')],
  });
}
function project(p,c) {
  return point(p)&&validView(c)?[(p[0]-number(c.x))*c.zoom+number(c.ox),(p[1]-number(c.y))*c.zoom+number(c.oy)]:null;
}
function validView(c){return c&&Number.isFinite(c.zoom)&&c.zoom>0;}
function portalPlan(spec,e){
  if(!e||e.type!=='portal-crossed'||!tickOK(e.tick))return null;
  const from=surface(e.fromSurface),to=surface(e.toSurface),a=spec.portals[from],b=spec.portals[to];
  if(!a||a.to!==to||a.key!==e.fromPin||b.key!==e.toPin||
     !point(e.fromFoot)||!point(e.toFoot)||!point(e.facing)||Math.hypot(...e.facing)<1e-7||!validView(e.fromView))return null;
  const dist=(x,y)=>Math.hypot(x[0]-y[0],(x[1]-y[1])/spec.yScale);
  if(dist(e.fromFoot,a.xy)>65||dist(e.toFoot,b.xy)>65)return null; // visual sanity only, not a gameplay gate
  const source=project(e.fromFoot,e.fromView),target=e.toFoot.slice(),zoom=number(e.toZoom,e.fromView.zoom);
  if(!Number.isFinite(zoom)||zoom<=0)return null;
  const ox=number(e.toOrigin?.[0],number(e.fromView.ox)),oy=number(e.toOrigin?.[1],number(e.fromView.oy));
  const recommended={x:target[0]-(source[0]-ox)/zoom,y:target[1]-(source[1]-oy)/zoom,zoom,ox,oy};
  const result=project(target,recommended);
  return freeze({from,to,sourceFoot:e.fromFoot.slice(),targetFoot:target,facing:e.facing.slice(),tick:e.tick,
    durationTicks:clamp(tickOK(e.durationTicks)&&e.durationTicks>0?e.durationTicks:20,8,36),
    sourceScreen:source,targetScreen:result,residualPx:Math.hypot(source[0]-result[0],source[1]-result[1]),
    recommended});
}
function readEncounter(spec,state,tick,surf) {
  const e=state?.encounter;
  // A full foot disk must be within the physical arena before this layer sends any attack light.
  if(surf!==IN||e?.id!==BOSS||e.region!==HALL||e.active!==true||e.defeated===true||
    !tickOK(e.epoch)||!tickOK(e.enteredTick)||e.enteredTick>tick||
    !inside(e.playerFoot??[state.player?.x,state.player?.y],spec.zone,spec.playerRadius,spec.playerRadius*spec.yScale))return null;
  return {epoch:e.epoch,enteredTick:e.enteredTick};
}
const fxKinds=Object.freeze(['telegraph','ring','dust']);
function effects(spec,rows,scope,tick){
  if(!scope||!Array.isArray(rows))return [];
  const out=[],seen=new Set();
  for(const f of rows){
    if(out.length>=24)break;
    if(f?.scope!==BOSS||f.epoch!==scope.epoch||!fxKinds.includes(f.kind)||!tickOK(f.startTick)||f.startTick<scope.enteredTick||
      !tickOK(f.endTick)||f.endTick<=f.startTick||tick<f.startTick||tick>=f.endTick||
      !inside([f.x,f.y],spec.zone)||!Number.isFinite(f.radius)||f.radius<=0)continue;
    const k=`${f.kind}:${f.startTick}:${f.endTick}:${f.x},${f.y}:${f.radius}`;if(seen.has(k))continue;seen.add(k);
    out.push({kind:f.kind,x:f.x,y:f.y,radius:Math.min(spec.maxRadius,f.radius),p:(tick-f.startTick)/(f.endTick-f.startTick)});
  }
  return out;
}
function createState(layouts){
 const spec=build(layouts);
 let last=-1,lastSurface=null,frame=null,lived=null,retired=-1,wallKnown=null,lastWallEvent=null,npcStoryAt=null,portal=null;
 const played=new Map(),chimeRows=new Map();
 function update(s,events=[]){
   const t=s?.simTick??s?.tick,su=surface(s?.surface);
   if(!tickOK(t)||!su)throw Error('Purple Bell visual needs fixed tick and surface');
   if(t<last)return frame; // repeated render or delayed snapshots cannot rewind accepted cues
   if(t===last&&frame)return frame; // game commits the complete event batch with this single fixed tick
   const previous=lastSurface,changed=previous!==su;
   if(changed){
      chimeRows.clear();played.clear();lastWallEvent=null;wallKnown=null;npcStoryAt=null;portal=null;
      if(lived&&previous===IN){retired=Math.max(retired,lived.epoch);lived=null;}
   }
   for(const [k,v] of played)if(t-v>90)played.delete(k);
   for(const [k,v] of chimeRows)if(t-v>60)chimeRows.delete(k);
   if(lastWallEvent!==null&&t-lastWallEvent>=26)lastWallEvent=null;
   if(npcStoryAt!==null&&t-npcStoryAt>=120)npcStoryAt=null;
   if(portal&&t>=portal.tick+portal.durationTicks)portal=null;
   const scope=readEncounter(spec,s,t,su);
   const observed=s.encounter;
   if(su===IN&&observed?.id===BOSS&&observed.region===HALL&&tickOK(observed.epoch)){
     if(observed.active===false){
       retired=Math.max(retired,observed.epoch);
       if(lived&&lived.epoch<=retired)lived=null;
     }else if(observed.active===true&&tickOK(observed.enteredTick)&&observed.enteredTick<=t&&observed.epoch>retired&&
       (!lived||observed.epoch>lived.epoch)){
       if(lived)retired=Math.max(retired,lived.epoch);
       lived={epoch:observed.epoch,enteredTick:observed.enteredTick};
     }
   }
   // Being briefly on the safe rim hides the FX, but a visual foot test does not retire gameplay.
   const activeBoss=scope&&lived&&scope.epoch===lived.epoch&&scope.enteredTick===lived.enteredTick?scope:null;
   const wall=su===IN&&typeof s.puzzle?.wallOpen==='boolean'?s.puzzle.wallOpen:null;
   const wasWall=wallKnown, audio=[];
   if(wall!==null)wallKnown=wall;
   if(wall===false)lastWallEvent=null;
   for(const e of Array.isArray(events)?events:[]){
     if(!e||e.tick!==t)continue;
     if(e.type==='portal-crossed'&&changed&&previous){
       const p=portalPlan(spec,e);
       if(p?.from===previous&&p.to===su&&!portal)portal=p;
     }
     if(su!==IN)continue;
     if(e.type==='hint'&&e.id==='npc')npcStoryAt=t;
     if(e.type==='chime-struck'&&Object.hasOwn(spec.chimes,e.chime)){
       // Multiple chimes in one tick are distinct; a repeated event for this chime/tick is not.
       const k=e.chime+':'+t;
       if(played.has(k))continue;
       played.set(k,t);chimeRows.set(e.chime,t);
       if(Number.isFinite(e.frequencyHz)&&e.frequencyHz>=20&&e.frequencyHz<=20000)
          audio.push({chime:e.chime,tick:t,frequencyHz:e.frequencyHz});
     }
     if(e.type==='paper-wall-changed'&&e.open===true&&wasWall===false&&wall===true)lastWallEvent=t;
   }
   // A recorded victory may show its own terminal pose but never resurrect an effect batch.
   const terminal=su===IN&&observed?.id===BOSS&&observed.region===HALL&&observed.active===false&&observed.defeated===true&&
      tickOK(observed.epoch)&&observed.epoch>=retired&&inside(observed.playerFoot??[s.player?.x,s.player?.y],spec.zone,spec.playerRadius,spec.playerRadius*spec.yScale)?observed.epoch:null;
   frame=freeze({tick:t,surface:su,wallKnown:wall!==null,wallOpen:wall===true,wallPulse:lastWallEvent===null?null:(t-lastWallEvent)/26,
     chimes:Object.fromEntries([...chimeRows].map(([k,at])=>[k,(t-at)/60])),
     newTones:audio,npcStoryP:npcStoryAt===null?null:(t-npcStoryAt)/120,portal,portalP:portal?clamp((t-portal.tick)/portal.durationTicks,0,1):null,
     boss:activeBoss?{...activeBoss,active:true}:null,terminalEpoch:terminal,retiredEpoch:retired,
     fx:effects(spec,observed?.fx,activeBoss,t)});
   last=t;lastSurface=su;
   return frame;
 }
 return Object.freeze({spec,update,read:()=>frame});
}
const TAU=Math.PI*2;
function ellipse(ctx,x,y,rx,ry){ctx.beginPath();ctx.ellipse(x,y,Math.max(.01,rx),Math.max(.01,ry),0,0,TAU);}
function maySee(p,v,pad=160){return !v||inside(p,v,-pad);}
function paintAmbient(ctx,spec,f,vis){
 if(!f)return 0;
 if(f.surface===IN){
   const [x,y]=spec.pillar;if(!maySee([x,y],vis,110))return 0;
   // Interior is genuinely still. A local pool lets players read the stone resonance column.
   ctx.save();ellipse(ctx,x,y+6,47,18);ctx.strokeStyle='rgba(220,175,128,.18)';ctx.lineWidth=1.75;ctx.stroke();
   ellipse(ctx,x,y+6,39,14);ctx.fillStyle='rgba(222,175,133,.06)';ctx.fill();ctx.restore();
   return 0;
 }
 if(f.surface!==OUT)return 0;
 let n=0;
 ctx.save();ctx.lineWidth=1.55;ctx.lineCap='round';
 for(let row=0;row<spec.wind.length;row++){
   const [x,y]=spec.wind[row];if(!maySee([x,y],vis))continue;
   for(let i=0;i<3;i++){
      const p=((f.tick/spec.hz)*.39+row*.157+i*.289)%1;
      const offX=-105+p*184,offY=-39+i*18+Math.sin(p*TAU+row)*6;const fade=Math.sin(p*Math.PI);
      ctx.globalAlpha=(.09+(row%2)*.025)*fade;
      ctx.strokeStyle='#e7d7e6';ctx.beginPath();ctx.moveTo(x+offX,y+offY);
      ctx.bezierCurveTo(x+offX+12,y+offY-3,x+offX+33,y+offY+8,x+offX+59,y+offY+4);ctx.stroke();n++;
   }
 }
 ctx.restore();return n;
}
function brokenPaper(ctx,x,y){
 ctx.beginPath();ctx.moveTo(x-19,y+6);ctx.lineTo(x-19,y-29);ctx.lineTo(x+5,y-36);ctx.lineTo(x+23,y-26);
 ctx.lineTo(x+21,y+9);ctx.lineTo(x,y+14);ctx.closePath();ctx.fillStyle='#6a515d';ctx.fill();
}
function wallShape(ctx,spec,f){
 if(!f.wallKnown)return;
 const [x,y]=spec.wall;
 ctx.save();ctx.translate(x,y);ctx.scale(1.46,1.54);ctx.translate(-x,-y);ctx.lineJoin='round';
 if(f.wallOpen){
   brokenPaper(ctx,x,y);
   ctx.fillStyle='#463748';ctx.beginPath();ctx.moveTo(x-14,y+6);ctx.lineTo(x-14,y-25);ctx.lineTo(x+1,y-30);
   ctx.lineTo(x+16,y-24);ctx.lineTo(x+14,y+6);ctx.closePath();ctx.fill();
   ctx.strokeStyle='#d6b9a2';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-17,y+8);ctx.lineTo(x-17,y-27);
   ctx.lineTo(x+4,y-33);ctx.lineTo(x+19,y-25);ctx.lineTo(x+17,y+8);ctx.stroke();
   ctx.strokeStyle='rgba(230,206,175,.36)';ctx.beginPath();ctx.moveTo(x-13,y+7);ctx.lineTo(x+14,y+8);ctx.stroke();
 }else{
   brokenPaper(ctx,x+2,y+4);
   ctx.fillStyle='#f2dac1';ctx.beginPath();ctx.moveTo(x-21,y+6);ctx.lineTo(x-21,y-28);ctx.lineTo(x+4,y-36);
   ctx.lineTo(x+19,y-26);ctx.lineTo(x+18,y+7);ctx.lineTo(x,y+12);ctx.closePath();ctx.fill();
   ctx.fillStyle='#d5aeaa';ctx.beginPath();ctx.moveTo(x+4,y-36);ctx.lineTo(x+19,y-26);ctx.lineTo(x+1,y-22);ctx.closePath();ctx.fill();
   ctx.strokeStyle='#835d73';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+4,y-35);ctx.lineTo(x-1,y-20);ctx.lineTo(x+7,y-17);
   ctx.lineTo(x-8,y-9);ctx.lineTo(x-5,y+10);ctx.moveTo(x+6,y-17);ctx.lineTo(x+17,y-14);ctx.stroke();
 }
 if(f.wallPulse!==null){
    const p=f.wallPulse;
    for(let i=0;i<7;i++){
      const a=TAU*i/7,dx=Math.cos(a)*p*29,dy=Math.sin(a)*p*18+p*p*12;
      ctx.save();ctx.translate(x+dx,y-11+dy);ctx.rotate(a+p*3);
      ctx.globalAlpha=(1-p)*.66;ctx.fillStyle=i%2?'#f0d1ba':'#d9b5ad';
      ctx.beginPath();ctx.moveTo(-3,0);ctx.lineTo(2,-2);ctx.lineTo(4,2);ctx.closePath();ctx.fill();ctx.restore();
    }
 }
 ctx.restore();
}
function bell(ctx,x,y,style,p,beam){
 const s=style.size,hot=p!==undefined,decay=hot?1-p:0;
 if(hot){
   ctx.save();
   ellipse(ctx,x,y+1,11+41*p,4+19*p);ctx.strokeStyle=`rgba(255,214,161,${decay*.52})`;ctx.lineWidth=1.7;ctx.stroke();
   if(p<.58){ellipse(ctx,x,y+1,8+26*p,3+13*p);ctx.strokeStyle=`rgba(252,200,157,${decay*.30})`;ctx.stroke();}
   ctx.restore();
 }
 ctx.save();ellipse(ctx,x,y+2,14*s,4.5*s);ctx.fillStyle='rgba(40,28,50,.38)';ctx.fill();
 const sway=hot?Math.sin(p*TAU*4)*decay*.137:0,l=y-2-beam;
 ctx.translate(x,beam);ctx.rotate(sway);
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(0,l-24*s);ctx.strokeStyle='#c7a483';ctx.lineWidth=1.65;ctx.stroke();
 ctx.translate(0,l);ctx.scale(s,s);
 ctx.beginPath();ctx.moveTo(-13,0);ctx.quadraticCurveTo(-7,-5,-7,-17);
 ctx.quadraticCurveTo(-6,-25,0,-25);ctx.quadraticCurveTo(7,-25,8,-17);
 ctx.quadraticCurveTo(7,-6,13,0);ctx.closePath();
 ctx.fillStyle=hot&&p<.16?style.col:'#e2ad7c';ctx.fill();ctx.lineWidth=1.4;ctx.strokeStyle='#795465';ctx.stroke();
 ctx.beginPath();ctx.moveTo(-12,-1);ctx.quadraticCurveTo(0,3,13,-1);ctx.strokeStyle='#ffe0b2';ctx.stroke();
 ellipse(ctx,0,2,3.1,2.6);ctx.fillStyle='#e6b58d';ctx.fill();
 ctx.beginPath();ctx.moveTo(-3,-21);ctx.quadraticCurveTo(-5,-17,-4,-10);ctx.strokeStyle='#fff0c9';ctx.lineWidth=1.18;ctx.stroke();
 ctx.restore();
}
function propDraws(spec,f,vis){
 if(f?.surface!==IN)return [];
 const rows=[];
 for(const [k,c] of Object.entries(spec.chimes))if(maySee(c.xy,vis,64)){
   const [x,y]=c.xy; rows.push({id:k,y,draw:ctx=>bell(ctx,x,y,c,f.chimes[k],spec.chimes['big-chime'].xy[1]-70)});
 }
 if(maySee(spec.wall,vis,64)&&f.wallKnown)rows.push({id:'purple-confirmed-paper-wall',y:spec.wall[1],draw:ctx=>wallShape(ctx,spec,f)});
 return rows;
}
function paintProps(ctx,spec,f,vis){const rows=propDraws(spec,f,vis);for(const p of rows)p.draw(ctx);return rows.length;}
function withHallClip(ctx,spec,work){
 const [a,b,c,d]=spec.zone;
 ctx.save();try{ctx.beginPath();ctx.rect(a,b,c-a,d-b);ctx.clip();return work();}finally{ctx.restore();}
}
function paintCombat(ctx,spec,f,vis){
 if(!f?.boss?.active||!f.fx.length)return 0;
 return withHallClip(ctx,spec,()=>{
   let n=0;
   for(const k of f.fx){
      if(!maySee([k.x,k.y],vis,k.radius+12))continue;
      const {x,y,p,radius:r}=k,ry=r*spec.yScale;
      if(k.kind==='telegraph'){
        ellipse(ctx,x,y,r,ry);ctx.fillStyle='rgba(192,72,47,.24)';ctx.fill();ctx.strokeStyle='#ee804f';ctx.lineWidth=2.5;ctx.stroke();
        ellipse(ctx,x,y,r*p,ry*p);ctx.fillStyle='rgba(247,116,57,.37)';ctx.fill();ctx.strokeStyle='#ffc28b';ctx.lineWidth=1.4;ctx.stroke();
      }else if(k.kind==='ring'){
        const q=.2+.8*p;ellipse(ctx,x,y,r*q,ry*q);ctx.strokeStyle=`rgba(255,173,123,${(1-p)*.95})`;ctx.lineWidth=3.2-1.1*p;ctx.stroke();
      }else{
        ctx.fillStyle=`rgba(255,184,129,${(1-p)*.77})`;
        for(let j=0;j<8;j++){const a=j*TAU/8+.12;const q=p*r*(.63+.35*(j%3)/2);
          ctx.fillRect(x+Math.cos(a)*q-1.5,y+Math.sin(a)*q*spec.yScale-1.5,3,3);}
      }
      n++;
   }
   return n;
 });
}
function paintPortalWipe(ctx,f,width,height){
 const p=f?.portalP;
 if(p===null||p===undefined||!Number.isFinite(width)||!Number.isFinite(height))return false;
 const a=.35*Math.pow(1-p,2);if(a<=0)return false;
 ctx.save();ctx.fillStyle=`rgba(40,29,54,${a})`;ctx.fillRect(0,0,width,height);ctx.restore();return true;
}
return Object.freeze({OUT,IN,BOSS,HALL,surface,build,project,inside,portalPlan,createState,paintAmbient,propDraws,paintProps,paintCombat,paintPortalWipe,withHallClip});
});
