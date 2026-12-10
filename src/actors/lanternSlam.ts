/** WIND-02: one physical load → jump → grounded catch for the existing four-lantern rig.
 * The simulator moves the root and decides the hit. This driver changes only native local joints. */
import * as T from 'three';
import type {GameState,Pawn} from '../game/contract';
import type {PaperRig} from './PaperRig';
import {chain,forceQ} from './pose.ts';
const sat=(n:number)=>Math.max(0,Math.min(1,n)),ease=(n:number)=>(n=sat(n),n*n*(3-2*n));
const xyz=(b:T.Object3D)=>b.getWorldPosition(new T.Vector3()),quat=(b:T.Object3D)=>b.getWorldQuaternion(new T.Quaternion());
const sides=['R','L'] as const;
export class LanternSlam{
 private patch=[new T.Vector3(),new T.Vector3()];private soles=[new T.Quaternion(),new T.Quaternion()];
 private support='';private epoch=-10;private landed=-1000;
 private basis:{bone:T.Bone,p:T.Vector3,q:T.Quaternion}[]=[];private applied=false;
 /** Native actions are cross-faded from the prior local pose. Remove our previous display-only load
  * before their sampler snapshots it, so it cannot double the squat on the takeoff tick. */
 rewind(){if(this.applied){for(const x of this.basis){x.bone.position.copy(x.p);x.bone.quaternion.copy(x.q)}this.applied=false}}
 private remember(r:PaperRig){if(!this.basis.length){for(const n of ['body','head',...sides.flatMap(k=>['arm.high.'+k,'arm.low.'+k,'leg.'+k+'.upper','leg.'+k+'.lower','leg.'+k+'.foot'])])
   this.basis.push({bone:r.b[n],p:new T.Vector3(),q:new T.Quaternion()})}
  for(const x of this.basis){x.p.copy(x.bone.position);x.q.copy(x.bone.quaternion)}this.applied=true}
 apply(r:PaperRig,s:GameState,a:Pawn){
  if(this.epoch!==s.epoch){this.epoch=s.epoch;this.support='';this.landed=-1000}
  const ph=a.phase,age=a.phaseT,wind=ph==='windup',active=ph==='active',recover=ph==='recover',slam=a===s.boss&&s.bossMove==='slam';
  if(!slam||!(wind||active||recover)){this.support='';this.landed=-1000;return}
  if(wind)this.landed=-1000;
  if(active&&age>=14&&a.grounded&&a.y<.074&&this.landed<0)this.landed=s.tick;
  const landAge=s.tick-this.landed;
  const preload=wind?ease((age-4)/Math.max(1,a.phaseDuration-13)):active?1-ease(age/4):0,
    catchLoad=this.landed>=0&&a.grounded&&landAge<=16?ease((landAge+1)/3)*(1-ease((landAge-3)/13)):0,
    hang=active&&!a.grounded?ease((age-1)/7)*(1-ease((age-10)/7)):0,
    brace=preload+catchLoad;
  if(brace<.00001&&hang<.00001){this.support='';return}
  r.world.updateMatrixWorld(true);this.remember(r);
  const inFlight=active&&!a.grounded,airRest=inFlight?sides.map(k=>xyz(r.b['anchor.sole.'+k])):null;
  const key=a.grounded&&(wind||active&&age<=1||this.landed>=0)?(wind||age<=1&&active?'tell':'land'):'';
  if(key!==this.support){this.support=key;if(key)for(const [i,k]of sides.entries()){
    this.patch[i].copy(xyz(r.b['anchor.sole.'+k]));this.patch[i].y=a.y+.018;this.soles[i].copy(quat(r.b['leg.'+k+'.foot']));}}
  // The torso is a sibling, not a parent of the hip sockets. Move both in this one load
  // so the legs stay attached. Camera and solver root stay unchanged.
  const side=a.variant?1:-1,dy=.228*preload+.176*catchLoad,dz=-.114*preload+.119*catchLoad,dx=side*(.035*preload-.046*catchLoad);
  r.b.body.position.x+=dx;r.b.body.position.y-=dy;r.b.body.position.z+=dz;
  r.b.body.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(-.19*preload+.35*catchLoad,side*(.14*preload-.15*catchLoad),side*.12*preload,'YXZ')));
  r.b.head.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),.12*preload-.19*catchLoad));
  for(const k of sides){const hip=r.b['leg.'+k+'.upper'];hip.position.x+=dx;hip.position.y-=dy;hip.position.z+=dz}
  r.world.updateMatrixWorld(true);const rootQ=quat(r.world); 
  // Two different silhouettes instead of four superposed rods: retain the source's clearly lifted front lamp; send the high counterweight behind
  // at the end of the brace, then carry it forward when the real feet leave the ground.
  // Aim only the real arm bone, so its actual attached lamp moves through the shoulder arc.
  const aim=(arm:string,end:string,local:T.Vector3,mix:number)=>{
    if(mix<.001)return;const node=r.b[arm],lamp=r.b[end],here=xyz(node),from=xyz(lamp).sub(here).normalize(),to=local.normalize().applyQuaternion(rootQ);
    const old=quat(node),goal=new T.Quaternion().setFromUnitVectors(from,to).multiply(old);
    forceQ(node,old.slerp(goal,sat(mix)));};
  for(const k of sides){const sign=k==='R'?-1:1,lead=sign===side;
    if(lead){
     aim('arm.high.'+k,'lamp.high.'+k,new T.Vector3(sign*.22,.53,-.74),preload*.83);
     aim('arm.high.'+k,'lamp.high.'+k,new T.Vector3(sign*.20,.74,.42),hang*.82);
     aim('arm.high.'+k,'lamp.high.'+k,new T.Vector3(sign*.24,-.35,.83),catchLoad*.84);
    }else{
     // On this native action the physically raised FRONT lamp is the lower opposite arm;
     // replacing it with another low pose erased the clearest forward read at game scale.
     aim('arm.low.'+k,'lamp.low.'+k,new T.Vector3(sign*.28,-.20,-.78),hang*.61+catchLoad*.55);
    }}
  if(this.support||airRest){for(const [i,k] of sides.entries()){
    const foot=r.b['leg.'+k+'.foot'],sole=r.b['anchor.sole.'+k],target=airRest?
      airRest[i].add(new T.Vector3(0,.102*hang,side*(i?1:-1)*.048*hang).applyQuaternion(rootQ)):this.patch[i],
      fq=airRest?quat(foot):quat(foot).slerp(this.soles[i],Math.min(1,brace*4)),
      offset=new T.Vector3().fromArray(r.station['anchor.sole.'+k]).sub(new T.Vector3().fromArray(r.station['leg.'+k+'.foot'])).multiplyScalar(r.world.scale.y).applyQuaternion(fq);
    // Blend into the floor contact, without changing bone lengths or drawing any proxy boot.
    const planted=xyz(sole).lerp(target,airRest?1:Math.min(1,brace*5)),ankle=planted.sub(offset),
      outward=new T.Vector3((k==='R'?-1:1)*.15,.04,.81).applyQuaternion(rootQ);
    chain(r,'leg.'+k+'.upper','leg.'+k+'.lower','leg.'+k+'.foot',ankle,outward);forceQ(foot,fq);}}
 }
}
