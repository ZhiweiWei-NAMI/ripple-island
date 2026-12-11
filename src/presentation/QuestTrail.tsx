import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import {Object3D,type InstancedMesh} from 'three';
import type {Runtime} from '../game/contract';
import {readTrail} from './trail-link';
import {QUEST_TRAIL_MAX_DOTS,createQuestTrailCache,stepQuestTrailFrame,type GuideCache} from './quest-trail-frame';

export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D());
 const cache=useRef<GuideCache>(createQuestTrailCache());
 useFrame(()=>{
  const base=dark.current,glow=lit.current;
  if(!base||!glow)return;
  stepQuestTrailFrame(runtime.state,readTrail(runtime.state),base,glow,cache.current,dummy.current);
 });
 return <group name="quest.ground-path"><instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,QUEST_TRAIL_MAX_DOTS]} count={0} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh><instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,QUEST_TRAIL_MAX_DOTS]} count={0} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh></group>;
}
