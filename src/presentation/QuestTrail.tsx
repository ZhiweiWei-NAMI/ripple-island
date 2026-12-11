import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {Object3D,type InstancedMesh} from 'three';
import {groundHeight,OCEAN_Y,dist,type WorldPoint as P} from '../islands/world';
import {surfaceHeight} from '../game/physics';
import type {Runtime} from '../game/contract';
import {chartPath,spaceFor,prepareGuide,guideBeads,type GuideLine,type PlanSpace} from './quest-path';
import {readTrail} from './trail-link';
const N=18;
type GuideCache={key:string; line:GuideLine|null; env:PlanSpace|null; last:P; tick:number; checked:P|null; points:P[]};
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D());
 const cache=useRef<GuideCache>({key:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[]});
 useFrame(()=>{const s=runtime.state,j=s.journey,req=readTrail(s),g=req?.goal,base=dark.current,glow=lit.current;if(!base||!glow)return;
 const hide=()=>{base.visible=glow.visible=false;};if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){hide();return;}
 const c=cache.current,p=s.hero,step=j.region==='sea'?1.20:.69;
 const key=[s.epoch,j.region,j.island,j.flags.length,j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
 if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z){base.visible=glow.visible=c.points.length>0;return;}
 c.checked={x:p.x,z:p.z};
 let pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
  c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
  pts=c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 }
 if(!pts.length){hide();c.points=[];base.userData.waypoints=[];base.userData.task=g.id;return;}
 base.visible=glow.visible=true;
 // Skip matrix uploads only when all displayed points are precisely the checked ones.
 if(base.userData.task===g.id&&pts.length===c.points.length&&pts.every((p,i)=>p.x===c.points[i].x&&p.z===c.points[i].z))return;
 c.points=pts;
 base.count=glow.count=pts.length;const ob=dummy.current;for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;base.userData.waypoints=pts;base.userData.task=g.id;
 });
 return <group name="quest.ground-path"><instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh><instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh></group>;
}
