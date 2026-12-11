import {MapleSugarTracks} from "../fx/MapleSugarTracks";
import {NightWatchCrab} from './NightWatchCrab';
import {bellPerformance} from "../game/bell-parcel.ts";
import {paintHatMirror} from './hat-mirror';
import {FoeHitWhite} from './FoeHitWhite';
import {skiffCatch} from '../scene/skiffCatch';
import {MapleFootLeaves} from '../fx/MapleFootLeaves';
import {SprintDust} from "../fx/SprintDust";
import { publishSpeakerScreen } from "../presentation/npc-sight";
import {displayFieldCast,isFixedFieldCast} from './fieldContactCast';
import './localVisualPacks';
import {getActorVisualChoice,fieldVisualFactory} from './visualChoices';
import React,{useMemo,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {SceneProps,Pawn} from '../game/contract';
import {groundHeight} from '../islands/world';import {StallKeepers} from './stallKeepers';
import {makeCourier} from './courier';import {makeWarden} from './warden';import {CourierPose,WardenPose} from './pose';
import {actorCatalog} from './creatures';import {CourierEquipment} from './wearables';import {defineActor,verifyActor,verifyHero,type ActorAdapter} from './assetAdapter';import {approvedCast,approvedHero} from './approvedOverrides';
const cast=Object.freeze({...actorCatalog,...Object.fromEntries(approvedCast.map(entry=>[entry.look,defineActor(entry)]))});
function contactShade(name:string){
 const g=new T.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);const m=new T.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,uniforms:{uOpacity:{value:.22}},
 vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 v; uniform float uOpacity; void main(){vec2 k=(v-.5)*2.;float d=dot(k,k);float a=(1.-smoothstep(.08,1.,d))*uOpacity;if(a<.004)discard;gl_FragColor=vec4(.105,.118,.088,a);}'});
 const mesh=new T.Mesh(g,m);mesh.name=name;mesh.renderOrder=1;return mesh;
}
const restMotion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
type Slot={borrowEpoch:number,actor:ActorAdapter,look:string,visual:string|null,shade:ReturnType<typeof contactShade>};
const freeShade=(m:ReturnType<typeof contactShade>)=>{m.geometry.dispose();m.material.dispose()};
export function MossActors({runtime}:SceneProps){
 const kit=useMemo(()=>{const root=new T.Group();root.name='moss.articulated-cast';let courier:CourierPose|undefined;const hero:ActorAdapter=approvedHero?verifyHero(approvedHero):(()=>{const rig=makeCourier(),pose=new CourierPose(rig);courier=pose;return{world:rig.world,update:(s:Parameters<CourierPose['update']>[0])=>pose.update(s),dispose:()=>rig.dispose()}})(),trial=makeWarden(),B=new WardenPose(trial);
  const hs=contactShade('moss.hero.contact'),bs=contactShade('moss.warden.contact'),slots=new Map<string,Slot>(),regular:Pawn[]=[],used=new Set<string>();const vendors=new StallKeepers(hero.world.getObjectByName('moss.hero.palm.L')??hero.world.getObjectByName('moss.hero.travel.helm.L')),dust=new SprintDust(),mapleLeaves=new MapleFootLeaves(),sugarTracks=new MapleSugarTracks(),sugarHeels=[new T.Vector3(),new T.Vector3()] as const,sugarFeet=["moss.hero.heel.L","moss.hero.heel.R"].map(n=>hero.world.getObjectByName(n)),nightWatch=new NightWatchCrab();root.add(hs,hero.world,vendors.group,nightWatch.group,dust.mesh,mapleLeaves.mesh,sugarTracks.mesh);return{root,hero,courier,dust,mapleLeaves,sugarTracks,sugarHeels,sugarFeet,vendors,nightWatch,gear:new CourierEquipment(hero),trial,B,hs,bs,slots,regular,used,foeWhite:new FoeHitWhite()}},[]);
 useEffect(()=>()=>{kit.dust.dispose();kit.mapleLeaves.dispose();kit.sugarTracks.dispose();kit.vendors.dispose();kit.nightWatch.dispose();kit.gear.dispose();kit.hero.dispose();kit.trial.dispose();freeShade(kit.hs);freeShade(kit.bs);for(const i of kit.slots.values()){i.actor.dispose();freeShade(i.shade)}kit.slots.clear()},[kit]);
 useEffect(()=>{
  if(!kit.foeWhite.usesWall)return;
  const drop=()=>kit.foeWhite.discard(runtime.state),visibility=()=>{if(document.hidden)drop();};
  window.addEventListener('blur',drop);
  document.addEventListener('visibilitychange',visibility);
  return()=>{window.removeEventListener('blur',drop);document.removeEventListener('visibilitychange',visibility);};
 },[kit,runtime]);
 useFrame(({camera,scene,size,gl})=>{const s=runtime.state,h=s.hero;
  const bell=!!bellPerformance(s),vendors=()=>{kit.vendors.update(s);publishSpeakerScreen(s,kit.vendors.speakerAnchor(),camera,scene,size,kit.vendors.workEnvelope());};
  if(!bell)vendors();
  kit.nightWatch.update(s,restMotion?.matches===true);
  const landing=skiffCatch(s);
  if(landing){const visualHero={...h,y:landing.y};kit.hero.update({...s,hero:visualHero},visualHero);}else kit.hero.update(s,h);
  if(bell)vendors(); // Let the accepted parcel meet the left palm in the same rendered pose.
  const footfalls=kit.courier?.sprintFootfalls??null;kit.dust.sync(s,footfalls);kit.mapleLeaves.sync(s,footfalls);const [sugarL,sugarR]=kit.sugarFeet;if(sugarL&&sugarR&&s.journey?.island==="red-maple"&&s.journey.flags.includes("sugar:red-maple")){sugarL.getWorldPosition(kit.sugarHeels[0]);sugarR.getWorldPosition(kit.sugarHeels[1]);kit.sugarTracks.sync(s,kit.sugarHeels);}else kit.sugarTracks.sync(s,null);if(s.journey)kit.gear.update(s.journey.equipment);kit.gear.action(s);
  paintHatMirror(gl,kit.hero.world,kit.gear);
  const helm=h.locomotion==='helm',glide=h.locomotion==='glide';kit.hs.visible=!glide;
  const ySupport=helm||h.grounded?h.y:s.journey?.region==='land'?groundHeight(s.journey.island,h):0;kit.hs.position.set(h.x,ySupport+.011,h.z);const gap=Math.max(0,(landing?.y??h.y)-ySupport);
  kit.hs.scale.set(.64+gap*.08,1,.34+gap*.08);kit.hs.material.uniforms.uOpacity.value=.24/(1+gap*.73);
  kit.foeWhite.observe(s,kit.foeWhite.usesWall?{nowMs:performance.now(),visibleLive:s.playing&&!s.paused&&!document.hidden}:undefined);
  const regular=kit.regular,used=kit.used,b=s.boss;
  regular.length=0;used.clear();
  // The reference-study Lamplighter is its own rig, not the formal story king.
  // It is attached only when a deliberately unlabelled trial pawn exists; cached lamp searches cannot hit an invisible decoy.
  if(b&&!b.look){if(!kit.trial.world.parent)kit.root.add(kit.trial.world,kit.bs);kit.B.update(s);kit.trial.hitWhite.value=kit.foeWhite.weight(b.id??'primary',s.tick);kit.bs.position.set(b.x,.014,b.z);kit.bs.scale.set(1.54+b.y*.12,1,.78+b.y*.12);kit.bs.material.uniforms.uOpacity.value=.27/(1+Math.max(0,b.y)*.63)}
  else{if(kit.trial.world.parent){kit.root.remove(kit.trial.world,kit.bs);kit.trial.world.visible=false}if(b)regular.push(b)}
  if(s.adds)for(let ai=0;ai<s.adds.length;ai++)regular.push(s.adds[ai]);
  for(let ri=0;ri<regular.length;ri++){const p=regular[ri],id=p.id||p.look||'unnamed-foe',look=p.look&&cast[p.look]?p.look:'moss-king';if(used.has(id))continue;used.add(id);
   const eligible=look!=='sea-lantern'||(p===s.boss&&id==='sea-lantern'&&s.journey?.island==='wind-lantern'&&s.journey.encounter==='boss');const visual=eligible?getActorVisualChoice(runtime,look):null;const borrowed=isFixedFieldCast(s,p),be=borrowed?s.epoch:-1;let o=kit.slots.get(id);if(o&&(o.look!==look||o.visual!==visual||o.borrowEpoch!==be)){kit.root.remove(o.actor.world,o.shade);o.actor.dispose();freeShade(o.shade);kit.slots.delete(id);o=undefined}
   if(!o){let actor=borrowed?displayFieldCast(s,p):verifyActor((eligible?fieldVisualFactory(runtime,look,cast[look]):cast[look]).create(id),id);if(visual){actor.world.userData.visualChoice=visual;const sm=actor.world.getObjectByName('moss.cast.'+id+'.folded-and-bound');if(sm)sm.userData.visualChoice=visual;}if(look!==p.look)actor.world.userData.surrogateFor=p.look||id;
    const shade=contactShade('moss.foe.'+id+'.contact');o={actor,shade,look,visual,borrowEpoch:be};kit.slots.set(id,o);kit.root.add(actor.world,shade)}
   o.actor.update(s,p);o.actor.setHitWhite?.(kit.foeWhite.weight(p.id??(p===b?'primary':id),s.tick));const soft=look.startsWith('maple-')?.85:(look==='moss-king'||look==='crab-king'||look==='great-bell'||look==='sea-lantern')?1.42:.68;const floor=s.journey?.region==='land'?groundHeight(s.journey.island,p):0,gap=Math.max(0,p.y-floor);o.shade.position.set(p.x,floor+.014,p.z);o.shade.scale.set(soft+gap*.11,1,soft*.59+gap*.09);o.shade.material.uniforms.uOpacity.value=.24/(1+gap*.7);
  }
  for(const [id,o] of kit.slots){if(!used.has(id)){kit.root.remove(o.actor.world,o.shade);o.actor.dispose();freeShade(o.shade);kit.slots.delete(id)}}
 },-20);
 return <primitive object={kit.root}/>;
}
export default MossActors;
