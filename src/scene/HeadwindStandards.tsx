import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {FIELD,type Runtime} from '../game/contract';
import {ARCHIPELAGO,groundHeight,surfaceAt,walkable,type WorldPoint} from '../islands/world';
import {Paper,beam,drum,type Vec} from './paperGeometry';

const isl='wind-lantern';
// Mount the two ordinary field socks astride the actual change of surface, not the HUD room string.
// The nearer one sits in still air. The second follows the same vector a released pair of feet receives.
function sites(){const road=ARCHIPELAGO[isl].routes.find(r=>r.id==='village--headwind')!;
 for(let i=1;i<road.points.length;i++){
  const a=road.points[i-1],b=road.points[i],d=Math.hypot(b.x-a.x,b.z-a.z),f={x:(b.x-a.x)/d,z:(b.z-a.z)/d};
  if(surfaceAt(isl,a)==='wind'||surfaceAt(isl,b)!=='wind')continue;
  let lo=0,hi=1;for(let k=0;k<20;k++){const t=(lo+hi)/2,p={x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t};if(surfaceAt(isl,p)==='wind')hi=t;else lo=t;}
  const c={x:a.x+(b.x-a.x)*hi,z:a.z+(b.z-a.z)*hi};
  const pos=(along:number,side:number)=>({x:c.x+f.x*along-f.z*side,z:c.z+f.z*along+f.x*side});
  const points=[pos(-.64,-.80),pos(.66,.80)];
  if(points.every(p=>walkable(isl,p,.18))&&surfaceAt(isl,points[0])!=='wind'&&surfaceAt(isl,points[1])==='wind')return {c,points};
 }
 return null;
}
function stick(){const b=new Paper();
 // A light lashed driftwood stake on the shoulder, not a new gate across the path.
 beam(b,[-.031,.016,.017],[-.003,.96,.002],.035,.021,'#8a6b50','#6d5745',7);
 beam(b,[-.004,.794,.006],[.104,1.028,.011],.019,.014,'#96795b','#745f4c',6);
 beam(b,[.097,1.012,.012],[.178,1.054,.012],.015,.013,'#896e53','#68584a',6);
 for(let i=0;i<3;i++)drum(b,-.006,.005,[.795+i*.036,.817+i*.036],[.036,.034],[[i===1?'#bd9666':'#c4ae83']],7,.18);
 drum(b,-.026,.017,[.012,.093,.119],[.060,.048,.039],[['#92826a'],['#97866c']],7,.4,.84);
 return b.geom();}
const bands=['#598781','#d9be8d','#be7256','#d9bb8a','#b4765b','#d8ba88'];
function sock(ph:number){const p=new Paper(),N=8;const lengths=[.088,.135,.266,.393,.526,.649,.776];
 // Open canvas with bands, lacing and two corners on the trailing edge. Curl only the loose tip.
 const at=(z:number,theta:number,r:number):Vec=>{const t=Math.max(0,(z-.088)/.688),w=t*t;return [r*Math.cos(theta)+.058*w*Math.sin(ph-4.0*t),r*Math.sin(theta)-.036*w+.035*w*Math.cos(ph-4.0*t),z];};
 const rr=(t:number)=>.155*(1-.52*t);
 const rings=lengths.map(z=>Array.from({length:N},(_,i)=>at(z,2*Math.PI*i/N+.22,rr((z-.088)/.688))));
 for(let i=0;i<N;i++){
  const u=(i+1)%N;beam(p,rings[0][i],rings[0][u],.012,.012,'#789b89','#547870',5);
  if(i===0||i===3||i===5)beam(p,[0,0,0],rings[0][i],.005,.006,'#c0ad88','#a59477',4);
  for(let j=0;j<lengths.length-1;j++){const shade=new T.Color(bands[j]).multiplyScalar([.94,1,.96,.88,.80,.83,.91,.96][i]);p.quad(rings[j][i],rings[j][u],rings[j+1][u],rings[j+1][i],'#'+shade.getHexString());}
 }
 // A small split hem makes the free end visibly different from the circular intake.
 for(const i of [0,4]){const l=2*Math.PI*i/N+.22;const a=at(.776,l-.47,.072),b=at(.776,l+.47,.072),c=at(.908,l-.16,.051),e=at(.891,l+.16,.052);p.quad(a,b,e,c,'#a75f46');}
 return p.geom();}
const stations=sites();
export function HeadwindStandards({runtime}:{runtime:Runtime}){
 const kit=useMemo(()=>{const base=stick(),cloth=sock(0),r=sock(2.25),l=sock(-2.1);cloth.morphAttributes.position=[r.attributes.position.clone(),l.attributes.position.clone()];r.dispose();l.dispose();
  cloth.computeBoundingBox();const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});return {base,cloth,mat}},[]);
 useEffect(()=>()=>{kit.base.dispose();kit.cloth.dispose();kit.mat.dispose()},[kit]);
 const gp=useRef<T.Group>(null),cloth=useRef<(T.Mesh|null)[]>([]);const local=useMemo(()=>stations?.points.map(p=>surfaceAt(isl,p)==='wind'?{x:FIELD.wind.vx,z:FIELD.wind.vz}:{x:0,z:0})??[],[]);
 useFrame(()=>{if(!gp.current||!stations)return;const s=runtime.state,h=s.hero,dx=h.x-stations.c.x,dz=h.z-stations.c.z;
  // The cue belongs to this one bend. Outside the local path no track, draw or other prompt is added.
  gp.current.visible=s.journey?.island===isl&&s.journey.region==='land'&&dx*dx+dz*dz<31.36;
  if(!gp.current.visible)return;
  for(let i=0;i<local.length;i++){const v=local[i],m=cloth.current[i];if(!m)continue;const strength=Math.hypot(v.x,v.z),forced=strength>.001,t=s.elapsed;
   // In still air the same canvas hangs below its swivel. Its free end lifts only over a real wind surface.
   const yaw=forced?Math.atan2(v.x,v.z):-.42;const pitch=forced?.077+.028*Math.sin(t*4.1):1.41+.018*Math.sin(t*1.24);
   m.rotation.set(pitch,yaw+(forced?.024:.012)*Math.sin(t*(forced?4.5:1.34)),.035*Math.sin(t*(forced?3.9:.95)),'YXZ');
   m.scale.set(1,forced?1:.71,forced?1:.87);const u=m.morphTargetInfluences;if(u){u[0]=(forced?.48:.17)*(.5+.5*Math.sin(t*(forced?5.5:1.4)));u[1]=(forced?.34:.10)*(.5+.5*Math.cos(t*(forced?5.5:1.4)));}
  }
 });
 if(!stations)return null;
 return <group ref={gp} name="headwind/standards" visible={false} dispose={null}>{stations.points.map((p:WorldPoint,i)=><group key={i} position={[p.x,groundHeight(isl,p),p.z]}>
   <mesh name={'windvane/post-'+i} geometry={kit.base} material={kit.mat} castShadow receiveShadow/>
   <mesh name={'windvane/sock-'+i} ref={v=>{cloth.current[i]=v}} position={[.178,1.054,.012]} args={[kit.cloth,kit.mat]} castShadow userData={{tipLocal:[0,-.03,.9]}}/>
 </group>)}</group>;
}
