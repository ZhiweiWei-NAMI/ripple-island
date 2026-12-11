/** 赤枫双狐起手强区分光学骨骼驱动：
 * - 红狐 (`maple-red`, `id === 'red-fox'`)：低伏弓背前压、四肢屈伏贴地、巨尾向后平拉，呈水平楔形冲刺预备态；
 * - 金狐 (`maple-gold`, `id === 'gold-fox'`)：臀部后坐重心后移、昂首挺胸鼓腮、尾巴高拱向前卷曲，吐风帧前甩吐出双青金风刃。
 * 纯视觉骨骼层，每次 `native.update` 前完整还原原生缓冲，绝不写入任何 Pawn 状态、碰撞盒或待机/受击残留。
 */
import {Euler,Quaternion,Vector3} from 'three';
import type {PaperRig} from './PaperRig.ts';
import type {ActorAdapter} from './assetAdapter.ts';
import {chain,forceQ} from './pose.ts';

const clamp01=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(x:number)=>{const u=clamp01(x);return u*u*(3-2*u);};

const FOX_BONES=[
 'body','chest','neck','head','jaw','ear.L','ear.R','cheek.L','cheek.R',
 'tail.base','tail.mid','tail.tip',
 ...(['fore','hind'] as const).flatMap(p=>
  (['R','L'] as const).flatMap(s=>(['upper','lower','paw'] as const).map(i=>`${p}.${s}.${i}`)))
] as const;

type LimbRest={
 side:'L'|'R';
 part:'fore'|'hind';
 parentName:'chest'|'body';
 upperName:string;
 lowerName:string;
 pawName:string;
 shoulderLocal:Vector3;
 pawRootLocal:Vector3;
};

function captureRigRest(r:PaperRig){
 r.world.updateMatrixWorld(true);
 const items=Object.fromEntries(FOX_BONES.map(n=>{
  const b=r.b[n];
  return [n,{
   b,
   rest:b.position.clone(),
   rp:b.quaternion.clone(),
   rs:b.scale.clone(),
   p:b.position.clone(),
   q:b.quaternion.clone(),
   s:b.scale.clone(),
  }];
 }));
 const rootBone=r.b.root;
 const limbs:LimbRest[]=(['L','R'] as const).flatMap(side=>
  (['fore','hind'] as const).map(part=>{
   const parentName=part==='fore'?'chest':'body';
   const parentBone=r.b[parentName];
   const upperName=`${part}.${side}.upper`;
   const lowerName=`${part}.${side}.lower`;
   const pawName=`${part}.${side}.paw`;
   const shoulderLocal=parentBone.worldToLocal(r.b[upperName].getWorldPosition(new Vector3()));
   const pawRootLocal=rootBone.worldToLocal(r.b[pawName].getWorldPosition(new Vector3()));
   return {side,part,parentName,upperName,lowerName,pawName,shoulderLocal,pawRootLocal};
  })
 );
 return {items,limbs,rootBone};
}

