import type {InkPoints} from './frame-ink.ts';
import * as T from 'three';
import {enemyChargePaper} from './charge-paper.ts';
import {FIELD,type Feedback,type RollLane} from '../game/contract.ts';
import type {SkillInk} from './skill-ink.ts';
import {resetRollerPaperUniforms} from './telegraph-lifecycle.ts';

/* The little moss roller has a moving body, not a cone. Neither geometry nor audio
 * creates an attack. Ground coordinates, footprint and first solid are supplied by
 * the KCC. The stippled path is an intention; the only filled shape is the live body. */
const VS=`varying vec2 wp;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`;
const FS=`varying vec2 wp;
uniform vec2 uFrom,uTo,uBody,uRim,uNorm,uHeading;
uniform float uWidth,uHot,uApproach,uSolid,uSafe;
${enemyChargePaper}
void main(){
 if(wp.x<uSafe)discard;
 // End-on ring hugs the predicted collider tangent; don't project dawn marks onto the hidden backside of the stump.
 if(uSolid>.5&&dot(wp-uRim,uNorm)<-.005)discard;
 vec2 delta=uTo-uFrom,w=wp-uFrom;float len=length(delta);
 vec2 dir=len>.003?delta/len:uHeading;float along=dot(w,dir),across=dot(w,vec2(dir.y,-dir.x));
 float aa=clamp(fwidth(length(wp-uBody)),.006,.035),edge,alpha=0.;vec3 col=vec3(.34,.172,.089);
 if(uHot<.5){
  float t=clamp(along,0.,len);edge=length(w-dir*t)-uWidth;
  if(edge>aa+.011)discard;
  float outInk=1.-smoothstep(.029,.029+aa,abs(edge+.017));
  // Short, separated pencil notches show where the center of the rolling body can go.
  float stitch=1.-smoothstep(.040,.040+aa,abs(fract((along-aa)*1.88+.3)-.5));
  float headHint=smoothstep(.05,.095,along)*(1.-smoothstep(max(.05,len-.15),max(.06,len-.04),along));
  float line=(1.-smoothstep(.024,.024+aa,abs(across)))*stitch*headHint;
  float inner=1.-smoothstep(.015,.015+aa,abs(edge+.018));
  float rear=along<0.? .59:1.;
  col=mix(vec3(.305,.154,.079),vec3(.89,.535,.236),max(inner,line));
  float inside=1.-smoothstep(-aa,aa,edge);
  float wet=chargeWet(chargeFold(uApproach),clamp(along/max(.03,len),.01,.99));
  // Translucent teeth, never a solid future hitbox. Deeper teeth and a darker
  // axis signal release; the actual live body replaces the entire forecast.
  float teeth=1.-smoothstep(.07,.15,abs(fract((along+.5*across)*2.45)-.5));
  float wash=(.81*chargeCover(wet))*inside*teeth,edgeAlpha=max(outInk*(.49+.26*uApproach)*rear,line*.56);
  col=mix(chargeColour(wet),col,smoothstep(.0,.38,edgeAlpha));
  alpha=max(wash,edgeAlpha);
 }else{
  vec2 w=wp-uBody;float r=length(w),sd=r-uWidth;if(sd>aa)discard;
  float inside=1.-smoothstep(-aa,aa,sd),base=.135*inside;
  float fringe=(1.-smoothstep(.041,.041+aa,abs(sd+.032)))*inside;
  float face=(1.-smoothstep(.017,.017+aa,abs(sd+.030)))*inside;
  float fore=smoothstep(-.18,.37,dot(w,dir)/max(r,.008));
  col=mix(vec3(.601,.224,.065),vec3(.317,.127,.058),fringe);col=mix(col,vec3(.98,.504,.147),face*(.47+.53*fore));
  alpha=max(base,fringe*(.61+.35*fore));
 }
 if(alpha<.014)discard;gl_FragColor=vec4(col,alpha);
 #include <colorspace_fragment>
}`;
export function rollerPaper(sharedArena:T.Mesh){
 const mat=new T.ShaderMaterial({name:'Moss roller · stopped line and real live rim',uniforms:{uFrom:{value:new T.Vector2()},uTo:{value:new T.Vector2()},uBody:{value:new T.Vector2()},uRim:{value:new T.Vector2()},uNorm:{value:new T.Vector2()},uHeading:{value:new T.Vector2(0,1)},uSolid:{value:0},uApproach:{value:0},uWidth:{value:.65},uHot:{value:0},uSafe:{value:FIELD.arenaSafeX}},vertexShader:VS,fragmentShader:FS,transparent:true,depthWrite:false,depthTest:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false});const mesh=new T.Mesh(sharedArena.geometry,mat);mesh.name='fx.morning-roller-true-footprint';mesh.position.y=sharedArena.position.y+.002;mesh.renderOrder=sharedArena.renderOrder;mesh.visible=false;
 const clear=()=>{mesh.visible=false;resetRollerPaperUniforms(mat.uniforms);};
 return {mesh,clear,draw(l:RollLane|null|undefined,hot:boolean,yaw=0,progress=0){if(!l){clear();return;}mesh.visible=true;const u=mat.uniforms;u.uFrom.value.set(l.from.x,l.from.z);u.uTo.value.set(l.to.x,l.to.z);u.uBody.value.set(l.actor.x,l.actor.z);u.uHeading.value.set(Math.sin(yaw),Math.cos(yaw));u.uWidth.value=l.halfWidth;u.uApproach.value=Math.max(0,Math.min(1,progress));u.uHot.value=hot?1:0;u.uSolid.value=l.near?1:0;if(l.near){u.uNorm.value.set(l.near.nx,l.near.nz).normalize();u.uRim.value.set(l.near.x,l.near.z);}},dispose(){mat.dispose()}};
}
// Actual witness on the opaque surface, directed out from the material, not through the camera.
// split is true only if a separate authoritative `break` removed that exact stump this tick.
export function rollerContact(ink:SkillInk,e:Feedback,age:number,split:boolean,low:boolean,points:InkPoints){
 if(age<0||age>13||e.kind!=='cover-crash'||e.source!=='world'||e.targetId!=='moss-roller')return;
 const wood=e.sourceId==='stump-south';if(!wood&&e.sourceId!=='slate-north')return;
 const m=Math.hypot(e.nx,e.nz);if(m<.2)return;const nx=e.nx/m,nz=e.nz/m;
 const t=Math.min(1,(age+.5)/8.5),decay=1-Math.min(1,Math.max(0,(age-3)/10))**1.37;
 const p=(out:number,up:number,side:number)=>points.set(e.x+nx*(.009+out)+nz*side,e.y+up,e.z+nz*(.009+out)-nx*side);
 const dark=wood?'#655744':'#505459',mid=wood?'#ac9470':'#949d9b',bright=wood?'#d1ba8f':'#bdc6bc';
 const n=low?2:3,saved=points.mark();for(let i=0;i<n;i++){points.rewind(saved);const s=i%2?-1:1,a=.026+.007*i,offset=(i===2?.007:.048)*(i?1:-1),py=(i-1)*.063;const travel=.028+(.085+(wood&&split?.075:0)+.022*i)*t;
  const o=p(travel,py+.04*t-.045*t*t,offset+s*.035*t),root=p(.005,py-.032,offset),wing=p(.035+.035*t,py+.022+a,offset+s*a);
  ink.tri(root,wing,o,dark,decay);ink.tri(p(.011,py-.011,offset),wing,o,mid,decay*.94);
  if(i===0||split)ink.tri(p(.019,py+.006,offset),p(.029+.017*t,py+.020,offset+s*a*.39),o,bright,decay*.89);}
}
