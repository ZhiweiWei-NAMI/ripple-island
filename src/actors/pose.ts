import {SoleSurfaceContact} from './soleSurfaceContact.ts';
import {alignStoppedPlantedYaw,applySafeAnkleOrientation,shouldGatherStoppedFoot,STOP_BRAKE_CUTOFF_SPEED,stopSettleDuration,stopSettleLift} from './hero-stop-settle.ts';
import {onMoonTerrace,terraceCap} from '../islands/moon-shell/terrace.ts';
import {groundHeight as terraceGround} from '../islands/world.ts';
import {nearPurpleStone,purpleStoneCap} from '../islands/world-data/purple-stone-lookout.ts';
import {bellSkirtRebound} from '../game/bell-skirt.ts';
import {cliffHeldUnfold} from '../scene/cliffCourse.ts';
import {bellPerformance} from "../game/bell-parcel.ts";
import {activeWindRest} from '../game/wind-rest.ts';
import {WIND_REST} from '../islands/world-data/wind-rest.ts';
import {bearOnWindBench,windBenchFoot} from './nightWatchSupport.ts';
import {windShieldRebound} from '../game/wind-shield.ts';
import {vaneAge,vaneGrip,easeVane} from '../game/wind-vane.ts';
import {MoonQuayFeet,moonHelmWeight} from './moonQuayFeet.ts';
import {nearMoonQuay} from '../islands/moon-berth.ts';
import {fishingStone,gatherTick} from '../islands/moon-shell/fishingStone.ts';
import {bearOnFishingStone,beginFishingFeet,fishingFoot,fishingKnee} from './moonFishingRest.ts';
import {isMapleDuet,storyDecision} from '../game/story-surfaces.ts';
import {chimeFrameRoot} from '../game/chime-blade.ts';
import {bladeBank} from '../game/toneblade-profile.ts';
import {postPoseOrdinary,practiceTradeDraw} from '../game/practice-surfaces.ts';
import {thermalLift} from "../scene/thermalLift.ts";
import { hasGroundSprint } from "../game/sprint-observation.ts";
import {ordinaryBladeYaw,ordinarySteel,ordinaryGrip,raisedGrip,flatSteelTilt,pairedMoonEdges} from "../game/ordinary-geometry.ts";
import {PLAYER_REACH} from '../game/player-reach.ts';
import {fieldBlade,fieldGrip,fieldPitch} from '../game/moss-field-cut.ts';
import * as T from 'three';
import type {Pawn,GameState} from '../game/contract';
import {PaperRig,type P,p3,v3} from './PaperRig.ts';
import {CourierHandoff,type CourierBand} from './courierHandoff.ts';
import {ChildContact} from './courierChildContact.ts';import {HERO_SCALE} from './courier.ts';import {WARDEN_SCALE} from './warden.ts';
const Y=new T.Vector3(0,1,0),X=new T.Vector3(1,0,0),ONE=new T.Vector3(0,0,1),TAU=Math.PI*2,RAD=Math.PI/180;
const cl=(x:number,l=0,h=1)=>Math.min(h,Math.max(l,x)),sm=(x:number)=>{x=cl(x);return x*x*(3-2*x)},le=(a:number,b:number,t:number)=>a+(b-a)*t;
const mod=(p:number,n=1)=>((p%n)+n)%n,angle=(a:number,b:number)=>mod(b-a+Math.PI,TAU)-Math.PI;
const chase=(a:number,b:number,max:number)=>a+cl(angle(a,b),-max,max);
const OPEN_LEAF=new T.Quaternion();
const VERTICAL_STEEL_BONES=['armR','elbowR','handR','blade'] as const;
const ORDINARY_LEAD=[[0,0],[1,.44],[2,.98],[3,.76],[4,.16],[5,0]];
function kc(keys:number[][],x:number){if(x<=keys[0][0])return keys[0][1];for(let j=1;j<keys.length;j++)if(x<=keys[j][0]){const a=keys[j-1],b=keys[j];return le(a[1],b[1],sm((x-a[0])/(b[0]-a[0])))}return keys[keys.length-1][1]}
function vcurve(keys:[number,P][],x:number){const u=cl(x);for(let j=1;j<keys.length;j++)if(u<=keys[j][0]){const a=keys[j-1],b=keys[j];return v3(a[1]).lerp(v3(b[1]),sm((u-a[0])/(b[0]-a[0])))}return v3(keys[keys.length-1][1])}
const bladeRestToForward=new T.Quaternion().setFromUnitVectors(new T.Vector3(.058,.018,1.498).normalize(),ONE);
const qy=(r:number)=>new T.Quaternion().setFromAxisAngle(Y,r),qx=(r:number)=>new T.Quaternion().setFromAxisAngle(X,r);
function rot(r:PaperRig,n:string,x=0,y=0,z=0){r.b[n].rotation.set(x*RAD,y*RAD,z*RAD,'YXZ')}
function base(r:PaperRig,n:string){const b=r.b[n],p=b.parent as T.Bone;const par=Object.keys(r.b).find(k=>r.b[k]===p);return par?v3(r.station[n]).sub(v3(r.station[par])):v3(r.station[n])}
const point=(o:T.Object3D)=>o.getWorldPosition(new T.Vector3());
const worldq=(o:T.Object3D)=>o.getWorldQuaternion(new T.Quaternion());
export function forceQ(b:T.Bone,q:T.Quaternion){b.quaternion.copy(worldq(b.parent!).invert().multiply(q));b.updateWorldMatrix(false,true)}
function aim(b:T.Bone,child:T.Bone,target:T.Vector3){
 const root=point(b),old=worldq(b),line=point(child).sub(root);if(line.lengthSq()<1e-10)return;
 const dir=target.clone().sub(root);if(dir.lengthSq()<1e-10)return;const turn=new T.Quaternion().setFromUnitVectors(line.normalize(),dir.normalize());forceQ(b,turn.multiply(old));
}
/** Two-link IK in actual scene space. No hidden feet translated independently of bones. */
export function chain(r:PaperRig,a:string,b:string,end:string,target:T.Vector3,pole:T.Vector3){
 const top=r.b[a],low=r.b[b],joint=r.b[end];top.quaternion.identity();low.quaternion.identity();top.updateWorldMatrix(true,true);
 const A=point(top),B=point(low),C=point(joint),dq=target.clone().sub(A),len=dq.length()||.00001,axis=dq.multiplyScalar(1/len),l1=A.distanceTo(B),l2=B.distanceTo(C),d=cl(len,Math.abs(l1-l2)+.0001,l1+l2-.0001);
 const bend=pole.clone().addScaledVector(axis,-pole.dot(axis));if(bend.lengthSq()<.00001)bend.set(0,0,1).addScaledVector(axis,-axis.z);bend.normalize();
 const along=(l1*l1-l2*l2+d*d)/(2*d),mid=A.clone().addScaledVector(axis,along).addScaledVector(bend,Math.sqrt(Math.max(0,l1*l1-along*along)));
 aim(top,low,mid);aim(low,joint,A.clone().addScaledVector(axis,d));return Math.max(0,len-d);
}
function localToWorld(r:PaperRig,p:T.Vector3){return r.world.localToWorld(p)}
const sides=['L','R'] as const;type Side=typeof sides[number];const sgn=(s:Side)=>s==='L'?1:-1;
const center=(s:Side)=>new T.Vector3(sgn(s)*.15,.008,.045);
type Foot={p:T.Vector3;start:T.Vector3;goal:T.Vector3;mode:'plant'|'swing'|'settle';yaw:number;lift:number;pitch:number;u0:number;age:number;initialLift:number;heel:boolean;serial:number};
export class CourierPose{
 private terraceFoot?:SoleSurfaceContact;
 private purpleStoneFoot?:SoleSurfaceContact;
 private ft:Record<Side,Foot>={} as Record<Side,Foot>;private epoch=-1;private tick=-1;private x=0;private z=0;private yaw=0;private phase=0;private speed=0;private walking=false;private prev='idle';private born=0;private hipBase:T.Vector3;private rollBase:T.Vector3;private lockedYaw=0;private bank=0;private heldEvent=-1;private heldYaw=0;private sitting=0;private suspension=0;private airborne=false;private airMix=0;private travel:'ground'|'helm'|'glide'='ground';private bladeRest:T.Vector3;private helm=0;private kite=0;private guardContact=-1000;private guardAction=-1;private guardEvent=-1;
 private rightShoulderRest:T.Vector3;private shoulderCast=false;
 private moonQuay:MoonQuayFeet|null=null;
 private child:ChildContact|null;private handoff:CourierHandoff;
 private verticalSteelVisible=false;private readonly verticalSteelCanonical=VERTICAL_STEEL_BONES.map(()=>new T.Quaternion());
 readonly sprintFootfalls={tick:-1,epoch:-1,mask:0,points:[new T.Vector3(),new T.Vector3()] as const};
 constructor(public r:PaperRig){this.rightShoulderRest=base(r,"armR");this.child=ChildContact.for(r);this.handoff=new CourierHandoff(r);this.hipBase=base(r,'hips');this.rollBase=base(r,'roll');this.bladeRest=base(r,'blade');r.world.scale.setScalar(HERO_SCALE)}
 private neutral(a:Pawn,s:Side,yaw=this.yaw){const p=center(s).multiplyScalar(HERO_SCALE);p.z+=.085*this.sitting;return p.applyAxisAngle(Y,yaw).add(new T.Vector3(a.x,a.y-HERO_SCALE*.008,a.z))}
 private init(a:Pawn,S:GameState,carry=false){
  if(!carry)this.handoff.reset();
  this.x=a.x;this.z=a.z;this.epoch=S.epoch;this.yaw=a.yaw;this.phase=.02;this.walking=false;this.speed=0;this.prev='idle';this.tick=-1;this.bank=0;this.heldEvent=-1;this.sitting=0;this.suspension=this.airMix=this.helm=this.kite=0;this.airborne=false;this.travel='ground';this.guardContact=-1000;this.guardAction=-1;this.guardEvent=-1;
  for(const s of sides){const p=this.neutral(a,s);this.ft[s]={p,start:p.clone(),goal:p.clone(),mode:'plant',yaw:this.yaw,lift:0,pitch:0,u0:0,age:0,initialLift:0,heel:false,serial:0}}
 }
 private tickFeet(a:Pawn,dt:number,distance:number,moving:boolean,journeyStep=false,tagSprint=false){
  // A free walk transfers weight heel–sole–toe. Only the fast run receives a genuine flight interval.
  // Distance drives the feet, including the run key's acceleration and short analogue steps; do not advance on blocked motion.
  const sc=HERO_SCALE,run=sm((this.speed-3.22)/1.17),pace=cl(this.speed/3.08),
   corner=journeyStep?sm((Math.abs(this.bank)-.10)/.59):0,
   stride=journeyStep?(1.00+.20*pace+.34*run)*(1-.30*corner):1.04+.28*cl((this.speed-1.3)/3.1),
   stance=journeyStep?.525-.160*run:.39-.077*cl((this.speed-1.7)/2.8),ph0=this.phase; 
  const ex=a.vx,ez=a.vz,ve=Math.hypot(ex,ez),dir=ve>.05?new T.Vector3(ex/ve,0,ez/ve):ONE.clone().applyAxisAngle(Y,this.yaw);
  if(moving){
   if(!this.walking){
    const score=(s:Side)=>{const f=this.ft[s],d=f.p.clone().sub(this.neutral(a,s));return d.dot(dir)};
    // Retain the boot nearest a forward plant; never force a leg jump on a restart.
    this.phase=mod(score('L')>=score('R')?.05:.55);
   }
   let advance=distance/stride;
   // A tight about-face needs a short catch step, not a locked old foot the legs can no longer reach.
   // Forecast the remaining travel of that planted leg and bring the opposite swing down in time.
   // A live straight sprint already shortens the next stance and lengthens
   // the stride. Do not simultaneously spend the planted turn catch-up as
   // if this acceleration were a reversal, while the rate is still easing.
   if(journeyStep&&run<.14&&(!tagSprint||corner>.14)){for(const side of sides){const support=this.ft[side],otherSide=side==='L'?'R':'L',swing=this.ft[otherSide];if(support.mode!=='plant'||swing.mode!=='swing')continue;
    const q=this.neutral(a,side),dx=q.x-support.p.x,dz=q.z-support.p.z,radius=Math.hypot(dx,dz),u=mod(this.phase+(otherSide==='R'?.5:0));
    const outward=(dx*dir.x+dz*dir.z)/Math.max(.001,radius),rate=Math.max(.06,outward)*distance+corner*.020*dt*60;
    if(radius>.085&&(outward>.18||corner>.40))advance=Math.max(advance,Math.min(.175,Math.max(.008,1-u)*rate/Math.max(.030,.317-radius)));
   }}
   this.phase+=advance;
   for(const s of sides){
    const f=this.ft[s],p=mod(this.phase+(s==='R'?.5:0)),neutral=this.neutral(a,s),behind=Math.hypot(f.p.x-neutral.x,f.p.z-neutral.z);
    // Shorten a stance on a real reversal/ice slide before its leg reaches full extension. The boot pushes off physically;
    // the other foot takes load or both are genuinely in flight for part of a running stride. Never drag a locked sole.
    const along=(f.p.x-neutral.x)*dir.x+(f.p.z-neutral.z)*dir.z;
    const short=f.mode==='plant'&&(journeyStep?((along<-.36||behind>.415)&&p>.18):(behind>.285&&p>.027));
    const other=this.ft[s==='L'?'R':'L'],otherPhase=mod(p+.5);
    // In a walk the outgoing sole stays until the other one actually arrives; the rule also covers a sharp input reversal.
    const waitForWeight=journeyStep&&run<.13&&f.mode==='plant'&&other.mode==='swing'&&otherPhase>=other.u0;
    const wantSwing=!waitForWeight&&(p>stance||short||(f.mode==='swing'&&p>=f.u0));
    if(wantSwing){
     if(f.mode!=='swing'){f.mode='swing';f.start.copy(f.p);f.initialLift=f.lift;f.u0=cl(p-.006);f.goal.copy(f.p);f.age=0;f.serial++}
     f.age+=dt;const u=cl((p-f.u0)/(1-f.u0||1));
     const lead=journeyStep?Math.min(.285+.030*run,stance*stride*.49)*(1-.52*corner):stance*.5*stride;
     const landingYaw=journeyStep&&ve>.10?this.yaw+angle(this.yaw,Math.atan2(ex,ez))*corner:this.yaw;
     const goal=this.neutral(a,s,landingYaw).addScaledVector(dir,Math.max(0,(1-p)*stride+lead));
     if(f.age<=dt*1.05)f.goal.copy(goal);else f.goal.lerp(goal,1-Math.exp(-dt*(journeyStep?25+55*corner:14)));
     f.p.lerpVectors(f.start,f.goal,sm(u));f.lift=le(f.initialLift,0,sm(u))+(journeyStep?(.090+.059*run)*(1-.27*corner):.15*sc*(1+.33*cl(this.speed/4)))*Math.sin(Math.PI*u)**(journeyStep?1.16:1.4);
     f.pitch=journeyStep?kc([[0,21+10*run],[.22,26+19*run],[.52,7+8*run],[.83,-9],[1,-7]],u):kc([[0,32],[.20,43],[.53,10],[.81,-13],[1,-10]],u);f.yaw=chase(f.yaw,landingYaw,dt*(7+4*u+12*corner));f.heel=f.pitch<0;
    }else{
     if(f.mode!=='plant'){if(tagSprint&&f.mode==='swing'&&f.age>.005)this.sprintFootfalls.mask|=s==='L'?1:2;f.mode='plant';if(f.age>.005){f.p.copy(f.goal);const dx=f.p.x-neutral.x,dz=f.p.z-neutral.z,rv=Math.hypot(dx,dz);
       const cap=journeyStep?.315-.025*corner:.230;if(rv>cap){f.p.x=neutral.x+dx*cap/rv;f.p.z=neutral.z+dz*cap/rv}}
      f.lift=0;f.serial++}
     f.pitch=journeyStep?kc([[0,-7],[.085,0],[stance*.62,0],[stance,21+10*run]],p):kc([[0,-10],[.09,0],[stance*.58,0],[stance,34]],p);f.heel=p<(journeyStep?.085:.095);f.age=0;f.lift=0;
    }
   }
  }else{
   // Set down the currently unloaded boot, then gather the other only after genuine contact transfer.
   for(const s of sides){const f=this.ft[s];if(f.mode==='swing'){f.mode='settle';f.start.copy(f.p);f.goal.copy(this.neutral(a,s));f.age=0;f.initialLift=f.lift;f.serial++}}
   if(sides.every(s=>this.ft[s].mode==='plant')){let sel:Side|null=null,bestScore=0;for(const s of sides){const f=this.ft[s],d=this.neutral(a,s).distanceTo(f.p),dyaw=Math.abs(angle(f.yaw,this.yaw));if(shouldGatherStoppedFoot(d,dyaw,a.phase==='rest')){const score=d+dyaw*.25;if(score>bestScore){bestScore=score;sel=s}}}if(sel){const f=this.ft[sel];f.mode='settle';f.start.copy(f.p);f.goal.copy(this.neutral(a,sel));f.initialLift=0;f.age=0;f.serial++}}
   for(const s of sides){const f=this.ft[s];if(f.mode==='settle'){f.goal.copy(this.neutral(a,s));const span=f.start.distanceTo(f.goal),dyaw=angle(f.yaw,this.yaw),dur=stopSettleDuration(span,dyaw,f.initialLift);f.age+=dt;const u=cl(f.age/dur);f.p.lerpVectors(f.start,f.goal,sm(u));f.lift=stopSettleLift(u,f.initialLift,span,dyaw);f.pitch*=Math.exp(-dt*24);if(Math.abs(f.pitch)<.1)f.pitch=0;f.yaw=chase(f.yaw,this.yaw,dt*16);if(u>=1){f.p.copy(f.goal);f.mode='plant';f.lift=0;f.pitch=0;f.yaw=this.yaw;f.heel=false;f.serial++}}else{f.lift=0;f.pitch*=Math.exp(-dt*24);if(Math.abs(f.pitch)<.1){f.pitch=0;f.heel=false;}f.yaw=alignStoppedPlantedYaw(f.yaw,this.yaw,dt);}}
  }
  this.walking=moving;this.phase=Number.isFinite(this.phase)?mod(this.phase):mod(ph0);
 }
 private restoreVerticalSteelBase(){
  if(!this.verticalSteelVisible)return;
  for(let i=0;i<VERTICAL_STEEL_BONES.length;i++)this.r.b[VERTICAL_STEEL_BONES[i]].quaternion.copy(this.verticalSteelCanonical[i]);
  this.verticalSteelVisible=false;
 }
 // The right shoulder girdle yields only the amount a committed active
 // wrist exceeds two-link reach. This keeps palm, grip and sleeve connected,
 // including the late raised guard; never stretch or translate the weapon.
 private seatChimeWrist(target:T.Vector3){
  const r=this.r,shoulder=r.b.armR,A=point(shoulder),B=point(r.b.elbowR),C=point(r.b.handR),delta=target.clone().sub(A),dist=delta.length();
  const d=Math.max(Math.abs(A.distanceTo(B)-B.distanceTo(C))+.00011,Math.min(A.distanceTo(B)+B.distanceTo(C)-.00011,dist));
  if(dist>0&&Math.abs(dist-d)>.0000005){shoulder.position.copy(shoulder.parent!.worldToLocal(A.addScaledVector(delta,(dist-d)/dist)));shoulder.updateWorldMatrix(true,true);this.shoulderCast=true;}
 }
 private bindVerticalSteel(a:Pawn,age:number,contactHilt?:{x:number;y:number;z:number},registered=false){
  const mix=sm(age/1.6)*sm((24-age)/5.2);
  if(mix<=0)return;
  const r=this.r,blade=r.b.blade,wrist=r.b.handR;
  for(let i=0;i<VERTICAL_STEEL_BONES.length;i++)this.verticalSteelCanonical[i].copy(r.b[VERTICAL_STEEL_BONES[i]].quaternion);
  this.verticalSteelVisible=true;
  const ray=a.cutPitch===undefined?ordinarySteel(a,age):fieldBlade(a,age);
  const yaw=Math.atan2(ray.dx,ray.dz),pitch=Math.asin(ray.dy);
  const sg=a.variant?1:-1,down=a.normalCut==='cleave';
  const palm=qy(a.attackYaw+sg*(age-8)*.082).multiply(qx(down?-.56-pitch*.46:-.38-pitch*.53))
   .multiply(new T.Quaternion().setFromAxisAngle(ONE,down ? .26+.12*sg : -.55+.16*sg));
  const offset=blade.position.clone().multiplyScalar(HERO_SCALE).applyQuaternion(palm);
  // On the hit's own presented frame, keep the solver's exact hilt also
  // when the player has already advanced a small post-contact KCC step.
  const at=contactHilt??ray,target=new T.Vector3(at.x,at.y,at.z).sub(offset);
  // Articulated hand, with the elbow leading at the right shoulder. If IK
  // can't reach the authored position, the blade never detaches from it.
  const wristAt=point(wrist).lerp(target,mix),oldWrist=worldq(wrist),oldBlade=worldq(blade);
  if(registered)this.seatChimeWrist(wristAt);
  chain(r,'armR','elbowR','handR',wristAt,new T.Vector3(-1.15,down?-.25:-.41,down?-.46:-.26).applyAxisAngle(Y,this.yaw));
  forceQ(wrist,oldWrist.slerp(palm,mix));
  // Use the actual folded/scaled distal socket before orienting the weapon.
  // Its local angle is not the nominal rest blade at an intermediate fold.
  const tip=blade.worldToLocal(point(r.named['moss.hero.knife.tip'])).multiply(blade.scale);
  const shaft=v3(r.station.bladeLeaf).sub(v3(r.station.blade)).multiply(blade.scale);
  const unfolded=sm((age-2.25)/2.25)*sm((20-age)/4.6);
  const axis=shaft.normalize().lerp(tip.normalize(),unfolded).normalize();
  const oriented=qy(yaw).multiply(qx(-pitch)).multiply(new T.Quaternion().setFromAxisAngle(ONE,bladeBank(a.normalCut,a.variant,age)))
   .multiply(new T.Quaternion().setFromUnitVectors(axis,ONE));
  forceQ(blade,oldBlade.slerp(oriented,mix));
 }
 /** Orient the real open, scaled blade around its attached wrist. No blade
  * length/scale is set here. The held torso does not stall a live cutting ray. */
 private bindFlatSteel(a:Pawn,age:number,contactGrip?:{x:number;y:number;z:number},seat=false){
  const r=this.r,l=a.cutPitch===undefined?ordinarySteel(a,age):fieldBlade(a,age),sg=a.variant?1:-1;
  const palm=qy(a.attackYaw+sg*(age-8)*.112).multiply(qx(-.38)).multiply(new T.Quaternion().setFromAxisAngle(ONE,sg*.12));
  const at=contactGrip??l,grip=new T.Vector3(at.x,at.y,at.z),offset=r.b.blade.position.clone().multiplyScalar(HERO_SCALE).applyQuaternion(palm);
  grip.sub(offset);if(seat)this.seatChimeWrist(grip);
  chain(r,'armR','elbowR','handR',grip,new T.Vector3(-.96,-.27,-.03).applyAxisAngle(Y,this.yaw));
  forceQ(r.b.handR,palm);
  const working=r.b.blade.worldToLocal(point(r.named['moss.hero.knife.tip'])).multiply(r.b.blade.scale).normalize();
  const bank=sg*kc([[0,.25],[5,.64],[8,-.27],[12,-.69],[24,-.15]],age);
  forceQ(r.b.blade,qy(Math.atan2(l.dx,l.dz)).multiply(qx(-Math.asin(l.dy)))
    .multiply(new T.Quaternion().setFromAxisAngle(ONE,bank)).multiply(new T.Quaternion().setFromUnitVectors(working,ONE)));
 }
 update(S:GameState,force=false){
  const a=practiceTradeDraw(S),change=Math.hypot(a.x-this.x,a.z-this.z);
  const j=S.journey,dockStep=!!j?.transition?.moonQuay,quayHelm=moonHelmWeight(S);
  const onQuay=!!this.child&&(dockStep||quayHelm>0||j?.region==='land'&&j.island==='moon-shell'&&nearMoonQuay(a.x,a.z,.48));
  const quay=onQuay?(this.moonQuay??=new MoonQuayFeet(this.r,HERO_SCALE)):null;
  if(dockStep)quay?.begin(S,this.ft);else if(quay)quay.done(S,quayHelm);else this.moonQuay?.off();
  let arrival=false;
  if(this.epoch!==S.epoch||change>1.8){
   // A real nearby take-off or landfall can change the physics layer, not
   // the currently displayed pose. Imports, respawns and jumps across the
   // map still reset outright, including all gameplay/sole-contact state.
   const near=this.epoch>=0&&change<.42;
   const real=(test:(e:GameState['events'][number])=>boolean)=>S.events.some(e=>
    e.epoch===S.epoch&&S.tick-e.tick>=0&&S.tick-e.tick<9&&test(e));
   const lift=near&&S.journey?.travel==='glide'&&real(e=>e.kind==='glide-start');
   arrival=near&&S.journey?.travel==='foot'&&real(e=>e.kind==='glide-end'||e.kind==='landfall'&&e.landfall?.via==='boat');
   this.init(a,S,!!lift||arrival);
  }
  if(this.tick===S.tick&&!force)return;const dt=this.tick<0?1/60:cl((S.tick-this.tick)/60,0,.10);this.tick=S.tick;
  if(this.shoulderCast){this.r.b.armR.position.copy(this.rightShoulderRest);this.shoulderCast=false;}
  const windSeat=activeWindRest(S);
  const moonSeat=a.phase==='rest'&&S.journey?.island==='moon-shell'&&S.journey.region==='land'?S.fishingApproach:undefined;
  if(moonSeat)beginFishingFeet(this.r,S.epoch,a.actionId);
  const registered=chimeFrameRoot(S),decision=storyDecision(S);
  const impactOrigin=(age:number)=>{if(!decision||decision.action!==a.actionId)return;const l=ordinarySteel(a,age);return {x:l.x+decision.x-a.x,y:l.y+decision.y-a.y,z:l.z+decision.z-a.z};};
  const footfalls=this.sprintFootfalls;footfalls.tick=S.tick;footfalls.epoch=S.epoch;footfalls.mask=0;
  const r=this.r,t=S.elapsed,v=a.phase,was=this.prev,dist=Math.hypot(a.x-this.x,a.z-this.z);this.x=a.x;this.z=a.z;
  // Optional v1 travel extension. Root altitude already *includes* the deck or glider height.
  const mode=(a as Pawn&{locomotion?:'ground'|'helm'|'glide'}).locomotion??'ground',helm=mode==='helm',glide=mode==='glide',vehicle=helm||glide,disembark=this.travel!=='ground'&&!vehicle;
  this.travel=mode;this.helm=le(this.helm,helm?1:0,1-Math.exp(-dt*18));this.kite=le(this.kite,glide?1:0,1-Math.exp(-dt*20));
  if(was!==v)this.born=0;else this.born+=dt;this.prev=v;
  if(v==='dodge'&&was!=='dodge')this.lockedYaw=a.yaw;
  const desired=(v==='attack'?a.attackYaw:v==='dodge'?this.lockedYaw:a.yaw);const oldYaw=this.yaw;
  this.yaw=vehicle?desired:chase(this.yaw,desired,dt*(v==='attack'?22:v==='dodge'?38:17));this.bank=le(this.bank,cl(angle(oldYaw,this.yaw)/(dt||1)/12,-1,1),1-Math.exp(-dt*14));
  r.world.position.set(a.x,a.y+(glide?thermalLift(S)+(cliffHeldUnfold(S)?.offsetY??0):0),a.z);r.world.rotation.y=this.yaw;r.world.visible=true;r.world.updateMatrixWorld(true);
  this.speed=le(this.speed,(v==='dodge'?0:a.speed)||0,1-Math.exp(-dt*18));
  if(a.hitFlash>0){for(let k=S.events.length-1;k>=0;k--){const e=S.events[k];if(e.target==='hero'&&e.kind==='hurt'){r.hitAt.value.set(e.x,e.y,e.z);break}}} 
  // Block is emitted by the defender. A foe rejecting our blade is NOT a held-guard response.
  // Read only the actual contact in this guard action; never replay an old pulse after release, parry or reload.
  if(S.events.length){const last=S.events[S.events.length-1].id;for(let k=S.events.length-1;k>=0;k--){const e=S.events[k];if(e.id<=this.guardEvent)break;
   if(e.epoch===S.epoch&&e.kind==='block'&&e.source==='hero'&&v==='guard'&&S.tick-e.tick<=a.phaseT){
    this.guardContact=e.tick;this.guardAction=a.actionId;break}}this.guardEvent=last}
  const guardAge=S.tick-this.guardContact;
  const load=v==='guard'&&a.actionId===this.guardAction&&guardAge>=0&&guardAge<13?1-sm((guardAge-2)/10):0;
  const shieldRebound=windShieldRebound(S,a)??bellSkirtRebound(S,a);
  let hitAge=a.progress||0;
  const verticalSteel=a.phaseDuration===24&&(a.normalCut==='rising'||a.normalCut==='cleave');
  let contactHilt:{x:number;y:number;z:number}|undefined;
  if(a.poseHold>0&&v==='attack'&&!shieldRebound){
   const recent=S.events.slice().reverse().find(e=>e.epoch===S.epoch&&e.source==='hero'&&(e.kind==='hit'||e.kind==='interrupt'||verticalSteel&&e.kind==='blade-cover'&&e.bladeActionId===a.actionId)&&S.tick-e.tick<6);
   // When one cut crossed two bodies in this step, end at its later surface.
   const ev=recent&&recent.bladeActionId===a.actionId?(pairedMoonEdges(S,recent.tick)?.[1]??recent):recent;
   const id=ev?.id??(-2-a.actionId);
   if(this.heldEvent===id){
    this.yaw=this.heldYaw;r.world.rotation.y=this.yaw;r.world.updateMatrixWorld(true);
    // The body's impact hold remains. The still-damaging edge takes the next
    // true ray instead of taking two simulation steps in one visible jump.
    if(a.phaseDuration===24&&a.phaseT>=6&&a.phaseT<=11){
     if(verticalSteel){this.restoreVerticalSteelBase();this.bindVerticalSteel(a,a.phaseT,impactOrigin(a.phaseT),!!decision||!!isMapleDuet(S));}
     else this.bindFlatSteel(a,a.phaseT,impactOrigin(a.phaseT),!!decision||!!isMapleDuet(S));
     r.world.updateMatrixWorld(true);
    }
    r.hit.value=cl(a.hitFlash/.11);return;
   }
   // Compute the actual contacting tick before holding it; never freeze the precontact silhouette.
   this.heldEvent=id;this.heldYaw=this.yaw;if(ev)hitAge=cl((ev.bladeActionId===a.actionId&&ev.bladeContactAge!==undefined?ev.bladeContactAge:a.phaseT-(S.tick-ev.tick))/Math.max(1,a.phaseDuration));
   if((a.normalCut==='cleave'||a.normalCut==='flat')&&ev?.tick===S.tick&&ev.bladeActionId===a.actionId)contactHilt=ev.bladeHilt;
  }else this.heldEvent=-1;
  // An ordinary blade can meet the bronze on a substep between two integer poses.
  // Present that exact steel and hilt on the strike's own frame, not a shifted next pose.
  let bronzeGrip:typeof contactHilt;
  if(decision){
   let ev;for(let i=S.events.length-1;i>=0;i--){const e=S.events[i];if(e.tick!==S.tick)break;
    if(e.bladeActionId===a.actionId&&(e.bladeHilt||e.kind==='block'&&e.source==='boss'&&e.bladeContactAge!==undefined)){ev=e;break;}}
   // A rejected cut still touched the visible skin. Draw the witnessed wrist even
   // without hit-stop or damage; never manufacture a hit to pose a shielded contact.
   if(ev?.kind==='block'&&ev.bladeContactAge!==undefined)hitAge=ev.bladeContactAge/a.phaseDuration;
   bronzeGrip=contactHilt=ev?.bladeHilt??impactOrigin(ev?.bladeContactAge??a.phaseT);
  }
  if(registered){const ray=ordinarySteel(a,a.phaseT);
   bronzeGrip=contactHilt={x:ray.x+registered.x-a.x,y:ray.y+registered.y-a.y,z:ray.z+registered.z-a.z};
  }
  if(v==='attack'&&a.normalCut&&S.journey?.island==='purple-bell'&&S.journey.region==='land'){
   for(let i=S.events.length-1;i>=0;i--){const e=S.events[i];if(e.tick!==S.tick)break;
    if(e.epoch===S.epoch&&e.kind==='chime-strike'&&e.bladeActionId===a.actionId&&e.bladeContactAge!==undefined){
     hitAge=e.bladeContactAge/a.phaseDuration;bronzeGrip=contactHilt=e.bladeHilt;break;}
   }
  }
  if(shieldRebound){
   hitAge=shieldRebound.age/a.phaseDuration;
   if(shieldRebound.dt===0)bronzeGrip=contactHilt=shieldRebound.event.bladeHilt;
  }
  const inAir=glide||!helm&&!a.grounded&&a.y>.045&&v!=='dodge'&&v!=='dead';this.airMix=le(this.airMix,inAir?1:0,1-Math.exp(-dt*(inAir?13:21)));
  if((was==='dodge'&&v!=='dodge'||this.airborne&&!inAir||disembark))for(const s of sides){const f=this.ft[s];f.mode='plant';f.lift=0;f.pitch=0;f.p.copy(this.neutral(a,s));f.yaw=this.yaw;f.serial++}
  // Bench is real geometry with seat top y=.385 and front edge z=-.015. The actor root
  // remains at the post-KCC support point; only the hips sit back over the front rail.
  const arrived=S.journey?sm(1-(Math.max(0,a.speed-.11))/.95):sm((.47-Math.hypot(a.x-6.28,a.z-.15))/.34);
  const seat=v==='rest'?(moonSeat?sm((a.phaseT-gatherTick(moonSeat))/14):sm((a.phaseT-(windSeat?18:12))/16))*sm((a.phaseDuration-a.phaseT)/(windSeat?WIND_REST.standTicks:16))*arrived:0;
  this.sitting=v==='rest'?seat:Math.max(0,this.sitting-dt*5.5);
  const seated=this.sitting;
  const teaAge=S.tick-(a.drinkTick??-10000);const sip=!vehicle&&['idle','walk','rest'].includes(v)&&teaAge>=0&&teaAge<24?kc([[0,0],[6,.85],[9,1],[15,1],[23,0]],teaAge):0;
  const gesture:CourierBand=vehicle?(helm?'helm':'glide'):v==='dead'||v==='hurt'||v==='dodge'||v==='attack'||v==='guard'||v==='charge'||v==='rest'?v:inAir?'air':sip>.001?'sip':'explore';
  // A displayed up-cut or cleave bound this chain after the canonical
  // solve. Read what the player actually saw BEFORE restoring the solver.
  // Mid-swing geometry is still re-authored, never used as the next target.
  this.handoff.begin(gesture,dt,a.phaseT,arrival);
  this.restoreVerticalSteelBase();
  r.b.blade.position.copy(this.bladeRest);
  const walks=(v==='walk'||(v==='idle'&&a.speed>=STOP_BRAKE_CUTOFF_SPEED)||v==='attack'||v==='rest'&&a.phaseT<28)&&dist>.00035&&a.grounded;
  this.airborne=inAir;
  if(quay&&dockStep){for(const s of sides)quay.step(S,s,this.ft[s]);this.walking=false;}
  else if(helm){for(const s of sides){const g=sgn(s),f=this.ft[s];f.mode='plant';f.lift=0;
    // Close the step on the deck by rotating over its real contact point,
    // rather than replacing an airborne toe's rotation in a single frame.
    f.pitch*=Math.exp(-dt*23);if(Math.abs(f.pitch)<.1)f.pitch=0;
    f.heel=f.pitch<0;f.yaw=chase(f.yaw,this.yaw,dt*19);
    f.p.copy(this.neutral(a,s)).add(new T.Vector3(g*.064,0,g*.061).applyAxisAngle(Y,this.yaw))}this.walking=false}
  else if(v!=='dodge'&&!inAir)this.tickFeet(a,dt,dist,walks,!!this.child&&!vehicle&&a.grounded&&sip===0&&seated<.0001&&(v==='walk'||v==='idle'),sip===0&&seated<.0001&&hasGroundSprint(S));
  // Ordinary ground travel alone. All authored guard, attack, drinking, roll, seat and vehicle poses keep their branch.
  const free=!!this.child&&!vehicle&&!inAir&&a.grounded&&sip===0&&seated<.0001&&(v==='walk'||v==='idle');
  let ph=mod(this.phase),step=Math.cos(TAU*ph),wave=Math.sin(TAU*ph),amp=vehicle?0:cl(this.speed/2.28),br=Math.sin(t*2.85);
  const attack=v==='attack',heavy=attack&&a.phaseDuration===29,charging=v==='charge',guard=v==='guard',hurt=v==='hurt',dead=v==='dead',roll=v==='dodge',u=cl(hitAge),handed=a.variant?-1:1;
  const cut=attack?kc([[0,-.22],[.23,-1],[.33,-.1],[.49,1],[.64,.86],[1,0]],u)*handed:0;
  const loadCharge=charging?sm((a.phaseT+2)/14):heavy?kc([[0,1],[.26,1],[.45,.20],[.67,0],[1,0]],u):0;
  const downCut=heavy?kc([[0,0],[.27,0],[.45,1],[.57,.88],[.80,.2],[1,0]],u):0;
  const tuck=roll?kc([[0,.10],[.13,.55],[.31,1],[.65,1],[.84,.49],[1,.10]],u):0;
  const recoil=hurt?Math.sin(Math.PI*Math.max(.02,u))**.62:0;
  const turn=cl(this.bank,-1,1),osc=(amp*step),lift=amp*.022*Math.cos(4*Math.PI*(ph-.015)); 
  r.b.roll.position.copy(this.rollBase);rot(r,'roll',roll?kc([[0,0],[.10,8],[.27,68],[.47,163],[.68,269],[.86,338],[1,360]],u):dead?72*sm(u):0,0,roll?-10*Math.sin(Math.PI*u):dead?14*sm(u):0);
  r.b.hips.position.copy(this.hipBase).add(new T.Vector3(.018*osc,-.046-.066*amp+lift-(guard?.086+load*.052:0)-.047*Math.abs(cut)-.047*recoil-.085*tuck-.102*loadCharge-.087*downCut-.143/HERO_SCALE*seated-.082*this.helm-.035*this.kite,.004-.266/HERO_SCALE*seated));
  rot(r,'hips',2+amp*3-4*recoil-4*seated,6.8*osc+7*cut,2.5*wave*amp);
  if(moonSeat||windSeat){r.b.hips.position.z-=((moonSeat?fishingStone.hipsBack:WIND_REST.hipsBack)-.266)*seated/HERO_SCALE;r.b.hips.rotation.x*=1-seated;r.b.hips.rotation.z*=1-seated;}
  rot(r,'spine',6+7*amp+(guard?13-10*load:0)+7*Math.abs(cut)-22*recoil+22*tuck-8*loadCharge+21*downCut+20*seated+11*this.helm+16*this.kite, -8.2*osc+17*cut-16*loadCharge+8*downCut,-4*turn+3*wave*amp-9*turn*this.kite);
  rot(r,'chest',2+4*amp+(guard?5-7*load:0)-11*recoil+17*tuck-12*seated+.9*br,-7.6*osc+24*cut,3.5*turn-4*recoil);
  // A side glance (~17 degrees at full profile), physical aperture, and separate cheek keep the true E/W distinct from the back.
  const glance=-Math.sign(Math.sin(this.yaw))*Math.abs(Math.sin(this.yaw))**3*(attack?6:18);
  rot(r,'head',-5-7*amp-4*Math.abs(Math.sin(this.yaw))+10*tuck-10*recoil+8*seated-9*this.kite,glance-14*cut+5*osc+5*sip,4*turn-5*tuck+.8*br-4*sip);
  if(this.child&&sip>0){
   // Advance the left shoulder as the hand crosses the chest, then turn the chin back to the cup. This is body-relative for every facing.
   r.b.chest.rotateY(-32*sip*RAD);r.b.head.rotateY(34*sip*RAD);r.b.head.rotateX(18*sip*RAD);
  }
  rot(r,'capeShoulder',-4-10*amp-8*tuck-10*seated-18*this.kite,3*osc-7*cut,3*turn);rot(r,'capeMid',-3-13*amp-8*tuck-11*seated-22*this.kite+4*Math.sin(4*Math.PI*ph-.7)*amp,5*Math.sin(TAU*ph-.6)*amp-9*cut-7*turn,3*wave*amp);
  rot(r,'capeTip',-2-6*amp+8*Math.sin(4*Math.PI*ph-1.3)*amp+2*br,5*Math.sin(TAU*ph-1.1)*amp-5*turn);for(const s of sides){
   const g=sgn(s);rot(r,'cape'+s,-3-4*amp+g*5*wave*amp+2*br,g*(1+3*amp)+3*turn,g*(1+4*amp));rot(r,'lapel'+s,2+amp*5,5*g+4*cut,g*(2+4*amp));
   rot(r,'arm'+s,(-8+g*(42*step+8*wave))*amp+(guard?-49+9*load:0)+(-68-9*g)*tuck+10*recoil,g*3*amp,g*(8+7*amp+8*tuck));
   rot(r,'elbow'+s,-13-amp*(29-g*13*step)-(guard?56+21*load:0)-59*tuck-18*recoil,3*g*amp,0);
   rot(r,'hand'+s,-3-4*amp-7*tuck,g*4*amp);
  }
  if(free){
   const walk=sm(this.speed/2.65),run=sm((this.speed-3.22)/1.17),rotor=step+.12*wave,
    trough=-Math.cos(4*Math.PI*(ph-.01)),pitch=.35+3.10*run;
   // An open child's stride: carry the pelvis over the bearing heel, not
   // permanently below it in a sneak. The leg solver still owns sole contact.
   // Keep a small relaxed bend at idle and a little more give in an actual run.
   r.b.hips.position.copy(this.hipBase).add(new T.Vector3(.015*walk*wave,-.022-.016*walk-.045*run+(.010+.006*run)*walk*trough,.000));
   rot(r,'hips',.35+1.35*run,4.8*walk*step,1.6*walk*wave);
   rot(r,'spine',pitch,-4.6*walk*step,.85*walk*wave-1.15*turn);
   rot(r,'chest',.30+1.7*run+.35*br,-4.2*walk*step,1.35*turn-.48*walk*wave);
   rot(r,'head',.10-2.0*run-.50*walk*trough,-Math.sign(Math.sin(this.yaw))*Math.abs(Math.sin(this.yaw))**3*7+1.6*walk*step,.7*turn-.5*walk*wave+.35*br);
   for(const s of sides){const g=sgn(s);
    // Hands pass the hip, rather than both hovering in front of the coat.
    // Heel strike and the opposite shoulder advance on the same phase.
    rot(r,'arm'+s,14+g*(28+10*run)*rotor*walk-4*run,g*1.2*walk,g*(7.5+1.4*walk));
    rot(r,'elbow'+s,-9-4*walk-17*run+g*(4+7*run)*walk*step,g*1.6*walk,0);
    rot(r,'hand'+s,-2-2.2*walk,g*2*walk);
   }
  }
  // Tail when moving +Z lifts toward -Z. Downward rear bone rotates about +X when trailing, hence inverted relative to the leg pitch.
  for(const s of ['capeShoulder','capeMid','capeTip','capeL','capeR'])r.b[s].rotation.x*=-1;
  this.handoff.upper();
  // Roll floor clearance sees the *actual blended* arm pose, not the target.
  if(roll)this.handoff.wrists();
  r.world.updateMatrixWorld(true);
  if(roll||dead||inAir){
   for(const s of sides){const g=sgn(s);rot(r,'thigh'+s,-(79+13*g)*tuck-(30+g*13)*this.airMix+this.kite*(24+g*5),0,5*g*tuck+g*(5+9*this.kite)*this.airMix);rot(r,'shin'+s,(129+6*g)*tuck+(53+g*12)*this.airMix);rot(r,'boot'+s,-35*tuck-22*this.airMix)}
   this.handoff.unloadedLegs();
   r.world.updateMatrixWorld(true);
   if(roll){let minimum=Infinity;for(const [n,margin] of [['head',.17],['hips',.11],['shinL',.07],['shinR',.07],['bootL',.09],['bootR',.09]] as [string,number][]){minimum=Math.min(minimum,point(r.b[n]).y-margin*HERO_SCALE)}
    const liftFix=Math.max(0,a.y-minimum,this.child?.floorLift(S)??0);r.b.roll.position.y+=liftFix/HERO_SCALE;r.world.updateMatrixWorld(true)}
  }else{
   const goals:Record<string,{ank:T.Vector3,q:T.Quaternion,fw:T.Vector3}>={};let drop=0,landing=0;
   for(const s of sides){const f=this.ft[s],cy=(f.heel?-.099:.199),pivotLocal=new T.Vector3(.15*sgn(s),.008,cy),fq=qy(f.yaw).multiply(qx(f.pitch*RAD));if(!walks&&f.pitch===0)f.heel=false;
    const pivot=f.p.clone().add(pivotLocal.clone().sub(center(s)).multiplyScalar(HERO_SCALE).applyAxisAngle(Y,f.yaw));pivot.y=a.y+f.lift;
    if(quay)pivot.y=quay.height(S,s,pivot,pivotLocal,fq,f,dt);
    else if(free&&S.journey?.island==='moon-shell'&&S.journey.region==='land'&&onMoonTerrace(a)){
     this.terraceFoot??=new SoleSurfaceContact(r,HERO_SCALE,terraceCap(p=>terraceGround('moon-shell',p)));
     const contact=this.terraceFoot.bearing(s,pivot,pivotLocal,fq,null,false,-Infinity);
     if(Number.isFinite(contact))pivot.y=(f.mode==='plant'?contact:Math.max(pivot.y,contact+f.lift))+.0006;
    }
    else if(free&&S.journey?.island==='purple-bell'&&S.journey.region==='land'&&nearPurpleStone(a)){
     this.purpleStoneFoot??=new SoleSurfaceContact(r,HERO_SCALE,purpleStoneCap);
     const contact=this.purpleStoneFoot.bearing(s,pivot,pivotLocal,fq,null,false,-Infinity);
     if(Number.isFinite(contact))pivot.y=(f.mode==='plant'?contact:Math.max(pivot.y,contact+f.lift))+.0006;
    }
    const ank=pivot.add(v3(r.station['boot'+s]).sub(pivotLocal).multiplyScalar(HERO_SCALE).applyQuaternion(fq));
    const windPlant=windSeat&&windBenchFoot(r,s,ank,fq,a.phaseT);
    const bearing=moonSeat?fishingFoot(r,s,ank,fq,a.phaseT,moonSeat):windPlant||f.mode==='plant';
    if(windPlant){
     const boot=r.station['boot'+s],mid=center(s);
     f.mode='plant';f.lift=f.pitch=f.yaw=0;
     f.p.set(ank.x+(mid.x-boot[0])*HERO_SCALE,a.y,ank.z+(mid.z-boot[2])*HERO_SCALE);
    }
    if(moonSeat&&a.phaseT>=gatherTick(moonSeat)){f.mode='plant';f.lift=f.pitch=0;f.yaw=moonSeat.yaw;f.p.set(ank.x+Math.sin(f.yaw)*.045*HERO_SCALE,a.y,ank.z+Math.cos(f.yaw)*.045*HERO_SCALE);}
    const upper=r.b['thigh'+s],up=point(upper),L=(v3(r.station['thigh'+s]).distanceTo(v3(r.station['shin'+s]))+v3(r.station['shin'+s]).distanceTo(v3(r.station['boot'+s])))*HERO_SCALE-(free?.009:.001);
    const hd=(up.x-ank.x)**2+(up.z-ank.z)**2,maxRise=Math.sqrt(Math.max(.001,L*L-hd));
    if(bearing)drop=Math.max(drop,up.y-ank.y-maxRise);
    else if(free&&f.mode==='swing'&&f.heel){
     // Begin bearing on the incoming heel as it descends. Without preparing
     // the pelvis, a long step locks both boots in one tick and makes the
     // head visibly bounce. The prospective contact subtracts the remaining
     // lift; only the two-link support height is anticipated, not the foot.
     const u=cl((mod(this.phase+(s==='R'?.5:0))-f.u0)/Math.max(.001,1-f.u0));
     landing=Math.max(landing,(up.y-ank.y+f.lift-maxRise)*sm((u-.57)/.38));
    }
    const fw=new T.Vector3(.085*sgn(s),0,1).applyAxisAngle(Y,this.yaw);
    goals[s]={ank,q:fq,fw:moonSeat?fishingKnee(fw,ank,moonSeat,s):fw};
   }
   this.suspension+=cl(cl(Math.max(drop,landing*(1-sm((this.speed-3.13)/1.08))),0,.115)-this.suspension,-dt*1.28,dt*1.84);
   // A fast turn can instantaneously extend a planted leg. Yield the hips to
   // its actual reach this tick rather than letting the IK pull a fixed boot
   // toward the knee. Recovery upward remains eased; neither foot is moved.
   if(free||moonSeat)this.suspension=Math.max(this.suspension,drop);
   if(this.suspension>.0001){r.b.hips.position.y-=this.suspension/HERO_SCALE;r.b.hips.updateWorldMatrix(true,true)}
   if(moonSeat)bearOnFishingStone(r,seated);
   if(windSeat)bearOnWindBench(r,seated);
   const clampStopAnkle=(!walks||v==='idle')&&!moonSeat&&!windSeat&&!quay&&!helm;
   for(const s of sides){const go=goals[s];chain(r,'thigh'+s,'shin'+s,'boot'+s,go.ank,go.fw);applySafeAnkleOrientation(r.b['boot'+s],go.q,clampStopAnkle)}
  }
  const ordinaryAge=u*24, cutStyle=attack&&!heavy?a.normalCut:undefined;
  const sweepUp=cutStyle==='rising', sweepDown=cutStyle==='cleave';
  // Canonical flat pose; vertical cuts bind their live physical arcs below.
  // Do not seed that layer or any subsequent move from a displayed flourish.
  const flourish=(sweepUp||sweepDown)&&!((a.phaseT>=6&&a.phaseT<=11)||(ordinaryAge>=6&&ordinaryAge<=11));
  const lead=flourish?kc(ORDINARY_LEAD,ordinaryAge):0;
  const leave=flourish?sm((ordinaryAge-11.2)/4.65)*sm((22.4-ordinaryAge)/6.4):0;
  // The offhand can read differently in contact because it holds no blade.
  const freeHand=(sweepUp||sweepDown)?sm((ordinaryAge-.3)/3.4)*sm((23.2-ordinaryAge)/4.9):0;
  if(attack&&!heavy){
   const s='R',hand=vcurve([[0,[-.34,1.02,.17]],[.19,[-.44,1.26,-.054]],[.33,[-.06,1.15,.357]],[.49,[.055,1.08,.297]],[.69,[-.094,1.02,.225]],[1,[-.328,.89,.155]]],u);
   if(a.variant){hand.x=-.25-(hand.x+.25)*.56;hand.z+=.025}
   if(lead||leave){
    if(sweepUp){
     hand.x+=-.065*lead+.105*leave;hand.y+=-.30*lead+.235*leave;hand.z+=.085*lead+.055*leave;
    }else{
     hand.x+=-.10*lead-.055*leave;hand.y+=.30*lead-.175*leave;hand.z+=.045*lead+.185*leave;
    }
   }
   const age=u*24,sg=a.variant?1:-1,reg=sm((age-3.6)/2.4)*sm((15-age)/4);
   // During the six damaging ticks the *real palm* places the grip at the solver's (.26m) origin.
   // Solve the elbow to an attached wrist offset; never relocate the sword independently to chase an enemy.
   const target=localToWorld(r,hand),pole=new T.Vector3(-.96,-.27,-.03).applyAxisAngle(Y,this.yaw);
   const palmQ=qy(a.attackYaw+sg*(age-8)*.112).multiply(qx(-.38)).multiply(new T.Quaternion().setFromAxisAngle(ONE,sg*.12));
   const desiredGrip=new T.Vector3(a.x+.26*Math.sin(a.attackYaw),a.y+(a.cutPitch===undefined?ordinaryGrip(age)+raisedGrip(a,age):fieldGrip(age)),a.z+.26*Math.cos(a.attackYaw));
   if(bronzeGrip)desiredGrip.set(bronzeGrip.x,bronzeGrip.y,bronzeGrip.z);
   const wristOffset=v3(r.station.blade).sub(v3(r.station.handR)).multiplyScalar(HERO_SCALE).applyQuaternion(palmQ);
   target.lerp(desiredGrip.sub(wristOffset),reg);if(registered&&!verticalSteel)this.seatChimeWrist(target); chain(r,'arm'+s,'elbow'+s,'hand'+s,target,pole);
   if(reg>.0001)forceQ(r.b.handR,worldq(r.b.handR).slerp(palmQ,reg));
   const off=vcurve([[0,[.32,1.02,.18]],[.2,[.24,1.23,.24]],[.35,[.39,1.11,.07]],[.55,[.45,1.01,-.02]],[1,[.315,.88,.13]]],u);
   if(sweepUp){ off.x-=.105*freeHand;off.y-=.155*freeHand;off.z+=.106*freeHand; }
   if(sweepDown){ off.x+=.13*freeHand;off.y+=.035*freeHand+.15*lead;off.z-=.115*freeHand; }
   chain(r,'armL','elbowL','handL',localToWorld(r,off),new T.Vector3(.96,-.2,-.1).applyAxisAngle(Y,this.yaw));
  }
  // Heavy release is physically different from the ordinary flat sweep. Both hands raise the same existing
  // weapon, then converge on a steep chop toward the *stored ground* mark at tick 13. No damage is inferred here.
  let heavyPoint:T.Vector3|null=null;
  if(charging||heavy){const age=heavy?u*29:0;
   for(let i=S.events.length-1;heavy&&i>=0;i--){const e=S.events[i];if(e.epoch!==S.epoch)break;if(e.kind==='heavy-start'&&S.tick-e.tick<34){heavyPoint=new T.Vector3(e.x,e.y+.014,e.z);break}}
   const n=ONE.clone().applyAxisAngle(Y,a.attackYaw),baseMark=heavyPoint??new T.Vector3(a.x+.68*n.x,a.y+.055,a.z+.68*n.z),
    endY=baseMark.y+Math.sqrt(1.1814**2-.42**2),impactGrip=new T.Vector3(baseMark.x-.42*n.x,endY,baseMark.z-.42*n.z),
    wind=new T.Vector3(-.18,1.13+.10*loadCharge,.032).applyAxisAngle(Y,a.attackYaw).add(r.world.position),
    strike=heavy?kc([[0,0],[6,0],[10,.58],[13,1],[15,.94],[20,.56],[29,.03]],age):0,
    gp=wind.lerp(impactGrip,strike),qw=qy(a.attackYaw-.30+.30*strike).multiply(qx(-.95+.67*strike));
   for(const s of ['R','L'] as const){const g=sgn(s),offset=new T.Vector3(g*.015,-.047,.038).multiplyScalar(HERO_SCALE).applyQuaternion(qw),
    want=gp.clone().add(new T.Vector3(s==='L'?.056:0,s==='L'?-.021:0,s==='L'?-.062:0).applyAxisAngle(Y,a.attackYaw)).sub(offset);
    chain(r,'arm'+s,'elbow'+s,'hand'+s,want,new T.Vector3(g*.88,-.16,-.26).applyAxisAngle(Y,a.attackYaw));forceQ(r.b['hand'+s],qw)}
  }
  if(seated>.005&&!attack){for(const s of sides){const g=sgn(s),wrist=r.b['hand'+s],idle=point(wrist),knee=point(r.b['shin'+s]);
   const lap=knee.add(new T.Vector3(g*.018,.158+(.012*br),.015).applyAxisAngle(Y,this.yaw));
   chain(r,'arm'+s,'elbow'+s,'hand'+s,idle.lerp(lap,seated),new T.Vector3(g*.82,-.35,-.50).applyAxisAngle(Y,this.yaw))}}
  if(sip>.001){ // Only a successful, real tea use supplies drinkTick. Left-handed prop never alters the physical blade.
   if(this.child){
    // The registered smile is on the round child's face, forward of the earlier smaller head.
    // Aim the actual elbow+wrist using the existing left-palmed cup's lip; the drinking prop itself never teleports.
    const q=qy(this.yaw).multiply(qx(-.06-.18*sip));const pos=this.child.localMouth.clone().add(new T.Vector3(.003,0,.010));
    const mouth=r.b.head.localToWorld(pos),rim=new T.Vector3(-.006,.061,-.073).applyAxisAngle(X,-.30*sip)
      .add(new T.Vector3(.018,.081,.047)).add(r.named['moss.hero.palm.L'].position).multiplyScalar(HERO_SCALE).applyQuaternion(q);
    const wrist=mouth.sub(rim),joint=r.b.handL,follow=point(joint).lerp(wrist,sip);
    // A physical approach arc on the child's outside keeps the cup from cutting through the cheek on the way up.
    const wave=Math.sin(Math.PI*sip);follow.add(new T.Vector3(.071*wave,0,.090*wave).applyAxisAngle(Y,this.yaw));
    chain(r,'armL','elbowL','handL',follow,new T.Vector3(.85,-.35,.24).applyAxisAngle(Y,this.yaw));forceQ(joint,worldq(joint).slerp(q,sip));
   }else{
   const mouth=r.b.head.localToWorld(new T.Vector3(.047,.117,.27)),joint=r.b.handL,near=mouth.add(new T.Vector3(.022,-.082,.038).applyAxisAngle(Y,this.yaw)),target=point(joint).lerp(near,sip);
   chain(r,'armL','elbowL','handL',target,new T.Vector3(.94,-.20,.03).applyAxisAngle(Y,this.yaw));const qe=qy(this.yaw).multiply(qx(-.14-.45*sip));forceQ(joint,worldq(joint).slerp(qe,sip))}}
  // Both palms and the item sockets coincide, whether the boat is stopped or turning.
  // Arms use true two-link geometry; no hull, wheel, sail, ropes or new hero is generated here.
  if(vehicle){for(const s of sides){const g=sgn(s),weight=helm?this.helm:this.kite;
   const localGrip=helm?new T.Vector3(g*.19,.83+g*.035*turn,.24+g*.030*turn):new T.Vector3(g*.29,1.19-g*.07*turn,.10);
   const q=qy(this.yaw).multiply(qx(helm?-.85:-1.30)).multiply(new T.Quaternion().setFromAxisAngle(ONE,g*(helm?.27:.36)));
   const palmOff=new T.Vector3(g*.015,-.047,.038).multiplyScalar(HERO_SCALE).applyQuaternion(q);
   const wr=localGrip.applyAxisAngle(Y,this.yaw).add(r.world.position).sub(palmOff),joint=r.b['hand'+s],orig=point(joint);
   chain(r,'arm'+s,'elbow'+s,'hand'+s,orig.lerp(wr,weight),new T.Vector3(g*(helm?.70:1),helm?-.40:.19,-.30).applyAxisAngle(Y,this.yaw));
   forceQ(joint,worldq(joint).slerp(q,weight));}}
  if(!roll&&this.handoff.wrists())r.world.updateMatrixWorld(true);
  // The 6–11 tick damaging window uses the same signed sweep as the solver. No target seeking in this renderer.
  let bladeYaw=this.yaw-.50,elev=58,unfold=0,bladeBank=-.20;
  if(charging||heavy){const age=u*29,pointHeavy=heavyPoint??new T.Vector3(a.x+Math.sin(a.attackYaw)*.68,a.y+.055,a.z+Math.cos(a.attackYaw)*.68);
   if(charging){unfold=sm((a.phaseT+2)/8);bladeYaw=a.attackYaw-.64;elev=le(63,89,loadCharge);bladeBank=.6}
   else{const k=kc([[0,0],[6,0],[10,.53],[13,1],[15,.98],[18,.75],[24,.22],[29,0]],age),P=pointHeavy.sub(point(r.b.blade)),
      targetYaw=Math.atan2(P.x,P.z),targetElev=Math.atan2(P.y,Math.hypot(P.x,P.z))/RAD;
    bladeYaw=a.attackYaw-.64+angle(a.attackYaw-.64,targetYaw)*k;elev=le(82,targetElev,k);unfold=kc([[0,1],[18,1],[29,.0]],age);bladeBank=.61-.39*k}
  }else if(attack){const age=u*24,sg=a.variant?1:-1;bladeYaw=age>=6&&age<=11?ordinaryBladeYaw(a.attackYaw,a.variant,age):a.attackYaw+sg*kc([[0,-.32],[4,-1.16],[6,-.68],[11,1.02],[14,1.16],[19,.62],[24,-.39]],age);
   elev=kc([[0,49],[4,59],[6,6],[8,3],[11,4],[15,27],[20,42],[24,55]],age);
   if(a.flatShellPitch!==undefined&&a.normalCut==='flat')elev=le(elev,flatSteelTilt(a,age),sm((age-4)/2)*sm((15-age)/4));
   if(a.cutPitch!==undefined)elev=le(elev,fieldPitch(a.cutPitch,age),sm((age-4)/2)*sm((15-age)/4));
   unfold=kc([[0,0],[2,0],[5.8,1],[13.5,1],[20,.08],[24,0]],age);bladeBank=sg*kc([[0,.25],[5,.64],[8,-.27],[12,-.69],[24,-.15]],age);
   if(lead||leave){
    // Low backhand then raised recovery / tall wind-up then grounded finish.
    // The visible steel still uses the identical real sweep while it can hit.
    elev=cl(elev+(sweepUp?-47*lead+48*leave:36*lead-51*leave),-17,88);
    bladeYaw+=sg*(sweepUp?-.24*lead+.19*leave:.26*lead-.14*leave);
    bladeBank+=sg*(sweepUp?-.31*lead+.21*leave:.17*lead-.20*leave);
   }
  }else if(seated>0){bladeYaw=this.yaw+le(-.50,1.24,seated);elev=le(58,18,seated);bladeBank=le(-.20,.5,seated)}else if(guard){bladeYaw=this.yaw-.66+.17*load;elev=69+11*load;unfold=.18}
  else if(roll){bladeYaw=this.yaw-.46;elev=37;unfold=0}
  else if(free){const carry=sm(this.speed/2.85);bladeYaw=this.yaw-.50-1.40*carry;elev=58-31*carry;bladeBank=-.20-.14*carry;}
  // An extra fold opens longitudinally through the regular damage interval only. No enlarged hilt, grip, body or idle weapon.
  const extra=attack&&!heavy?sm((u*24-3)/3)*sm((16-u*24)/5):0;
  r.b.blade.scale.z=1+(PLAYER_REACH.ordinary/PLAYER_REACH.originalBlade-1)*extra;
  rot(r,'bladeLeaf',0,169*(1-unfold),0);
  const va=vaneAge(S);
  if(va>=0){
   const amt=easeVane((va+1)/12)*(1-easeVane((va-46)/13)),g=vaneGrip(va);
   for(const side of sides){
    const goal=side==='R'?new T.Vector3(g.x,g.y,g.z):new T.Vector3(.29,1.19,.10).applyAxisAngle(Y,a.yaw).add(new T.Vector3(a.x,a.y,a.z));
    const wrist=r.b['hand'+side],anchor=r.named['moss.hero.palm.'+side],q=worldq(wrist),target=point(anchor).lerp(goal,amt).sub(point(anchor).sub(point(wrist)));
    chain(r,'arm'+side,'elbow'+side,'hand'+side,target,new T.Vector3(sgn(side),-.45,-.32).applyAxisAngle(Y,a.yaw));forceQ(wrist,q);
   }
  }
  if(vehicle||va>=0){ // The one existing folded blade is carried at its actual sheath while both hands are occupied.
   const t=va>=0?1:helm?this.helm:this.kite,at=point(r.named['moss.hero.travel.sheath']),hand=r.b.handR;
   const bound=hand.worldToLocal(at);r.b.blade.position.lerp(bound,t);bladeYaw=this.yaw-2.63;elev=39;bladeBank=.82;
  }
  if(!roll){const ori=qy(bladeYaw).multiply(qx(-elev*RAD)).multiply(new T.Quaternion().setFromAxisAngle(ONE,bladeBank)).multiply(bladeRestToForward);forceQ(r.b.blade,ori)}else rot(r,'blade',-18,-36,-17);
  if(this.handoff.weapon())unfold=cl(1-r.b.bladeLeaf.quaternion.angleTo(OPEN_LEAF)/(169*RAD));
  if(verticalSteel)this.bindVerticalSteel(a,ordinaryAge,contactHilt,!!registered||!!decision||!!isMapleDuet(S));
  else if(attack&&!heavy&&a.normalCut==='flat'&&ordinaryAge>=6&&ordinaryAge<=11&&
     !registered&&(postPoseOrdinary(S)||!!decision||!!shieldRebound))
   this.bindFlatSteel(a,ordinaryAge,contactHilt,!!decision||!!isMapleDuet(S));
  const parcel=free&&a.speed<.45?bellPerformance(S):null;
  if(parcel){
   const age=S.tick-parcel.tick,w=sm((age-102)/20)*(1-sm((age-133)/5)),lower=sm((age-2)/14)*(1-sm((age-131)/7));
   // The folded blade points down beside the body while both hands tell the story, never through the gift.
   if(lower>0)forceQ(r.b.blade,worldq(r.b.blade).slerp(qy(this.yaw-.52).multiply(qx(55*RAD)).multiply(bladeRestToForward),lower));
   if(w>0){
    const d=new T.Vector3(parcel.actor.x-a.x,0,parcel.actor.z-a.z).normalize();
    r.b.chest.rotateY(-Math.sign(d.x||1)*.91*w);r.b.head.rotateY(Math.sign(d.x||1)*.65*w);
    r.world.updateMatrixWorld(true);
    const l=r.b.handL,palm=r.named['moss.hero.palm.L'],p=point(palm),q=worldq(l);
    const want=new T.Vector3(a.x+d.x*.34,a.y+.70,a.z+d.z*.19+.48);
    const wr=p.clone().lerp(want,w).sub(p.sub(point(l)));
    chain(r,'armL','elbowL','handL',wr,new T.Vector3(-d.x*.4,-.31,.84));forceQ(l,q);
   }
  }
  r.hit.value=cl(a.hitFlash/.12);r.brk.value=0;r.world.updateMatrixWorld(true);
  // Capture the actual planted heel, after both leg IK and pose handoffs.
  if(footfalls.mask&1)r.named['moss.hero.heel.L'].getWorldPosition(footfalls.points[0]);
  if(footfalls.mask&2)r.named['moss.hero.heel.R'].getWorldPosition(footfalls.points[1]);
  r.world.userData.motion={phase:v,gait:mod(this.phase),heading:this.yaw,feet:sides.map(s=>({side:s,mode:inAir?'flight':helm&&!dockStep?'deck':this.ft[s].mode,patch:this.ft[s].heel?'heel':'toe',ordinal:this.ft[s].serial,expected:p3(this.ft[s].p),lift:this.ft[s].lift})),fold:unfold,seated,sip,locomotion:mode};
 }
}
export class WardenPose{
 private epoch=-1;private tick=-1;private yaw=0;private ph=0;private x=0;private z=0;private torsoBase:T.Vector3;private hookRestQ=new T.Quaternion();private swing=0;private swingV=0;private lastHand=new T.Vector3();private lastHandV=new T.Vector3();private eventSeen=-1;private br=0;private hitSide=1;private lastDamage=false;private impact=0;private pushX=0;private pushZ=1;
 constructor(public r:PaperRig){r.world.scale.setScalar(WARDEN_SCALE);this.torsoBase=base(r,'core')}
 update(S:GameState,force=false){
  const a=S.boss,r=this.r;if(!a){r.world.visible=false;this.epoch=-1;return}
  if(this.epoch!==S.epoch||!r.world.visible){this.epoch=S.epoch;this.tick=-1;this.yaw=a.yaw;this.x=a.x;this.z=a.z;this.ph=0;this.swing=this.swingV=0;this.eventSeen=-1;this.lastDamage=false;this.impact=0;this.br=0;this.lastHand.set(0,0,0);this.lastHandV.set(0,0,0)}r.world.visible=true;
  if(this.tick===S.tick&&!force)return;const dt=this.tick<0?1/60:cl((S.tick-this.tick)/60,0,.1);this.tick=S.tick;
  for(const e of S.events){if(e.epoch===S.epoch&&e.id>this.eventSeen){if(e.target==='boss'&&e.source==='hero'){
     if(e.kind==='parry'||e.kind==='interrupt'){this.br=1;this.hitSide=e.nx===0?1:Math.sign(e.nx)}
     if(e.kind==='parry')this.lastDamage=false;
     else if(e.kind==='hit'||e.kind==='interrupt'){this.lastDamage=true;this.impact=1;this.pushX=e.nx;this.pushZ=e.nz;r.hitAt.value.set(e.x,e.y,e.z)}
    }this.eventSeen=e.id}}
  this.br*=Math.exp(-dt*3.5);r.hit.value=this.lastDamage?cl(a.hitFlash/.14):0;r.brk.value=this.br;
  const dirFixed=['windup','active'].includes(a.phase),old=this.yaw;this.yaw=chase(this.yaw,dirFixed?a.attackYaw:a.yaw,dt*(dirFixed?7:3.8));
  r.world.position.set(a.x,a.y,a.z);r.world.rotation.y=this.yaw;const t=S.elapsed,u=cl(a.progress||0),pass=a.phase,slam=S.bossMove!=='sweep',pol=a.variant?-1:1;
  const dist=Math.hypot(a.x-this.x,a.z-this.z);this.ph+=dist/.98;this.x=a.x;this.z=a.z;
  let speed=cl(a.speed/2.48),float=Math.sin(t*2.18),wave=Math.sin(this.ph*Math.PI),gust=3.2*float+9*speed,coil=0,open=.28+speed*.17,shell=0,lampReach=.23,cross=0,lean=3.4+speed*10,knee=0,head=0,headYaw=0,roll=0,bodyYaw=0,drop=0,fold=0,tilt=0,dropLamp=0;
  if(pass==='windup'){
   coil=sm(u);if(slam){open=le(.38,.12,coil);shell=coil;lampReach=le(.30,-.59,coil);lean=le(5,-13,coil);knee=le(0,.11,coil);head=le(0,-9,coil);gust+=14*coil;bodyYaw=-13*coil;tilt=-5*coil;}
   else{open=le(.4,.91,coil);shell=.34*coil;lampReach=le(.33,.65,coil);cross=-.84*coil*pol;lean=le(3,-6,coil);roll=6*coil*pol;headYaw=-21*coil*pol;bodyYaw=-25*coil*pol;gust+=22*coil}
  }else if(pass==='active'&&slam){
   const age=u*26;open=kc([[0,.13],[8,.89],[12,1],[18,.32],[23,.49],[26,.55]],age);shell=kc([[0,.76],[8,.22],[12,.09],[18,.56],[26,.31]],age);
   lampReach=kc([[0,-.60],[8,-.76],[12,-.69],[16,.24],[18,1.08],[21,.98],[26,.63]],age);
   lean=kc([[0,-13],[10,-19],[14,12],[18,41],[21,34],[26,19]],age);head=kc([[0,-7],[12,-13],[18,14],[26,9]],age);
   gust+=kc([[0,12],[10,49],[17,52],[19,-36],[24,-13],[26,-4]],age);drop=kc([[0,0],[14,0],[18,-.16],[26,-.06]],age);tilt=8*Math.sin(Math.PI*u); 
  }else if(pass==='active'){
   const age=u*18;open=kc([[0,.91],[5,.98],[10,1.03],[15,.86],[18,.69]],age);
   cross=pol*kc([[0,-.85],[4,-1],[8,0],[12,1.09],[15,1.14],[18,.86]],age);lean=12+7*Math.sin(Math.PI*u);bodyYaw=29*cross;roll=8*cross;headYaw=-10*cross;
   gust+=12+13*Math.sin(Math.PI*u);lampReach=.69+.30*Math.sin(Math.PI*u);drop=-.043;
  }else if(pass==='recover'){
   const ease=sm(u);open=le(slam?.55:.74,.28,ease);shell=le(slam?.31:.08,0,ease);lampReach=le(slam?.65:.62,.23,ease);lean=le(slam?20:14,3.4,ease);cross=slam?0:pol*.79*(1-ease);bodyYaw=23*cross;roll=5*cross;gust+=10*Math.sin(Math.PI*u*2)*(1-ease);drop=le(slam?-.07:0,0,ease)
  }else if(pass==='hurt'){
   const h=kc([[0,.62],[.14,1],[.38,.77],[1,0]],u);lean=-23*h;bodyYaw=16*this.hitSide*h;roll=10*this.hitSide*h;open=.33+.81*h;lampReach=.13-.38*h;drop=-.19*h;head=-14*h;gust+=31*h;fold=.65*h;
  }else if(pass==='dead'){
   const h=sm(u);lean=39*h;roll=-26*h;open=le(.65,.12,h);lampReach=.24-.65*h;drop=-.68*h;head=21*h;gust+=16*Math.sin(Math.PI*u)-12*h;fold=.82*h;
  }
  // A damaging edge physically folds the struck torso/near mantle. The local bruise is not a substitute for this recoil;
  // ordinary taps don't commandeer the actual AI clock or erase the shape of a simultaneous telegraph.
  const hit=this.impact*(pass==='dead'?1-sm(u/.30):1),sideHit=this.pushX*Math.cos(this.yaw)-this.pushZ*Math.sin(this.yaw),
    frontHit=this.pushX*Math.sin(this.yaw)+this.pushZ*Math.cos(this.yaw),over=pass==='dead'?sm(u):0;
  lean-=12*frontHit*hit;bodyYaw-=9*sideHit*hit;roll+=9*sideHit*hit;head+=5*frontHit*hit;drop-=.035*hit;open+=.110*hit;
  this.impact*=Math.exp(-dt*11.5);if(this.impact<.003)this.impact=0;
  const drift=cl(angle(old,this.yaw)/(dt||1),-3.0,3.0);
  r.b.core.position.copy(this.torsoBase).add(new T.Vector3(.031*wave*speed,drop+.038*float+.033*speed*Math.sin(this.ph*Math.PI*2)-knee,0));
  rot(r,'core',lean*.35+42*over,bodyYaw*.29,roll*.48-8*over+2.7*wave*speed);rot(r,'waist',lean*.37,bodyYaw*.37,roll*.31+drift*.95);rot(r,'sternum',lean*.28,bodyYaw*.34,roll*.23-drift*.60);
  rot(r,'neck',head*.65-lean*.28,headYaw*.33,-roll*.24);rot(r,'mask',head*.35-lean*.20,headYaw*.67+Math.sin(t*1.7)*1.8, -roll*.21);rot(r,'crown',-5+float*2,0,roll*.15);
  rot(r,'hem',-5-speed*9-gust*.13,bodyYaw*-.2+drift*4,.9*float+roll*.22);rot(r,'train',speed*9+gust*.35,bodyYaw*-.28+drift*3,roll*.43);
  for(const s of sides){const g=sgn(s);rot(r,'shoulderFold'+s,8+gust*.37,-g*(4+open*11-shell*6),g*(3+16*open-19*shell+Math.max(0,g*sideHit)*10*hit));rot(r,'mantle'+s,5+gust*.40+g*2*float,-g*(5+12*open-9*shell)+bodyYaw*-.17,g*(2+11*open-shell*15));rot(r,'outerWing'+s,3+gust*.40+5*Math.sin(t*3-.8+g*.24),g*open*14+drift*5,g*(5+open*12-fold*24));
   rot(r,'locks'+s,-2-gust*.13,bodyYaw*-.25+5*Math.sin(t*2+.25*g),g*(3+open*5));rot(r,'longLock'+s,gust*.25+3*Math.sin(t*2-.6),bodyYaw*-.24+drift*4,g*(open*5-fold*12));
   rot(r,'skirt'+s,8+gust*.31+g*4*wave*speed,bodyYaw*-.22+g*(3+open*8),g*(3+open*5+fold*8));rot(r,'skirtTail'+s,12+gust*.24+g*3*Math.sin(t*2.6+.7*g),g*(5+8*open)+drift*4.1,g*(4+6*open+11*fold));
   rot(r,'shoulder'+s,-9-10*open,0,g*(8+open*12));rot(r,'forearm'+s,-16-8*open,0,0);rot(r,'palm'+s,-5);
  }
  r.world.updateMatrixWorld(true);
  // Lamp wrist actually rises toward the head during the tell; then shoulder/elbow rotate the physical lantern from that stored pose into the strike.
  const h0=P3(-.536,1.569,.39),hRaise=P3(-.548,2.365,.245),hStrike=P3(-.28,1.388,.684);
  const lamp=lampReach>=0?v3(h0).lerp(v3(hStrike),cl(lampReach)):v3(h0).lerp(v3(hRaise),cl(-lampReach/.76));
  lamp.x+=cross*.389;lamp.y+=cross*.05;lamp.z+=Math.abs(cross)*.09;lamp.y-=dropLamp;
  chain(r,'shoulderR','forearmR','palmR',localToWorld(r,lamp),new T.Vector3(-.8,.17,-.3).applyAxisAngle(Y,this.yaw));
  const left=v3(P3(.54+open*.18,1.55+open*.43-.06*fold,.17-.23*open+.09*cross));chain(r,'shoulderL','forearmL','palmL',localToWorld(r,left),new T.Vector3(.86,.13,-.19).applyAxisAngle(Y,this.yaw));
  const hand=point(r.b.hook);if(this.lastHand.lengthSq()<1e-8)this.lastHand.copy(hand);
  if(dt>.0002){const hv=hand.clone().sub(this.lastHand).multiplyScalar(1/dt),acc=hv.clone().sub(this.lastHandV).multiplyScalar(1/dt);
   const tangent=new T.Vector3(Math.cos(this.yaw),0,-Math.sin(this.yaw));const impulse=cl(-acc.dot(tangent)*.16,-17,17);
   this.swingV+=(impulse-31*this.swing-6.0*this.swingV)*dt;this.swing=cl(this.swing+this.swingV*dt,-.58,.58);this.lastHand.copy(hand);this.lastHandV.copy(hv)}
  // Suspension remains globally downward. No light appears detached from its cage or follows a screen-space target.
  this.hookRestQ.copy(qy(this.yaw+cross*.22)).multiply(qx(gust*.0018)).multiply(new T.Quaternion().setFromAxisAngle(ONE,this.swing));forceQ(r.b.hook,this.hookRestQ);r.world.updateMatrixWorld(true);if(this.br>.004)r.b.palmR.getWorldPosition(r.braceAt.value);
  r.world.userData.motion={phase:pass,ability:S.bossMove,progress:u,shell,open,lanternPendulum:this.swing,clothLag:gust,damageFlash:r.hit.value};
 }
}
function P3(x:number,y:number,z:number):P{return[x,y,z]}
