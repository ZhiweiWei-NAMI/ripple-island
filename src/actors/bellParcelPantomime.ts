import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {bellPerformance,BELL_BREATH,BELL_BREATH_END} from '../game/bell-parcel.ts';
import {OffkeyConchMesh} from './selectedGearAssets/offkey-conch/OffkeyConchMesh.ts';
import {BellHoneyJarMesh} from './selectedGearAssets/bell-honey-jar/BellHoneyJarMesh.ts';
import {chain} from './pose.ts';
import type {PaperRig} from './PaperRig.ts';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const ease=(t:number,a:number,b:number)=>{const n=Math.max(0,Math.min(1,(t-a)/(b-a)));return n*n*(3-2*n);};
const clappers=['ringer.0','ringer.1','ringer.2'] as const;
const shellAxis=V(Math.sin(.52),Math.cos(.52),0);
const soundQ=new T.Quaternion().setFromUnitVectors(shellAxis,V(-.916,.22,-.334).normalize());
const pickupQ=new T.Quaternion().setFromEuler(new T.Euler(-.16,.06,-.30,'YXZ'));
const finger=V(.071,.075,.010); // Actual side wall of the A044 body, not an invisible central item radius.
/** The PR #15 props are mounted in metres beside the original weighted jaw and left hand.
 * No camera sprite, second jar in the bag, animation export or new trade rule. */
