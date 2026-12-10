import * as T from 'three';
import {useRef,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import {ISLAND_IDS,type IslandId} from '../islands/contract';
import {siteOf} from '../islands/world';
import type {Runtime} from '../game/contract';
import {makeLookoutCoast} from './lookoutCoasts';
const vent=siteOf('lighthouse-center','updraft')!;
// Six static vertex-coloured batches, one per physical island. Prepare at most
// ONE per displayed frame as the player approaches. No weather, skinning,
// texture fetches, particle systems or full-island construction.
export function LookoutCoasts({near,runtime}:{near:readonly IslandId[];runtime:Runtime}) {
  const group=useRef<T.Group>(null),last=useRef<readonly IslandId[]|null>(null),
    assets=useRef<{material:T.Material,meshes:T.Mesh[]}|null>(null);
  useEffect(()=>()=>{if(assets.current){for(const m of assets.current.meshes)m.geometry.dispose();assets.current.material.dispose();assets.current=null;}},[]);
  useFrame(({camera})=>{
    const root=group.current;if(!root)return;
    const on=(camera.userData.towerLook||0)>0;
    root.visible=on;
    if(!on){
      if(assets.current?.meshes.length===ISLAND_IDS.length)return;
      const s=runtime.state,j=s.journey;
      if(!j||j.island!=='lighthouse-center'||j.region!=='land'||j.keys.length<5||
         !j.skills.includes('glide')||Math.hypot(s.hero.x-vent.x,s.hero.z-vent.z)>7.2)return;
    }
    if(!assets.current)assets.current={material:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),meshes:[]};
    const a=assets.current;
    if(a.meshes.length<ISLAND_IDS.length){
      const id=ISLAND_IDS[a.meshes.length],m=new T.Mesh(makeLookoutCoast(id),a.material);
      m.name='lookout-coast/'+id;m.visible=!near.includes(id);root.add(m);a.meshes.push(m);
    }
    if(on&&last.current!==near){
      a.meshes.forEach((m,i)=>{m.visible=!near.includes(ISLAND_IDS[i]);});last.current=near;
    }
  },-4);
  return <group ref={group} visible={false} name="lookout-real-distant-coasts" dispose={null}/>;
}
