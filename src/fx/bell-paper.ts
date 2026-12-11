import * as T from 'three';
import {chargeInk,releaseFraction,warningInkGLSL} from './warning-rim.ts';
import {FIELD,WORLD,type BellMeasure} from '../game/contract.ts';
import {BELL} from '../game/bell.ts';
import {guideTip,warningGuideGLSL} from './warning-guide.ts';
import {bellForecastBounds} from './bell-route.ts';

/* Purple Main only. Exact moving annular sector, never a disk or a recycled generic
 * wedge. The actual pinched sector is used by the solver, including its physical ends
 * and the acoustic shadow cast behind intact arena pillars.
 * All colours are unlit pigment at ground height; the open rear and step-out are empty. */
const vs=`varying vec2 vWorld;void main(){vec4 wp=modelMatrix*vec4(position,1.);vWorld=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const fs=`varying vec2 vWorld;
uniform vec2 uFoot,uQuiet,uNotchSide;
uniform vec3 uCover0,uCover1;
uniform vec4 uCharge;
uniform float uInner,uOuter,uCenter,uHalf,uWave,uSafe,uGuide,uArrived;
${warningInkGLSL}
${warningGuideGLSL}
float coverReach(vec2 foot,vec2 dir,float reach,vec3 cov){
 if(cov.z<=0.)return reach;
 vec2 d=cov.xy-foot;float along=dot(d,dir),det=cov.z*cov.z-(dot(d,d)-along*along);
 if(det<=0.)return reach;
 float ex=sqrt(det);if(along+ex<=.0001)return reach;
 return min(reach,max(0.,along-ex));
}
void main(){
 vec2 q=vWorld-uFoot;float r=length(q),fw=dot(q,uQuiet),sd=dot(q,vec2(uQuiet.y,-uQuiet.x));
 // Positive is the *open* rear wedge. Keep both ends straight and capped.
 float quiet=fw*uNotchSide.x-abs(sd)*uNotchSide.y,px=clamp(fwidth(r),.006,.022);
 if(vWorld.x<uSafe||quiet>=0.||r>uOuter+.18)discard;
 vec2 dir=q/max(r,.00001);
 float clearR=coverReach(uFoot,dir,coverReach(uFoot,dir,uOuter+.25,uCover0),uCover1);
 if(r>clearR+px)discard;
 float sector=(1.-smoothstep(-px,0.,quiet))*(1.-smoothstep(clearR-px,clearR+px,r)),alpha=0.;vec3 c=vec3(.37,.145,.044);
 if(uWave<.5){
   // This is an open score of the *swept route*. The actual narrow wave
   // below follows the authoritative band; the rear wedge is always blank.
   if(r>=uOuter||r<=uInner)discard;
   float tube=smoothstep(uInner,uInner+px,r)*(1.-smoothstep(uOuter-px,uOuter,r));
   float dotted=smoothstep(.21,.31,fract((fw+sd*.747)*2.04));
   float outerLip=(1.-smoothstep(.009,.024+px,abs(r-uOuter+.028)))*dotted;
   float outerInk=(1.-smoothstep(.032,.050+px,abs(r-uOuter+.050)))*dotted;
   float innerInk=(1.-smoothstep(.016,.029+px,abs(r-uInner-.030)))*(.48+.52*dotted);
   float end=(1.-smoothstep(.014,.033+px,abs(quiet+.026)))*smoothstep(uInner+.02,uInner+.11,r);
   float approach=warningGuide(r,uGuide,px,uInner);
   float comb=(1.-smoothstep(.075,.155,abs(fract((r+.29*sd)*2.05)-.5)));
   // Read the leading wick even between two dark comb teeth. It has its
   // own little opacity, so it never vanishes on the dark floor mid-travel.
   float leading=approach*(.64+.36*dotted);
   c=mix(warningPigment(uCharge.w),vec3(1.,.530,.189),leading*.92);
   c=mix(c,vec3(.231,.064,.044),max(outerInk,end*.72));
   c=mix(c,vec3(.88,.355,.085),innerInk);
   c=mix(c,mix(vec3(.99,.445,.120),vec3(1.,.93,.78),.72*uCharge.z),outerLip);
   alpha=max(max(comb*uCharge.y,leading*(.24+.48*uCharge.y)),max(.73*outerInk,max(.93*outerLip,max(.58*innerInk,.64*end))))*tube*sector;
 }else{
   // The clock's arrival stitch is deliberately sparse and amber; it is
   // not the moving purple-bronze damaging band, which starts at uCenter.
   float arrive=uArrived*warningTurnover(r,uGuide,px)*(1.-smoothstep(uOuter-px,uOuter,r));
   float band=abs(r-uCenter)-uHalf;
   if(band>=0.&&arrive<=0.)discard;
   float inside=(1.-smoothstep(-px,0.,band))*sector;
   float edge=1.-smoothstep(.01,.055,abs(band+.018));
   float leading=1.-smoothstep(.008,.060,abs(r-uCenter-uHalf+.036));
   float tail=1.-smoothstep(.012,.055,abs(r-uCenter+uHalf-.016));
   float cap=1.-smoothstep(.005,.043,abs(quiet));
   c=mix(vec3(.45,.176,.066),vec3(.82,.355,.082),step(uCenter-.004,r));
   c=mix(c,vec3(.252,.086,.038),max(edge,tail));c=mix(c,vec3(.98,.611,.224),max(leading,cap));
   alpha=inside*(.41+.54*max(max(leading,tail),cap));
   if(arrive>0.){
    float knit=.70+.30*smoothstep(.18,.40,fract((fw+sd*.747)*2.04));
    c=mix(c,vec3(1.,.453,.107),arrive);alpha=max(alpha,.86*knit*arrive*sector);
   }
 }
 if(alpha<.012)discard;gl_FragColor=vec4(c,alpha);
 #include <colorspace_fragment>
}`;
export function bellPaper(arenaMesh:T.Mesh){
 const c0=WORLD.arena.covers[0],c1=WORLD.arena.covers[1];
 const mat=new T.ShaderMaterial({name:'Purple Bell · planted bronze & empty quiet notch',uniforms:{uFoot:{value:new T.Vector2()},uQuiet:{value:new T.Vector2()},uNotchSide:{value:new T.Vector2()},uCover0:{value:new T.Vector3(c0.x,c0.z,c0.r)},uCover1:{value:new T.Vector3(c1.x,c1.z,c1.r)},uCharge:{value:new T.Vector4()},uInner:{value:.59},uOuter:{value:3.84},uCenter:{value:0},uHalf:{value:.13},uNotch:{value:.91},uAge:{value:0},uWave:{value:0},uGuide:{value:0},uArrived:{value:0},uSafe:{value:FIELD.arenaSafeX}},vertexShader:vs,fragmentShader:fs,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false});
 const mesh=new T.Mesh(arenaMesh.geometry,mat);mesh.position.y=arenaMesh.position.y+.001;mesh.renderOrder=arenaMesh.renderOrder;mesh.visible=false;mesh.name='fx.great-bell-actual-moving-paper-band';
 const route={inner:0,outer:0};
 return {mesh,draw(m:BellMeasure|null|undefined,calm=false,rung=false,opened?:readonly string[]){
  const wave=!!m&&m.phase==='wave'&&m.age>=1&&m.age<=m.duration&&m.radius>0;
  const bridge=!!m&&m.phase==='wave'&&m.age===0;
  mesh.visible=!!m&&(m.phase==='windup'||bridge||wave);
  if(!m||!mesh.visible)return;
  // On the committed transition BELL.wave replaces the phase's old duration.
  // The still-silent age-zero frame is still short of the forecast boundary.
  const u=mat.uniforms,p=wave?1:bridge?releaseFraction(BELL.tell,BELL.tell+1):releaseFraction(m.age,m.duration+1);
  bellForecastBounds(m,route);
  u.uCover0.value.set(c0.x,c0.z,opened?.includes(c0.id)?0:c0.r);
  u.uCover1.value.set(c1.x,c1.z,opened?.includes(c1.id)?0:c1.r);
  u.uArrived.value=wave&&rung?1:0;
  u.uGuide.value=guideTip(p,route.inner,route.outer,wave&&rung,.028);
  u.uFoot.value.set(m.origin.x,m.origin.z);u.uQuiet.value.set(Math.sin(m.quietYaw),Math.cos(m.quietYaw));u.uNotchSide.value.set(Math.sin(m.quietHalf),Math.cos(m.quietHalf));u.uInner.value=route.inner;u.uOuter.value=route.outer;u.uHalf.value=m.halfWidth;u.uNotch.value=m.quietHalf;u.uCenter.value=m.radius;u.uAge.value=Math.min(1,m.age/Math.max(1,m.duration));u.uWave.value=wave?1:0;chargeInk(p,calm,u.uCharge.value);
 },dispose(){mat.dispose()}};}