/** 红狐 (`red-fox`) 近战扑击/横扫起手低伏前压楔形蓄势驱动；非双灵战或待机/巡逻/受击打断立即零残留还原。 */
export function withMaplePounce<T extends ActorAdapter&{rig:PaperRig}>(native:T):ActorAdapter&{rig:PaperRig}{
 const r=native.rig,{items,limbs,rootBone}=captureRigRest(r);
 const Q=new Quaternion(),localQ=new Quaternion(),rootWorldQ=new Quaternion(),qSaveU=new Quaternion(),qSaveL=new Quaternion(),qSaveP=new Quaternion();
 const e=new Euler(0,0,0,'YXZ'),P=new Vector3(),delta=new Vector3(),workA=new Vector3(),workB=new Vector3(),poleW=new Vector3();
 let applied=false,epoch=-1,tick=-1,g=0;

 const aim=(n:string,x=0,y=0,z=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1)=>{
  const j=items[n],b=j.b;
  b.quaternion.slerp(Q.copy(j.rp).multiply(localQ.setFromEuler(e.set(x,y,z,'YXZ'))),g);
  b.position.lerp(P.copy(j.rest).add(delta.set(dx,dy,dz)),g);
  b.scale.lerp(P.set(j.rs.x*sx,j.rs.y*sy,j.rs.z*sz),g);
 };

 return {
  rig:r,
  world:native.world,
  setHitWhite:weight=>native.setHitWhite?.(weight),
  dispose:()=>native.dispose(),
  update(S,a){
   if(S.epoch===epoch&&S.tick===tick)return;
   tick=S.tick;epoch=S.epoch;
   if(applied){
    for(const n of FOX_BONES){const j=items[n];j.b.position.copy(j.p);j.b.quaternion.copy(j.q);j.b.scale.copy(j.s);}
    applied=false;
   }
   native.update(S,a);
   const j=S.journey,phase=a.phase;
   if(j?.island!=='red-maple'||j.region!=='arena'||j.encounter!=='boss'||a!==S.boss||a.id!=='red-fox'||a.look!=='maple-red'||!S.cue||phase!=='windup')return;

   const t=a.phaseT,wind=true;
   const u=clamp01(t/Math.max(1,a.phaseDuration));
   const crouch=1-Math.pow(1-u,2.15);
   const lunge=0;
   g=smooth((t+2)/4);
   if(g<=.0001)return;

   for(const n of FOX_BONES){const h=items[n];h.p.copy(h.b.position);h.q.copy(h.b.quaternion);h.s.copy(h.b.scale);}
   applied=true;

   // 低伏前倾弓背楔形：重心压低并前移蓄势，出招帧向前腾跃伸展
   aim('body',.35*crouch-.22*lunge,0,0,0,-.265*crouch+.08*lunge,.115*crouch+.14*lunge);
   aim('chest',.12*crouch-.14*lunge,0,0);
   aim('neck',-.14*crouch+.08*lunge,0,0);
   aim('head',-.22*crouch+.12*lunge,0,0);
   aim('jaw',.10*crouch+.42*lunge,0,0);
   for(const [s,k] of [['L',1],['R',-1]] as const){
    aim('ear.'+s,-.46*crouch-.28*lunge,0,k*(-.18*crouch));
    aim('cheek.'+s,0,0,k*(-.04*crouch));
   }
   // 巨尾向后平拉压低，与压低的前倾背脊连成贴地水平冲刺楔形
   aim('tail.base',-1.10*crouch-.52*lunge,0,0);
   aim('tail.mid',-.28*crouch-.22*lunge,0,0);
   aim('tail.tip',-.18*crouch+.10*lunge,0,0);

   native.world.updateMatrixWorld(true);
   const limbGain=wind?g:g*(1-smooth(t/4));
   if(limbGain>.001){
    rootBone.getWorldQuaternion(rootWorldQ);
    for(const limb of limbs){
     const upper=r.b[limb.upperName],lower=r.b[limb.lowerName],paw=r.b[limb.pawName];
     qSaveU.copy(upper.quaternion);qSaveL.copy(lower.quaternion);qSaveP.copy(paw.quaternion);
     const shWorld=workA.copy(limb.shoulderLocal).applyMatrix4(r.b[limb.parentName].matrixWorld);
     upper.position.lerp(rootBone.worldToLocal(shWorld),limbGain);
     upper.updateWorldMatrix(true,true);
     const k=limb.side==='L'?1:-1;
     workB.copy(limb.pawRootLocal);
     workB.x+=k*.035*crouch;
     workB.z+=(limb.part==='fore'?.045*crouch+.14*lunge:-.025*crouch-.10*lunge);
     workB.y+=(limb.part==='fore'?.12*lunge:.04*lunge);
     rootBone.localToWorld(workB);
     if(limb.part==='fore')poleW.set(k*(.18+.22*crouch),.05,-1).transformDirection(rootBone.matrixWorld);
     else poleW.set(k*.18,.08,1).transformDirection(rootBone.matrixWorld);
     chain(r,limb.upperName,limb.lowerName,limb.pawName,workB,poleW);
     forceQ(paw,rootWorldQ);
     if(limbGain<1){
      upper.quaternion.slerpQuaternions(qSaveU,upper.quaternion,limbGain);
      lower.quaternion.slerpQuaternions(qSaveL,lower.quaternion,limbGain);
      paw.quaternion.slerpQuaternions(qSaveP,paw.quaternion,limbGain);
     }
    }
   }
   native.world.updateMatrixWorld(true);
  }
 };
}

