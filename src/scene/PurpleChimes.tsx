import {makeChimeFinish} from './chimeFinish';
import {placeChimeSight,leaveChimeSight} from './chimeSight';
import {makeChimeNotes} from './chimeNotes';
import {siteChime} from '../fx/puzzle-chimes';
import {useMemo,useRef,useEffect} from 'react';import {useFrame} from '@react-three/fiber';
import type * as T from 'three';import type {Runtime} from '../game/contract';import {makeChimes} from './puzzleChimes';
/** The hero's actual chime strike and the island's quieter recall are different events.
 * Never derives a hammer hit from E or the puzzle stage, never drives sound or input. */
export function PurpleChimes({runtime,material}:{runtime:Runtime;material:T.Material}){
 const ch=useMemo(makeChimes,[]),notes=useMemo(()=>makeChimeNotes(ch.range),[ch]),finish=useMemo(()=>makeChimeFinish(ch.geom,ch.range,material),[ch,material]),last=useRef({epoch:-1,id:-1,wrongAt:-Infinity}),hits=useRef(ch.range.map(()=>({at:-1e6,echo:false,dir:1}))).current;
 useEffect(()=>()=>finish.material.dispose(),[finish]);
 useEffect(()=>()=>{leaveChimeSight(runtime.state,ch.sight);notes.dispose();ch.geom.dispose();},[ch,notes,runtime]);
 useFrame(()=>{const s=runtime.state,mark=last.current;
  if(s.epoch!==mark.epoch){mark.epoch=s.epoch;mark.id=-1;mark.wrongAt=-Infinity;for(const h of hits)h.at=-1e6;notes.clear();}
  if(s.journey?.island!=='purple-bell'||s.journey.region!=='land'){notes.clear();return;}
  for(const e of s.events){if(e.epoch!==mark.epoch||e.id<=mark.id)continue;mark.id=e.id;
   if(e.kind!=='chime-strike'&&e.kind!=='chime-recall')continue;const k=ch.range.findIndex(q=>q.id===e.targetId);
   if(k<0||e.variant!==k||e.tick<s.tick-35)continue;
   const echo=e.kind==='chime-recall';if(echo?e.source!=='world':e.source!=='hero')continue;
   if(!echo&&siteChime(e)==='chime_dissonant')mark.wrongAt=e.tick;
   hits[k]={at:e.tick,echo,dir:e.nx<-.12?-1:1};
   // Match the same source and pitch as the audible ring, not the key button,
   // UI text, stored puzzle flag or progress. Even a wrong strike makes a note.
   if(siteChime(e)&&(!echo||e.sourceId==='echo-chamber'))notes.play(e.tick,k,ch.range[k].id,echo);
  }
  finish.frame(s.tick-mark.wrongAt,s.journey.flags.includes('puzzle:purple-bell'));
  for(let i=0;i<hits.length;i++)ch.pose(i,s.tick-hits[i].at,hits[i].echo,hits[i].dir);
  notes.frame(s.tick,ch.sight,s.journey.puzzles['purple-bell']??0);
  placeChimeSight(s,ch.sight);
 },-92); // Camera publishes its matching frame at -90; no separate HUD update.
 return <group dispose={null}><mesh geometry={ch.geom} material={finish.material} castShadow receiveShadow name="placed-purple-chime-bodies"/><primitive object={ch.mount}/><primitive object={notes.mount}/></group>;
}
