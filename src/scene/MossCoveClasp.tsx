import {useEffect,useMemo,useState} from 'react';
import {useFrame} from '@react-three/fiber';
import type * as T from 'three';
import type {Runtime} from '../game/contract';
import {mossCoveClaspPaper} from './mossCoveClaspPaper';

/** The path has never been locked. A cord ties the *parcel* to the paper fall.
 * The existing wind-hit flag releases that cord; only the player's later E lifts the lid.
 * No interaction test, input, collider, reward, save field or extra camera lives here. */
export function MossCoveClasp({runtime,material,low}:{runtime:Runtime;material:T.Material;low?:boolean}) {
 const [tierLow,setTierLow]=useState(()=>low??runtime.quality==='low');
 const effectiveLow=low??tierLow;
 const art=useMemo(()=>mossCoveClaspPaper(material,{low:effectiveLow}),[material,effectiveLow]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const show=()=>{art.present(runtime.state,!!calm?.matches);};
 useFrame(()=>{
  const wantLow=low??runtime.quality==='low';
  if(wantLow!==tierLow){setTierLow(wantLow);return;}
  show();
 },-3);
 useEffect(()=>()=>art.dispose(),[art]);
 show();
 return <primitive object={art.root} dispose={null}/>;
}
