import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import type {Group,Material,Mesh} from 'three';
import type {Runtime} from '../game/contract';
import {groundHeight,RED_VINE_GATE,siteOf} from '../islands/world';
import {Paper,box,beam,type Vec} from './paperGeometry';

const smooth=(lo:number,hi:number,t:number)=>{const x=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));return x*x*(3-2*x)};
const PIVOT=[0,.261,-.238] as const;
// The gate approach is approximately camera-back; expose the opening to
// the fixed elevated follow view instead of hinging a board towards it.
export const mapleParcelYaw=Math.atan2(RED_VINE_GATE.forward.x,RED_VINE_GATE.forward.z);
export function mapleParcelPose(age:number){
 const spread=smooth(0,12,age),drop=smooth(12,25,age);
 return {lid:-2.13*smooth(13,30,age),spread,drop};
}
export function mapleParcelTie(side:number,age:number){
 const {spread:u,drop:v}=mapleParcelPose(age);
 return {x:side*(.275*u+.090*v),y:.061*u-.239*v,z:.033*u+.111*v,yaw:side*(-.62*u+.17*v),roll:side*(.24*u-.34*v)};
}
export function mapleParcelModel(){
 const site=siteOf('red-maple','chest')!,body=new Paper(),lid=new Paper(),frontRims=new Paper();
 const ties=[new Paper(),new Paper()];
 box(body,0,.027,0,.69,.119,.48,'#693a33','#ab6650');
 // The bottom is physically recessed, inset from all four sides.
 box(body,0,.137,0,.568,.008,.376,'#382832','#32252e');
 for(const x of [-.306,.306]){
  box(body,x,.145,0,.059,.107,.454,'#784035','#d99865');
  box(body,x*.919,.148,0,.009,.069,.362,'#4b3040','#634455');
 }
 for(const z of [-.218,.218])box(body,0,.145,z,.566,.106,.053,'#8c4d3d','#e1ad79');
 for(const x of [-.239,.239]){
  box(body,x,.191,.248,.053,.056,.017,'#9b694a','#edbc76');
  box(body,x,.241,-.243,.094,.044,.037,'#6f5148','#c78e60');
 }
 for(const x of [-.307,.307])box(frontRims,x,.248,0,.032,.012,.448,'#854b40','#efbb83');
 for(const z of [-.219,.219])box(frontRims,0,.248,z,.597,.012,.028,'#8b4d40','#f0c088');
 box(lid,0,.0,.230,.685,.046,.476,'#825044','#9d604f');
 // A closed dark sash bed belongs to the lid itself, behind the pale knot.
 box(lid,0,.047,.229,.139,.009,.397,'#633743','#603741');
 for(const x of [-.219,.219])box(lid,x,.045,.230,.169,.010,.377,'#9c604b','#cc926d');
 // The underside is not the top's backface. Its pale surround and dark
 // inset are folded paper of their own, with down-facing winding.
 const panel=(x:number,z:number,w:number,d:number,y:number,c:string)=>{
  lid.quad([x-w/2,y,z-d/2],[x+w/2,y,z-d/2],[x+w/2,y,z+d/2],[x-w/2,y,z+d/2],c);
 };
 panel(0,.231,.673,.456,-.001,'#efbd88');
 panel(0,.231,.565,.354,-.004,'#875968');
 panel(0,.231,.508,.295,-.006,'#b47c82');
 for(const x of [-.237,.237])panel(x,.231,.025,.315,-.008,'#e5ad8b');
 for(const z of [.086,.376])panel(0,z,.500,.023,-.008,'#e5ad8b');
 const line=(p:Paper,pts:Vec[],r=.023)=>{
  for(let i=1;i<pts.length;i++)beam(p,pts[i-1],pts[i],r,r*.94,'#f4d996','#a46a43',8);
 };
 // The paired strands cross on the top. Each has its own loop and long
 // free end; let both leave the knot in opposite directions before drop.
 for(const [i,side] of [-1,1].entries()){
  const p=ties[i],v=(x:number,y:number,z:number):Vec=>[x*side,y,z];
  line(p,[v(.025,.181,.253),v(.037,.270,.263),v(.036,.333,.211),v(.024,.340,.109),v(.012,.352,.039),v(.025,.347,-.075),v(.034,.328,-.202)],.022);
  line(p,[v(-.014,.356,.049),v(.065,.364,-.029),v(.140,.354,-.035),v(.160,.350,.023),v(.112,.358,.080),v(.053,.370,.078),v(-.014,.356,.049),v(.091,.344,.128),v(.182,.329,.172)],.023);
 }
 return {site,y:groundHeight('red-maple',site),body:body.geom(),rim:frontRims.geom(),lid:lid.geom(),ties:ties.map(p=>p.geom())};
}

/** Cosmetic only: the original claim is still the sole presentation clock.
 * Imported open diaries start at the settled pose, without replay. */
export function MapleParcel({runtime,material}:{runtime:Runtime;material:Material}){
 const model=useMemo(mapleParcelModel,[]);
 const hinge=useRef<Group>(null),left=useRef<Mesh>(null),right=useRef<Mesh>(null);
 useEffect(()=>()=>{for(const g of [model.body,model.rim,model.lid,...model.ties])g.dispose()},[model]);
 const age=()=>{
  const s=runtime.state,j=s.journey;
  if(!j?.flags.includes('chest:red-maple'))return -1;
  for(let n=s.events.length-1;n>=0;n--){
   const e=s.events[n];
   if(e.epoch===s.epoch&&e.kind==='pickup'&&e.sourceId==='chest:red-maple')return s.tick-e.tick;
  }
  return Infinity;
 };
 const start=age();
 useFrame(()=>{
  if(!hinge.current||!left.current||!right.current)return;
  const t=age();hinge.current.rotation.x=mapleParcelPose(t).lid;
  for(const [side,mesh] of [[-1,left.current],[1,right.current]] as const){
   const p=mapleParcelTie(side,t);mesh.position.set(p.x,p.y,p.z);mesh.rotation.set(0,p.yaw,p.roll);
  }
 },-3);
 const setup=(side:number)=>{
  const p=mapleParcelTie(side,start);return {position:[p.x,p.y,p.z] as Vec,rotation:[0,p.yaw,p.roll] as Vec};
 };
 return <group name="red-maple/secret-paper-parcel" dispose={null} position={[model.site.x,model.y,model.site.z]} rotation={[0,mapleParcelYaw,0]}>
  <group name="maple-parcel/recessed-body"><mesh geometry={model.body} material={material} receiveShadow/><mesh name="maple-parcel/cut-rim" geometry={model.rim} material={material}/></group>
  <group name="maple-parcel/rear-hinge" ref={hinge} position={PIVOT} rotation={[mapleParcelPose(start).lid,0,0]}><mesh geometry={model.lid} material={material}/></group>
  <mesh name="maple-parcel/cord" ref={left} geometry={model.ties[0]} material={material} {...setup(-1)}/>
  <mesh name="maple-parcel/bow" ref={right} geometry={model.ties[1]} material={material} {...setup(1)}/>
 </group>;
}
