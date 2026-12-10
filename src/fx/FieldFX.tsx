import {clearReach,exposed} from '../game/player-reach';
import {coverNib,inkCoverNib} from './cover-nib';
import {a017Skin,witness,drawRobeWitness,type RobeWitness} from './a017-surface';
import {useEffect,useMemo} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {bellPaper} from './bell-paper';
import {enemyChargePaper} from './charge-paper';
import {rollerPaper,rollerContact} from './roll-paper';
import * as T from 'three';
import {ARCHIPELAGO,groundHeight,signedLand} from '../islands/world';
import {windCut,pluckedCut,returnCrest,tideVeil,heldGuardLip,shellShock,splitMaterial,emberCounter,emberEcho,glideWake,liveShot,touchedWick} from './skill-ink';
import {WORLD,FIELD,RULE, type CombatCue,type Feedback,type Runtime,type SceneProps} from '../game/contract';

/* A ground gauge is a shader on the actual XZ island, not a screen-space light.
   One deformed strip samples the real hilt/tip. No duplicate sword, sprite attack,
   postprocess or damage tests live here. All lifetimes use the simulator's 60-Hz tick. */
type P={x:number;y:number;z:number};
const YF=.027,cl=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v)),sm=(v:number)=>(v=cl(v),v*v*(3-2*v));
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const tint=new Map<string,T.Color>();function rgb(s:string){let v=tint.get(s);if(!v){v=new T.Color(s);tint.set(s,v)}return v}
const colorDark='#374c49',cream='#fff1d4',ivory='#f3ead2',brass='#efa45d',teal='#aad3c9';
const VX=`varying vec2 vXZ;void main(){vec4 wp=modelMatrix*vec4(position,1.);vXZ=wp.xz; gl_Position=projectionMatrix*viewMatrix*wp;}`;
const FK=`varying vec2 vXZ;uniform vec2 uFoot,uDir;uniform float uRadius,uHalf,uDisc,uProgress,uActive,uSafeX,uRay,uLaunch;
${enemyChargePaper}
void main(){vec2 rel=vXZ-uFoot;float len=length(rel), fw=dot(rel,uDir),side=dot(rel,vec2(uDir.y,-uDir.x));
 float d=len-uRadius;if(uDisc<.5)d=max(d, abs(side)*cos(uHalf)-fw*sin(uHalf)); d=max(d,uSafeX-vXZ.x);
 float aa=clamp(fwidth(d)*.86,.004,.031);if(d>.047+aa)discard;
 float inside=1.-smoothstep(-aa,aa,d);
 // Radius/angle and the outer rim never move. A second, softer tide inside that
 // committed shape runs outward as the whole sheet goes from pale to dark.
 float travel=clamp(len/max(.01,uRadius),.01,.99),wet=chargeWet(chargeFold(uProgress),travel);
 float hatchCell=abs(fract((fw+side*.62)*2.65)-.5);
 // For launch-only tells this is an aiming sector rather than an instant hit area:
 // only narrow diagonal marks ink up; the real missile/wave is rendered by liveShot.
 float intention=1.-smoothstep(.052,.105,hatchCell);
 float coverage=mix(chargeCover(wet),(.76*chargeCover(wet))*intention,uLaunch);
 float base=mix(coverage,mix(.285,.04,uLaunch),uActive)*inside;
 // Two contrasting edges stay visible on bone-white sandstone AND deep asphalt; never use additive light.
 float ink=1.-smoothstep(.062,.062+aa,abs(d+.016));float lip=1.-smoothstep(.022,.022+aa,abs(d));
 float measure=uDisc>.5?(atan(rel.x,rel.y)+3.141593)*uRadius:fw+abs(side)*.43;
 float notch=smoothstep(.23,.27,fract(measure*2.3));float sub=(1.-smoothstep(.014,.014+aa,abs(d+.116)))*mix(notch,1.,uActive);
 float fillStripe=(1.-smoothstep(.035,.1,abs(fract((fw+side*.43)*2.4)-.5)))*inside*(1.-smoothstep(-.24,-.08,d));
 vec3 paint=mix(chargeColour(wet),vec3(.87,.189,.025),uActive);
 vec3 col=mix(paint,vec3(.249,.078,.030),ink);col=mix(col,mix(vec3(.99,.403,.072),vec3(1.,.609,.165),uActive),lip);col=mix(col,vec3(.96,.410,.088),sub*.65);
 float moving=0.;if(uDisc<.5 && uActive>.5){float relAngle=atan(side,fw);float lateralLength=abs(relAngle-uRay);float radialFade=smoothstep(.15,.44,len)*(1.-smoothstep(uRadius-.09,uRadius,len));moving=(1.-smoothstep(.235,.285,lateralLength))*radialFade*inside; col=mix(col,vec3(.94,.307,.043),moving*.50*(1.-max(ink,lip)));}
 float alpha=max(base+.035*fillStripe+.15*moving,max(.77*ink,max(.97*lip,.51*sub)));gl_FragColor=vec4(col,clamp(alpha,0.,1.));
 #include <colorspace_fragment>
}`;
function floorGauge(){const outline=WORLD.arena.outline,shape=new T.Shape();outline.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const geo=new T.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({name:'Moss · true amber ground footprint',uniforms:{uFoot:{value:new T.Vector2()},uSafeX:{value:FIELD.arenaSafeX},uRay:{value:0},uLaunch:{value:0},uDir:{value:new T.Vector2()},uRadius:{value:1},uHalf:{value:1},uDisc:{value:1},uProgress:{value:0},uActive:{value:0}},vertexShader:VX,fragmentShader:FK,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false});const mesh=new T.Mesh(geo,mat);mesh.name='fx.physical-ground-forewarning';mesh.position.y=YF;mesh.visible=false;mesh.renderOrder=2;
 return {mesh,draw(q:CombatCue|null,active:boolean,ray:number,launch=false){mesh.visible=!!q;if(!q)return;const u=mat.uniforms,disc=q.kind==='slam',c=disc?q.target:q.origin;u.uFoot.value.set(c.x,c.z);u.uDir.value.set(Math.sin(q.yaw),Math.cos(q.yaw));u.uRadius.value=Math.max(.01,q.radius);u.uHalf.value=q.halfAngle;u.uDisc.value=disc?1:0;u.uActive.value=active?1:0;u.uLaunch.value=launch?1:0;u.uRay.value=ray;u.uProgress.value=cl(q.progress);},dispose(){geo.dispose();mat.dispose()}};}

