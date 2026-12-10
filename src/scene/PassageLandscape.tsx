import {useMemo,useRef,useEffect} from 'react';
import {useFrame} from '@react-three/fiber';
import * as T from 'three';
import type {Runtime} from '../game/contract';
import {ISLAND_IDS,type IslandId} from '../islands/contract';
import {ARCHIPELAGO,OCEAN_Y,dist,groundHeight} from '../islands/world';
import {berthActive,berthEdge,beaconFoot,quayLights,bearing,skylineYaw,wrap} from './passageOptics';
import {quayGeometry,horizonCoast} from './passageRelief';
import {cardinalPaper,tellVertex,tellFragment} from './passageWindRose';
import {skyVertex,skyFragment,coastVertex,coastFragment} from './passageSky';
function arrowShape(){
 const p:number[]=[],c:number[]=[],tri=(a:number[],b:number[],d:number[],ink:string)=>{const col=new T.Color(ink);for(const v of [a,b,d]){p.push(...v,0);c.push(col.r,col.g,col.b);}};
 // Two actual port/starboard colours on a cream-edged pilot token.
 // The pointed tab gives the bearing; the separate lamp pair stops a
 // touch-screen hint from looking like a mouse cursor.
 const disc=(x:number,y:number,r:number,col:string,n=10)=>{for(let i=0;i<n;i++){
   const A=(i+.5)*2*Math.PI/n,B=(i+1.5)*2*Math.PI/n;
   tri([x,y],[x+r*Math.cos(A),y+r*Math.sin(A)],[x+r*Math.cos(B),y+r*Math.sin(B)],col);}};
 tri([2,-8],[17,0],[2,8],'#304d51');tri([3,-5],[13,0],[3,5],'#f6e7be');
 disc(-3,0,10,'#294a50');disc(-3,0,8.5,'#eee4c1');
 disc(-3,-3.8,3.35,'#8c5448',8);disc(-3,-4.0,2.4,'#dc825e',8);
 disc(-3,3.8,3.35,'#437671',8);disc(-3,3.5,2.4,'#86c8ac',8);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(c,3));return g;
}
export function PassageLandscape({runtime,near}:{runtime:Runtime;near:readonly IslandId[]}){
 const group=useRef<T.Group>(null),privateMeshes=useRef<T.Mesh[]>([]),rings=useRef<T.Mesh[]>([]),ready=useRef(0),seen=useRef(false),yaw0=useRef(0);
 const g=useMemo(()=>({amount:{value:0},horizon:{value:.195},yaw:{value:0},time:{value:0},
   mainEye:{value:new T.Vector3()},towerXZ:{value:new T.Vector2(beaconFoot.x,beaconFoot.z)},towerBase:{value:groundHeight('lighthouse-center',beaconFoot)},observer:{value:new T.Vector2()},thumb:{value:0},pixels:{value:new T.Vector2()},aspect:{value:1},lit:{value:0}}),[]);
 const sky=useMemo(()=>new T.ShaderMaterial({uniforms:g,vertexShader:skyVertex,fragmentShader:skyFragment,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),[g]);
 const labels=useMemo(cardinalPaper,[]),plane=useMemo(()=>new T.PlaneGeometry(2,2),[]),directionInk=useMemo(()=>new T.ShaderMaterial({uniforms:{...g,glyph:{value:labels.tex}},vertexShader:tellVertex,fragmentShader:tellFragment,transparent:true,depthTest:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}),[g,labels]);
 const light=useMemo(()=>new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}),[]),
   ev=useMemo(()=>({at:{value:new T.Vector2()},dir:{value:new T.Vector2()},px:g.pixels,mainEye:g.mainEye}),[g]),
   ensign=useMemo(()=>new T.ShaderMaterial({uniforms:ev,vertexColors:true,side:T.DoubleSide,transparent:true,depthTest:false,depthWrite:false,forceSinglePass:true,
     vertexShader:`uniform vec2 at,dir,px;uniform vec3 mainEye;varying vec3 ink;void main(){ink=color;vec2 pos=at+dir*position.x+vec2(-dir.y,dir.x)*position.y;gl_Position=vec4(pos/px*vec2(2.,-2.)+vec2(-1.,1.),-.999,1.);if(distance(cameraPosition,mainEye)>.015)gl_Position=vec4(3.,3.,3.,1.);}`,
     fragmentShader:`varying vec3 ink;void main(){gl_FragColor=vec4(ink,1.);
      #include <colorspace_fragment>
     }`}),[ev]),pointer=useRef<T.Mesh>(null),skyMesh=useRef<T.Mesh>(null),arr=useMemo(arrowShape,[]),vec=useRef(new T.Vector3());
 useEffect(()=>()=>{for(const m of privateMeshes.current){m.removeFromParent();m.geometry.dispose();(m.material as T.Material).dispose();}for(const m of rings.current){m.removeFromParent();m.geometry.dispose();}privateMeshes.current=[];rings.current=[];ready.current=0;arr.dispose();sky.dispose();light.dispose();ensign.dispose();labels.geo.dispose();labels.tex.dispose();plane.dispose();directionInk.dispose();},[arr,sky,light,ensign,labels,plane,directionInk]);
 useFrame(({camera,size},dt)=>{
   const root=group.current,j=runtime.state.journey;if(!root||!skyMesh.current||!pointer.current)return;
   const on=!!j&&j.region==='sea'&&j.travel==='boat'&&!(camera.userData.towerLook>.001);
   if(!on&&!seen.current){root.visible=false;return;}
   const a=g.amount.value,goal=on?1:0;g.amount.value=Math.abs(goal-a)<.002?goal:a+(goal-a)*(1-Math.exp(-Math.min(dt,.10)*8));
   seen.current=on||g.amount.value>0;
   root.visible=seen.current;if(!root.visible)return;
   const w=size.width,h=size.height,phone=w<=1000&&w>h,st=runtime.state,b=j?.boat??st.hero;
   g.mainEye.value.copy(camera.position);g.time.value=st.elapsed;g.pixels.value.set(w,h);g.aspect.value=w/h;g.thumb.value=Number(phone);g.observer.value.set(b.x,b.z);
   g.horizon.value=phone?.178:.171;g.lit.value=j&&j.ending!=='unlit'?1:0;
   const desired=skylineYaw(b,b.yaw);if(!a)yaw0.current=desired;
   yaw0.current+=wrap(desired-yaw0.current)*(1-Math.exp(-Math.min(dt,.12)*6.4));g.yaw.value=yaw0.current;
   if(!rings.current.length)for(const id of ISLAND_IDS){const o=new T.Mesh(quayGeometry(id),light);o.name='berth-water-rings/'+id;root.add(o);rings.current.push(o);}
   // Only one small mesh is prepared per displayed sailing frame. No WebGL
   // patching of other materials, no far actors and no extra scene render.
   if(ready.current<ISLAND_IDS.length){const id=ISLAND_IDS[ready.current++],a=ARCHIPELAGO[id],mat=new T.ShaderMaterial({
      vertexShader:coastVertex,fragmentShader:coastFragment,uniforms:{...g,centre:{value:0},opacity:{value:1}},vertexColors:true,
      side:T.DoubleSide,transparent:true,depthTest:true,depthWrite:true,forceSinglePass:true});
     const m=new T.Mesh(horizonCoast(id),mat);m.name='passage-real-coast/'+id;m.frustumCulled=false;m.renderOrder=41;root.add(m);privateMeshes.current.push(m);}
   const proj=(x:number,y:number,z:number)=>{const p=vec.current.set(x,y,z).project(camera);return {x:(p.x+1)*.5*w,y:(1-p.y)*.5*h};};
   for(let i=0;i<privateMeshes.current.length;i++){
     const id=ISLAND_IDS[i],m=privateMeshes.current[i],u=(m.material as T.ShaderMaterial).uniforms,a=ARCHIPELAGO[id];
     u.centre.value=bearing(b,id==='lighthouse-center'?beaconFoot:a.center);
     const over=near.includes(id),tower=proj(beaconFoot.x,3.4,beaconFoot.z);
     const realTower=over&&tower.x>w*.26&&tower.x<w*.76&&tower.y>h*.35&&tower.y<h*.76;
     const show=id==='lighthouse-center'?!realTower:!over;
     u.opacity.value+=(Number(show)-u.opacity.value)*(1-Math.exp(-Math.min(dt,.10)*10));
     m.visible=u.opacity.value>.012&&Math.abs(wrap(u.centre.value-yaw0.current))<2.35;
   }
   pointer.current.visible=false;let nearest=Infinity;
   for(let i=0;i<rings.current.length;i++){const q=quayLights[i],o=rings.current[i];
     o.visible=!!j&&berthActive(q.id,b,on);if(!o.visible)continue;
     const d=dist(q.water,b);if(d>=nearest)continue;
     const feet=q.eyes.map(e=>proj(e.x,OCEAN_Y+.06,e.z));
     const mark=berthEdge(proj(b.x,OCEAN_Y+.06,b.z),feet,w,h,phone);
     if(mark){nearest=d;ev.at.value.set(mark.x,mark.y);ev.dir.value.set(mark.dx,mark.dy);pointer.current.visible=true;pointer.current.userData.harbour=q.id;}
   }
 },-3);
 return <group ref={group} name="sea-passage-optics" visible={false} dispose={null}>
  <mesh ref={skyMesh} name="ordinary-sea-horizon" renderOrder={40} material={sky} geometry={plane} frustumCulled={false}/>
  <mesh name="far-sky-cardinal-readings" geometry={labels.geo} material={directionInk} frustumCulled={false} renderOrder={42}/>
  <mesh ref={pointer} name="offscreen-berth-semaphore" geometry={arr} material={ensign} frustumCulled={false} renderOrder={48} visible={false}/>
 </group>;
}
