import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Material} from 'three';
import type {Runtime} from '../game/contract';
import {mossCoveClaspPaper} from './mossCoveClaspPaper';

/** The path has never been locked. A cord ties the *parcel* to the paper fall.
 * The existing wind-hit flag releases that cord; only the player's later E lifts the lid.
 * No interaction test, input, collider, reward, save field or extra camera lives here. */
export function MossCoveClasp({runtime,material}:{runtime:Runtime;material:Material}) {
 // The graphics setting can replace the paper's material while game time is
 // paused. Keep the same monotone lid pose in this mounted coffer.
 const motion=useRef({epoch:-1,angle:0});
 const art=useMemo(()=>mossCoveClaspPaper(material,motion.current),[material]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const show=()=>{art.present(runtime.state,!!calm?.matches);};
 useFrame(show,-3);
 useEffect(()=>()=>art.dispose(),[art]);
 show();
 return <primitive object={art.root} dispose={null}/>;
}
