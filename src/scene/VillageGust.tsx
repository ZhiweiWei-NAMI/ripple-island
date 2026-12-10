import {useEffect,useLayoutEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {Paper,beam,type Vec} from './paperGeometry';
import {lantern} from './coastLand';
import {lampPitch,lampRoll,millAngle,type VillageLamp} from './villageGust';

// One mould of the original paper-and-brass lantern, still using the island's two
// existing materials. Its y=0 is the pin, not the centre of the six warm panes.
function lampMould(){
 const casework=new Paper(),warm=new Paper();
 lantern(casework,warm,0,-1.56,0,1);
 beam(casework,[0,.004,0],[0,-.39,0],.036,.029,'#8c704f','#665442',5);
 for(const s of [-1,1])beam(casework,[0,-.36,0],[s*.076,-.658,0],.028,.024,'#9c7d55','#786043',5);
 return {shell:casework.geom(),wick:warm.geom()};
}

export function VillageGust({runtime,mills,lamps,rotor,base,amber,shadow}:{runtime:Runtime;mills:Vec[];lamps:VillageLamp[];rotor:T.BufferGeometry;base:T.Material;amber:T.Material;shadow:boolean}){
 const wheels=useRef<(T.Mesh|null)[]>([]),casework=useRef<T.InstancedMesh>(null),glow=useRef<T.InstancedMesh>(null);
 const mould=useMemo(lampMould,[]),arm=useMemo(()=>new T.Object3D(),[]),media=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const cursor=useRef({epoch:-1,t:-1,quiet:false,bias:[0,0],sway:1,dirty:true}).current;
 useEffect(()=>()=>{mould.shell.dispose();mould.wick.dispose()},[mould]);
 useLayoutEffect(()=>{
  // Both batches have exactly the same four matrices. Pad their permanent local
  // bounds for the full hanging arc, including between two sparse submissions.
  const bounds=new T.Sphere().setFromPoints(lamps.map(a=>new T.Vector3(...a.at)));bounds.radius+=.65;
  const batches=[casework.current,glow.current];cursor.dirty=true;
  for(const m of batches)if(m){m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.boundingSphere=bounds.clone();}
  // A quality switch reconstructs the batches (new shared material); release
  // just their instance buffers and resubmit even if the diary clock is paused.
  return ()=>{for(const m of batches)m?.dispose();};
 },[lamps,base,amber,cursor]);
 useFrame(()=>{
  const s=runtime.state,t=s.elapsed,quiet=!!media?.matches,reset=cursor.epoch!==s.epoch||t<cursor.t;
  if(!cursor.dirty&&!reset&&t===cursor.t&&quiet===cursor.quiet)return;cursor.dirty=false;
  const factor=quiet?.46:1;
  if(reset){cursor.bias.fill(0);cursor.sway=factor;}
  else{
   // A live system-preference change must not teleport the blades, even after
   // an hour of play. Anchor the new analytic curve to the last displayed pose.
   if(quiet!==cursor.quiet)for(let i=0;i<wheels.current.length;i++)
    cursor.bias[i]+=millAngle(cursor.t,!!i,cursor.quiet)-millAngle(cursor.t,!!i,quiet);
   cursor.sway+=(factor-cursor.sway)*(-Math.expm1(-7*(t-cursor.t)));
  }
  cursor.epoch=s.epoch;cursor.t=t;cursor.quiet=quiet;
  wheels.current.forEach((m,i)=>{if(m)m.rotation.z=cursor.bias[i]+millAngle(t,!!i,quiet);});
  const body=casework.current,wick=glow.current;if(!body||!wick)return;
  for(let n=0;n<lamps.length;n++){
   const l=lamps[n];arm.position.fromArray(l.at);arm.scale.setScalar(l.size);
   arm.rotation.set(lampPitch(t,l.station)*cursor.sway,0,lampRoll(t,l.station)*cursor.sway);
   arm.updateMatrix();body.setMatrixAt(n,arm.matrix);wick.setMatrixAt(n,arm.matrix);
  }
  body.instanceMatrix.needsUpdate=wick.instanceMatrix.needsUpdate=true;
 },-4);
 return <group name="wind-village/gust" dispose={null}>
  {mills.map((p,i)=><mesh name={i?'wind-village/rotor-small':'wind-village/rotor-large'} key={i} ref={m=>{wheels.current[i]=m}} position={p} scale={i?.82:1.08} geometry={rotor} material={base} castShadow={shadow} receiveShadow/>)}
  <instancedMesh name="wind-village/hanging-cases" ref={casework} args={[mould.shell,base,lamps.length]} castShadow={shadow} receiveShadow/>
  <instancedMesh name="wind-village/hanging-wicks" ref={glow} args={[mould.wick,amber,lamps.length]}/>
 </group>;
}
