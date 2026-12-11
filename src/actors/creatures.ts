import {ECHO_DIVE,echoBatField} from '../game/echo-bat.ts';
import {bellSkirtBodyReply} from '../game/bell-skirt.ts';
/** Reusable actor-state driver for existing original, independently rigged Blender creatures.
 * Bind geometry is never taken from an image. Original native Action tracks are sampled by
 * live phase/actual locomotion distance and blended on real bones, not sequenced sprites.
 */
import * as T from 'three';
import {MossStomp} from './mossStomp.ts';
import {MoonClawLoad} from './moonClawLoad.ts';
import {LanternSlam} from './lanternSlam.ts';
import {HangingBell} from './hangingBell.ts';
import {withMapleGust} from './mapleGoldGust.ts';
import {unzlibSync} from 'three/examples/jsm/libs/fflate.module.js';
import {PaperRig,ve,type P,type W} from './PaperRig.ts';
import {speciesPacks} from './speciesPacks.ts';import {chain,forceQ} from './pose.ts';import {ACTOR_ADAPTER_ABI,defineActor,type ActorAdapter} from './assetAdapter.ts';
import type {GameState,Pawn} from '../game/contract';
type Frame=number[];type Track=[number,Frame[]];type Source={b:[string,number,number,number,number][],v:number[][],p:string[],f:number[][],c:Record<string,[number,Track[]]>,e:number[][]};
const data=new Map<string,Source>(),scale:Record<string,number>={'moss-king':.88,'crab-king':1.00,'great-bell':1.00,'maple-red':.76,'maple-gold':.83,'sea-lantern':.91,'moss-hopper':.42,'moss-roller':.48,'bubble-shell':.82,'scissor-crab':.68,'bell-shell':.82,'echo-bat':.77,'leaf-tanuki':.73,'lantern-sprite':.64,'paper-kite':.78,'wind-guard':.64};
const q0=new T.Quaternion(),q1=new T.Quaternion(),Q=new T.Quaternion(),X=new T.Vector3(),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),I=[0,0,0,0,0,0,10000,0,0,0];
const clamp=(k:number,l=0,h=1)=>Math.max(l,Math.min(k,h)),smooth=(v:number)=>{const x=clamp(v);return x*x*(3-2*x)},blend=(a:number,b:number,k:number)=>a+(b-a)*k,rotDecay=(k:number,dt:number)=>1-Math.exp(-k*dt); 
const identityFor=(n:number)=>Array.from({length:n},()=>({pos:new T.Vector3(),rot:new T.Quaternion(),sc:new T.Vector3(1,1,1)}));
const sources:Record<string,string>={'moss-king':'morning-moss/moss-king','crab-king':'moon-bell/crabking','great-bell':'moon-bell/greatbell','maple-red':'maple-wind/red-fox','maple-gold':'maple-wind/gold-fox','sea-lantern':'maple-wind/sea-lantern','moss-hopper':'morning-moss/moss-hopper','moss-roller':'morning-moss/moss-roller','bubble-shell':'moon-bell/clam','scissor-crab':'moon-bell/shear','bell-shell':'moon-bell/bellbeast','echo-bat':'moon-bell/bat','leaf-tanuki':'maple-wind/leaf-tanuki','lantern-sprite':'maple-wind/lantern-spirit','paper-kite':'maple-wind/paper-kite','wind-guard':'maple-wind/wind-guard'};
const anchors:Record<string,[string,string,string]>={
 'moss-king':['palm.L','jaw.FACE','crown.PROP'],'crab-king':['mount.claw.L','mount.weak','face'],'great-bell':['mount.wave','anchor.weak','head'],
 'maple-red':['anchor.attack','anchor.weak','anchor.head'],'maple-gold':['anchor.attack','anchor.weak','anchor.head'],'sea-lantern':['anchor.attack','anchor.weak','anchor.head'],
 'moss-hopper':['palm.L','face.CROWN','sprout.A'],'moss-roller':['rootClip.ROLL','body.CENTER','rootClip.ROLL'],
 'bubble-shell':['mount.bubble','face','hinge.upper'],'scissor-crab':['mount.claw.L','mount.weak','face'],'bell-shell':['mount.wave','anchor.weak','head'],'echo-bat':['mount.echo','body','head'],
 'leaf-tanuki':['anchor.attack','body','head'],'lantern-sprite':['anchor.attack','body','anchor.head'],'paper-kite':['anchor.attack','anchor.body','nose'],'wind-guard':['anchor.attack','shield','anchor.head']
};
function unpack(look:string){let s=data.get(look);if(!s){if(!Object.prototype.hasOwnProperty.call(speciesPacks,look))throw Error('No such native cast '+look);
 const bytes=Uint8Array.from(atob(speciesPacks[look]),c=>c.charCodeAt(0));s=JSON.parse(new TextDecoder().decode(unzlibSync(bytes))) as Source;data.set(look,s)}return s}
