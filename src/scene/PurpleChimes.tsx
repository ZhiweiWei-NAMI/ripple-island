import {placeChimeSight,leaveChimeSight} from './chimeSight';
import {useMemo,useRef,useEffect} from 'react';import {useFrame} from '@react-three/fiber';
import type * as T from 'three';import type {Runtime} from '../game/contract';import {makeChimes} from './puzzleChimes';
/** The hero's actual chime strike and the island's quieter recall are different events.
 * Never derives a hammer hit from E or the puzzle stage, never drives sound or input. */
export function PurpleChimes({runtime,material}:{runtime:Runtime;material:T.Material}){
 const ch=useMemo(makeChimes,[]),last=useRef({epoch:-1,id:-1}),hits=useRef(ch.range.map(()=>({at:-1e6,echo:false,dir:1}))).current;
 useEffect(()=>()=>{leaveChimeSight(runtime.state,ch.sight);ch.geom.dispose();},[ch,runtime]);
 useFrame(()=>{const s=runtime.state,mark=last.current;
  if(s.epoch!==mark.epoch){mark.epoch=s.epoch;mark.id=-1;for(const h of hits)h.at=-1e6;}
  if(s.journey?.island!=='purple-bell'||s.journey.region!=='land')return;
  for(const e of s.events){if(e.epoch!==mark.epoch||e.id<=mark.id)continue;mark.id=e.id;
   if(e.kind!=='chime-strike'&&e.kind!=='chime-recall')continue;const k=ch.range.findIndex(q=>q.id===e.targetId);
   if(k<0||e.variant!==k||e.tick<s.tick-35)continue;
   const echo=e.kind==='chime-recall';if(echo?e.source!=='world':e.source!=='hero')continue;
   hits[k]={at:e.tick,echo,dir:e.nx<-.12?-1:1};
  }
  for(let i=0;i<hits.length;i++)ch.pose(i,s.tick-hits[i].at,hits[i].echo,hits[i].dir);
  placeChimeSight(s,ch.sight);
 },-92); // Camera publishes its matching frame at -90; no separate HUD update.
 return <group dispose={null}><mesh geometry={ch.geom} material={material} castShadow receiveShadow name="placed-purple-chime-bodies"/><primitive object={ch.mount}/></group>;
}
