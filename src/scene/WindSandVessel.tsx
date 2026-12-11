import {useEffect,useMemo,useRef} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {SAND_RACK} from '../islands/world-data/wind-sand-rack';
import {Paper,beam,box,drum,type Vec} from './paperGeometry';
import {SpecialtyRimGlow} from './SpecialtyRimGlow';

const N=10, angle=.17;
const at=(r:number,h:number,i:number):Vec=>[r*Math.cos(angle+i*2*Math.PI/N),h,r*.91*Math.sin(angle+i*2*Math.PI/N)];
function hoop(p:Paper,h:number,r:number,thick:number,c:string){
  for(let i=0;i<N;i++)beam(p,at(r,h,i),at(r,h,i+1),thick,thick,c,c,4);
}
// A short warm reflection falls on the inner boards and fades within their
// wooden lips. It belongs to the lit sand and disappears with the jar; no
// billboard, point light, scene exposure change or glow on nearby objects.
function sandLight(){
 const points:number[]=[],rgba:number[]=[],amber=new T.Color('#ffd26c');
 const add=(r:number,h:number,i:number,alpha:number)=>{const a=i*2*Math.PI/16+.075;
   points.push(Math.cos(a)*r,h,Math.sin(a)*r*.66);rgba.push(amber.r,amber.g,amber.b,alpha);};
 for(let i=0;i<16;i++)for(const [r,alpha,s,b] of [[.12,.35,.25,.56],[.25,.56,.435,0]]){
   const h=.282;add(r,h,i,alpha);add(s,h,i,b);add(s,h,i+1,b);
   add(r,h,i,alpha);add(s,h,i+1,b);add(r,h,i+1,alpha);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));g.computeBoundingSphere();return g;
}
function parts(){
  const rack=new Paper(),wall=new Paper(),trim=new Paper(),sand=new Paper(),grain=new Paper();
  // A carpenter's low tray: open gap under four feet, three boards with actual
  // air seams, finger-cut rims, dark pin pegs and the circular vessel seat.
  for(const x of [-.402,.402])for(const z of [-.233,.233])
    box(rack,x,.003,z,.113,.228,.11,'#805739','#af8a59');
  for(const z of [-.23,.23])box(rack,0,.102,z,.91,.075,.085,'#885d3b','#aa7a48');
  const boards=['#d3a56c','#dfb980','#d4aa73'];
  for(let i=0;i<3;i++)box(rack,0,.198,(i-1)*.198,.975,.079,.189,'#9c7049',boards[i]);
  for(const z of [-.304,.304])box(rack,0,.258,z,1.005,.114,.054,'#9f6b43','#e3b67e');
  for(const x of [-.482,.482]){
    box(rack,x,.258,0,.05,.114,.59,'#955f3b','#ddb27a');
    // End grips are carved above the narrower side rims. No floor under the gap.
    for(const z of [-.15,.15])box(rack,x,.368,z,.05,.095,.067,'#a4754f','#e1b682');
    box(rack,x,.457,0,.056,.046,.362,'#9e744e','#edc38c');
    for(const z of [-.265,.265])drum(rack,x,z,[.371,.379],[.019,.014],[['#774f37']],6);
  }
  // Printed wear from the glass, laid onto the boards. The centre remains bare
  // wood, not a disk that could be mistaken for a second collectible.
  for(let i=0;i<N;i++)beam(rack,at(.193,.279,i),at(.193,.279,i+1),.007,.007,'#b99260','#b99260',4);
  // Short, darker grain cuts survive the empty state. Keep the central seat clear.
  for(const [x,z,w] of [[-.34,.202,.11],[.10,.205,.16],[.23,-.175,.09]]){
    rack.quad([x,.279,z],[x+w*.57,.279,z+.010],[x+w,.279,z+.004],[x+w*.53,.279,z-.002],'#ad8152');
  }
  const profile=[[.281,.19],[.303,.246],[.356,.292],[.447,.316],[.778,.316],[.866,.279],[.937,.179],[1.016,.138],[1.054,.155]];
  const faces=['#82cbc2','#70bab7','#aaddcf','#6baaa8','#83c9bc','#b8e1ce','#80bdb7','#9ad2be','#69a9a6','#bcdfcd'];
  for(let j=1;j<profile.length;j++)for(let i=0;i<N;i++){
    const [a,r]=profile[j-1],[b,s]=profile[j];
    wall.quad(at(r,a,i),at(s,b,i),at(s,b,i+1),at(r,a,i+1),faces[i]);
  }
  // Two solid teal rings, a narrow neck and real cut-paper reflections make
  // the glass silhouette survive against the bright island in either approach.
  hoop(trim,.307,.247,.015,'#558f88');hoop(trim,1.011,.141,.015,'#5a9891');
  hoop(trim,1.052,.158,.018,'#a7d5c8');
  for(const i of [0,3,6,8]){
    const c=i%2?'#dbefdb':'#68a8a1';
    beam(trim,at(.318,.467,i),at(.318,.762,i),.010,.013,c,c,4);
    beam(trim,at(.318,.766,i),at(.281,.858,i),.012,.007,c,c,4);
  }
  drum(trim,0,0,[1.043,1.075,1.132,1.157],[.128,.145,.149,.132],
    [['#a47550','#916246'],['#c29661','#b78958'],['#e3bc84']],9,angle);
  hoop(trim,1.077,.144,.013,'#9a6450');
  // A pair of irregular heaped ridges, not an orange opaque glass/plinth.
  const ember=['#ce833a','#de9945','#e49b44','#cf8541','#d79545'];
  const glint=['#ffc65d','#ffdb79','#f5b54a','#ffe598','#ffd373'];
  for(let i=0;i<N;i++){
    const point=(k:number)=>at(.273,.434+.054*Math.sin(2.45+k*.66),k);
    sand.quad(at(.236,.311,i+1),at(.236,.311,i),point(i),point(i+1),ember[i%5]);
    sand.tri(point(i),[-.059,.562,.006],point(i+1),glint[i%5]);
  }
  // A little hopper hangs INSIDE the capped jar. Its outlet feeds the pile;
  // the dark rim leaves negative glass space around a steady warm sandfall.
  drum(trim,0,0,[.823,.877,.912],[.030,.137,.164],[['#b2804b','#a37447'],['#d6a369']],N,angle);
  hoop(trim,.911,.164,.009,'#e2bb7b');
  beam(sand,[.001,.824,0],[-.045,.547,0],.013,.011,'#ffe5a0','#f0a846',5);
  for(let i=0;i<4;i++){
    const a=.22+i*1.74,y=.802-i*.065,r=.016+(i%2)*.005,x=-.005-.009*i+.031*Math.cos(a),z=.025*Math.sin(a);
    grain.tri([x-r,y,z],[x,y+r*1.65,z],[x+r,y,z+.012],'#ffedaa');
    grain.tri([x-r,y,z],[x+r,y,z+.012],[x,y-r*1.5,z],'#f8b64e');
  }
  // Raise the working shelf on its original feet: the near-site E caption
  // stays below the sand, while the outlines of the four load-bearing feet
  // and the underside still meet the same ground after the jar is collected.
  for(let i=1;i<rack.p.length;i+=3)rack.p[i]+=SAND_RACK.lift*Math.min(1,Math.max(0,(rack.p[i]-.003)/.195));
  const out={rack:rack.geom(),glass:wall.geom(),edge:trim.geom(),sand:sand.geom(),grain:grain.geom(),glow:sandLight()};
  for(const g of [out.glass,out.edge,out.sand,out.grain,out.glow])g.translate(0,SAND_RACK.lift,0);
  Object.values(out).forEach(g=>g.computeBoundingBox());return out;
}

