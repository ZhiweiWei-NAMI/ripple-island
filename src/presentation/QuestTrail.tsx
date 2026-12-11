import {useFrame} from '@react-three/fiber';
import {useEffect,useMemo,useRef} from 'react';
import {Color,Object3D,type Group,type InstancedMesh,type Mesh,type MeshBasicMaterial} from 'three';
import {groundHeight,OCEAN_Y,dist,roomInfo,type WorldPoint as P} from '../islands/world';
import {mouthWash} from '../islands/world-data/bell-threshold';
import {surfaceHeight} from '../game/physics';
import type {Runtime} from '../game/contract';
import {chartPath,spaceFor,prepareGuide,guideBeads,type GuideLine,type PlanSpace} from './quest-path';
import {HALO_RADIUS,haloApproach,haloFloor,haloSite} from './quest-halo';
import {readTrail} from './trail-link';
import {makeGatherInk} from './quest-convergence';
const N=18;
type GuideCache={key:string; line:GuideLine|null; env:PlanSpace|null; last:P; tick:number; checked:P|null; points:P[]};
export function QuestTrail({runtime}:{runtime:Runtime}){
 const dark=useRef<InstancedMesh>(null),lit=useRef<InstancedMesh>(null),dummy=useRef(new Object3D());
 const cache=useRef<GuideCache>({key:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[]});
 const halo=useRef<Group>(null),ink=useRef<MeshBasicMaterial>(null);
 const gather=useMemo(makeGatherInk,[]),gatherMesh=useRef<Mesh>(null);
 useEffect(()=>()=>gather.geometry.dispose(),[gather]);
 const shade=useMemo(()=>({purple:false,tint:new Color()}),[]);
 const calm=useMemo(()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null,[]);
 const proof=useRef<{key:string;x:number;z:number;y:number|null;tail:P|null;site:P|null;chain:readonly P[]}>({key:'',x:Infinity,z:Infinity,y:null,tail:null,site:null,chain:[]});
 useFrame(()=>{const s=runtime.state,j=s.journey,req=readTrail(s),g=req?.goal,base=dark.current,glow=lit.current;if(!base||!glow)return;
 const clearHalo=()=>{if(halo.current)halo.current.visible=false;if(gatherMesh.current)gatherMesh.current.visible=false;proof.current.key='';proof.current.tail=null;proof.current.site=null;};
 const hide=()=>{base.visible=glow.visible=false;clearHalo();};if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){hide();return;}
 const c=cache.current,p=s.hero,step=j.region==='sea'?1.20:.69;
 const key=[s.epoch,j.region,j.island,j.flags.length,j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
 const showHalo=(pts:readonly P[])=>{
  const ring=halo.current,q=proof.current,site=haloSite(j.island,g);
  if(!ring||!site||j.gliding||!c.env?.lead){clearHalo();return;}
  const changed=q.key!==key||q.site!==site;
  if(changed||q.x!==p.x||q.z!==p.z||q.chain!==pts){
   if(changed){q.tail=null;q.y=haloFloor(j.island,site,j.flags);}
   q.key=key;q.site=site;q.x=p.x;q.z=p.z;q.chain=pts;
   q.tail=q.y===null?null:haloApproach(p,site,pts,q.tail,c.env.lead);
   // Do not put the ring at a height inconsistent with the actual nearby stance
   // (e.g. a supported stair/bridge landing over the island terrain surface).
   if(q.tail&&dist(p,site)<.37&&Math.abs(p.y-groundHeight(j.island,p))>.12)q.tail=null;
   if(q.y!==null&&changed){
    ring.position.set(site.x,q.y,site.z);
    for(const child of ring.children){
     const mesh=child as Mesh,geo=mesh.geometry,positions=geo.getAttribute('position');
     for(let i=0;i<positions.count;i++)
      positions.setZ(i,groundHeight(j.island,{x:site.x+positions.getX(i),z:site.z-positions.getY(i)})+.022-q.y);
     positions.needsUpdate=true;geo.computeBoundingSphere();
    }
   }
  }
  ring.visible=!!q.tail;
  if(gatherMesh.current)gatherMesh.current.visible=!!q.tail&&gather.update(j.island,pts,q.tail,site,s.tick,!!calm?.matches);
  if(ring.visible&&ink.current)ink.current.opacity=calm?.matches ? .68 : .67+.06*Math.sin(s.elapsed*2.0);
 };
 if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z){base.visible=glow.visible=c.points.length>0;showHalo(c.points);return;}
 c.checked={x:p.x,z:p.z};
 let pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
  c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
  pts=c.env&&c.line?guideBeads(c.line,p,step,N,c.env):[];
 }
 showHalo(pts);
 if(!pts.length){base.visible=glow.visible=false;c.points=[];base.userData.waypoints=[];base.userData.task=g.id;return;}
 base.visible=glow.visible=true;
 // Tint only the light bead over the actual Purple interior floor. The footing and
 // certified target ring keep their ordinary materials. Clear all slots on exit,
 // including hidden ones that could be reused after a short route grows again.
 const purple=j.island==='purple-bell'&&j.region==='land',changed=purple!==shade.purple;
 if(changed&&!purple&&glow.instanceColor){glow.instanceColor.array.fill(1);glow.instanceColor.needsUpdate=true;}
 shade.purple=purple;
 // Skip matrix uploads only when all displayed points are precisely the checked ones.
 if(!changed&&base.userData.task===g.id&&pts.length===c.points.length&&pts.every((p,i)=>p.x===c.points[i].x&&p.z===c.points[i].z))return;
 c.points=pts;
 base.count=glow.count=pts.length;const ob=dummy.current;let tinted=false;for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  if(purple){
   const floor=roomInfo('purple-bell',t).dungeon?1:0,w=mouthWash(t.x,t.z);
   const scale=1-.24*(floor+(w.inside-floor)*w.weight);
   if(Math.abs((glow.instanceColor?.getX(i)??1)-scale)>1e-5){glow.setColorAt(i,shade.tint.setScalar(scale));tinted=true;}
  }
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }if(tinted&&glow.instanceColor)glow.instanceColor.needsUpdate=true;
 base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;base.userData.waypoints=pts;base.userData.task=g.id;
 });
 // Match the actual last lamp after its current instance colour has been published.
 useFrame(()=>{const mesh=gatherMesh.current,lamps=lit.current;if(!mesh?.visible||!lamps?.visible||!lamps.count)return;
  const value=lamps.instanceColor?.getX(lamps.count-1)??1,mat=mesh.material as MeshBasicMaterial;
  if(mat.color.r!==value)mat.color.setScalar(value);
 });
 return <group name="quest.ground-path"><instancedMesh ref={dark} name="quest.path.footing" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#22564d" toneMapped={false} depthWrite={false}/></instancedMesh><instancedMesh ref={lit} name="quest.path.lights" args={[undefined,undefined,N]} visible={false} frustumCulled={false}><octahedronGeometry args={[1,0]}/><meshBasicMaterial color="#fff3a1" toneMapped={false} depthWrite={false}/></instancedMesh><mesh ref={gatherMesh} name="quest.path.gather-in" geometry={gather.geometry} visible={false} frustumCulled={false}><meshBasicMaterial vertexColors transparent opacity={.92} toneMapped={false} depthWrite={false}/></mesh><group name="quest.path.target-halo" ref={halo} visible={false}>
  <mesh rotation={[-Math.PI*.5,0,0]}><ringGeometry args={[HALO_RADIUS*.70,HALO_RADIUS,32]}/><meshBasicMaterial color="#22564d" transparent opacity={.30} toneMapped={false} depthWrite={false}/></mesh>
  <mesh position={[0,.004,0]} rotation={[-Math.PI*.5,0,0]}><ringGeometry args={[HALO_RADIUS*.78,HALO_RADIUS*.94,32]}/><meshBasicMaterial ref={ink} color="#fff0a7" transparent opacity={.68} toneMapped={false} depthWrite={false}/></mesh>
 </group></group>;
}
