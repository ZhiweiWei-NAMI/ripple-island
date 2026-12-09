/* Moon Shell production seam. Bundle with moon-actors.js and moon-tide.js, in that order.
   This file is a visual bridge only. It neither installs itself into a release nor patches World's clock. */
(function(G){
'use strict';
function atlasEntry(bundle,k){return bundle[k]||bundle[k==='dozy-frog'?'frog':k]}
const keyOf=id=>id==='frog'?'dozy-frog':id;
G.createMoonShellActors=(layout,bundle)=>{
 const db=Object.create(null),pics=Object.create(null),missing=[],checks={draws:0,legacy:0};
 const A=G.MoonActor;
 if(!A)throw Error('MoonActor not loaded');
 for(const key of Object.keys(A.defs)){
  const row=atlasEntry(bundle||{},key)||atlasEntry(G.RIPPLE_MOON_FROG_BUNDLE||{},key);
  if(!row){missing.push(key);continue}
  const d=row.raw??row,g=row.dataURI??row.inline??d.dataURI;
  if(typeof g!=='string'||!g.startsWith('data:image/webp;base64,')){missing.push(key);continue}
  const a=A.normalize(key,d);
  db[key]=a;
  const im=new Image();im.src=g;pics[key]=im;
 }
 function pick(actor,t,state){
   const key=keyOf(actor?.id),a=db[key];
   if(!a)return {kind:'legacy-required',reason:'this-module-has-no-'+key};
   const time=Number.isFinite(state?.t)?state.t:t;
   const hz=layout.world.fixedHz;
   if(!Number.isFinite(time)||!(hz>0))return {kind:'legacy-required',reason:'world-clock-unavailable'};
   const tick=Number.isFinite(state?.simTick)?state.simTick:Math.round(time*hz);
   const pr=Number.isFinite(actor.actionProgress)?actor.actionProgress:actor.phaseProgress;
   const pp=Number.isFinite(pr)?Math.min(1,Math.max(0,pr)):null;
   const phase=actor.action||actor.phase||'idle';
   const sample={id:key,x:actor.x,y:actor.y,z:actor.z,direction:actor.direction,dirX:actor.dirX,dirY:actor.dirY,
     lastDirection:key==='dozy-frog'?'S':actor.lastDirection,
     simTick:tick,fixedHz:hz,phase,
     phaseElapsedTicks:actor.phaseElapsedTicks??(['idle','stand','move','walk'].includes(phase)?tick:pp===null?0:pp*hz),
     phaseDurationTicks:actor.phaseDurationTicks??(pp===null?0:hz)};
   // Actions gracefully return false without an existing, true-angle sequence. A direction hold
   // is acceptable for idle only, never silently used as a walk/attack cycle.
   const p=A.sample(a,sample);
   return {key,selection:p,plan:A.plan(a,p,sample),sample,kind:p.kind,reason:p.reason};
 }
 function drawActor(ctx,actor,t,state){
   const p=pick(actor,t,state);
   const im=pics[p.key];
   if(!p.plan||!im?.complete||im.naturalWidth!==db[p.key]?.atlas.width){checks.legacy++;return false;}
   const ok=A.paint(ctx,p.plan,im);if(ok)checks.draws++;
   return ok;
 }
 return Object.freeze({drawActor,pick,missing:Object.freeze(missing),
   inspect:()=>({draws:checks.draws,legacy:checks.legacy,decoded:Object.entries(pics).filter(([,im])=>im.complete&&im.naturalWidth).map(([k])=>k)})});
};
G.createMoonShellTideVisual=(layout)=>{
 const x=G.MoonTide.createCompositor(layout);
 return Object.freeze({paintBase:(ctx,view,t,state)=>x.paintBase(ctx,view,{...(state||{}),t:state?.t??t}),
  paintCombat:(ctx,view,t,state)=>x.paintCombat(ctx,{...(state||{}),t:state?.t??t}),sample:s=>x.sample(s)});
};
})(globalThis);
