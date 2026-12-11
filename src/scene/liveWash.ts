import * as T from 'three';
import type {GameState,Pawn} from '../game/contract';
import {ISLAND_IDS} from '../islands/contract.ts';
import {ARCHIPELAGO,signedLand} from '../islands/world.ts';

/*
 * The cached planar view contains architecture only. The soft coloured wash
 * belongs to the *displayed* rig in the current main-camera frame, never a
 * saved image of the previous rig or a time-filtered simulation coordinate.
 * Projection onto each real receiving triangle is performed in the water shader.
 */
const N=3;
const makeWash=(expedition:boolean)=>`
uniform float washCount;
uniform vec2 washView;
uniform vec4 washLow[3],washHigh[3],washInk[3];
vec2 stampOnPlane(vec3 q,float y){return q.xz+(q.y-y)*washView;}
float markAlong(vec2 p,vec2 a,vec2 b,vec2 invRad,out float u){
 vec2 d=(b-a)*invRad,k=(p-a)*invRad;
 u=clamp(dot(k,d)/max(.001,dot(d,d)),0.,1.);
 vec2 v=k-u*d;return 1.-smoothstep(.095,1.,dot(v,v));
}
float diffuseMark(vec2 p,vec2 a,vec2 b,vec2 invRad){float u;return markAlong(p,a,b,invRad,u);}
vec3 liveWaterWash(vec3 base,vec3 pos,float ripple){
 if(washCount<.5)return base;
 vec2 p=pos.xz;
 for(int i=0;i<3;i++){
  if(float(i)>=washCount)break;
  vec4 lo=washLow[i],hi=washHigh[i],ink=washInk[i];
  vec2 a=stampOnPlane(lo.xyz,pos.y),b=stampOnPlane(hi.xyz,pos.y);
  ${expedition?'float r=lo.w,gain=abs(hi.w);':'float r=lo.w;'}vec2 mid=(a+b)*.5,ext=abs(a-b)*.5+vec2(r*1.45,r*1.32);
  if(any(greaterThan(abs(p-mid),ext)))continue;
  vec2 z=p+${expedition?'vec2(.026*ripple,.044*ripple)':'vec2(.029*ripple,.020*ripple)'};
  if(hi.w<0.){
    // Actual bow and stern, not a persistent wake. The brush is
    // elongated between them and rolls with the original seized skiff.
    float hull=diffuseMark(z,a,b,vec2(1.14,1.14)/r);
    base=mix(base,ink.rgb,${expedition?'.48*gain*hull':'.56*hull'});
  }else{
    vec2 q=mix(a,b,.57),face=mix(a,b,.84);
    float along;float coat=markAlong(z,mix(a,b,.13),q,vec2(1.12,1.)/r,along);
    float cap=diffuseMark(z,b+vec2(-r*.14,0.),b+vec2(r*.14,0.),vec2(.99,1.22)/r);
    float cheek=diffuseMark(z,face,face,vec2(1.35,1.42)/r);
    vec3 dark=vec3(.017,.058,.070),warm=ink.w>.5?vec3(.47,.36,.19):mix(ink.rgb,vec3(.51,.48,.27),.43);
    #ifdef DIFFUSE_LOW
    // Re-use the longitudinal coordinate already computed by the body brush.
    // In pale unmirrored water an all-dark wash read as undifferentiated shade:
    // muted chestnut boots give way to the courier's teal cloth, both still
    // softened by the same footprint. No new brush, sampler, bones or draw.
    vec3 coatDye=ink.w>.5?mix(vec3(.159,.070,.040),vec3(.018,.196,.240),smoothstep(.09,.48,along)):mix(ink.rgb,dark,.55);
    base=mix(base,coatDye,${expedition?'(ink.w>.5?.78:.62)*gain*coat':'(ink.w>.5?.78:.62)*coat'});
    #else
    base=mix(base,mix(ink.rgb,dark,.55),${expedition?'.62*gain*coat':'.62*coat'});
    #endif
    base=mix(base,warm,${expedition?'.33*gain*cheek':'.47*cheek'});
    base=mix(base,ink.rgb,${expedition?'.66*gain*cap':'.72*cap'});
  }
 }return base;
}`;
export const washShader=makeWash(false),campaignWashShader=makeWash(true);

