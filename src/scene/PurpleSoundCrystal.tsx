import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import {placePurpleCrystalSight} from '../islands/purple-bell/sound-crystal';
import {purpleCrystalPaper} from './purpleCrystalPaper';
import {SpecialtyRimGlow} from './SpecialtyRimGlow';

export function PurpleSoundCrystal({runtime,material}:{runtime:Runtime;material:Material}){
 const crystal=useMemo(()=>purpleCrystalPaper(material,material),[material]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const paint=()=>crystal.present(runtime.state,!!calm?.matches);
 useFrame(paint,-3);useEffect(()=>()=>crystal.dispose(),[crystal]);paint();
 const p=crystal.root.position;
 return <><primitive object={crystal.root} dispose={null}/><SpecialtyRimGlow id="purple-bell" runtime={runtime} position={[p.x,p.y,p.z]}/></>;
}
