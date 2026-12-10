/** Optional reversible import of PR #1, head afa5f6a2a03962c9a8e76f904b03c46fcae3c7e7.
 * Keep the contributor's actual 15 joints, vertices, folds, shaders, rest transforms and
 * sampled clips. Collapse rigid children to two skinned material groups; no dummy skin,
 * duplicate visibility, generated substitute art, collider, damage or independent motion. */
import * as T from 'three';import {MossHopperRig,type MossHopperClipName} from '../islands/morning-moss/actors/moss-hopper';
import {ACTOR_ADAPTER_ABI,type AuthoredActor} from './assetAdapter';import type {GameState,Pawn} from '../game/contract';
const key='afa5f6a2a03962c9a8e76f904b03c46fcae3c7e7';
function bindParts(r:MossHopperRig,world:T.Group,id:string){
 const bones=Object.values(r.bones);for(const b of r.spec.bones){const o=r.bones[b.name];o.position.fromArray(b.position);o.rotation.set(0,0,0);o.scale.set(1,1,1)}r.root.updateMatrixWorld(true);
 type TriVertex={p:T.Vector3;n:T.Vector3;c:T.Vector3;b:number};const raw:[TriVertex[],TriVertex[]]=[[],[]],parts:T.Mesh[]=[];
 r.root.traverse(o=>{if((o as T.Mesh).isMesh)parts.push(o as T.Mesh)});
 for(const mesh of parts){const g=mesh.geometry,pos=g.attributes.position,nor=g.attributes.normal,color=g.attributes.color,ord=g.index,mat=Array.isArray(mesh.material)?mesh.material:[mesh.material],groups=Array.isArray(mesh.material)&&g.groups.length?g.groups:[{start:0,count:ord?ord.count:pos.count,materialIndex:0}];
  let owner:T.Object3D|null=mesh.parent;while(owner&&!bones.includes(owner as T.Bone))owner=owner.parent;const bi=bones.indexOf(owner as T.Bone);if(bi<0)throw Error('Unbound contributor mesh: '+mesh.name);
  const normalMat=new T.Matrix3().getNormalMatrix(mesh.matrixWorld),flip=mesh.matrixWorld.determinant()<0;
  for(const group of groups){const material=mat[group.materialIndex??0];if(material!==r.surfaceMaterial&&material!==r.cutEdgeMaterial)throw Error('Unexpected PR material');const arr=raw[material===r.cutEdgeMaterial?1:0];
   for(let i=group.start;i<group.start+group.count;i+=3)for(const k of(flip?[0,2,1]:[0,1,2])){const j=ord?ord.getX(i+k):i+k;arr.push({p:new T.Vector3().fromBufferAttribute(pos,j).applyMatrix4(mesh.matrixWorld),n:new T.Vector3().fromBufferAttribute(nor,j).applyMatrix3(normalMat).normalize(),c:color?new T.Vector3().fromBufferAttribute(color,j):new T.Vector3(1,1,1),b:bi})}}
  // Native clearance probes still read the original rig & matrices, not fake bottom proxies.
  mesh.visible=false;
 }
 const g=new T.BufferGeometry(),pos=[],normal=[],color=[],idx=[],w=[];let start=0;for(const[mi,batch]of raw.entries()){g.addGroup(start,batch.length,mi);start+=batch.length;for(const v of batch){pos.push(v.p.x,v.p.y,v.p.z);normal.push(v.n.x,v.n.y,v.n.z);color.push(v.c.x,v.c.y,v.c.z);idx.push(v.b,0,0,0);w.push(1,0,0,0)}}
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(idx,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(w,4));
 g.computeBoundingBox();g.computeBoundingSphere();const h=g.boundingBox!.max.y-g.boundingBox!.min.y,skeleton=new T.Skeleton(bones),skin=new T.SkinnedMesh(g,[r.surfaceMaterial,r.cutEdgeMaterial]);skin.name='moss.cast.'+id+'.folded-and-bound';skin.frustumCulled=false;skin.castShadow=skin.receiveShadow=true;world.add(skin);skin.bind(skeleton);world.scale.setScalar((2.691+.001)*.42/h);
 skin.userData={source:key,originalRigidPartCount:parts.length,actualBones:bones.length,triangles:start/3,authoredBindHeight:h,fitHeight:2.692*.42,asset:'Gemini PR #1 real source'};return {geometry:g,skeleton,skin};
}
export const hopperPR1:AuthoredActor={schema:ACTOR_ADAPTER_ABI,look:'moss-hopper',originalSource:'src/islands/morning-moss/actors/moss-hopper/MossHopperRig.ts @ '+key,rights:'Apache-2.0 per PR1 native contributor manifest',create(id){const world=new T.Group();world.name='moss.cast.'+id;const rig=new MossHopperRig();world.add(rig.root);const packed=bindParts(rig,world,id);
 const anchor=(name:string,parent:T.Object3D)=>{const a=new T.Object3D();a.name='moss.foe.'+id+'.'+name;parent.add(a)};anchor('strike',rig.sockets.chestHit);anchor('weak',rig.sockets.centerMass);anchor('head',rig.sockets.headTop);
 let oldT=-1,ep=-1,lastX=0,lastZ=0,lastYaw=0,distance=0,clock=0,oldPhase='',ev=-1,impact=-1000,turnAt=-1000,sign:1|-1=1;
 return{world,update(s:GameState,a:Pawn){const reset=ep!==s.epoch||oldT<0;if(reset){ep=s.epoch;lastX=a.x;lastZ=a.z;lastYaw=a.yaw;distance=0;clock=0;ev=-1;impact=turnAt=-1000;oldPhase=''}if(s.tick===oldT&&!reset)return;const dt=reset?0:Math.max(0,s.tick-oldT)/60,dx=a.x-lastX,dz=a.z-lastZ,dy=Math.atan2(Math.sin(a.yaw-lastYaw),Math.cos(a.yaw-lastYaw));oldT=s.tick;lastX=a.x;lastZ=a.z;lastYaw=a.yaw;world.position.set(a.x,a.y,a.z);rig.setFacingYaw(a.yaw);if(Math.abs(dy)>.60&&a.phase==='walk'&&s.tick-turnAt>9){turnAt=s.tick;sign=dy<0?-1:1}
  for(const e of s.events)if(e.epoch===ep&&e.id>ev){if(e.targetId===id&&((e.source==='hero'&&['hit','interrupt','wind-contact','ember-contact','reflect-contact'].includes(e.kind))||String(e.kind)==='foe-collision'))impact=e.tick;ev=e.id}
  const phase=a.phase;let clip:MossHopperClipName=phase==='windup'?'charge':phase==='active'?'attack':phase==='recover'?'recover':phase==='hurt'?'hit':phase==='dead'?'defeat':phase==='walk'?'move':'idle';if(s.tick-impact<9&&phase!=='dead')clip='hit';else if(clip==='move'&&s.tick-turnAt<8)clip='turn';
  distance+=Math.hypot(dx,dz);clock+=dt;const duration=rig.getClipDurationSec(clip),u=Math.max(0,Math.min(1,a.phaseT/Math.max(1,a.phaseDuration))),tm=clip==='move'?(distance/.75*duration)%duration:clip==='idle'?clock%duration:clip==='turn'?Math.min(1,(s.tick-turnAt)/8)*duration:clip==='hit'&&s.tick-impact<9&&phase!=='hurt'?(s.tick-impact)/8*duration:u*duration;
  const proceduralGroundedGait=clip==='move'&&a.grounded;rig.sampleClip(clip,tm,{applyVerticalArc:proceduralGroundedGait,turnSign:sign});rig.setSurfaceFeedback({telegraph:0});world.userData.motion={phase,clip,t:tm,worldY:a.y,applyVerticalArc:proceduralGroundedGait,source:key};oldPhase=phase;
 },setHitWhite(weight:number){rig.setSurfaceFeedback({hitFlash:weight});},dispose(){world.remove(packed.skin,rig.root);packed.geometry.dispose();packed.skeleton.dispose();rig.dispose()}}}};
