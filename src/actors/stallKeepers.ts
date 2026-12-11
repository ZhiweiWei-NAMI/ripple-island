import {BellParcelPantomime} from './bellParcelPantomime.ts';
import {FrogFloatCatch} from './frogFloatCatch.ts';
/** Five existing trade sites have five distinct project-owned native characters. No shop, story step,
 * collider, hitbox or NPC behavior is fabricated. Only the owner's successful trade raises a handover. */
import {ApprenticePaper} from './apprenticePaper.ts';
import {keeperSpeech,keeperStand,type OpenKeeperSpeech} from '../game/npc-dialogue.ts';import {outer} from '../game/campaign-types.ts';
import * as T from 'three';import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js';import {vendorPacks} from './vendorPacks.ts';
import {originalSkin,idlePoseSampler,type NativeSkinSource} from './creatures.ts';import type {PaperRig} from './PaperRig.ts';import {chain,forceQ} from './pose.ts';import {groundHeight,siteOf} from '../islands/world.ts';import type {GameState} from '../game/contract.ts';
export const AKE_DEFAULT_YAW=-.25;
const who:Record<string,string>={'morning-moss':'ake','moon-shell':'frog','purple-bell':'bell','red-maple':'fox','wind-lantern':'apprentice'}, height:Record<string,number>={ake:1.05,frog:.99,bell:1.02,fox:1.05,apprentice:1.02};
const cache=new Map<string,NativeSkinSource>(),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),X=new T.Vector3(1,0,0);
const clappers=['ringer.0','ringer.1','ringer.2'] as const;
type BellStage=NonNullable<OpenKeeperSpeech['bellStage']>;
/** Continuous friendly greeting wave + smooth yaw facing for Ake while in active dialogue.
 * Outside dialogue, Ake remains at default stall yaw without turning at passersby or waving into empty air. */
