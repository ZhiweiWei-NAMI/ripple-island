import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {MOON_SPLASH_LIFE,readMoonWade} from '../game/moon-wade.ts';

const bits=[
 [.15,.39,.036,'#e7fbec'],[-.16,.45,.030,'#b8ebe2'],
 [.29,.28,.039,'#f3fff3'],[-.28,.31,.043,'#e4fbf0'],
 [.35,.18,.035,'#8ed8d6'],[-.30,.24,.037,'#a0e2dc'],
 [.08,.54,.028,'#f2fcf2'],
] as const;

export function moonWadeSplash(){
 const geometry=new T.IcosahedronGeometry(1,0),material=new T.MeshBasicMaterial({color:'#fff',toneMapped:false});
 const mesh=new T.InstancedMesh(geometry,material,3*bits.length),v=new T.Object3D();
 mesh.name='moon.shallows.foot-splash';mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;mesh.visible=false;mesh.count=0;
 const colors=bits.map(b=>new T.Color(b[3]));
 function present(s:GameState,calm=false){
  let count=0;
  for(const p of readMoonWade(s)){
   const age=s.tick-p.tick,t=age/(calm?16:MOON_SPLASH_LIFE);
   if(t<0||t>=1)continue;
   for(let i=0;i<(calm?3:bits.length);i++){
    const [side,peak,scale]=bits[i],slip=side*p.side*(.13+.87*t),wake=.20*t,arc=4*t*(1-t);
    v.position.set(p.x+p.vz*slip-p.vx*wake,p.y+arc*peak*(calm?.52:1),p.z-p.vx*slip-p.vz*wake);
    v.rotation.set(t*1.4+side,-side*3+i,-side*p.side);
    const size=scale*(1-.84*Math.max(0,(t-.57)/.43));
    v.scale.set(size,size*(calm?1.06:1.55),size);v.updateMatrix();
    mesh.setMatrixAt(count,v.matrix);mesh.setColorAt(count++,colors[i]);
   }
  }
  mesh.count=count;mesh.visible=count>0;if(count){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
 }
 return {mesh,present,dispose(){mesh.dispose();geometry.dispose();material.dispose();}};
}
