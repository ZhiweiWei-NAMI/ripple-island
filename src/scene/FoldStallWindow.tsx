import {useMemo,useRef,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import {MeshLambertMaterial,DoubleSide,Mesh,Vector2,type BufferGeometry,type Material} from 'three';
import type {Runtime} from '../game/contract';
import {keeperSpeech} from '../game/npc-dialogue';
import {siteOf} from '../islands/world';
import {foldWallRoot} from '../islands/world-data/purple-fold-wall';
import {foldStallDistance,foldStallWantsWindow,newFoldStallWindow,projectFoldStallWindow,resetFoldStallWindow} from './fold-stall-window';
const root=foldWallRoot(siteOf('purple-bell','puzzle')!);
export function FoldStallWindow({runtime,geometry,base,shadow}:{runtime:Runtime;geometry:BufferGeometry;base:Material;shadow:boolean}){
 const ref=useRef<Mesh>(null);
 const cut=useMemo(()=>{
  const m=new MeshLambertMaterial({vertexColors:true,side:DoubleSide,transparent:true,depthWrite:false});
  m.forceSinglePass=true;
  const a=newFoldStallWindow(),b=newFoldStallWindow(),strength={value:0},front={value:new Vector2(-2,-2)};
  m.onBeforeCompile=s=>{
   s.uniforms.foldWinA={value:a.rect};s.uniforms.foldWinB={value:b.rect};s.uniforms.foldWinFront=front;s.uniforms.foldWinAmount=strength;
   s.vertexShader='varying vec4 foldStallClip;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nfoldStallClip=gl_Position;');
   s.fragmentShader=`varying vec4 foldStallClip;
uniform vec4 foldWinA,foldWinB;
uniform vec2 foldWinFront;
uniform float foldWinAmount;
float foldWindow(vec3 p, vec4 r,float z){
   vec2 depthIn=min(p.xy-r.xy,r.zw-p.xy);
   return smoothstep(0.,.013,min(depthIn.x,depthIn.y))*step(p.z,z);
}
`+s.fragmentShader.replace('#include <opaque_fragment>',
   'vec3 fp=foldStallClip.xyz/foldStallClip.w;\ndiffuseColor.a *= 1.-.92*foldWinAmount*max(foldWindow(fp,foldWinA,foldWinFront.x),foldWindow(fp,foldWinB,foldWinFront.y));\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey=()=> 'purple-fold-stall-window-v1';
  return {m,a,b,strength,front,audit:{active:false,strength:0,a:a.rect,b:b.rect,front:front.value}};
 },[]);
 useEffect(()=>()=>cut.m.dispose(),[cut]);
 // Same main camera that presents the actual fold; no camera travel or changes to the roof outside this swatch.
 useFrame(({scene,camera},dt)=>{
  const mesh=ref.current,s=runtime.state,j=s.journey;if(!mesh)return;
  const closed=!j?.flags.includes('purple-wall-open');
  const eligible=j?.island==='purple-bell'&&j.region==='land'&&j.travel==='foot'&&!j.transition;
  const ad=eligible?foldStallDistance(root,s.hero):Infinity,nearby=ad<1.25;
  const reading=nearby&&!!keeperSpeech(s);
  const inMotion=nearby&&(!!s.chargeAim||s.events.some(e=>e.epoch===s.epoch&&(e.kind==='break'||e.kind==='blade-cover')&&e.targetId==='purple-fold-wall'&&s.tick-e.tick<21));
  const wanted=foldStallWantsWindow(!!eligible,reading,inMotion,ad);
  const slab=wanted&&closed?scene.getObjectByName('purple.fold.wall-slab') as Mesh|undefined:undefined;
  const upper=wanted&&!closed?scene.getObjectByName('purple.fold.wall-upper') as Mesh|undefined:undefined;
  const lower=wanted&&!closed?scene.getObjectByName('purple.fold.wall-lower') as Mesh|undefined:undefined;
  const a=slab??(upper?.visible?upper:undefined),b=lower?.visible?lower:undefined;
  // A transaction gets the original, fully opaque stall even if a fade was in flight.
  const amt=cut.strength;
  if(reading&&!inMotion||!eligible)amt.value=0;else amt.value+=(Number(!!(a||b))-amt.value)*(1-Math.exp(-Math.min(dt,.10)*25));
  if(a)projectFoldStallWindow(cut.a,a,camera);else resetFoldStallWindow(cut.a);
  if(b)projectFoldStallWindow(cut.b,b,camera);else resetFoldStallWindow(cut.b);
  cut.front.value.set(cut.a.front,cut.b.front);
  const active=amt.value>.02&&!!(a||b);
  mesh.material=active?cut.m:base;
  cut.audit.active=active;cut.audit.strength=active?amt.value:0;mesh.userData.foldLook=cut.audit;
 },-2.8);
 return <mesh ref={ref} name="purple.fold.stall-roof-and-counter" geometry={geometry} material={base} receiveShadow castShadow={shadow}/>;
}
