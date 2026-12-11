import {restoredPurpleCoast} from './purple-bridge-ready';
import {moonSluiceRattle} from '../game/moon-sluice-reject';
import {moonDrain,moonHandle,moonLeaf,moonSluiceProgress} from '../game/moon-sluice';
import {FoldStallWindow} from './FoldStallWindow';
import {MapleSugarCoat} from "./MapleSugarCoat";
import {MapleSteamSpringView} from "./MapleSteamSpringView";
import {vaneAge,easeVane,VANE_CANOPY_ROLL} from '../game/wind-vane';
import {WindStairAndArm} from './WindStairAndArm';
import {MAPLE_WICK} from "../game/maple-fuse";
import {pilotHull} from './skiffBody.ts';
import {BellThreshold} from './BellThreshold';
import {VillageGust} from './VillageGust';
import {prepareLookoutWater} from './lookoutWater';
import {PassageLandscape} from './PassageLandscape';
import {LookoutCoasts} from './DistantLookoutIslands';
import {redSailAge,redSailPose} from './beaconFleet';
import {warmPaneCount,seaLensReceiver} from './beaconOptics';
import {BeaconProjector} from './BeaconProjector';
import {LighthouseBerthGrille} from './LighthouseBerthGrille';
import {openDay} from './daylight-palette';
import {ECHO_CAVE_LIGHTING,OUTDOOR_EDGE_POWER,echoCaveWallGlowIntensity,echoCaveWeight,sampleEchoCaveAtmosphere,stepEchoCaveMix} from './echoCaveAtmosphere';
import {createLocalWaterSprites} from './localWaterSprites';
import {createLiveWash,wetReceivers} from './liveWash';
import {MossCoveClasp} from './MossCoveClasp';
import {PurpleSoundCrystal} from './PurpleSoundCrystal';
import {WindSandVessel} from './WindSandVessel';
import {PostcardBottle} from './PostcardBottle';
import {MooringLine} from "./MooringLine";
import {chimeBody} from '../islands/world-data/chime-layout';
import {PurpleChimeInstallation as PurpleChimes} from './PurpleChimeImpact';
import {WindVaneRay} from './WindVaneRay';
import {MapleVineThreshold} from './MapleVineThreshold';
import {PurpleCoffer} from './PurpleCoffer';
import {MapleParcel} from './MapleParcel';
import {moonTideFloatY,moonTideWaterLift,moonTideWetFraction,tideGauge} from './tideGauge';
import {MoonTideBridge} from './MoonTideBridge';
import {MoonWadeSplash} from './MoonWadeSplash';
import {thermalLift} from './thermalLift';
import {GlideShadow} from './GlideShadow';
import {HelmSail} from './HelmSail';
import {skiffCatch,skiffCatchSail} from './skiffCatch';
import {LaunchWind,FirstWindHoop} from './CliffWind';
import {cliffCourse,cliffHeldUnfold} from './cliffCourse';
import {flagsMesh,breezeMaterial} from './windCloth';
import {foldWallRoot,PURPLE_FOLD_WALL} from '../islands/world-data/purple-fold-wall';
import {activeFoldGuide} from './fold-wall-guide';
import {useEffect,useMemo,useRef,useState} from 'react';import {useThree,useFrame,flushSync} from '@react-three/fiber';import * as T from 'three';
import {ISLAND_IDS,type IslandId} from '../islands/contract';import {ARCHIPELAGO,islandAt,towerAnchor,SEA_BOUNDS as B,SEA_REEFS,GLIDE_RINGS,PURPLE_SHORTCUT,OCEAN_Y,groundHeight,signedLand,surfaceAt,dist,type WorldSite} from '../islands/world';import {SEA_RLE,SEA_R8_W,SEA_R8_H} from '../islands/world-data/sea-depth';
import type {Runtime,SceneProps} from '../game/contract';import {outer,type Journey} from '../game/campaign-types';
import {buildIsle,type IslandMesh} from './campaignLand';import {Paper,beam,box,drum,arc,ellipse,type Vec}from'./paperGeometry';import {skiff,crag,lantern}from'./coastLand';
import {paperMaps,waterMat,simplifyWater,mistMat}from'./coastMaterials';
type Tier='high'|'low';type Lit=T.MeshStandardMaterial|T.MeshLambertMaterial;
const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
function terrainWeather(mat:Lit,high:boolean,clock:{value:number},wave=false){mat.onBeforeCompile=s=>{s.uniforms.chartTime=clock;s.vertexShader='uniform float chartTime; varying vec3 chartW;\n'+s.vertexShader;s.vertexShader=s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nchartW=(modelMatrix*vec4(position,1.)).xyz;'+(wave?'\ntransformed.x+=.019*sin(position.x*3.1+position.y*3.+chartTime*2.1);':''));if(high){s.fragmentShader='varying vec3 chartW;\n'+s.fragmentShader;s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n diffuseColor.rgb*=.973+.038*sin(chartW.x*2.71+chartW.z*.84)*sin(chartW.z*1.11-chartW.x*.21);');}};mat.customProgramCacheKey=()=> 'chart-paper'+high+wave;}
function localMat(t:Tier,m:ReturnType<typeof paperMaps>,clock:{value:number},wave=false){let q:Lit=t==='high'?new T.MeshStandardMaterial({vertexColors:true,roughness:.92,normalMap:m.normal,normalScale:new T.Vector2(.16,.16),roughnessMap:m.rough,side:T.DoubleSide}):new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});terrainWeather(q,t==='high',clock,wave);return q;}
function materialPool(t:Tier,clock:{value:number}){let maps=paperMaps(),base=localMat(t,maps,clock),leaf=localMat(t,maps,clock,true),caveWall=localMat(t,maps,clock),amber=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});caveWall.emissive.set(ECHO_CAVE_LIGHTING.wallEmissive);caveWall.emissiveIntensity=0;return {maps,base,leaf,caveWall,amber,dispose(){maps.normal.dispose();maps.rough.dispose();base.dispose();leaf.dispose();caveWall.dispose();amber.dispose()}};}
const disposeIsland=(m:IslandMesh)=>{m.solid.dispose();m.foldStall?.dispose();m.caveWalls?.dispose();m.plants.dispose();m.wet.dispose();m.emit.dispose()};
function proceduralProps(){let b=new Paper(),c=new Paper(),ch=new Paper(),fog=new Paper(),mill=new Paper(),rotor=new Paper(),helm=new Paper(),sail=new Paper(),ring=new Paper(),lamp=new Paper(),post=new Paper();
 pilotHull(b); // Forward is +Z. Helm rosette fits ±.19m / +.83m hand positions.
 beam(helm,[0,.055,.24],[0,.71,.26],.060,.045,'#81654e');const pts:Vec[]=[];for(let i=0;i<=12;i++){let a=i*6.283/12;pts.push([Math.cos(a)*.20,.83+Math.sin(a)*.15,.24]);}for(let i=1;i<pts.length;i++)beam(helm,pts[i-1],pts[i],.023,.023,'#a68b65','#6f5a43',4);
 let wing:Vec[]=[[-1.02,1.54,-.50],[-.77,1.85,.13],[-.42,1.98,.43],[0,2.03,.53],[.48,1.97,.42],[.79,1.84,.12],[1.02,1.54,-.50],[.50,1.64,-.43],[0,1.73,-.53],[-.50,1.64,-.43]];let mid:Vec=[0,1.88,-.05];for(let i=0;i<wing.length;i++)sail.tri(wing[i],wing[(i+1)%wing.length],mid,['#9daf83','#e0c69a','#b99eae','#c88967','#d1b87c'][i%5]);for(let s of [-1,1]){for(let v of [wing[s<0?0:6],wing[s<0?2:4]])beam(sail,[s*.29,1.19,.10],v,.012,.008,'#bbad91','#786f5e',4);beam(sail,[s*.29,1.19,.10],[s*.82,1.72,-.07],.016,.014,'#9b8a6d','#83755c',4);}
 crag(c,0,0,0,.18,.13,.32,28,['#a0d3c7','#71aba9','#92c2ac'],'#e1d8aa');crag(c,.16,0,.03,.085,.08,.17,14,['#99b6a0','#87aa98'],'#d2ceac');
 box(ch,0,.22,0,.55,.10,.36,'#a38b68','#c4a77b');box(ch,0,.21,.188,.066,.093,.023,'#9a794c','#b79c68');drum(post,0,0,[0,.08,.63,.69],[.17,.14,.063,.12],[['#b7a78b'],['#897661'],['#b5a17d']],6);
 for(let i=0;i<4;i++){let th=i*1.5708,c=Math.cos(th),s=Math.sin(th);let p=(u:number,v:number,z:number):Vec=>[u*c-v*s,u*s+v*c,z];beam(rotor,p(.022,0,0),p(.70,0,.013),.029,.023,'#8b7960');rotor.quad(p(.18,.018,0),p(.68,.028,0),p(.70,.21,-.06),p(.26,.143,-.11),i%2?'#d3bc8f':'#dfd2a9');}
 for(let j=0;j<3;j++)arc(ring,0,.08+j*.13,0,.58+.14*j,.47+.13*j,-2.32+j*.76,-.83+j*.76,.029,j%2?'#e0cd8f':'#b9d0c0',10);
 lantern(lamp,post,0,0,0,.73);return{boat:b.geom(),helm:helm.geom(),glide:skiffCatchSail(sail.geom()),resource:c.geom(),lid:ch.geom(),rotor:rotor.geom(),ring:ring.geom(),wick:post.geom()};
}
function Rotor({p,rate,geometry,mat,time}:{p:Vec;rate:number;geometry:T.BufferGeometry;mat:T.Material;time:{value:number}}){const ref=useRef<T.Mesh>(null);useFrame(()=>{if(ref.current)ref.current.rotation.z=time.value*rate});return <mesh ref={ref} position={p} geometry={geometry} material={mat}/>;}
function InstanceFlags({runtime,data,tier}:{runtime:Runtime;data:IslandMesh;tier:Tier}){const clock=useRef({value:0}).current,shape=useMemo(()=>flagsMesh(data.flags),[data]);const mat=useMemo(()=>{let m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});breezeMaterial(m,clock,true);return m},[clock]);useEffect(()=>()=>{shape.dispose();mat.dispose()},[shape,mat]);useFrame(()=>{clock.value=runtime.state.elapsed});return <mesh geometry={shape} material={mat} castShadow={tier==='high'}/>}
// Kept on the original wall's own two paper faces. A correct aim shows a printed
// fibre line; only the actual true break separates its two solid sheets.
const foldKnots=[[-.41,.020],[-.265,.064],[-.156,-.019],[-.050,.044],[.078,-.041],[.192,-.003],[.302,.060],[.41,.030]] as const;
function foldProfile(x:number){for(let n=1;n<foldKnots.length;n++){const a=foldKnots[n-1],b=foldKnots[n];if(x<=b[0])return a[1]+(b[1]-a[1])*Math.max(0,(x-a[0])/(b[0]-a[0]));}return foldKnots[foldKnots.length-1][1];}
function fibreGuide(ready:boolean){const b=new Paper(),d=PURPLE_FOLD_WALL.depth*.5;for(let n=1;n<foldKnots.length;n++){const a=foldKnots[n-1],c=foldKnots[n];for(const side of [-1,1]){
 const band=(width:number,z:number,col:string)=>b.quad([a[0],a[1]-width,z],[c[0],c[1]-width,z],[c[0],c[1]+width,z],[a[0],a[1]+width,z],col);
 band(ready?.034:.012,side*(d+(ready?.0038:.0011)),ready?'#4c4658':'#a89885');band(ready?.014:.005,side*(d+(ready?.0049:.0026)),ready?'#ffedcd':'#eac688');
 }}return b.geom();}
