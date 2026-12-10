import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {groundHeight} from '../islands/world';
import {bellMouth as m,mouthAt,thresholdFeet,thresholdLamps} from '../islands/world-data/bell-threshold';
import {Paper,beam,drum,type Vec} from './paperGeometry';
import {rearCandleNiche} from './thresholdNiche';
import {sectionedPaper} from './thresholdSection';

function build(){
 const solid=new Paper(),lit=new Paper(),floor=(x:number,z:number)=>groundHeight('purple-bell',{x,z}),base=floor(m.x,m.z);
 const V=(t:number,h:number,v:number):Vec=>{const{x,z}=mouthAt(t,v);return[x,base+h,z];};
 const masonry=['#7a7692','#948ba7','#756c8a','#94839b','#a490a6'];
 // Octagonal feet/collars inlaid with two pale courses. These exact bases
 // share their positions/radii with the geographic and Rapier foot colliders.
 for(const [i,foot] of thresholdFeet.entries()){
  const {x,z,r}=foot,y=floor(x,z);
  if(i>1){drum(solid,x,z,[y-.035,base+.12,base+.59+i*.065,base+.76+i*.065],[r,r*.99,r*.91,r*.83],[['#474c70','#646582'],['#5e6686','#4d5378'],['#8590ad','#777d99']],7,.32);continue;}
  drum(solid,x,z,[y-.018,base+.085,base+.15,base+.20,base+.65,base+.70,base+1.13,base+1.22,base+m.spring+.045],[r,r,r*.88,r*.83,r*.82,r*.86,r*.84,r*.97,r],
    [['#414459','#62596f'],['#968599','#b1a2ad'],['#655c78'],['#7b728d','#646382','#8d839a'],['#baa38e','#aa96a3'],['#78738f','#90889e'],['#655f7d'],['#a294ad','#8a809c']],8,.21);
 }
 // A complete load-bearing voussoir ring across the REAL path, not two props
 // beside it. The exterior arris is pale lilac, the recessed soffit blue slate.
 const wedge=(a:number,b:number,r0:number,r1:number,d0:number,d1:number,i:number)=>{
  const v=(t:number,r:number,w:number)=>V(t,m.spring+r*.85*Math.sin(w),r*Math.cos(w));
  const A=[v(d0,r0,a),v(d0,r0,b),v(d0,r1,b),v(d0,r1,a)],B=[v(d1,r0,a),v(d1,r0,b),v(d1,r1,b),v(d1,r1,a)];
  solid.quad(A[0],A[1],A[2],A[3],masonry[i%5]);solid.quad(B[3],B[2],B[1],B[0],['#686d90','#7882a1','#666988'][i%3]);
  for(let j=0;j<4;j++){const k=(j+1)%4;solid.quad(A[j],B[j],B[k],A[k],['#525c83','#7e778f','#ad9eb0','#716d86'][j]);}
 };
 for(let i=0;i<11;i++){
  const w=Math.PI/11,a=i*w+.005,b=(i+1)*w-.005,keystone=i===5,outer=keystone?1.493:1.425;
  wedge(a,b,keystone?.98:1.012,outer,-.168-(keystone?.049:0),.183,i);
  wedge(a+.013,b-.013,1.322,1.378,-.184-(keystone?.048:0),-.167-(keystone?.048:0),i%2?1:4);
 }
 // Raised back cheek and bronze wall brackets: no roof over either exit.
 for(const [i,c] of thresholdLamps.entries()){
  const{x,z}=mouthAt(c.t,c.v),h=base+c.shelf;
  const bracket=V(c.t-.18,c.shelf-.19,c.v+(i?-.035:.05));
  beam(solid,bracket,[x,h-.034,z],.048,.072,'#72574e','#544858',6);
  drum(solid,x,z,[h-.05,h-.018,h+.025,h+.050],[.105,.174,.183,.144],[['#76594c'],['#b9875e','#aa825d'],['#d2a177','#ab7b59']],10);
  drum(solid,x,z,[h+.035,h+.062,base+c.wick-.074,base+c.wick-.032],[.093,.091,.079,.072],[['#ecbd85'],['#f2d49e','#d6ac8b'],['#fff0bd','#dfc599']],8);
  for(let j=0;j<3;j++){const a=.62+j*1.7,px=x+.075*Math.cos(a),pz=z+.075*Math.sin(a);beam(solid,[px,base+c.wick-.047,pz],[px,h+.13+j*.027,pz],.018,.009,'#f8ddb0','#e6c79c',5);}
  beam(solid,[x,base+c.wick-.04,z],[x+.012,base+c.wick+.018,z],.017,.012,'#674853','#443a40',5);
  // Distinct amber skirt, pearly centre and slanted flame tip. Never a flat
  // billboard or an objective beacon. The lamp below uses this same wick.
  const wick=base+c.wick,ring=(ht:number,rr:number,lean:number):Vec[]=>Array.from({length:7},(_,j)=>[x+lean+Math.cos(j*2*Math.PI/7)*rr,wick+ht,z+Math.sin(j*2*Math.PI/7)*rr]);
  const r0=ring(.002,.023,0),r1=ring(.060,.068,0),r2=ring(.132,.039,.012),tip:Vec=[x+.040,wick+.226,z-.009];
  for(let j=0;j<7;j++){const k=(j+1)%7;lit.quad(r0[j],r0[k],r1[k],r1[j],'#ff9447');lit.quad(r1[j],r1[k],r2[k],r2[j],j<4?'#fff0b7':'#ffd17a');lit.tri(r2[j],r2[k],tip,'#ffe5a1');}
 }
 rearCandleNiche(solid,base);
 return{stone:sectionedPaper(solid.geom()),flame:sectionedPaper(lit.geom()),base};
}
export function BellThreshold({runtime,material,emission}:{runtime:Runtime;material:T.Material;emission:T.Material}){
 const g=useMemo(build,[]),rock=useRef<T.Mesh>(null),fire=useRef<T.Mesh>(null),lamps=useRef<T.Group>(null),last=useRef([NaN,NaN,NaN,NaN,NaN]);
 useEffect(()=>()=>{g.stone.dispose();g.flame.dispose();},[g]);
 useFrame(({camera})=>{const s=runtime.state,h=s.hero,d=Math.hypot(h.x-m.x,h.z-m.z),land=s.journey?.island==='purple-bell'&&s.journey.region==='land';
  if(lamps.current)lamps.current.visible=!!land&&d<9;
  if(!rock.current||!fire.current)return;
  if(!land||d>4.9){rock.current.geometry=g.stone.source;fire.current.geometry=g.flame.source;last.current[0]=NaN;return;}
  const e=camera.matrixWorld.elements,ls=last.current;
  if(Math.abs(h.x-ls[0])<.002&&Math.abs(h.y-ls[1])<.002&&Math.abs(h.z-ls[2])<.002&&Math.abs(e[8]-ls[3])<.0002&&Math.abs(e[9]-ls[4])<.0002)return;
  rock.current.geometry=g.stone.cut(h,camera.matrixWorld);fire.current.geometry=g.flame.cut(h,camera.matrixWorld);
  ls[0]=h.x;ls[1]=h.y;ls[2]=h.z;ls[3]=e[8];ls[4]=e[9];
 },-3);
 const well=mouthAt(1.42,-.44);
 return <group name="purple-bell/vestibule-threshold" dispose={null}>
  <mesh name="threshold/dressed-paper" ref={rock} geometry={g.stone.source} material={material} receiveShadow/>
  <mesh name="threshold/wax-fire" ref={fire} geometry={g.flame.source} material={emission}/>
  <group name="threshold/bounded-light" ref={lamps} visible={false}>
   <pointLight name="threshold/vault-bounce" color="#9cb5ff" intensity={6.2} distance={3.05} decay={2} position={[well.x,g.base+1.58,well.z]}/>
   {thresholdLamps.map((c,i)=>{const{x,z}=mouthAt(c.t,c.v);return <pointLight key={i} name={'threshold/candle-'+i} position={[x,g.base+c.wick+.095,z]} color="#ffa95e" intensity={c.power} distance={c.range} decay={2}/>;})}
  </group></group>;
}
