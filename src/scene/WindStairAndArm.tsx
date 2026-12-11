import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {Paper,beam,box,type Vec} from './paperGeometry';
import {WIND_STAIR_GATE as gate,groundHeight,type WorldSite} from '../islands/world';
import {calibratedYaw,vaneAge,vaneTurn,vanePivot,VANE_LATCH,easeVane} from '../game/wind-vane';
import type {Runtime} from '../game/contract';
export function WindStairAndArm({runtime,site,mat}:{runtime:Runtime;site:WorldSite;mat:T.Material}){
 const arm=useRef<T.Group>(null),leaf=useRef<T.Mesh>(null);
 const g=useMemo(()=>{const a=new Paper(),door=new Paper(),frame=new Paper(),w=gate.halfWidth;
  const p=(x:number,y:number,z:number):Vec=>[x-vanePivot[0],y-vanePivot[1],z-vanePivot[2]];
  beam(a,p(-.17,.96,-.04),p(.95,1.65,-.20),.059,.034,'#917b64','#655e52',7);
  beam(a,p(.19,1.08,-.08),p(.65,1.43,-.18),.035,.03,'#796e5d','#615a4f',5);
  beam(a,p(.03,1.42,-.07),p(.81,1.55,-.17),.014,.013,'#a6997f','#6f6a5c',4);
  a.tri(p(-.29,.90,-.023),p(-.12,1.07,-.047),p(-.10,.94,-.05),'#e9bb66');
  a.quad(p(.90,1.61,-.18),p(1.50,1.62,-.23),p(1.37,1.48,-.27),p(.92,1.50,-.19),'#bb6955');
  for(const sign of [-1,1]){box(frame,sign*w,0,0,.13,1.29,.17,'#806950','#aa8b60');}
  box(frame,0,1.30,0,2*w+.22,.095,.21,'#876949','#d4af75');
  for(let i=0;i<7;i++){const x=(i+.5)*2*w/7;box(door,x,.04,0,2*w/7-.026,1.0,.07,i%2?'#ad8961':'#c29a69','#e0bc89');}
  for(const y of [.20,.79])box(door,w,y,-.05,w*2,.079,.046,'#796048','#997751');
  beam(door,[.10,.19,-.08],[2*w-.11,.79,-.08],.043,.043,'#98704e');
  return [a.geom(),frame.geom(),door.geom()];},[]);
 useEffect(()=>()=>g.forEach(q=>q.dispose()),[g]);
 useFrame(()=>{const s=runtime.state,open=!!s.journey?.flags.includes(gate.flag),age=vaneAge(s);
  if(arm.current)arm.current.rotation.y=age>=0?vaneTurn(age):open?calibratedYaw:vaneTurn(0);
  if(leaf.current)leaf.current.rotation.y=open?(age>=0?easeVane((age-VANE_LATCH+1)/11):1)*1.53:0;
 },-5);
 const c=gate.center;
 return <><group ref={arm} name="wind-vane.working-axle" position={[site.x+vanePivot[0],groundHeight('wind-lantern',site)+vanePivot[1],site.z+vanePivot[2]]}><mesh geometry={g[0]} material={mat} castShadow/></group>
 <group name="wind-stair.threshold" position={[c.x,groundHeight('wind-lantern',c),c.z]} rotation={[0,Math.atan2(gate.forward.x,gate.forward.z),0]}><mesh geometry={g[1]} material={mat}/><mesh ref={leaf} name="wind-stair.hinged-door" position={[-gate.halfWidth,0,0]} geometry={g[2]} material={mat} castShadow/></group></>;
}
