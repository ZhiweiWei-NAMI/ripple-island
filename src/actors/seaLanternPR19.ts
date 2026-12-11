/** A017 only: keep the contributed source, 27 source joints, single authored skin, three original
 * materials and real sockets. This adapter maps existing game states; it never writes a Pawn,
 * event, projectile, hazard, save or camera. Each sample comes from the original local PR. */
import * as T from 'three';
import {createSeaLanternRig,type PlayClipOptions,type SeaLanternClipName} from '../islands/wind-lantern/actors/sea-lantern';
import {ACTOR_ADAPTER_ABI,type AuthoredActor} from './assetAdapter';
import type {GameState,Pawn} from '../game/contract';
const SRC='815410ac8b6ac11bd16f1721f4ac9997cdb57d5d',scale=1.64,baseLift=-.205;
const cap=(a:number)=>Math.max(0,Math.min(1,a)),ease=(a:number)=>{a=cap(a);return a*a*(3-2*a)},wrap=(t:number)=>Math.atan2(Math.sin(t),Math.cos(t));
type BonePose={p:T.Vector3;q:T.Quaternion;s:T.Vector3};
const makePose=(count:number):BonePose[]=>Array.from({length:count},()=>({p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3(1,1,1)}));
const captureInto=(list:readonly T.Bone[],out:BonePose[])=>{for(let i=0;i<list.length;i++){const b=list[i],o=out[i];o.p.copy(b.position);o.q.copy(b.quaternion);o.s.copy(b.scale);}};
const restoreFrom=(list:readonly T.Bone[],src:readonly BonePose[])=>{for(let i=0;i<list.length;i++){const b=list[i],o=src[i];b.position.copy(o.p);b.quaternion.copy(o.q);b.scale.copy(o.s);}};
const mix=(list:readonly T.Bone[],from:readonly BonePose[],to:readonly BonePose[],t:number)=>{for(let i=0;i<list.length;i++){list[i].position.lerpVectors(from[i].p,to[i].p,t);list[i].quaternion.slerpQuaternions(from[i].q,to[i].q,t);list[i].scale.lerpVectors(from[i].s,to[i].s,t)}};
const isHeroHitKind=(k:string)=>k==='hit'||k==='wind-contact'||k==='reflect-contact'||k==='ember-contact';
const quietTelegraph={telegraph:0} as const;
export const seaLanternPR19:AuthoredActor={schema:ACTOR_ADAPTER_ABI,look:'sea-lantern',rights:'Gemini contributor · Apache-2.0 · PR #19 A017 original procedural mesh/materials/animation',originalSource:'src/islands/wind-lantern/actors/sea-lantern/SeaLanternRig.ts @ '+SRC,create(id){
 const rig=createSeaLanternRig(),world=new T.Group(),bones=Object.values(rig.bones),chest=[rig.bones.spine_chest,rig.bones.neck_head],work=new T.Vector3();
 const pose0=makePose(bones.length),pose1=makePose(bones.length),chestStruck=makePose(chest.length),chestBack=chest.map(v=>pose0[bones.indexOf(v)]);
 const splayOpts:PlayClipOptions={applyVerticalArc:false,turnSign:1};
 world.name='moss.cast.'+id;rig.root.scale.setScalar(scale);rig.root.position.y=baseLift;world.add(rig.root);rig.skinnedMesh.name=world.name+'.folded-and-bound';
 rig.skinnedMesh.userData={...rig.skinnedMesh.userData,sourceRevision:SRC,sourceRole:'A017',author:'Gemini',triangles:rig.getBudgetStats().triangles,bones:rig.skeleton.bones.length};
 // The long strip beneath the bronze lamp is one original, rigidly skinned paper part.
 // Cache its own true local vertices once. Only the strip may fold sideways against the
 // floor; never move the lamp, collision centre, foot root or a made-up endpoint.
 const tassel=rig.bones.lantern_tassel,strip:T.Vector3[]=[],grey=new Set<string>(),g=rig.skinnedMesh.geometry,idx=g.index;
 world.updateMatrixWorld(true);rig.skeleton.update();const partTags=rig.skinnedMesh.userData.triPartTags as string[];
 for(let f=0;f<partTags.length;f++)if(partTags[f]==='part_lantern_wind_tassel'){for(let j=0;j<3;j++){const ii=idx?idx.getX(3*f+j):3*f+j;rig.skinnedMesh.getVertexPosition(ii,work);rig.skinnedMesh.localToWorld(work);tassel.worldToLocal(work);const k=work.toArray().map(v=>Math.round(v*100000)).join(',');if(!grey.has(k)){strip.push(work.clone());grey.add(k)}}}
 const restStrip=new T.Quaternion(),foldQ=new T.Quaternion(),hingeAxis=new T.Vector3(1,0,0);
 function foldStrip(floor:number){if(!strip.length)return 0;restStrip.copy(tassel.quaternion);const at=(q:number)=>{tassel.quaternion.copy(restStrip).multiply(foldQ.setFromAxisAngle(hingeAxis,q));tassel.updateWorldMatrix(true,false);const m=tassel.matrixWorld.elements;let low=Infinity;for(const p of strip)low=Math.min(low,m[1]*p.x+m[5]*p.y+m[9]*p.z+m[13]);return low};
   const goal=floor+.008;if(at(0)>=goal)return 0;let lo=0,hi=0;for(let i=1;i<=7;i++){hi=i*.2;if(at(hi)>=goal)break;lo=hi}
   if(hi===lo){lo=0;for(let i=1;i<=7;i++){hi=-i*.2;if(at(hi)>=goal)break;lo=hi}}
   if(hi===lo){at(0);return 0}for(let i=0;i<8;i++){const q=(lo+hi)*.5;if(at(q)>=goal)hi=q;else lo=q}at(hi);return hi}
 const mount=(name:string,par:T.Object3D)=>{const o=new T.Object3D();o.name=name;par.add(o);return o;};const pref='moss.foe.'+id+'.';mount(pref+'strike',rig.sockets.lanternFlame);mount(pref+'weak',rig.sockets.weakCore);mount(pref+'head',rig.sockets.headTop);mount(pref+'ground',world);mount('moss.warden.lamp.wick',rig.sockets.lanternFlame);mount('moss.warden.lamp.grip',rig.sockets.handR);
 const st={source:SRC,clip:'idle' as string,u:0,angle:0,scale,baseLift,realHitAt:-999,mode:'',tasselFold:0,signedSweepYaw:null as number|null};world.userData.motion=st;
 let epoch=-1,oldTick=-1,prevX=0,prevZ=0,prevYaw=0,travel=0,clock=0,lastHit=-1000,lastEvent=-1,turnAt=-1000,turnSign:1|-1=1,sweepExitOffset=0;
 const splay=(k:SeaLanternClipName,u:number,sign:1|-1)=>{splayOpts.applyVerticalArc=k==='defeat';splayOpts.turnSign=sign;rig.sampleClip(k,rig.getClipDurationSec(k)*cap(u),splayOpts);};
 const relativeLampYaw=()=>{rig.setFacingYaw(0);rig.root.updateWorldMatrix(true,true);rig.sockets.lanternFlame.getWorldPosition(work);return Math.atan2(work.x-world.position.x,work.z-world.position.z)};
 return{world,update(s:GameState,a:Pawn){
  if(epoch!==s.epoch||oldTick<0){epoch=s.epoch;oldTick=s.tick-1;clock=travel=0;prevX=a.x;prevZ=a.z;prevYaw=a.yaw;lastHit=turnAt=-1000;lastEvent=-1;sweepExitOffset=0}
  if(s.tick===oldTick)return;const dt=Math.max(0,s.tick-oldTick)/60;oldTick=s.tick;
  const moving=Math.hypot(a.x-prevX,a.z-prevZ),dy=wrap(a.yaw-prevYaw);travel+=moving;clock+=dt;
  if(Math.abs(dy)>.23&&a.phase==='walk'){turnAt=s.tick;turnSign=dy<0?-1:1}
  prevX=a.x;prevZ=a.z;prevYaw=a.yaw;world.position.set(a.x,a.y,a.z);
  for(let ei=0;ei<s.events.length;ei++){const e=s.events[ei];if(e.epoch===epoch&&e.id>lastEvent){if(e.source==='hero'&&e.target==='boss'&&e.targetId===id&&isHeroHitKind(e.kind))lastHit=e.tick;lastEvent=e.id}}
  const ph=a.phase,c=s.cue,t=a.phaseT,D=Math.max(1,a.phaseDuration),part=cap(t/D),m=c?.kind??s.bossMove,slam=m==='slam',sign:1|-1=a.variant?1:-1,age=s.tick-lastHit;
  let clip:SeaLanternClipName='idle',u=0,yaw=a.yaw,arc:number|null=null,chamber=false,info=ph as string;
  if(ph==='dead'){clip='defeat';u=part}
  else if(ph==='hurt'){clip='guardBreak';u=part}
  else if(ph==='windup'){clip=slam?'chargeSurge':'charge';u=part;yaw=a.attackYaw;chamber=!slam&&sign<0&&part>.38}
  else if(ph==='active'&&slam){clip='attackSurge';const land=c?.activeFirst??18,accent=rig.spec.clips.attackSurge.slamImpactAt;u=t<=land?accent*cap(t/land):accent+(.365-accent)*ease((t-land)/Math.max(1,D-land));yaw=a.attackYaw}
  else if(ph==='active'){clip='attack';const l=c?.activeFirst??4,h=c?.activeLast??12,k=cap((t-l)/Math.max(1,h-l)),end=rig.spec.clips.attack.slashApexEnd;
   u=sign<0?end+(1-end)*k:t<=h?end*k:end+(1-end)*cap((t-h)/Math.max(1,D-h));arc=a.attackYaw+sign*(2*k-1)*(c?.halfAngle??1.03);yaw=a.attackYaw}
  else if(ph==='recover'){/* Source 'recover' begins with a forced-open broken chest. A normal missed swing must not flash a fake weak phase. */clip=slam?'attackSurge':'attack';u=slam?.365+.635*ease(part):1;yaw=a.yaw+sweepExitOffset*(1-ease(t/12))}
  else if(ph==='walk'){clip=s.tick-turnAt<7?'turn':'move';u=clip==='turn'?cap((s.tick-turnAt)/7):(travel/1.2)%1}
  else{clip='idle';u=(clock/rig.getClipDurationSec(clip))%1}
  splay(clip,u,sign);
  if(chamber){/* Normal sweep is a right-handed backstroke: prepare its existing cocked pose before the active window; never mirror a left lantern into existence. */
   captureInto(bones,pose0);splay('attack',rig.spec.clips.attack.slashApexEnd,sign);captureInto(bones,pose1);mix(bones,pose0,pose1,ease((part-.38)/.62))}
  if(ph==='windup'&&!slam){const l=relativeLampYaw(),start=a.attackYaw-sign*(c?.halfAngle??1.03);yaw=a.attackYaw+wrap(start-l-a.attackYaw)*ease(part);sweepExitOffset=0}
  if(arc!==null){yaw=arc-relativeLampYaw();sweepExitOffset=wrap(yaw-a.attackYaw)}
  else if(ph==='windup'&&slam)sweepExitOffset=0;
  if(age>=0&&age<13&&ph!=='dead'&&ph!=='hurt'){const h=ease(age<3?(age+.8)/3:(13-age)/10);
   // A real ordinary J need not cancel the announced attack. Preserve the actual aiming arm & root; let the two original coat/hood joints take its own authored hit pose.
   if(ph==='windup'||ph==='active'){captureInto(bones,pose0);splay('hit',cap(age/13),sign);captureInto(chest,chestStruck);restoreFrom(bones,pose0);mix(chest,chestBack,chestStruck,.48*h);if(arc!==null)yaw=arc-relativeLampYaw()}
   else{captureInto(bones,pose0);splay('hit',cap(age/13),sign);captureInto(bones,pose1);mix(bones,pose0,pose1,h)}info+=' + ordinary hit';}
  // Braking a real surge through the original shoulder/elbow, with no hit-point chasing.
  // The free outside sleeve was originally above the sword height at take-off. The bracing
  // hand is drawn in during the last half of the telegraphed coil, then released by the
  // real ascent. This is the same pose even when the player never swings.
  if(slam&&(ph==='windup'||ph==='active'||ph==='recover')){
   const land=c?.activeFirst??18, wind=ph==='windup'?ease((part-.28)/.72):ph==='active'&&t<9?1-ease(t/9):0;
   if(wind>0){
    rig.bones.body_hover.position.y-=.115/scale*wind;rig.bones.body_hover.position.z+=.17/scale*wind;
    rig.bones.body_hover.rotation.y+=.119*wind;rig.bones.spine_chest.rotation.y+=.231*wind;
    rig.bones.shoulder_r.rotation.x+=1.1*wind;rig.bones.forearm_r.rotation.x+=.55*wind;
   }
   // Original contact key .32 is the true landing. Don't race to the upright final key in
   // eight ticks: carry the actual sleeve & shoulder momentum through the spent recovery.
   const landSettle=ph==='active'&&t>land?.65*ease((t-land)/Math.max(1,D-land)):ph==='recover'?(t<7?.65+.35*ease(t/7):1-ease((t-7)/34)):0;
   if(landSettle>0){rig.bones.body_hover.rotation.x+=.12*landSettle;rig.bones.body_hover.rotation.y-=.15*landSettle;rig.bones.spine_chest.rotation.y-=.40*landSettle;rig.bones.shoulder_r.rotation.y-=.35*landSettle;}
  }
  // Defeat is a real local collapse, not a flight arc. Hand it back to the source clip
  // and fade out the living-stance ground offset so its original lamp/costume can rest
  // on the same physical floor. No live move, hit-window, reward or world root changes.
  if(ph==='dead'){const sunk=1-Math.pow(1-part,2.5);rig.bones.body_hover.position.y-=baseLift/scale*sunk}
  rig.setFacingYaw(yaw);rig.setSurfaceFeedback(quietTelegraph);world.updateMatrixWorld(true);st.tasselFold=slam&&a.grounded&&(ph==='active'||ph==='recover')?foldStrip(a.y):0;
  st.clip=clip;st.u=u;st.angle=yaw;st.realHitAt=lastHit;st.mode=info;st.signedSweepYaw=arc;
 },setHitWhite(weight:number){rig.setHitFlash(weight);},dispose(){world.remove(rig.root);rig.dispose()}}
}};
