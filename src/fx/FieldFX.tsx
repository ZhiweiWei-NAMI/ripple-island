import {useEffect,useMemo,useRef} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import type {SceneProps} from '../game/contract';
import {createFieldFXSystem,type FieldFXSystem} from './field-fx-system';

export {createFieldFXSystem,type FieldFXSystem};

export function FieldFX({runtime}:SceneProps){
 const {gl,scene,camera}=useThree();
 const low=useMemo(()=>{
  const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;
  return coarse||gl.capabilities.maxTextures<12||gl.domElement.clientWidth<700;
 },[gl]);
 const system=useMemo(()=>createFieldFXSystem(low),[low]);
 const warmedEpoch=useRef(-999);
 useEffect(()=>{
  // Pre-compile all hidden FX programs (floor warning, ink strip batch, instanced paper shreds)
  // before the first combat windup or 5-gust volley turns them visible.
  gl.compile(system.group,camera,scene);
 },[gl,system,camera,scene]);
 useFrame(()=>{
  system.update(runtime,scene,camera);
  if(runtime.state.mode==='arena'&&warmedEpoch.current!==runtime.state.epoch){
   warmedEpoch.current=runtime.state.epoch;
   // Compile entire arena scene (including newly attached boss rig, shield gear, and hidden FX meshes)
   // during arena transition so zero shader JIT compilation occurs mid-combat or on 5-gust emission.
   gl.compile(scene,camera);
  }
 },0);
 useEffect(()=>()=>{system.dispose();},[system]);
 return <primitive object={system.group} dispose={null}/>;
}
