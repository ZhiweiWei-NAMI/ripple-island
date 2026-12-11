import {openDay,amethystCourt} from './daylight-palette';
import {createLocalWaterSprites} from './localWaterSprites';
import {createLiveWash,inWetMesh} from './liveWash';
import {HeadwindStandards} from './HeadwindStandards';
import {AkeStallProps} from './AkeStallProps';
import {COAST_AKE_STALL_SITE} from './akeStallPaper';
import {flagsMesh,breezeMaterial} from './windCloth';import type {IslandMesh} from './campaignLand';
import {CampaignScene} from './CampaignScene';import {buildThemeArena} from './campaignLand';import type {IslandId} from '../islands/contract';
import {useEffect,useMemo,useRef,useState} from 'react';
import {useFrame,useThree,flushSync} from '@react-three/fiber';
import * as T from 'three';
import {WORLD,FIELD,type WorldMode,type Runtime,type SceneProps} from '../game/contract';
import {buildCoast,TIDE,type Coast} from './coastLand';
import {Paper,type Vec,arc} from './paperGeometry';
import {bathymetry,paperMaps,waterMat,mistMat,signMat,simplifyWater} from './coastMaterials';
type Tier='high'|'low';
const bias=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
function wetBuffer(){const x=new T.WebGLRenderTarget(224,128,{type:T.UnsignedByteType,format:T.RGBAFormat,depthBuffer:true,stencilBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter,generateMipmaps:false});x.texture.name='coast-local-planar';return x;}
function LookoutBreeze({clock}:{clock:{value:number}}){
 let a=FIELD.wind,d=FIELD.updraft;const geo=useMemo(()=>{let p=new Paper();for(let j=0;j<4;j++){let r=.38+j*.065;arc(p,0,j*.16,0,r,r*.75,-2.1+j*.83,-.63+j*.81,.019+j*.002,j%2?'#c0cbb9':'#b9cabd',9);}return p.geom();},[]),g=useRef<T.Group>(null),vent=useRef<T.Group>(null);
 useFrame(()=>{if(g.current){g.current.rotation.y=-clock.value*.47;g.current.position.y=.16+.055*Math.sin(clock.value*2.7);}if(vent.current){vent.current.position.x=a.x+Math.sin(clock.value*1.4)*.16;vent.current.position.z=a.z-.13*Math.sin(clock.value*1.4);vent.current.position.y=.13+.055*Math.cos(clock.value*1.4);}});
 return <group><group ref={g} position={[d.x,.18,d.z]}><mesh geometry={geo}><meshBasicMaterial vertexColors transparent opacity={.66} side={T.DoubleSide} depthWrite={false}/></mesh></group><group ref={vent} position={[a.x,.16,a.z]} scale={[.57,.34,.53]} rotation={[0,-.64,0]}><mesh geometry={geo}><meshBasicMaterial vertexColors transparent opacity={.33} side={T.DoubleSide} depthWrite={false}/></mesh></group></group>;
}
function PlacedSign({data}:{data:Coast['signs'][number]}){const s=useMemo(()=>signMat(data.text),[data.text]);useEffect(()=>()=>{s.mat.dispose();s.tex.dispose()},[s]);return <mesh position={[data.x,data.y,data.z]} material={s.mat}><planeGeometry args={[data.width,.190]}/></mesh>;}
function WaterAndMist({runtime,model,tier,mode}:{runtime:Runtime;model:Coast;tier:Tier;mode:WorldMode}){
 const local=useMemo(()=>tier==='low'?createLocalWaterSprites():null,[tier]),floors=useMemo(()=>[model.wet],[model]);useEffect(()=>()=>local?.dispose(),[local]);
 const wash=useMemo(createLiveWash,[]),contains=useMemo(()=>(x:number,z:number)=>inWetMesh(model.wet,x,z),[model]);
 const {gl}=useThree(),sea=useRef<T.Mesh>(null),wet=useRef<T.Mesh>(null),mist=useRef<T.Group>(null),n=useRef(0),idx=useRef(0),stepTime=useRef(-10),last=useRef({epoch:-1,id:-1}),mirror=useRef(new T.OrthographicCamera());
 const mats=useMemo(()=>{let d=bathymetry(model),empty=new T.DataTexture(new Uint8Array([72,99,99,255]),1,1,T.RGBAFormat);empty.needsUpdate=true;let q=mode==='approach',b:Vec=[model.lights[0][0],model.lights[0][1],model.lights[0][2]],a=waterMat(false,q,d.tex,d.map,empty,b),w=waterMat(true,q,d.tex,d.map,empty,b),m=mistMat();if(tier==='low'){simplifyWater(a);simplifyWater(w);}w.uniforms.pulses=a.uniforms.pulses;m.uniforms.pulses=a.uniforms.pulses;return {d,empty,a,w,m};},[model,mode,tier]);
 const targets=useMemo(()=>tier==='high'?[wetBuffer(),wetBuffer()]:[],[tier]),pp=useMemo(()=>new T.Plane(new T.Vector3(0,1,0),0),[]),v1=useMemo(()=>new T.Vector3(),[]),v2=useMemo(()=>new T.Vector3(),[]),tmpCol=useMemo(()=>new T.Color(),[]);
 useEffect(()=>()=>{mats.d.tex.dispose();mats.empty.dispose();mats.a.dispose();mats.w.dispose();mats.m.dispose()},[mats]);useEffect(()=>()=>{targets.forEach(x=>x.dispose())},[targets]);
 useFrame(({camera,scene})=>{
  let st=runtime.state,t=st.elapsed; if(last.current.epoch!==st.epoch){last.current={epoch:st.epoch,id:-1};stepTime.current=t-.5;n.current=0;for(let p of mats.a.uniforms.pulses.value as T.Vector4[])p.set(500,500,-1e4,0);}
  mats.a.uniforms.time.value=mats.w.uniforms.time.value=mats.m.uniforms.time.value=t;
  let put=(x:number,z:number,amp:number)=>{const p=(mats.a.uniforms.pulses.value as T.Vector4[])[idx.current++%4];p.set(x,z,t,amp)};
  for(let e of st.events)if(e.epoch===st.epoch&&e.id>last.current.id){last.current.id=e.id;if(['swing','slam','land','dodge','hit','parry','interrupt'].includes(e.kind))put(e.x,e.z,e.kind==='land'?.68:1);}
  const h=st.hero,sh=WORLD.arena.shallows,s=FIELD.sugar;let onWet=mode==='arena'?((h.x-sh.x)/sh.rx)**2+((h.z-sh.z)/sh.rz)**2<1:Math.abs(h.x-s.x)<s.hw&&Math.abs(h.z-s.z)<s.hz;
  if(h.speed>.35&&h.grounded&&onWet&&t-stepTime.current>.32){put(h.x,h.z,.72);stepTime.current=t;}
  wash.update(scene,camera,st,mats.a,mats.w,contains);if(local)local.update(mats.a,mats.w,floors,sea.current,t);
  if(!targets.length||!(camera instanceof T.OrthographicCamera)){mats.a.uniforms.useMirror.value=mats.w.uniforms.useMirror.value=0;return;}
  let f=n.current++; // Stagger two different physical planes. Only one small target may render per sample frame.
  if(f!==0&&f!==1&&f%11!==0&&f%11!==5)return;let slot=(f===0||f%11===0)?0:1,mat=slot?mats.w:mats.a,surfaceY=slot?(mode==='arena'?.027:FIELD.sugar.h+.005):TIDE,rt=targets[slot];
  if(!sea.current||!wet.current||!mist.current)return;
  const mc=mirror.current;mc.copy(camera,false);mc.position.setFromMatrixPosition(camera.matrixWorld);mc.position.y=2*surfaceY-mc.position.y;camera.getWorldDirection(v1);v1.y*=-1;mc.up.set(0,1,0).applyQuaternion(camera.quaternion);mc.up.y*=-1;v2.copy(mc.position).add(v1);mc.lookAt(v2);mc.updateMatrixWorld();mat.uniforms.mirrorMatrix.value.copy(bias).multiply(mc.projectionMatrix).multiply(mc.matrixWorldInverse);
  let oldRT=gl.getRenderTarget(),oldClip=gl.clippingPlanes,oldShadow=gl.shadowMap.autoUpdate,oldXR=gl.xr.enabled,oldClear=gl.autoClear,alpha=gl.getClearAlpha();gl.getClearColor(tmpCol);
  let seaV=sea.current.visible,wetV=wet.current.visible,mistV=mist.current.visible;sea.current.visible=wet.current.visible=mist.current.visible=false;
  // Reflection omits the underside/occluding seabed. Three global clipping applies to all lit terrain.
  pp.constant=-surfaceY+.014;gl.clippingPlanes=[pp];gl.xr.enabled=false;gl.shadowMap.autoUpdate=false;gl.setRenderTarget(rt);gl.autoClear=true;
  try{wash.hideMoving(scene);gl.clear();gl.render(scene,mc);mat.uniforms.mirrorSurface.value=rt.texture;mat.uniforms.useMirror.value=1;}finally{wash.restore();sea.current.visible=seaV;wet.current.visible=wetV;mist.current.visible=mistV;gl.clippingPlanes=oldClip;gl.shadowMap.autoUpdate=oldShadow;gl.xr.enabled=oldXR;gl.autoClear=oldClear;gl.setRenderTarget(oldRT);gl.setClearColor(tmpCol,alpha);}
 },-4);
 return <group name="water--two-elevations">{local&&<primitive object={local.mesh}/>}<mesh ref={sea} name="tide-depth-foam" position={[0,TIDE,-2]} rotation={[-Math.PI/2,0,0]} material={mats.a}><planeGeometry args={[110,85,tier==='high'?28:12,tier==='high'?22:10]}/></mesh><mesh ref={wet} name="only-laid-wet-stone" geometry={model.wet} material={mats.w}/><group ref={mist} name="slash-porous-paper-mist">{model.fog.map((p,i)=><mesh key={i} position={p} rotation={[-.58,-.10+.06*(i%3),i%2?.026:-.035]} material={mats.m} renderOrder={2}><planeGeometry args={[i%2?2.95:2.15,.66,7,2]}/></mesh>)}</group></group>;
}
function TideKeepsake({runtime}:{runtime:Runtime}){
 const group=useRef<T.Group>(null),disc=useRef<T.Group>(null),q=WORLD.arena.reward;
 const geo=useMemo(()=>{let g=new Paper(),n=13;const ring=(r:number,z:number)=>Array.from({length:n},(_,i):Vec=>{let a=i*6.2831853/n+.11,sc=1+.043*Math.sin(a*3);return [Math.cos(a)*r*sc,Math.sin(a)*r*sc,z]});
 let body=ring(.235,-.038),rim=ring(.246,.008),face=ring(.209,.039);for(let i=0;i<n;i++){let j=(i+1)%n;g.quad(body[i],body[j],rim[j],rim[i],i%2?'#90693c':'#b28750');g.quad(rim[i],rim[j],face[j],face[i],i%2?'#d8b36e':'#ecd197');g.tri(face[i],face[j],[0,0,.041],i<5?'#678984':'#527776');}
 // Raised interlaced tide crest on the stamped face, all 3D, not a victory decal.
 let pts:Vec[]=[];for(let j=0;j<20;j++){let f=j/19,x=-.145+f*.29,y=.040*Math.sin(f*7.0)-.034*f;pts.push([x,y,.047])}for(let i=1;i<pts.length;i++){let a=pts[i-1],b=pts[i];g.quad([a[0],a[1]-.017,a[2]],[b[0],b[1]-.016,b[2]],[b[0],b[1]+.014,b[2]],[a[0],a[1]+.014,a[2]],'#f0d59c');}
 g.tri([-.057,.068,.047],[-.007,.148,.047],[.089,.083,.047],'#f0d49a');return g.geom();},[]);
 useFrame(()=>{let j=runtime.state.journey;let alive=j?j.clears.some(k=>k===j.island)&&!j.keys.some(k=>k===j.island):runtime.state.defeated&&!runtime.state.claimed;if(group.current)group.current.visible=alive&&(j as {encounter?:string}|undefined)?.encounter!=='field';if(disc.current&&alive){disc.current.rotation.z=-.13+.044*Math.sin(runtime.state.elapsed*2.16);disc.current.rotation.y=.13+.16*Math.cos(runtime.state.elapsed*1.52);}},-6);
 useEffect(()=>()=>geo.dispose(),[geo]);return <group ref={group} name="tide-seal-only-after-guardian" visible={runtime.state.defeated&&!runtime.state.claimed} position={[q.x,.112,q.z]}><group ref={disc} position={[0,.229,0]} rotation={[-.24,.12,-.13]}><mesh geometry={geo} castShadow><meshStandardMaterial vertexColors metalness={.13} roughness={.57} side={T.DoubleSide} emissive="#886335" emissiveIntensity={.075}/></mesh></group></group>
}
function Land({model,runtime,mode,tier,standalone}:{model:Coast;runtime:Runtime;mode:WorldMode;tier:Tier;standalone:boolean}){
 const clock=useRef({value:0}).current,buf=useMemo(()=>{const f=flagsMesh(model.flags);let gg=model.greens;let w=new Float32Array(gg.attributes.position.count);const pat=[0,.23,1,.23,0,1];for(let i=0;i<w.length;i++)w[i]=pat[i%6];gg.setAttribute('flex',new T.BufferAttribute(w,1));return f;},[model]);
 const maps=useMemo(paperMaps,[]),m=useMemo(()=>{let mat=tier==='high'?new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.94,metalness:0,normalMap:maps.normal,normalScale:new T.Vector2(.135,.135),roughnessMap:maps.rough}):new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),g=mat.clone(),f=mat.clone(),amber=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide});breezeMaterial(g,clock,false);breezeMaterial(f,clock,true);return {mat,g,f,amber}},[maps,clock,tier]);
 useEffect(()=>()=>{m.mat.dispose();m.g.dispose();m.f.dispose();m.amber.dispose()},[m]);useEffect(()=>()=>{maps.normal.dispose();maps.rough.dispose()},[maps]);useEffect(()=>()=>{buf.dispose()},[buf]);
 useFrame(()=>{clock.value=runtime.state.elapsed;const v=model.openedRange;if(v){const gone=(runtime.state as {openedCovers?:readonly string[]}).openedCovers?.includes(v.id)===true,a=gone?0:v.wholeStart,n=gone?v.brokenEnd:v.end-a,range=model.land.drawRange;if(range.start!==a||range.count!==n)model.land.setDrawRange(a,n);}},-5);
 return <group name={mode==='approach'?'windmark--departure':'windmark--tide-court'}>
 <mesh name="cut-bedrock-and-built-props" geometry={model.land} material={m.mat} castShadow receiveShadow/>
 <mesh name="folded-oats" geometry={model.greens} material={m.g} castShadow={tier==='high'} receiveShadow/><mesh name="stitched-streamers" geometry={buf} material={m.f} castShadow={tier==='high'}/>
 <mesh name="amber-window-cells" geometry={model.warm}><meshBasicMaterial vertexColors toneMapped={false} side={T.DoubleSide}/></mesh>
 {model.lights.slice(0,tier==='high'?2:0).map(([x,y,z,k],i)=><pointLight key={i} position={[x,y,z]} color="#ffd18b" intensity={i===0?5.8:1.12} distance={k*1.8} decay={2}/>)}
 {model.signs.map((p,i)=><PlacedSign key={i} data={p}/>)}{mode==='approach'?<><LookoutBreeze clock={clock}/>{standalone&&<AkeStallProps runtime={runtime} site={COAST_AKE_STALL_SITE} material={m.mat} emission={m.amber} shadow={tier==='high'} includeCanopy standaloneGroundY={0}/>}</>:<TideKeepsake runtime={runtime}/>}
 <WaterAndMist runtime={runtime} model={model} mode={mode} tier={tier}/></group>
}
export function CoastPrototype({runtime,theme}:{runtime:Runtime;theme?:IslandId}){
 const [mode,setMode]=useState<WorldMode>(runtime.state.mode),[tier,setTier]=useState<Tier>(runtime.quality),geom=useMemo(()=>theme?buildThemeArena(theme,(runtime.state.journey as {encounter?:string}|undefined)?.encounter==='field'):buildCoast(mode),[mode,theme]);
 useFrame(()=>{if(mode!==runtime.state.mode)setMode(runtime.state.mode);if(tier!==runtime.quality)setTier(runtime.quality)},-7);
 useEffect(()=>()=>{geom.land.dispose();geom.greens.dispose();geom.warm.dispose();geom.wet.dispose()},[geom]);
 const ink=theme==='purple-bell'?amethystCourt:openDay;
 return <><color attach="background" args={[ink.sky]}/><fog attach="fog" args={[ink.mist,22,48]}/>
 <hemisphereLight args={[ink.fill,ink.bounce,ink.fillPower]}/><directionalLight position={[-6.5,11.3,4.9]} color={ink.sun} intensity={ink.keyPower} castShadow={tier==='high'} shadow-mapSize-width={1024} shadow-mapSize-height={1024} shadow-camera-left={-11} shadow-camera-right={11} shadow-camera-top={9} shadow-camera-bottom={-9} shadow-camera-near={.1} shadow-camera-far={36} shadow-bias={-.00065} shadow-normalBias={.004}/>
 {tier==='high'&&<directionalLight position={[6,5,-8]} color={ink.edge} intensity={.67}/>}<Land key={mode} model={geom} runtime={runtime} mode={mode} tier={tier} standalone={theme===undefined}/></>;
}
export function MossScene({runtime}:SceneProps){
 const pick=():'campaign'|'wind-walk'|'neutral'|IslandId=>{const j=runtime.state.journey;return !j?'neutral':j.region==='arena'?j.island:j.island==='wind-lantern'&&j.region==='land'?'wind-walk':'campaign';};
 const [kind,setKind]=useState<'campaign'|'wind-walk'|'neutral'|IslandId>(pick);const cc=useRef(new Map<IslandId,IslandMesh>()).current;useEffect(()=>()=>{for(const v of cc.values()){v.solid.dispose();v.foldStall?.dispose();v.plants.dispose();v.emit.dispose();v.wet.dispose();}cc.clear();},[cc]);
 useFrame(()=>{const k=pick();if(k!==kind)flushSync(()=>setKind(k));},-8);
 return kind==='campaign'||kind==='wind-walk'?<><CampaignScene runtime={runtime} reuse={cc}/>{kind==='wind-walk'&&<HeadwindStandards runtime={runtime}/>}</>:<CoastPrototype key={kind} runtime={runtime} theme={kind==='neutral'?undefined:kind}/>;
}
export default MossScene;
