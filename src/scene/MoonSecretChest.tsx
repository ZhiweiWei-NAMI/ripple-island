import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import type {WorldPoint} from '../islands/world';
import {moonSecretChestPaper} from './moonSecretChestPaper';

export function MoonSecretChest({runtime,site,material}:{runtime:Runtime;site:WorldPoint;material:Material}){
 const art=useMemo(()=>moonSecretChestPaper(site,material),[site,material]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const show=()=>art.present(runtime.state,!!calm?.matches);
 useFrame(show,-3);
 useEffect(()=>()=>art.dispose(),[art]);
 show();
 return <primitive object={art.root} dispose={null}/>;
}
