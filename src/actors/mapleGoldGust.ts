/** 赤枫双狐 / the gold fox's *actual* paired, low gust. Optical adapter only; no copied other-fox animation or state writes. */
import {Euler,Quaternion,Vector3} from 'three';import type {PaperRig} from './PaperRig';import type {ActorAdapter} from './assetAdapter';
const smooth=(x:number)=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
/** Restore before the old native driver samples its crossfade or its walk. Red's melee and the travelling shop fox never instantiate this. */
export function withMapleGust<T extends ActorAdapter&{rig:PaperRig}>(native:T):ActorAdapter&{rig:PaperRig}{
 const r=native.rig,Q=new Quaternion(),localQ=new Quaternion(),e=new Euler(0,0,0,'YXZ'),P=new Vector3(),delta=new Vector3();const names=['body','chest','neck','head','jaw','ear.L','ear.R','cheek.L','cheek.R','tail.base','tail.mid','tail.tip',...['fore','hind'].flatMap(p=>['R','L'].flatMap(s=>['upper','lower','paw'].map(i=>p+'.'+s+'.'+i)))];
 const items=Object.fromEntries(names.map(n=>{const b=r.b[n];return[n,{b,rest:b.position.clone(),rp:b.quaternion.clone(),rs:b.scale.clone(),p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()}]}));let applied=false,epoch=-1,tick=-1,g=0;
 const aim=(n:string,x=0,y=0,z=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1)=>{const j=items[n],b=j.b;b.quaternion.slerp(Q.copy(j.rp).multiply(localQ.setFromEuler(e.set(x,y,z,'YXZ'))),g);b.position.lerp(P.copy(j.rest).add(delta.set(dx,dy,dz)),g);b.scale.lerp(P.set(j.rs.x*sx,j.rs.y*sy,j.rs.z*sz),g)};
 return{rig:r,world:native.world,setHitWhite:weight=>native.setHitWhite?.(weight),dispose:()=>native.dispose(),update(S,a){if(S.epoch===epoch&&S.tick===tick)return;tick=S.tick;epoch=S.epoch;if(applied){for(const n of names){const j=items[n];j.b.position.copy(j.p);j.b.quaternion.copy(j.q);j.b.scale.copy(j.s)}applied=false;}
  native.update(S,a);const j=S.journey,phase=a.phase,c=S.addCues?.[0];if(j?.island!=='red-maple'||j.region!=='arena'||j.encounter!=='boss'||a!==S.adds?.[0]||a.id!=='gold-fox'||a.look!=='maple-gold'||c?.kind!=='sweep'||c.activeFirst!==4||c.activeLast!==4||phase!=='windup'&&phase!=='active')return;
  const t=a.phaseT,wind=phase==='windup',inhale=wind?smooth((t-2)/26):1-smooth(t/4),out=wind?0:smooth(t/4)*(1-smooth((t-7)/8)),spill=wind?0:Math.sin(Math.PI*smooth((t-4)/11));g=wind?smooth((t+1)/12):1-smooth((t-11)/8);if(g<=.0001)return;
  for(const n of names){const h=items[n];h.p.copy(h.b.position);h.q.copy(h.b.quaternion);h.s.copy(h.b.scale)}applied=true;
  // The original red/gold shared crouch buried Gold's belly in this arena and tilted its mouth beside the two emitted seeds.
  // Hold a planted four-paw body; the *chest/neck*, native upper muzzle and lower jaw articulate separately.
  aim('body',-.09*inhale+.035*out,0,0,0,-.022*inhale-.044*out,-.055*inhale-.023*out);
  aim('chest',-.22*inhale+.095*out,0,0,0,0,0,1+.095*inhale,1+.04*inhale,1+.045*inhale);
  aim('neck',-.30*inhale-.145*out-.12*spill,0,0);
  aim('head',.095*inhale-.072*out,0,0);
  aim('jaw',.37*inhale+1.01*out+.13*spill);
  for(const [s,k] of [['L',1],['R',-1]] as const){
   aim('cheek.'+s,0,0,k*.075*inhale,k*.025*inhale,.017*inhale,0,1+.27*inhale,1+.17*inhale,1+.085*inhale);
   aim('ear.'+s,-.17*inhale-.44*out,0,k*(-.31*inhale-.18*out));
   const bodyGain=g;g=wind?g:1-smooth((t-15)/4);for(const f of ['fore','hind']){aim(f+'.'+s+'.upper',0,0,0,k*.011,-.022,f==='fore'?.013:-.008);aim(f+'.'+s+'.lower');aim(f+'.'+s+'.paw');}g=bodyGain;
  }
  // Load the original cream brush above the hindquarters; let it trail the breath rather than playing a second fake strike.
  aim('tail.base',-.15*inhale-.65*out+.16*spill,.14*inhale-.045*out,.27*inhale-.10*out);
  aim('tail.mid',.31*inhale-.37*out-.10*spill,-.12*inhale,.11*inhale);
  aim('tail.tip',.24*inhale-.20*out+.097*spill);native.world.updateMatrixWorld(true);
 }};
}
