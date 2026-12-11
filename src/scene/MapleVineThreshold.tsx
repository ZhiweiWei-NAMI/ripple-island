import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {RED_VINE_GATE,groundHeight} from '../islands/world';
import {mapleFireAge,MAPLE_BURN_TICKS} from '../game/maple-fuse';
import {buildMapleVineGeometry,mapleBurnPaper,bindVineAsh} from './mapleFusePaper';

/** The end of the paper vine, not another quest sign. State is the actual charged-brazier hit,
 * not visit/trade, ordinary sugar, proximity, warmth, or an animation timer. */
export function MapleVineThreshold({runtime,material,emission}:{runtime:Runtime;material:T.Material;emission:T.Material}){
 const gate=RED_VINE_GATE,g=useMemo(()=>buildMapleVineGeometry(),[]);
 const flame=useMemo(()=>mapleBurnPaper(material,emission),[material,emission]);
 const ash=useMemo(()=>bindVineAsh(g.geom,g.closedStart),[g]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const set=()=>{
   const s=runtime.state,age=mapleFireAge(s.journey),open=age===MAPLE_BURN_TICKS;
   const a=open?0:g.openEnd,n=open?g.closedStart:g.end-g.openEnd;
   if(g.geom.drawRange.start!==a||g.geom.drawRange.count!==n)g.geom.setDrawRange(a,n);
   flame.pose(age,s.tick,!!calm?.matches);ash(age,!!calm?.matches);
 };
 useFrame(set,-5);
 useEffect(()=>()=>{g.geom.dispose();},[g]);
 useEffect(()=>()=>flame.dispose(),[flame]);set();
 const y=groundHeight('red-maple',gate.center);
 return <><mesh name="maple-vines-folded-or-bound" position={[gate.center.x,y,gate.center.z]} rotation={[0,Math.atan2(gate.forward.x,gate.forward.z),0]} geometry={g.geom} material={material} receiveShadow/><primitive object={flame.root} dispose={null}/></>;
}