export function WindSandVessel({runtime,x,y,z,wood,light}:{runtime:Runtime;x:number;y:number;z:number;wood:T.Material;light:T.Material}){
  const geo=useMemo(parts,[]), glass=useMemo(()=>new T.MeshLambertMaterial({vertexColors:true,side:T.FrontSide,transparent:true,opacity:.30,depthWrite:false}),[]);
  const glow=useMemo(()=>new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,toneMapped:false}),[]);
  const reduced=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
  const jar=useRef<T.Group>(null),fall=useRef<T.Mesh>(null);
  useEffect(()=>()=>{Object.values(geo).forEach(g=>g.dispose());glass.dispose();glow.dispose()},[geo,glass,glow]);
  const fresh=()=>!runtime.state.journey?.gathered.includes('wind-lantern');
  useFrame(()=>{
    if(!jar.current||!fall.current)return;
    jar.current.visible=fresh();
    if(jar.current.visible){
      const p=reduced?.matches?0:(runtime.state.elapsed*1.48)%1;
      fall.current.position.set(-p*.012,-p*.061,0);
    }
  },-3);
  return <group name="wind-sand.workshop-rack" position={[x+SAND_RACK.x,y,z+SAND_RACK.z]} rotation={[0,SAND_RACK.yaw,0]} dispose={null}>
    <mesh name="wind-sand.empty-cedar-tray" geometry={geo.rack} material={wood} receiveShadow/>
    <group ref={jar} name="wind-sand.jar" visible={fresh()}>
      <mesh name="wind-sand.reflected-amber" geometry={geo.glow} material={glow} renderOrder={1}/>
      <mesh name="wind-sand.moulded-glass" geometry={geo.glass} material={glass} renderOrder={2}/>
      <mesh name="wind-sand.cork-and-glints" geometry={geo.edge} material={wood}/>
      <mesh name="wind-sand.luminous-bed-and-stream" geometry={geo.sand} material={light}/>
      <mesh ref={fall} name="wind-sand.falling-grains" geometry={geo.grain} material={light}/>
      <SpecialtyRimGlow id="wind-lantern" runtime={runtime} position={[0,SAND_RACK.lift,0]}/>
    </group>
  </group>;
}
