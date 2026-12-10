import {useEffect,useRef,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {airGlass,BEAM_OFFSET,BEAM_PITCH,lensYaw} from './beaconOptics';
export function BeaconProjector({runtime}:{runtime:Runtime}){
  const root=useRef<T.Group>(null),air=useMemo(airGlass,[]);
  useEffect(()=>()=>air.dispose(),[air]);
  useFrame(()=>{if(root.current)root.current.rotation.y=lensYaw(runtime.state);},-3);
  return <group ref={root} name="moving-lighthouse-light"><mesh name="central-beacon.fresnel-ray" geometry={air} position={BEAM_OFFSET} rotation={[0,0,Math.PI/2-BEAM_PITCH]}><meshBasicMaterial vertexColors transparent depthWrite={false} side={T.DoubleSide} forceSinglePass toneMapped={false}/></mesh></group>;
}
