import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {ARCHIPELAGO,groundHeight,signedLand} from '../islands/world';
import {mapleSugarDistance} from '../islands/world-data/maple-sugar';
import {Paper,hash2,type Vec} from './paperGeometry';

const a=ARCHIPELAGO['red-maple'];
const level=(x:number,z:number)=>groundHeight('red-maple',{x,z});
const boundary=(x:number,z:number)=>Math.max(mapleSugarDistance({x,z}),signedLand(a,{x,z})+.015);
export function mapleSugarPaper(){
 const paper=new Paper(),gloss=new Paper(),chip=new Paper(),random=hash2;
 const swatches=['#c28255','#d6a363','#daa96e','#be805a','#e4b47e','#d6a071'];
 const p=(v:[number,number],add=.019):Vec=>[v[0],level(...v)+add,v[1]];
 // Clip the same physical footprint to the real bank, on both sides of
 // each facet. No floating rectangle crosses the cliffs or other soil.
 const clip=(verts:[number,number][])=>{
  const out:[number,number][]=[];
  for(let k=0;k<verts.length;k++){
   const u=verts[k],v=verts[(k+1)%verts.length],A=boundary(...u),B=boundary(...v);
   if(A<=0)out.push(u);
   if((A<=0)!==(B<=0)){const t=A/(A-B);out.push([u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1])]);}
  }
  return out;
 };
 for(let j=0;j<37;j++)for(let i=0;i<25;i++){
  const x=78.39+i*.145,z=-62.05+j*.144,next=x+.145,far=z+.144,n=random(x,z);
  for(const tri of [[[x,z],[x,far],[next,z]],[[next,z],[x,far],[next,far]]] as [number,number][][]){
   const v=clip(tri);
   for(let k=1;k+1<v.length;k++)paper.tri(p(v[0]),p(v[k]),p(v[k+1]),swatches[Math.floor(n*swatches.length)]);
  }
  if(n<.34&&boundary(x,z)<-.095){
   const u:[number,number]=[x-.043,z+.013],v:[number,number]=[x+.11,z-.038],w:[number,number]=[x+.018,z+.041];
   gloss.tri(p(u,.025),p(w,.025),p(v,.025),n<.08?'#fff1c4':'#eec486');
   if(n<.065){const y=level(x,z)+.023;chip.tri([x-.022,y,z],[x+.035,y+.039,z+.027],[x+.018,y,z+.045],'#f9da9e');chip.tri([x-.022,y,z],[x+.021,y,z-.029],[x+.035,y+.039,z+.027],'#edb376');}
  }
 }
 return {paper:paper.geom(),gloss:gloss.geom(),chips:chip.geom()};
}
export function MapleSugarCoat({runtime}:{runtime:Runtime}){
 const ref=useRef<T.Group>(null),m=useMemo(mapleSugarPaper,[]);
 useEffect(()=>()=>Object.values(m).forEach(g=>g.dispose()),[m]);
 useFrame(()=>{if(ref.current)ref.current.visible=!!runtime.state.journey?.flags.includes('sugar:red-maple')},-3);
 return <group name="maple.maze.sugar-coat" ref={ref} visible={!!runtime.state.journey?.flags.includes('sugar:red-maple')}>
  <mesh geometry={m.paper} receiveShadow><meshStandardMaterial roughness={.29} metalness={.15} vertexColors side={T.DoubleSide}/></mesh>
  <mesh geometry={m.gloss}><meshBasicMaterial vertexColors side={T.DoubleSide} toneMapped={false}/></mesh>
  <mesh geometry={m.chips}><meshStandardMaterial roughness={.27} vertexColors side={T.DoubleSide}/></mesh>
 </group>;
}
