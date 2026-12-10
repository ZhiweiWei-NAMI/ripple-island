/** GP03 renderer: no hit tests or invented wave. The game's planted origin, facing,
 * lateral weak point, and phase determine the articulation of the stored native rig. */
import * as T from 'three';
import type {GameState,Pawn} from '../game/contract';
import type {PaperRig} from './PaperRig';
import {chain} from './pose.ts';
const sat=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>(n=sat(n),n*n*(3-2*n));
const v=(n:T.Object3D)=>n.getWorldPosition(new T.Vector3());
const Y=new T.Vector3(0,1,0),coreCenter=new T.Vector3(0,-.005,-.030); // bounding center of the existing 100 triangular amber faces, relative to core.weak pivot
const sides=['L','R'] as const;
export class HangingBell{
 readonly strap=new T.Mesh(new T.CylinderGeometry(.018,.022,1,4),new T.MeshStandardMaterial({color:0x654c46,roughness:.97,flatShading:true}));
 private soleHull:T.Vector3[][]=[[],[]];
 private old:{b:T.Bone,p:T.Vector3,q:T.Quaternion}[];private applied=false;private epoch=-1;private phrase=-1;private feet=[new T.Vector3(),new T.Vector3()];
 // Guard return is distinct from the known, body-open recovery. It never reads health,
 // weapon input, the player position or a future attack outcome.
 private readonly crownPin=new T.Vector3(0,1.17,-.182);private readonly crownAxis=new T.Vector3(1,0,0);
 private naturalEnd=-10000;private naturalId=-1;private returnId=-1;private looseTick=-10000;private seenHit=-1;
 constructor(private r:PaperRig){this.old=['body','shell.hinge','frame','chime.bracket','core.weak','anchor.weak','head','tassel.L','tassel.R',...sides.flatMap(k=>['leg.'+k+'.0','foot.'+k+'.0'])].map(n=>({b:r.b[n],p:new T.Vector3(),q:new T.Quaternion()}));
  // The exported 'anchor.sole' lies INSIDE each faceted shoe. Keep the real finite sole
  // hull, in local bone coordinates, to close ground contact without making the feet sink.
  const geom=r.skin.geometry,verts=geom.attributes.position,idx=geom.attributes.skinIndex;
  for(const [i,k]of sides.entries()){const n='foot.'+k+'.0',id=r.index[n],inv=r.skin.skeleton.boneInverses[id],seen=new Set<string>();
   for(let j=0;j<verts.count;j++)if(idx.getX(j)===id){const ppt=new T.Vector3().fromBufferAttribute(verts,j).applyMatrix4(inv),sig=ppt.toArray().join('/');if(!seen.has(sig)){seen.add(sig);this.soleHull[i].push(ppt)}}}
  this.strap.name='moss.bell.real-clapper-strap';this.strap.visible=false;this.strap.castShadow=true;this.r.world.add(this.strap)}
 rewind(){if(!this.applied)return;for(const f of this.old){f.b.position.copy(f.p);f.b.quaternion.copy(f.q)}this.applied=false}
 dispose(){this.r.world.remove(this.strap);this.strap.geometry.dispose();this.strap.material.dispose()}
 apply(s:GameState,a:Pawn){
  const r=this.r,m=s.bell,enabled='bell'in s&&a===s.boss&&s.journey?.encounter==='boss'&&s.journey.island==='purple-bell'&&a.phase!=='dead';
  this.strap.visible=enabled;if(!enabled){this.phrase=-1;return}
  if(this.epoch!==s.epoch){this.phrase=-1;this.epoch=s.epoch;this.naturalEnd=-10000;this.naturalId=this.returnId=this.seenHit=-1;this.looseTick=-10000}
  for(const f of this.old){f.p.copy(f.b.position);f.q.copy(f.b.quaternion)}this.applied=true;
  r.world.updateMatrixWorld(true);
  const satQ=(n:string,x:number,y:number,z:number,alpha:number)=>r.b[n].quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ')),sat(alpha));
  if(m){const age=m.age,unit=age/Math.max(1,m.duration),wind=m.phase==='windup',wave=m.phase==='wave',open=m.phase==='open',stun=m.phase==='stunned',
    // The rim stays clear of the rear amber tongue while its front rings. Only its body is
    // fully vulnerable after the wave; a raised neutral pose is not a new damage event.
    raise=wind?ease((age+1)/(m.duration-9)):wave?1-ease(age/4):0,
    ring=wave?Math.sin(Math.min(age,24)*.92)*Math.exp(-age*.14):0,
    sag=open||stun?(1-ease((unit-.68)/.32))*(stun?1.16:1):0,side=m.side;
   if(this.phrase!==m.strikeId){this.phrase=m.strikeId;for(const[i,k]of sides.entries()){this.feet[i].copy(v(r.b['anchor.sole.'+k+'.0']));this.feet[i].y=a.y+.027}}
   // The split foot contacts remain those of the actual body. Only ~7cm of mass transfer; the
   // committed mechanism cannot imitate a jump, backstep, or a second boss origin.
   const root=r.b.body;root.position.set(0,.55+.045*raise-.109*sag-.028*Math.abs(ring),-.043*raise+.04*sag);
   satQ('body',-.06*raise+.12*sag,side*(.09*raise-.07*sag),side*(.055*raise+.15*sag),.88);
   // A framed instrument with an opening through it, not a solid box hopping on the floor.
   satQ('frame',-.045+.085*sag,side*(.36+.045*raise),side*(.033*raise+.105*sag),.94);
   satQ('chime.bracket',.045*ring-.055*raise,0,side*(.03+.05*sag),.89);
   r.b['shell.hinge'].position.set(0,.12+.045+.192*raise+.045*sag,-.14);
   satQ('shell.hinge',.33+.67*raise-.17*ring+.19*sag,side*(.09+.28*raise+.15*sag),side*(.13+.18*raise+.49*sag),.97);
   satQ('head',.075*raise+.20*sag,side*(.12*raise-.095*sag),side*.10*sag,.71);
   for(const[i,k]of sides.entries()){const g=i?1:-1;satQ('tassel.'+k,.16*raise+g*.31*ring-.19*sag,side*.05,side*(.19*raise+g*.20*ring+.18*sag),.84)}
   r.world.updateMatrixWorld(true);
   for(const [i,k]of sides.entries()){const leg='leg.'+k+'.0',kn='foot.'+k+'.0',end='anchor.sole.'+k+'.0';const pole=new T.Vector3((i?1:-1)*.65,.04,.41).applyQuaternion(r.world.quaternion);const target=this.feet[i].clone(),height=a.y+.008;
    for(let j=0;j<5;j++){chain(r,leg,kn,end,target,pole);const el=r.b[kn].matrixWorld.elements;let low=Infinity;
     for(const pt of this.soleHull[i])low=Math.min(low,el[1]*pt.x+el[5]*pt.y+el[9]*pt.z+el[13]);
     const need=height-low;if(Math.abs(need)<.0007)break;target.y+=Math.max(-.098,Math.min(.098,need*.93));}}

  }else this.phrase=-1;
  this.guardReturn(s,a,m);
  // Retain, do not duplicate, the original amber core. At neutral it hangs under the rear
  // crossbar; once a phrase is committed, its center is exactly the authority's weak point.
  const target=m?new T.Vector3(m.clapper.x,m.clapper.y,m.clapper.z):r.world.localToWorld(new T.Vector3(0,.79,-.70)),
    core=r.b['core.weak'],offset=coreCenter.clone().multiply(core.getWorldScale(new T.Vector3())).applyQuaternion(core.getWorldQuaternion(new T.Quaternion()));
  core.position.copy(core.parent!.worldToLocal(target.clone().sub(offset)));r.b['anchor.weak'].position.copy(coreCenter);core.updateWorldMatrix(true,true);
  const upper=r.world.worldToLocal(v(r.b['chime.bracket'])),tip=r.world.worldToLocal(target.clone().add(new T.Vector3(0,.115,0))),axis=upper.clone().sub(tip);
  this.strap.position.copy(upper).add(tip).multiplyScalar(.5);this.strap.scale.y=axis.length();this.strap.quaternion.setFromUnitVectors(Y,axis.normalize());
 }
 // An ordinary recovery ends before the next phrase really rejects a frontal cut. Capture
 // that observed clock; never infer closure from the preceding open phase / a future result.
 // The skirt swings about the real paper crown, with no added mesh or displaced actor.
 private guardReturn(s:GameState,a:Pawn,m:GameState['bell']){
  const shell=this.r.b['shell.hinge'],pin=this.crownPin,axis=this.crownAxis;
  // These are the two actual top vertices of the native skirt, +-5.3cm on a
  // common X bearing. Keep BOTH pinned; never slide the whole dome towards a mark.
  const swing=(angle:number)=>{
   const before=pin.clone().multiply(shell.scale).applyQuaternion(shell.quaternion);
   shell.quaternion.multiply(new T.Quaternion().setFromAxisAngle(axis,angle));
   const after=pin.clone().multiply(shell.scale).applyQuaternion(shell.quaternion);
   shell.position.add(before.sub(after));shell.updateWorldMatrix(true,true);
  };
  if(m?.phase==='open'){this.naturalEnd=s.tick-m.age+m.duration;this.naturalId=m.strikeId;this.returnId=-1}
  if(m?.phase==='stunned'){this.naturalEnd=-10000;this.naturalId=this.returnId=-1;this.looseTick=-10000}
  const since=s.tick-this.naturalEnd;
  if(!m&&since>=0&&since<30){
   if(a.phase==='idle'&&a.speed<.15){
    // Keep the front visually loose while still damageable. The foot/root never move.
    const easeBack=ease((since-3)/16)*(1-ease((since-21)/9));swing(-.173*easeBack);
   }else if(a.speed>.3){this.naturalEnd=-10000}
  }
  if(m?.phase==='windup'&&this.returnId!==m.strikeId&&m.strikeId!==this.naturalId){
   const gap=s.tick-m.age-this.naturalEnd;
   if(gap>=0&&gap<30)this.returnId=m.strikeId;
  }
  const renewed=m?.phase==='windup'&&m.strikeId===this.returnId,seat=renewed?(1-ease((m.age-1)/20)):0;
  if(renewed&&m.age<21){
   // The narrower crown stays in the original wood. Only the flared lower lip
   // advances. A fixed 15-degree stop; no scaling, cosmetic target or displaced head.
   swing(-.262*(m.age===0?.69:seat));
  }
  // Separate *actual* unbraced blade load from a stopped J and from an empty sword.
  // contact accepts the previous phase on age0. The next active step is already hard.
  if((!m&&since>=0&&since<30)||renewed){
   const protectedStart=renewed?s.tick-m.age:Infinity;
   for(let i=s.events.length-1;i>=0;i--){const e=s.events[i];if(s.tick-e.tick>14||e.id<=this.seenHit)break;
    if(e.kind!=='hit'||e.epoch!==s.epoch||e.source!=='hero'||e.target!=='boss'||e.targetId!==a.id||e.tick<this.naturalEnd||e.tick>protectedStart||e.y<a.y+.99||e.y>a.y+1.21)continue;
    const frontal=(e.x-a.x)*Math.sin(a.yaw)+(e.z-a.z)*Math.cos(a.yaw);if(frontal<.5)continue;
    const blade=s.events.some(k=>k.epoch===e.epoch&&k.kind==='swing'&&k.source==='hero'&&e.tick-k.tick>=6&&e.tick-k.tick<=11);if(!blade)continue;
    this.seenHit=e.id;this.looseTick=e.tick;break;
   }
  }
  const load=s.tick-this.looseTick;
  if(load>0&&load<16&&((!m&&since>=0&&since<30)||renewed)){
   // The loose roof yields up/back for the visible cut, then re-seats. The actual
   // contacting frame remains the registered sword/rim; no new hit, flinch or stun.
   const lift=load<=4?ease(load/4):1-ease((load-4)/12);
   swing(.42*lift);
  }
 }
}
