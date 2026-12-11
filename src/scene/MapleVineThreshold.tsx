import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type * as T from 'three';
import type {Runtime} from '../game/contract';
import {mapleVisualAge} from '../game/maple-fuse';
import {createMapleVineThreshold} from './mapleFusePaper';

/** The end of the paper vine, not another quest sign. State is the actual charged-brazier hit,
 * not visit/trade, ordinary sugar, proximity, warmth, or an animation timer. */
export function MapleVineThreshold({runtime,material,emission}:{runtime:Runtime;material:T.Material;emission:T.Material}){
 const threshold=useMemo(()=>createMapleVineThreshold(material,emission),[material,emission]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const set=()=>{
   const s=runtime.state;
   threshold.pose(mapleVisualAge(s),s.tick,!!calm?.matches);
 };
 useFrame(set,-5);
 useEffect(()=>()=>threshold.dispose(),[threshold]);
 set();
 return <primitive object={threshold.root} dispose={null}/>;
}