function wallSheets(seamAt:number){const half=PURPLE_FOLD_WALL.height*.5,d=PURPLE_FOLD_WALL.depth*.5,offset=foldProfile(seamAt),parts=[new Paper(),new Paper()];
 for(let n=1;n<foldKnots.length;n++){const [x1,f1]=foldKnots[n-1],[x2,f2]=foldKnots[n],y1=f1-offset,y2=f2-offset;
 for(const [i,b]of parts.entries()){const up=i===0,outer=up?half:-half,t=up?1:-1,face=up?'#e3d8c7':'#d5c8b7';for(const z of[-d,d]){
 b.quad([x1,y1,z],[x2,y2,z],[x2,outer,z],[x1,outer,z],face);
 // Print a little of the authentic core on both torn edges, not a particle halo.
 const zz=z+Math.sign(z)*.0008;b.quad([x1,y1,zz],[x2,y2,zz],[x2,y2+t*.030,zz],[x1,y1+t*.030,zz],up?'#efd6ac':'#705b78');}
 b.quad([x1,y1,-d],[x2,y2,-d],[x2,y2,d],[x1,y1,d],up?'#f0dbb4':'#ddbf99');
 b.quad([x1,outer,d],[x2,outer,d],[x2,outer,-d],[x1,outer,-d],up?'#b5a5b1':'#8b7d90');
 for(const[x,y]of [[x1,y1],[x2,y2]])if(Math.abs(Math.abs(x)-PURPLE_FOLD_WALL.width*.5)<1e-7)b.quad([x,y,d],[x,y,-d],[x,outer,-d],[x,outer,d],face);
 }}return parts.map(b=>b.geom());}
