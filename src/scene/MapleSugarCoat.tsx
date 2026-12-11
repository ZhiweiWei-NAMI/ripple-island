import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Runtime} from '../game/contract';
import {createMapleSugarCoat} from './mapleSugarPaper';
export {MAPLE_SUGAR_COAT,MAPLE_SUGAR_FLAG,createMapleSugarCoat,mapleSugarActive,mapleSugarPaper} from './mapleSugarPaper';

export function MapleSugarCoat({runtime}:{runtime:Runtime}){
 const art=useMemo(createMapleSugarCoat,[]);
 const show=()=>{art.present(runtime.state);};
 useFrame(show,-3);
 useEffect(()=>()=>art.dispose(),[art]);
 show();
 return <primitive object={art.root} dispose={null}/>;
}
