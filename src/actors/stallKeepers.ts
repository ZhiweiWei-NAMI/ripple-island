import {BellParcelPantomime} from './bellParcelPantomime.ts';
import {FrogFloatCatch} from './frogFloatCatch.ts';
/** Five existing trade sites have five distinct project-owned native characters. No shop, story step,
 * collider, hitbox or NPC behavior is fabricated. Only the owner's successful trade raises a handover. */
import {ApprenticePaper} from './apprenticePaper.ts';
import {keeperSpeech,keeperStand} from '../game/npc-dialogue.ts';import {outer} from '../game/campaign-types.ts';
import * as T from 'three';import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js';import {vendorPacks} from './vendorPacks.ts';
import {originalSkin,idlePoseSampler,type NativeSkinSource} from './creatures.ts';import type {PaperRig} from './PaperRig.ts';import {groundHeight,siteOf} from '../islands/world.ts';import type {GameState} from '../game/contract';
const who:Record<string,string>={'morning-moss':'ake','moon-shell':'frog','purple-bell':'bell','red-maple':'fox','wind-lantern':'apprentice'}, height:Record<string,number>={ake:1.05,frog:.99,bell:1.02,fox:1.05,apprentice:1.02};
const cache=new Map<string,NativeSkinSource>(),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),X=new T.Vector3(1,0,0);
function fetchOwn(n:string){let s=cache.get(n);if(!s){s=JSON.parse(new TextDecoder().decode(unzlibSync(Uint8Array.from(atob(vendorPacks[n]),q=>q.charCodeAt(0))))) as NativeSkinSource;cache.set(n,s)}return s}
type L={id:string,rig:PaperRig,pose:(v:number)=>void,tick:number,epoch:number,yaw:number,trade:number,given:number,cycle:number,work:ApprenticePaper|null,frog:FrogFloatCatch|null,bell:BellParcelPantomime|null};
export class StallKeepers{readonly group=new T.Group();private selected:L|null=null;
 workEnvelope(){return this.group.visible?this.selected?.work?.envelope??this.selected?.bell?.envelope??null:null;}
 speakerAnchor():T.Object3D|null {const v=this.selected;return this.group.visible&&v?v.rig.named['moss.trader.'+v.id+'.gaze']??null:null;}
 constructor(private readonly donor?:T.Object3D){this.group.name='moss.native-traders';}
 dispose(){if(this.selected){this.selected.bell?.dispose();this.selected.frog?.dispose();this.selected.work?.dispose();this.group.remove(this.selected.rig.world);this.selected.rig.dispose();this.selected=null}}
 update(g:GameState){const j=g.journey,which=j&&j.region==='land'?who[j.island]:null;if(!which||!j||!outer(j.island)){this.selected?.frog?.stop();this.group.visible=false;return;}this.group.visible=true;
  const site=siteOf(j.island,'trade');if(!site){this.selected?.frog?.stop();this.group.visible=false;return;}let v=this.selected;
  if(v?.id!==which){this.dispose();const s=fetchOwn(which),r=originalSkin(s,'moss.trader.'+which),tall=s.e[1][1]-s.e[1][0],scale=height[which]/tall;
   const head=r.b['head.look']?'head.look':'head.PEEK',grip=which==='bell'?'mount.hand.R':which==='ake'?'mount.claw.L':r.b['mount.jar']?'mount.jar':r.b['mount.grip.L']?'mount.grip.L':r.b['mount.hand.L']?'mount.hand.L':'hand.L';
   r.mount('moss.trader.'+which+'.gaze',head,r.station[head]);r.mount('moss.trader.'+which+'.offer',grip,r.station[grip]);r.finish();r.world.scale.setScalar(scale);
   // Right end of stall is open to the player's view. Behind the awning would mask the face.
   // Feet are kept away from the authored interactive normal and its "+Z" entry point.
   const {x,z}=keeperStand(j.island,site);
   r.world.position.set(x,groundHeight(j.island,{x,z})-s.e[1][0]*scale,z);r.world.userData.site=site.id;r.world.userData.asset=which;
   this.group.add(r.world);v=this.selected={id:which,rig:r,pose:idlePoseSampler(s,r),epoch:g.epoch,tick:-1,yaw:-.25,trade:j.tradeStep,given:-1000,cycle:0,work:which==='apprentice'?new ApprenticePaper(r):null,frog:which==='frog'?new FrogFloatCatch(r,this.donor):null,bell:which==='bell'?new BellParcelPantomime(r,this.donor):null}}
  if(!v)return;const r=v.rig,ep=v.epoch!==g.epoch;if(ep){v.epoch=g.epoch;v.work?.reset();v.tick=-1;v.given=-1000;v.frog?.stop();v.trade=j.tradeStep}if(v.tick===g.tick)return;const dt=Math.min(.13,Math.max(1,g.tick-v.tick)/60);v.tick=g.tick;
  const before=v.trade,interacting=before!==j.tradeStep;if(interacting){v.given=g.tick;v.trade=j.tradeStep}const talk=keeperSpeech(g);
  // This is the real trade edge plus the actual speaker's accepted handoff,
  // never a timer, proximity, save version, first chat or item already owned.
  if(v.work&&before===4&&j.tradeStep===5&&talk?.island==='wind-lantern'&&talk.emotion==='thanks')v.work.accept(talk.openedAt,talk.id);
  const dist=Math.hypot(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z),look=Math.atan2(g.hero.x-r.world.position.x,g.hero.z-r.world.position.z),
   want=talk?(v.work?.face(g.tick,look)??v.bell?.face(g,talk.id,look)??look):dist<2.55?Math.max(-.98,Math.min(.66,look)):-.25,away=Math.atan2(Math.sin(want-v.yaw),Math.cos(want-v.yaw));
  if(v.frog&&before===1&&j.tradeStep===2&&j.flags.includes('trade:1')&&talk?.island==='moon-shell'&&talk.emotion==='thanks')v.frog.begin(talk.openedAt);
  else if(v.frog&&talk&&talk.emotion!=='thanks')v.frog.stop(); // Fast page skipping followed by a new, ordinary chat.
  const catching=v.frog?.active(g.tick);
  v.yaw+=away*(1-Math.exp(-dt*(talk?8:5)));r.world.rotation.y=v.yaw;v.cycle=(v.cycle+dt*(which==='frog'?.47:which==='ake'?.48:.59))%1;v.pose(v.cycle);
  const u=Math.max(0,Math.min(1,(g.tick-v.given)/54)),give=Math.sin(Math.PI*u),t=r.b[which==='ake'?'head.PEEK':'head.look'],side=which==='ake'?'upper_claw.L':'arm.upper.L',fore=which==='ake'?'fore_claw.L':'arm.lower.L';
  if(t&&(talk||dist<2.55))t.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Y,away*.26));
  // A quiet nod and an open palm acknowledge a real speech entry, even when it
  // didn't change the bag. Keep the old genuine transfer pose on priority.
  const a=talk?Math.min(1,Math.max(0,(g.tick-talk.pageAt)/37)):1;
  const nod=(1-a)*Math.sin(4*Math.PI*a),wave=give<.01?(1-a)*Math.sin(Math.PI*a):0;
  if(Math.abs(nod)>.001)t?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,nod*.27));
  if(wave>.001&&!catching){r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.68*wave));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.28*wave));}
  if(give>.001&&!catching){t?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,.22*give));r.b[side]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.59*give));r.b[fore]?.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Z,.34*give));if(which==='fox')r.b['gear.jar'].quaternion.multiply(new T.Quaternion().setFromAxisAngle(X,-.24*give));}
  v.bell?.update(g,talk?.id);v.frog?.sample(g.tick);v.work?.update(g.tick,talk?.id??-1,j.tradeStep>=5,g.hero);r.world.updateMatrixWorld(true);r.world.userData.motion={nativeIdle:v.cycle,transfer:give,tradeStep:j.tradeStep,target:talk||dist<2.55?'hero':'stall',talk:talk?.id??null,nod,yawError:Math.atan2(Math.sin(look-v.yaw),Math.cos(look-v.yaw))};
 }
}
