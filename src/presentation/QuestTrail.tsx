import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {Color,Object3D,type InstancedMesh,type MeshBasicMaterial} from 'three';
import {groundHeight,OCEAN_Y,dist,type WorldPoint as P} from '../islands/world';
import {surfaceHeight} from '../game/physics';
import type {Runtime} from '../game/contract';
import {chartPath,spaceFor,prepareGuide,guideBeads,type GuideLine,type PlanSpace} from './quest-path';
import {beadIndoorWeight,guideDotAppearance,INDOOR_DIM_EPSILON,stepIndoorDim,trailIndoorTarget} from './quest-trail-dim';
import {readTrail} from './trail-link';
const N=18;
type GuideCache={key:string; zoneKey:string; line:GuideLine|null; env:PlanSpace|null; last:P; tick:number; checked:P|null; points:P[]; dim:number; appliedDim:number};
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D()),tint=useRef(new Color());
 const cache=useRef<GuideCache>({key:'',zoneKey:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[],dim:0,appliedDim:-1});
 useFrame((_,delta)=>{const s=runtime.state,j=s.journey,req=readTrail(s),g=req?.goal,base=dark.current,glow=lit.current;if(!base||!glow)return;
 const c=cache.current;
 const hide=()=>{base.visible=glow.visible=false;base.count=glow.count=0;base.userData.indoorDim=0;glow.userData.indoorDim=0;c.checked=null;c.points=[];c.appliedDim=-1;};
 if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){hide();return;}
 const p=s.hero,step=j.region==='sea'?1.20:.69;
 const zoneKey=`${s.epoch}/${j.region}/${j.island}`;
 const targetDim=trailIndoorTarget(j.region,j.island,p);
 if(zoneKey!==c.zoneKey){c.zoneKey=zoneKey;c.dim=targetDim;c.appliedDim=-1;}
 else{c.dim=stepIndoorDim(c.dim,targetDim,delta);}
 const applyAppearance=(pts:P[])=>{
  const trailStyle=guideDotAppearance(c.dim);
  const baseMat=base.material as MeshBasicMaterial,glowMat=glow.material as MeshBasicMaterial;
  baseMat.opacity=trailStyle.footingOpacity;
  glowMat.opacity=trailStyle.lightOpacity;
  const col=tint.current;
  for(let i=0;i<pts.length;i++){
   const beadStyle=guideDotAppearance(beadIndoorWeight(j.region,j.island,pts[i],c.dim));
   col.set(beadStyle.footingHex);base.setColorAt(i,col);
   col.set(beadStyle.lightHex);glow.setColorAt(i,col);
  }
  if(base.instanceColor)base.instanceColor.needsUpdate=true;
  if(glow.instanceColor)glow.instanceColor.needsUpdate=true;
  c.appliedDim=c.dim;
  base.userData.indoorDim=c.dim;
  glow.userData.indoorDim=c.dim;
  glow.userData.emissiveWeight=trailStyle.emissiveWeight;
 };
 const dimDirty=Math.abs(c.dim-c.appliedDim)>INDOOR_DIM_EPSILON;
 const key=[s.epoch,j.region,j.island,j.flags.length,j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
 if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z){
  const shown=c.points.length>0;
  base.visible=glow.visible=shown;
  if(shown&&dimDirty)applyAppearance(c.points);
  return;
 }
 c.checked={x:p.x,z:p.z};
 let pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
  c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
  pts=c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 }
 if(!pts.length){hide();base.userData.waypoints=[];base.userData.task=g.id;return;}
 base.visible=glow.visible=true;
 // Skip matrix uploads only when all displayed points are precisely the checked ones.
 if(base.userData.task===g.id&&pts.length===c.points.length&&pts.every((pt,i)=>pt.x===c.points[i].x&&pt.z===c.points[i].z)){
  if(dimDirty)applyAppearance(pts);
  return;
 }
 c.points=pts;
 base.count=glow.count=pts.length;const ob=dummy.current;for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;base.userData.waypoints=pts;base.userData.task=g.id;
 applyAppearance(pts);
 });
 return <group name="quest.ground-path"><instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#ffffff" toneMapped={false} depthWrite={false} transparent/></instancedMesh><instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#ffffff" toneMapped={false} depthWrite={false} transparent/></instancedMesh></group>;
}