export class BellParcelPantomime{
 private readonly conch=new OffkeyConchMesh();private readonly jar=new BellHoneyJarMesh();
 private readonly group=new T.Group();private tip=new T.Object3D();private clasp=new T.Object3D();private edge=new T.Object3D();private lip:T.Object3D;
 private bounds=new T.Box3();private childBox=new T.Box3();private live=false;private leaveAt=-1;
 private donorStart=V();private p=V();private q=V();private u=V();private temp=V();private want=V();private takeFrom=V();
 private easeQ=new T.Quaternion();
 private readonly rotQ=new T.Quaternion();private readonly rotE=new T.Euler();
 private addEuler(node:T.Object3D|undefined,x:number,y:number,z:number){
  if(node)node.quaternion.multiply(this.rotQ.setFromEuler(this.rotE.set(x,y,z,'YXZ')));
 }
 private readonly reduced=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 private get quiet(){return this.reduced?.matches??false;}
 constructor(private r:PaperRig,private donor?:T.Object3D){
  this.group.name='bell-parcel.exchange';this.group.scale.setScalar(1/r.world.scale.x);r.world.add(this.group);
  this.group.add(this.conch.root,this.jar.root);
  this.conch.root.name='bell-parcel.A043';this.jar.root.name='bell-parcel.A044';
  // Exact coordinates of the narrow blowing end of the authored upper whorl and a front vertex
  // of the donor NPC's real jaw.skin. The rosy sound-mouth socket is the outgoing acoustic end.
  this.tip.name='bell-parcel.conch-blowing-tip';this.tip.position.copy(shellAxis).multiplyScalar(.124);
  // The advertised center socket is inside the folded shell. Plant the fingers on this vertex
  // of the narrow upper whorl, within reach of the right arm even at the broad presentation angle.
  this.clasp.name='bell-parcel.conch-clasp';
  this.clasp.position.set(.043744516,.044092387,-.03333585);
  this.conch.bones.conch_body.add(this.tip,this.clasp);
  this.edge.name='bell-parcel.jar-contact';this.edge.position.copy(finger);this.jar.bones.jar_body.add(this.edge);
  this.lip=r.mount('bell-parcel.native-lip','jaw.yawn',[-.019,1.065,.742]);
  this.stop();
 }
 active(s:GameState,line?:number){return bellPerformance(s,line)!==null;}
 face(s:GameState,line:number|undefined,yaw:number){
  const r=bellPerformance(s,line);if(!r)return yaw;
  // Let the viewer see the shell's broad face, not the narrow seam next to the courier's blade.
  const t=s.tick-r.tick,w=ease(t,1,23)*(1-ease(t,115,138));
  return yaw+Math.atan2(Math.sin(-.30-yaw),Math.cos(-.30-yaw))*w;
 }
 get envelope(){return this.live&&!this.bounds.isEmpty()?this.bounds:null;}
 private stop(){this.live=this.group.visible=this.conch.root.visible=this.jar.root.visible=false;}
 private localPosition(obj:T.Object3D,out:T.Vector3){obj.getWorldPosition(out);return this.group.worldToLocal(out);}
 private align(root:T.Object3D,pin:T.Object3D,target:T.Vector3){
  root.position.set(0,0,0);this.localPosition(pin,this.temp);root.position.copy(target).sub(this.temp);root.updateWorldMatrix(true,true);
 }
 private rightAt(target:T.Vector3){const pole=this.u.set(.89,-.52,-.08).transformDirection(this.r.world.matrixWorld);
  chain(this.r,'arm.upper.R','arm.lower.R','mount.hand.R',target,pole);
 }
 update(s:GameState,line?:number){
  const receipt=bellPerformance(s,line);if(!receipt){this.stop();return;}
  const age=s.tick-receipt.tick;
  const r=this.r,hand=r.b['mount.hand.R'];this.live=this.group.visible=true;
  if(this.leaveAt!==receipt.line){
   this.leaveAt=receipt.line;if(this.donor){this.donor.getWorldPosition(this.donorStart);}else{hand.getWorldPosition(this.donorStart);}
  }
  const resonance=ease(age,BELL_BREATH-6,BELL_BREATH+4)*(1-ease(age,124,138));
  const pulse=this.quiet?0:Math.sin((age-BELL_BREATH)*.28);
  // Joyful resonant bell-shell & clapper swing plus free left-arm beat while finding true pitch.
  this.addEuler(r.b['shell.swing'],-.11*resonance,.05*resonance*pulse,.22*resonance*pulse);
  for(const k of clappers)this.addEuler(r.b[k],.06*resonance,.03*resonance*pulse,.27*resonance*pulse);
  this.addEuler(r.b['lid.L'],-.08*resonance,0,0);this.addEuler(r.b['lid.R'],-.08*resonance,0,0);
  this.addEuler(r.b['arm.upper.L'],-.34*resonance-.10*resonance*Math.abs(pulse),0,-.16*resonance*pulse);
  this.addEuler(r.b['arm.lower.L'],-.22*resonance,0,.20*resonance*pulse);

  this.conch.root.visible=age<80;this.jar.root.visible=age>=82;
  if(this.conch.root.visible){
   const lift=ease(age,10,25),lower=ease(age,BELL_BREATH_END,80),catching=ease(age,0,12);
   const blow=ease(age,BELL_BREATH-4,BELL_BREATH+3)*(1-ease(age,BELL_BREATH_END-6,BELL_BREATH_END));
   const chinUp=lift*(1-lower);
   // Lift the head proudly upward (negative X pitch) and sway joyfully before reading lip world position.
   this.addEuler(r.b['head.look'],-(this.quiet?.08:.16)*chinUp,this.quiet?0:.03*blow*pulse,this.quiet?0:.065*blow*pulse);
   r.b['jaw.yawn'].rotation.x-=(this.quiet?.018:.045)*blow;
   this.conch.root.scale.setScalar(1.90);
   this.conch.root.quaternion.copy(this.easeQ.copy(pickupQ).slerp(soundQ,chinUp));
   this.p.copy(this.donorStart);this.group.worldToLocal(this.p);this.q.set(.228,.478,.264);
   this.p.lerp(this.q,catching);
   this.align(this.conch.root,this.conch.sockets.grip,this.p);
   this.localPosition(this.tip,this.p);this.localPosition(this.lip,this.q);
   this.p.lerp(this.q,lift).lerp(this.want.set(.224,.475,.275),lower);
   this.align(this.conch.root,this.tip,this.p);this.conch.sockets.grip.getWorldPosition(this.q);
   this.q.lerp(this.clasp.getWorldPosition(this.temp),chinUp);
   // The donor holds the spiral initially; the keeper catches it and raises it with real arm IK.
   hand.getWorldPosition(this.p);this.p.lerp(this.q,catching);this.rightAt(this.p);
  }
  if(this.jar.root.visible){
   const lift=ease(age,82,98),offer=ease(age,98,112),take=this.donor?ease(age,118,132):0;
   this.addEuler(r.b['head.look'],-(this.quiet?.05:.10)*(1-take*.4),0,this.quiet?0:.04*pulse);
   this.jar.root.scale.setScalar(1.81-.43*take);this.jar.root.rotation.set(-.10,.12+.14*offer,-.08+.10*offer,'YXZ');
   this.p.set(.225,.371,.237).lerp(this.q.set(.299,.633,.271),lift).lerp(this.q.set(.161,.598,.358),offer);
   this.group.localToWorld(this.p);
   if(this.donor){this.donor.getWorldPosition(this.takeFrom);this.p.lerp(this.takeFrom,.76*ease(age,105,123));}
   this.rightAt(this.p);hand.getWorldPosition(this.p);
   if(this.donor)this.p.lerp(this.takeFrom,take);
   // The receiver takes the opposite side of the same circled outer wall, not a pivot inside the jar.
   const twist=Math.PI*ease(age,117,130);
   this.edge.position.set(finger.x*Math.cos(twist),finger.y,finger.z+finger.x*Math.sin(twist));
   this.group.worldToLocal(this.p);this.align(this.jar.root,this.edge,this.p);
  }
  // Reserve the native performers as well as the current prop. Include the actor's full turn,
  // the donor's head and forward receiving hand so the printed page cannot steal their space.
  const o=r.world.position,h=s.hero;
  this.bounds.min.set(Math.min(o.x-.49,h.x-.44),Math.min(o.y,h.y)-.03,Math.min(o.z-.52,h.z-.43));
  this.bounds.max.set(Math.max(o.x+.49,h.x+.45),Math.max(o.y+1.10,h.y+1.45),Math.max(o.z+.52,h.z+.53));
  for(const root of [this.conch.root,this.jar.root])if(root.visible){
   root.updateWorldMatrix(true,true);root.traverseVisible(o=>{if(!(o instanceof T.Mesh))return;
    if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();this.childBox.copy(o.geometry.boundingBox!).applyMatrix4(o.matrixWorld);this.bounds.union(this.childBox);});
  }
  this.bounds.expandByScalar(.018);
 }
 dispose(){this.stop();this.lip.removeFromParent();this.group.removeFromParent();this.conch.dispose();this.jar.dispose();}
}
