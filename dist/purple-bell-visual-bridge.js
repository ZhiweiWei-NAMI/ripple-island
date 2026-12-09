/* Purple Bell atlas reader. Shared math from the Moon Shell visual seam; never mutates gameplay. */
(function (g,f){const a=f();if(typeof module==='object'&&module.exports)module.exports=a;else g.PurpleBellActor=a;})(globalThis,function(){
'use strict';
const dirs=Object.freeze(['S','SE','E','NE','N','NW','W','SW']);
const defs=Object.freeze({'tone-deaf-bell':Object.freeze({h:70,npc:true}),bellbeast:Object.freeze({h:59}),bat:Object.freeze({h:52,groundShadow:true}),greatbell:Object.freeze({h:118,boss:true})});
const val=(x,d)=>Number.isFinite(x)?x:d,mod=(a,n)=>((a%n)+n)%n,frac=(x)=>Math.max(0,Math.min(1,x));
const pt=(v)=>Array.isArray(v)&&v.length===2&&v.every(Number.isFinite);
const yawDir=(a)=>dirs[mod(Math.floor((mod(a,360)+22.5)/45),8)];
const fromVector=(x,y,prev='S')=>Number.isFinite(x)&&Number.isFinite(y)&&Math.hypot(x,y)>1e-6
  ?yawDir(Math.atan2(x,y)*180/Math.PI):(dirs.includes(prev)?prev:'S');
const names=Object.freeze({idle:'idle',stand:'idle',move:'move',walk:'move',tell:'telegraph',telegraph:'telegraph',
  windup:'telegraph',attack:'attack',strike:'attack',hit:'hit',stagger:'hit',recover:'recover',recovery:'recover',
  weak:'weak',vulnerable:'weak',defeat:'defeat',dead:'defeat',story:'story',talk:'story'});
function normalize(id,raw,options={}){
 const def=defs[id];
 if(!def||!raw||raw.schema!==(def.npc?'ripple.npc-atlas.v1':'ripple.rig.atlas.v1')||
    (def.npc?raw.rig:raw.id)!==id)throw Error('unexpected Purple Bell actor/schema '+id);
 const a=def.npc?raw.atlas:{file:raw.image,width:raw.width,height:raw.height,sha256:raw.imageSha256,bytes:raw.bytes};
 if(!a||!Number.isInteger(a.width)||!Number.isInteger(a.height)||a.width<=0||a.height<=0||!a.file)throw Error('missing image '+id);
 const img=Object.freeze({file:a.file,width:a.width,height:a.height,sha256:a.sha256,bytes:a.bytes});
 const sets=Object.create(null);
 function frame(r,key,t){
  const q=r.rect,p=def.npc?r.pivotPx:r.footPivot,b=def.npc?r.anchors?.['root.GROUND']?.px:r.anchors?.['root.GROUND'];
  if(!Array.isArray(q)||q.length!==4||!q.every(Number.isInteger)||q[0]<0||q[1]<0||q[2]<1||q[3]<1||q[0]+q[2]>a.width||q[1]+q[3]>a.height||
    !pt(p)||!pt(b)||Math.hypot(p[0]-b[0],p[1]-b[1])>.02||!Number.isFinite(t)||!Number.isFinite(r.yawDeg))throw Error(id+' bad sprite '+key);
  if(!Number.isInteger(r.frame))throw Error(id+' bad frame '+key);
  // A tight-cropped low hovering bat can have a legitimate world-ground point <4 px below
  // the crop. Keep the source point, never clamp it to the visible bottom edge.
  if(p[0]<0||p[1]<0||p[0]>=q[2]||p[1]>=q[3]+(def.groundShadow?8:0))throw Error(id+' implausible foot pivot '+key);
  const d=yawDir(r.yawDeg);
  if(!def.npc&&d!==r.direction)throw Error(id+' untrue yaw label '+key);
  const anchors=Object.fromEntries(Object.entries(r.anchors||{}).map(([k,v])=>[k,def.npc?v.px:v]).filter(([,v])=>pt(v)).map(([k,v])=>[k,Object.freeze([...v])]));
  return Object.freeze({id:key,index:r.frame,sourceBlenderFrame:r.sourceBlenderFrame??r.blenderFrame,phase:r.action??r.clip,
    direction:d,yawDeg:r.yawDeg,tMs:t,rect:Object.freeze([...q]),pivot:Object.freeze([...p]),anchors:Object.freeze(anchors)});
 }
 function add(action,dir,rows,duration,loop){
   if(!dirs.includes(dir)||!rows.length||!Number.isFinite(duration)||duration<=0||
     rows[0].tMs!==0||rows.at(-1).tMs>duration||
     rows.some((f,i)=>f.direction!==dir||(i&&f.tMs<=rows[i-1].tMs)))throw Error(id+' invalid phase '+action+' '+dir);
   if(!sets[action])sets[action]=Object.create(null);
   if(sets[action][dir])throw Error('duplicate phase direction '+id+action+dir);
   // Some closed loops export an explicit final frame at t=cycle end. Keep it for inspection;
   // that endpoint is not a second display interval during live loop playback.
   sets[action][dir]=Object.freeze({frames:Object.freeze(rows),durationMs:duration,loop:!!loop,direction:dir,phase:action});
 }
 if(def.npc){
  for(const r of raw.clips.facing){const f=frame(r,`facing-${r.frame}`,0);add('facing',f.direction,[f],r.durationMs,false)}
  for(const k of ['idle','story']){
   let t=0;const rows=(raw.clips[k]||[]).map(r=>{const f=frame(r,k+'-'+r.frame,t);t+=r.durationMs;return f});
   if(rows.length)add(k,rows[0].direction,rows,t,k==='idle');
  }
 }else{
  for(const [k,per] of Object.entries(raw.sequences||{})){
   const c=raw.clips[k];if(!c)throw Error('clip metadata missing '+k);
   for(const [d,seq] of Object.entries(per)){
    if(!seq.length)continue;
    const frames=seq.map(x=>{const z=raw.sprites[x];if(!z||z.action!==k)throw Error('missing or cross-action sprite '+x);return frame(z,x,z.animationTimeMs)});
    add(k,d,frames,c.durationMs,c.loop);
   }
  }
 }
 const face=Object.create(null);
 for(const d of dirs){
  const v=sets.facing?.[d]||sets.idle?.[d];
  if(v)face[d]=v.frames[0];
 }
 if(!Object.keys(face).length)throw Error('no true facings '+id);
 for(const k of Object.keys(sets))Object.freeze(sets[k]);
 const basic=face.S||Object.values(face)[0];
 return Object.freeze({id,label:def.npc?raw.nameZh:raw.name,atlas:img,sets:Object.freeze(sets),facing:Object.freeze(face),
   scale:val(options.height,def.h)/basic.rect[3],groundShadow:!!def.groundShadow,source:'original-rig-bakes',gifMatch:'not-applicable'});
}
function snapshotIntent(s){
 if(!s||![s.x,s.y,s.simTick].every(Number.isFinite))return null;
 const hz=val(s.fixedHz,60);
 if(hz<=0)return null;
 const elapsed=Math.max(0,val(s.phaseElapsedTicks,Number.isFinite(s.phaseStartTick)?s.simTick-s.phaseStartTick:0));
 const duration=val(s.phaseDurationTicks,0);
 return {id:s.id,x:s.x,y:s.y,z:Math.max(0,val(s.z,0)),dir:dirs.includes(s.direction)?s.direction:fromVector(s.dirX,s.dirY,s.lastDirection),
   phase:names[s.phase||'idle']||s.phase,elapsed,duration,ms:elapsed*1000/hz};
}
function lastFrameAt(seq,t){
 let min=0,max=seq.length-1;
 while(min<max){const md=(min+max+1)>>1;if(seq[md].tMs<=t)min=md;else max=md-1}
 return seq[min];
}
function sample(actor,snapshot,opts={}){
 const it=snapshotIntent(snapshot);
 if(!it)return {kind:'legacy-required',reason:'missing-authored-world-snapshot'};
 const set=actor.sets[it.phase]?.[it.dir];
 function fallback(reason){
   const f=actor.facing[it.dir];
   if(f&&(it.phase==='idle'||opts.allowFacingFallback===true))return {
    kind:it.phase==='idle'?'facing':'facing-only',direction:it.dir,sourcePhase:f.phase,frame:f,reason,
   };
   return {kind:'legacy-required',reason,direction:it.dir};
 }
 if(!set?.frames.length)return fallback('missing-authored-'+it.phase+'-'+it.dir);
 if(set.frames.length===1)return fallback('one-authored-hold-only');
 // These assets carry local movements and oscillations but no generalized game jump contract.
 // Preserve game height from the ordinary actor path in an airborne state, rather than add it twice.
 if(it.z>0&&opts.cinematicBakedAir!==true)return fallback('airborne-needs-legacy-or-known-lift-contract');
 if(!set.loop&&it.duration<=0)return fallback('need-world-phase-duration');
 const t=set.loop?mod(it.ms,set.durationMs):frac(it.elapsed/it.duration)*set.durationMs;
 return {kind:'motion',direction:it.dir,frame:lastFrameAt(set.frames,t),timeMs:t,sourcePhase:set.phase,
  reason:'actual-direction-sequence-fixed-clock',bakedAirOnly:opts.cinematicBakedAir===true};
}
function inspect(a,phase,dir,index){
 const f=a.sets[phase]?.[dir]?.frames[index];
 return f?{kind:'review',direction:dir,sourcePhase:phase,frame:f}:{kind:'legacy-required',reason:'missing-authored-index'};
}
function plan(a,p,s,c={}) {
 if(!p?.frame||!pt([s.x,s.y]))return null;
 const zoom=val(c.zoom,1),size=zoom*a.scale*val(c.actorScale,1);
 if(size<=0)return null;
 const f=p.frame,ground=[(s.x-val(c.x,0))*zoom+val(c.ox,0),(s.y-val(c.y,0))*zoom+val(c.oy,0)];
 const visualZ=p.bakedAirOnly?0:Math.max(0,val(s.z,0));
 return {rect:f.rect,target:[ground[0]-f.pivot[0]*size,ground[1]-f.pivot[1]*size-visualZ*zoom,f.rect[2]*size,f.rect[3]*size],
  ground,sortY:s.y,id:String(s.instanceId||s.id||a.id),pivot:f.pivot,scale:size,frame:f.index,kind:p.kind,
  drawEllipse:a.groundShadow?[ground[0],ground[1],17*zoom,6*zoom]:null};
}
function paint(ctx,p,img){
 if(!p||!img)return false;
 if(p.drawEllipse){ctx.save();ctx.fillStyle='rgba(35,25,48,.39)';ctx.beginPath();ctx.ellipse(...p.drawEllipse,0,0,Math.PI*2);ctx.fill();ctx.restore();}
 ctx.drawImage(img,...p.rect,...p.target);return true;
}
function sort(list){return list.filter(Boolean).slice().sort((a,b)=>a.sortY-b.sortY||a.id.localeCompare(b.id))}
function supports(a){return Object.fromEntries(Object.entries(a.sets).map(([k,m])=>[k,Object.fromEntries(Object.entries(m).map(([d,v])=>[d,v.frames.length]))]))}
return Object.freeze({dirs,defs,yawDir,fromVector,normalize,snapshotIntent,sample,inspect,plan,paint,sort,supports});
});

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