/** Only a live, unaltered authored source may borrow its offline spatial index. */
export const isAuthoredFieldTopology=(look:string,src:object)=>data.get(look)===src;
export function originalSkin(s:Source,label:string){
 const r=new PaperRig(label);
 for(const [n,par,x,y,z] of s.b)r.bone(n,par<0?null:s.b[par][0],[x/1000,y/1000,z/1000]);
 const verts=s.v.map(a=>{const p:P=[a[0]/1000,a[1]/1000,a[2]/1000];let w:W;
  if(a.length===4)w=s.b[a[3]][0];else{const ww:[string,number][]=[];for(let i=3;i<a.length;i+=2)ww.push([s.b[a[i]][0],a[i+1]/255]);w=ww}
  return ve(p,w)});
 for(const [a,b,c,col] of s.f)r.tri(verts[a],verts[b],verts[c],'#'+s.p[col]);
 return r;
}
export type NativeSkinSource=Source;
/** Only a submitted, un-reindexed original mesh can use its compact source indices. */
const originalMeshes=new WeakMap<T.BufferGeometry,Source>();
export const originalBodySource=(m:T.SkinnedMesh)=>!m.geometry.index?originalMeshes.get(m.geometry):undefined;
function buildRig(look:string,id:string,s:Source){const r=originalSkin(s,'moss.cast.'+id);
 const ref='moss.foe.'+id+'.';for(const [j,key] of ['strike','weak','head'].entries()){const n=anchors[look][j];r.mount(ref+key,n,r.station[n])}
 const rn=s.b[0][0];r.mount(ref+'ground',rn,r.station[rn]);
 if(look==='sea-lantern'){r.mount('moss.warden.lamp.wick','lamp.high.R',r.station['lamp.high.R']);r.mount('moss.warden.lamp.grip','arm.high.R',r.station['arm.high.R'])}
 r.finish();originalMeshes.set(r.skin.geometry,s);r.world.scale.setScalar(scale[look]??1);return r;
}
type Vecs=ReturnType<typeof identityFor>;
function sample(s:Source,rest:T.Vector3[],which:string,u:number,out:Vecs){
 for(let i=0;i<out.length;i++){out[i].pos.copy(rest[i]);out[i].rot.identity();out[i].sc.set(1,1,1)}
 const c=s.c[which];if(!c)return;const tt=clamp(u)*(c[0]-1),idx=Math.floor(tt),a=tt-idx;
 for(const [j,frames] of c[1]){const x=frames.length===1?frames[0]:frames[idx]??I,b=frames.length===1?x:frames[Math.min(idx+1,frames.length-1)]??x,k=out[j];
  k.pos.x+=blend(x[0],b[0],a)*.001;k.pos.y+=blend(x[1],b[1],a)*.001;k.pos.z+=blend(x[2],b[2],a)*.001;
  q0.set(x[3]*.0001,x[4]*.0001,x[5]*.0001,x[6]*.0001).normalize();q1.set(b[3]*.0001,b[4]*.0001,b[5]*.0001,b[6]*.0001).normalize();k.rot.slerpQuaternions(q0,q1,a);
  k.sc.set(1+blend(x[7],b[7],a)*.001,1+blend(x[8],b[8],a)*.001,1+blend(x[9],b[9],a)*.001);
 }
}
export function idlePoseSampler(s:Source,r:PaperRig){const rest=r.nodes.map(b=>b.position.clone()),out=identityFor(r.nodes.length);
 return (u:number)=>{sample(s,rest,'idle',u,out);for(let i=0;i<r.nodes.length;i++){r.nodes[i].position.copy(out[i].pos);r.nodes[i].quaternion.copy(out[i].rot);r.nodes[i].scale.copy(out[i].sc)}}}
