import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {Object3D,type InstancedMesh} from 'three';
import {groundHeight,OCEAN_Y,dist,type WorldPoint as P} from '../islands/world';
import {surfaceHeight} from '../game/physics';
import type {Runtime} from '../game/contract';
import {beadsFrom,chartPath,spaceFor,segmentClear,type PlanSpace} from './quest-path';
import {readTrail} from './trail-link';
const N=18;
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D()),cache=useRef<{key:string; path:P[]; env:PlanSpace|null; last:P;tick:number;paint:string}>({key:'',path:[],env:null,last:{x:0,z:0},tick:0,paint:''});
 useFrame(()=>{const s=runtime.state,j=s.journey,req=readTrail(s),g=req?.goal,base=dark.current,glow=lit.current;if(!base||!glow)return;
 const hide=()=>{base.visible=glow.visible=false;};if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){hide();return;}
 const c=cache.current,p=s.hero,key=[s.epoch,j.region,j.island,j.flags.length,g.id,g.target.x,g.target.z].join('/');let pts=key===c.key?beadsFrom(c.path,p,j.region==='sea'?1.20:.69,N):[];
 const drift=pts.length>0&&c.env&&s.tick-c.tick>12&&dist(p,c.last)>.48&&!segmentClear(p,pts[0],c.env);
 if(key!==c.key||drift||(!pts.length&&dist(p,c.last)>.36&&s.tick-c.tick>12)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;c.path=c.env?chartPath({...c.last},g.target,(g.reach||.8)*.84,c.env):[];pts=beadsFrom(c.path,p,j.region==='sea'?1.2:.69,N);c.paint='';
 }
 if(!pts.length){hide();base.userData.waypoints=[];base.userData.task=g.id;return;}
 base.visible=glow.visible=true;const hash=key+'/'+Math.round(pts[0].x*32)+','+Math.round(pts[0].z*32)+'/'+pts.length;if(hash===c.paint)return;c.paint=hash;
 base.count=glow.count=pts.length;const ob=dummy.current;for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;base.userData.waypoints=pts;base.userData.task=g.id;
 });
 return <group name="quest.ground-path"><instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh><instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh></group>;
}