function RealFoldResponse({runtime,site,baseY,spanRef}:{runtime:Runtime;site:WorldSite;baseY:number;spanRef:React.RefObject<T.Mesh|null>}){
 const root=useRef<T.Group>(null),saved=useRef<{epoch:number;opened:boolean;at:number;side:number;guide:T.Mesh|null;halves:T.Mesh[]}>({epoch:-1,opened:false,at:-100,side:1,guide:null,halves:[]});
 useEffect(()=>()=>{const z=saved.current;z.guide?.geometry.dispose();for(const n of z.halves)n.geometry.dispose()},[]);
 const P=foldWallRoot(site),yaw=PURPLE_FOLD_WALL.yaw,cos=Math.cos(yaw),sin=Math.sin(yaw);
 useFrame(()=>{const r=root.current,b=spanRef.current,s=runtime.state,j=s.journey,z=saved.current;if(!r||!b||!j)return;if(j.island!=='purple-bell'||j.region!=='land'){r.visible=false;return;}r.visible=true;
 const reset=()=>{z.at=-100;z.opened=false;if(z.guide)z.guide.visible=false;for(const n of z.halves)n.visible=false;};
 if(z.epoch!==s.epoch){reset();z.epoch=s.epoch;}
 const open=j.flags.includes('purple-wall-open');
 if(!open){z.opened=false;if(z.halves.length)for(const n of z.halves)n.visible=false;
 const face=activeFoldGuide(s,site);
 if(!face){if(z.guide)z.guide.visible=false;return;}
 if(!z.guide){z.guide=new T.Mesh(fibreGuide(true),b.material);z.guide.name='purple.fold.wall-fibre';r.add(z.guide);}
 z.guide.visible=true;z.guide.position.y=-foldProfile(cos*(face.x-P.x)-sin*(face.z-P.z));return;
 }
 if(z.guide)z.guide.visible=false;
 if(!z.opened){z.opened=true;const e=s.events.find(q=>q.epoch===s.epoch&&q.kind==='break'&&q.targetId==='purple-fold-wall'&&q.source==='hero'&&s.tick-q.tick>=0&&s.tick-q.tick<21);
 if(e){const u=cos*(e.x-P.x)-sin*(e.z-P.z);z.side=u<0?-1:1;z.at=e.tick;const geo=wallSheets(u);geo.forEach((g,i)=>{let m=z.halves[i];if(!m){m=new T.Mesh(g,b.material);m.name=i?'purple.fold.wall-lower':'purple.fold.wall-upper';z.halves[i]=m;r.add(m);}else{m.geometry.dispose();m.geometry=g;}});}}
 if(z.at<0)return;const age=s.tick-z.at;if(age<0||age>=21){for(const n of z.halves)n.visible=false;z.at=-100;return;}
 const cut=Math.min(1,(age+.62)/6),t=age/20,fall=Math.max(0,(t-.42)/.58),curl=Math.min(1,age/13);
 const hi=z.halves[0],lo=z.halves[1];if(!hi||!lo)return;hi.visible=lo.visible=true;
 // The raised corner peels towards the physical touched edge, away from the path.
 // By the time the player could reach it the old slab is flat and out of the gap.
 hi.position.set(z.side*(.13*cut+.32*t),.21*cut-.46*fall*fall,.088*cut+.10*t);hi.rotation.set(.12+.94*curl,0,z.side*(.10+.43*cut));hi.scale.set(1,1-.73*fall,1);
 lo.position.set(-z.side*(.07*cut+.27*t),-.081*cut-.24*fall,.039*cut);lo.rotation.set(-.19-.98*curl,0,-z.side*.16*cut);lo.scale.set(1,1-.68*fall,1);
 },-3);
 return <group ref={root} name="purple.fold.real-response" position={[P.x,baseY+PURPLE_FOLD_WALL.midY,P.z]} rotation={[0,yaw,0]}/>;
}

