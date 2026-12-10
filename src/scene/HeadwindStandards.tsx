import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import {FIELD,type Runtime} from '../game/contract';
import {ARCHIPELAGO,groundHeight,surfaceAt,walkable,type WorldPoint} from '../islands/world';
import {Paper,beam,drum,type Vec} from './paperGeometry';

const isl='wind-lantern';
const world=ARCHIPELAGO[isl],incoming=world.routes.find(r=>r.id==='village--headwind')!,outgoing=world.routes.find(r=>r.id==='headwind--workshop')!;
const main=[...incoming.points,...outgoing.points.slice(1)];
const lengthOf=(a:WorldPoint,b:WorldPoint)=>Math.hypot(a.x-b.x,a.z-b.z);
const force=FIELD.wind, strength=Math.hypot(force.vx,force.vz);
const flow={x:strength?force.vx/strength:0,z:strength?force.vz/strength:0};
const advance=(p:WorldPoint,v:WorldPoint,d:number,side=0)=>({x:p.x+v.x*d-v.z*side,z:p.z+v.z*d+v.x*side});
function routePoint(d:number,side=0){for(let i=1;i<main.length;i++){
 const a=main[i-1],b=main[i],len=lengthOf(a,b);
 if(d<=len||i===main.length-1)return advance(a,{x:(b.x-a.x)/len,z:(b.z-a.z)/len},Math.min(d,len),side);
 d-=len;
}return main[0];}
// Use the playable dry road through the named corridor, including the leg to the workshop.
// Place the second sock halfway along its actual contiguous wind span, not one step beyond the seam.
function sites(){
 const len=main.slice(1).reduce((a,p,i)=>a+lengthOf(main[i],p),0),wind=(d:number)=>surfaceAt(isl,routePoint(d))==='wind';
 const edge=(a:number,b:number,value:boolean)=>{for(let i=0;i<18;i++){const m=(a+b)/2;if(wind(m)===value)b=m;else a=m;}return b;};
 let entry=-1,exit=-1,last=wind(0);for(let d=.10;d<len+.10;d+=.10){const next=wind(d);if(next!==last){const at=edge(d-.10,d,next);
   if(next&&entry<0)entry=at;else if(!next&&entry>=0){exit=at;break;}last=next;}}
 if(entry<0||exit<=entry)return null;
 const dry=routePoint(entry-.64,-.80);
 // Right shoulder at the centre. Clear of the route, rest bench, resource and mill.
 const centre=routePoint((entry+exit)*.5),wet={x:centre.x+.55,z:centre.z+1.31};
 if(!walkable(isl,dry,.18)||surfaceAt(isl,dry)==='wind'||!walkable(isl,wet,.18)||surfaceAt(isl,wet)!=='wind')return null;
 return {dry,wet,entry,exit,points:[dry,wet]};
}
const stations=sites();
type Slip={start:WorldPoint;len:number;drift:number;seed:number;wide:number};
// Find a *contiguous* patch that can contain the complete moving footprint, both edges included.
// Never continue across a re-entrant shoreline or into a neighbouring still-air room.
function slips():Slip[]{if(!stations||!strength)return [];const out:Slip[]=[];
 for(let j=0,d=stations.entry+.21;d<stations.exit;d+=.87,j++){
  if(j>3&&j%3===1)continue; // A few readable gusts, not a grid of rain marks.
  // Keep the first streak beyond the drooping mouth in the player's approach view.
  const p=routePoint(d+(j===0?.77:0),j%2===0?-.51:.52),free=(u:number)=>[-.22,0,.22].every(k=>{
   const q=advance(p,flow,u,k);return surfaceAt(isl,q)==='wind'&&walkable(isl,q,.18);
  });
  if(!free(0))continue;let lo=0,hi=0;
  while(j!==0&&lo>-.64&&free(lo-.06))lo-=.06;while(hi<.85&&free(hi+.06))hi+=.06;
  const room=hi-lo;if(room<.53)continue;
  const len=Math.min(.72+(j%3)*.10,room*.64);
  out.push({start:advance(p,flow,lo),len,drift:room-len,seed:(j*.61803399+.18)%1,wide:(j<4?1.17:1.0)+(j%3)*.07});
 }
 return out;
}
const tracks=slips();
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
// A ground-hugging pair of paper-brush strokes: long fine tails, a full shoulder and a short
// nose pointing downwind. They do not flash, glow, outline the shore or use the quest diamonds.
function slipPaper(){
 const p=new Paper();
 const stroke=(x:number,z:number,len:number,w:number,col:string,y:number)=>{
  const u=[0,.27,.62,.82,.94,1],width=[0,.27,.76,1,.61,0];
  const at=(i:number,side:number):Vec=>[x+.085*Math.sin(Math.PI*u[i])+side*w*width[i],y,z+len*u[i]];
  for(let i=1;i<u.length;i++)p.quad(at(i-1,-1),at(i-1,1),at(i,1),at(i,-1),col);
 };
 stroke(.018,0,1,.058,'#59877e',0);
 stroke(0,.012,.986,.045,'#fffef4',.005);
 stroke(-.105,.19,.54,.025,'#fffdf4',.004);return p.geom();
}
export function HeadwindStandards({runtime}:{runtime:Runtime}){
 const kit=useMemo(()=>{const base=stick(),cloth=sock(0),r=sock(2.25),l=sock(-2.1);cloth.morphAttributes.position=[r.attributes.position.clone(),l.attributes.position.clone()];r.dispose();l.dispose();
  cloth.computeBoundingBox();const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),ink=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});
  return {base,cloth,mat,slip:slipPaper(),ink,dummy:new T.Object3D(),motion:typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null};
 },[]);
 useEffect(()=>()=>{kit.base.dispose();kit.cloth.dispose();kit.mat.dispose();kit.slip.dispose();kit.ink.dispose()},[kit]);
 const gp=useRef<T.Group>(null),cloth=useRef<(T.Mesh|null)[]>([]),wind=useRef<T.InstancedMesh>(null);
 useFrame(()=>{if(!gp.current||!stations)return;const s=runtime.state,h=s.hero;
  gp.current.visible=s.journey?.island===isl&&s.journey.region==='land'&&s.mode==='approach';
  if(!gp.current.visible)return;
  const still=kit.motion?.matches===true,clock=s.elapsed;
  for(let i=0;i<2;i++){const p=stations.points[i],m=cloth.current[i];if(!m||!m.parent)continue;
   m.parent.visible=lengthOf(h,p)<9.2;if(!m.parent.visible)continue;
   const forced=i===1&&strength>.001,t=still?0:clock;
   const yaw=forced?Math.atan2(flow.x,flow.z):-.42;const pitch=forced?.077+.028*Math.sin(t*4.1):1.41+.018*Math.sin(t*1.24);
   m.rotation.set(pitch,yaw+(forced?.024:.012)*Math.sin(t*(forced?4.5:1.34)),.035*Math.sin(t*(forced?3.9:.95)),'YXZ');
   m.scale.set(1,forced?1:.71,forced?1:.87);const u=m.morphTargetInfluences;if(u){u[0]=(forced?.48:.17)*(.5+.5*Math.sin(t*(forced?5.5:1.4)));u[1]=(forced?.34:.10)*(.5+.5*Math.cos(t*(forced?5.5:1.4)));}
  }
  const mesh=wind.current;if(!mesh)return;let n=0;const ob=kit.dummy;
  for(const k of tracks){
   if(lengthOf(h,k.start)>8.7)continue;
   const f=still?k.seed:(clock*strength/k.drift+k.seed)%1;
   // Narrow rather than shorten on a loop reset: centre, tail and nose all travel with the real push.
   const e=still?.90:Math.min(1,f*17,(1-f)*17);if(e<.035)continue;
   const tail=k.drift*f;
   const x=k.start.x+flow.x*tail,z=k.start.z+flow.z*tail;
   ob.position.set(x,groundHeight(isl,{x,z})+.036,z);ob.rotation.set(0,Math.atan2(flow.x,flow.z),0);ob.scale.set(k.wide*e,1,k.len);ob.updateMatrix();mesh.setMatrixAt(n++,ob.matrix);
  }
  mesh.count=n;mesh.visible=n>0;if(n)mesh.instanceMatrix.needsUpdate=true;
 });
 if(!stations)return null;
 return <group ref={gp} name="headwind/standards" visible={false} dispose={null}>{stations.points.map((p:WorldPoint,i)=><group key={i} position={[p.x,groundHeight(isl,p),p.z]}>
   <mesh name={'windvane/post-'+i} geometry={kit.base} material={kit.mat} castShadow receiveShadow/>
   <mesh name={'windvane/sock-'+i} ref={v=>{cloth.current[i]=v}} position={[.178,1.054,.012]} args={[kit.cloth,kit.mat]} castShadow userData={{tipLocal:[0,-.03,.9]}}/>
 </group>)}{tracks.length>0&&<instancedMesh ref={wind} name="headwind/white-air-strokes" args={[kit.slip,kit.ink,tracks.length]} visible={false} frustumCulled={false} renderOrder={-1}/>}</group>;
}
