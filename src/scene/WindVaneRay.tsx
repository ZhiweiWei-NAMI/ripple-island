import {useEffect,useMemo} from 'react';
import * as T from 'three';
import {groundHeight,siteOf,towerAnchor} from '../islands/world';

// Open hexagonal light folds. The amber surround flares only by the wick;
// a much thinner, fading ivory pencil runs on the optical axis to the actual
// tower glass. All three strips share one unlit, depth-tested draw. No flood
// light, screen-space halo, shadow map, camera motion, or new scene timer.
type Ring = [distance:number,radius:number,alpha:number];
function cutLight(length:number) {
  const pos:number[]=[],rgba:number[]=[], sides=6;
  const add=(z:number,r:number,a:number,j:number,c:T.Color)=>{
    const angle=Math.PI*(2*j/sides+.10);
    pos.push(r*Math.cos(angle), .79*r*Math.sin(angle),z);
    rgba.push(c.r,c.g,c.b,a);
  };
  const shell=(rings:Ring[],colors:string[])=>{
    const inks=colors.map(hex=>new T.Color(hex));
    for(let i=1;i<rings.length;i++) for(let j=0;j<sides;j++){
      const [z0,r0,a0]=rings[i-1],[z1,r1,a1]=rings[i],k=(j+1)%sides,c=inks[j%inks.length];
      add(z0,r0,a0,j,c);add(z0,r0,a0,k,c);add(z1,r1,a1,k,c);
      add(z0,r0,a0,j,c);add(z1,r1,a1,k,c);add(z1,r1,a1,j,c);
    }
  };
  // Distinct transparent paper faces rather than a white triangular sign.
  shell([[0,.037,.66],[.38,.12,.62],[2.9,.41,.48],[4.8,.58,.31],[6.4,.71,.14],[7.8,.78,0]],
    ['#ffcb6f','#ecab47','#ffc961','#ffdb74','#efaf4b','#ffe8a3']);
  shell([[0,.025,.88],[.34,.065,.90],[2.45,.20,.77],[4.1,.29,.61],[5.65,.32,.30],[7.4,.35,0]],
    ['#ffdf85','#fff4bb','#ffe8a4','#ffd278','#ffe895','#fff1b1']);
  shell([[0,.023,.98],[.35,.044,.99],[2.55,.082,.95],[4.65,.102,.83],
    [6.5,.084,.61],[8.6,.060,.35],[length*.55,.045,.19],[length-1.3,.029,.095],[length,0,0]],
    ['#fff9dc','#fff1a9','#fffce3']);
  // A small folded lens collar clears the brass thickness of the original wick.
  // Its six faces identify the emitting lantern even against the pale paper bank.
  shell([[0,.135,.93],[.051,.182,.96],[.087,.176,.99],[.126,.131,.97],[.146,.066,.96]],
    ['#e9a53d','#fff2a8','#ffcf61','#bc803d','#fff4b8','#ffdf80']);
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.computeBoundingSphere();return g;
}
export function WindVaneRay({from:[x,y,z]}:{from:[number,number,number]}) {
  const {shape,rotation,material}=useMemo(()=>{
    // This is the keeper tower's optical centre, not its displaced interaction site.
    const q=towerAnchor(siteOf('lighthouse-center','lighthouse')!);
    const axis=new T.Vector3(q.x-x,groundHeight('lighthouse-center',q)+2.82*1.21-y,q.z-z);
    const shape=cutLight(axis.length());
    const rotation=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),axis.normalize());
    const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,toneMapped:false});
    return {shape,rotation,material};
  },[x,y,z]);
  useEffect(()=>()=>{shape.dispose();material.dispose()},[shape,material]);
  return <mesh name="wind-vane.paper-light" geometry={shape} material={material} quaternion={rotation}/>;
}