function StateMechanism({id,s,runtime}:{id:IslandId;s:WorldSite;runtime:Runtime}){
 const spanRef=useRef<T.Mesh>(null),closed=useRef<T.Group>(null),open=useRef<T.Group>(null),lever=useRef<T.Group>(null),sluiceLeaf=useRef<T.Group>(null),glass=useRef<T.Mesh>(null),gauge=useRef<T.Mesh>(null),color=useRef<T.MeshBasicMaterial>(null);
 const restingFibre=useMemo(()=>id==='purple-bell'&&s.order===1?fibreGuide(false):null,[id,s.order]);
 useEffect(()=>()=>restingFibre?.dispose(),[restingFibre]);
 const tide=useMemo(()=>id==='moon-shell'?tideGauge():null,[id]);useEffect(()=>()=>{tide?.stave.dispose();tide?.float.dispose()},[tide]);
 const bridge=useMemo(()=>{if(id!=='purple-bell'||s.order!==1)return null;let b=new Paper(),p=PURPLE_SHORTCUT.points;for(let i=1;i<p.length;i++){let a=p[i-1],c=p[i],dx=c.x-a.x,dz=c.z-a.z,len=Math.hypot(dx,dz),yaw=-Math.atan2(dx,dz),N=Math.ceil(len/.32);for(let k=0;k<N;k++){let t=(k+.5)/N,q={x:a.x+dx*t,z:a.z+dz*t};box(b,q.x,groundHeight(id,q)-.062,q.z,1.63,.078,len/N-.018,k%3?'#867586':'#978495',k%2?'#a69a9f':'#ab9ca1',yaw);} }return b.geom();},[id,s.order]);
 useEffect(()=>()=>{bridge?.dispose()},[bridge]);
 useFrame(()=>{let j=runtime.state.journey;if(!j)return;let solved=j.flags.includes('puzzle:'+id),breach=j.flags.includes('purple-wall-open'),stage=outer(id)?j.puzzles[id]??0:0;const opened=id==='purple-bell'?breach:solved||(id==='red-maple'&&j.mapleFuse!==undefined);
 if(closed.current)closed.current.visible=!opened;if(open.current)open.current.visible=opened;if(glass.current)glass.current.visible=j.flags.includes('sugar:red-maple');if(lever.current&&sluiceLeaf.current){const p=moonSluiceProgress(runtime.state);lever.current.rotation.x=.14+moonHandle(p)+moonSluiceRattle(runtime.state);sluiceLeaf.current.rotation.x=moonLeaf(p);}if(gauge.current){const st=runtime.state;gauge.current.position.y=moonTideFloatY(moonTideWetFraction(st.tick,moonDrain(moonSluiceProgress(st))));}if(color.current)color.current.color.set(s.order&&stage>=s.order?'#ffd598':'#726858');
 },-3);
 const restoredOpen=id==='purple-bell'&&!!runtime.state.journey?.flags.includes('purple-wall-open');
 const h=groundHeight(id,s),bell=id==='purple-bell'?chimeBody(s,s.order as 1|2|3):null,wall=bridge?foldWallRoot(s):null;if(id==='purple-bell'&&bell)return <>{bridge&&wall&&<><group ref={open} visible={restoredOpen}><mesh ref={spanRef} name="purple.fold.bridge-deck" geometry={bridge} receiveShadow><meshLambertMaterial side={T.DoubleSide} vertexColors/></mesh></group><group ref={closed} name="purple.fold-wall" visible={!restoredOpen} position={[wall.x,h,wall.z]} rotation={[0,PURPLE_FOLD_WALL.yaw,0]}><mesh name="purple.fold.wall-slab" position={[0,PURPLE_FOLD_WALL.midY,0]}><boxGeometry args={[PURPLE_FOLD_WALL.width,PURPLE_FOLD_WALL.height,PURPLE_FOLD_WALL.depth]}/><meshLambertMaterial color="#e3d8c7"/></mesh>{restingFibre&&<mesh name="purple.fold.wall-resting-crease" geometry={restingFibre} position={[0,PURPLE_FOLD_WALL.midY,0]}><meshBasicMaterial side={T.DoubleSide} vertexColors toneMapped={false}/></mesh>}</group><RealFoldResponse runtime={runtime} site={s} baseY={h} spanRef={spanRef}/></>}
 <mesh position={[bell.x+.17,bell.crown+.075,bell.z+.055]}><octahedronGeometry args={[.039,0]}/><meshBasicMaterial ref={color} color="#726858"/></mesh></>;
 if(id==='red-maple')return <group position={[s.x,h,s.z]}><mesh ref={glass} visible={false} position={[0,.058,0]} rotation={[0,-.12,0]}><boxGeometry args={[1.50,.013,1.02]}/><meshStandardMaterial color="#ad965b" roughness={.21} metalness={.10}/></mesh><mesh position={[MAPLE_WICK.x,.17,MAPLE_WICK.z]}><cylinderGeometry args={[.17,.11,.25,7]}/><meshLambertMaterial color="#9c7663"/></mesh><group ref={closed}><mesh position={[.2,.36,-.07]} rotation={[.40,.18,.62]}><torusGeometry args={[.15,.025,4,8,.99*Math.PI*2]}/><meshLambertMaterial color="#766249"/></mesh></group></group>;
 if(id==='moon-shell'&&tide)return <group position={[s.x,h,s.z]}><mesh geometry={tide.stave}><meshLambertMaterial vertexColors side={T.DoubleSide}/></mesh><mesh ref={gauge} name="tide-float-on-banded-staff" position={[tide.x,moonTideFloatY(moonTideWetFraction(runtime.state.tick,moonDrain(moonSluiceProgress(runtime.state)))),tide.z+.087]} geometry={tide.float}><meshLambertMaterial vertexColors side={T.DoubleSide}/></mesh><group ref={lever} name="moon-sluice-handle-pivot" position={[.04,.18,0]} rotation={[.14+moonHandle(moonSluiceProgress(runtime.state)),0,0]}><mesh position={[0,.18,.04]} rotation={[.46,0,0]}><boxGeometry args={[.074,.46,.088]}/><meshLambertMaterial color="#aa815d"/></mesh><mesh name="moon-sluice-shell-grip" position={[0,.388,.143]} rotation={[.46,0,0]}><boxGeometry args={[.23,.09,.11]}/><meshLambertMaterial color="#e6c99b"/></mesh></group><group position={[.32,.061,.48]} name="moon-sluice-gate-bed">
  {[-1,1].map(sign=><mesh key={sign} position={[sign*.32,.165,0]}><boxGeometry args={[.068,.33,.13]}/><meshLambertMaterial color="#a08362"/></mesh>)}
  <group ref={sluiceLeaf} name="moon-sluice-gate-leaf" rotation={[moonLeaf(moonSluiceProgress(runtime.state)),0,0]}>
   <mesh position={[0,.155,0]}><boxGeometry args={[.566,.31,.057]}/><meshLambertMaterial color="#9f7c5b"/></mesh>
   {[.07,.15,.23].map(n=><mesh key={n} position={[0,n,.035]}><boxGeometry args={[.534,.029,.017]}/><meshLambertMaterial color="#dfc693"/></mesh>)}
  </group>
 </group></group>;
 return null;
}
// The old lit bulb was entirely inside the lighthouse's opaque dormant panes.
// Use those eight physical pane orientations and the same pooled emissive paper, not more light.
function BeaconGlass({material,runtime}:{material:T.Material;runtime:Runtime}) {
 const geometry=useMemo(()=>{
   const b=new Paper(),scale=1.21; // Matches the existing keeper's tower at its registered model scale.
   const vertex=(i:number,localY:number):Vec=>{const theta=.10+i*Math.PI/4,rad=(.43+(localY-2.55)*.01/.55)*scale+.004;return[Math.cos(theta)*rad,(localY-2.82)*scale,Math.sin(theta)*rad]};
   const low=['#d59a56','#db9d58','#c58549','#e3a869'],high=['#f7dda3','#ffdfaa','#f5d29c','#ffdf9c'];
   for(let i=0;i<8;i++){const lb=vertex(i,2.559),rb=vertex(i+1,2.559),lt=vertex(i,3.091),rt=vertex(i+1,3.091),k=i%4;
     b.tri(lb,lt,rt,low[k],1,[low[k],high[k],high[k]]);b.tri(lb,rt,rb,low[k],1,[low[k],high[k],low[k]]);}
   return b.geom();
 },[]);
 useEffect(()=>()=>geometry.dispose(),[geometry]);
 // Only expose the triangles for the panes already charged. The opaque
 // dormant glass behind the remaining panes still draws normally. Infinity
 // is a previously lit diary with no fresh E: submit all eight immediately.
 useFrame(()=>{const s=runtime.state,n=!s.journey||s.journey.ending==='unlit'?0:warmPaneCount(redSailAge(s));if(geometry.drawRange.count!==n*6)geometry.setDrawRange(0,n*6);},-3);
 return <mesh name="central-beacon.glazed-faces" geometry={geometry} material={material}/>;
}
function ActiveSite({s,id,runtime,geo,mat,emission}:{s:WorldSite;id:IslandId;runtime:Runtime;geo:ReturnType<typeof proceduralProps>;mat:T.Material;emission:T.Material}){const x=useRef<T.Group>(null);
 useFrame(()=>{let j=runtime.state.journey;if(!x.current||!j)return;let solved=j.flags.includes('puzzle:'+id);if(s.kind==='resource')x.current.visible=!j.gathered.includes(id);if(s.kind==='chest'){x.current.position.y=groundHeight(id,s);x.current.rotation.x=j.flags.includes('chest:'+id)?-.96:0;}if(s.kind==='puzzle'){x.current.visible=(!solved&&['morning-moss','purple-bell','red-maple'].includes(id))||(solved&&id==='wind-lantern');}if(s.kind==='lighthouse')x.current.visible=j.ending!=='unlit';if(s.kind==='updraft'&&id!=='wind-lantern')x.current.rotation.y=-runtime.state.elapsed*.49;},-3);
 const t=groundHeight(id,s),col=id==='purple-bell'?'#99829f':id==='red-maple'?'#c68c67':'#a1cab4';
 if(s.kind==='postcard'&&id==='lighthouse-center')return <PostcardBottle runtime={runtime} x={s.x} y={t} z={s.z}/>;
 if(s.kind==='resource'&&id==='purple-bell')return <PurpleSoundCrystal runtime={runtime} material={mat}/>;
 if(s.kind==='resource'&&id==='wind-lantern')return <WindSandVessel runtime={runtime} x={s.x} y={t} z={s.z} wood={mat} light={emission}/>;
 if(s.kind==='resource')return <group ref={x} position={[s.x,t+.067,s.z]}><mesh geometry={geo.resource} material={mat}/></group>;
 if(s.kind==='chest'&&id==='morning-moss')return <MossCoveClasp runtime={runtime} material={mat}/>;
 if(s.kind==='chest'&&id==='red-maple')return <MapleParcel runtime={runtime} material={mat}/>;
 if(s.kind==='chest'&&id==='purple-bell')return <PurpleCoffer runtime={runtime} site={s} material={mat}/>;
 if(s.kind==='chest')return <group ref={x} position={[s.x,t,s.z]}><mesh geometry={geo.lid} material={mat}/></group>;
 if(s.kind==='updraft'&&id==='wind-lantern')return <LaunchWind runtime={runtime} material={mat}/>;
 if(s.kind==='updraft')return <group ref={x} position={[s.x,t+.15,s.z]}><mesh geometry={geo.ring} material={mat}/></group>;
 if(s.kind==='lighthouse'){const q=towerAnchor(s),px=q.x,pz=q.z,py=groundHeight(id,{x:px,z:pz})+2.82*1.21;return <group ref={x} position={[px,py,pz]} visible={false}><BeaconGlass material={emission} runtime={runtime}/><pointLight distance={4.2} intensity={6.0} color="#ffca69"/><BeaconProjector runtime={runtime}/></group>}
 if(s.kind==='puzzle'&&['red-maple','moon-shell','purple-bell'].includes(id))return <StateMechanism id={id} s={s} runtime={runtime}/>;
 if(s.kind==='puzzle'&&id==='purple-bell')return <group ref={x} position={[s.x,t+.28,s.z]}><mesh><octahedronGeometry args={[.066,0]}/><meshBasicMaterial color={col}/></mesh></group>;
 if(s.kind==='puzzle'&&id==='red-maple')return <group ref={x} position={[s.x,t+.04,s.z]} rotation={[0,-.17,0]}><mesh><boxGeometry args={[.81,.041,.29]}/><meshLambertMaterial color="#8a745c"/></mesh></group>;
 if(s.kind==='puzzle'&&id==='wind-lantern')return <><WindStairAndArm runtime={runtime} site={s} mat={mat}/><group ref={x} visible={false} position={[s.x+.86,t+.62,s.z-.17]}><mesh><octahedronGeometry args={[.14,1]}/><meshBasicMaterial color="#ffd58b"/></mesh><WindVaneRay from={[s.x+.86,t+.62,s.z-.17]}/></group></>;
 return null;
}
function seaTex(){let s=atob(SEA_RLE),raw=new Uint8Array(SEA_R8_W*SEA_R8_H),i=0;for(let j=0;j<s.length;j+=2){let n=s.charCodeAt(j),v=s.charCodeAt(j+1);raw.fill(v,i,i+n);i+=n;}const t=new T.DataTexture(raw,SEA_R8_W,SEA_R8_H,T.RedFormat);t.magFilter=t.minFilter=T.LinearFilter;t.needsUpdate=true;t.unpackAlignment=1;return t;}
type MirrorCard={x:number,z:number,y:number,cy:number,w:number,h:number,scene:string,ending:string,epoch:number,paper:number,resources:number,texture:T.Texture|undefined,direction:T.Quaternion};
function mirrorCoverage(k:MirrorCard,c:T.OrthographicCamera){
 const x=Math.abs(c.position.x-k.x),y=Math.abs(c.position.y-k.cy),z=Math.abs(c.position.z-k.z),e=c.matrixWorld.elements;
 const w=c.right-c.left,h=c.top-c.bottom;
 // Orthographic clipping in the actual camera's right and up axes. A wider
 // view inside the already cached card needs no expensive scene replay.
 return Math.abs(c.quaternion.dot(k.direction))>.9998&&
    x*Math.abs(e[0])+y*Math.abs(e[1])+z*Math.abs(e[2])+w*.5+.025<k.w*.5&&
    x*Math.abs(e[4])+y*Math.abs(e[5])+z*Math.abs(e[6])+h*.5+.025<k.h*.5;
}
function emptyMirrorCard():MirrorCard{return{x:1e5,z:1e5,y:1e5,cy:1e5,w:0,h:0,scene:'',ending:'',epoch:-1,paper:-1,resources:-1,texture:undefined,direction:new T.Quaternion()};}
function planeTarget(){return new T.WebGLRenderTarget(160,96,{stencilBuffer:false,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});}
function IslandWaters({runtime,tier,models}:{runtime:Runtime;tier:Tier;models:[IslandId,IslandMesh][]}){
 const local=useMemo(()=>tier==='low'?createLocalWaterSprites(true):null,[tier]),[floors,dryFloors]=useMemo(()=>[models,models.filter(([id])=>id!=='moon-shell')].map(ms=>ms.map(([,m])=>m.wet).filter(g=>g.attributes.position.count)),[models]),moonPool=useRef<T.Mesh>(null);useEffect(()=>()=>local?.dispose(),[local]);
 const readBeam=useMemo(seaLensReceiver,[models]),hasBeacon=models.some(([id])=>id==='lighthouse-center');
 const modelKey=useMemo(()=>models.map(([id])=>id).join('/'),[models]);
 const wash=useMemo(()=>createLiveWash(true),[]),contains=useMemo(()=>wetReceivers(floors),[floors]),containsDry=useMemo(()=>wetReceivers(dryFloors),[dryFloors]);
 const {gl}=useThree(),water=useRef<T.Group>(null),last=useRef({step:-10,epoch:-1,id:-1,seq:0,cache:[emptyMirrorCard(),emptyMirrorCard()]}),virtual=useRef(new T.OrthographicCamera()),up=useRef(new T.Vector3()),at=useRef(new T.Vector3()),clp=useRef(new T.Plane(new T.Vector3(0,1,0),0));
 const mats=useMemo(()=>{let dep=seaTex(),empty=new T.DataTexture(new Uint8Array([65,91,97,255]),1,1);empty.needsUpdate=true;let map=new T.Vector4(B.minX,B.minZ,B.maxX-B.minX,B.maxZ-B.minZ),b:Vec=[1e4,1,1e4],s=waterMat(false,false,dep,map,empty,b,true),w=waterMat(true,false,dep,map,empty,b,true);w.uniforms.pulses=s.uniforms.pulses;w.uniforms.beacon=s.uniforms.beacon;if(tier==='low'){simplifyWater(w);simplifyWater(s,true);}prepareLookoutWater(s);return{s,w,dep,empty,rts:tier==='high'?[planeTarget(),planeTarget()]:[]};},[tier]);useEffect(()=>()=>{mats.dep.dispose();mats.s.dispose();mats.w.dispose();mats.empty.dispose();mats.rts.forEach(x=>x.dispose())},[mats]);
 useFrame(({camera,scene})=>{let st=runtime.state,j=st.journey;if(!j)return;let u=last.current,t=st.elapsed,h=st.hero;mats.w.uniforms.time.value=mats.s.uniforms.time.value=t; // A dormant lighthouse cannot throw a lens-glimmer onto this one continuous sea.
 readBeam(scene,hasBeacon&&j.ending!=='unlit',mats.s.uniforms.beamFoot.value);

 const lookout=camera.userData.towerLook||0;mats.s.uniforms.lookoutWater.value=lookout;
 if(water.current){const ocean=water.current.children[0];if(ocean)ocean.scale.set(1+.6*lookout,1+.6*lookout,1);}
 const sea=j.region==='sea',surf=sea?null:surfaceAt(j.island,h,j.flags);const pulse=(x:number,z:number,k:number)=>{let ps=mats.s.uniforms.pulses.value as T.Vector4[];ps[(u.seq++)%4].set(x,z,t,k);};
 if(st.epoch!==u.epoch){u.epoch=st.epoch;u.id=-1;u.step=t-.5;for(let p of mats.s.uniforms.pulses.value as T.Vector4[])p.set(500,500,-100,0);}
 if((j.travel==='boat'&&Math.abs(j.boat.speed)>.2||h.speed>.35&&surf==='shallows')&&t-u.step>.30){let dy=j.travel==='boat'?.6:0;pulse(h.x-Math.sin(h.yaw)*dy,h.z-Math.cos(h.yaw)*dy,j.travel==='boat'?1:.70);u.step=t;}
 for(let e of st.events)if(e.epoch===st.epoch&&e.id>u.id){u.id=e.id;if(['land','swing','dodge','parry'].includes(e.kind))pulse(e.x,e.z,.70);}
 const drained=j.flags.includes('puzzle:moon-shell'),drain=moonDrain(moonSluiceProgress(st)),pool=moonPool.current;
 if(pool){
  const site=ARCHIPELAGO['moon-shell'].sites.find(s=>s.kind==='puzzle')!,scale=1-.92*drain;
  pool.visible=drain<1;pool.scale.set(scale,1,scale);
  // World-authored basin vertices shrink into the shell valve. Its surrounding floor never moves.
  const lift=moonTideWaterLift(moonTideWetFraction(st.tick,drain));
  pool.position.set((site.x+.12)*(1-scale),lift-.009*drain,(site.z+.18)*(1-scale));
 }
 wash.update(scene,camera,st,mats.s,mats.w,drained?containsDry:contains);if(local)local.update(mats.s,mats.w,drained?dryFloors:floors,(water.current?.children[0] as T.Mesh)||null,t);
 if(lookout){mats.s.uniforms.useMirror.value=mats.w.uniforms.useMirror.value=0;return;} // Do not replay five distant shores to a reflection target during the dolly.
 if(!mats.rts.length||!water.current||!(camera instanceof T.OrthographicCamera))return;
 // Full renders contain *only* terrain and use a padded world-space cache.
 // The actor and skiff wash above is refreshed at every displayed frame
 // even when this cached architecture has not moved. No timed re-renders.
 let nearCoast=false;for(const [id] of models){const b=ARCHIPELAGO[id].bounds,bx=Math.max(b.minX-h.x,0,h.x-b.maxX),bz=Math.max(b.minZ-h.z,0,h.z-b.maxZ);if(bx*bx+bz*bz<8*8)nearCoast=true;}
 if(!nearCoast){mats.s.uniforms.useMirror.value=mats.w.uniforms.useMirror.value=0;return;}
 const wetSite=((j.island==='moon-shell'&&!drained)||j.island==='red-maple')?ARCHIPELAGO[j.island].sites.find(s=>s.kind==='puzzle'&&dist(h,s)<4.2):undefined;
 const wetY=wetSite?groundHeight(j.island,wetSite)+.026:undefined;
 const sh=camera.top-camera.bottom,sw=camera.right-camera.left;
 // Real terrain changes (latches, flags and paper props) still invalidate
 // this fixed reference card. Moon's receiver now moves continuously: the
 // unchanged reference plane avoids new reflection passes or a binary flash.
 const paper=16*j.flags.length+2*(outer(j.island)?j.puzzles[j.island]??0:0),
   store=j.gathered.length;

 const usable=(i:number,receiverY:number)=>{const card=u.cache[i];return card.texture===mats.rts[i].texture&&card.y===receiverY&&
   card.scene===modelKey&&card.ending===j.ending&&card.epoch===st.epoch&&card.paper===paper&&card.resources===store&&mirrorCoverage(card,camera);};
 const keepSea=usable(0,OCEAN_Y),keepWet=usable(1,wetY??u.cache[1].y);
 mats.s.uniforms.useMirror.value=Number(keepSea);mats.w.uniforms.useMirror.value=Number(keepWet);
 // A tide pool and the sea can occupy the very same view. Prioritize the
 // nearby pool after a true change, then fill an uncovered sea card on the
 // next submitted frame. Never bake two layers in one frame or disable a
 // valid other receiver just because the smaller pool is in the foreground.
 const needWet=wetY!==undefined&&!keepWet;
 // A rapid live cutaway may use an already-covered card, but never adds a second scene draw.
 if(camera.userData.mapleLook||!needWet&&keepSea)return;
 const slot=needWet?1:0,sy=needWet?wetY!:OCEAN_Y,mat=slot?mats.w:mats.s,rt=mats.rts[slot],k=u.cache[slot];
 // Embarkation eases from the land lens to a 25.5m marine lens. Cache for
 // that known destination immediately rather than rerendering on every
 // intermediate zoom frame or letting the card's edge show.
 const expansion=sea?1.54*Math.max(1,25.5/sw):1.55;
 k.x=camera.position.x;k.z=camera.position.z;k.y=sy;k.w=sw*expansion;k.h=sh*expansion;
 k.scene=modelKey;k.ending=j.ending;k.epoch=st.epoch;k.paper=paper;k.resources=store;k.cy=camera.position.y;k.texture=rt.texture;k.direction.copy(camera.quaternion);
 const c=virtual.current;c.copy(camera,false);c.left*=expansion;c.right*=expansion;c.top*=expansion;c.bottom*=expansion;c.updateProjectionMatrix();
 c.position.y=2*sy-c.position.y;camera.getWorldDirection(up.current);up.current.y*=-1;c.up.set(0,1,0).applyQuaternion(camera.quaternion);c.up.y*=-1;at.current.copy(c.position).add(up.current);c.lookAt(at.current);c.updateMatrixWorld();mat.uniforms.mirrorMatrix.value.copy(bias).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
 let old=gl.getRenderTarget(),clips=gl.clippingPlanes,shadow=gl.shadowMap.autoUpdate,xr=gl.xr.enabled;water.current.visible=false;clp.current.constant=-sy+.012;try{wash.hideMoving(scene);gl.clippingPlanes=[clp.current];gl.shadowMap.autoUpdate=false;gl.xr.enabled=false;gl.setRenderTarget(rt);gl.clear();gl.render(scene,c);mat.uniforms.mirrorSurface.value=rt.texture;mat.uniforms.useMirror.value=1;}finally{wash.restore();water.current.visible=true;gl.setRenderTarget(old);gl.clippingPlanes=clips;gl.shadowMap.autoUpdate=shadow;gl.xr.enabled=xr;}
 },-2);
 return <group ref={water} name="one-continuous-navigable-sea"><mesh position={[(B.minX+B.maxX)/2,OCEAN_Y,(B.minZ+B.maxZ)/2]} rotation={[-Math.PI/2,0,0]} material={mats.s}><planeGeometry args={[B.maxX-B.minX+65,B.maxZ-B.minZ+55,tier==='high'?32:12,tier==='high'?30:10]}/></mesh>{models.filter(([,g])=>g.wet.attributes.position.count>0).map(([id,g])=><mesh key={id} ref={id==='moon-shell'?moonPool:undefined} name={id==='moon-shell'?'moon-sluice-shallow-water':undefined} geometry={g.wet} material={mats.w}/>)}{local&&<primitive object={local.mesh}/>}</group>;
}
function IslandMist({runtime,data,id,tier}:{runtime:Runtime;data:IslandMesh;id:IslandId;tier:Tier}){
 const x=useRef<T.Group>(null),mat=useMemo(mistMat,[]),last=useRef(-1);useEffect(()=>()=>mat.dispose(),[mat]);useFrame(()=>{let s=runtime.state,j=s.journey;if(!j||!x.current)return;let open=j.flags.includes('puzzle:'+id);x.current.visible=id!=='morning-moss'||!open;mat.uniforms.time.value=s.elapsed;for(let e of s.events)if(e.id>last.current&&e.epoch===s.epoch){last.current=e.id;if(e.kind==='swing'||e.kind==='land'){mat.uniforms.pulses.value[e.id%4].set(e.x,e.z,s.elapsed,.76);}}});
 return <group ref={x}>{data.mist.slice(0,tier==='high'?4:2).map((q,i)=><mesh key={i} position={q} rotation={[-.52,.07,-.041]} renderOrder={2} material={mat}><planeGeometry args={[id==='red-maple'?2.33:2.0,.75,7,2]}/></mesh>)}</group>;
}
function TravelRig({runtime,geo,mat}:{runtime:Runtime;geo:ReturnType<typeof proceduralProps>;mat:T.Material}){const boat=useRef<T.Group>(null),glider=useRef<T.Group>(null),wing=useRef<T.Mesh>(null);useFrame(()=>{let j=runtime.state.journey,h=runtime.state.hero;if(!j||!boat.current||!glider.current)return;const afloat=j.travel==='boat',flying=j.travel==='glide',settle=skiffCatch(runtime.state);boat.current.visible=j.region!=='arena';const va=vaneAge(runtime.state),open=cliffHeldUnfold(runtime.state);glider.current.visible=flying||!!settle||va>=0;const d=ARCHIPELAGO[j.island].dock;
 // The hull uses the simulated boat while helmed; at a land berth it remains waiting in WATER, never under the on-foot hero.
 const p=afloat?j.boat:(j.region==='land'?{...d.water,yaw:d.yaw}:j.boat);const helmed=afloat&&!j.transition;boat.current.position.set(p.x,settle?.deckY??(helmed?h.y:OCEAN_Y+.31),p.z);boat.current.rotation.set(0,helmed?h.yaw:p.yaw,(settle?.rock??Number(helmed))*Math.sin(runtime.state.elapsed*1.52)*.014);
 // An original-deck approach is still gliding: keep the wing and rider on
 // the same presentation lift. The exhausted helm catch instead uses its visual Y.
 if(flying||settle||va>=0){glider.current.position.set(h.x,flying?h.y+thermalLift(runtime.state)+(open?.offsetY??0):(settle?.y??h.y),h.z);glider.current.rotation.set(0,h.yaw,va>=0?0:.036*Math.sin(runtime.state.elapsed*2.0)*(1-(settle?.t??0)));}
 if(wing.current){
   // Cant the very same canopy away from the working shoulder about its
   // authored left grip; the handle point does not translate.
   const tilt=va>=0?VANE_CANOPY_ROLL*easeVane(va/13)*(1-easeVane((va-48)/11)):0,c=Math.cos(tilt),s=Math.sin(tilt);
   wing.current.rotation.z=tilt;wing.current.position.set(.29-.29*c+1.19*s,1.19-.29*s-1.19*c,0);
 }
 const weights=wing.current?.morphTargetInfluences;if(weights){weights[0]=va>=0?1-easeVane((va+1)/11)*(1-easeVane((va-48)/11)):open?.fold??settle?.fold??0;weights[1]=settle?.tuck??0;}
 },-5);return <><group ref={boat} name="one-helmed-skiff"><mesh geometry={geo.boat} material={mat} castShadow/><mesh geometry={geo.helm} material={mat}/><HelmSail runtime={runtime} mat={mat}/></group><group ref={glider} visible={false} name="equipped-fold-umbrella"><mesh ref={wing} args={[geo.glide,mat]}/></group></>}
