import * as T from 'three';
import type {GameState,Pawn} from '../game/contract.ts';
import {ARCHIPELAGO,signedLand} from '../islands/world.ts';
import {
  adaptReflectionColor,
  REFLECTION_LINEAR_LUMA_MAX,
  REFLECTION_LINEAR_LUMA_MIN,
  resolveReflectionWeatherTint,
  type ReflectionWeatherProfile,
} from './reflection-weather-tint.ts';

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
uniform vec4 washTint;
vec2 stampOnPlane(vec3 q,float y){return q.xz+(q.y-y)*washView;}
float markAlong(vec2 p,vec2 a,vec2 b,vec2 invRad,out float u){
 vec2 d=(b-a)*invRad,k=(p-a)*invRad;
 u=clamp(dot(k,d)/max(.001,dot(d,d)),0.,1.);
 vec2 v=k-u*d;return 1.-smoothstep(.095,1.,dot(v,v));
}
float diffuseMark(vec2 p,vec2 a,vec2 b,vec2 invRad){float u;return markAlong(p,a,b,invRad,u);}
vec3 weatherTintWash(vec3 col){
 vec3 tinted=mix(col,washTint.rgb,clamp(washTint.a,0.,.58));
 float luma=dot(tinted,vec3(.2126,.7152,.0722));
 if(luma<${REFLECTION_LINEAR_LUMA_MIN.toFixed(3)}){
  tinted+=vec3(${REFLECTION_LINEAR_LUMA_MIN.toFixed(3)}-luma)*mix(vec3(.75),washTint.rgb,.45);
 }else if(luma>${REFLECTION_LINEAR_LUMA_MAX.toFixed(3)}){
  tinted*=${REFLECTION_LINEAR_LUMA_MAX.toFixed(3)}/luma;
 }
 return clamp(tinted,vec3(.012),vec3(.72));
}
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
    base=mix(base,weatherTintWash(ink.rgb),${expedition?'.48*gain*hull':'.56*hull'});
  }else{
    vec2 q=mix(a,b,.57),face=mix(a,b,.84);
    float along;float coat=markAlong(z,mix(a,b,.13),q,vec2(1.12,1.)/r,along);
    float cap=diffuseMark(z,b+vec2(-r*.14,0.),b+vec2(r*.14,0.),vec2(.99,1.22)/r);
    float cheek=diffuseMark(z,face,face,vec2(1.35,1.42)/r);
    vec3 dark=weatherTintWash(vec3(.032,.072,.084)),warm=weatherTintWash(ink.w>.5?vec3(.47,.36,.19):mix(ink.rgb,vec3(.51,.48,.27),.43));
    #ifdef DIFFUSE_LOW
    // Re-use the longitudinal coordinate already computed by the body brush.
    // In pale unmirrored water an all-dark wash read as undifferentiated shade:
    // muted chestnut boots give way to the courier's teal cloth, both still
    // softened by the same footprint. No new brush, sampler, bones or draw.
    vec3 coatDye=weatherTintWash(ink.w>.5?mix(vec3(.159,.070,.040),vec3(.018,.196,.240),smoothstep(.09,.48,along)):mix(ink.rgb,dark,.55));
    base=mix(base,coatDye,${expedition?'(ink.w>.5?.70:.58)*gain*coat':'(ink.w>.5?.70:.58)*coat'});
    #else
    base=mix(base,weatherTintWash(mix(ink.rgb,dark,.52)),${expedition?'.58*gain*coat':'.58*coat'});
    #endif
    base=mix(base,warm,${expedition?'.33*gain*cheek':'.45*cheek'});
    base=mix(base,weatherTintWash(ink.rgb),${expedition?'.62*gain*cap':'.66*cap'});
  }
 }return base;
}`;
export const washShader=makeWash(false),campaignWashShader=makeWash(true);

const DEFAULT_TINT=resolveReflectionWeatherTint({island:'morning-moss',region:'land'});
export function washUniforms(){const vs=()=>Array.from({length:N},()=>new T.Vector4());return{washCount:{value:0},washView:{value:new T.Vector2(0,1.36)},washLow:{value:vs()},washHigh:{value:vs()},washInk:{value:vs()},washTint:{value:new T.Vector4(DEFAULT_TINT.ambientLinear[0],DEFAULT_TINT.ambientLinear[1],DEFAULT_TINT.ambientLinear[2],DEFAULT_TINT.blendWeight)}};}
/**
 * Conservative receiver broad phase. The two true polygon clips happen in
 * the high water surface draw or the low clipped sprite batch. Testing the
 * rig against the water's own height range prevents a cliff or sill from
 * pretending that its neighboring puddle sits at the rig's foot height.
 */
export function wetReceivers(geometries:readonly T.BufferGeometry[]) {
 const boxes=geometries.filter(g=>g.getAttribute('position').count>0).map(g=>{
  if(!g.boundingBox)g.computeBoundingBox();
  return g.boundingBox!;
 });
 return(a:T.Vector3,b:T.Vector3,v:T.Vector2,r:number)=>{
  for(const q of boxes){
   const lx=Math.min(-q.min.y*v.x,-q.max.y*v.x),hx=Math.max(-q.min.y*v.x,-q.max.y*v.x);
   const lz=Math.min(-q.min.y*v.y,-q.max.y*v.y),hz=Math.max(-q.min.y*v.y,-q.max.y*v.y);
   const ax=a.x+a.y*v.x,bx=b.x+b.y*v.x,az=a.z+a.y*v.y,bz=b.z+b.y*v.y;
   if(Math.max(ax,bx)+hx+r*1.48>=q.min.x&&Math.min(ax,bx)+lx-r*1.48<=q.max.x&&
      Math.max(az,bz)+hz+r*1.48>=q.min.z&&Math.min(az,bz)+lz-r*1.48<=q.max.z)return true;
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
 const dir=new T.Vector3(),lo=new T.Vector3(),hi=new T.Vector3();let rememberedScene:T.Scene|null=null,epoch=-1,cast:T.Object3D|undefined,fx:T.Object3D|undefined,boat:T.Object3D|undefined,wing:T.Object3D|undefined,quest:T.Object3D|undefined,sails:T.Object3D|undefined,beam:T.Object3D|undefined,hero:Objects|undefined;
 const foes=new Map<string,Objects>();const masked:T.Object3D[]=[];
 let activeProfile:ReflectionWeatherProfile=DEFAULT_TINT;
 const write=(m:T.ShaderMaterial,a:T.Vector3,b:T.Vector3,r:number,type:number,rgb:readonly [number,number,number],gain=1)=>{const u=m.uniforms,i=u.washCount.value as number;if(i>=N)return;const adapted=adaptReflectionColor(rgb,activeProfile).linear;u.washLow.value[i].set(a.x,a.y,a.z,r);u.washHigh.value[i].set(b.x,b.y,b.z,expedition?(type<0?-gain:gain):type);u.washInk.value[i].set(adapted[0],adapted[1],adapted[2],type===1?1:0);u.washCount.value=i+1;};
 // A cap on the bank may still reflect INTO a puddle. Never stamp outside the
 // receiving water triangles; reject as soon as their projected brush no longer overlaps.
 function meets(m:T.ShaderMaterial,a:T.Vector3,b:T.Vector3,baseY:number,r:number,test:(x:number,z:number)=>boolean){
    const v=m.uniforms.washView.value as T.Vector2,ax=a.x+(a.y-baseY)*v.x,az=a.z+(a.y-baseY)*v.y,bx=b.x+(b.y-baseY)*v.x,bz=b.z+(b.y-baseY)*v.y;
    for(let k=0;k<=4;k++){const u=k*.25,x=ax+(bx-ax)*u,z=az+(bz-az)*u;if(test(x,z)||test(x-r*.7,z)||test(x+r*.7,z)||test(x,z-r*.67)||test(x,z+r*.67))return true;}return false;
 }
 function pooled(m:T.ShaderMaterial,a:T.Vector3,b:T.Vector3,y:number,r:number,check:PoolTest){
   return expedition?(check as ReturnType<typeof wetReceivers>)(a,b,m.uniforms.washView.value,r):meets(m,a,b,y,r,check as (x:number,z:number)=>boolean);
 }
 function foe(p:Pawn|undefined,wet:T.ShaderMaterial,inPool:PoolTest){
  if(!p||p.hp<=0||!p.id||!cast)return;let f=foes.get(p.id);
  if(!f||f.root.parent!==cast){const root=cast.getObjectByName('moss.cast.'+p.id);if(!root)return;const head=root.getObjectByName('moss.foe.'+p.id+'.head'),bottom=root.getObjectByName('moss.foe.'+p.id+'.weak');if(!head||!bottom)return;f={root,top:head,bottom};foes.set(p.id,f);}
  if(!f.root.visible)return;f.root.getWorldPosition(lo);
  f.top.getWorldPosition(hi);f.bottom.getWorldPosition(dir);hi.lerp(dir,.14);
  const r=p.id.includes('king')?.82:p.id==='sea-lantern'?.64:.49;if(!pooled(wet,lo,hi,.027,r,inPool))return;write(wet,lo,hi,r,2,colors[p.look??'']??DEFAULT_INK);
 }
 return {update(scene:T.Scene,cam:T.Camera,s:GameState,sea:T.ShaderMaterial,wet:T.ShaderMaterial,inPool:PoolTest){
   if(rememberedScene!==scene||epoch!==s.epoch){rememberedScene=scene;epoch=s.epoch;cast=fx=boat=wing=quest=sails=beam=undefined;hero=undefined;foes.clear();}
   // Resolve once on level/rig creation. Never traverse the whole scene per actor or per frame.
   if(!cast)cast=scene.getObjectByName('moss.articulated-cast');
   if(!hero&&cast){const root=cast.getObjectByName('moss.hero');if(root){const h=root.getObjectByName('moss.hero.gear.hat'),l=root.getObjectByName('moss.hero.hips')??root;if(h)hero={root,bottom:l,top:h};}}
   sea.uniforms.washCount.value=wet.uniforms.washCount.value=0;
   const j=s.journey;
   activeProfile=resolveReflectionWeatherTint({
     island:j?.island??'morning-moss',
     region:j?.region??'land',
     weatherWet:j?.island==='moon-shell'&&s.tick%880>594,
     beaconLit:!!j&&j.ending!=='unlit',
   });
   if(sea.uniforms.washTint){
     (sea.uniforms.washTint.value as T.Vector4).set(
       activeProfile.ambientLinear[0],activeProfile.ambientLinear[1],activeProfile.ambientLinear[2],activeProfile.blendWeight
     );
   }
   if(wet.uniforms.washTint&&sea.uniforms.washTint){
     (wet.uniforms.washTint.value as T.Vector4).copy(sea.uniforms.washTint.value as T.Vector4);
   }
   cam.getWorldDirection(dir);const y=Math.min(-.15,dir.y);sea.uniforms.washView.value.set(dir.x/y,dir.z/y);wet.uniforms.washView.value.copy(sea.uniforms.washView.value);
   const helmed=!!j&&j.region==='sea'&&j.travel==='boat',land=!j||j.region!=='sea';
   if(hero?.root.visible&&(helmed||land)){
     hero.root.getWorldPosition(lo);const yy=lo.y;
     hero.bottom.getWorldPosition(lo);lo.y=yy+(lo.y-yy)*.28;hero.top.getWorldPosition(hi);hi.y-=.105;
     if(land&&pooled(wet,lo,hi,s.mode==='arena'?.027:yy+.026,.44,inPool))write(wet,lo,hi,.44,1,expedition?COAT:STAGE_COAT);
     // The same skinned actor can reflect from a pier before taking the helm.
     // The sea is depth-tested against the real shoreline, and never stores an
     // old silhouette when a live stamp stops touching it.
     const coast=expedition&&j?.region==='land'&&s.mode!=='arena'?(signedLand(ARCHIPELAGO[j.island],s.hero)+2.6)/1.45:0;
     const over=helmed?1:expedition?Math.min(1,Math.max(0,coast)):0;if(over>.006)write(sea,lo,hi,.44,1,expedition?COAT:STAGE_COAT,over*over*(3-2*over));
   }
   if(s.mode==='arena'){foe(s.boss??undefined,wet,inPool);if(s.adds)for(const p of s.adds)foe(p,wet,inPool);}
   if(j&&j.region!=='arena'){if(!boat)boat=scene.getObjectByName('one-helmed-skiff');if(boat?.visible){boat.getWorldPosition(lo);
     if(Math.abs(lo.x-s.hero.x)+Math.abs(lo.z-s.hero.z)<23){lo.set(0,.10,-.77);hi.set(0,.10,.85);boat.localToWorld(lo);boat.localToWorld(hi);write(sea,lo,hi,.50,-1,expedition?HULL:STAGE_HULL);}}}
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