type Leg={upper:string,lower:string,end:string,sole:string,offset:number,plant:T.Vector3|null,gap:number,swing:boolean};
function legs(r:PaperRig,look:string):Leg[]{const out:Leg[]=[];
 const add=(a:string,b:string,c:string,end:string,offset:number)=>{if(r.b[a]&&r.b[b]&&r.b[c]&&(r.b[end]||r.named[end]))out.push({upper:a,lower:b,end:c,sole:end,offset,plant:null,gap:0,swing:true})};
 if(look==='moss-king'){for(const [j,s] of ['L','R'].entries()){const sign=s==='R'?1:-1;const n='plant.'+s+'.solid';r.mount(n,'foot.'+s,[sign*.70,0,.42]);add('thigh.'+s,'shin.'+s,'foot.'+s,n,.5*j)}}
 else if(look.startsWith('maple-')||look==='leaf-tanuki'){for(const [j,s] of ['L','R'].entries())for(const [k,q] of ['fore','hind'].entries())add(q+'.'+s+'.upper',q+'.'+s+'.lower',q+'.'+s+'.paw','anchor.sole.'+q+'.'+s,(j+k)*.5%1)}
 else if(['sea-lantern','lantern-sprite','wind-guard'].includes(look)){for(const [j,s] of ['L','R'].entries())add('leg.'+s+'.upper','leg.'+s+'.lower','leg.'+s+'.foot','anchor.sole.'+s,j*.5)}
 else{for(const [j,s] of ['L','R'].entries())for(let k=0;k<(['crab-king','scissor-crab'].includes(look)?3:look==='bell-shell'?2:1);k++){const n=s+'.'+k;add('leg.'+n,'foot.'+n,'anchor.sole.'+n,'anchor.sole.'+n,((k+j+(['crab-king','scissor-crab'].includes(look)?1:0))%2)*.5)}}
 return out;
}
export class NativeCreature implements ActorAdapter{
 readonly rig:PaperRig;readonly world:T.Group;private source:Source;private rest:T.Vector3[];private out:Vecs;private impact:Vecs;private prev:Vecs;private clipPose:Vecs;
 private crabSupport:{mat:T.Matrix4[];rotation:T.Quaternion[];bodyY:number;rewind:boolean}|null=null;
 private cutTick=-10000;private forceX=0;private forceZ=0;
 private mossStomp:MossStomp|null=null;private moonClaws:MoonClawLoad|null=null;private liveBell:HangingBell|null=null;private lampLoad:LanternSlam|null=null;private feet:Leg[];private t=-1;private epoch=-1;private g=0;private p='';private clip='';private x=0;private z=0;private yaw=0;private mix=1;private event=-1;private hit=0;private brace=0;private thrust=1;
 constructor(readonly look:string,readonly id:string){this.source=unpack(look);this.rig=buildRig(look,id,this.source);this.world=this.rig.world;this.feet=legs(this.rig,look);if(look==='moss-king'&&id==='moss-king')this.mossStomp=new MossStomp(this.rig);if(look==='crab-king'){this.moonClaws=new MoonClawLoad(this.rig,id);this.crabSupport={mat:this.rig.nodes.map(()=>new T.Matrix4()),rotation:this.rig.nodes.map(()=>new T.Quaternion()),bodyY:0,rewind:false};}if(look==='sea-lantern')this.lampLoad=new LanternSlam();if(look==='great-bell')this.liveBell=new HangingBell(this.rig);this.rest=this.rig.nodes.map(b=>b.position.clone());
 this.out=identityFor(this.rest.length);this.prev=identityFor(this.rest.length);this.clipPose=identityFor(this.rest.length);this.impact=identityFor(this.rest.length);this.world.userData.source=sources[look]+'.blend'}
 /** Bind-pose vertices, weights, original face indices. Read only; used by the fixed-step native practice surfaces. */
 fieldTopology(){return this.source;}
 setHitWhite(weight:number){this.rig.hitWhite.value=weight;}
 dispose(){this.liveBell?.dispose();this.rig.dispose()}
 update(s:GameState,a:Pawn){const r=this.rig,S=this.source,bell=this.look==='bell-shell';
  const reset=this.epoch!==s.epoch||this.t<0;if(reset){this.epoch=s.epoch;this.t=-1;this.x=a.x;this.z=a.z;this.yaw=a.yaw;this.g=.01;this.mix=1;this.p='';this.event=-1;this.cutTick=-10000;this.hit=this.brace=0;for(let i=0;i<this.rest.length;i++){this.clipPose[i].pos.copy(this.rest[i]);this.clipPose[i].rot.identity();this.clipPose[i].sc.set(1,1,1)}for(const f of this.feet){f.plant=null;f.swing=true}}
  if(s.tick===this.t)return;
  const crab=this.crabSupport;
  if(crab?.rewind){for(let i=0;i<r.nodes.length;i++)r.nodes[i].quaternion.copy(crab.rotation[i]);r.b.body.position.y=crab.bodyY;crab.rewind=false;}
  this.mossStomp?.rewind();this.moonClaws?.rewind();this.lampLoad?.rewind();this.liveBell?.rewind();const rawDt=this.t<0?1/60:Math.max(0,(s.tick-this.t)/60),dt=clamp(rawDt,0,.13),stepDt=bell?rawDt:dt;this.t=s.tick;this.world.visible=true;
  const travel=Math.hypot(a.x-this.x,a.z-this.z);this.x=a.x;this.z=a.z;const fox=this.look.startsWith('maple-'),moss=this.look==='moss-king',sprout=this.look.startsWith('moss-'),sea=this.look==='sea-lantern',body=r.b.body?'body':'body.CENTER';
  this.g=(this.g+travel/(fox?.96:moss?1.05:1.14))%1;
  const fixed=a.phase==='active'||a.phase==='windup';const to=fixed?a.attackYaw:a.yaw,d=Math.atan2(Math.sin(to-this.yaw),Math.cos(to-this.yaw));this.yaw+=clamp(d,-dt*11,dt*11);
  if(this.liveBell&&a===s.boss&&s.bell)this.yaw=s.bell.yaw;
  this.world.position.set(a.x,a.y,a.z);this.world.rotation.y=this.yaw;
  for(let j=s.events.length-1;j>=0;j--){const e=s.events[j];if(e.id<=this.event)break;
   const own=e.target==='boss'&&(e.targetId?e.targetId===this.id||e.targetId===a.look:a===s.boss);
   if(!own)continue;
   const evAge=s.tick-e.tick;
   if(bell&&(e.epoch!==s.epoch||evAge<0||evAge>=16))continue;
   if(e.kind==='hit'||e.kind==='interrupt'||e.kind==='wind-contact'||e.kind==='ember-contact'||e.kind==='reflect-contact'||e.kind==='heavy-impact'){
    if(e.fieldCutDamage && e.fieldCutDamage>0 && e.epoch===s.epoch && s.tick-e.tick<17){this.cutTick=e.tick;this.forceX=-e.nx;this.forceZ=-e.nz;}
    this.hit=bell?Math.exp(-Math.max(0,evAge-1)/60*13.5):1;this.thrust=e.nx*Math.cos(this.yaw)-e.nz*Math.sin(this.yaw);r.hitAt.value.set(e.x,e.y,e.z);break}
   if(e.kind==='parry'||e.kind==='tide-parry'||e.kind==='break'){
    const brokeWithHit=bell&&e.kind==='break'&&s.events.some(h=>h.epoch===s.epoch&&h.tick===e.tick&&h.target==='boss'&&h.targetId===this.id&&!!h.health&&h.health.after<h.health.before);
    this.hit=brokeWithHit?Math.exp(-Math.max(0,evAge-1)/60*13.5):0;this.brace=bell?Math.exp(-Math.max(0,evAge-1)/60*5.8):1;break}}
  if(s.events.length)this.event=s.events[s.events.length-1].id;
  const ph=a.phase,u=clamp(a.progress||0),time=s.elapsed,phase=(f:string,x:string)=>S.c[f]?f:x;
  let c='',at=u;
  if(ph==='idle'){c='idle';at=(time*.70+this.g*.13)%1}
  else if(ph==='walk'){c=this.look==='moss-hopper'?'hop':this.look==='moss-roller'?'roll':phase('walk','move');at=this.g}
  else if(ph==='windup'){c=phase('tell','telegraph');at=u}
  else if(ph==='active'){c='attack';at=u}
  else if(ph==='recover'){c='recover';at=u}
  else if(ph==='hurt'){c=phase('break',phase('weak','hit'));at=u}
  else if(ph==='dead'){c=phase('defeat',phase('break','hit'));at=S.c.defeat?u:Math.min(1,u/.55)}
  if(sprout&&['windup','recover'].includes(ph)){c='attack';at=ph==='windup'?(.00+.28*u):.64+.36*u}
  if(this.p!==ph){for(let i=0;i<r.nodes.length;i++){this.prev[i].pos.copy(bell?this.clipPose[i].pos:r.nodes[i].position);this.prev[i].rot.copy(bell?this.clipPose[i].rot:r.nodes[i].quaternion);this.prev[i].sc.copy(bell?this.clipPose[i].sc:r.nodes[i].scale)}
    this.p=ph;this.mix=reset?1:0}
  this.mix=Math.min(1,this.mix+stepDt*(ph==='hurt'?29:ph==='active'?24:15));sample(S,this.rest,c,at,this.out);
  const hit=this.hit; if(hit>.04&&ph!=='dead'&&ph!=='hurt'&&S.c.hit){sample(S,this.rest,'hit',clamp(.16+(1-hit)*.69),this.impact);
   const wp=hit*.44,wr=hit*(fixed?.40:.72),ws=hit*.38;this.mossStomp?.captureHit(s.tick,this.out,this.impact,wp,wr,ws);
   for(let i=0;i<r.nodes.length;i++){const name=S.b[i][0];
    if(/sole|foot|paw|^root|^hind|^fore\..*upper|^leg\./.test(name))continue;
    this.out[i].pos.lerp(this.impact[i].pos,wp);this.out[i].rot.slerp(this.impact[i].rot,wr);this.out[i].sc.lerp(this.impact[i].sc,ws)}} 
  const mix=smooth(this.mix);for(let i=0;i<r.nodes.length;i++){const b=r.nodes[i],v=this.out[i];if(mix<1){b.position.lerpVectors(this.prev[i].pos,v.pos,mix);b.scale.lerpVectors(this.prev[i].sc,v.sc,mix);b.quaternion.slerpQuaternions(this.prev[i].rot,v.rot,mix)}else{b.position.copy(v.pos);b.scale.copy(v.sc);b.quaternion.copy(v.rot)}}
  if(bell)for(let i=0;i<r.nodes.length;i++){const b=r.nodes[i];this.clipPose[i].pos.copy(b.position);this.clipPose[i].rot.copy(b.quaternion);this.clipPose[i].sc.copy(b.scale)}
  const turn=(name:string,x=0,y=0,z=0)=>{if(r.b[name])r.b[name].quaternion.multiply(Q.setFromEuler(new T.Euler(x,y,z,'YXZ')))};
  if(moss){
   // This stored file has attack/hit but no native walk/idle/defeat. Do not mislabel a
   // camera-direction or old reference-fit clip: articulate the actual 33-bone rig in place.
   const cy=this.g*Math.PI*2,w=Math.sin(cy),go=ph==='walk',idle=ph==='idle',br=Math.sin(time*2.5),stride=go?clamp(a.speed/1.2):0;
   if(idle||go){const t=stride;r.b['body.CENTER'].position.y+=.024*br*(1-t)+.048*Math.cos(cy*2)*t;
    turn('body.CENTER',t*.11,w*t*.09,Math.sin(cy)*t*.053);turn('face.CROWN',-.04*br,-w*t*.08);turn('crown.PROP',.05*Math.sin(time*3.1+cy*.5),0,.025*br);
    r.b['squash.MASS'].scale.y*=1+.025*br+.051*t*Math.cos(cy*2);
    for(const [n,g] of [['L',1],['R',-1]] as const){const foot=w*g,knee=Math.max(0,-foot);turn('thigh.'+n,-.54*foot*t);turn('shin.'+n,.53*knee*t);turn('foot.'+n,.19*foot*t-.34*knee*t);turn('shoulder.'+n,.39*foot*t,0,g*.057*br);turn('forearm.'+n,-.25*(.6+foot)*t);turn('mantle.'+n,.04*br,0,g*.12*t*Math.cos(cy));turn(n==='L'?'sprout.A':'sprout.B',-.047*br+.12*foot*t)}
   }
   if(ph==='hurt'){turn('body.CENTER',-.29*Math.sin(Math.PI*u));r.b['squash.MASS'].scale.y*=1-.12*Math.sin(Math.PI*u)}
  }
  // State silhouettes supplement small native motion, using this animal's real hinges. A north-facing
  // crab opens its shell/claws in depth; a bell tilts on its bracket; foxes lower the shoulders first.
  const prep=ph==='windup'?smooth(u):ph==='active'?1-smooth(u/.46):0,release=ph==='active'?Math.sin(Math.PI*u):0,fall=ph==='dead'?smooth(u):0,
    guard=ph==='hurt'?Math.sin(Math.PI*Math.min(.98,u+.06)):0,variant=a.variant?-1:1,cy=this.g*Math.PI*2;
  if(sprout){turn('crown.PROP',-.27*prep+.20*release);turn('mantle.FRONT',-.27*prep+.21*guard);r.b['squash.MASS'].scale.y*=1-.09*prep;
   for(const [s,k] of [['L',1],['R',-1]] as const){turn('shoulder.'+s,-.47*prep+.25*guard,0,k*(.18*prep+.13*release));turn('leafCuff.'+s,0,0,k*.22*release)}}
  else if(this.look==='crab-king'||this.look==='scissor-crab'){turn('shell.hinge',-.24*prep+.24*guard+.60*fall);turn('body',-.1*prep+.18*release,0,.57*fall);
   const clack=this.look==='scissor-crab'&&ph==='windup'?Math.sin(u*Math.PI*4)*.14:0;
   for(const [s,k] of [['L',1],['R',-1]] as const){turn('arm.'+s,-.25*prep+.22*release,0,-k*(.22*prep+.18*release-.27*fall));turn('jaw.moving.'+s,0,k*(.21*prep+.31*release+clack),0)}}
  else if(this.look==='great-bell'||this.look==='bell-shell'){const march=ph==='walk'?Math.sin(cy):0,bellHurt=bell?-.32*guard:.38*guard;
   turn('body',-.16*prep+.24*release+.31*fall-(bell?.12*guard:0),.13*release*variant,.09*march+.24*guard+.34*fall);
   turn('shell.hinge',-.52*prep+.49*release+bellHurt+.63*fall);turn('chime.bracket',.21*prep-.48*release-.42*guard,0,.11*march);
    // When facing left/right the beam used to occlude the entire bell side-on. The frame now
    // leans back visibly on the live windup, then the bell swings forward *inside its own arch*.
    if(bell){
      const contact=bellSkirtBodyReply(s,a),recover=ph==='recover'?.14*Math.sin(Math.PI*u):0;
      if(contact){
       const hinge=r.b['shell.hinge'],core=r.b.body,{push,brace,shudder,side}=contact;
       hinge.position.y+=.095*push-.032*brace+.009*shudder;
       hinge.position.z-=.085*push-.052*brace-.016*shudder;
       hinge.position.x+=.011*side*shudder;
       core.position.z-=.042*push-.024*brace-.008*shudder;
       turn('body',-.16*push+.085*brace+.035*shudder,0,.10*side*push-.03*side*shudder);
       turn('shell.hinge',-.46*push+.26*brace+.065*shudder,0,.16*side*push-.045*side*brace+.032*side*shudder);
      }
      turn('shell.hinge',recover);turn('chime.bracket',-.19*recover);
    }
    if(this.look==='great-bell'){const recoil=ph==='recover'?.24*Math.sin(3*Math.PI*u)*(1-u):0;
     turn('body',-.16*prep+.30*release,variant*(-.39*prep+.26*release),0);
     turn('frame',-.28*prep+.25*release+.14*recoil,variant*(.25*prep-.14*release));
     turn('shell.hinge',-.30*prep+.47*release+.28*recoil,0,variant*(.19*prep-.22*release));
     turn('chime.bracket',.65*prep-.70*release-.64*recoil,0,variant*.17*release);
     turn('tassel.L',.48*prep-.46*release,.18*prep);turn('tassel.R',-.19*prep+.47*release,-.15*prep);
    }
   for(const [s,k] of [['L',1],['R',-1]] as const){turn('tassel.'+s,.19*prep-.33*release,0,k*(.19*guard+.17*march));turn('leg.'+s+'.0',-.25*k*march)}}
  else if(fox){r.b.body.position.y-=.16*prep+.05*guard;turn('chest',.22*prep-.13*release);turn('neck',-.20*prep+.22*guard);
   turn('tail.base',-.23*prep+.20*release,0,.18*variant*prep);turn('tail.mid',-.23*prep+.29*release,0,.26*guard);
   for(const [s,k] of [['L',1],['R',-1]] as const){turn('ear.'+s,.20*prep-.40*guard,0,k*.27*guard);turn('fore.'+s+'.upper',-.20*prep+.36*release+.20*guard)}}
  else if(sea){turn('door',-.42*prep+.26*guard);turn('head',-.15*prep+.20*release);turn('pennant.base',.27*prep-.24*release);
   // A symmetrical coat with four arms extended in local X collapses to one outline when the arena faces west.
   // Alternate raised-forward/back-low opposing lanterns, then send the leading lantern out on its real elbow.
   const rest=ph==='recover'?.24*Math.sin(2.5*Math.PI*u)*(1-u):0;
   turn('body',-.16*prep+.23*release,variant*(-.36*prep+.31*release),variant*(-.09*prep+.12*release));turn('pennant.base',.30*prep-.39*release+rest);
   for(const [s,k] of [['L',1],['R',-1]] as const){const lead=k===-variant?1:0;
    turn('arm.high.'+s,0,k*(lead?-.86*prep+.49*release:+.63*prep-.68*release),k*((lead?.90:-.43)*prep+(lead?-.74:.52)*release+.40*rest));
    turn('arm.low.'+s,.12*prep-.19*release,k*((lead?.63:-.47)*prep+(lead?-.91:.61)*release),k*((lead?-.44:.56)*prep+.21*guard));
    turn('lamp.high.'+s,-.32*prep+.50*release,0,k*((lead?-.46:.4)*prep+.61*release));turn('lamp.low.'+s,.28*release,0,k*.24*prep)}}
  if(sprout&&!moss&&ph==='idle'){const t=Math.sin(2.8*time+(this.look==='moss-roller'?.61:0));r.b['body.CENTER'].position.y+=.019*t;
   turn('sprout.A',.09*t);turn('sprout.B',-.079*t);turn('rootClip.ROLL',0,.025*t,.024*t);r.b['squash.MASS'].scale.y*=1+.028*t}
  if(this.look==='bubble-shell'){turn('hinge.upper',.44*prep-.25*release+.30*guard);turn('hinge.lower',-.15*prep);turn('foot',-.11*release)}
  if(this.look==='echo-bat'||this.look==='paper-kite'){const flap=ph==='walk'||ph==='idle'?Math.sin(time*(this.look==='echo-bat'?11:4))*.12:0;
   for(const [s,k] of [['L',1],['R',-1]] as const){turn('wing.base.'+s,0,.18*prep,k*(.42*prep-.25*release+flap-.58*fall));turn('wing.mid.'+s,-.17*prep,0,k*.31*guard);turn('rim.'+s,0,.17*prep,k*(.36*prep-.24*release+flap));}
   turn('nose',.24*prep-.30*release);turn('tail.mid',.39*prep-.3*release);
   if(echoBatField(s,a)){
    const dive=ph==='active'&&a.phaseT>=ECHO_DIVE.first?smooth((a.phaseT-ECHO_DIVE.fire)/4)*(1-smooth((a.phaseT-14)/5)):0;
    const dropped=ph==='hurt'&&s.events.some(e=>e.kind==='reflect-contact'&&e.targetId===a.id&&e.echoWaveId!==undefined&&s.tick-e.tick<14)?1-u:0;
    r.b[body].position.y-=.19*dive+.12*dropped;turn(body,.42*dive+.38*dropped);
    for(const [side,sgn] of [['L',1],['R',-1]] as const)turn('wing.base.'+side,-.23*dive,0,sgn*(.41*dive+.48*dropped));
   }}
  if(this.look==='wind-guard'){turn('shield',-.35*prep+.42*guard,-.25*release);turn('shoulder.R',-.32*prep+.32*release);turn('tail.mid',.32*guard)}
  if(this.look==='lantern-sprite'){turn('handle',.40*prep-.27*release);turn('cap',-.23*prep+.24*guard);turn('pennant.mid',.26*prep-.27*release)}
  if(this.look==='leaf-tanuki'){turn('tail.base',-.41*prep+.28*release);turn('ear.L',.32*guard);turn('ear.R',.32*guard);turn('head',-.15*prep+.2*guard)}
  if(ph==='dead'&&!S.c.defeat){const k=smooth(u);turn(body,(moss?.60:fox?.70:.94)*k,0,(moss?.41:fox?1.03:.60)*k);r.b[body].position.y-=k*(sprout?.47:fox?.41:this.look==='paper-kite'?.44:sea?.62:.28);
   if(fox){turn('neck',.42*k);turn('tail.mid',-.40*k);for(const l of ['L','R']){turn('fore.'+l+'.upper',-.66*k);turn('hind.'+l+'.lower',.63*k)}}}
  if(hit>.02&&ph!=='dead'){turn(sprout?'face.CROWN':fox?'neck':r.b['chime.bracket']?'chime.bracket':r.b['hinge.upper']?'hinge.upper':r.b['shell.hinge']?'shell.hinge':r.b.head?'head':body,-.12*hit,this.thrust*.16*hit)}
  // Ground feet / gameplay roots stay put: load the actual weighted shell, not face.CROWN.
  // The old generic native-hit mask skipped rootClip.ROLL, ignoring 1,840 roller triangles.
  const age=s.tick-this.cutTick;
  if(age>=1&&age<17&&(this.look==='moss-roller'||this.look==='moss-hopper')){
   const a=age<=3?age/3:age<8?1-(age-3)*.105:age<12?.475-(age-8)*.148:.117*(age-17)/5;
   const sx=this.forceX*Math.cos(this.yaw)-this.forceZ*Math.sin(this.yaw),sz=this.forceX*Math.sin(this.yaw)+this.forceZ*Math.cos(this.yaw);
   const name=this.look==='moss-roller'?'rootClip.ROLL':'body.CENTER',core=r.b[name],sc=scale[this.look];
   // A four-frame compress, a short spring past rest and a full return, on only the struck body.
   core.position.x+=a*sx*.105/sc;core.position.z+=a*sz*.105/sc;core.position.y-=a*.042/sc;
   core.scale.x*=1+.072*a;core.scale.y*=1-.14*a;core.scale.z*=1+.048*a;
   turn(name,.15*a*sz,0,-.15*a*sx);
  }
  this.mossStomp?.apply(s,a,hit,this.thrust);this.moonClaws?.apply(s,a);this.lampLoad?.apply(r,s,a);this.liveBell?.apply(s,a);
  const until=s.moonCrackedUntil,remaining=(until??0)-s.tick;
  if(crab&&until!==undefined&&this.id==='crab-king'&&a===s.boss&&s.moonRematch&&
     a.foeArmor?.layers===0&&(remaining>0?ph==='hurt':remaining>-14&&(ph==='idle'||ph==='walk'||ph==='hurt'))){
   // Preserve standing source locals before adding this procedural layer. The
   // shared clip blender must not blend an already rolled pose and roll it twice.
   const body=r.b.body;crab.rewind=true;crab.bodyY=body.position.y;
   for(let i=0;i<r.nodes.length;i++)crab.rotation[i].copy(r.nodes[i].quaternion);
   // The live actor stays on his shell for the actual recovery; righting at
   // expiry is visual only and neither delays nor restarts any attack state.
   const fall=smooth((151-remaining)/16)*smooth((14+remaining)/14);
   turn('body',.10*fall,0,2.39*fall);
   for(const [side,sign] of [['L',1],['R',-1]] as const){
    for(let i=0;i<3;i++){turn('leg.'+side+'.'+i,.16*fall,0,-sign*.67*fall);turn('foot.'+side+'.'+i,.25*fall,0,-sign*.35*fall);}
    turn('arm.'+side,.44*fall,0,-sign*.31*fall);
   }
   this.world.updateMatrixWorld(true);
   // This stock skin is rigid-weighted, one known bone per unique bound vertex.
   // Find its actual support in world Y, not an assumed radius or a second mesh.
   for(let i=0;i<crab.mat.length;i++)crab.mat[i].multiplyMatrices(r.nodes[i].matrixWorld,r.skin.skeleton.boneInverses[i]);
   let bottom=Infinity;
   for(const v of S.v){const m=crab.mat[v[3]].elements;bottom=Math.min(bottom,(m[1]*v[0]+m[5]*v[1]+m[9]*v[2])*.001+m[13]);}
   const floor=a.y+.006-bottom;
   body.position.y+=remaining>0?floor:floor<0?floor*fall:floor;
  }
  // Keep visible weight on each original articulated leg, not on a scrolling foot texture.
  // A stance ends early when a tight turn exceeds its two-link reach; no stretched locked paw.
  this.world.updateMatrixWorld(true);let groundedFeet=0,slip=0;
  for(const f of this.feet){const phase=(this.g+f.offset)%1,support=ph==='walk'&&a.grounded&&a.speed>.06&&phase<.37;
   if(!support){f.plant=null;f.swing=true;continue}
   const sock=r.b[f.sole]??r.named[f.sole],tip=r.b[f.end],hi=r.b[f.upper],kn=r.b[f.lower];if(!sock||!tip||!hi||!kn)continue;
   const actual=sock.getWorldPosition(new T.Vector3()),joint=tip.getWorldPosition(new T.Vector3()),A=hi.getWorldPosition(new T.Vector3()),B=kn.getWorldPosition(new T.Vector3());
   if(!f.plant&&!f.swing)continue;
   if(!f.plant&&this.look==='crab-king'&&actual.y-a.y>.061)continue;
   if(!f.plant){f.plant=actual.clone();f.plant.y=a.y+.004;f.swing=false}
   const req=joint.clone().add(f.plant).sub(actual),len=A.distanceTo(B)+B.distanceTo(joint),excess=A.distanceTo(req)-len;
   if(excess>(this.look==='crab-king'?.018:.010)||Math.abs(actual.y-f.plant.y)>.34){f.plant=null;continue}
   const handQ=tip.getWorldQuaternion(new T.Quaternion()),pole=B.clone().sub(A).add(new T.Vector3(0,.02,lookKnee(this.look,f.upper)).applyAxisAngle(Y,this.yaw));
   chain(r,f.upper,f.lower,f.end,req,pole);if(f.end!==f.sole)forceQ(tip,handQ);
   const at=sock.getWorldPosition(X);f.gap=Math.hypot(at.x-f.plant.x,at.z-f.plant.z);slip=Math.max(slip,f.gap);groundedFeet++;
  }
  r.hit.value=hit;r.brk.value=this.brace;this.world.updateMatrixWorld(true);
  if(this.brace>.005)r.named['moss.foe.'+this.id+'.weak'].getWorldPosition(r.braceAt.value);
  this.hit*=Math.exp(-stepDt*13.5);this.brace*=Math.exp(-stepDt*5.8);
  this.world.userData.motion={look:this.look,id:this.id,phase:ph,sourceClip:S.c[c]?c:'runtime-joints',gait:this.g,progress:at,heading:this.yaw,sourceBlend:mix,impact:hit,brace:r.brk.value,supports:groundedFeet,supportDrift:slip};
 }
}
const lookKnee=(look:string,part:string)=>look.startsWith('maple-')?(part.startsWith('fore')?-.07:.10):.085;
export const actorCatalog:Readonly<Record<string,ReturnType<typeof defineActor>>>=Object.freeze(Object.fromEntries(Object.keys(sources).map(look=>[look,defineActor({schema:ACTOR_ADAPTER_ABI,look,originalSource:'assets/source/'+sources[look]+'.blend',rights:'Pre-existing, project-original editable rig',create:(id:string)=>{const a=new NativeCreature(look,id);return look==='maple-gold'&&id==='gold-fox'?withMapleGust(a):a}})])));
/** A lightweight accessory can re-use a real subsection of a project-owned donor.
 * This returns a static copy of native rest triangles; it never instantiates or hijacks another Pawn.
 * Its proportions/hinge transforms become those of the hero's wearable socket. Caller owns geometry. */
export function nativeAccessory(look:string,parts:readonly string[]){
 const s=unpack(look),ids=new Set(s.b.map((n,i)=>parts.includes(n[0])?i:-1).filter(i=>i>=0)),pos:number[]=[],cols:number[]=[],pal=s.p.map(h=>new T.Color('#'+h));
 for(const [a,b,c,m] of s.f){if(![a,b,c].every(i=>ids.has(s.v[i][3])))continue;const color=pal[m];for(const i of [a,b,c]){const v=s.v[i];pos.push(v[0]*.001,v[1]*.001,v[2]*.001);cols.push(color.r,color.g,color.b)}}
 if(!pos.length)throw Error('Empty original wearable section '+look+': '+parts);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(cols,3));g.computeVertexNormals();g.computeBoundingBox();const B=g.boundingBox!,w=B.max.clone().sub(B.min),c=B.getCenter(new T.Vector3());g.translate(-c.x,-B.min.y,-c.z);g.scale(1/Math.max(.001,w.x),1/Math.max(.001,w.y),1/Math.max(.001,w.z));return g;
}
