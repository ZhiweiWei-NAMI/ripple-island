/** Five existing trade sites have five distinct project-owned native characters. No shop, story step,
 * collider, hitbox or NPC behavior is fabricated. Only the owner's successful trade raises a handover. */
import * as T from 'three';import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js';import {vendorPacks} from './vendorPacks';
import {originalSkin,idlePoseSampler,type NativeSkinSource} from './creatures';import {PaperRig} from './PaperRig';import {groundHeight,siteOf} from '../islands/world';import type {GameState} from '../game/contract';
const who:Record<string,string>={'morning-moss':'ake','moon-shell':'frog','purple-bell':'bell','red-maple':'fox','wind-lantern':'apprentice'}, height:Record<string,number>={ake:1.05,frog:.99,bell:1.02,fox:1.05,apprentice:1.02};
const cache=new Map<string,NativeSkinSource>(),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),X=new T.Vector3(1,0,0);
function fetchOwn(n:string){let s=cache.get(n);if(!s){s=JSON.parse(new TextDecoder().decode(unzlibSync(Uint8Array.from(atob(vendorPacks[n]),q=>q.charCodeAt(0))))) as NativeSkinSource;cache.set(n,s)}return s}
type L={id:string,rig:PaperRig,pose:(v:number)=>void,tick:number,epoch:number,yaw:number,trade:number,given:number,cycle:number};
export class StallKeepers{readonly group=new T.Group();private selected:L|null=null;
 speakerAnchor():T.Object3D|null {const v=this.selected;return this.group.visible&&v?v.rig.named['moss.trader.'+v.id+'.gaze']??null:null;}
 constructor(){this.group.name='moss.native-traders';}
 dispose(){if(this.selected){this.group.remove(this.selected.rig.world);this.selected.rig.dispose();this.selected=null}}
 update(g:GameState){const j=g.journey,which=j&&j.region==='land'?who[j.island]:null;if(!which||!j){this.group.visible=false;return;}this.group.visible=true;
  const site=siteOf(j.island,'trade');if(!site){this.group.visible=false;return;}let v=this.selected;
  if(v?.id!==which){this.dispose();const s=fetchOwn(which),r=originalSkin(s,'moss.trader.'+which),tall=s.e[1][1]-s.e[1][0],scale=height[which]/tall;
   const head=r.b['head.look']?'head.look':'head.PEEK',grip=which==='ake'?'mount.claw.L':r.b['mount.jar']?'mount.jar':r.b['mount.grip.L']?'mount.grip.L':r.b['mount.hand.L']?'mount.hand.L':'hand.L';
   r.mount('moss.trader.'+which+'.gaze',head,r.station[head]);r.mount('moss.trader.'+which+'.offer',grip,r.station[grip]);r.finish();r.world.scale.setScalar(scale);
   // Right end of stall is open to the player's view. Behind the awning would mask the face.
   // Feet are kept away from the authored interactive normal and its "+Z" entry point.
   const x=site.x+(which==='ake'?.97:.80),z=site.z-(which==='ake'?.47:.40);
   r.world.position.set(x,groundHeight(j.island,{x,z})-s.e[1][0]*scale,z);r.world.userData.site=site.id;r.world.userData.asset=which;
   this.group.add(r.world);v=this.selected={id:which,rig:r,pose:idlePoseSampler(s,r),epoch:g.epoch,tick:-1,yaw:-.25,trade:j.tradeStep,given:-1000,cycle:0}}
  if(!v)return;const r=v.rig,ep=v.epoch!==g.epoch;if(ep){v.epoch=g.epoch;v.tick=-1;v.given=-1000;v.trade=j.tradeStep}if(v.tick===g.tick)return;const dt=Math.min(.13,Math.max(1,g.tick-v.tick)/60);v.tick=g.tick;
  const interacting=v.trade!==j.tradeStep;if(interacting){v.given=g.tick;v.trade=j.tradeStep}const dist=Math.hypot(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z),want=dist<2.55?Math.max(-.98,Math.min(.66,Math.atan2(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z))):-.25;
  v.yaw+=(want-v.yaw)*(1-Math.exp(-dt*5));r.world.rotation.y=v.yaw;v.cycle=(v.cycle+dt*(which==='frog'?.47:which==='ake'?.48:.59))%1;v.pose(v.cycle);
  const u=Math.max(0,Math.min(1,(g.tick-v.given)/54)),give=Math.sin(Math.PI*u),t=r.b[which==='ake'?'head.PEEK':'head.look'],side=which==='ake'?'upper_claw.L':'arm.upper.L',fore=which==='ake'?'fore_claw.L':'arm.lower.L';
  if(t&&dist<2.55)t.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Y,(want-v.yaw)*.30));
  if(give>.001){t?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,.22*give));r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.59*give));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.34*give));if(which==='fox')r.b['gear.jar'].quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.24*give));}
  r.world.updateMatrixWorld(true);r.world.userData.motion={nativeIdle:v.cycle,transfer:give,tradeStep:j.tradeStep,target:dist<2.55?'hero':'stall'};
 }
}
