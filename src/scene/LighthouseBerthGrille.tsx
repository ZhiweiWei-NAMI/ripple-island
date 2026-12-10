import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {ARCHIPELAGO,OCEAN_Y,mooringEye} from '../islands/world';

// A small, openwork fan folded out of light. Its two ties sit on the real signal
// masts; the crown bows TOWARDS the gangway. It marks stepping ashore, not sailing.
const hub='lighthouse-center' as const, dock=ARCHIPELAGO[hub].dock;
const a=mooringEye(hub,-1), b=mooringEye(hub,1), shoulder=Math.hypot(b.x-a.x,b.z-a.z)/2;
type P=[side:number,height:number];
const crease=(x:number)=>Math.max(0,1-(x/shoulder)**2);
const crown=(x:number)=>.64+.51*crease(x);
const hem=(x:number)=>.28+.02*crease(x);
const center=(x:number)=>(crown(x)+hem(x))*.5;
const towardPier=(x:number)=>-.61*crease(x);  // leave the rigging and front of the actual hull readable

// A single layer of coloured paper with real holes, not a translucent plane;
// face alpha keeps the sea and wood visible even THROUGH the little pleats.
function sheet(){
 const pos:number[]=[],rgb:number[]=[];
 function tri(a:P,b:P,c:P,ink:string,alpha:number,front=0){
  const tint=new T.Color(ink);
  for(const [x,y] of [a,b,c]){pos.push(x,y,towardPier(x)+front);rgb.push(tint.r,tint.g,tint.b,alpha);}
 }
 function strip(p:P,q:P,w:number,ink:string,alpha:number,front=0){
  const dx=q[0]-p[0],dy=q[1]-p[1],k=w*.5/(Math.hypot(dx,dy)||1);
  const m:P=[p[0]-dy*k,p[1]+dx*k],n:P=[q[0]-dy*k,q[1]+dx*k],
        r:P=[q[0]+dy*k,q[1]-dx*k],s:P=[p[0]+dy*k,p[1]-dx*k];
  tri(m,n,r,ink,alpha,front);tri(m,r,s,ink,alpha,front);
 }
 function geometry(){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(rgb,4));
  g.computeBoundingSphere();return g;
 }
 return {tri,strip,geometry};
}

function cutGrille(){
 const vellum=sheet(),ink=sheet(),stamps=sheet();
 const x=(i:number)=>shoulder*(i/5*2-1);
 for(let i=0;i<5;i++){
  const left=x(i),right=x(i+1),cx=(left+right)/2,
        l:P=[left,center(left)],r:P=[right,center(right)],
        t:P=[cx,crown(cx)],d:P=[cx,hem(cx)],o:P=[cx,center(cx)];
  // Four broad folded tips; the central aperture and the gaps between leaves
  // have no fill at all. One cream-lit and one moss-coloured pleat give depth.
  const mx=(a:P,b:P,s:number):P=>[a[0]+(b[0]-a[0])*s,a[1]+(b[1]-a[1])*s];
  const top=mx(t,o,.52),bottom=mx(d,o,.48);
  vellum.tri(t,l,top,'#ffdfa0',.53);vellum.tri(t,top,r,'#a6d7c1',.34);
  vellum.tri(d,l,bottom,'#79bdb2',.32);vellum.tri(d,bottom,r,'#f2c578',.42);
  // Shade cut edges first, then print the narrower warm edge on the ocean side.
  for(const [p,q] of [[l,t],[t,r],[r,d],[d,l]] as [P,P][]){
   ink.strip(p,q,.063,'#517a70',.78,.004);ink.strip(p,q,.038,'#ffe4a3',.95,.013);
  }
  const topY=o[1]+.123,botY=o[1]-.113;
  const L:P=[cx-.111,o[1]],R:P=[cx+.111,o[1]],T0:P=[cx,topY],B:P=[cx,botY];
  // One gold, two-faced wax seal actually appears in each earned window.
  stamps.tri(T0,L,B,'#ffe7a0',.99,.025);stamps.tri(T0,B,R,'#bd783e',.98,.025);
 }
 for(let i=0;i<10;i++){
  const lx=x(i/2),rx=x((i+1)/2),P1:P=[lx,crown(lx)],P2:P=[rx,crown(rx)],P3:P=[lx,hem(lx)],P4:P=[rx,hem(rx)];
  ink.strip(P1,P2,.093,'#886b53',.80,.006);ink.strip([lx,P1[1]+.014],[rx,P2[1]+.014],.056,'#fff0b5',.98,.019);
  ink.strip(P3,P4,.053,'#507e72',.86,.006);ink.strip([lx,P3[1]+.010],[rx,P4[1]+.010],.031,'#c5ecd1',.85,.015);
 }
 // Clipped copper ferrules exactly where the two ends meet the existing masts.
 for(const u of [-shoulder,shoulder]){
  ink.strip([u,.29],[u,.65],.058,'#c38f58',.95,.024);
  ink.strip([u-.055,.62],[u+.055,.62],.054,'#ffdf99',.98,.028);
 }
 const paper=vellum.geometry(),wire=ink.geometry(),seals=stamps.geometry();
 // All three meshes use the same RGBA vertex ink; no texture, light or frame allocation.
 const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,toneMapped:false});
 seals.setDrawRange(0,0);
 return {paper,wire,seals,material,dispose(){paper.dispose();wire.dispose();seals.dispose();material.dispose();}};
}

export function LighthouseBerthGrille({runtime}:{runtime:Runtime}){
 const r=useMemo(cutGrille,[]),ref=useRef<T.Group>(null),last=useRef(-1);
 useEffect(()=>()=>r.dispose(),[r]);
 useFrame(()=>{
  const j=runtime.state.journey,g=ref.current;if(!g)return;
  const n=j?.keys.length??5;
  g.visible=!!j&&j.region!=='arena'&&n<5;
  if(g.visible&&n!==last.current){r.seals.setDrawRange(0,n*6);last.current=n;}
 },-4);
 return <group ref={ref} visible={false} name="lighthouse.berth-fivefold-grille"
   position={[dock.water.x,OCEAN_Y,dock.water.z]} rotation={[0,dock.yaw,0]}>
  <mesh geometry={r.paper} material={r.material} renderOrder={2}/>
  <mesh geometry={r.wire} material={r.material} renderOrder={3}/>
  <mesh geometry={r.seals} material={r.material} renderOrder={4}/>
 </group>;
}