class AkeGreeting {
 private readonly q=new T.Quaternion();
 private readonly e=new T.Euler();
 private readonly quiet=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 mix=0;
 phase=0;
 get reduced(){return this.quiet?.matches??false;}
 reset(){this.mix=0;this.phase=0;}
 face(talking:boolean,look:number){return talking?look:AKE_DEFAULT_YAW;}
 private turn(node:T.Object3D|undefined,x:number,y:number,z:number){
  if(node)node.quaternion.multiply(this.q.setFromEuler(this.e.set(x,y,z,'YXZ')));
 }
 apply(r:PaperRig,dt:number,talking:boolean,away:number){
  const target=talking?1:0;
  this.mix+=(target-this.mix)*(1-Math.exp(-dt*(talking?11.5:8.5)));
  if(!talking&&this.mix<.0015){this.mix=0;this.phase=0;return;}
  if(!this.reduced)this.phase=(this.phase+dt*Math.PI*2*1.38)%(Math.PI*4);
  const m=this.mix;
  if(this.reduced){
   this.turn(r.b['head.PEEK'],-.06*m,talking?away*.18:0,0);
   this.turn(r.b['upper_claw.R'],-.62*m,0,.28*m);
   this.turn(r.b['fore_claw.R'],-.36*m,.12*m,.16*m);
   return;
  }
  const w=Math.sin(this.phase),wLag=Math.sin(this.phase-.55),nod=Math.sin(this.phase*.5),lift=.5+.5*Math.cos(this.phase);
  // Keep body & 6 IK-planted walking legs undisturbed; drive shell, apron, head/eyes, and free right claw.
  this.turn(r.b['shell'],(-.042-.024*lift)*m,.022*w*m,.046*wLag*m);
  this.turn(r.b['apron.hinge'],(-.028+.022*lift)*m,0,.018*w*m);
  this.turn(r.b['head.PEEK'],(-.065+.095*nod)*m,.045*w*m+(talking?away*.22:0),.038*nod*m);
  this.turn(r.b['eye.L'],-.035*lift*m,0,.048*nod*m);
  this.turn(r.b['eye.R'],-.035*lift*m,0,-.048*nod*m);
  // Right greeting claw raised beside eye level with clear periodic lateral wave and wrist follow-through.
  this.turn(r.b['upper_claw.R'],(-.74-.08*lift)*m,.20*w*m,(.32+.38*w)*m);
  this.turn(r.b['fore_claw.R'],(-.42+.12*wLag)*m,(.08+.46*w)*m,.22*wLag*m);
  this.turn(r.b['claw.R'],(-.14+.08*wLag)*m,.30*wLag*m,.24*wLag*m);
  this.turn(r.b['finger.R'],0,(-.16-.14*Math.max(0,w))*m,0);
 }
}
/** Own scratch per actual Bell rig: two planted ankles; no allocation per physics sample. */
class BellPosture {
 private readonly q=new T.Quaternion();
 private readonly e=new T.Euler();
 private readonly facing=new T.Quaternion();
 private readonly feet=['L','R'].map(side=>({
  side, ankle:new T.Vector3(), pole:new T.Vector3(),
  upper:'leg.upper.'+side, lower:'leg.lower.'+side, foot:'foot.'+side,
 }));
 private readonly quiet=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
 get reduced(){return this.quiet?.matches??false;}
 private turn(node:T.Object3D|undefined,x:number,y:number,z:number){
  if(node)node.quaternion.multiply(this.q.setFromEuler(this.e.set(x,y,z,'YXZ')));
 }
 apply(r:PaperRig,stage:BellStage,cycle:number,speaking:boolean){
 const theta=cycle*Math.PI*2,facing=r.world.getWorldQuaternion(this.facing);
 for(const f of this.feet){
  const st=r.station[f.foot],kn=r.station[f.lower],hi=r.station[f.upper];
  r.world.localToWorld(f.ankle.set(st[0],st[1],st[2]));
  f.pole.set(kn[0]-hi[0],kn[1]-hi[1],kn[2]-hi[2]).applyQuaternion(facing);
 }
 if(stage==='offkey-before'){
  // Troubled head-tilt, downcast slump, dampened hesitant off-beat sway, discordant clappers.
  const wobble=Math.sin(theta)+.42*Math.sin(theta*2+1.15);
  const sigh=.5+.5*Math.sin(theta+0.6);
  r.b['body.core'].position.y-=.036+.008*sigh;
  this.turn(r.b['body.core'],.095+.025*sigh,-.025*wobble,.048*wobble);
  this.turn(r.b['head.look'],.20+.035*sigh,speaking?.075*Math.sin(theta*2):.02*wobble,.175+.055*wobble+(speaking?.035:0));
  this.turn(r.b['lid.L'],.13,0,.04);this.turn(r.b['lid.R'],.13,0,-.04);
  this.turn(r.b['shell.swing'],.12+.02*sigh,-.03*wobble,-.085+.048*Math.cos(theta)+.026*Math.sin(theta*2+1.15));
  this.turn(r.b['ringer.0'],.05,0,.09*Math.sin(theta+.3));
  this.turn(r.b['ringer.1'],-.04,0,-.11*Math.sin(theta*2+1.4));
  this.turn(r.b['ringer.2'],.06,0,.08*Math.cos(theta-.9));
  this.turn(r.b['arm.upper.L'],.14,0,.12+.04*sigh);this.turn(r.b['arm.lower.L'],-.18,0,-.10);
  this.turn(r.b['arm.upper.R'],.16,0,-.18-.04*sigh);this.turn(r.b['arm.lower.R'],-.22,0,.08);
 }else if(stage==='tuned-after'){
  // Steady, upbeat, in-tune rhythm: lifted chin, symmetric bounce, wide in-phase harmonic bell swing.
  const beat=Math.sin(theta),pendulum=-Math.cos(theta),doubleBeat=Math.cos(theta*2),lift=Math.abs(beat);
  r.b['body.core'].position.y+=-.018+.011*lift;
  this.turn(r.b['body.core'],-.065-.018*lift,.035*beat,.082*beat);
  this.turn(r.b['head.look'],-.12-.045*doubleBeat,speaking?.045*beat:.025*beat,.072*beat);
  this.turn(r.b['lid.L'],-.06,0,0);this.turn(r.b['lid.R'],-.06,0,0);
  this.turn(r.b['shell.swing'],-.085-.02*lift,.045*pendulum,.115*pendulum);
  // Cancel native discordant ringer offsets first, then swing all three clappers in unison.
  for(const k of clappers){
   r.b[k]?.quaternion.identity();
   this.turn(r.b[k],-.03,0,.20*pendulum);
  }
  this.turn(r.b['arm.upper.L'],-.22-.10*lift,0,-.12*beat);this.turn(r.b['arm.lower.L'],-.16,0,.14*beat);
  this.turn(r.b['arm.upper.R'],-.20-.10*lift,0,.12*beat);this.turn(r.b['arm.lower.R'],-.14,0,-.14*beat);
 }else{
  // Active conch-duet exchange: proud uplifted torso bounce while BellParcelPantomime drives arms/head/shell.
  const bounce=Math.abs(Math.sin(theta*2));
  r.b['body.core'].position.y+=-.017+.010*bounce;
  this.turn(r.b['body.core'],-.055,0,.05*Math.sin(theta*2));
 }
 for(const f of this.feet){
  chain(r,f.upper,f.lower,f.foot,f.ankle,f.pole);
  forceQ(r.b[f.foot],facing);
 }
 }
}
function fetchOwn(n:string){let s=cache.get(n);if(!s){s=JSON.parse(new TextDecoder().decode(unzlibSync(Uint8Array.from(atob(vendorPacks[n]),q=>q.charCodeAt(0))))) as NativeSkinSource;cache.set(n,s)}return s}
type L={id:string,rig:PaperRig,pose:(v:number)=>void,tick:number,epoch:number,yaw:number,trade:number,given:number,cycle:number,akeGreet:AkeGreeting|null,work:ApprenticePaper|null,frog:FrogFloatCatch|null,bell:BellParcelPantomime|null,bellPosture:BellPosture|null};
export class StallKeepers{readonly group=new T.Group();private selected:L|null=null;
 workEnvelope(){return this.group.visible?this.selected?.work?.envelope??this.selected?.bell?.envelope??null:null;}
 speakerAnchor():T.Object3D|null {const v=this.selected;return this.group.visible&&v?v.rig.named['moss.trader.'+v.id+'.gaze']??null:null;}
 constructor(private readonly donor?:T.Object3D){this.group.name='moss.native-traders';}
 dispose(){if(this.selected){this.selected.bell?.dispose();this.selected.frog?.dispose();this.selected.work?.dispose();this.group.remove(this.selected.rig.world);this.selected.rig.dispose();this.selected=null}}
 update(g:GameState){const j=g.journey,which=j&&j.region==='land'?who[j.island]:null;if(!which||!j||!outer(j.island)){this.selected?.frog?.stop();this.selected?.akeGreet?.reset();this.group.visible=false;return;}this.group.visible=true;
  const site=siteOf(j.island,'trade');if(!site){this.selected?.frog?.stop();this.selected?.akeGreet?.reset();this.group.visible=false;return;}let v=this.selected;
  if(v?.id!==which){this.dispose();const s=fetchOwn(which),r=originalSkin(s,'moss.trader.'+which),tall=s.e[1][1]-s.e[1][0],scale=height[which]/tall;
   const head=r.b['head.look']?'head.look':'head.PEEK',grip=which==='bell'?'mount.hand.R':which==='ake'?'mount.claw.L':r.b['mount.jar']?'mount.jar':r.b['mount.grip.L']?'mount.grip.L':r.b['mount.hand.L']?'mount.hand.L':'hand.L';
   r.mount('moss.trader.'+which+'.gaze',head,r.station[head]);r.mount('moss.trader.'+which+'.offer',grip,r.station[grip]);r.finish();r.world.scale.setScalar(scale);
   // Right end of stall is open to the player's view. Behind the awning would mask the face.
   // Feet are kept away from the authored interactive normal and its "+Z" entry point.
   const {x,z}=keeperStand(j.island,site);
   r.world.position.set(x,groundHeight(j.island,{x,z})-s.e[1][0]*scale,z);r.world.userData.site=site.id;r.world.userData.asset=which;
   this.group.add(r.world);v=this.selected={id:which,rig:r,pose:idlePoseSampler(s,r),epoch:g.epoch,tick:-1,yaw:AKE_DEFAULT_YAW,trade:j.tradeStep,given:-1000,cycle:0,akeGreet:which==='ake'?new AkeGreeting():null,work:which==='apprentice'?new ApprenticePaper(r):null,frog:which==='frog'?new FrogFloatCatch(r,this.donor):null,bell:which==='bell'?new BellParcelPantomime(r,this.donor):null,bellPosture:which==='bell'?new BellPosture():null}}
  if(!v)return;const r=v.rig,ep=v.epoch!==g.epoch;if(ep){v.epoch=g.epoch;v.akeGreet?.reset();v.work?.reset();v.tick=-1;v.given=-1000;v.frog?.stop();v.yaw=AKE_DEFAULT_YAW;v.trade=j.tradeStep}if(v.tick===g.tick)return;const dt=Math.min(.13,Math.max(1,g.tick-v.tick)/60);v.tick=g.tick;
  const before=v.trade,interacting=before!==j.tradeStep;if(interacting){v.given=g.tick;v.trade=j.tradeStep}const talk=keeperSpeech(g);
  const akeTalking=which==='ake'&&talk?.island==='morning-moss';
  // This is the real trade edge plus the actual speaker's accepted handoff,
  // never a timer, proximity, save version, first chat or item already owned.
  if(v.work&&before===4&&j.tradeStep===5&&talk?.island==='wind-lantern'&&talk.emotion==='thanks')v.work.accept(talk.openedAt,talk.id);
  const dist=Math.hypot(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z),look=Math.atan2(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z),
   want=v.akeGreet?v.akeGreet.face(akeTalking,look):talk?(v.work?.face(g.tick,look)??v.bell?.face(g,talk.id,look)??look):dist<2.55?Math.max(-.98,Math.min(.66,look)):-.25,
   away=Math.atan2(Math.sin(want-v.yaw),Math.cos(want-v.yaw));
  if(v.frog&&before===1&&j.tradeStep===2&&j.flags.includes('trade:1')&&talk?.island==='moon-shell'&&talk.emotion==='thanks')v.frog.begin(talk.openedAt);
  else if(v.frog&&talk&&talk.emotion!=='thanks')v.frog.stop(); // Fast page skipping followed by a new, ordinary chat.
  const catching=v.frog?.active(g.tick),bellPerforming=!!v.bell?.active(g,talk?.id);
  const bellStage:BellStage|undefined=v.bellPosture?(bellPerforming?'conch-duet':j.tradeStep>=3?'tuned-after':'offkey-before'):undefined;
  const quietBell=v.bellPosture?.reduced??false;
  const cycleRate=which==='bell'?(bellStage==='offkey-before'?.43:bellStage==='conch-duet'?.84:.76):which==='frog'?.47:which==='ake'?.48:.59;
  const turnSpeed=which==='ake'?(akeTalking?10.5:6.5):(talk?8:5);
  v.yaw+=away*(1-Math.exp(-dt*turnSpeed));r.world.rotation.y=v.yaw;v.cycle=quietBell?0:(v.cycle+dt*cycleRate)%1;v.pose(v.cycle);
  if(bellStage)v.bellPosture?.apply(r,bellStage,v.cycle,!!talk);
  const u=Math.max(0,Math.min(1,(g.tick-v.given)/54)),give=Math.sin(Math.PI*u),t=r.b[which==='ake'?'head.PEEK':'head.look'],side=which==='ake'?'upper_claw.L':'arm.upper.L',fore=which==='ake'?'fore_claw.L':'arm.lower.L';
  if(v.akeGreet){
   v.akeGreet.apply(r,dt,akeTalking,away);
   if(give>.001){r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.59*give));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.34*give));}
  }else{
   if(t&&(talk||dist<2.55)&&!bellPerforming)t.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Y,away*.26));
   // A quiet nod and an open palm acknowledge a real speech entry, even when it
   // didn't change the bag. Keep the old genuine transfer pose on priority.
   const a=talk?Math.min(1,Math.max(0,(g.tick-talk.pageAt)/37)):1;
   const nod=bellPerforming||quietBell?0:(1-a)*Math.sin(4*Math.PI*a),wave=give<.01&&!bellPerforming&&!quietBell?(1-a)*Math.sin(Math.PI*a):0;
   if(Math.abs(nod)>.001)t?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,nod*(bellStage==='offkey-before'?.14:.27)));
   if(wave>.001&&!catching){r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.68*wave));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.28*wave));}
   if(give>.001&&!catching&&!bellPerforming){t?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,.22*give));r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.59*give));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.34*give));if(which==='fox')r.b['gear.jar'].quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.24*give));}
  }
  const a=talk?Math.min(1,Math.max(0,(g.tick-talk.pageAt)/37)):1;
  const nod=v.akeGreet?Math.sin(v.akeGreet.phase*.5)*v.akeGreet.mix:(bellPerforming||quietBell?0:(1-a)*Math.sin(4*Math.PI*a));
  v.bell?.update(g,talk?.id);v.frog?.sample(g.tick);v.work?.update(g.tick,talk?.id??-1,j.tradeStep>=5,g.hero);r.world.updateMatrixWorld(true);
  r.world.userData.motion={nativeIdle:v.cycle,cycleRate,transfer:give,tradeStep:j.tradeStep,...(bellStage?{bellStage}:{}),...(v.akeGreet?{greetMix:v.akeGreet.mix,greetPhase:v.akeGreet.phase,waving:v.akeGreet.mix>.05,defaultYaw:AKE_DEFAULT_YAW,facingYaw:v.yaw}:{}),target:v.akeGreet?(akeTalking?'hero':'stall'):(talk||dist<2.55?'hero':'stall'),talk:talk?.id??null,nod,yawError:Math.atan2(Math.sin(look-v.yaw),Math.cos(look-v.yaw))};
 }
}
