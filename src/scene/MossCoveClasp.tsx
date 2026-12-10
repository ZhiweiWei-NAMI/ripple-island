import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {groundHeight,siteOf} from '../islands/world';
import {Paper,box,beam,type Vec} from './paperGeometry';

/** The path has never been locked. A cord ties the *parcel* to the paper fall.
 * The existing wind-hit flag releases that cord; only the player's later E lifts the lid.
 * No interaction test, input, collider, reward, save field or extra camera lives here. */
export function MossCoveClasp({runtime,material}:{runtime:Runtime;material:T.Material}) {
 const body=useMemo(()=>{
  const site=siteOf('morning-moss','chest')!,fall=siteOf('morning-moss','puzzle')!,base=groundHeight('morning-moss',site);
  const wood=new Paper(),lid=new Paper(),bound=new Paper(),loose=new Paper(),insignia=new Paper(),ends=new Paper();
  const top=.352,back=-.232,front=.373,w=.865,pivot:Vec=[0,top,back];
  // The original low wooden coffer remains underneath as its plinth. Its old static top
  // is below this recessed dark lining, not a false closed lid left behind when opened.
  box(wood,0,.025,.064,w+.035,.140,.623,'#665444','#967454');
  box(wood,0,.143,.065,w-.025,.108,.547,'#906849','#aa855b');
  box(wood,0,.248,.07,w-.105,.014,.470,'#493f37','#483f36');
  box(wood,0,.229,back,w,.123,.043,'#725b47','#b88b5b');
  box(wood,0,.180,front,w,.172,.053,'#887154','#caa273');
  for(const side of [-1,1])box(wood,side*(w*.5-.018),.181,.073,.047,.171,.589,'#735f4b','#bb976c');
  for(const side of [-1,1])box(wood,side*.353,.133,front+.030,.065,.143,.025,'#71746a','#b7b394');
  for(let k=0;k<2;k++)box(wood,0,.182+k*.073,front+.024,.69,.016,.014,'#a47d50','#c09967');
  // A brass receiver at the front, visible both tied and after the tab flips down.
  box(wood,-.074,.256,front+.044,.171,.077,.03,'#9f865a','#dfc785');
  // Real rear hinge. Lid and its decorated underside rotate about the back edge.
  const depth=.635;
  box(lid,0,.002,depth*.5,w+.050,.083,depth,'#7b654f','#c5a36e');
  for(let n=0;n<4;n++)box(lid,0,.076,.082+n*.153,w+.012,.014,.136,'#bfa16f',n%2?'#d3b47c':'#c8ab76');
  for(const side of [-1,1]){
   box(lid,side*.358,.092,depth*.50,.059,.009,depth-.015,'#748a79','#899c80');
   box(lid,side*.358,.015,depth-.006,.059,.074,.021,'#6d806e','#9aa586');
   box(lid,side*.350,-.021,depth*.47,.052,.018,depth*.83,'#9d8060','#a88b62');
  }
  box(lid,0,-.018,depth*.48,.55,.012,.37,'#59766a','#789887');
  // Paper, not a UI symbol: the two-tone folded red seal is fixed to the delivery cord.
  const fold=(b:Paper,A:Vec,B:Vec,C:Vec,D:Vec)=>{b.tri(A,B,C,'#ab5141');b.tri(A,C,D,'#d66d50');};
  const tie=(b:Paper,a:Vec,c:Vec,r=.019,col='#9e5b41')=>beam(b,a,c,r,r*.91,col,'#ebaa70',5);
  const ribbon=(b:Paper,path:Vec[],ww:number,c1:string,c2:string)=>{for(let i=1;i<path.length;i++){const a=path[i-1],z=path[i];b.quad([a[0]-ww,a[1],a[2]],[a[0]+ww,a[1],a[2]],[z[0]+ww,z[1],z[2]],[z[0]-ww,z[1],z[2]],i%2?c1:c2)}};
  // Bound sash creases over the top and catches on the face; when released it slips off
  // to the same wooden shoulder, so the untaken coffer stays visibly closed.
  ribbon(bound,[[-.074,.343,front+.058],[-.074,.448,front+.039],[-.074,.452,.19],[-.074,.452,-.02],[-.074,.45,back]],.054,'#a74e3e','#c9644b');
  fold(bound,[-.078,.455,.10],[-.210,.506,.019],[-.208,.487,.159],[-.103,.462,.146]);
  fold(bound,[-.080,.455,.11],[.075,.496,.038],[.111,.486,.140],[-.049,.465,.156]);
  ribbon(loose,[[-.393,.346,.220],[-.466,.306,.306],[-.518,.170,.348],[-.500,.054,.400],[-.576,.032,.447]],.045,'#a75040','#c96d4b');
  // The string follows a shoulder of the small cove, not a transversely stretched barrier.
  // Its far end is within the real wind-contact point, derived from the actual two sites.
  const sx=fall.x-site.x,sz=fall.z-site.z;
  const floor=(a:number,b:number)=>groundHeight('morning-moss',{x:site.x+a,z:site.z+b})-base;
  const knot:Vec=[sx-.245,floor(sx-.245,sz-.105)+.56,sz-.105];
  const pin=(x:number,z:number,h:number)=>{let y=floor(x,z);beam(wood,[x+.023,y,z],[x,y+h,z],.032,.032,'#867657','#b9a06f',7);return [x,y+h,z]as Vec};
  const relay=pin(.53,.87,.24),eye=pin(.80,1.53,.32);
  beam(wood,[knot[0]-.12,floor(knot[0]-.12,knot[2]),knot[2]],[knot[0],knot[1]+.085,knot[2]],.056,.032,'#82775b','#aa996d',7);
  const cord=(b:Paper,vs:Vec[])=>{for(let i=1;i<vs.length;i++)tie(b,vs[i-1],vs[i],.021)};
  cord(bound,[[-.07,.365,front+.052],[.285,.406,.442],relay,eye,knot]);
  cord(loose,[[-.51,.040,.440],[-.28,.025,.533],[.17,.025,.567],[.35,.036,.670],relay,[.62,.045,1.12],eye,[.83,.058,1.66],[knot[0]-.069,.055,knot[2]-.077]]);
  const [kx,ky,kz]=knot;
  fold(insignia,[0,-.01,0],[-.092,-.03,0],[-.149,-.235,.019],[-.009,-.177,.044]);
  fold(insignia,[0,-.01,0],[.12,-.07,.015],[.123,-.216,.061],[.001,-.148,.085]);
  // Two offcut tails sag from the post only after a real hit, matching the loose end at the chest.
  ribbon(ends,[[kx,ky,kz],[kx-.02,ky-.115,kz+.032],[kx+.07,ky-.188,kz+.105]],.034,'#ac5341','#d07752');
  return {site,base,pivot,knot,wood:wood.geom(),lid:lid.geom(),bound:bound.geom(),loose:loose.geom(),insignia:insignia.geom(),ends:ends.geom()};
 },[]);
 const h=useRef<T.Group>(null),tied=useRef<T.Group>(null),slack=useRef<T.Group>(null),seal=useRef<T.Group>(null);
 useEffect(()=>()=>{for(const g of [body.wood,body.lid,body.bound,body.loose,body.insignia,body.ends])g.dispose()},[body]);
 // Search the existing events only when the ordinary claim first becomes visible;
 // an already-open diary should start open, and never replay the hand motion.
 const last=useRef({epoch:-1,empty:false,at:-100});
 const poses=()=>{const s=runtime.state,j=s.journey;if(!j)return{free:false,lift:0};const free=j.flags.includes('puzzle:morning-moss'),empty=j.flags.includes('chest:morning-moss'),u=last.current;
  if(u.epoch!==s.epoch){u.epoch=s.epoch;u.empty=empty;u.at=-100;}
  else if(empty!==u.empty){u.empty=empty;u.at=-100;if(empty)for(let i=s.events.length-1;i>=0;i--){const e=s.events[i];if(e.epoch===s.epoch&&e.kind==='pickup'&&Math.abs(e.x-body.site.x)<.018&&Math.abs(e.z-body.site.z)<.018){u.at=e.tick;break;}}}
  const d=Math.max(0,Math.min(1,(s.tick-u.at+1)/17));return{free,lift:empty?.13+d*d*(3-2*d)*1.73:free?.13:0};};
 const start=poses();
 useFrame(()=>{if(!h.current||!tied.current||!slack.current||!seal.current)return;const p=poses();tied.current.visible=!p.free;slack.current.visible=p.free;seal.current.visible=!p.free;h.current.rotation.x=-p.lift},-3);
 return <group name="morning-cove/parcel" position={[body.site.x,body.base,body.site.z]} dispose={null}>
  <mesh name="cove/recessed-coffer-and-eyelets" geometry={body.wood} material={material} receiveShadow/>
  <group ref={h} position={body.pivot} rotation={[-start.lift,0,0]}><mesh name="cove/lid-on-rear-hinge" geometry={body.lid} material={material} receiveShadow/></group>
  <group ref={tied} visible={!start.free}><mesh name="cove/taut-cord-and-bound-sash" geometry={body.bound} material={material}/></group>
  <group ref={seal} position={body.knot} visible={!start.free}><mesh name="cove/wind-end-of-knot" geometry={body.insignia} material={material}/></group>
  <group ref={slack} visible={start.free}><mesh name="cove/loose-sash-and-cord" geometry={body.loose} material={material}/><mesh name="cove/severed-end" geometry={body.ends} material={material}/></group>
 </group>;
}
