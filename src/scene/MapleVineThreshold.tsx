import {useEffect,useMemo} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {RED_VINE_GATE,groundHeight} from '../islands/world';
import {Paper, type Vec} from './paperGeometry';
import {mapleFireAge,MAPLE_BURN_TICKS} from '../game/maple-fuse';
import {mapleBurnPaper,bindVineAsh} from './mapleFusePaper';

/** The end of the paper vine, not another quest sign. State is the actual charged-brazier hit,
 * not visit/trade, ordinary sugar, proximity, warmth, or an animation timer. */
export function MapleVineThreshold({runtime,material,emission}:{runtime:Runtime;material:T.Material;emission:T.Material}){
 const gate=RED_VINE_GATE,g=useMemo(()=>{
  const b=new Paper(),w=gate.halfWidth,h0=groundHeight('red-maple',gate.center);
  // Local +Z faces the side room. The two ragged roots keep their local ground on the sloped pavilion lip.
  const at=(x:number,y:number,z:number):Vec=>{
   const wx=gate.center.x+gate.side.x*x+gate.forward.x*z,wz=gate.center.z+gate.side.z*x+gate.forward.z*z;
   return [x,y+groundHeight('red-maple',{x:wx,z:wz})-h0,z];
  };
  const leaf=(s:number,y:number,z:number,dx:number,dy:number,v:number,colA:string,colB:string)=>{
    const n=at(s,y,z),t=at(s+dx,y+dy,z+.025),mx=s+dx*.43,my=y+dy*.45;
    const l=at(mx-v*dy,my+v*dx,z+.017),r=at(mx+v*dy,my-v*dx,z+.053),vein=at(mx,my,z-.015);
    b.tri(n,l,vein,colA);b.tri(l,t,vein,colA);b.tri(n,vein,r,colB);b.tri(vein,t,r,colB);
  };
  const strip=(path:Vec[],thickness:number,[pale,dark]:[string,string])=>{
   for(let i=0;i+1<path.length;i++){const a=path[i],c=path[i+1],dx=c[0]-a[0],dy=c[1]-a[1],l=Math.hypot(dx,dy)||1;
    const vx=dy*thickness/l,vy=-dx*thickness/l,edge=(q:Vec,k:number)=>at(q[0]+k*vx,q[1]+k*vy,q[2]),ridge=(q:Vec)=>at(q[0],q[1],q[2]-.032);
    b.quad(edge(a,+1),edge(c,+1),ridge(c),ridge(a),i%3?pale:'#c0a079');b.quad(edge(a,-1),ridge(a),ridge(c),edge(c,-1),dark);
   }
  };
  // Open: the blackened leaves curl against their own rooted fork, not out into the walk.
  for(const sg of [-1,1]){let x=sg*w,path:Vec[]=[];for(let k=0;k<=10;k++){let a=k/10*5.8,r=.205*(1-k/15);path.push([x+sg*(.05+Math.sin(a)*r),.10+.054*k-Math.cos(a)*r*.49,.034*k]);}strip(path,.073,['#b47d60','#684c44']);leaf(x+sg*.036,.34,.20,sg*.17,.22,.42,'#d79a70','#925343');}
  const openEnd=b.p.length/3;
  // Upright weathered fork at each shoulder: visible reference height for the paper growing between them.
  for(const sg of [-1,1]){let x=sg*w;strip([[x+sg*.11,.007,-.31],[x+sg*.02,.13,-.13],[x,.42,.013],[x-sg*.035,.68,.04],[x+sg*.08,.88,.062]],.083,['#8b654b','#584640']);strip([[x,.43,.021],[x+sg*.17,.55,.062],[x+sg*.21,.67,.10]],.049,['#a98362','#645247']);leaf(x,.31,.048,sg*.18,.12,.48,'#b18b66','#855c48');}
  const closedStart=b.p.length/3;
  for(const sg of [-1,1]){let x=sg*w;
   // The upper and lower stems join across the trail rather than dissolving into isolated ground weeds.
   strip([[x,.40,.018],[sg*.69,.57,-.02],[sg*.43,.63,-.045],[sg*.21,.87,-.102],[-sg*.10,.97,-.071],[-sg*.40,.84,-.026],[-sg*.60,.90,.03]],.078,['#c99d76','#7e5244']);
   strip([[x,.73,.038],[sg*.68,.86,.021],[sg*.42,.81,.047],[sg*.19,.67,.061],[-sg*.10,.70,.098],[-sg*.37,.58,.116],[-sg*.62,.59,.068]],.065,['#c28a65','#795344']);
   leaf(sg*.67,.57,-.04,sg*.18,.34,.47,'#e1bc83','#ab7858');leaf(sg*.45,.65,-.08,-sg*.23,-.29,.53,'#d9ae7e','#a97756');
   leaf(sg*.28,.82,-.104,sg*.13,.34,.51,'#e3b685','#a96d54');leaf(sg*.13,.91,-.085,-sg*.29,.23,.53,'#dcc28d','#a57452');
   leaf(-sg*.29,.78,.044,sg*.20,-.28,.47,'#cd9874','#915f4a');leaf(sg*.74,.80,.063,-sg*.15,.21,.40,'#d4af79','#8e6950');
  }
  const geom=b.geom(),end=b.p.length/3;
  return{geom,openEnd,closedStart,end};
 },[gate]);
 const flame=useMemo(()=>mapleBurnPaper(material,emission),[material,emission]);
 const ash=useMemo(()=>bindVineAsh(g.geom,g.closedStart),[g]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const set=()=>{
   const s=runtime.state,age=mapleFireAge(s.journey),open=age===MAPLE_BURN_TICKS;
   const a=open?0:g.openEnd,n=open?g.closedStart:g.end-g.openEnd;
   if(g.geom.drawRange.start!==a||g.geom.drawRange.count!==n)g.geom.setDrawRange(a,n);
   flame.pose(age,s.tick,!!calm?.matches);ash(age,!!calm?.matches);
 };
 useFrame(set,-5);
 useEffect(()=>()=>{g.geom.dispose();},[g]);
 useEffect(()=>()=>flame.dispose(),[flame]);set();
 const y=groundHeight('red-maple',gate.center);
 return <><mesh name="maple-vines-folded-or-bound" position={[gate.center.x,y,gate.center.z]} rotation={[0,Math.atan2(gate.forward.x,gate.forward.z),0]} geometry={g.geom} material={material} receiveShadow/><primitive object={flame.root} dispose={null}/></>;
}
