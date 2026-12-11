import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Runtime} from '../game/contract';
import {moonWadeSplash} from './moonWadeSplash';

export function MoonWadeSplash({runtime}:{runtime:Runtime}){
 const splash=useMemo(moonWadeSplash,[]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 useFrame(()=>splash.present(runtime.state,!!calm?.matches),-3);
 useEffect(()=>()=>splash.dispose(),[splash]);
 return <primitive object={splash.mesh} dispose={null}/>;
}