function Thermal({s,runtime,geo,mat}:{s:WorldSite;runtime:Runtime;geo:T.BufferGeometry;mat:T.Material}){const ref=useRef<T.Group>(null);useFrame(()=>{if(!ref.current)return;let h=runtime.state.hero,j=runtime.state.journey;ref.current.visible=!!j&&(dist(h,s)<15);if(ref.current.visible){ref.current.position.y=OCEAN_Y+1.36+.10*Math.sin(runtime.state.elapsed*2+s.x);ref.current.rotation.y=-runtime.state.elapsed*.57;}});return <group ref={ref} position={[s.x,OCEAN_Y+1.36,s.z]} scale={[1.36,1,1.36]}><mesh geometry={geo} material={mat}/></group>}
function Settlement({runtime,mat}:{runtime:Runtime;mat:T.Material}){const gp=useRef<T.Group>(null),pose=useRef({x:0,z:0,yaw:0}),models=useRef<(T.Mesh|null)[]>([]);const geom=useMemo(()=>{let b=new Paper();skiff(b,0,.046,0,.44,-Math.PI*.5);beam(b,[0,.085,0],[0,.72,0],.016,.009,'#8c765c');b.tri([0,.23,0],[0,.69,0],[.26,.26,-.03],'#bd6e53');return b.geom()},[]);useEffect(()=>()=>geom.dispose(),[geom]);
 useFrame(()=>{let j=runtime.state.journey;if(!gp.current||!j)return;gp.current.visible=j.ending!=='unlit';if(!gp.current.visible)return;const t=runtime.state.elapsed,age=redSailAge(runtime.state);for(let i=0;i<5;i++){let m=models.current[i];if(!m)continue;const p=redSailPose(i,age,pose.current);m.position.set(p.x,OCEAN_Y+.032*Math.sin(t*1.66+i),p.z);m.rotation.set(0,p.yaw,.034*Math.sin(t*1.42+i));}});
 return <group ref={gp} name="five-red-sails-on-lighting" visible={false}>{[0,1,2,3,4].map(i=><mesh key={i} ref={v=>{models.current[i]=v}} geometry={geom} material={mat}/>)}</group>;
}
function LocalWeather({runtime}:{runtime:Runtime}){const group=useRef<T.Mesh>(null);const mat=useMemo(()=>new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.64,depthWrite:false}),[]),forms=useMemo(()=>{let rain=new Paper(),leaf=new Paper();for(let i=0;i<19;i++){let x=((i*1.419)%7)-3.5,z=((i*2.105)%6)-3,y=.35+(i*.71)%1.9;rain.tri([x,y,z],[x+.01,y,z],[x-.041,y+.19,z+.026],'#cbded3');let w=.028+.017*(i%3);leaf.tri([x,y+w,z],[x+w*1.8,y,z+.025],[x-w,y-w,z],i%3?'#b67559':'#c48d66');}return[rain.geom(),leaf.geom()]},[]);useEffect(()=>()=>{forms.forEach(g=>g.dispose());mat.dispose()},[forms,mat]);
 useFrame(()=>{let j=runtime.state.journey,h=runtime.state.hero,t=runtime.state.elapsed,m=group.current;if(!m||!j)return;let maple=j.island==='red-maple',moon=j.island==='moon-shell'&&runtime.state.tick%880>594;m.visible=j.region==='land'&&(maple||moon);if(!m.visible)return;m.geometry=forms[maple?1:0];let u=maple?1.8:.46,p=t%u/u;m.position.set(Math.round(h.x/2)*2+(maple?.70*p:-.22*p),groundHeight(j.island,h)+(1-p)*(maple?.85:1.18),Math.round(h.z/2)*2+.13*Math.sin(t));m.rotation.y=maple?.10*Math.sin(t*1.6):0;});
 return <mesh ref={group} visible={false} geometry={forms[0]} material={mat}/>;
}
function visible(x:number,z:number,width:number,zExtra:number){return ISLAND_IDS.filter(id=>{let b=ARCHIPELAGO[id].bounds;return x+width>=b.minX&&x-width<=b.maxX&&z+zExtra>=b.minZ&&z-zExtra<=b.maxZ;});}
export function CampaignScene({runtime,reuse}:{runtime:Runtime;reuse:Map<IslandId,IslandMesh>}){
 const [tier,setTier]=useState<Tier>(runtime.quality),state=runtime.state,j=state.journey!,[view,setView]=useState<IslandId[]>(()=>visible(state.hero.x,state.hero.z,11,13)),serial=useRef(''),coastEpoch=useRef(state.epoch),clock=useRef({value:0}).current,cache=reuse,frame=useRef(0),sun=useRef<T.DirectionalLight>(null),rim=useRef<T.DirectionalLight>(null),hemi=useRef<T.HemisphereLight>(null),bg=useRef<T.Color>(null),fog=useRef<T.Fog>(null),echoAtmo=useRef({mix:echoCaveWeight(state),epoch:state.epoch,elapsed:state.elapsed}),sx=useRef(new T.Object3D());
 const mats=useMemo(()=>materialPool(tier,clock),[tier,clock]),kit=useMemo(proceduralProps,[]),models=useMemo(()=>view.map(id=>{let c=cache.get(id);if(!c){c=buildIsle(id);cache.set(id,c)}return [id,c] as [IslandId,IslandMesh]}),[view,cache]);useEffect(()=>()=>mats.dispose(),[mats]);useEffect(()=>()=>{Object.values(kit).forEach(g=>g.dispose())},[cache,kit]);
 useFrame(({camera})=>{let s=runtime.state,h=s.hero;clock.value=s.elapsed;if(tier!==runtime.quality)setTier(runtime.quality);
 if(coastEpoch.current!==s.epoch){
   coastEpoch.current=s.epoch;
   const next=restoredPurpleCoast(s,view);
   // Match the parent scene's R3F flush: commit the actual coast (not a
   // proxy bridge or opacity mask) before the same frame can render.
   if(next)flushSync(()=>setView(current=>restoredPurpleCoast(s,current)??current));
 }
 if(++frame.current%7===0){let w=camera.userData.towerLook||camera.userData.mapleLook?camera.userData.nearFollowWidth*.5:camera instanceof T.OrthographicCamera?(camera.right-camera.left)*.5:9,list=visible(h.x,h.z,w+3,Math.min(21,w+6)),key=list.join('/');if(key!==serial.current){serial.current=key;setView(list);}}
 const targetCave=echoCaveWeight(s),ea=echoAtmo.current;
 if(ea.epoch!==s.epoch){ea.epoch=s.epoch;ea.mix=targetCave;ea.elapsed=s.elapsed;}
 else{const dt=Math.max(0,s.elapsed-ea.elapsed);ea.elapsed=s.elapsed;ea.mix=stepEchoCaveMix(ea.mix,targetCave,dt);}
 const atmo=sampleEchoCaveAtmosphere(ea.mix);
 bg.current?.set(atmo.sky);fog.current?.color.set(atmo.mist);
 if(hemi.current){hemi.current.color.set(atmo.fill);hemi.current.groundColor.set(atmo.bounce);hemi.current.intensity=atmo.fillPower;}
 if(sun.current){sun.current.position.set(h.x-6.5,11.3,h.z+4.9);sun.current.color.set(atmo.sun);sun.current.intensity=atmo.keyPower;sx.current.position.set(h.x,0,h.z);sx.current.updateMatrixWorld();sun.current.target=sx.current;}
 if(rim.current){rim.current.color.set(atmo.edge);rim.current.intensity=atmo.edgePower;}
 mats.caveWall.emissive.set(atmo.wallEmissive);mats.caveWall.emissiveIntensity=echoCaveWallGlowIntensity(ea.mix,s.elapsed);
 },-6);
 return <><color ref={bg} attach="background" args={[openDay.sky]}/><fog ref={fog} attach="fog" args={[openDay.mist,23,52]}/><hemisphereLight ref={hemi} args={[openDay.fill,openDay.bounce,openDay.fillPower]}/><directionalLight ref={sun} position={[-6,11,5]} color={openDay.sun} intensity={openDay.keyPower} castShadow={tier==='high'} shadow-mapSize-width={768} shadow-mapSize-height={768} shadow-camera-left={-9} shadow-camera-right={9} shadow-camera-top={8} shadow-camera-bottom={-8} shadow-camera-far={34} shadow-bias={-.00072} shadow-normalBias={.003}/>{tier==='high'&&<directionalLight ref={rim} position={[6,5,-8]} color={openDay.edge} intensity={OUTDOOR_EDGE_POWER}/>}
 <group dispose={null}>{models.map(([id,g])=><group key={id} name={'coast/'+id}><mesh geometry={g.solid} material={mats.base} receiveShadow castShadow={tier==='high'}/><mesh geometry={g.plants} material={mats.leaf} receiveShadow/><mesh geometry={g.emit} material={mats.amber}/><InstanceFlags runtime={runtime} data={g} tier={tier}/><IslandMist runtime={runtime} data={g} id={id} tier={tier}/>{id==='purple-bell'&&<><BellThreshold runtime={runtime} material={mats.base} emission={mats.amber}/><PurpleChimes runtime={runtime} material={mats.base}/>{g.foldStall&&<FoldStallWindow runtime={runtime} geometry={g.foldStall} base={mats.base} shadow={tier==='high'}/>}</>}{id==='moon-shell'&&<>{g.caveWalls&&<mesh name="moon-shell.echo-cave-walls" geometry={g.caveWalls} material={mats.caveWall} receiveShadow castShadow={tier==='high'}/>}<MoonTideBridge runtime={runtime} material={mats.base}/><MoonWadeSplash runtime={runtime}/></>}{id==='red-maple'&&<><MapleVineThreshold runtime={runtime} material={mats.base} emission={mats.amber}/><MapleSugarCoat runtime={runtime}/><MapleSteamSpringView runtime={runtime}/></>}{id==='wind-lantern'?<VillageGust runtime={runtime} mills={g.mill} lamps={g.villageLamps} rotor={kit.rotor} base={mats.base} amber={mats.amber} shadow={tier==='high'}/>:g.mill.map((m,i)=><Rotor key={i} p={m} rate={i===0?.63:.87} geometry={kit.rotor} mat={mats.base} time={clock}/>)}{ARCHIPELAGO[id].sites.map(s=><ActiveSite key={s.id} s={s} id={id} runtime={runtime} geo={kit} mat={mats.base} emission={mats.amber}/>)}</group>)}
 <LookoutCoasts runtime={runtime} near={view}/><LocalWeather runtime={runtime}/>{view.includes('lighthouse-center')&&<><LighthouseBerthGrille runtime={runtime}/><Settlement runtime={runtime} mat={mats.base}/></>}<IslandWaters runtime={runtime} tier={tier} models={models}/><TravelRig runtime={runtime} geo={kit} mat={mats.base}/><GlideShadow runtime={runtime}/><MooringLine runtime={runtime}/>
 <PassageLandscape runtime={runtime} near={view}/>
 {GLIDE_RINGS.map(s=>s.id===cliffCourse.ring.id?<FirstWindHoop key={s.id} runtime={runtime} material={mats.base}/>:<Thermal key={s.id} s={s} runtime={runtime} geo={kit.ring} mat={mats.base}/>)}
 {SEA_REEFS.map((r,i)=><mesh key={i} position={[r.x,OCEAN_Y+.16,r.z]} scale={[r.r,.46,r.r*.83]}><dodecahedronGeometry args={[1,0]}/><meshLambertMaterial color={i%2?'#566867':'#59676b'}/></mesh>)}</group></>;
}