export function washUniforms(){const vs=()=>Array.from({length:N},()=>new T.Vector4());return{washCount:{value:0},washView:{value:new T.Vector2(0,1.36)},washLow:{value:vs()},washHigh:{value:vs()},washInk:{value:vs()}};}
/** Returns true only when world XZ lies outside every island's solid land footprint (i.e. over open sea). */
export function isOverSeaWater(p:{x:number;z:number}):boolean{
 if(!Number.isFinite(p.x+p.z))return false;
 for(const id of ISLAND_IDS){
  const a=ARCHIPELAGO[id],b=a.bounds;
  if(p.x<b.minX||p.x>b.maxX||p.z<b.minZ||p.z>b.maxZ)continue;
  if(signedLand(a,p)<=0)return false;
 }
 return true;
}
/** Reads the active boat reflection yaw (atan2(dx, dz)) from the sea wash uniforms, or null when hidden. */
export function boatReflectionYaw(sea:T.ShaderMaterial):number|null{
 const u=sea.uniforms,count=u.washCount.value as number;
 for(let i=0;i<count;i++){
  const hi=u.washHigh.value[i] as T.Vector4;
  if(hi.w<0){
   const lo=u.washLow.value[i] as T.Vector4;
   return Math.atan2(hi.x-lo.x,hi.z-lo.z);
  }
 }
 return null;
}
function clearWashUniforms(m:T.ShaderMaterial){
 const u=m.uniforms;u.washCount.value=0;
 const lows=u.washLow.value as T.Vector4[],highs=u.washHigh.value as T.Vector4[],inks=u.washInk.value as T.Vector4[];
 for(let i=0;i<N;i++){lows[i].set(0,0,0,0);highs[i].set(0,0,0,0);inks[i].set(0,0,0,0);}
}
/**
 * Exact wet-surface receiver check: the actor's foot XZ must lie inside an
 * actual receiving water triangle and near its surface elevation so leaving
 * the water edge onto dry stone, timber, stairs or grass clears immediately.
 */
export function wetReceivers(geometries:readonly T.BufferGeometry[]) {
 const entries=geometries.filter(g=>g.getAttribute('position').count>0).map(g=>{
  if(!g.boundingBox)g.computeBoundingBox();
  return {geo:g,box:g.boundingBox!};
 });
 return(a:T.Vector3,_b:T.Vector3,_v:T.Vector2,_r:number)=>{
  for(const {geo,box:q} of entries){
   if(a.x<q.min.x||a.x>q.max.x||a.z<q.min.z||a.z>q.max.z)continue;
   if(a.y>q.max.y+.55)continue;
   if(inWetMesh(geo,a.x,a.z))return true;
  }
  return false;
 };
}
/** Static water footprint, from precisely the triangles which receive the colour. */
type Floor={bounds:T.Box3; tris:Float32Array};
const floorCache=new WeakMap<T.BufferGeometry,Floor>();
export function inWetMesh(geo:T.BufferGeometry,x:number,z:number):boolean{
 let floor=floorCache.get(geo);if(!floor){const a=geo.getAttribute('position'),idx=geo.index,n=idx?.count??a.count,pts=new Float32Array(n*2);
  if(!n)return false;for(let i=0;i<n;i++){const j=idx?idx.getX(i):i;pts[2*i]=a.getX(j);pts[2*i+1]=a.getZ(j);}
  if(!geo.boundingBox)geo.computeBoundingBox();floor={bounds:geo.boundingBox!,tris:pts};floorCache.set(geo,floor);}
 const {bounds:b,tris:v}=floor;if(x<b.min.x||x>b.max.x||z<b.min.z||z>b.max.z)return false;
 for(let i=0;i<v.length;i+=6){const ax=v[i],az=v[i+1],bx=v[i+2],bz=v[i+3],cx=v[i+4],cz=v[i+5];
 const a=(bx-ax)*(z-az)-(bz-az)*(x-ax),d=(cx-bx)*(z-bz)-(cz-bz)*(x-bx),e=(ax-cx)*(z-cz)-(az-cz)*(x-cx);
 if((a>=-.00001&&d>=-.00001&&e>=-.00001)||(a<=.00001&&d<=.00001&&e<=.00001))return true;}return false;
}
type PoolTest=((x:number,z:number)=>boolean) | ReturnType<typeof wetReceivers>;
const COAT=[.032,.134,.173] as const, HULL=[.080,.065,.049] as const,
 STAGE_COAT=[.028,.150,.216] as const, STAGE_HULL=[.082,.069,.049] as const,
 DEFAULT_INK=[.26,.25,.19] as const;