/* Glue for the offline Canvas game. Load purple-actors.js and purple-scene.js first.
   A true return from drawActor means handled; an intentionally hidden boss is also handled.
   A false return asks the game's own same-direction render path, with no automated substitution. */
(function(g,f){
const api=f(typeof module==='object'&&module.exports?require('./purple-actors.js'):g.PurpleBellActor,
  typeof module==='object'&&module.exports?require('./purple-scene.js'):g.PurpleBellScene);
if(typeof module==='object'&&module.exports)module.exports=api;else Object.assign(g,api);
})(globalThis,function(A,S){
'use strict';
const keyOf=(id)=>id==='npc'||id==='bell-npc'?'tone-deaf-bell':id;
const no=(reason)=>({kind:'legacy-required',reason});
const hidden=(reason)=>({kind:'hidden-by-visual-scope',reason});
const val=(x,d)=>Number.isFinite(x)?x:d;
function createPurpleBellActors(layouts,bundle,opts={}){
 const spec=S.build(layouts),data=Object.create(null),images=Object.create(null),
     missing=[],counts={draws:0,legacy:0,hidden:0},ImageFactory=opts.ImageFactory||globalThis.Image;
 for(const key of Object.keys(A.defs)){
   const row=bundle?.[key]||(key==='tone-deaf-bell'?bundle?.npc:null);
   const raw=row?.raw??row?.manifest??row;
   const uri=row?.dataURI??row?.inline??row?.image??row?.src??raw?.dataURI;
   if(!raw||!(typeof uri==='string'&&uri.startsWith('data:image/webp;base64,'))){missing.push(key);continue;}
   const actor=A.normalize(key,raw);
   data[key]=actor;
   if(ImageFactory){const im=new ImageFactory();im.src=uri;images[key]=im;}
 }
 function pick(actor,t,state){
   const key=keyOf(actor?.assetId||actor?.id),a=data[key],boss=key==='greatbell';
   if(!A.defs[key])return no('not-purple-rig-'+String(key));
   const surf=S.surface(state?.surface);
   if(surf===S.OUT)return hidden('rig-not-an-exterior-actor');
   if(!surf)return no('needs-world-surface');
   const tick=Number.isSafeInteger(state.simTick)?state.simTick:Number.isSafeInteger(state.tick)?state.tick:
       Number.isFinite(state?.t)?Math.round(state.t*spec.hz):Number.isFinite(t)?Math.round(t*spec.hz):null;
   if(!Number.isSafeInteger(tick)||tick<0)return no('needs-world-clock');
   if(boss){
      const vf=state.purpleVisual??state.visualFrame;
      // The host retains its own legacy native clip path; don't sample baked attacks if a scope isn't supplied.
      if(!vf||vf.tick!==tick||vf.surface!==S.IN)return no('boss-needs-current-visual-scope');
      const terminal=['defeat','dead'].includes(actor.action||actor.phase);
      const epoch=terminal&&(vf.terminalEpoch!==null)?vf.terminalEpoch:vf.boss?.epoch;
      if(!Number.isSafeInteger(epoch)||actor.epoch!==epoch||
         !S.inside([actor.x,actor.y],spec.zone,spec.bodyRadius,spec.bodyRadius*spec.yScale)){
        return hidden('expired-or-outside-boss-scope');
      }
   }
   if(!a)return no('missing-true-atlas-'+String(key));
   const vf=state.purpleVisual??state.visualFrame;
   const npcStory=key==='tone-deaf-bell'&&vf?.tick===tick&&Number.isFinite(vf.npcStoryP)&&opts.npcStoryFromHint!==false;
   const rawPhase=npcStory?'story':actor.action||actor.phase||'idle';
   const phase=A.snapshotIntent({phase:rawPhase,x:0,y:0,simTick:0}).phase;
   const q=npcStory?vf.npcStoryP:val(actor.actionProgress,val(actor.phaseProgress,null));
   const p=q===null?null:Math.min(1,Math.max(0,q));
   const duration=val(actor.phaseDurationTicks,p===null?0:spec.hz);
   const relative=val(actor.phaseElapsedTicks,Number.isSafeInteger(actor.phaseStartTick)?Math.max(0,tick-actor.phaseStartTick):
        ['idle','move'].includes(phase)?tick:(p===null?0:p*duration));
   let lastDirection=actor.lastDirection;
   if(key==='tone-deaf-bell'&&!lastDirection)lastDirection='S'; // only the documented NPC idle pose category
   // Enemy/world movement should supply a genuine direction, not silently default to an unrelated front attack.
   if(!A.dirs.includes(actor.direction)&&!A.dirs.includes(lastDirection)&&
      !(Number.isFinite(actor.dirX)&&Number.isFinite(actor.dirY)&&Math.hypot(actor.dirX,actor.dirY)>1e-6)){
      return no('needs-facing-vector-or-previous-direction');
   }
   const requestedDirection=A.dirs.includes(actor.direction)?actor.direction:A.fromVector(actor.dirX,actor.dirY,lastDirection);
   const front=key==='greatbell'&&opts.bossPresentation==='authored-front';
   const presentationDirection=front?'S':requestedDirection;
   // World bat z=4 is merely its display hover; the original rig already contains that local motion.
   // Only the named preset absorbs it. A future general airborne actor still falls back rather than double-shifting.
   const authoredHover=key==='bat'&&opts.batGroundedHover===true&&Math.abs(actor.z-4)<.01;
   const input={id:key,instanceId:actor.instanceId||actor.id,x:actor.x,y:actor.y,z:authoredHover?0:actor.z,
      direction:presentationDirection,dirX:actor.dirX,dirY:actor.dirY,lastDirection,
      phase,simTick:tick,fixedHz:spec.hz,phaseElapsedTicks:relative,phaseDurationTicks:duration};
   const selection=A.sample(a,input),plan=A.plan(a,selection,input);
   return {...selection,key,plan,input,requestedDirection,presentationDirection,
     poseContract:front?'fixed-front-rig-purposefully-not-aim':authoredHover?'baked-grounded-hover-no-duplicate-z':'world-facing'};

 }
 function weakBadge(ctx,actor){
   if(actor.weakOpen!==true||!S.inside([actor.weakX,actor.weakY],spec.zone))return;
   const x=actor.weakX,y=actor.weakY;
   ctx.save();
   // Small gold cut rather than a second large warning ring. The gameplay hitbox stays where it is.
   ctx.strokeStyle='#ffe3ab';ctx.lineWidth=2;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(x-5,y-2);ctx.lineTo(x-1,y-6);ctx.lineTo(x+1,y-2);ctx.lineTo(x+5,y-6);ctx.stroke();
   ctx.restore();
 }
 function drawActor(ctx,actor,t,state){
   const p=pick(actor,t,state),im=images[p.key],a=data[p.key];
   if(p.kind==='hidden-by-visual-scope'){counts.hidden++;return true;}
   if(!p.plan||!im?.complete||im.naturalWidth!==a?.atlas.width||im.naturalHeight!==a?.atlas.height){counts.legacy++;return false;}
   const draw=()=>{const ok=A.paint(ctx,p.plan,im);if(ok&&p.key==='greatbell'&&(state?.purpleVisual??state?.visualFrame)?.boss?.active)weakBadge(ctx,actor);return ok;};
   const ok=p.key==='greatbell'?S.withHallClip(ctx,spec,draw):draw();
   if(ok)counts.draws++;
   return ok;
 }
 return Object.freeze({pick,drawActor,missing:Object.freeze(missing),actors:Object.freeze(data),
   inspect:()=>({...counts,decoded:Object.keys(images).filter(k=>images[k].complete&&images[k].naturalWidth===data[k].atlas.width&&images[k].naturalHeight===data[k].atlas.height)})});
}
function createPurpleBellScene(layouts){
 const s=S.createState(layouts);
 return Object.freeze({spec:s.spec,update:s.update,read:s.read,
   portalPlan:e=>S.portalPlan(s.spec,e),
   paintAmbient:(c,f=s.read(),v)=>S.paintAmbient(c,s.spec,f,v),
   paintProps:(c,f=s.read(),v)=>S.paintProps(c,s.spec,f,v),
   getPropDepthSprites:(f=s.read(),v)=>S.propDraws(s.spec,f,v),
   paintCombat:(c,f=s.read(),v)=>S.paintCombat(c,s.spec,f,v),
   paintPortalWipe:(c,f,w,h)=>S.paintPortalWipe(c,f,w,h),
   withHallClip:(c,work)=>S.withHallClip(c,s.spec,work)});
}
return Object.freeze({createPurpleBellActors,createPurpleBellScene});
});
