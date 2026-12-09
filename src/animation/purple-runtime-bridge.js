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