type Objects={root:T.Object3D; bottom:T.Object3D;top:T.Object3D};
const colors:Record<string,[number,number,number]>={
 'moss-king':[.13,.33,.095],'moss-hopper':[.21,.38,.105],'moss-roller':[.15,.30,.09],'crab-king':[.31,.23,.18],'great-bell':[.25,.16,.29],'maple-red':[.44,.14,.078],'maple-gold':[.45,.31,.105],'sea-lantern':[.17,.30,.26]};
export function createLiveWash(expedition=false){
 const dir=new T.Vector3(),lo=new T.Vector3(),hi=new T.Vector3();let rememberedScene:T.Scene|null=null,epoch=-1,lastIsland='',lastRegion='',cast:T.Object3D|undefined,fx:T.Object3D|undefined,boat:T.Object3D|undefined,wing:T.Object3D|undefined,quest:T.Object3D|undefined,sails:T.Object3D|undefined,beam:T.Object3D|undefined,hero:Objects|undefined;
 const foes=new Map<string,Objects>();const masked:T.Object3D[]=[];
 const write=(m:T.ShaderMaterial,a:T.Vector3,b:T.Vector3,r:number,type:number,rgb:readonly number[],gain=1)=>{const u=m.uniforms,i=u.washCount.value as number;if(i>=N)return;u.washLow.value[i].set(a.x,a.y,a.z,r);u.washHigh.value[i].set(b.x,b.y,b.z,expedition?(type<0?-gain:gain):type);u.washInk.value[i].set(rgb[0],rgb[1],rgb[2],type===1?1:0);u.washCount.value=i+1;};
 // Never stamp outside the receiving water triangles; reject on the exact frame
 // the actor leaves the water edge onto dry ground or an elevated step.
 function meets(a:T.Vector3,baseY:number,test:(x:number,z:number)=>boolean){
    return a.y<=baseY+.55&&test(a.x,a.z);
 }
 function pooled(m:T.ShaderMaterial,a:T.Vector3,b:T.Vector3,y:number,r:number,check:PoolTest){
   return expedition?(check as ReturnType<typeof wetReceivers>)(a,b,m.uniforms.washView.value,r):meets(a,y,check as (x:number,z:number)=>boolean);
 }
 function foe(p:Pawn|undefined,wet:T.ShaderMaterial,inPool:PoolTest){
  if(!p||p.hp<=0||!p.id||!cast)return;let f=foes.get(p.id);
  if(!f||f.root.parent!==cast){const root=cast.getObjectByName('moss.cast.'+p.id);if(!root)return;const head=root.getObjectByName('moss.foe.'+p.id+'.head'),bottom=root.getObjectByName('moss.foe.'+p.id+'.weak');if(!head||!bottom)return;f={root,top:head,bottom};foes.set(p.id,f);}
  if(!f.root.visible)return;f.root.getWorldPosition(lo);
  f.top.getWorldPosition(hi);f.bottom.getWorldPosition(dir);hi.lerp(dir,.14);
  const r=p.id.includes('king')?.82:p.id==='sea-lantern'?.64:.49;if(!pooled(wet,lo,hi,.027,r,inPool))return;write(wet,lo,hi,r,2,colors[p.look??'']??DEFAULT_INK);
 }
 return {update(scene:T.Scene,cam:T.Camera,s:GameState,sea:T.ShaderMaterial,wet:T.ShaderMaterial,inPool:PoolTest){
   const j=s.journey,islandKey=j?.island??'',regionKey=j?.region??'';
   if(rememberedScene!==scene||epoch!==s.epoch||lastIsland!==islandKey||lastRegion!==regionKey){
     rememberedScene=scene;epoch=s.epoch;lastIsland=islandKey;lastRegion=regionKey;
     cast=fx=boat=wing=quest=sails=beam=undefined;hero=undefined;foes.clear();
   }
   // Resolve once on level/rig creation. Never traverse the whole scene per actor or per frame.
   if(!cast||!cast.parent)cast=scene.getObjectByName('moss.articulated-cast');
   if((!hero||!hero.root.parent)&&cast){const root=cast.getObjectByName('moss.hero');if(root){const h=root.getObjectByName('moss.hero.gear.hat'),l=root.getObjectByName('moss.hero.hips')??root;if(h)hero={root,bottom:l,top:h};}}
   clearWashUniforms(sea);clearWashUniforms(wet);
   cam.getWorldDirection(dir);const y=Math.min(-.15,dir.y);sea.uniforms.washView.value.set(dir.x/y,dir.z/y);wet.uniforms.washView.value.copy(sea.uniforms.washView.value);
   const helmed=!!j&&j.region==='sea'&&j.travel==='boat',land=!j||j.region!=='sea';
   if(hero?.root.visible&&(helmed||land)){
     hero.root.updateMatrixWorld(true);
     hero.root.getWorldPosition(lo);const yy=lo.y;
     hero.bottom.getWorldPosition(lo);lo.y=yy+(lo.y-yy)*.28;hero.top.getWorldPosition(hi);hi.y-=.105;
     if(land&&(!j||j.travel!=='glide')&&pooled(wet,lo,hi,s.mode==='arena'?.027:yy+.026,.44,inPool))write(wet,lo,hi,.44,1,expedition?COAT:STAGE_COAT);
     // Hero casts a sea reflection only while helmed over open water; stepping onto
     // a pier, dry ground or stairs clears the sea reflection on that exact frame.
     if(helmed&&isOverSeaWater(lo))write(sea,lo,hi,.44,1,expedition?COAT:STAGE_COAT,1);
   }
   if(s.mode==='arena'){foe(s.boss??undefined,wet,inPool);if(s.adds)for(const p of s.adds)foe(p,wet,inPool);}
   if(j&&j.region!=='arena'){
     if(!boat||!boat.parent)boat=scene.getObjectByName('one-helmed-skiff');
     if(boat?.visible){
       boat.updateMatrixWorld(true);
       boat.getWorldPosition(lo);
       if(isOverSeaWater(lo)&&Math.abs(lo.x-s.hero.x)+Math.abs(lo.z-s.hero.z)<23){
         lo.set(0,.10,-.77);hi.set(0,.10,.85);
         boat.localToWorld(lo);boat.localToWorld(hi);
         write(sea,lo,hi,.50,-1,expedition?HULL:STAGE_HULL);
       }
     }
   }
  },hideMoving(scene:T.Scene){if(!fx)fx=scene.getObjectByName('Moss.Typed.FieldFX');if(!wing)wing=scene.getObjectByName('equipped-fold-umbrella');
    // Optional HUD lives directly under R3F's canvas. A late-mounted route
    // can never be baked into either reflective target; no HUD import or
    // full-tree scan if the component is absent in the standalone game.
    if(!quest?.parent)quest=scene.children.find(o=>o.name==='quest.ground-path');
    if(expedition&&!sails?.parent)sails=scene.getObjectByName('five-red-sails-on-lighting');
    if(expedition&&!beam?.parent)beam=scene.getObjectByName('moving-lighthouse-light');
    masked.length=0;for(const o of [cast,fx,boat,wing,quest,sails,beam])if(o?.parent&&o.visible){masked.push(o);o.visible=false;}
  },restore(){for(const o of masked)o.visible=true;masked.length=0;}};
}
