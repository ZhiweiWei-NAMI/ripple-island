/* Candidate M2 only: a pure visual adapter. Never import this from the M1 build. */
(function expose(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.RippleActorAnimation=api;
})(typeof globalThis==='object'?globalThis:this,function(){
  'use strict';
  const DIR=Object.freeze(['S','SE','E','NE','N','NW','W','SW']);
  const ASSET=Object.freeze({
    hero:{height:61,schema:'hero',review:['turn','arena'],live:{}},
    ake:{height:45,schema:'ake',review:['stitch'],live:{idle:{clip:'idle',loop:true}}},
    'moss-hopper':{height:47,schema:'moss',review:[],live:{
      tell:{clip:'attack',slice:[0,4]},leap:{clip:'hop',slice:[3,8]},hit:{clip:'hit',slice:[0,5]}}},
    'moss-roller':{height:43,schema:'moss',review:[],live:{
      tell:{clip:'attack',slice:[0,4]},roll:{clip:'roll',slice:[3,7]},hit:{clip:'hit',slice:[0,5]}}},
    'moss-king':{height:112,schema:'moss',review:['combat-reference'],live:{
      tell:{clip:'attack',slice:[0,4]},hit:{clip:'hit',slice:[0,5]}}},
  });
  const ar=(x,n)=>Array.isArray(x)&&x.length===n&&x.every(Number.isFinite);
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const mod=(x,n)=>((x%n)+n)%n;
  
  const normalizedYaw=yaw=>mod(yaw,360);
  const yawDirection=yaw=>Number.isFinite(yaw)?DIR[mod(Math.floor((normalizedYaw(yaw)+22.5)/45),8)]:null;
  const directionOf=(x,y,last='S')=>(Number.isFinite(x)&&Number.isFinite(y)&&Math.hypot(x,y)>.00001)
    ?yawDirection(Math.atan2(x,y)*180/Math.PI):(DIR.includes(last)?last:null);
  const exactDirection=(f)=>f.direction||f.view||null;
  const angleOf=(f)=>Number.isFinite(f.yawDeg)?f.yawDeg:Number.isFinite(f.hipsYawDeg)?f.hipsYawDeg:null;
  const die=(s)=>{throw Error(s)};
  function normalize(id,raw,style={}){
    const def=ASSET[id]||die('unknown actor '+id);
    const expected=def.schema==='hero'?'ripple.hero-atlas.v1':'ripple.actor-atlas.v1';
    if(!raw||raw.schema!==expected||!raw.atlases||!Array.isArray(raw.directions))die(id+' wrong schema');
    if((def.schema==='moss'&&raw.actor!==id)||(id==='hero'&&raw.rig!=='tide-courier')||
       (id==='ake'&&raw.rig!=='ake-hermit-mender'))die(id+' wrong actor record');
    const step=+raw.frameMs;
    if(!Number.isFinite(step)||step<=0)die(id+' absent sampler interval');
    const atlas=Object.create(null);
    for(const [key,value] of Object.entries(raw.atlases)){
      if(!Number.isInteger(value.width)||!Number.isInteger(value.height)||value.width<=0||value.height<=0)die(id+'/'+key+' bad atlas dimensions');
      atlas[key]=Object.freeze({id:key,file:value.file,width:value.width,height:value.height,bytes:value.bytes,sha256:value.sha256});
    }
    function frame(f,i,key){
      const t=f.tMs===undefined?i*step:f.tMs;
      const r=f.rect,p=f.pivot,a=atlas[f.atlas],g=f.anchors?.ground;
      if(!a||!ar(r,4)||!ar(p,2)||!ar(g,2)||!r.every(Number.isInteger)||!Number.isFinite(t)||
         r[0]<0||r[1]<0||r[2]<1||r[3]<1||r[0]+r[2]>a.width||r[1]+r[3]>a.height||
         Math.hypot(g[0]-p[0],g[1]-p[1])>.02)die(id+'/'+key+'/'+i+' invalid rect or pivot');
      // For an airborne cropped sprite the pivot may lie outside the opaque pixels or even its rect.
      const idx=f.frame??f.index??i;
      if(!Number.isInteger(idx)||idx<0)die(id+'/'+key+'/'+i+' not an integer frame');
      const rm=ar(f.rootMotion,3)?[...f.rootMotion]:[0,0,0];
      const refFoot=ar(f.motion?.referenceFootPx,2)?[...f.motion.referenceFootPx]:null;
      const yaw=angleOf(f);
      return Object.freeze({index:idx,tMs:t,atlas:f.atlas,rect:Object.freeze([...r]),pivot:Object.freeze([...p]),
        anchors:Object.freeze(Object.fromEntries(Object.entries(f.anchors||{}).filter(([,v])=>ar(v,2)).map(([k,v])=>[k,Object.freeze([...v])]))),
        direction:exactDirection(f),yaw,guideDirection:Number.isFinite(yaw)?yawDirection(yaw):null,
        label:f.pose||f.motion?.phase||'',reviewMotion:Object.freeze(rm),reviewFoot:refFoot&&Object.freeze(refFoot),
        bakedLift:def.schema==='moss'?Math.abs(rm[2]):0,occluded:f.occludedInSource===true});
    }
    const directions=Object.create(null);
    for(const [i,row] of raw.directions.entries()){
      const f=frame(row,i,'directions');
      if(!DIR.includes(f.direction)||directions[f.direction])die(id+' duplicate/unknown facing');
      if(f.guideDirection&&f.guideDirection!==f.direction)die(id+' facing label disagrees with authored yaw');
      directions[f.direction]=f;
    }
    if(!Object.keys(directions).length)die(id+' no baked facings');
    const clips=Object.create(null);
    function add(key,seq,duration){
      if(!Array.isArray(seq)||!seq.length)return;
      const fs=seq.map((f,i)=>frame(f,i,key));
      if(fs[0].tMs!==0||fs.some((f,i)=>i&&(f.tMs<=fs[i-1].tMs||f.index<=fs[i-1].index)))die(id+'/'+key+' clip timing not ascending from zero');
      const length=duration??fs.at(-1).tMs+step;
      if(!Number.isFinite(length)||length<=fs.at(-1).tMs)die(id+'/'+key+' invalid duration');
      const views=[...new Set(fs.map(f=>f.guideDirection))].filter(Boolean);
      clips[key]=Object.freeze({name:key,durationMs:length,frames:Object.freeze(fs),views:Object.freeze(views),reviewOnly:def.review.includes(key)});
    }
    if(def.schema==='hero'){
      add('turn',raw.turn,raw.cycleMs);
      add('arena',raw.arena,raw.cycleMs);
    }else if(def.schema==='ake'){
      add('stitch',raw.stitch);
      add('idle',raw.idle);
    }else {
      for(const [k,x] of Object.entries(raw.clips||{}))add(k,x.frames,x.durationMs);
    }
    const base=directions.S||Object.values(directions)[0];
    const spriteHeight=Number.isFinite(style.height)&&style.height>0?style.height:def.height;
    const scale=spriteHeight/base.rect[3];
    return Object.freeze({id,assetSchema:raw.schema,kind:def.schema,stepMs:step,atlas:Object.freeze(atlas),directions:Object.freeze(directions),
      clips:Object.freeze(clips),live:def.live,scale,spriteHeight});
  }
  function exactReviewFrame(asset,clip,index){
    const c=asset?.clips[clip],f=c?.frames[index];
    if(!Number.isInteger(index)||!f)return {status:'missing-frame',clip};
    return {status:'review',frame:f,clip,visualZ:0,reviewOnly:true,progress:c.frames.length>1?index/(c.frames.length-1):0,
      reason:f.occluded?'occluded-in-reference':'exact-index-not-a-fidelity-verdict'};
  }
  function phaseIntent(snapshot){
    if(!snapshot||!Number.isFinite(snapshot.simTick)||!Number.isFinite(snapshot.x)||!Number.isFinite(snapshot.y))return null;
    const tick=+snapshot.simTick;
    const elapsed=Number.isFinite(snapshot.phaseElapsedTicks)?snapshot.phaseElapsedTicks
      :Number.isFinite(snapshot.phaseStartTick)?tick-snapshot.phaseStartTick:0;
    const dur=Number.isFinite(snapshot.phaseDurationTicks)&&snapshot.phaseDurationTicks>0?snapshot.phaseDurationTicks:null;
    const hz=Number.isFinite(snapshot.fixedHz)&&snapshot.fixedHz>0?snapshot.fixedHz:60;
    const direction=DIR.includes(snapshot.direction)?snapshot.direction:directionOf(snapshot.dirX,snapshot.dirY,snapshot.lastDirection||'S');
    return {tick,x:snapshot.x,y:snapshot.y,z:Math.max(0,Number.isFinite(snapshot.z)?snapshot.z:0),
      direction,phase:snapshot.phase||'idle',elapsed:Math.max(0,elapsed),dur,hz,
      ms:Math.max(0,elapsed)*1000/hz,frac:dur?clamp(elapsed/dur,0,1):null,
      // round ties by id only after comparing feet, so hover art never changes sorting.
      orderKey:String(snapshot.id??'')};
  }
  function facing(asset,int,reason){
    const f=asset.directions[int.direction];
    if(!f)return {status:'legacy-required',reason:'missing-baked-facing',requested:int.direction,visualZ:int.z};
    return {status:reason?'facing-only':'facing',frame:f,clip:'directions',reason:reason||'authored-facing',requested:int.direction,
      visualZ:int.z,reviewOnly:false,phase:int.phase};
  }
  const lowerFrame=(frames,t)=>{
    let a=0,b=frames.length-1;
    while(a<b){const mid=(a+b+1)>>1;if(frames[mid].tMs>t)b=mid-1;else a=mid}
    return frames[a];
  };
  function select(asset,snapshot,opts={}){
    const it=phaseIntent(snapshot);
    if(!it)return {status:'legacy-required',reason:'missing-simulation-snapshot'};
    const plan=asset.live[it.phase];
    const idle=it.phase==='idle'||it.phase==='stand';
    if(!plan){
      if(idle)return facing(asset,it);
      if(opts.allowFacingFallback===true)return facing(asset,it,'no-authored-'+it.phase+'-in-requested-view');
      return {status:'legacy-required',reason:'no-authored-'+it.phase+'-in-requested-view',requested:it.direction,visualZ:it.z,phase:it.phase};
    }
    const clip=asset.clips[plan.clip];
    const seq=plan.slice?clip?.frames.slice(...plan.slice):clip?.frames;
    const fallback=(reason)=>idle||opts.allowFacingFallback===true?facing(asset,it,reason)
      :{status:'legacy-required',reason,requested:it.direction,visualZ:it.z,phase:it.phase};
    if(!seq?.length||clip.reviewOnly)return fallback('clip-unavailable');
    // A single-view clip is never mislabeled as a true directional clip. Its closest authored
    // yaw bin must match the request for every selected frame; otherwise leave legacy animation in use.
    if(!it.direction||seq.some(f=>f.guideDirection!==it.direction))return fallback('no-clipped-motion-in-'+String(it.direction));
    const left=seq[0].tMs, right=seq.at(-1).tMs+asset.stepMs;
    let t;
    if(plan.loop)t=left+mod(it.ms,right-left);
    else if(it.frac!==null)t=left+Math.min((right-left)*it.frac,right-left-.0001);
    else return fallback('needs-phase-duration-from-sim');
    const frame=lowerFrame(seq,t);
    // Need a separate ground-level sprite for engine-lift application, and a positive z from
    // the simulation must never be stacked with a pose that already includes local rendered lift.
    if(opts.altitudeMode!=='art-only'&&(frame.bakedLift>0.0001||it.z>0))return fallback('clip-bakes-height-use-engine-lift');
    return {status:'motion',frame,clip:plan.clip,requested:it.direction,reason:'simulation-clock',phase:it.phase,
      reviewOnly:false,visualZ:opts.altitudeMode==='art-only'?0:it.z};
  }
  function drawPlan(asset,pick,snapshot,camera={}){
    if(!pick?.frame||!snapshot||!ar([snapshot.x,snapshot.y],2))return null;
    const zoom=camera.zoom??1,scale=(camera.actorScale??1)*zoom*asset.scale;
    if(!Number.isFinite(scale)||scale<=0)return null;
    const cx=camera.x??0,cy=camera.y??0;
    const ox=camera.ox??0,oy=camera.oy??0;
    const ground=[(snapshot.x-cx)*zoom+ox,(snapshot.y-cy)*zoom+oy];
    if(!ar(ground,2))return null;
    const f=pick.frame,left=ground[0]-f.pivot[0]*scale, top=ground[1]-f.pivot[1]*scale-(pick.visualZ||0)*zoom;
    return {atlas:f.atlas,rect:f.rect,imageRect:[left,top,f.rect[2]*scale,f.rect[3]*scale],
      ground,pivot:f.pivot,scale,sortY:snapshot.y,
      orderKey:String(snapshot.id??asset.id),slot:pick.status,frame:f.index};
  }
  function paint(ctx,plan,images){
    const im=plan&&images?.[plan.atlas];
    if(!im)return false;
    ctx.drawImage(im,...plan.rect,...plan.imageRect);
    return true;
  }
  function sortDrawPlans(list){return list.filter(Boolean).map((p,i)=>({p,i})).sort((a,b)=>
    a.p.sortY-b.p.sortY || (a.p.orderKey<b.p.orderKey?-1:a.p.orderKey>b.p.orderKey?1:0) || a.i-b.i).map(x=>x.p)}
  function reviewPlacement(asset,pick,first){
    const f=pick?.frame,zero=first?.frame;
    if(pick?.status!=='review'||!f)return [0,0];
    if(asset.kind==='hero'&&f.reviewFoot&&zero?.reviewFoot) return [f.reviewFoot[0]-zero.reviewFoot[0],f.reviewFoot[1]-zero.reviewFoot[1]];
    if(asset.kind==='moss')return f.reviewMotion.slice(0,2);
    return [0,0];
  }
  return Object.freeze({DIR,ASSET,yawDirection,directionOf,normalize,select,phaseIntent,exactReviewFrame,drawPlan,paint,sortDrawPlans,reviewPlacement});
});
