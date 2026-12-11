import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import type {WorldPoint} from '../islands/world';
import {purpleCofferPaper} from './purpleCofferPaper';

export function PurpleCoffer({runtime,site,material}:{runtime:Runtime;site:WorldPoint;material:Material}){
 const art=useMemo(()=>purpleCofferPaper(site,material),[site,material]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const show=()=>art.present(runtime.state,!!calm?.matches);
 useFrame(show,-3);useEffect(()=>()=>art.dispose(),[art]);show();
 return <primitive object={art.root} dispose={null}/>;
}
