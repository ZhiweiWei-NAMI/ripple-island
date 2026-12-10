import * as T from 'three';
import {enemyChargePaper} from './charge-paper';
import {FIELD,type BellMeasure} from '../game/contract';

/* Purple Main only. Exact moving annular sector, never a disk or a recycled generic
 * wedge. The actual pinched sector is used by the solver, including its physical ends.
 * All colours are unlit pigment at ground height; the open rear and step-out are empty. */
const vs=`varying vec2 vWorld;void main(){vec4 wp=modelMatrix*vec4(position,1.);vWorld=wp.xz;gl_Position=projectionMatrix*viewMatrix*wp;}`;
const fs=`varying vec2 vWorld;
uniform vec2 uFoot,uQuiet;
uniform float uInner,uOuter,uCenter,uHalf,uNotch,uAge,uWave,uSafe;
${enemyChargePaper}
void main(){
 vec2 q=vWorld-uFoot;float r=length(q),fw=dot(q,uQuiet),sd=dot(q,vec2(uQuiet.y,-uQuiet.x));
 // Positive is the *open* rear wedge. Keep both ends straight and capped.
 float quiet=fw*sin(uNotch)-abs(sd)*cos(uNotch),px=clamp(fwidth(r),.006,.033);
 if(vWorld.x<uSafe||quiet>px||r>uOuter+.18)discard;
 float sector=1.-smoothstep(-px,px,quiet),ang=atan(sd,fw),alpha=0.;vec3 c=vec3(.37,.145,.044);
 if(uWave<.5){
   float outer=abs(r-uOuter),inner=abs(r-uInner),k=fract((abs(ang)-uNotch)*uOuter*1.45+.5);
   // The big circumference is a broken *limit*, not a damaging line; the short
   // paired notches close to metal give the eye an origin and outward travel direction.
   float dash=smoothstep(.13,.22,k)*(1.-smoothstep(.76,.85,k));
   float od=(1.-smoothstep(.035,.035+px,outer))*dash,ol=(1.-smoothstep(.016,.016+px,outer))*dash;
   float id=(1.-smoothstep(.031,.031+px,inner))*(.45+.55*smoothstep(.10,.32,fract(abs(ang)*2.25)));
   float border=(1.-smoothstep(.018,.018+px,abs(quiet)))*smoothstep(uInner+.03,uInner+.14,r)*(1.-smoothstep(uOuter-.15,uOuter,r));
   float key=(1.-smoothstep(.06,.06+px,abs(quiet)))*(1.-smoothstep(.055,.055+px,abs(r-uOuter+.17)));
   c=mix(vec3(.264,.095,.042),vec3(.84,.397,.111),max(ol,.82*key));c=mix(c,vec3(.82,.37,.115),id);
   // An open comb, restricted to the actual swept annulus, signals a *coming*
   // travelling wave. No solid disk, no ink in the rear escape wedge. The actual
   // damaging front below is a completely different narrow moving band.
   float tube=smoothstep(uInner,uInner+px,r)*(1.-smoothstep(uOuter-px,uOuter,r));
   float hatch=(1.-smoothstep(.085,.15,abs(fract((r+.29*sd)*2.05)-.5)))*tube;
   float wet=chargeWet(chargeFold(uAge),clamp((r-uInner)/max(.01,uOuter-uInner),.01,.99));
   float wash=hatch*(.87*chargeCover(wet)),rim=max(max(od*(.47+.20*uAge),id*(.50+.34*uAge)),max(.28*border,.73*key));
   c=mix(chargeColour(wet),c,smoothstep(.0,.38,rim));
   alpha=max(rim,wash)*sector;
 }else{
   float band=abs(r-uCenter)-uHalf;if(max(band,quiet)>px)discard;
   float inside=(1.-smoothstep(-px,px,band))*sector;
   float edge=1.-smoothstep(.01,.055,abs(band+.018));
   float leading=1.-smoothstep(.008,.060,abs(r-uCenter-uHalf+.036));
   float tail=1.-smoothstep(.012,.055,abs(r-uCenter+uHalf-.016));
   float cap=1.-smoothstep(.005,.043,abs(quiet));
   c=mix(vec3(.45,.176,.066),vec3(.82,.355,.082),step(uCenter-.004,r));
   c=mix(c,vec3(.252,.086,.038),max(edge,tail));c=mix(c,vec3(.98,.611,.224),max(leading,cap));
   alpha=inside*(.41+.54*max(max(leading,tail),cap));
 }
 if(alpha<.012)discard;gl_FragColor=vec4(c,alpha);
 #include <colorspace_fragment>
}`;
export function bellPaper(arenaMesh:T.Mesh){
 const mat=new T.ShaderMaterial({name:'Purple Bell · planted bronze & empty quiet notch',uniforms:{uFoot:{value:new T.Vector2()},uQuiet:{value:new T.Vector2()},uInner:{value:.59},uOuter:{value:3.84},uCenter:{value:0},uHalf:{value:.13},uNotch:{value:.91},uAge:{value:0},uWave:{value:0},uSafe:{value:FIELD.arenaSafeX}},vertexShader:vs,fragmentShader:fs,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false});
 const mesh=new T.Mesh(arenaMesh.geometry,mat);mesh.position.y=arenaMesh.position.y+.001;mesh.renderOrder=arenaMesh.renderOrder;mesh.visible=false;mesh.name='fx.great-bell-actual-moving-paper-band';
 return {mesh,draw(m:BellMeasure|null|undefined){const hot=!!m&&m.phase==='wave'&&m.age>=1&&m.age<=m.duration&&m.radius>0;
  mesh.visible=!!m&&(m.phase==='windup'||hot);if(!m||!mesh.visible)return;const u=mat.uniforms;u.uFoot.value.set(m.origin.x,m.origin.z);u.uQuiet.value.set(Math.sin(m.quietYaw),Math.cos(m.quietYaw));u.uInner.value=m.innerRadius;u.uOuter.value=m.outerRadius;u.uHalf.value=m.halfWidth;u.uNotch.value=m.quietHalf;u.uCenter.value=m.radius;u.uAge.value=Math.min(1,m.age/Math.max(1,m.duration));u.uWave.value=hot?1:0;},dispose(){mat.dispose()}};}

