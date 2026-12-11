import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import {moonNacrePaper} from './moonNacrePaper';

export function MoonNacreShell({runtime,material,emission}:{runtime:Runtime;material:Material;emission:Material}){
  const shell=useMemo(()=>moonNacrePaper(material,emission),[material,emission]);
  const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
  const paint=()=>shell.present(runtime.state,!!calm?.matches);
  useFrame(paint,-3);
  useEffect(()=>()=>shell.dispose(),[shell]);
  paint();
  return <primitive object={shell.root} dispose={null}/>;
}
