import{useEffect,useMemo,useRef}from'react';import{useFrame}from'@react-three/fiber';import * as T from'three';
import type{Runtime}from'../game/contract';import{OCEAN_Y}from'../islands/world';import type{IslandId}from'../islands/contract';
type Mooring={island:IslandId;anchor:{x:number;z:number};length:number;tension:number;side:-1|1};
const segments=7,faces=5,radius=.028;
/** The grip is the actual endpoint of the existing fore crossbar:
 * skiff.bench u=-.38, v=±.32, h=.14, authored scale=.89, local Y is stretched by 1.78. */
export const CROSSBAR_EYE={x:.32*.89,y:(-.105+.89*.14)*1.78,z:.38*.89}as const;
export function MooringLine({runtime}:{runtime:Runtime}){const mesh=useRef<T.Mesh>(null);
 const r=useMemo(()=>{const g=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array((segments+1)*faces*3),3).setUsage(T.DynamicDrawUsage),rgb=new Float32Array((segments+1)*faces*3),index:number[]=[];
  const colors=['#79674f','#a9936c','#dccca5','#c3ad81','#8d785a'].map(s=>new T.Color(s));
  for(let j=0;j<=segments;j++)for(let k=0;k<faces;k++){let t=j*faces+k,v=colors[(k+(j%3===0?1:0))%faces];rgb.set([v.r,v.g,v.b],t*3);if(j<segments){let l=(k+1)%faces;index.push(t,j*faces+l,(j+1)*faces+k,(j+1)*faces+k,j*faces+l,(j+1)*faces+l);}}
  g.setAttribute('position',pos);g.setAttribute('color',new T.BufferAttribute(rgb,3));g.setIndex(index);return{g,pos,m:new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true})};},[]);
 useEffect(()=>()=>{r.g.dispose();r.m.dispose()},[r]);
 useFrame(()=>{const j=runtime.state.journey,m=mesh.current;if(!m)return;const linen=(j as {mooring?:Mooring|null}|undefined)?.mooring;
  if(!j||!linen||j.region!=='sea'||j.travel!=='boat'||j.transition){m.visible=false;return;}
  const h=runtime.state.hero,a=linen.anchor,x=j.boat.x,z=j.boat.z,yaw=h.yaw,co=Math.cos(yaw),sn=Math.sin(yaw);
  const pitch=Math.sin(runtime.state.elapsed*1.52)*.014,ct=Math.cos(pitch),st=Math.sin(pitch),lx=CROSSBAR_EYE.x*linen.side,ly=CROSSBAR_EYE.y,lz=CROSSBAR_EYE.z,lrx=lx*ct-ly*st,cx=x+co*lrx+sn*lz,cy=h.y+lx*st+ly*ct,cz=z-sn*lrx+co*lz;
  const dx=cx-a.x,dz=cz-a.z,dd=Math.hypot(dx,dz);if(dd<.05){m.visible=false;return;}m.visible=true;const ix=-dz/dd,iz=dx/dd,ay=OCEAN_Y+.238,tension=Math.min(1,Math.max(0,linen.tension)),span=Math.hypot(dd,cy-ay);
  const sag=.025+(1-tension)*Math.min(.22,.063+.25*Math.max(0,linen.length-span));
  for(let i=0;i<=segments;i++){let t=i/segments,wx=a.x+dx*t,wz=a.z+dz*t,wy=Math.max(OCEAN_Y+.058,ay+(cy-ay)*t-4*sag*t*(1-t));
   for(let k=0;k<faces;k++){let u=k*6.283185307179586/faces,edge=radius*Math.cos(u);r.pos.setXYZ(i*faces+k,wx+ix*edge,wy+radius*Math.sin(u),wz+iz*edge);}}
  r.pos.needsUpdate=true;
 },-4);return <mesh name="moored-skiff-to-real-buoy" ref={mesh} visible={false} geometry={r.g} material={r.m} frustumCulled={false}/>;
}