function batch(max=4200){const g=new T.BufferGeometry(),po=new T.Float32BufferAttribute(new Float32Array(max*3),3),co=new T.Float32BufferAttribute(new Float32Array(max*4),4);po.setUsage(T.DynamicDrawUsage);co.setUsage(T.DynamicDrawUsage);g.setAttribute('position',po);g.setAttribute('color',co);g.setDrawRange(0,0);
 const m=new T.MeshBasicMaterial({name:'Ink, chalk and mica strips',vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,depthTest:true,toneMapped:false});const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=6;let n=0;
 function vertex(p:P,col:string,a:number){const c=rgb(col);po.setXYZ(n,p.x,p.y,p.z);co.setXYZW(n,c.r,c.g,c.b,a);n++}
 function tri(a:P,b:P,c:P,col:string,opacity:number,ba=opacity,ca=opacity){if(n+3>max||Math.max(opacity,ba,ca)<.007)return;vertex(a,col,opacity);vertex(b,col,ba);vertex(c,col,ca)}
 function quad(a:P,b:P,c:P,d:P,col:string,alpha:number,end=alpha){tri(a,b,c,col,alpha,alpha,end);tri(c,d,a,col,end,end,alpha)}
 return {mesh,tri,quad,start(){n=0},end(){g.setDrawRange(0,n);mesh.visible=n>0;if(n){po.clearUpdateRanges();po.addUpdateRange(0,n*3);co.clearUpdateRanges();co.addUpdateRange(0,n*4);po.needsUpdate=true;co.needsUpdate=true}},dispose(){g.dispose();m.dispose()},get count(){return n}};
}
type Batch=ReturnType<typeof batch>;
function beam(b:Batch,a:T.Vector3,z:T.Vector3,w:number,color:string,alpha:number,facing:T.Vector3,end=alpha){const d=V().subVectors(z,a),s=V().crossVectors(d,facing);if(s.lengthSq()<1e-8)s.set(w,0,0);else s.setLength(w*.5);b.quad(a.clone().add(s),a.clone().sub(s),z.clone().sub(s),z.clone().add(s),color,alpha,end)}
function pieceGeo(){const g=new T.BufferGeometry();const A=[-.70,-.04,-.25],B=[-.16,.02,-.57],C=[.69,.04,-.17],D=[.52,-.04,.30],E=[-.38,-.07,.47],F=[-.04,.245,.015];const p:number[]=[],co:number[]=[];[[A,B,F,1],[B,C,F,1],[C,D,F,.76],[D,E,F,.67],[E,A,F,.84]].forEach(row=>{const pts=row.slice(0,3) as number[][],tone=row[3] as number;pts.forEach(v=>{p.push(...v);co.push(tone,tone,tone)})});g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.computeVertexNormals();return g;}
type Bit={live:boolean,t:number,life:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,thin:boolean,roll:number,pitch:number,spin:number,color:string,rest:number};
function pieces(low:boolean){const cap=low?28:56,g=pieceGeo();const mat=new T.MeshBasicMaterial({name:'Pooled folded paper',side:T.DoubleSide,vertexColors:true,toneMapped:false,depthWrite:true});const mesh=new T.InstancedMesh(g,mat,cap);mesh.name='fx.recycled-folded-shreds';mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;mesh.renderOrder=1;const obj=new T.Object3D(),particles=Array.from({length:cap},()=>({live:false} as Bit));let cursor=0,limit=cap;
 function emit(data:Omit<Bit,'live'|'rest'>){const b=particles[cursor++%limit];Object.assign(b,data,{live:true,rest:0});}
 function frame(t:number){let count=0;for(const b of particles){if(!b.live)continue;let s=(t-b.t)/60;if(s<0)continue;if(s>b.life){b.live=false;continue}const gravity=10.6,land=(b.vy+Math.sqrt(Math.max(0,b.vy*b.vy+2*gravity*Math.max(0,b.y-.018))))/gravity,j=Math.min(s,land),rest=Math.max(0,s-land),drag=j*(1-.43*j),glide=rest>0?.018*(1-Math.exp(-rest*12)):0;
  const alphaScale=cl((b.life-s)/.105),size=b.size*Math.sqrt(alphaScale);obj.position.set(b.x+b.vx*(drag+glide),Math.max(.019,b.y+b.vy*j-.5*gravity*j*j),b.z+b.vz*(drag+glide));obj.rotation.set(b.pitch*.6+j*b.spin*.45,b.roll+j*b.spin,b.pitch+j*b.spin*.83);if(rest>0){obj.rotation.x*=1-sm(rest/.08);obj.rotation.z*=1-sm(rest/.08)}obj.scale.set(size,b.thin?size*.27:size*.72,b.thin?size*.19:size*.75);obj.updateMatrix();mesh.setMatrixAt(count,obj.matrix);mesh.setColorAt(count,rgb(b.color));count++}
  mesh.count=count;mesh.visible=count>0;if(count){mesh.instanceMatrix.clearUpdateRanges();mesh.instanceMatrix.addUpdateRange(0,count*16);mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor){mesh.instanceColor.clearUpdateRanges();mesh.instanceColor.addUpdateRange(0,count*3);mesh.instanceColor.needsUpdate=true}}}
 return {mesh,emit,frame,setLow(yes:boolean){const next=yes?Math.min(28,cap):cap;if(next!==limit){limit=next;for(let i=limit;i<cap;i++)particles[i].live=false}},clear(){for(const b of particles)b.live=false;mesh.count=0;cursor=0},dispose(){g.dispose();mat.dispose();mesh.dispose()}};
}
const rng=(id:number)=>()=>{id^=id<<13;id^=id>>>17;id^=id<<5;return(id>>>0)/4294967296};
type Trail={tick:number;h:T.Vector3;tip:T.Vector3};type Mark={e:Feedback,t:number,robe?:RobeWitness};
function cameraAxes(cam:T.Camera){const X=V(1,0,0).applyQuaternion(cam.quaternion),Y=V(0,1,0).applyQuaternion(cam.quaternion),N=V(0,0,1).applyQuaternion(cam.quaternion);return {X,Y,N}}
function ribbon(batch:Batch,history:Trail[],tick:number,low:boolean){if(history.length<2)return;const maxAge=low?4:5.1;const keep=history.filter(q=>tick-q.tick<=maxAge&&q.tick<=tick);if(keep.length<2)return;let length=0;for(let i=1;i<keep.length;i++)length+=keep[i].tip.distanceTo(keep[i-1].tip);if(length<.094)return;const power=cl((length-.065)/.64);
 for(let i=1;i<keep.length;i++){const a=keep[i-1],b=keep[i];if(a.tip.distanceTo(b.tip)>.97||b.tick-a.tick>3)continue;let k0=cl(1-(tick-a.tick)/maxAge),k1=cl(1-(tick-b.tick)/maxAge);const rail=(s:Trail,k:number,width:number)=>{const D=V().subVectors(s.h,s.tip).normalize(),w=(.013+.075*Math.sin(Math.PI*.80*k))*power;return s.tip.clone().addScaledVector(D,.028+w*width)};
 const outerA=rail(a,k0,0),outerB=rail(b,k1,0),innerA=rail(a,k0,1),innerB=rail(b,k1,1);batch.quad(outerA,innerA,innerB,outerB,'#e7e3c7',.76*sm(k0),.95*sm(k1));
 batch.quad(outerA,rail(a,k0,.22),rail(b,k1,.22),outerB,'#fff8e5',.8*sm(k0),.97*sm(k1));
 batch.quad(innerA,rail(a,k0,1.14),rail(b,k1,1.14),innerB,'#526363',.43*sm(k0),.60*sm(k1));
 if(!low&&i<keep.length-1&&k0<.65&&power>.42){batch.quad(rail(a,k0,1.67),rail(a,k0,1.86),rail(b,k1,1.86),rail(b,k1,1.67),'#d5dcca',.28*sm(k0),.37*sm(k1))}}
}
// Small camera-facing ink numerals stay over the one victim whose HP actually fell.
// This uses the existing depth-tested triangle batch; no DOM label, sprite/font or extra draw.
const nibDigits:Record<string,number[][]>={'-':[[.05,.48],[.59,.48]],'0':[[.51,1],[.14,.97],[.03,.72],[.07,.16],[.23,.02],[.51,.12],[.61,.35],[.60,.78],[.51,1]],'1':[[.07,.73],[.35,.98],[.31,.05]],'2':[[.02,.77],[.17,.97],[.46,.98],[.61,.77],[.55,.57],[.05,.08],[.59,.09]],'3':[[.04,.88],[.30,.99],[.55,.89],[.59,.69],[.28,.52],[.53,.44],[.60,.23],[.44,.06],[.13,.04],[.01,.13]],'4':[[.47,.02],[.53,.98],[.04,.36],[.65,.37]],'5':[[.57,.97],[.11,.95],[.06,.52],[.34,.58],[.54,.47],[.58,.26],[.44,.07],[.18,.02],[.02,.13]],'6':[[.52,.95],[.33,.99],[.11,.78],[.04,.40],[.12,.12],[.33,.02],[.55,.14],[.59,.36],[.45,.53],[.19,.54],[.05,.4]],'7':[[.03,.94],[.62,.95],[.21,.02]],'8':[[.30,.53],[.08,.69],[.09,.87],[.25,.98],[.48,.94],[.57,.77],[.44,.60],[.28,.53],[.07,.39],[.04,.21],[.18,.04],[.42,.04],[.57,.19],[.52,.39],[.30,.53]],'9':[[.12,.06],[.34,.03],[.56,.25],[.59,.67],[.51,.88],[.34,.99],[.12,.91],[.04,.70],[.15,.53],[.39,.51],[.57,.65]]};
function landedInk(b:Batch,e:Feedback,age:number,target:{x:number,y:number,z:number,look?:string},axes:ReturnType<typeof cameraAxes>){
 if(!e.fieldCutDamage||age<0||age>=36)return;const {X,Y,N}=axes,k=.245,alpha=Math.min(1,(36-age)/9),d='-'+e.fieldCutDamage;
 const origin=V(target.x,target.y+(target.look==='moss-roller'?1.06:1.15),target.z).addScaledVector(X,.13+.09*Math.min(1,age/11)).addScaledVector(Y,.07+.19*Math.min(1,age/22));
 for(let j=0;j<d.length;j++){const g=nibDigits[d[j]];if(!g)continue;const v=(p:number[])=>origin.clone().addScaledVector(X,(.78*j+p[0])*k).addScaledVector(Y,k*p[1]);for(let n=1;n<g.length;n++){const a=v(g[n-1]),z=v(g[n]);beam(b,a,z,.058,'#524332',alpha,N);beam(b,a.clone().addScaledVector(N,.003),z.clone().addScaledVector(N,.003),.028,'#fff4c5',alpha,N);}}
}
function contact(batch:Batch,m:Mark,now:number,cam:T.Camera){const age=now-m.t;if(age<0||age>19)return;const e=m.e,k=e.kind,P=V(e.x,e.y,e.z),{X,Y,N}=cameraAxes(cam);const inward=e.source==='hero'&&e.target==='boss'&&(k==='hit'||k==='interrupt')?-1:1;const worldDir=V(inward*e.nx,0,inward*e.nz),forward=X.clone().multiplyScalar(worldDir.dot(X)).addScaledVector(Y,worldDir.dot(Y));if(forward.lengthSq()<.003)forward.copy(X);forward.normalize();const up=V().crossVectors(N,forward).normalize();// The geometric hit is a contact on a game collider, not the visible front of a
 // paper figure. Bias only along the camera ray to stop a coat/lamp hiding the
 // same projected anchor. Solid world surfaces still depth-test normally.
 const shell=k==='parry'||k==='block';const zContact=shell?.44:k==='slam'?0:.26;
 const vec=(x:number,y:number,depth=0)=>P.clone().addScaledVector(forward,x).addScaledVector(up,y).addScaledVector(N,depth+zContact);
 if(k==='hit'||k==='hurt'){
  if(age>9)return;const f=1-sm((age-3)/6),press=.077*Math.sin(cl((age+.45)/8)*Math.PI);const shade=k==='hit'?'#554831':'#694d47',light=k==='hit'?cream:'#e2b29b';
  // A directional crumple. Dark furrow remains legible on the pale lantern tunic.
  const lip=[vec(-.099,-.192),vec(.024,-.128),vec(.077+press,.008),vec(-.017,.103),vec(-.132,.158)];for(let i=1;i<lip.length;i++)beam(batch,lip[i-1],lip[i],.047,shade,f*.97,N);
  for(let i=1;i<lip.length;i++)beam(batch,lip[i-1],lip[i],.021,'#d6a456',f*.98,N);
  if(k==='hit'&&age<8){const q=cl((age+.5)/7),axis=vec(-.04+.105*q,.018),end=vec(.14+.15*q,.072+.054*q);
   beam(batch,axis,end,.049,'#625239',f*.98,N);beam(batch,axis,end,.022,'#d8a259',f*.97,N);}
  if(age<6){batch.tri(vec(-.269,-.048),vec(.132,.008),vec(-.087,.068),shade,f);batch.tri(vec(-.200,-.042),vec(.128,.008),vec(-.074,.043),brass,f);batch.tri(vec(-.143,-.021),vec(.110,.008),vec(-.04,.025),light,f);if(age<4){beam(batch,vec(-.095,.095),vec(-.211,.143),.021,cream,f*.91,N)}}
 }else if(shell){
  if(age>14)return;const par=k==='parry',f=1-sm((age-(par?5:3))/(par?9:8)),d=sm((age+.55)/3),h=par?.335:.225;
  // The hinge itself stays on the real hit; two cut sides belly OUT toward
  // the incoming attack, safely outside the silhouette rather than through it.
  const outer=[vec(-.302,-h*.92),vec(-.178,-h*.88),vec(-.067,-h*.46),vec(.015+.024*d,-.041),vec(.018+.024*d,.047),vec(-.063,h*.50),vec(-.165,h*.90),vec(-.271,h)];
  const inner=[vec(-.235,-h*.87),vec(-.132,-h*.72),vec(-.045,-h*.34),vec(.014+.020*d,.019),vec(-.049,h*.39),vec(-.124,h*.72),vec(-.217,h*.87)];
  const color=par?'#a2e0d8':'#c5bca0',edge=par?'#315862':'#625d4e';
  for(let i=1;i<outer.length;i++)beam(batch,outer[i-1],outer[i],par?.071:.052,edge,f,N);
  if(!par){const crush=.047*Math.sin(Math.PI*cl((age+.8)/7));const hinge=vec(.072+crush,.005),upper=vec(-.135,.216),lower=vec(-.131,-.229);
   batch.quad(upper,vec(-.047,.155),hinge,vec(-.123,-.008),'#8b886d',f*.96);batch.tri(vec(-.123,-.008),hinge,lower,'#b5b499',f);beam(batch,upper,hinge,.035,'#dbd6b7',f,N);beam(batch,hinge,lower,.033,'#6e735f',f,N);}
  if(par){batch.tri(outer[0],outer[2],vec(-.099,-h*.46),'#709d9a',f);batch.tri(outer[7],outer[5],vec(-.115,h*.45),'#709d9a',f);for(let i=1;i<inner.length;i++)beam(batch,inner[i-1],inner[i],.022,'#e0eee0',f*.92,N);}
  for(let i=1;i<outer.length;i++)beam(batch,outer[i-1],outer[i],par?.035:.021,color,f,N);
  if(par&&age<8){const lift=.12*sm((age+.9)/8);const v=(x:number,y:number)=>vec(x-lift,y+lift*.31);batch.quad(v(-.114,.017),v(-.174,.063),v(-.353,.097),v(-.221,.031),'#5a8383',f);batch.tri(v(-.143,.038),v(-.341,.095),v(-.208,.061),'#ddeddd',f);}
 }else if(k==='interrupt'){
  if(age>16)return;const f=1-sm((age-7)/9),sep=.031+.207*sm((age+.5)/5);for(const sign of [-1,1]){const v=(x:number,y:number)=>vec(x,sign*(y+sep));batch.quad(v(-.275,-.031),v(-.044,-.057),v(.192,.020),v(.067,.051),'#43564e',f);batch.tri(v(-.231,-.035),v(-.042,-.038),v(.167,.022),'#ddd184',f);beam(batch,v(-.228,-.025),v(-.063,-.037),.024,'#ecda99',f,N)}
 }else if(k==='slam'){
  // A contact ripple at the enemy's real landing, never a replacement hitbox or a false danger ring.
  if(age>8)return;const f=(1-age/9)*.60;for(let i=0;i<3;i++){const a=.35+i*2.1,r=.1+.032*age;const p0=V(P.x+Math.cos(a)*r,.031,P.z+Math.sin(a)*r),p1=V(P.x+Math.cos(a+.36)*r,.031,P.z+Math.sin(a+.36)*r);beam(batch,p0,p1,.032,'#827b5f',f,V(0,1,0));}}
}
function createSystem(deviceLow:boolean){let low=deviceLow;const group=new T.Group();group.name='Moss.Typed.FieldFX';const floor=floorGauge(),otherFloor=floorGauge(), ink=batch(low?2400:4100), bits=pieces(low),bronze=bellPaper(floor.mesh),roller=rollerPaper(floor.mesh);otherFloor.mesh.name='fx.second-foe-commitment';group.add(floor.mesh,otherFloor.mesh,bronze.mesh,roller.mesh,bits.mesh,ink.mesh);
 let heldCatch:Feedback|null=null,heldAction=-1;let palms:(T.Object3D|null)[]=[null,null];
 let lastId=-1,epoch=-999,lastTick=-1,prevAction=-1,bitRake=-99;let marks:Mark[]=[],hist:Trail[]=[];let ht:T.Object3D|null=null,tp:T.Object3D|null=null,wick:T.Object3D|null=null;let wake:{p:T.Vector3,t:number}[]=[];let glideSamples:T.Vector3[]=[],glideRails:T.Vector3[][]=[[],[]],hem:(T.Object3D|null)[]=[null,null],nextGlide=-1,nextFlake=-1,glideSequence=0;
 function scatter(e:Feedback,count:number,paper:'cut'|'hit'|'shell'|'fold'|'ground'|'glide'|'wind'|'shatter'|'ember'){
  const r=rng(((e.id+17)*1640531513|0)||1),Y=e.y;const pal=paper==='shell'?['#9ab5af','#c1d1bf','#719696']:paper==='cut'?['#d0d3b6','#b8c3ab']:paper==='glide'?['#7b9e70','#b8cec3','#a097a7','#b9745f','#d6b675']:paper==='wind'?['#92bfb5','#c6d7b8','#a4ccbd']:paper==='shatter'?['#9b869e','#cbc0b7','#715c79','#a7a59a']:paper==='ember'?['#b66551','#d7926a','#896758']:paper==='ground'?['#8c866c','#a99e7f','#b1a48a']:['#ddbe85','#b59868','#c4bd87','#858d69'];
  const inside=e.source==='hero'&&e.target==='boss'&&(e.kind==='hit'||e.kind==='interrupt');const base=Math.atan2(e.nx,e.nz)+((paper==='shell'||inside)?Math.PI:0);
  for(let i=0;i<count;i++){const a=base+(r()-.5)*(paper==='ground'?5.5:paper==='fold'?2.45:1.58),v=paper==='cut'?.25+.34*r():paper==='glide'?.36+.54*r():.48+1.15*r(),size=paper==='cut'?.045+.04*r():paper==='fold'?.10+.085*r():paper==='shell'?.038+.044*r():paper==='ground'?.065+.08*r():.062+.064*r();bits.emit({t:e.tick,life:paper==='cut'?.155+.07*r():paper==='glide'?.90+.18*r():paper==='shell'?.21+.05*r():paper==='fold'?.55+.16*r():.42+.14*r(),x:e.x,y:Math.max(.03,Y),z:e.z,vx:Math.sin(a)*v,vy:paper==='cut'?.06+.24*r():paper==='glide'?.25+.64*r():paper==='shell'?.33+.5*r():.75+1.35*r(),vz:Math.cos(a)*v,size,thin:paper==='shell'||paper==='cut',roll:r()*6,pitch:r()*3,spin:(r()-.5)*10,color:pal[(i+(paper==='glide'?Math.abs(e.variant)%pal.length:0))%pal.length]})}}
 function update(runtime:Runtime,scene:T.Scene,camera:T.Camera){const s=runtime.state,t=s.tick;low=deviceLow||runtime.quality==='low';bits.setLow(low);
  if(epoch!==s.epoch||t<lastTick){epoch=s.epoch;lastTick=-1;lastId=-1;marks=[];hist=[];prevAction=-1;bits.clear();ht=tp=wick=null;wake=[];bitRake=-99;glideSamples=[];glideRails=[[],[]];hem=[null,null];glideSequence=0;nextGlide=nextFlake=-1;heldCatch=null;heldAction=-1;palms=[null,null]}
  group.visible=s.playing;if(!s.playing)return;const newTick=t!==lastTick;
  if(newTick){for(const e of s.events){if(e.epoch!==epoch||e.id<=lastId)continue;lastId=e.id;const age=t-e.tick;if(age>(e.fieldCutDamage?35:27)||age<0)continue;if(e.kind==='hurt'&&s.events.some(q=>q.kind==='interrupt'&&q.epoch===e.epoch&&q.tick===e.tick&&q.source===e.source&&q.target===e.target))continue;
    if(e.kind==='break'&&e.target==='world'&&e.targetId&&s.events.some(v=>v.tick===e.tick&&v.kind==='cover-crash'&&v.sourceId===e.targetId))continue;
    const robe=a017Skin(scene,e);if(robe){
      // Use only the actually presented pose at the hit tick. A delayed callback must not
      // turn a later pass of the blade into proof of an earlier impact.
      const seen=t===e.tick?witness(robe,e,scene.getObjectByName('moss.hero.knife.hilt'),scene.getObjectByName('moss.hero.knife.tip')):null;
      if(seen){marks.push({e:{...e},t:e.tick,robe:seen});if(marks.length>18)marks.shift()}continue;
    }
    if(e.kind==='blade-cover'){if(coverNib(e)){marks.push({e:{...e},t:e.tick});if(marks.length>22)marks.shift();}continue;}
    if(e.kind==='cover-crash'&&e.source==='world'&&e.targetId==='moss-roller'){marks.push({e:{...e},t:e.tick});if(marks.length>22)marks.shift();continue;}
    if((e.kind==='hurt'&&e.target==='hero')||(e.source==='hero'&&(e.kind==='parry'||e.kind==='tide-parry'||e.kind==='dodge')))heldCatch=null;
    if(e.kind==='block'&&e.source==='hero'&&e.target==='boss'){
      // In this contract SOURCE is the defender. Never collect a foe shell as the hero's block.
      // A cluster of intercepted rounds is one loaded sheet, not four pastel hit stars.
      heldCatch={...e};heldAction=s.hero.actionId;
    }else if(e.kind==='hit'||e.kind==='hurt'||e.kind==='parry'||e.kind==='block'||e.kind==='interrupt'||e.kind==='slam'){
      marks.push({e:{...e},t:e.tick});if(marks.length>18)marks.shift();const kind=e.kind==='parry'||e.kind==='block'?'shell':e.kind==='interrupt'?'fold':e.kind==='slam'?'ground':'hit';scatter(e,kind==='shell'?(low?1:2):kind==='fold'?(low?3:6):kind==='ground'?(low?4:7):low?2:4,kind)}
    else if(e.kind==='wind-start'||e.kind==='wind-release'||e.kind==='reflect-contact'||e.kind==='wind-contact'||e.kind==='tide-parry'||e.kind==='reflect'||e.kind==='heavy-start'||e.kind==='heavy-impact'||e.kind==='break'||e.kind==='ember-start'||e.kind==='ember-contact'||e.kind==='glide-start'||e.kind==='glide-end'||e.kind==='updraft'){
      marks.push({e:{...e},t:e.tick});if(marks.length>22)marks.shift();
      const k=e.kind;if(k==='wind-contact')scatter(e,low?2:4,'wind');else if(k==='reflect-contact')scatter(e,low?2:3,'shell');else if(k==='break')scatter(e,low?4:6,'shatter');
      else if(k==='ember-contact')scatter(e,low?1:3,'ember');else if(k==='heavy-impact')scatter(e,low?2:4,'ground');else if(k==='glide-start'||k==='glide-end')scatter(e,low?2:3,'glide');
    }
  }marks=marks.filter(m=>t-m.t<(m.e.fieldCutDamage?36:m.e.kind==='heavy-start'?14:20));}
  const boss=s.boss,active=boss?.phase==='active',extra=s.adds?.[0];
  function realTell(gauge:ReturnType<typeof floorGauge>,foe:typeof boss,cue:CombatCue|null){
   // Never revive a canceled tell from old render history. The optional secondary
   // is physically independent: guard, roller, pincer, or ranged release can have
   // completely different live windows, even in the same captured scene.
   if(!foe||!cue||cue.lane||s.mode!=='arena'||foe.hp<=0||foe.phase!=='windup'&&foe.phase!=='active'){gauge.draw(null,false,20);return null;}
   const first=cue.activeFirst??(cue.kind==='slam'?RULE.slamImpact:RULE.sweepFirst),last=cue.activeLast??(cue.kind==='slam'?RULE.slamImpact:RULE.sweepLast),action=foe.phase==='active',tt=foe.phaseT;
   if(action&&tt>last){gauge.draw(null,false,20);return null;}const hot=action&&tt>=first&&tt<=last,yd=cue.sweepDirection;
   const ray=hot&&cue.kind==='sweep'&&yd!==undefined&&last>first?yd*(2*cl((tt-first)/(last-first))-1)*cue.halfAngle:20;
   // Secondary launchers publish a cone of possible shots, not area damage.
   const launchOnly=foe===extra&&cue.kind==='sweep'&&foe.look!=='scissor-crab';
   gauge.draw(cue,hot,ray,launchOnly);return cue;
  }
  bronze.draw(s.mode==='arena'&&boss?.id==='great-bell'&&boss.hp>0?s.bell:null);
  const lane=s.addCues?.[0];const rc=extra?.id==='moss-roller'&&extra.hp>0&&s.mode==='arena'&&lane?.lane&&
    (extra.phase==='windup'||extra.phase==='active'&&extra.phaseT>=(lane.activeFirst??0)&&extra.phaseT<=(lane.activeLast??extra.phaseDuration))?lane:null;
  roller.draw(rc?.lane,extra?.phase==='active',rc?.yaw,rc?.progress);
  const mq=realTell(floor,boss,s.cue),eq=realTell(otherFloor,extra??null,s.addCues?.[0]??null);
  const p=s.hero;if(!ht||!tp){ht=scene.getObjectByName('moss.hero.knife.hilt')||null;tp=scene.getObjectByName('moss.hero.knife.tip')||null}
  if(newTick){if(boss&&active&&mq?.kind==='sweep'&&mq.sweepDirection!==undefined&&boss.phaseT>=(mq.activeFirst??RULE.sweepFirst)&&boss.phaseT<=(mq.activeLast??RULE.sweepLast)){wick=wick||(boss.id?scene.getObjectByName('moss.foe.'+boss.id+'.strike'):scene.getObjectByName('moss.warden.lamp.wick'))||null;if(wick){const pos=wick.getWorldPosition(V());if(wake.length&&pos.distanceTo(wake[wake.length-1].p)>1.45)wake=[];wake.push({p:pos,t})}}else wake=[];wake=wake.filter(v=>t-v.t<4);if(prevAction!==p.actionId){hist=[];prevAction=p.actionId}const at=p.progress*RULE.heroAttack;if(p.phase==='attack'&&at>=4.5&&at<=14.5&&ht&&tp){const h=ht.getWorldPosition(V()),tip=tp.getWorldPosition(V());if(h.distanceTo(tip)>.11&&h.distanceTo(tip)<2.4){const prev=hist[hist.length-1];if(prev&&prev.tip.distanceTo(tip)>1.2)hist=[];hist.push({tick:t,h,tip});if(hist.length>7)hist.shift();if(at>=7&&at<10&&t-bitRake>9&&prev&&tip.distanceTo(prev.tip)>.095){bitRake=t;scatter({id:p.actionId*11+t,tick:t,epoch,kind:'swing',source:'hero',target:null,x:tip.x,y:tip.y,z:tip.z,nx:Math.sin(p.attackYaw),nz:Math.cos(p.attackYaw),variant:p.variant},1,'cut')}}}
    if(p.phase==='dodge'||p.phase==='hurt'||p.phase==='dead')hist=[];hist=hist.filter(v=>t-v.tick<=6);
    const j=s.journey;if(j?.gliding&&j.travel==='glide'&&j.skills.includes('glide')){
     const alt=p.y;if(t>=nextGlide){nextGlide=t+2;const here=V(p.x,alt,p.z);
      if(glideSamples.length&&here.distanceToSquared(glideSamples[glideSamples.length-1])>2.25)glideSamples=[];glideSamples.push(here);if(glideSamples.length>5)glideSamples.shift();
      for(let i=0;i<2;i++){const side=i?'R':'L';hem[i]=hem[i]||scene.getObjectByName('moss.hero.cape.edge.'+side)||scene.getObjectByName('moss.hero.travel.glide.'+side)||null;
       if(hem[i]){const rail=glideRails[i],p=hem[i]!.getWorldPosition(V());if(rail.length&&p.distanceToSquared(rail[rail.length-1])>1.65)rail.length=0;rail.push(p);if(rail.length>5)rail.shift();}}}
     if(t>=nextFlake&&glideSamples.length>1){const a=glideSamples[glideSamples.length-1],b=glideSamples[0],sp=a.clone().sub(b);if(sp.lengthSq()>.014){sp.normalize();nextFlake=t+(low?14:10);
      const rail=glideRails[glideSequence%2],pt=rail[rail.length-1]||a;scatter({id:t,tick:t,epoch,kind:'glide-start',source:'hero',target:null,x:pt.x,y:pt.y,z:pt.z,nx:-sp.x,nz:-sp.z,variant:glideSequence++},1,'glide');}}
    }else{glideSamples=[];glideRails[0].length=glideRails[1].length=0;nextGlide=nextFlake=-1;}bits.frame(t);
  }
  ink.start();const j=s.journey,axes=cameraAxes(camera),crowded=(j?.projectiles.length??0)>9;
  // Real damaging moving objects come FIRST. Even on the small profile, optional marks
  // and ribbon decorations must not consume the vertex allocation ahead of a live shot.
  const glint=(who:typeof boss,cue:CombatCue|null)=>{if(!who||!cue||who.phase!=='windup')return;const mark=scene.getObjectByName(who.id?'moss.foe.'+who.id+'.strike':'moss.warden.lamp.wick');if(!mark)return;
    const o=mark.getWorldPosition(V()),d=V(Math.sin(cue.yaw),0,Math.cos(cue.yaw)),t=V(Math.cos(cue.yaw),0,-Math.sin(cue.yaw));const f=.39+.38*sm(cue.progress);
    for(const sg of [-1,1]){const a=o.clone().addScaledVector(t,sg*.092),u=o.clone().addScaledVector(t,sg*.130).addScaledVector(d,-.12);a.y+=.045;u.y+=.113;beam(ink,a,u,.023,'#c88b52',f,axes.N);}};
  glint(boss,mq);glint(extra??null,eq);
  if(j)for(const shot of j.projectiles)if(shot.ttl>0)liveShot(ink,shot,axes.X,axes.Y,axes.N,low,crowded);
  const floorProbe=j?.region==='land'?(x:number,z:number)=>{const at={x,z};return signedLand(ARCHIPELAGO[j.island],at)<=.015?groundHeight(j.island,at):null}:undefined;
  // GP02: two pencil cuts bracket the true prospective landing center during a held
  // charge. No radius/filled promise, emitter, attack-side guess, or damage event.
  const aim=s.chargeAim;if(aim&&p.phase==='charge'&&p.grounded&&p.hp>0){
   const f=V(Math.sin(aim.yaw),0,Math.cos(aim.yaw)),lat=V(f.z,0,-f.x),at=V(aim.x,aim.y+.034,aim.z);
   for(const sg of [-1,1]){const a=at.clone().addScaledVector(lat,sg*.198).addScaledVector(f,-.114),b=at.clone().addScaledVector(lat,sg*.105).addScaledVector(f,.015);
    if(floorProbe){const aY=floorProbe(a.x,a.z),bY=floorProbe(b.x,b.z);if(aY===null||bY===null)continue;a.y=aY+.034;b.y=bY+.034;}
    beam(ink,a,b,.058,'#556961',.90,V(0,1,0));beam(ink,a,b,.022,'#bdccab',.95,V(0,1,0));}}
  for(const m of marks){const e=m.e,k=e.kind,age=t-e.tick,pt=V(e.x,e.y,e.z),yaw=Math.atan2(e.nx,e.nz),r=e.radius??0;
   const occult=e.skillCoverMask??0,atFloor=occult?(x:number,z:number)=>exposed(e,{x,z},occult)?0:null:floorProbe;
   if(e.fieldCutDamage){const target=s.boss?.id===e.targetId?s.boss:s.adds?.find(foe=>foe.id===e.targetId);if(target)landedInk(ink,e,age,target,axes);}
   if(m.robe)drawRobeWitness(ink,m.robe,age);else if(k==='blade-cover')inkCoverNib(ink,e,age);else if(k==='cover-crash')rollerContact(ink,e,age,s.events.some(v=>v.kind==='break'&&v.tick===e.tick&&v.targetId===e.sourceId),low);
   else if(k==='wind-start'){if(age>=0&&age<7&&ht&&tp&&p.phase==='attack'){const h=ht.getWorldPosition(V()),tip=tp.getWorldPosition(V()),a=h.clone().lerp(tip,.41),b=h.clone().lerp(tip,.72);beam(ink,a,b,.029,'#8bb7ae',(.24+.50*age/7),axes.N);}}
   else if(k==='wind-release'){const reach=e.distance??r,half=e.halfAngle??0;if(reach>0&&half>0)windCut(ink,pt,yaw,reach,half,age,low,occult?(a,d)=>clearReach(e,Math.sin(a),Math.cos(a),d,occult)>=d-.00001:undefined);}
   else if(k==='wind-contact'){const d=V(e.nx,0,e.nz).normalize();
    pluckedCut(ink,pt,axes.X,axes.Y,axes.N,age,d);}
   else if(k==='tide-parry'){const projectile=s.events.some(x=>x.tick===e.tick&&x.kind==='reflect'&&Math.abs(x.x-e.x)<.001&&Math.abs(x.z-e.z)<.001);
    // Projectile parry supplies outward surface normal; the folded bracket basis
    // uses incoming travel. Ordinary melee catch already provides its impulse.
    const nx=projectile?-e.nx:e.nx,nz=projectile?-e.nz:e.nz;contact(ink,{e:{...e,kind:'parry',nx,nz},t:m.t},t,camera);returnCrest(ink,pt,axes.X,axes.Y,axes.N,{x:-nx,y:0,z:-nz},age,low);}
   else if(k==='parry'&&marks.some(q=>q.t===m.t&&q.e.kind==='tide-parry'))continue;
   else if(k==='reflect-contact'){if(age<=10){const f=1-sm((age-2)/8),o=pt.clone().addScaledVector(axes.N,.23);for(const sg of [-1,1]){const r=.088+.017*age,ca=o.clone().addScaledVector(axes.Y,sg*r),a=ca.clone().addScaledVector(axes.X,-.13),b=ca.clone().addScaledVector(axes.Y,sg*.06),c=ca.clone().addScaledVector(axes.X,.112);beam(ink,a,b,.037,'#b7d8c3',f,axes.N);beam(ink,b,c,.028,'#729a9b',f,axes.N);}}}
   else if(k==='reflect'){if(age<=9){const d=V(e.nx,0,e.nz).normalize(),a=pt.clone().addScaledVector(d,.16),b=pt.clone().addScaledVector(d,.43);beam(ink,a,b,.048,'#a2cabc',1-sm(age/9),axes.N);}}
   else if(k==='heavy-start'){if(age<13&&r>0&&p.phase==='attack'&&!s.events.some(v=>v.tick>e.tick&&v.kind==='interrupt'&&v.target==='hero')){const f=.35+.30*age/13;for(let i=0;i<8;i++){const an=i*Math.PI/4,a=V(pt.x+Math.sin(an)*r,pt.y+.037,pt.z+Math.cos(an)*r),b=V(pt.x+Math.sin(an+.23)*r,pt.y+.037,pt.z+Math.cos(an+.23)*r);if(floorProbe){const ya=floorProbe(a.x,a.z),yb=floorProbe(b.x,b.z);if(ya===null||yb===null)continue;a.y=ya+.044;b.y=yb+.044;}beam(ink,a,b,.038,'#b3a5b8',f,V(0,1,0));}}}
   else if(k==='heavy-impact'){if(r>0)shellShock(ink,pt,r,age,low,atFloor);}
   else if(k==='break'){const d=V(e.nx,0,e.nz),forward=axes.X.clone().multiplyScalar(d.dot(axes.X)).addScaledVector(axes.Y,d.dot(axes.Y));if(forward.lengthSq()<.001)forward.copy(axes.X);forward.normalize();splitMaterial(ink,pt,forward,V().crossVectors(axes.N,forward).normalize(),axes.N,age);}
   else if(k==='ember-start'){if(r>0)emberEcho(ink,pt,r,age,low,atFloor);}
   else if(k==='ember-contact'){touchedWick(ink,pt,axes.X,axes.Y,axes.N,age);}
   else if(k==='updraft'&&j?.gliding){if(age<=16){const f=1-sm((age-4)/12);for(const side of [-1,1]){const y=.03+age*.026,a=pt.clone().addScaledVector(axes.X,.30*side),z=pt.clone().addScaledVector(axes.X,.20*side);a.y+=y;z.y+=y+.25;beam(ink,a,z,.019,'#c9d6bd',f*.76,axes.N);}}}
   else if(k==='glide-end'){if(age<=8){const f=1-sm(age/8),side=V(Math.cos(yaw),0,-Math.sin(yaw));for(const n of [-1,1]){const a=pt.clone().addScaledVector(side,n*.12),b=pt.clone().addScaledVector(side,n*(.16+.023*age));a.y+=.031;b.y+=.031;beam(ink,a,b,.025,'#b5b99e',f*.8,V(0,1,0));}}}
   else contact(ink,m,t,camera);}
  if(j?.skills.includes('tide')&&p.phase==='guard'){
   // The foot-height pressure lip is exclusively a landed low bronze wave on a HELD
   // shield. Timed return, idle guard without contact, shell and body injury don't qualify.
   const m=heldCatch,age=m?t-m.tick:100;
   const load=m&&p.actionId===heldAction&&s.bell&&m.kind==='block'&&m.source==='hero'&&m.targetId==='great-bell'&&age>=0&&age<10&&m.y-p.y>=.14&&m.y-p.y<=.49?{point:m,age}:undefined;
   tideVeil(ink,p,p.yaw,cl((p.phaseT+1)/4),low,load);
  }
  if((p.phase==='guard'||heldCatch&&t-heldCatch.tick<=13&&['idle','walk'].includes(p.phase))&&p.hp>0){
   palms[0]=palms[0]||scene.getObjectByName('moss.hero.palm.L')||null;palms[1]=palms[1]||scene.getObjectByName('moss.hero.palm.R')||null;
   const age=heldCatch&&p.actionId===heldAction&&t-heldCatch.tick<=13?t-heldCatch.tick:-1;
   heldGuardLip(ink,p,p.yaw,palms.map(n=>n?n.getWorldPosition(V()):null),axes.N,age,age<0?{x:p.x,y:p.y+.77,z:p.z}:heldCatch!);
  }
  if(j?.skills.includes('ember')&&j.ember>0&&j.travel==='foot'&&p.hp>0){const o=V(p.x,p.y+1.69,p.z);emberCounter(ink,o,axes.X,axes.Y,j.ember,t);}
  if(j?.gliding)glideWake(ink,glideRails,axes.N);
  ribbon(ink,hist,t,low);if(wake.length>1){const n=axes.N;for(let k=1;k<wake.length;k++){const a=wake[k-1],b=wake[k];if(a.p.distanceTo(b.p)>.02){beam(ink,a.p,b.p,.035,'#a77841',.38*(k/wake.length),n);beam(ink,a.p,b.p,.015,'#f2c279',.79*(k/wake.length),n)}}}ink.end();lastTick=t;
 }
 return{group,update,dispose(){roller.dispose();bronze.dispose();floor.dispose();otherFloor.dispose();ink.dispose();bits.dispose();group.clear()}};
}
export function FieldFX({runtime}:SceneProps){const {gl,scene,camera}=useThree();const low=useMemo(()=>{const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;return coarse||gl.capabilities.maxTextures<12||gl.domElement.clientWidth<700},[gl]);const system=useMemo(()=>createSystem(low),[low]);useFrame(()=>system.update(runtime,scene,camera),0);useEffect(()=>()=>{system.dispose()},[system]);return <primitive object={system.group} dispose={null}/>}
