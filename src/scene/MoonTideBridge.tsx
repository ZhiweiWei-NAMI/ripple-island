import {moonLeaf} from '../game/moon-sluice';
import {moonTideSample} from '../game/moon-tide';
import {readSubtickAlpha} from '../game/scheduler';
import {useEffect,useMemo,useRef}from'react';import{useFrame}from'@react-three/fiber';import *as T from'three';import type{Runtime}from'../game/contract';import{MOON_TIDE_GATE,groundHeight}from'../islands/world';import{Paper,box,beam,type Vec}from'./paperGeometry';
/** A small hinged skirting that is a barrier while upright and a real bridge when the low-tide catch is set. Permanent catch, never strands the walker when the next tide rolls in. */
export function MoonTideBridge({runtime,material}:{runtime:Runtime,material:T.Material}){const leaf=useRef<T.Group>(null),wetMesh=useRef<T.Mesh>(null),s=MOON_TIDE_GATE;
 const g=useMemo(()=>{let dock=new Paper(),fold=new Paper(),pool=new Paper(),r=MOON_TIDE_GATE.halfWidth;
 // Indented sluice throat. Deck planks completely cross it only in the open position.
 const wet:Vec[]=[[-.79,.015,.016],[.80,.015,.026],[.80,.015,1.22],[.51,.015,1.29],[-.72,.015,1.25]];dock.surface(wet.map(([x,y,z])=>[x,y-.005,z] as Vec),'#a48b69');pool.surface(wet,'#56898a');for(let x of [-.70,.62]){pool.tri([x,.019,.27],[x+.053,.019,.37],[x+.036,.019,.72],'#a8c2af');}
 for(let sign of [-1,1]){let x=sign*r;box(dock,x,0,.018,.15,.92,.16,'#716352','#aa9470');box(dock,x,.68,.02,.168,.069,.17,'#81948a','#c4b994');box(dock,x,.90,.02,.18,.075,.17,'#8f8063','#d2c4a3');beam(dock,[x,.13,-.21],[x,.65,.015],.044,.042,'#8d7c63','#6b6357',5);}
 beam(dock,[-r,.085,-.005],[r,.085,-.005],.054,.054,'#81735a','#a28c68',8);
 // Back of the board faces +Y after the 90-degree fold. Same metre direction as the sole legal branch.
 for(let i=0;i<6;i++){let y=.018+i*.191;box(fold,0,y,0,1.58,.173,.072,i%3?'#a88f71':'#9d8267',i%2?'#c0ac88':'#baa17c');box(fold,0,y+.026,-.022,1.47,.027,.034,i%2?'#c7b58c':'#bca887','#d2c098');}
 for(let x of [-.59,.59])box(fold,x,.10,.074,.079,.93,.025,'#76674e','#a18d70');
 // Pale shell-shaped tide seal readable upright, becomes a brass inlay on the opened crossing.
 let base:Vec=[0,.43,-.03];for(let i=0;i<7;i++){let a=.14+i*(Math.PI-.28)/7,b=.14+(i+1)*(Math.PI-.28)/7;fold.tri(base,[Math.cos(a)*.235,.43+Math.sin(a)*.234,-.030],[Math.cos(b)*.235,.43+Math.sin(b)*.234,-.030],i%2?'#b7bda2':'#ded3a8');}
 return{fixed:dock.geom(),fold:fold.geom(),pool:pool.geom()};},[]);useEffect(()=>()=>{g.fixed.dispose();g.fold.dispose();g.pool.dispose()},[g]);useFrame(()=>{const alpha=readSubtickAlpha(runtime.state),sample=moonTideSample(runtime.state,alpha);if(leaf.current)leaf.current.rotation.x=moonLeaf(sample.sluiceProgress);if(wetMesh.current){wetMesh.current.visible=!sample.drained;wetMesh.current.position.y=sample.throatMeshY;}},-3);
 let x=s.center.x,z=s.center.z,y=groundHeight('moon-shell',s.center),yaw=Math.atan2(s.forward.x,s.forward.z),init=moonTideSample(runtime.state,readSubtickAlpha(runtime.state));return <group name="moon-echo-physical-tide-gate" position={[x,y,z]} rotation={[0,yaw,0]}><mesh geometry={g.fixed} material={material} receiveShadow/><mesh ref={wetMesh} visible={!init.drained} position={[0,init.throatMeshY,0]} geometry={g.pool} material={material}/><group ref={leaf} position={[0,.042,0]} rotation={[moonLeaf(init.sluiceProgress),0,0]}><mesh name="sluice-leaf-or-footbridge" geometry={g.fold} material={material} receiveShadow/></group></group>;
}
