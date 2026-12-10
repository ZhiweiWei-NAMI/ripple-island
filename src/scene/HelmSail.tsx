import * as T from 'three';
import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Runtime} from '../game/contract';
import {SKIFF_FAST} from '../game/skiff-drive';
import {OCEAN_Y} from '../islands/world';
import {skiffSpar,skiffLug,setLug,splitFoam} from './skiffRig';

/** Parent is always one-helmed-skiff. This component owns no boat, wing or actor. */
export function HelmSail({runtime,mat}:{runtime:Runtime;mat:T.Material}){
 const cloth=useRef<T.Mesh>(null),wash=useRef<T.Group>(null);
 const rig=useMemo(()=>({mast:skiffSpar(),cloth:skiffLug(),foam:splitFoam(),ink:new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})}),[]);
 useEffect(()=>()=>{rig.mast.dispose();rig.cloth.dispose();rig.foam.dispose();rig.ink.dispose();},[rig]);
 const last=useRef({tick:-1,epoch:-1,fill:0,gain:0});
 useFrame(()=>{
   const s=runtime.state,j=s.journey,m=cloth.current,w=wash.current;if(!m||!w||!j||!w.parent)return;
   const a=last.current,helmed=j.region==='sea'&&j.travel==='boat'&&!j.transition&&s.hero.locomotion==='helm';
   if(a.epoch!==s.epoch||a.tick>s.tick){a.epoch=s.epoch;a.tick=s.tick;a.fill=a.gain=0;}
   const steps=Math.max(0,s.tick-a.tick);a.tick=s.tick;
   const speed=helmed?s.hero.speed:0, load=Math.min(1,speed/SKIFF_FAST);
   a.fill+=Math.max(-steps*.046,Math.min(steps*.045,load-a.fill));setLug(m,a.fill);
   // Only actual forward travel under a paid pull generates a bow crest. It
   // hangs for a few ticks on a moving hull after release, never at a stopped reef.
   const wanted=helmed&&s.skiffTrim==='pull'?Math.min(1,Math.max(0,(speed-.4)/6.6)):0;
   a.gain=speed<.13?0:a.gain+Math.max(-steps*.115,Math.min(steps*.10,wanted-a.gain));
   w.visible=a.gain>.015;if(!w.visible)return;
   w.position.y=OCEAN_Y+.059-w.parent.position.y;w.rotation.z=-w.parent.rotation.z;
   for(let i=0;i<2;i++){
     const f=w.children[i] as T.Mesh, size=a.gain;
     f.scale.set((i===0?-1:1)*size,size,size);f.position.z=.94*(1-size);
     const weight=f.morphTargetInfluences;if(weight)weight[0]=.5+.5*Math.sin(s.elapsed*8.1+i*1.93);
   }
 },-4.75);
 return <><mesh name="skiff.deck-stepped-mast" geometry={rig.mast} material={mat} castShadow/>
   <mesh ref={cloth} name="skiff.trimmed-lug" args={[rig.cloth,mat]} castShadow/>
   <group ref={wash} name="skiff.split-bow-water" visible={false}>
     <mesh name="skiff.port-water" args={[rig.foam,rig.ink]}/><mesh name="skiff.starboard-water" args={[rig.foam,rig.ink]}/>
   </group></>;
}
