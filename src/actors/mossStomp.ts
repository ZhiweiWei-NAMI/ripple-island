/** MOSS-LOAD-01. Existing Morning Moss King only. A two-footed load, push and catch;
 * the simulation owns the world transform, landing, damage, interrupt and escape. */
import * as T from 'three';
import {RULE,type Pawn,type GameState} from '../game/contract.ts';
import type {PaperRig} from './PaperRig';
import {chain,forceQ} from './pose.ts';
const sides=['L','R'] as const,cl=(x:number)=>Math.min(1,Math.max(0,x)),sm=(x:number)=>(x=cl(x),x*x*(3-2*x));
const asV=(a:readonly number[])=>new T.Vector3(a[0],a[1],a[2]),V=()=>new T.Vector3(),Q=()=>new T.Quaternion();
const Euler=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'));
function curve(t:number,keys:readonly(readonly[number,number])[]){for(let i=1;i<keys.length;i++)if(t<=keys[i][0]){const [t0,a]=keys[i-1],[t1,b]=keys[i];return a+(b-a)*sm((t-t0)/(t1-t0))}return keys[keys.length-1][1]}
type Saved={name:string,b:T.Bone,p:T.Vector3,q:T.Quaternion,k:T.Vector3,rest:T.Vector3};
type Local={pos:T.Vector3,rot:T.Quaternion,sc:T.Vector3};
type Toe={side:'L'|'R',verts:T.Vector3[]};
export class MossStomp{
 private prev:Saved[]=[];private saved=false;private readonly toes:Toe[]=[];
 private epoch=-1;private landed=-9999;private hitTick=-1;
 private tissue:{i:number,b:T.Bone,p:T.Vector3,q:T.Quaternion,k:T.Vector3}[]=[];
 constructor(private r:PaperRig){
  const names=['lift.CENTER','body.CENTER','squash.MASS','face.CROWN','crown.PROP','mantle.FRONT','mantle.BACK','mantle.L','mantle.R','sprout.A','sprout.B',...sides.flatMap(k=>['shoulder.','forearm.','palm.','thigh.','shin.','foot.'].map(s=>s+k))];
  for(const name of names){const b=r.b[name];this.prev.push({name,b,p:V(),q:Q(),k:V(),rest:b.position.clone()})}
  for(const x of this.prev)if(!/^thigh|^shin|^foot|^lift/.test(x.name))this.tissue.push({i:r.index[x.name],b:x.b,p:V(),q:Q(),k:V().set(1,1,1)});
  const g=r.skin.geometry,idx=g.getAttribute('skinIndex'),w=g.getAttribute('skinWeight'),pos=g.getAttribute('position');
  // Use the original facets of the broad boots rather than an authoring mount floating inside.
  for(const side of sides){const n='foot.'+side,ix=r.index[n],at=asV(r.station[n]),verts:T.Vector3[]=[];
   for(let i=0;i<pos.count;i++)if(idx.getX(i)===ix&&w.getX(i)>.99999){const v=V().fromBufferAttribute(pos as T.BufferAttribute,i).sub(at);if(!verts.some(q=>q.distanceToSquared(v)<1e-12))verts.push(v)}
   this.toes.push({side,verts})}
 }
 rewind(){if(!this.saved)return;for(const x of this.prev){x.b.position.copy(x.p);x.b.quaternion.copy(x.q);x.b.scale.copy(x.k)}this.saved=false}
 // The base sampler already has the real source hit clip and the exact weights selected
 // for THIS received damage event. Retain its local transform difference on the loaded
 // torso and arms, instead of erasing it with the stomp pose or staging a second blow.
 captureHit(now:number,base:Local[],incoming:Local[],wp:number,wr:number,ws:number){
  this.hitTick=now;for(const h of this.tissue){const from=base[h.i],to=incoming[h.i];h.p.copy(to.pos).sub(from.pos).multiplyScalar(wp);h.q.copy(from.rot).slerp(to.rot,wr).premultiply(from.rot.clone().invert());h.k.copy(from.sc).lerp(to.sc,ws).divide(from.sc)}
 }
 apply(s:GameState,a:Pawn,hit:number,sideHit:number){
  if(s.epoch!==this.epoch){this.epoch=s.epoch;this.landed=-9999}
  const ph=a.phase,t=a.phaseT,wind=ph==='windup',air=ph==='active',rel=ph==='recover';
  if(s.boss!==a||a.id!=='moss-king'||s.journey?.encounter!=='boss'||s.bossMove!=='slam'||!(wind||air||rel)){this.landed=-9999;return}
  if(wind)this.landed=-9999;
  if(!wind){for(let i=s.events.length-1;i>=0;i--){const e=s.events[i];if(e.tick<s.tick-48)break;if(e.kind==='slam'&&e.source==='boss'&&(!e.sourceId||e.sourceId===a.id)&&e.tick>=s.tick-(t+(rel?RULE.slamActive:0))){this.landed=Math.max(this.landed,e.tick);break}}}
  const landAge=s.tick-this.landed,impact=this.landed>=0&&a.grounded&&landAge>=0&&landAge<=38,
   weight=wind?sm(t/10):air?1:sm((a.phaseDuration-t)/14);
  if(weight<=.000001)return;
  // During entry/exit, blend the soles in world space: interpolating three bent local
  // hinges separately otherwise shortcuts the ankle beneath the floor on the last few frames.
  const supportBlend=weight<1&&a.grounded;const transforms=()=>this.toes.map(({side,verts})=>{
   const b=this.r.b['foot.'+side],p=b.getWorldPosition(V()),q=b.getWorldQuaternion(Q()),k=b.getWorldScale(V()),v=V();let y=Infinity;
   for(const t of verts)y=Math.min(y,v.copy(t).multiply(k).applyQuaternion(q).y+p.y);return {p,q,y}});
  const beforeFeet=supportBlend?transforms():null;
  for(const x of this.prev){x.p.copy(x.b.position);x.q.copy(x.b.quaternion);x.k.copy(x.b.scale)}this.saved=true;
  // All profiles are expressed relative to source armature, and read the actual physics phase.
  // Flight never adds altitude to the model. On landing both boots arrive before the canopy
  // compresses, just as on a sprung paper toy; no second artificial hit during recovery.
  // The legs release the stored crouch into the last grounded push. Holding the torso low
  // through takeoff put an ordinary legal high slash above the actual front belly.
  const load=wind?curve(t/a.phaseDuration,[[0,.00],[.24,.12],[.65,.77],[.82,1],[.90,.72],[.975,.09],[1,0]]):0,
    tuck=air&&!a.grounded?curve(t,[[0,0],[3,.28],[7,1],[10,.90],[15,.12],[17,0]]):0,
    catchW=impact?curve(landAge,[[0,.65],[2,1],[5,.88],[12,.42],[21,.09],[31,0]]):0,
    pre=air&&!impact?curve(t,[[0,0],[11,0],[16,1],[18,1],[22,0]]):0,
    follow=impact?curve(landAge,[[0,.22],[3,.99],[6,.77],[11,.25],[17,-.12],[26,0]]):0;
  const r=this.r,body=r.b['body.CENTER'];for(const x of this.prev){x.b.position.copy(x.rest);x.b.quaternion.identity();x.b.scale.set(1,1,1)}
  body.position.y+=-.065-.345*load+.028*tuck-.060*pre-.365*catchW;
  // Let the grounded belly settle back over the heels; never advance its growing fold
  // into a retreating shin on the two frames after the impact has finished.
  body.position.z+=-.11*load+.047*tuck-.115*catchW;
  body.quaternion.copy(Euler(-.10*load+.035*tuck+.18*catchW,.33*load-.10*tuck+.30*catchW,.035*load-.044*catchW));
  r.b['squash.MASS'].scale.set(1+.13*load-.04*tuck+.15*catchW,1-.325*load+.035*tuck-.36*catchW,1+.13*load+.17*catchW);
  r.b['face.CROWN'].position.y-=.11*load+.12*catchW;r.b['face.CROWN'].quaternion.copy(Euler(-.26*load+.08*tuck+.25*follow,-.12*load-.13*catchW));
  r.b['crown.PROP'].quaternion.copy(Euler(-.27*load-.24*tuck+.35*follow));
  r.b['sprout.A'].quaternion.copy(Euler(-.24*load-.23*tuck+.43*follow,0,.09*follow));
  r.b['sprout.B'].quaternion.copy(Euler(-.27*load-.20*tuck+.37*follow));
  r.b['mantle.FRONT'].quaternion.copy(Euler(-.13*load+.13*tuck-.10*catchW));
  r.b['mantle.BACK'].quaternion.copy(Euler(.16*load-.13*tuck+.18*catchW));
  const rootQ=r.world.getWorldQuaternion(Q());
  for(const {side}of this.toes){
   const sign=side==='R'?1:-1,near=side==='R';
   r.b['mantle.'+side].quaternion.copy(Euler(0,0,sign*(.20*load-.10*tuck+.24*catchW)));
   // The round near hand formerly screened the near foot throughout the stamp. Open the shoulder
   // to throw the actual arm rearwards while the opposite arm balances in front, then lower it.
   // Reach is the sum of measured source bone lengths; the palm stays attached with no scaling.
   const sh=r.b['shoulder.'+side],el=r.b['forearm.'+side],hand=r.b['palm.'+side];
   r.world.updateMatrixWorld(true);
   const at=sh.getWorldPosition(V()),mid=el.getWorldPosition(V()),tip=hand.getWorldPosition(V()),max=.965*(mid.distanceTo(at)+tip.distanceTo(mid));
   const gesture=cl(.05+.96*load+.92*tuck+.48*pre+.98*catchW);
   let target=tip.clone();
   const reach=near?V().set(.13,.38*load+.42*tuck-.17*catchW,-.94):V().set(-.56,.14*load+.31*tuck-.30*catchW,.73);
   const axis=reach.normalize().applyQuaternion(rootQ),pole=V().set(sign*.70,.09,near?-.3:.4).applyQuaternion(rootQ);
   target.lerp(at.clone().addScaledVector(axis,max),gesture);
   chain(r,'shoulder.'+side,'forearm.'+side,'palm.'+side,target,pole);
   hand.quaternion.multiply(Euler(.12*load+.15*tuck+.19*catchW,0,-sign*.11*catchW));
  }
  if(this.hitTick===s.tick){for(const h of this.tissue){h.b.position.add(h.p);h.b.quaternion.multiply(h.q);h.b.scale.multiply(h.k)}}
  if(hit>.02)r.b['face.CROWN'].quaternion.multiply(Euler(-.12*hit,sideHit*.16*hit));
  r.world.updateMatrixWorld(true);
  const wq=r.world.getWorldQuaternion(Q()),size=r.world.getWorldScale(V()).y;
  for(const {side,verts}of this.toes){const sign=side==='R'?1:-1,lag=side==='R'?1:0,boot=r.b['foot.'+side],pitch=(.32+.13*lag)*tuck,footQ=Euler(pitch,sign*(.045+.07*tuck),0),off=V();let low=2;
   for(const vert of verts)low=Math.min(low,off.copy(vert).applyQuaternion(footQ).y);
   const ankle=r.world.localToWorld(new T.Vector3(sign*(.71+.04*tuck),.002/size-low+(.31+.05*lag)*tuck,(lag?.16:.36)-(.26-.06*lag)*tuck));
   const pole=V().set(sign*.24,.05,.94).applyQuaternion(wq);chain(r,'thigh.'+side,'shin.'+side,'foot.'+side,ankle,pole);forceQ(boot,wq.clone().multiply(footQ));
  }
  if(weight<1){
   const settled=beforeFeet?transforms():null;
   for(const x of this.prev){x.b.position.lerp(x.p,1-weight);x.b.quaternion.slerp(x.q,1-weight);x.b.scale.lerp(x.k,1-weight)}
   if(beforeFeet&&settled)for(let i=0;i<this.toes.length;i++){
    const {side,verts}=this.toes[i],b=r.b['foot.'+side],src=beforeFeet[i],dst=settled[i],k=b.getWorldScale(V()),v=V(),p=src.p.lerp(dst.p,weight),q=src.q.slerp(dst.q,weight);
    let off=Infinity;for(const x of verts)off=Math.min(off,v.copy(x).multiply(k).applyQuaternion(q).y);
    p.y=src.y+(dst.y-src.y)*weight-off;
    chain(r,'thigh.'+side,'shin.'+side,'foot.'+side,p,V().set(side==='L'?-.24:.24,.05,.94).applyQuaternion(wq));forceQ(b,q);
   }
  }
 }
}
