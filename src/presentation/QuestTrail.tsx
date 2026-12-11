import {useFrame} from '@react-three/fiber';
import {useMemo,useRef} from 'react';
import {Object3D,type Group,type InstancedMesh,type Mesh,type MeshBasicMaterial} from 'three';
import {groundHeight,OCEAN_Y,dist,type WorldPoint as P} from '../islands/world';
import {surfaceHeight} from '../game/physics';
import type {Runtime} from '../game/contract';
import {chartPath,spaceFor,prepareGuide,guideBeads,type GuideLine,type PlanSpace} from './quest-path';
import {evaluateGuideHalo,guideBeadConvergenceScale} from './quest-halo';
import {readTrail} from './trail-link';
const N=18;
type GuideCache={key:string; line:GuideLine|null; env:PlanSpace|null; last:P; tick:number; checked:P|null; points:P[]; haloGoalKey:string|null; haloVisible:boolean};
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D());
 const haloGroup=useRef<Group>(null);
 const haloFooting=useRef<Mesh>(null),haloAura=useRef<Mesh>(null),haloRing=useRef<Mesh>(null);
 const haloFootingMat=useRef<MeshBasicMaterial>(null),haloAuraMat=useRef<MeshBasicMaterial>(null),haloRingMat=useRef<MeshBasicMaterial>(null);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const cache=useRef<GuideCache>({key:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[],haloGoalKey:null,haloVisible:false});
 useFrame(()=>{
  const s=runtime.state,j=s.journey,req=readTrail(s),g=req?.goal,base=dark.current,glow=lit.current,hg=haloGroup.current;
  if(!base||!glow)return;
  const hideHalo=()=>{
   if(!hg)return;
   hg.visible=false;
   hg.userData.converged=false;
   hg.userData.task=null;
   hg.userData.target=null;
   hg.userData.reason='inactive';
  };
  const hide=()=>{base.visible=glow.visible=false;hideHalo();cache.current.haloGoalKey=null;cache.current.haloVisible=false;};
  const active=Boolean(s.playing&&!s.paused&&j&&req?.enabled&&g?.target&&!j.transition&&!s.cue&&!s.addCues?.length&&!g.combat&&g.region===j.region);
  if(!active||!j||!g?.target){hide();return;}
  const c=cache.current,p=s.hero,step=j.region==='sea'?1.20:.69;
  const key=[s.epoch,j.region,j.island,j.flags.length,j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
  let pts:P[];
  let reused=false;
  if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z){
   pts=c.points;reused=true;
  }else{
   c.checked={x:p.x,z:p.z};
   pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
   if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
    c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
    c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
    pts=c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
   }
  }
  const halo=evaluateGuideHalo({
   active:true,
   region:j.region,
   island:j.island,
   goal:g,
   hero:p,
   beads:pts,
   elapsedSec:s.elapsed,
   reducedMotion:Boolean(calm?.matches),
   prevGoalKey:c.haloGoalKey,
  });
  c.haloGoalKey=halo.goalKey;
  if(hg){
   if(halo.visible&&halo.target){
    hg.visible=true;
    hg.position.set(halo.target.x,0,halo.target.z);
    if(haloFooting.current){
     haloFooting.current.position.set(0,halo.footingY,0);
     haloFooting.current.scale.set(halo.innerRadius,halo.innerRadius,1);
    }
    if(haloAura.current){
     haloAura.current.position.set(0,halo.auraY,0);
     haloAura.current.scale.set(halo.outerRadius,halo.outerRadius,1);
     haloAura.current.rotation.set(-Math.PI*.5,0,halo.rotationY);
    }
    if(haloRing.current){
     haloRing.current.position.set(0,halo.ringY,0);
     haloRing.current.scale.set(halo.innerRadius,halo.innerRadius,1);
     haloRing.current.rotation.set(-Math.PI*.5,0,-halo.rotationY);
    }
    if(haloFootingMat.current)haloFootingMat.current.opacity=halo.footingOpacity;
    if(haloAuraMat.current)haloAuraMat.current.opacity=halo.outerOpacity;
    if(haloRingMat.current)haloRingMat.current.opacity=halo.innerOpacity;
    hg.userData={
     task:halo.goalId,
     converged:halo.converged,
     reason:halo.reason,
     target:halo.target,
     surfaceY:halo.surfaceY,
     haloY:halo.ringY,
     tailDistance:halo.tailDistance,
     heroDistance:halo.heroDistance,
     reducedMotion:halo.reducedMotion,
     breath:halo.breath,
     innerOpacity:halo.innerOpacity,
     outerOpacity:halo.outerOpacity,
     radius:halo.innerRadius,
    };
   }else{
    hideHalo();
    hg.userData.reason=halo.reason;
    hg.userData.task=halo.goalId;
    hg.userData.tailDistance=halo.tailDistance;
    hg.userData.heroDistance=halo.heroDistance;
   }
  }
  const haloChanged=c.haloVisible!==halo.visible;
  c.haloVisible=halo.visible;
  if(!pts.length){
   base.visible=glow.visible=false;c.points=[];base.userData.waypoints=[];base.userData.task=g.id;return;
  }
  base.visible=glow.visible=true;
  // Skip matrix uploads only when displayed points and halo convergence state are unchanged.
  if((reused&&!haloChanged)||(!haloChanged&&base.userData.task===g.id&&pts.length===c.points.length&&pts.every((pt,i)=>pt.x===c.points[i].x&&pt.z===c.points[i].z)))return;
  c.points=pts;
  base.count=glow.count=pts.length;const ob=dummy.current;for(let i=0;i<pts.length;i++){
   const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
   const converge=guideBeadConvergenceScale(t,g.target,halo.visible);
   const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9)*converge;ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
   ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
  }base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;base.userData.waypoints=pts;base.userData.task=g.id;
 });
 return (
  <group name="quest.ground-path">
   <instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh>
   <instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh>
   <group ref={haloGroup} name="quest.path.target-halo" visible={false}>
    <mesh ref={haloFooting} name="quest.path.halo-footing" rotation={[-Math.PI*.5,0,0]} frustumCulled={false}><ringGeometry args={[.78,1.06,32]}/><meshBasicMaterial ref={haloFootingMat} color="#22564d" transparent opacity={.28} toneMapped={false} depthWrite={false}/></mesh>
    <mesh ref={haloAura} name="quest.path.halo-aura" rotation={[-Math.PI*.5,0,0]} frustumCulled={false}><ringGeometry args={[.68,1.18,32]}/><meshBasicMaterial ref={haloAuraMat} color="#ffe680" transparent opacity={.30} toneMapped={false} depthWrite={false}/></mesh>
    <mesh ref={haloRing} name="quest.path.halo-ring" rotation={[-Math.PI*.5,0,0]} frustumCulled={false}><ringGeometry args={[.84,1.00,32]}/><meshBasicMaterial ref={haloRingMat} color="#fff3a1" transparent opacity={.72} toneMapped={false} depthWrite={false}/></mesh>
   </group>
  </group>
 );
}
