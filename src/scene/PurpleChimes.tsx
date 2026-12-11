import {chimeEnergy,chimeSwing} from '../islands/world-data/chime-cast.ts';
import {createChimeStateTracker,makeChimeFinish} from './chimeFinish';
import {placeChimeSight,leaveChimeSight} from './chimeSight';
import {makeChimeNotes} from './chimeNotes';
import {useMemo,useEffect} from 'react';import {useFrame} from '@react-three/fiber';
import type * as T from 'three';import type {Runtime} from '../game/contract';import {makeChimes} from './puzzleChimes';
/** The hero's actual chime strike and the island's quieter recall are different events.
 * Never derives a hammer hit from E or the puzzle stage, never drives sound or input. */
export function PurpleChimes({runtime,material}:{runtime:Runtime;material:T.Material}){
 const ch=useMemo(makeChimes,[]),notes=useMemo(()=>makeChimeNotes(ch.range),[ch]),finish=useMemo(()=>makeChimeFinish(ch.geom,ch.range,material),[ch,material]),tracker=useMemo(()=>createChimeStateTracker(ch.range.map(q=>q.id)),[ch]);
 useEffect(()=>()=>finish.material.dispose(),[finish]);
 useEffect(()=>()=>{leaveChimeSight(runtime.state,ch.sight);notes.dispose();ch.geom.dispose();},[ch,notes,runtime]);
 useFrame(()=>{
  const s=runtime.state;
  const step=tracker.step(s,(tick,k,id,echo,wrong)=>notes.play(tick,k,id,echo,wrong));
  if(step.epochChanged)notes.clear();
  finish.frame(step.wrongAge,step.solved);
  if(!step.onPurpleLand){notes.clear();return;}
  // Present the actual suspended metal at the SAME fractional instant as a
  // registered blade witness. Feedback (including its new hot paint, note,
  // clapper and voices) still begins on the real event; E is unchanged.
  let hit:typeof s.events[number]|undefined;
  for(let k=s.events.length-1;k>=0;k--){const e=s.events[k];if(e.tick!==s.tick)break;if(e.epoch===s.epoch&&e.kind==='chime-strike'&&e.bladeActionId===s.hero.actionId&&e.bladeContactAge!==undefined){hit=e;break;}}
  for(let i=0;i<tracker.hits.length;i++){
   const active=tracker.hits[i];let witnessAngle:number|undefined;
   if(hit){const t=hit.tick-(s.hero.phaseT-hit.bladeContactAge!),id=ch.range[i].id,prev=[...s.events].reverse().find(e=>e.id<hit!.id&&e.epoch===s.epoch&&e.tick<=t&&e.targetId===id&&(e.kind==='chime-strike'||e.kind==='chime-recall'));
    const age=prev?t-prev.tick:-1,size=ch.range[i].size;witnessAngle=prev?chimeSwing(size,age,chimeEnergy(size,age,prev.kind==='chime-recall',prev.nx<-.12?-1:1)):0;}
   ch.pose(i,s.tick-active.at,active.echo,active.dir,witnessAngle);
  }
  notes.frame(s.tick,ch.sight,s.journey?.puzzles['purple-bell']??0);
  placeChimeSight(s,ch.sight);
 },-92); // Camera publishes its matching frame at -90; no separate HUD update.
 return <group dispose={null}><mesh geometry={ch.geom} material={finish.material} castShadow receiveShadow name="placed-purple-chime-bodies"/><primitive object={ch.mount}/><primitive object={notes.mount}/></group>;
}
