'use strict';
/* Load the actual physics source read-only. Walk it via tick inputs; no VM scene assignments or release changes. */
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),sha=require('node:crypto').createHash;
const base=path.resolve(__dirname,'../../..'),world=path.resolve(process.argv[2]||base+'/../ripple-m2-purple-world-work'),
  plans=path.resolve(process.argv[3]||base+'/../ripple-island-planning-work/src/world/plans');
const load=(p)=>JSON.parse(fs.readFileSync(p,'utf8'));
const digest=(p)=>sha('sha256').update(fs.readFileSync(p)).digest('hex');
const {createPurpleBellScene:Scene,createPurpleBellActors:Actors}=require(base+'/src/animation/purple-runtime-bridge.js');
const S=require(base+'/src/animation/purple-scene.js');
const pathFor=k=>path.join(plans,'purple-bell-'+k+'.design.json');
const L={outside:load(pathFor('outside')),interior:load(pathFor('interior'))};
for(const k of ['outside','interior']){
 const sibling=path.join(world,'src/world/purple-bell-'+k+'.design.json');
 if(fs.existsSync(sibling))assert.equal(digest(sibling),digest(pathFor(k)));
}
const paths=[world+'/src/world/purple-geometry.js',world+'/src/game/purple-mechanics.js',world+'/src/world/purple-rules.json'];require(paths[0]);
const spawn=require(paths[1]),Q=load(paths[2]),Y=L.outside.world.yScale;
const out=base+'/qa/animation/purple';
const lab=fs.readFileSync(out+'/purple-bell-animation-lab.html','utf8');
const cfg=JSON.parse(lab.match(/id="labConfig" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const assets=Actors(L,cfg.bundle,{batGroundedHover:true,bossPresentation:'authored-front'});
const data={verdict:'PASS',scope:'Read-only gameplay source, 60 Hz movement and interact input. Not browser, not final playtest.',sources:Object.fromEntries(paths.map(p=>[path.basename(p),digest(p)]))};
const dist=(s,g)=>Math.hypot(s.x-g[0],(s.y-g[1])/Y);
function lens(active){return {x:active.x-101,y:active.y-81,zoom:active.surface==='outside'?1.14:1.27,ox:439,oy:237};}
function create(save){
 const m=spawn(L,Q,{saved:save}),v=Scene(L);let s=m.stage(),vis=v.update(s),journal=[];
 function step(input={},fault=null){
   const prev=s;m.step(input);s=m.stage();
   const actual=m.drainEvents();
   const events=actual.map(e=>e.type==='portal-crossed'?{...e,fromView:lens(prev),toFoot:e.footEnd,toZoom:lens(s).zoom}:e);
   const fx=s.effects.filter(e=>e.scope==='boss'&&!e.cancel&&Number.isFinite(e.x)&&Number.isFinite(e.y)&&Number.isFinite(e.r))
     .map(e=>s.simTick<e.live?{scope:'greatbell',epoch:e.epoch,kind:'telegraph',startTick:e.born,endTick:e.live,x:e.x,y:e.y,radius:e.r}:
                            {scope:'greatbell',epoch:e.epoch,kind:e.kind==='ring'?'ring':'dust',startTick:e.live,endTick:e.end,x:e.x,y:e.y,radius:e.r});
   const feed={...s,encounter:{...s.encounter,fx}};
   const original=JSON.stringify(s);
   vis=v.update(fault?fault(feed):feed,events);
   assert.equal(JSON.stringify(s),original,'visual mutates gameplay snapshot');
   for(const e of actual)journal.push({e,frame:vis,state:s});
   return {s,vis};
 }
 function drive(g,stop=null){
    for(let i=0;i<520;i++){
      if(stop?.(s)||dist(s,g)<=2)return;
      const x=g[0]-s.x,y=(g[1]-s.y)/Y,d=Math.hypot(x,y);
      step({x:x/d*Math.min(1,d/6),y:y/d*Math.min(1,d/6)});
    }
    assert.fail('input route stuck '+JSON.stringify({p:[s.x,s.y],g,surface:s.surface,scope:s.encounter}));
 }
 return {m,v,step,drive,journal,state:()=>s,visual:()=>vis};
}
const save=(surface,x,y,flags={})=>({schema:Q.save.schema,surface,x,y,flags,dirX:0,dirY:-1});
const idle=(g,n)=>{for(let i=0;i<n;i++)g.step();};
{
 const g=create(save('outside',1068,338));const start=g.state().stats.attacks;
 for(let i=0;i<38&&g.state().surface==='outside';i++)g.step({y:-1});
 assert.equal(g.state().surface,'interior');
 for(let i=0;i<38&&g.state().surface==='interior';i++)g.step({y:1});
 assert.equal(g.state().surface,'outside');
 const transfers=g.journal.filter(x=>x.e.type==='portal-crossed');assert.equal(transfers.length,2);
 let error=0;
 for(const [,j] of transfers.entries()){
   assert(j.frame.portal);assert.deepEqual(j.frame.portal.facing,j.e.facing);
   assert.deepEqual(j.frame.portal.targetFoot,j.e.footEnd);
   const foot=S.project([j.state.x,j.state.y],j.frame.portal.recommended);
   assert.deepEqual(foot,j.frame.portal.targetScreen);
   error=Math.max(error,j.frame.portal.residualPx);
 }
 assert.equal(g.state().stats.attacks,start);
 data.door={genuineInputCrossings:transfers.length,interiorThenExterior:true,noAttacks:true,retainedSign:transfers.map(i=>i.e.facing[1]),maxFootScreenPx:error};
}
{
 const g=create(save('interior',407,365));
 const use=(k)=>{g.drive(L.interior.pins[k].xy);idle(g,10);g.step({act:true});};
 use('secret-wall');assert.equal(g.visual().wallOpen,false);assert.equal(g.visual().wallPulse,null);
 assert(g.journal.some(x=>x.e.type==='paper-wall-cold'));
 use('npc');const st=g.state(),npc=st.actors.find(a=>a.id==='tone-deaf-bell'),want=assets.pick(npc,st.t,{...st,purpleVisual:g.visual()});
 assert.equal(g.visual().npcStoryP,0);assert.equal(want.sourcePhase,'story');assert.equal(want.kind,'motion');
 for(const k of Q.bells.order)use(k);
 assert(g.state().bells.solved);assert(!g.visual().wallOpen);assert.equal(g.visual().wallPulse,null);
 const three=g.journal.filter(x=>x.e.type==='chime-struck');
 assert.equal(three.length,3);for(const j of three)assert.deepEqual(j.frame.newTones,[{chime:j.e.chime,tick:j.e.tick,frequencyHz:j.e.frequencyHz}]);
 use('secret-wall');assert.equal(g.visual().wallOpen,true);assert.equal(g.visual().wallPulse,0);
 idle(g,26);assert.equal(g.visual().wallPulse,null);
 const h=create(g.m.serialize());assert.equal(h.visual().wallOpen,true);assert.equal(h.visual().wallPulse,null);
 data.bellsWall={pitchesInActualOrder:three.map(j=>j.e.frequencyHz),npcStoryPoseFrame:want.frame.sourceBlenderFrame,closedUntilActualUse:true,
    reloadNoEffects:true,validatedEvents:g.journal.filter(j=>j.e.type==='paper-wall-changed').length};
}
{
 const g=create(save('interior',1245,465));
 g.drive([1312,465]);assert(g.state().encounter.active);const orig=g.state().encounter.epoch;
 let old,phaseSamples=[];
 for(let i=0;i<300&&!old;i++){
   g.step();
   const r=g.state(),b=r.actors.find(a=>a.id==='greatbell');
   if(b){
     const p=assets.pick(b,r.t,{...r,purpleVisual:g.visual()});
     if(p.kind==='motion'&&phaseSamples.every(o=>o.phase!==b.phase))phaseSamples.push({phase:b.phase,requestedDirection:p.requestedDirection,sourceDirection:p.presentationDirection,atTick:r.simTick});
   }
   if(g.visual().fx.length)old={...g.visual().fx[0],epoch:orig,startTick:r.encounter.enteredTick+2,endTick:r.simTick+300};
 }
 assert(old);assert(phaseSamples.some(x=>x.phase==='telegraph'));
 for(let i=0;i<76&&g.state().encounter.active;i++)g.step({x:-1});
 assert(!g.state().encounter.active);assert.equal(g.visual().fx.length,0);assert.equal(g.visual().retiredEpoch,orig);
 const oldActor=g.state().actors.find(a=>a.id==='greatbell');assert(!oldActor);
 g.drive([1312,465]);assert(g.state().encounter.epoch>orig);const newEpoch=g.state().encounter.epoch;
 const fresh=g.step({},s=>({...s,encounter:{...s.encounter,fx:[{scope:'greatbell',...old}]}}));
 assert.equal(fresh.vis.boss.epoch,newEpoch);assert.equal(fresh.vis.fx.length,0);
 data.fight={liveActorPhases:phaseSamples,firstEpoch:orig,nextEpoch:newEpoch,attackUnloadsOnExit:true,staleEffectDeliberatelyFedOnReentry:1,staleAccepted:0,
  note:'World retains its own combat paint/damage. This test adapts a copy solely for the visual overlay proof.'};
}
const dst=out+'/actual-world-source-bridge.json';fs.writeFileSync(dst,JSON.stringify(data,null,2)+'\n');console.log(JSON.stringify(data,null,2));
