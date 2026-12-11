import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {Object3D,type InstancedMesh} from 'three';
import type {Runtime} from '../game/contract';
import {MAX_TRAIL_BEADS,emptyGuideCache,syncTrailMeshes,type GuideCache} from './quest-path';
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),ring=useRef<InstancedMesh>(null),dummy=useRef(new Object3D());
 const cache=useRef<GuideCache>(emptyGuideCache());
 useFrame(()=>{
  const base=dark.current,glow=lit.current,halo=ring.current;
  if(!base||!glow||!halo)return;
  syncTrailMeshes(runtime.state,cache.current,base,glow,halo,dummy.current);
 });
 return <group name="quest.ground-path">
  <instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,MAX_TRAIL_BEADS]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh>
  <instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,MAX_TRAIL_BEADS]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh>
  <instancedMesh ref={ring} name="quest.path.ring" args={[undefined,undefined,2]} visible={false} frustumCulled={false}><ringGeometry args={[.26,.38,28]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh>
 </group>;
}