/** 金狐 (`gold-fox`) 吐双风起手：明显后坐臀部下沉、昂首挺胸鼓腮、尾巴大幅向上向前卷曲拱起，吐风帧前甩释放双青金风刃。 */
export function withMapleGust<T extends ActorAdapter&{rig:PaperRig}>(native:T):ActorAdapter&{rig:PaperRig}{
 const r=native.rig,{items,limbs,rootBone}=captureRigRest(r);
 const Q=new Quaternion(),localQ=new Quaternion(),rootWorldQ=new Quaternion(),qSaveU=new Quaternion(),qSaveL=new Quaternion(),qSaveP=new Quaternion();
 const e=new Euler(0,0,0,'YXZ'),P=new Vector3(),delta=new Vector3(),workA=new Vector3(),workB=new Vector3(),poleW=new Vector3();
 let applied=false,epoch=-1,tick=-1,g=0;

 const aim=(n:string,x=0,y=0,z=0,dx=0,dy=0,dz=0,sx=1,sy=1,sz=1)=>{
  const j=items[n],b=j.b;
  b.quaternion.slerp(Q.copy(j.rp).multiply(localQ.setFromEuler(e.set(x,y,z,'YXZ'))),g);
  b.position.lerp(P.copy(j.rest).add(delta.set(dx,dy,dz)),g);
  b.scale.lerp(P.set(j.rs.x*sx,j.rs.y*sy,j.rs.z*sz),g);
 };

 return {
  rig:r,
  world:native.world,
  setHitWhite:weight=>native.setHitWhite?.(weight),
  dispose:()=>native.dispose(),
  update(S,a){
   if(S.epoch===epoch&&S.tick===tick)return;
   tick=S.tick;epoch=S.epoch;
   if(applied){
    for(const n of FOX_BONES){const j=items[n];j.b.position.copy(j.p);j.b.quaternion.copy(j.q);j.b.scale.copy(j.s);}
    applied=false;
   }
   native.update(S,a);
   const j=S.journey,phase=a.phase,c=S.addCues?.[0];
   if(j?.island!=='red-maple'||j.region!=='arena'||j.encounter!=='boss'||a!==S.adds?.[0]||a.id!=='gold-fox'||a.look!=='maple-gold'||c?.kind!=='sweep'||c.activeFirst!==4||c.activeLast!==4||(phase!=='windup'&&phase!=='active'))return;

   const t=a.phaseT,wind=phase==='windup';
   const u=clamp01(t/Math.max(1,a.phaseDuration));
   const inhale=wind?1-Math.pow(1-u,2.15):1-smooth(t/4);
   const out=wind?0:smooth(t/4)*(1-smooth((t-7)/8));
   const spill=wind?0:Math.sin(Math.PI*smooth((t-4)/11));
   g=wind?smooth((t+2)/4):1-smooth((t-11)/8);
   if(g<=.0001)return;

   for(const n of FOX_BONES){const h=items[n];h.p.copy(h.b.position);h.q.copy(h.b.quaternion);h.s.copy(h.b.scale);}
   applied=true;

   // 后坐挺胸蓄风：臀部后移坐稳后肢，前胸与头部大幅昂起扩张；出招瞬间前甩胸腔吐出双风刃
   aim('body',-.24*inhale+.22*out,0,0,0,-.038*inhale-.032*out,-.155*inhale+.075*out);
   aim('chest',-.34*inhale+.26*out,0,0,0,.072*inhale-.020*out,-.025*inhale+.030*out,1+.12*inhale,1+.06*inhale,1+.08*inhale);
   aim('neck',-.16*inhale+.22*out-.10*spill,0,0);
   aim('head',.48*inhale-.16*out,0,0);
   aim('jaw',.20*inhale+1.02*out+.13*spill);
   for(const [s,k] of [['L',1],['R',-1]] as const){
    aim('cheek.'+s,0,0,k*.08*inhale,k*.025*inhale,.018*inhale,0,1+.28*inhale,1+.18*inhale,1+.09*inhale);
    aim('ear.'+s,.10*inhale-.44*out,0,k*(-.10*inhale-.18*out));
   }
   // 尾巴大幅向上并向背脊前方卷曲拱起，吐风帧随气流后甩舒展
   aim('tail.base',.46*inhale-.60*out+.16*spill,.06*inhale-.045*out,.10*inhale-.08*out,0,.16*inhale,.08*inhale);
   aim('tail.mid',.42*inhale-.34*out-.10*spill,-.06*inhale,.06*inhale);
   aim('tail.tip',.32*inhale-.18*out+.09*spill);

   native.world.updateMatrixWorld(true);
   const limbGain=wind?g:1-smooth((t-15)/4);
   if(limbGain>.001){
    rootBone.getWorldQuaternion(rootWorldQ);
    for(const limb of limbs){
     const upper=r.b[limb.upperName],lower=r.b[limb.lowerName],paw=r.b[limb.pawName];
     qSaveU.copy(upper.quaternion);qSaveL.copy(lower.quaternion);qSaveP.copy(paw.quaternion);
     const shWorld=workA.copy(limb.shoulderLocal).applyMatrix4(r.b[limb.parentName].matrixWorld);
     upper.position.lerp(rootBone.worldToLocal(shWorld),limbGain);
     upper.updateWorldMatrix(true,true);
     const k=limb.side==='L'?1:-1;
     workB.copy(limb.pawRootLocal);
     workB.x+=k*.015*inhale;
     workB.z+=(limb.part==='fore'?-.055*inhale+.03*out:-.035*inhale);
     rootBone.localToWorld(workB);
     if(limb.part==='fore')poleW.set(k*.14,.05,-1).transformDirection(rootBone.matrixWorld);
     else poleW.set(k*.18,.08,1).transformDirection(rootBone.matrixWorld);
     chain(r,limb.upperName,limb.lowerName,limb.pawName,workB,poleW);
     forceQ(paw,rootWorldQ);
     if(limbGain<1){
      upper.quaternion.slerpQuaternions(qSaveU,upper.quaternion,limbGain);
      lower.quaternion.slerpQuaternions(qSaveL,lower.quaternion,limbGain);
      paw.quaternion.slerpQuaternions(qSaveP,paw.quaternion,limbGain);
     }
    }
   }
   native.world.updateMatrixWorld(true);
  }
 };
}
