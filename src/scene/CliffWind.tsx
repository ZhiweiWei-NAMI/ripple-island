import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {OCEAN_Y,groundHeight} from '../islands/world';
import {Paper,type Vec} from './paperGeometry';
import {cliffCourse as course,cliffCurl} from './cliffCourse';

const ink='#327976',jade='#6cb6a4',mint='#a9ddc9',ivory='#fff1cd',ochre='#e7bb71';
// Cross sections are folded paper, not camera sprites. The lift curls above
// the edging stones, uncurls seaward, and ends on the physical approach axis.
function streamer(p:Paper,lane:number) {
  const stations:Vec[][]=[], length=lane===0?3.14:lane<0?2.32:2.73;
  for(let i=0;i<=10;i++){
    const t=i/10, bend=Math.sin(t*Math.PI), f=1-Math.pow(1-t,2.4);
    const x=lane*(.54-.30*t)+.18*bend*(1-t)+.17*Math.sin(2*Math.PI*t)*bend;
    const y=.075+.98*f+.20*t+.09*bend+lane*.14;
    const z=.16+length*t;
    const w=(lane===0?.15:.082)*(.24+.77*Math.sin(Math.PI*(.08+.81*t)))*(1-Math.pow(t,7));
    stations.push([[x-w,y-.045*w/.15,z],[x,y+.038*w/.15,z],[x+w,y-.032*w/.15,z]]);
  }
  for(let i=1;i<stations.length;i++){const [l,m,r]=stations[i-1],[ll,mm,rr]=stations[i];
    p.quad(l,ll,mm,m,lane===0?ivory:mint);p.quad(m,mm,rr,r,lane===0?jade:ink);}
}
// A folded paper swallow: asymmetric wing colours, a raised spine, two fishtails
// and an unmistakable single nose towards +Z. Never turns back towards land.
function swallow(p:Paper,scale:number,x:number,y:number,z:number) {
  const v=(i:number,j:number,k:number):Vec=>[x+i*scale,y+j*scale,z+k*scale];
  const tip=v(0,.075,.67),crease=v(0,.13,-.12),tail=v(0,.018,-.35);
  const l=v(-.40,0,-.31),r=v(.40,.008,-.31),a=v(-.12,.02,-.22),b=v(.12,.02,-.22);
  p.tri(l,crease,tip,mint);p.tri(l,a,crease,ink);p.tri(a,tail,crease,jade);
  p.tri(tip,crease,r,ivory);p.tri(r,crease,b,ochre);p.tri(b,crease,tail,'#b88f5e');
}
function riseRibbon(p:Paper,lane:number){
  let before:Vec[]|null=null;const v=new T.Vector3();
  for(let i=0;i<=28;i++){
    const t=i/28,a=cliffCurl(t,lane,v),w=(lane?.061:.103)*(.48+.52*Math.sin(Math.PI*t));
    const dx=w*Math.cos(a),dz=w*.96*Math.sin(a);
    const now:Vec[]=[[v.x-dx,v.y-.026,v.z-dz],[v.x,v.y+.039,v.z],[v.x+dx,v.y-.026,v.z+dz]];
    if(before){
      p.quad(before[0],now[0],now[1],before[1],lane?mint:ivory);
      p.quad(before[1],now[1],now[2],before[2],lane?ink:jade);
    }
    before=now;
  }
}
function runwayWind(){
  const p=new Paper();
  riseRibbon(p,0);riseRibbon(p,1);
  [-1,0,1].forEach(l=>streamer(p,l));swallow(p,.99,0,1.26,3.10);
  return p.geom();
}
function foldGlint(){const p=new Paper();swallow(p,.63,0,0,0);return p.geom();}
export function LaunchWind({runtime,material}:{runtime:Runtime;material:T.Material}){
  const pulses=useRef<T.Group>(null),root=useRef<T.Group>(null),rise=useRef<T.InstancedMesh>(null);
  const body=useMemo(runwayWind,[]),piece=useMemo(foldGlint,[]),chip=useMemo(()=>{
    const p=new Paper();
    p.tri([-.080,0,.015],[.076,.015,.007],[.010,.26,-.024],ivory);
    p.tri([.010,.26,-.024],[.076,.015,.007],[.016,-.03,.046],ochre);
    return p.geom();
  },[]);
  const marker=useMemo(()=>new T.Object3D(),[]);
  const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
  useEffect(()=>()=>{body.dispose();piece.dispose();chip.dispose()},[body,piece,chip]);
  useFrame(()=>{const r=root.current,g=pulses.current,lift=rise.current,s=runtime.state,j=s.journey;if(!r||!g||!lift)return;
    const h=s.hero;
    r.visible=!!j&&j.island==='wind-lantern'&&j.region!=='arena'&&Math.hypot(h.x-course.pad.x,h.z-course.pad.z)<18;
    if(!r.visible)return;
    // The printed crest stands still at every animation phase. Two small folds
    // carry the eye across the open water; fade to zero before the cycle resets.
    for(let i=0;i<g.children.length;i++){
      const f=calm?.matches ? .22+.49*i : (s.elapsed*.34+i/2)%1, a=Math.sin(Math.PI*f), m=g.children[i];
      m.position.set(0,1.22+.22*Math.sin(f*Math.PI)-.09*f,3.92+(course.length-5.65)*f);
      m.scale.setScalar(Math.min(1,Math.max(0,a*3.3)));m.rotation.z=.09*Math.sin(2*Math.PI*f+i);
    }
    for(let i=0;i<2;i++){
      const f=calm?.matches ? .30+.44*i : (s.elapsed*.64+i/2)%1;
      const a=cliffCurl(f,i,marker.position);
      marker.position.y+=.075;marker.rotation.y=-a;marker.scale.setScalar(Math.min(1,Math.sin(Math.PI*f)*3.6));
      marker.updateMatrix();lift.setMatrixAt(i,marker.matrix);
    }
    lift.instanceMatrix.needsUpdate=true;
  },-3);
  return <group ref={root} name="wind-cliff.outbound" rotation={[0,course.yaw,0]}
    position={[course.pad.x,groundHeight('wind-lantern',course.pad)+.07,course.pad.z]}>
    <mesh name="wind-cliff.folded-plume" geometry={body} material={material}/>
    <instancedMesh ref={rise} name="wind-cliff.rising-paper" args={[chip,material,2]} frustumCulled={false}/>
    <group ref={pulses}>{[0,1].map(i=><mesh key={i} name={'wind-cliff.gust-'+i} geometry={piece} material={material}/>)}</group>
  </group>;
}
// Faceted, open-centred paper hoop on the actual trigger, perpendicular to
// approach. A dark edge retains its outline against sunlit water or bright sand.
function thermalHoop(){
  const p=new Paper(),n=18,r=Math.min(1.18,course.ring.reach*.60);
  const v=(a:number,k:number,z:number):Vec=>[Math.cos(a)*r*k,Math.sin(a)*r*k,z];
  const edge=[ink,'#4d8980'], face=[ivory,'#e5d7a1',mint,'#ddc48c'];
  for(let i=0;i<n;i++){
    const a=2*Math.PI*i/n, b=2*Math.PI*(i+1)/n, ia=v(a,.83,.035),ib=v(b,.83,.035),
      ra=v(a,.94,-.071),rb=v(b,.94,-.071),oa=v(a,1.02,.012),ob=v(b,1.02,.012);
    p.quad(v(a,.796,.030),v(b,.796,.030),ib,ia,edge[i%2]);
    p.quad(ia,ib,rb,ra,face[Math.floor(i/3)%4]);p.quad(ra,rb,ob,oa,i%3===0?ochre:jade);
    p.quad(oa,ob,v(b,1.058,.032),v(a,1.058,.032),edge[i%2]);
  }return p.geom();
}
export function FirstWindHoop({runtime,material}:{runtime:Runtime;material:T.Material}){
  const ref=useRef<T.Group>(null),geometry=useMemo(thermalHoop,[]);
  useEffect(()=>()=>geometry.dispose(),[geometry]);const s=course.ring;
  useFrame(()=>{const m=ref.current,state=runtime.state,h=state.hero,j=state.journey;if(!m)return;
    m.visible=!!j&&j.region!=='arena'&&Math.hypot(h.x-s.x,h.z-s.z)<15;
    if(m.visible)m.position.y=OCEAN_Y+2.07+.055*Math.sin(state.elapsed*1.7);
  });
  return <group ref={ref} name={'wind-cliff.'+s.id} position={[s.x,OCEAN_Y+2.07,s.z]} rotation={[0,course.yaw,0]}>
    <mesh name="wind-cliff.folded-hoop" geometry={geometry} material={material}/>
  </group>;
}
