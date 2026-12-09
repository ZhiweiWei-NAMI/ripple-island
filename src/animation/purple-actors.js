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
