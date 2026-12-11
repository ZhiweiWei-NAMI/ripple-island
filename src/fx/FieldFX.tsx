import {echoBatWarning,echoBatField} from '../game/echo-bat';
import {bubbleShellWarning} from '../game/bubble-shell';
import {bellSkirtRebound,bellSkirtReceipt,drawBellSkirtSparks} from '../game/bell-skirt';
import {drawWindShieldSparks,windShieldReceipt,windShieldRebound} from '../game/wind-shield';
import {createThermalPaper} from './thermal-paper';
import {createWindInk} from './wind-ink';
import {chargeLanternSwirl,lanternSlamCue,lanternSwirlGLSL} from './lantern-gust-ink';
import {createLanternGustTrails} from './lantern-gust-trail';
import {createTideInk,isTideParry,tideReflect} from './tide-ink';
import {heldBreak,breakFlashAge} from './break-charge';
import {createBreakInk} from './break-ink';
import {makeHeavyTreadProbe} from './heavy-tread';
import {createEmberInk} from './ember-ink';
import {createArmorPaper} from './armor-paper';
import {coverNib,inkCoverNib} from './cover-nib';
import {a017Skin,witness,drawRobeWitness,trueRobeDamage,type RobeWitness} from './a017-surface';
import {useEffect,useMemo} from 'react';
import {useFrame,useThree} from '@react-three/fiber';
import {bellPaper} from './bell-paper';
import {chargeInk,releaseFraction,warningInkGLSL} from './warning-rim';
import {authoredWarningStrike,guideTip,warningGuideGLSL} from './warning-guide';
import {rollerPaper,rollerContact} from './roll-paper';
import * as T from 'three';
import {ARCHIPELAGO,groundHeight,signedLand} from '../islands/world';
import {crabReturnContact,crabReturnOrigin,createSkillInk} from './skill-ink';
import {createCrabReturnAfterimage} from './crab-return-afterimage';
import {makeInkLines,makeInkPalette,makeInkPoints,writeInkRange} from './frame-ink';
import {practiceTradeDraw} from '../game/practice-surfaces';
import {pairedMoonEdges,ORDINARY_CUT} from '../game/ordinary-geometry';
import {WORLD,FIELD,RULE, type CombatCue,type Feedback,type Runtime,type SceneProps} from '../game/contract';

/* A ground gauge is a shader on the actual XZ island, not a screen-space light.
   One deformed strip samples the real hilt/tip. No duplicate sword, sprite attack,
   postprocess or damage tests live here. All lifetimes use the simulator's 60-Hz tick. */
type P={x:number;y:number;z:number};
const YF=.027,cl=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v)),sm=(v:number)=>(v=cl(v),v*v*(3-2*v));
const rgb=makeInkPalette(), signs=[-1,1] as const;
const colorDark='#374c49',cream='#fff1d4',ivory='#f3ead2',brass='#efa45d',teal='#aad3c9';
const VX=`varying vec2 vXZ;void main(){vec4 wp=modelMatrix*vec4(position,1.);vXZ=wp.xz; gl_Position=projectionMatrix*viewMatrix*wp;}`;
const FK=`varying vec2 vXZ;uniform vec2 uFoot,uDir,uSideSlope,uLanternSwirl;uniform vec4 uCharge;uniform float uRadius,uDisc,uActive,uSafeX,uRay,uLaunch,uGuide,uArrived;
${warningInkGLSL}
${warningGuideGLSL}
${lanternSwirlGLSL}
void main(){vec2 rel=vXZ-uFoot;float len=length(rel), fw=dot(rel,uDir),side=dot(rel,vec2(uDir.y,-uDir.x));
 float d=len-uRadius;if(uDisc<.5)d=max(d,abs(side)*uSideSlope.x-fw*uSideSlope.y);d=max(d,uSafeX-vXZ.x);
 // Antialias only on the inside: no paint lies in the nominal safe area.
 float aa=clamp(fwidth(d)*.86,.004,.022);if(d>=0.)discard;
 float clip=1.-smoothstep(-aa,0.,d);
 float travel=uGuide,front=warningGuide(len,travel,aa,0.);
 float flood=1.-smoothstep(travel-.032,travel+.032,len);
 float hatch=abs(fract((fw+side*.62)*2.65)-.5);
 // Launch-only sectors forecast travel; hatching can never read as a disk of
 // instant damage. The actual moving object is still painted by liveShot.
 float hint=1.-smoothstep(.052,.105,hatch);
 float base=mix(uCharge.y+.125*front*(1.-uCharge.y/.68),.77*(uCharge.y+.105*front)*hint,uLaunch);
 vec3 wash=mix(warningPigment(uCharge.w),vec3(.255,.031,.040),flood*.17*uCharge.w);
 wash=mix(wash,vec3(.99,.370,.089),front*.71);
 float under=1.-smoothstep(.033,.045+aa,abs(d+.049));
 float edge=1.-smoothstep(.008,.022+aa,abs(d+.027));
 float key=(1.-smoothstep(.008,.022+aa,abs(d+.108)))*smoothstep(.23,.32,fract((fw+side*.43)*2.4));
 vec3 col;
 float alpha;
 if(uActive>.5){
  col=vec3(.87,.189,.025);alpha=mix(.285,.04,uLaunch);
  if(uDisc<.5){float a=atan(side,fw);float ray=(1.-smoothstep(.235,.285,abs(a-uRay)))*smoothstep(.15,.44,len)*(1.-smoothstep(uRadius-.09,uRadius,len));col=mix(col,vec3(.94,.307,.043),ray*.50);alpha+=.15*ray;}
 }else{col=wash;alpha=base;}
 // Printed into this actual ground cue: no extra mesh, bright overlay or new warning radius.
 if(uLanternSwirl.x>0.){
  float curl=lanternPaperCurl(rel,len,uRadius,uLanternSwirl.y,aa)*uLanternSwirl.x;
  vec3 slate=mix(vec3(.245,.080,.052),vec3(.064,.122,.107),uCharge.w);
  col=mix(col,slate,curl);
  alpha=max(alpha,.87*curl);
 }
 col=mix(col,vec3(.211,.055,.036),under);
 vec3 brick=mix(vec3(.99,.403,.072),vec3(1.,.609,.165),uActive);
 // Two ivory/brick accents only on the fixed inside seam, not the wash.
 col=mix(col,mix(brick,vec3(1.,.93,.78),.72*uCharge.z*(1.-uActive)),edge);
 col=mix(col,vec3(.96,.410,.088),key*.65);
 alpha=max(alpha,max(.74*under,max(.94*edge,.43*key)));
 // A single copper stitch joins the fixed seam at the first actual release.
 // This is not a third ivory pre-attack pulse and stays inside the same footprint.
 if(uArrived>.5){
  float arrive=warningTurnover(len,uGuide,aa);
  col=mix(col,vec3(1.,.445,.102),arrive*.88);alpha=max(alpha,.82*arrive);
 }
 gl_FragColor=vec4(col,clamp(alpha,0.,1.)*clip);
 #include <colorspace_fragment>
}`;
function floorGauge(){const outline=WORLD.arena.outline,shape=new T.Shape();outline.forEach(([x,z],i)=>i?shape.lineTo(x,-z):shape.moveTo(x,-z));shape.closePath();const geo=new T.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({name:'Moss · true amber ground footprint',uniforms:{uFoot:{value:new T.Vector2()},uSafeX:{value:FIELD.arenaSafeX},uRay:{value:0},uLaunch:{value:0},uGuide:{value:0},uArrived:{value:0},uDir:{value:new T.Vector2()},uSideSlope:{value:new T.Vector2()},uCharge:{value:new T.Vector4()},uLanternSwirl:{value:new T.Vector2()},uRadius:{value:1},uHalf:{value:1},uDisc:{value:1},uProgress:{value:0},uActive:{value:0}},vertexShader:VX,fragmentShader:FK,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,toneMapped:false});const mesh=new T.Mesh(geo,mat);mesh.name='fx.physical-ground-forewarning';mesh.position.y=YF;mesh.visible=false;mesh.renderOrder=2;
 let windId=-1,windSpan=0;
 return {mesh,draw(q:CombatCue|null,active:boolean,ray:number,launch=false,foe?:NonNullable<Runtime['state']['boss']>,first=0,calm=false,arrived=false,lantern=false){
   mesh.visible=!!q;if(!q){windId=-1;windSpan=0;mat.uniforms.uLanternSwirl.value.set(0,0);return}if(!foe)return;
   const u=mat.uniforms,disc=q.kind==='slam',c=disc?q.target:q.origin;
   if(foe.phase==='windup'){windId=foe.actionId;windSpan=foe.phaseDuration}
   else if(foe.actionId!==windId+1)windSpan=0;
   const span=windSpan+first,shown=foe.phase==='windup'?foe.phaseT:windSpan+foe.phaseT;
   const p=arrived||active?1:!windSpan?0:releaseFraction(Math.min(shown,span-1),span);
   u.uArrived.value=arrived?1:0;u.uGuide.value=guideTip(p,0,q.radius,arrived,.027);
   u.uFoot.value.set(c.x,c.z);u.uDir.value.set(Math.sin(q.yaw),Math.cos(q.yaw));u.uSideSlope.value.set(Math.cos(q.halfAngle),Math.sin(q.halfAngle));u.uRadius.value=Math.max(.01,q.radius);u.uHalf.value=q.halfAngle;u.uDisc.value=disc?1:0;u.uActive.value=active?1:0;u.uLaunch.value=launch?1:0;u.uRay.value=ray;u.uProgress.value=cl(q.progress);chargeInk(p,calm,u.uCharge.value);
   if(lantern)chargeLanternSwirl(p,q.yaw,calm,u.uLanternSwirl.value);else u.uLanternSwirl.value.x=0;
 },dispose(){geo.dispose();mat.dispose()}};}

function batch(max=4200){const g=new T.BufferGeometry(),po=new T.Float32BufferAttribute(new Float32Array(max*3),3),co=new T.Float32BufferAttribute(new Float32Array(max*4),4);po.setUsage(T.DynamicDrawUsage);co.setUsage(T.DynamicDrawUsage);g.setAttribute('position',po);g.setAttribute('color',co);g.setDrawRange(0,0);
 const uploadPos=writeInkRange(po),uploadColor=writeInkRange(co);
 const m=new T.MeshBasicMaterial({name:'Ink, chalk and mica strips',vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,depthTest:true,toneMapped:false});const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=6;let n=0;
 function vertex(p:P,c:T.Color,a:number){po.setXYZ(n,p.x,p.y,p.z);co.setXYZW(n,c.r,c.g,c.b,a);n++}
 function tri(a:P,b:P,c:P,col:string,opacity:number,ba=opacity,ca=opacity){if(n+3>max||Math.max(opacity,ba,ca)<.007)return;const tint=rgb(col);vertex(a,tint,opacity);vertex(b,tint,ba);vertex(c,tint,ca)}
 function quad(a:P,b:P,c:P,d:P,col:string,alpha:number,end=alpha){tri(a,b,c,col,alpha,alpha,end);tri(c,d,a,col,end,end,alpha)}
 return {mesh,tri,quad,start(){n=0},end(){g.setDrawRange(0,n);mesh.visible=n>0;if(n){uploadPos(n*3);uploadColor(n*4)}},dispose(){g.dispose();m.dispose()},get count(){return n}};
}
type Batch=ReturnType<typeof batch>;
function pieceGeo(){const g=new T.BufferGeometry();const A=[-.70,-.04,-.25],B=[-.16,.02,-.57],C=[.69,.04,-.17],D=[.52,-.04,.30],E=[-.38,-.07,.47],F=[-.04,.245,.015];const p:number[]=[],co:number[]=[];[[A,B,F,1],[B,C,F,1],[C,D,F,.76],[D,E,F,.67],[E,A,F,.84]].forEach(row=>{const pts=row.slice(0,3) as number[][],tone=row[3] as number;pts.forEach(v=>{p.push(...v);co.push(tone,tone,tone)})});g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('color',new T.Float32BufferAttribute(co,3));g.computeVertexNormals();return g;}
type Bit={live:boolean,t:number,life:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,thin:boolean,roll:number,pitch:number,spin:number,color:string};
function pieces(low:boolean){const cap=low?28:56,g=pieceGeo();const mat=new T.MeshBasicMaterial({name:'Pooled folded paper',side:T.DoubleSide,vertexColors:true,toneMapped:false,depthWrite:true});const mesh=new T.InstancedMesh(g,mat,cap);mesh.name='fx.recycled-folded-shreds';mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;mesh.renderOrder=1;// Three lazily creates the tint attribute on the first setColorAt. Warm
 // that fixed-capacity buffer outside of the first real hit frame.
 mesh.setColorAt(0,rgb('#ffffff'));
 const colors=mesh.instanceColor!,uploadMatrices=writeInkRange(mesh.instanceMatrix),uploadColors=writeInkRange(colors);
 const obj=new T.Object3D(),particles=Array.from({length:cap},():Bit=>({live:false,t:0,life:0,x:0,y:0,z:0,vx:0,vy:0,vz:0,size:0,thin:false,roll:0,pitch:0,spin:0,color:'#ffffff'}));let cursor=0,limit=cap;
 function emit(t:number,life:number,x:number,y:number,z:number,vx:number,vy:number,vz:number,size:number,thin:boolean,roll:number,pitch:number,spin:number,color:string){
  const b=particles[cursor++%limit];b.t=t;b.life=life;b.x=x;b.y=y;b.z=z;b.vx=vx;b.vy=vy;b.vz=vz;b.size=size;b.thin=thin;b.roll=roll;b.pitch=pitch;b.spin=spin;b.color=color;b.live=true;
 }
 function frame(t:number){let count=0;for(const b of particles){if(!b.live)continue;let s=(t-b.t)/60;if(s<0)continue;if(s>b.life){b.live=false;continue}const gravity=10.6,land=(b.vy+Math.sqrt(Math.max(0,b.vy*b.vy+2*gravity*Math.max(0,b.y-.018))))/gravity,j=Math.min(s,land),rest=Math.max(0,s-land),drag=j*(1-.43*j),glide=rest>0?.018*(1-Math.exp(-rest*12)):0;
  const alphaScale=cl((b.life-s)/.105),size=b.size*Math.sqrt(alphaScale);obj.position.set(b.x+b.vx*(drag+glide),Math.max(.019,b.y+b.vy*j-.5*gravity*j*j),b.z+b.vz*(drag+glide));obj.rotation.set(b.pitch*.6+j*b.spin*.45,b.roll+j*b.spin,b.pitch+j*b.spin*.83);if(rest>0){obj.rotation.x*=1-sm(rest/.08);obj.rotation.z*=1-sm(rest/.08)}obj.scale.set(size,b.thin?size*.27:size*.72,b.thin?size*.19:size*.75);obj.updateMatrix();mesh.setMatrixAt(count,obj.matrix);mesh.setColorAt(count,rgb(b.color));count++}
  mesh.count=count;mesh.visible=count>0;if(count){uploadMatrices(count*16);uploadColors(count*3);}}
 return {mesh,emit,frame,setLow(yes:boolean){const next=yes?Math.min(28,cap):cap;if(next!==limit){limit=next;for(let i=limit;i<cap;i++)particles[i].live=false}},clear(){for(const b of particles)b.live=false;mesh.count=0;cursor=0},dispose(){g.dispose();mat.dispose();mesh.dispose()}};
}
type Trail={tick:number;h:T.Vector3;tip:T.Vector3};type Mark={e:Feedback|null,t:number,robe?:RobeWitness};
type ScatterKind='cut'|'hit'|'shell'|'fold'|'ground'|'glide'|'wind'|'shatter'|'ember';
const ordinaryPaper=['#ddbe85','#b59868','#c4bd87','#858d69'];
const shardHues:Record<ScatterKind,readonly string[]>={
 shell:['#9ab5af','#c1d1bf','#719696'],cut:['#d0d3b6','#b8c3ab'],glide:['#7b9e70','#b8cec3','#a097a7','#b9745f','#d6b675'],
 wind:['#92bfb5','#c6d7b8','#a4ccbd'],shatter:['#9b869e','#cbc0b7','#715c79','#a7a59a'],ember:['#b66551','#d7926a','#896758'],ground:['#8c866c','#a99e7f','#b1a48a'],hit:ordinaryPaper,fold:ordinaryPaper,
};
function createSystem(deviceLow:boolean){
 let low=deviceLow;
 const {beam,stroke}=makeInkLines(),{pluckedCut,heldGuardLip,splitMaterial,glideWake,liveShot,crabContactInk,touchedWick}=createSkillInk(stroke);
 const thermalPaper=createThermalPaper(),lanternTrails=createLanternGustTrails();
 const points=makeInkPoints(40),{set:V,copy}=points, groundNormal=new T.Vector3(0,1,0);
 const axes={X:new T.Vector3(),Y:new T.Vector3(),N:new T.Vector3()};
 const ribbonView:Trail[]=[];
function railTip(tip:T.Vector3,dir:T.Vector3,w:number,width:number){return copy(tip).addScaledVector(dir,.028+w*width);}
function ribbon(batch:Batch,history:Trail[],tick:number,low:boolean){if(history.length<2)return;const maxAge=low?4:5.1;const keep=ribbonView;keep.length=0;for(const q of history)if(tick-q.tick<=maxAge&&q.tick<=tick)keep.push(q);if(keep.length<2)return;let length=0;for(let i=1;i<keep.length;i++)length+=keep[i].tip.distanceTo(keep[i-1].tip);if(length<.094)return;const power=cl((length-.065)/.64);
 for(let i=1;i<keep.length;i++){const a=keep[i-1],b=keep[i];if(a.tip.distanceTo(b.tip)>.97||b.tick-a.tick>3)continue;points.rewind();
 const k0=cl(1-(tick-a.tick)/maxAge),k1=cl(1-(tick-b.tick)/maxAge);
 const dirA=V().subVectors(a.h,a.tip).normalize(),dirB=V().subVectors(b.h,b.tip).normalize();
 const wA=(.013+.075*Math.sin(Math.PI*.80*k0))*power,wB=(.013+.075*Math.sin(Math.PI*.80*k1))*power;
 const outerA=railTip(a.tip,dirA,wA,0),outerB=railTip(b.tip,dirB,wB,0),innerA=railTip(a.tip,dirA,wA,1),innerB=railTip(b.tip,dirB,wB,1);batch.quad(outerA,innerA,innerB,outerB,'#e7e3c7',.76*sm(k0),.95*sm(k1));
 batch.quad(outerA,railTip(a.tip,dirA,wA,.22),railTip(b.tip,dirB,wB,.22),outerB,'#fff8e5',.8*sm(k0),.97*sm(k1));
 batch.quad(innerA,railTip(a.tip,dirA,wA,1.14),railTip(b.tip,dirB,wB,1.14),innerB,'#526363',.43*sm(k0),.60*sm(k1));
 if(!low&&i<keep.length-1&&k0<.65&&power>.42){batch.quad(railTip(a.tip,dirA,wA,1.67),railTip(a.tip,dirA,wA,1.86),railTip(b.tip,dirB,wB,1.86),railTip(b.tip,dirB,wB,1.67),'#d5dcca',.28*sm(k0),.37*sm(k1))}}
}
function contact(batch:Batch,m:Mark,now:number){const age=now-m.t;if(age<0||age>19||!m.e)return;points.rewind();const e=m.e,k=e.kind,P=V(e.x,e.y,e.z),{X,Y,N}=axes;const inward=e.source==='hero'&&e.target==='boss'&&(k==='hit'||k==='interrupt')?-1:1;const worldDir=V(inward*e.nx,0,inward*e.nz),forward=copy(X).multiplyScalar(worldDir.dot(X)).addScaledVector(Y,worldDir.dot(Y));if(forward.lengthSq()<.003)forward.copy(X);forward.normalize();const up=V().crossVectors(N,forward).normalize();// The geometric hit is a contact on a game collider, not the visible front of a
 // paper figure. Bias only along the camera ray to stop a coat/lamp hiding the
 // same projected anchor. Solid world surfaces still depth-test normally.
 const shell=k==='parry'||k==='block';const zContact=shell?.44:k==='slam'?0:.26;
 const vec=(x:number,y:number,depth=0)=>copy(P).addScaledVector(forward,x).addScaledVector(up,y).addScaledVector(N,depth+zContact);
 if(e.windShieldFace!==undefined&&drawWindShieldSparks(e,age,(x,y,xx,yy,w,c,a)=>beam(batch,vec(x,y),vec(xx,yy),w,c,a,N)))return;
 if(e.bellSkirtFace!==undefined&&drawBellSkirtSparks(e,age,(x,y,xx,yy,w,c,a)=>beam(batch,vec(x,y),vec(xx,yy),w,c,a,N)))return;
 if(k==='hit'||k==='hurt'){
  if(age>9)return;const f=1-sm((age-3)/6),press=.077*Math.sin(cl((age+.45)/8)*Math.PI);const shade=k==='hit'?'#554831':'#694d47',light=k==='hit'?cream:'#e2b29b';
  // A directional crumple. Dark furrow remains legible on the pale lantern tunic.
  const lip=creases;lip.length=5;lip[0]=vec(-.099,-.192);lip[1]=vec(.024,-.128);lip[2]=vec(.077+press,.008);lip[3]=vec(-.017,.103);lip[4]=vec(-.132,.158);for(let i=1;i<lip.length;i++)beam(batch,lip[i-1],lip[i],.047,shade,f*.97,N);
  for(let i=1;i<lip.length;i++)beam(batch,lip[i-1],lip[i],.021,'#d6a456',f*.98,N);
  if(k==='hit'&&age<8){const q=cl((age+.5)/7),axis=vec(-.04+.105*q,.018),end=vec(.14+.15*q,.072+.054*q);
   beam(batch,axis,end,.049,'#625239',f*.98,N);beam(batch,axis,end,.022,'#d8a259',f*.97,N);}
  if(age<6){batch.tri(vec(-.269,-.048),vec(.132,.008),vec(-.087,.068),shade,f);batch.tri(vec(-.200,-.042),vec(.128,.008),vec(-.074,.043),brass,f);batch.tri(vec(-.143,-.021),vec(.110,.008),vec(-.04,.025),light,f);if(age<4){beam(batch,vec(-.095,.095),vec(-.211,.143),.021,cream,f*.91,N)}}
 }else if(shell){
  if(age>14)return;const par=k==='parry',f=1-sm((age-(par?5:3))/(par?9:8)),d=sm((age+.55)/3),h=par?.335:.225;
  // The hinge itself stays on the real hit; two cut sides belly OUT toward
  // the incoming attack, safely outside the silhouette rather than through it.
  const outer=creases,inner=internalCreases;outer.length=8;
  outer[0]=vec(-.302,-h*.92);outer[1]=vec(-.178,-h*.88);outer[2]=vec(-.067,-h*.46);outer[3]=vec(.015+.024*d,-.041);
  outer[4]=vec(.018+.024*d,.047);outer[5]=vec(-.063,h*.50);outer[6]=vec(-.165,h*.90);outer[7]=vec(-.271,h);
  if(par){
   inner[0]=vec(-.235,-h*.87);inner[1]=vec(-.132,-h*.72);inner[2]=vec(-.045,-h*.34);inner[3]=vec(.014+.020*d,.019);
   inner[4]=vec(-.049,h*.39);inner[5]=vec(-.124,h*.72);inner[6]=vec(-.217,h*.87);
  }
  const color=par?'#a2e0d8':'#c5bca0',edge=par?'#315862':'#625d4e';
  for(let i=1;i<outer.length;i++)beam(batch,outer[i-1],outer[i],par?.071:.052,edge,f,N);
  if(!par){const crush=.047*Math.sin(Math.PI*cl((age+.8)/7));const hinge=vec(.072+crush,.005),upper=vec(-.135,.216),lower=vec(-.131,-.229);
   batch.quad(upper,vec(-.047,.155),hinge,vec(-.123,-.008),'#8b886d',f*.96);batch.tri(vec(-.123,-.008),hinge,lower,'#b5b499',f);beam(batch,upper,hinge,.035,'#dbd6b7',f,N);beam(batch,hinge,lower,.033,'#6e735f',f,N);}
  if(par){batch.tri(outer[0],outer[2],vec(-.099,-h*.46),'#709d9a',f);batch.tri(outer[7],outer[5],vec(-.115,h*.45),'#709d9a',f);for(let i=1;i<inner.length;i++)beam(batch,inner[i-1],inner[i],.022,'#e0eee0',f*.92,N);}
  for(let i=1;i<outer.length;i++)beam(batch,outer[i-1],outer[i],par?.035:.021,color,f,N);
  if(par&&age<8){const lift=.12*sm((age+.9)/8);const v=(x:number,y:number)=>vec(x-lift,y+lift*.31);batch.quad(v(-.114,.017),v(-.174,.063),v(-.353,.097),v(-.221,.031),'#5a8383',f);batch.tri(v(-.143,.038),v(-.341,.095),v(-.208,.061),'#ddeddd',f);}
 }else if(k==='interrupt'){
  if(age>16)return;const f=1-sm((age-7)/9),sep=.031+.207*sm((age+.5)/5);for(const sign of signs){const v=(x:number,y:number)=>vec(x,sign*(y+sep));batch.quad(v(-.275,-.031),v(-.044,-.057),v(.192,.020),v(.067,.051),'#43564e',f);batch.tri(v(-.231,-.035),v(-.042,-.038),v(.167,.022),'#ddd184',f);beam(batch,v(-.228,-.025),v(-.063,-.037),.024,'#ecda99',f,N)}
 }else if(k==='slam'){
  // A contact ripple at the enemy's real landing, never a replacement hitbox or a false danger ring.
  if(age>8)return;const f=(1-age/9)*.60;for(let i=0;i<3;i++){const a=.35+i*2.1,r=.1+.032*age;const p0=V(P.x+Math.cos(a)*r,.031,P.z+Math.sin(a)*r),p1=V(P.x+Math.cos(a+.36)*r,.031,P.z+Math.sin(a+.36)*r);beam(batch,p0,p1,.032,'#827b5f',f,groundNormal);}}
}
 const calm=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;const group=new T.Group();group.name='Moss.Typed.FieldFX';const floor=floorGauge(),otherFloor=floorGauge(), ink=batch(low?2400:4100), wind=createWindInk(),tide=createTideInk(), breaking=createBreakInk(), embers=createEmberInk(), armorPaper=createArmorPaper(), bits=pieces(low),bronze=bellPaper(floor.mesh),roller=rollerPaper(floor.mesh);otherFloor.mesh.name='fx.second-foe-commitment';group.add(floor.mesh,otherFloor.mesh,bronze.mesh,roller.mesh,bits.mesh,ink.mesh);
 let heldCatch:Feedback|null=null,heldAction=-1;
 const palms:(T.Object3D|null)[]=[null,null],grips:(T.Vector3|null)[]=[null,null],gripStore=[new T.Vector3(),new T.Vector3()];
 const quietGuardPoint=new T.Vector3(),creases:T.Vector3[]=new Array(8),internalCreases:T.Vector3[]=new Array(7);
 let lastId=-1,epoch=-999,lastTick=-1,prevAction=-1,bitRake=-99;
 let ht:T.Object3D|null=null,tp:T.Object3D|null=null,wick:T.Object3D|null=null;
 // Storage for points that survive this frame is separate. Each ring has
 // one slot outside its live window, so sampling never overwrites the previous tip.
 const hist:Trail[]=[], trailSlots=Array.from({length:8},()=>({tick:0,h:new T.Vector3(),tip:new T.Vector3()}));
 const wake:{p:T.Vector3,t:number}[]=[],wakeSlots=Array.from({length:5},()=>({p:new T.Vector3(),t:0}));
 const glideSamples:T.Vector3[]=[],glideRails:T.Vector3[][]=[[],[]],hem:(T.Object3D|null)[]=[null,null];
 const glideSlots=Array.from({length:3},()=>Array.from({length:6},()=>new T.Vector3())),glideWrite=[0,0,0];
 let trailWrite=0,wakeWrite=0,nextGlide=-1,nextFlake=-1,glideSequence=0;
 const marks:Mark[]=[],freeMarks=Array.from({length:23},():Mark=>({e:null,t:0}));
 function retire(m:Mark){m.e=null;m.robe=undefined;freeMarks.push(m);}
 function addMark(e:Feedback,cap:number,robe?:RobeWitness){
  // This receipt is finalized in the simulation step before making the frame
  // available to the view; holding it doesn't edit or extend the game queue.
  const m=freeMarks.pop()!;m.e=e;m.t=e.tick;m.robe=robe;
  marks.push(m);if(marks.length>cap)retire(marks.shift()!);
 }
 function pruneMarks(t:number){
  let keep=0;
  for(let i=0;i<marks.length;i++){
   const m=marks[i],e=m.e!;
   if(t-m.t<(e.fieldCutDamage?36:e.kind==='heavy-start'?14:20))marks[keep++]=m;else retire(m);
  }
  marks.length=keep;
 }
 let floorIsland:NonNullable<Runtime['state']['journey']>['island']='morning-moss';
 const floorPoint={x:0,z:0};
 function probeLand(x:number,z:number){floorPoint.x=x;floorPoint.z=z;return signedLand(ARCHIPELAGO[floorIsland],floorPoint)<=.015?groundHeight(floorIsland,floorPoint):null;}
 const breakFloor=makeHeavyTreadProbe(()=>floorIsland,probeLand);
 const flyingPoint:Feedback={id:0,tick:0,epoch:0,kind:'swing',source:'hero',target:null,x:0,y:0,z:0,nx:0,nz:0,variant:0};
 function flyingPaper(id:number,tick:number,x:number,y:number,z:number,nx:number,nz:number,variant:number,paper:'cut'|'glide'){
  const q=flyingPoint;q.id=id;q.tick=tick;q.epoch=epoch;q.kind=paper==='cut'?'swing':'glide-start';
  q.x=x;q.y=y;q.z=z;q.nx=nx;q.nz=nz;q.variant=variant;scatter(q,1,paper);
 }
 let random=1;
 const r=()=>{random^=random<<13;random^=random>>>17;random^=random<<5;return(random>>>0)/4294967296;};
 function scatter(e:Feedback,count:number,paper:ScatterKind){
  random=((e.id+17)*1640531513|0)||1;const height=Math.max(.03,e.y),pal=e.targetId==='purple-fold-wall'&&paper==='ground'?['#9c968e','#b3ada4','#c8bfb2']:shardHues[paper];
  const inside=e.source==='hero'&&e.target==='boss'&&(e.kind==='hit'||e.kind==='interrupt');const base=Math.atan2(e.nx,e.nz)+((paper==='shell'||inside)?Math.PI:0);
  const shift=paper==='glide'?Math.abs(e.variant)%pal.length:0;
  for(let i=0;i<count;i++){
   const a=base+(r()-.5)*(paper==='ground'?5.5:paper==='fold'?2.45:1.58),v=paper==='cut'?.25+.34*r():paper==='glide'?.36+.54*r():.48+1.15*r();
   const size=paper==='cut'?.045+.04*r():paper==='fold'?.10+.085*r():paper==='shell'?.038+.044*r():paper==='ground'?.065+.08*r():.062+.064*r();
   const life=paper==='cut'?.155+.07*r():paper==='glide'?.90+.18*r():paper==='shell'?.21+.05*r():paper==='fold'?.55+.16*r():.42+.14*r();
   const vy=paper==='cut'?.06+.24*r():paper==='glide'?.25+.64*r():paper==='shell'?.33+.5*r():.75+1.35*r();
   bits.emit(e.tick,life,e.x,height,e.z,Math.sin(a)*v,vy,Math.cos(a)*v,size,paper==='shell'||paper==='cut',r()*6,r()*3,(r()-.5)*10,pal[(i+shift)%pal.length]);
  }
 }
  function realTell(gauge:ReturnType<typeof floorGauge>,s:Runtime['state'],foe:Runtime['state']['boss'],cue:CombatCue|null,quiet:boolean){
   // Never revive a canceled tell from old render history. The optional secondary
   // is physically independent: guard, roller, pincer, or ranged release can have
   // completely different live windows, even in the same captured scene.
   if(!foe||!cue||cue.lane||s.mode!=='arena'||foe.hp<=0||foe.phase!=='windup'&&foe.phase!=='active'){gauge.draw(null,false,20);return null;}
   const first=cue.activeFirst??(cue.kind==='slam'?RULE.slamImpact:RULE.sweepFirst),last=cue.activeLast??(cue.kind==='slam'?RULE.slamImpact:RULE.sweepLast),action=foe.phase==='active',tt=foe.phaseT;
   const floorStrike=cue.kind==='slam',landing=action&&floorStrike&&tt>=first;
   const hitAt=landing?authoredWarningStrike(s.events,s.tick-(tt-first),s.epoch,'slam',cue.target):-1;
   const landed=hitAt===s.tick;
   // A primary slam may reach its nominal active slot before its feet are down.
   // Only the actual landing consumes this disk. A missed landing never paints a
   // false impact; unused forecasts disappear with the committed actor or cue.
   if(action&&(floorStrike
     ? landing&&!landed&&(hitAt>=0||foe.grounded&&foe.y<.07)
     : tt>last)){gauge.draw(null,false,20);return null;}
   const hot=floorStrike?landed:action&&tt>=first&&tt<=last,arrived=floorStrike?landed:hot&&tt===first,yd=cue.sweepDirection;
   const ray=hot&&cue.kind==='sweep'&&yd!==undefined&&last>first?yd*(2*cl((tt-first)/(last-first))-1)*cue.halfAngle:20;
   // Secondary launchers publish a cone of possible shots, not area damage.
   const launchOnly=foe===s.adds?.[0]&&cue.kind==='sweep'&&foe.look!=='scissor-crab';
   gauge.draw(cue,hot,ray,launchOnly,foe,first,quiet,arrived,lanternSlamCue(s,foe,cue));return cue;
  }
  function glint(scene:T.Scene,who:Runtime['state']['boss'],cue:CombatCue|null){if(!who||!cue||who.phase!=='windup')return;const mark=scene.getObjectByName(who.id?'moss.foe.'+who.id+'.strike':'moss.warden.lamp.wick');if(!mark)return;
    points.rewind();const o=mark.getWorldPosition(V()),d=V(Math.sin(cue.yaw),0,Math.cos(cue.yaw)),t=V(Math.cos(cue.yaw),0,-Math.sin(cue.yaw));const f=.39+.38*sm(cue.progress);
    for(const sg of signs){const a=copy(o).addScaledVector(t,sg*.092),u=copy(o).addScaledVector(t,sg*.130).addScaledVector(d,-.12);a.y+=.045;u.y+=.113;beam(ink,a,u,.023,'#c88b52',f,axes.N);}}
 function update(runtime:Runtime,scene:T.Scene,camera:T.Camera){const s=runtime.state,t=s.tick;low=deviceLow||runtime.quality==='low';bits.setLow(low);
  if(epoch!==s.epoch||t<lastTick){epoch=s.epoch;lastTick=-1;lastId=-1;while(marks.length)retire(marks.pop()!);hist.length=ribbonView.length=0;prevAction=-1;bits.clear();wind.reset();breaking.reset();embers.reset();armorPaper.reset();ht=tp=wick=null;wake.length=0;bitRake=-99;glideSamples.length=glideRails[0].length=glideRails[1].length=0;hem[0]=hem[1]=null;glideSequence=trailWrite=wakeWrite=0;glideWrite[0]=glideWrite[1]=glideWrite[2]=0;nextGlide=nextFlake=-1;heldCatch=null;heldAction=-1;palms[0]=palms[1]=null}
  group.visible=s.playing;if(!s.playing)return;armorPaper.prepare(scene,s);const newTick=t!==lastTick;
  if(newTick){for(const e of s.events){if(e.epoch!==epoch||e.id<=lastId)continue;lastId=e.id;if(e.kind==='wind-release'){wind.begin(e);continue;}const age=t-e.tick;if(age>(e.fieldCutDamage?35:27)||age<0)continue;if(e.kind==='heavy-impact'){breaking.begin(e);continue;}
    if(e.kind==='ember-mark'){embers.mark(e);continue;}
    if(e.kind==='ember-start'){embers.start(e);continue;}
    if(e.kind==='break'&&e.armorBreak){armorPaper.take(scene,s,e);continue;}if(e.kind==='hurt'&&s.events.some(q=>q.kind==='interrupt'&&q.epoch===e.epoch&&q.tick===e.tick&&q.source===e.source&&q.target===e.target))continue;
    if(e.kind==='break'&&e.target==='world'&&e.targetId&&s.events.some(v=>v.tick===e.tick&&v.kind==='cover-crash'&&v.sourceId===e.targetId))continue;
    const robe=a017Skin(scene,e);if(robe){
      // Use only the actually presented pose at the hit tick. A delayed callback must not
      // turn a later pass of the blade into proof of an earlier impact.
      const seen=t===e.tick?witness(robe,e,scene.getObjectByName('moss.hero.knife.hilt'),scene.getObjectByName('moss.hero.knife.tip')):null;
      if(seen)addMark(e,18,seen);
      if(age<9&&trueRobeDamage(e)){
        // The pieces start at the solver's original contact, not a made-up
        // cloth patch or screen position. A skipped paint ages the same flight.
        const quiet=!!calm?.matches,len=Math.hypot(e.nx,e.nz),nx=e.nx/len,nz=e.nz/len,seed=e.id%7;
        for(let i=0;i<(quiet?1:2);i++){
          const side=quiet?0:i===0?-.52:.47,speed=quiet?.38:i===0?.90:1.20,vy=quiet?.32:i===0?.48:.59;
          const land=(vy+Math.sqrt(vy*vy+21.2*Math.max(0,e.y-.018)))/10.6;
          bits.emit(e.tick,Math.min(quiet?.54:.62,land+.065),e.x,e.y,e.z,
            nx*speed+nz*side,vy,nz*speed-nx*side,i===0?.146:.108,false,
            seed*.66+i*.94,.6+i*.93,quiet?1.35:(i===0?4.8:-5.7),i===0?'#a57045':'#dfac61');
        }
      }continue;
    }
    if(windShieldReceipt(e)||bellSkirtReceipt(e)){addMark(e,18);continue;} // Only gold paper, not generic gray shell shards.
    if(e.kind==='blade-cover'){if(coverNib(e)){addMark(e,22);if(e.targetId==='purple-fold-wall')scatter(e,low?2:3,'ground');}continue;}
    if(e.kind==='cover-crash'&&e.source==='world'&&e.targetId==='moss-roller'){addMark(e,22);continue;}
    if(e.kind==='cover-crash'&&e.sourceId==='great-bell'&&e.target==='world'){addMark(e,14);continue;}
    if((e.kind==='hurt'&&e.target==='hero')||(e.source==='hero'&&(e.kind==='parry'||e.kind==='tide-parry'||e.kind==='dodge')))heldCatch=null;
    if(e.kind==='block'&&e.source==='hero'&&e.target==='boss'){
      // In this contract SOURCE is the defender. Never collect a foe shell as the hero's block.
      // A cluster of intercepted rounds is one loaded sheet, not four pastel hit stars.
      heldCatch=e;heldAction=s.hero.actionId;
    }else if(e.kind==='hit'||e.kind==='hurt'||e.kind==='parry'||e.kind==='block'||e.kind==='interrupt'||e.kind==='slam'){
      addMark(e,18);const kind=e.kind==='parry'||e.kind==='block'?'shell':e.kind==='interrupt'?'fold':e.kind==='slam'?'ground':'hit';scatter(e,kind==='shell'?(low?1:2):kind==='fold'?(low?3:6):kind==='ground'?(low?4:7):low?2:4,kind)}
    else if(e.kind==='wind-start'||e.kind==='reflect-contact'||e.kind==='wind-contact'||e.kind==='tide-parry'||e.kind==='heavy-start'||e.kind==='break'||e.kind==='ember-contact'||e.kind==='glide-start'||e.kind==='glide-end'||e.kind==='updraft'){
      addMark(e,22);
      const k=e.kind;if(k==='wind-contact')scatter(e,low?2:4,'wind');else if(k==='reflect-contact')scatter(e,low?2:3,'shell');else if(k==='break')scatter(e,low?4:6,'shatter');
      else if(k==='ember-contact')scatter(e,low?1:3,'ember');else if(k==='glide-start'||k==='glide-end')scatter(e,low?2:3,'glide');
    }
  }pruneMarks(t);}
  const boss=s.boss,active=boss?.phase==='active',extra=s.adds?.[0];
  const bell=s.mode==='arena'&&boss?.id==='great-bell'&&boss.hp>0?s.bell:null;
  const rung=!!bell&&bell.phase==='wave'&&bell.age===1&&authoredWarningStrike(s.events,t,s.epoch,'bell-ring',bell.origin)===t;
  bronze.draw(bell?.phase === "wave" && bell.age >= 1 ? null : bell,!!calm?.matches,rung);
  const lane=s.addCues?.[0];const rc=extra?.id==='moss-roller'&&extra.hp>0&&s.mode==='arena'&&lane?.lane&&
    (extra.phase==='windup'||extra.phase==='active'&&extra.phaseT>=(lane.activeFirst??0)&&extra.phaseT<=(lane.activeLast??extra.phaseDuration))?lane:null;
  roller.draw(rc?.lane,extra?.phase==='active',rc?.yaw,rc?.progress);
  const quiet=!!calm?.matches,mq=realTell(floor,s,boss,s.cue,quiet),eq=realTell(otherFloor,s,extra??null,echoBatField(s,extra)?null:s.addCues?.[0]??null,quiet);
  const p=practiceTradeDraw(s);if(!ht||!tp){ht=scene.getObjectByName('moss.hero.knife.hilt')||null;tp=scene.getObjectByName('moss.hero.knife.tip')||null}
  if(newTick){
   if(boss&&active&&mq?.kind==='sweep'&&mq.sweepDirection!==undefined&&boss.phaseT>=(mq.activeFirst??RULE.sweepFirst)&&boss.phaseT<=(mq.activeLast??RULE.sweepLast)){
    wick=wick||(boss.id?scene.getObjectByName('moss.foe.'+boss.id+'.strike'):scene.getObjectByName('moss.warden.lamp.wick'))||null;
    if(wick){
     const next=wakeSlots[wakeWrite++%wakeSlots.length],pos=wick.getWorldPosition(next.p);
     if(wake.length&&pos.distanceTo(wake[wake.length-1].p)>1.45)wake.length=0;
     next.t=t;wake.push(next);
    }
   }else wake.length=0;
   let kept=0;for(const v of wake)if(t-v.t<4)wake[kept++]=v;wake.length=kept;
   if(prevAction!==p.actionId){hist.length=0;prevAction=p.actionId;}
   const at=p.progress*RULE.heroAttack;
   // Only the live ordinary edge writes fresh ink; inactive frames fade the
   // submitted history in place. A heavy release keeps its separate dress.
   const ordinary=p.phaseDuration===RULE.heroAttack;
   const bounced=ordinary?(windShieldRebound(s,p)??bellSkirtRebound(s,p)):undefined;
   const paint=ordinary?p.phaseT>=RULE.activeStart&&p.phaseT<=RULE.activeEnd&&(!bounced||bounced.dt===0):at>=4.5&&at<=14.5;
   if(p.phase==='attack'&&paint&&ht&&tp){
    // Keep the true earlier edge of a two-body contact in the swept strip.
    // It comes from its own damage receipt rather than extending a trail toward the target.
    const edge=ordinary?pairedMoonEdges(s)?.[0]:undefined;
    if(edge?.bladeHilt){const q=trailSlots[trailWrite++%trailSlots.length],a=edge.bladeHilt;
     q.h.set(a.x,a.y,a.z);q.tip.set(edge.x-a.x,edge.y-a.y,edge.z-a.z).normalize().multiplyScalar(ORDINARY_CUT.radius).add(q.h);
     q.tick=t-(p.phaseT-edge.bladeContactAge!);hist.push(q);if(hist.length>7)hist.shift();
    }
    const next=trailSlots[trailWrite%trailSlots.length],h=ht.getWorldPosition(next.h),tip=tp.getWorldPosition(next.tip),dist=h.distanceTo(tip);
    if(dist>.11&&dist<2.4){
     const prev=hist[hist.length-1];if(prev&&prev.tip.distanceTo(tip)>1.2)hist.length=0;
     trailWrite++;next.tick=t;hist.push(next);if(hist.length>7)hist.shift();
     if(at>=7&&at<10&&t-bitRake>9&&prev&&tip.distanceTo(prev.tip)>.095){
      bitRake=t;flyingPaper(p.actionId*11+t,t,tip.x,tip.y,tip.z,Math.sin(p.attackYaw),Math.cos(p.attackYaw),p.variant,'cut');
     }
    }
   }
   if(p.phase==='dodge'||p.phase==='hurt'||p.phase==='dead')hist.length=0;
   kept=0;for(const v of hist)if(t-v.tick<=6)hist[kept++]=v;hist.length=kept;
   const j=s.journey;
   if(j?.gliding&&j.travel==='glide'&&j.skills.includes('glide')){
    const alt=p.y;
    if(t>=nextGlide){
     nextGlide=t+2;
     const here=glideSlots[0][glideWrite[0]++%6].set(p.x,alt,p.z);
     if(glideSamples.length&&here.distanceToSquared(glideSamples[glideSamples.length-1])>2.25)glideSamples.length=0;
     glideSamples.push(here);if(glideSamples.length>5)glideSamples.shift();
     for(let i=0;i<2;i++){
      const side=i?'R':'L';hem[i]=hem[i]||scene.getObjectByName('moss.hero.cape.edge.'+side)||scene.getObjectByName('moss.hero.travel.glide.'+side)||null;
      if(hem[i]){
       const rail=glideRails[i],hand=hem[i]!.getWorldPosition(glideSlots[i+1][glideWrite[i+1]++%6]);
       if(rail.length&&hand.distanceToSquared(rail[rail.length-1])>1.65)rail.length=0;
       rail.push(hand);if(rail.length>5)rail.shift();
      }
     }
    }
    if(t>=nextFlake&&glideSamples.length>1){
     points.rewind();
     const a=glideSamples[glideSamples.length-1],b=glideSamples[0],sp=V().subVectors(a,b);
     if(sp.lengthSq()>.014){
      sp.normalize();nextFlake=t+(low?14:10);
      const rail=glideRails[glideSequence%2],pt=rail[rail.length-1]||a;
      flyingPaper(t,t,pt.x,pt.y,pt.z,-sp.x,-sp.z,glideSequence++,'glide');
     }
    }
   }else{glideSamples.length=glideRails[0].length=glideRails[1].length=0;nextGlide=nextFlake=-1;}
   bits.frame(t);
  }
  ink.start();const j=s.journey,crowded=(j?.projectiles.length??0)>9;
  const rot=camera.quaternion;
  axes.X.set(1,0,0).applyQuaternion(rot);axes.Y.set(0,1,0).applyQuaternion(rot);axes.N.set(0,0,1).applyQuaternion(rot);
  // Real damaging moving objects come FIRST. Even on the small profile, optional marks
  // and ribbon decorations must not consume the vertex allocation ahead of a live shot.
  glint(scene,boss,mq);glint(scene,extra??null,eq);
  if(j)for(const shot of j.projectiles)if(shot.ttl>0)liveShot(ink,shot,axes.X,axes.Y,axes.N,low,crowded);
  const bubbleWarn=bubbleShellWarning(s,boss);
  if(bubbleWarn){
   const u=quiet?.7:bubbleWarn.progress,r=bubbleWarn.radius,n=low?12:18;
   const ox=bubbleWarn.x,oy=bubbleWarn.y,oz=bubbleWarn.z;
   const outerR=r*(1.12+.24*(1-u)),op=.58+.38*u;
   for(let k=0;k<n;k++){
    const a=k*Math.PI*2/n,c=(k+1)*Math.PI*2/n;
    const ca=Math.cos(a),sa=Math.sin(a),cc=Math.cos(c),sc=Math.sin(c);
    points.rewind();
    const p=points.set(ox+axes.X.x*ca*r+axes.Y.x*sa*r,oy+axes.X.y*ca*r+axes.Y.y*sa*r,oz+axes.X.z*ca*r+axes.Y.z*sa*r);
    const q=points.set(ox+axes.X.x*cc*r+axes.Y.x*sc*r,oy+axes.X.y*cc*r+axes.Y.y*sc*r,oz+axes.X.z*cc*r+axes.Y.z*sc*r);
    beam(ink,p,q,.042,'#4b9ea8',op,axes.N);
    beam(ink,p,q,.018,'#e7fbff',.92*op,axes.N);
    if(!low){
     const p2=points.set(ox+axes.X.x*ca*outerR+axes.Y.x*sa*outerR,oy+axes.X.y*ca*outerR+axes.Y.y*sa*outerR,oz+axes.X.z*ca*outerR+axes.Y.z*sa*outerR);
     const q2=points.set(ox+axes.X.x*cc*outerR+axes.Y.x*sc*outerR,oy+axes.X.y*cc*outerR+axes.Y.y*sc*outerR,oz+axes.X.z*cc*outerR+axes.Y.z*sc*outerR);
     beam(ink,p2,q2,.016,'#9ee4ea',.55*u,axes.N);
    }
   }
  }
  const echo=echoBatWarning(s,extra);
  if(echo){
   const ringU=quiet?.64:echo.progress,count=quiet?1:2,n=low?16:22;
   for(let i=0;i<count;i++){
    const u=ringU-i*.23;if(u<0)continue;
    const r=.24+1.47*u,opacity=.92*(1-.38*u);
    for(let k=0;k<n;k++){
     const a=k*Math.PI*2/n,z=(k+1)*Math.PI*2/n;
     points.rewind();
     const p=points.set(echo.x+Math.cos(a)*r,.108,echo.z+Math.sin(a)*r),q=points.set(echo.x+Math.cos(z)*r,.108,echo.z+Math.sin(z)*r);
     beam(ink,p,q,.083,'#563465',opacity,groundNormal);
     beam(ink,p,q,.036,'#e6aaf5',opacity,groundNormal);
    }
   }
  }

  if(j)floorIsland=j.island;const floorProbe=j?.region==='land'?probeLand:undefined;
  // Put the actual heavy rim ahead of optional paper flourishes; the enemy
  // forecasts remain in their own material, with no opaque added fill.
  breaking.impact(ink,t,low,!!calm?.matches,floorProbe&&breakFloor,'rim');
  if(bell?.phase==='wave')for(const lane of bell.sonic??[])if(lane.alive){
    points.rewind();
    const dx=Math.sin(lane.yaw),dz=Math.cos(lane.yaw);
    const apex=V(lane.x+.061*dx,.32,lane.z+.061*dz),at=V(lane.x,.32,lane.z);
    for(const side of signs){
      const elbow=V(at.x+side*.105*dz,.32,at.z-side*.105*dx);
      const tail=V(at.x+side*.17*dz-.12*dx,.32,at.z-side*.17*dx-.12*dz);
      beam(ink,tail,elbow,.055,'#4d2d66',.96,groundNormal);
      beam(ink,elbow,apex,.055,'#4d2d66',.96,groundNormal);
      beam(ink,tail,elbow,.022,'#f2dcff',.94,groundNormal);
      beam(ink,elbow,apex,.022,'#f2dcff',.94,groundNormal);
    }
  }
  armorPaper.draw(ink,t,axes,low,!!calm?.matches);
  if(j?.skills.includes('ember')&&j.travel==='foot'&&p.hp>0)embers.seeds(ink,p,j.ember,t,axes,!!calm?.matches,j.island==='red-maple');
  const held=heldBreak(runtime);
  breaking.charge(ink,p,held,breakFlashAge(runtime,held),axes,low,!!calm?.matches);
  wind.draw(ink,t,low,!!calm?.matches);
  // Real projectiles already occupy the stream. Keep the defensive sheet and
  // confirmed counter legible before optional fragments; no tide event is authored here.
  const learnedTide=!!j?.skills.includes('tide');
  if(learnedTide&&p.phase==='guard'){
   const m=heldCatch,age=m?t-m.tick:100;
   const load=m&&p.actionId===heldAction&&s.bell&&m.kind==='block'&&m.source==='hero'&&m.targetId==='great-bell'&&age>=0&&age<10&&m.y-p.y>=.14&&m.y-p.y<=.49?m:null;
   tide.shield(ink,p,axes.N,!!calm?.matches,load,age);
  }
  if(learnedTide)for(const m of marks){const age=t-m.t;if(m.e&&age>=0&&age<12&&isTideParry(m.e))tide.counter(ink,m.e,tideReflect(s.events,m.e),age,!!calm?.matches);}
  lanternTrails.draw(ink,s);
  // This skill's current hot ring and folds take priority over *optional*
  // drifting paper and old-contact strokes, not projectiles, wind or guard.
  embers.wave(ink,t,low,!!calm?.matches,floorProbe);
  breaking.impact(ink,t,low,!!calm?.matches,floorProbe&&breakFloor,'relief');
  if((!learnedTide&&p.phase==='guard'||heldCatch&&(p.phase==='guard'||t-heldCatch.tick<=13&&(p.phase==='idle'||p.phase==='walk')))&&p.hp>0){
   palms[0]=palms[0]||scene.getObjectByName('moss.hero.palm.L')||null;palms[1]=palms[1]||scene.getObjectByName('moss.hero.palm.R')||null;
   const age=heldCatch&&p.actionId===heldAction&&t-heldCatch.tick<=13?t-heldCatch.tick:-1;
   if(!learnedTide||age>=0){
    for(let i=0;i<2;i++)grips[i]=palms[i]?.getWorldPosition(gripStore[i])??null;
    heldGuardLip(ink,p,p.yaw,grips,axes.N,age,age<0?quietGuardPoint.set(p.x,p.y+.77,p.z):heldCatch!);
   }
  }
  // GP02: two pencil cuts bracket the true prospective landing center during a held
  // charge. No radius/filled promise, emitter, attack-side guess, or damage event.
  const aim=s.chargeAim;if(aim&&p.phase==='charge'&&p.grounded&&p.hp>0){
   points.rewind();const f=V(Math.sin(aim.yaw),0,Math.cos(aim.yaw)),lat=V(f.z,0,-f.x),at=V(aim.x,aim.y+.034,aim.z);
   for(const sg of signs){const a=copy(at).addScaledVector(lat,sg*.198).addScaledVector(f,-.114),b=copy(at).addScaledVector(lat,sg*.105).addScaledVector(f,.015);
    if(floorProbe){const aY=floorProbe(a.x,a.z),bY=floorProbe(b.x,b.z);if(aY===null||bY===null)continue;a.y=aY+.034;b.y=bY+.034;}
    beam(ink,a,b,.058,'#556961',.90,groundNormal);beam(ink,a,b,.022,'#bdccab',.95,groundNormal);}}
  for(const m of marks){points.rewind();const e=m.e!,k=e.kind,age=t-e.tick,pt=V(e.x,e.y,e.z);

   if(m.robe)drawRobeWitness(ink,m.robe,age);else if(k==='blade-cover')inkCoverNib(ink,e,age,points);else if(k==='cover-crash'&&e.sourceId==='great-bell'&&e.target==='world'){
     if(age<=13){const f=1-sm(age/13),n=V(e.nx,0,e.nz),lat=V(e.nz,0,-e.nx);
       for(const side of signs){const a=copy(pt).addScaledVector(n,.026),z=copy(a).addScaledVector(lat,side*(.055+.01*age)).addScaledVector(n,.055);z.y+=.06;beam(ink,a,z,.029,'#dcb9f4',f,axes.N);}}
    }else if(k==='cover-crash')rollerContact(ink,e,age,s.events.some(v=>v.kind==='break'&&v.tick===e.tick&&v.targetId===e.sourceId),low,points);
   else if(k==='wind-start'){if(age>=0&&age<7&&ht&&tp&&p.phase==='attack'){const h=ht.getWorldPosition(V()),tip=tp.getWorldPosition(V()),a=copy(h).lerp(tip,.41),b=copy(h).lerp(tip,.72);beam(ink,a,b,.029,'#8bb7ae',(.24+.50*age/7),axes.N);}}
   else if(k==='wind-contact'){const d=V(e.nx,0,e.nz).normalize();
    pluckedCut(ink,pt,axes.X,axes.Y,axes.N,age,d);}
   else if(k==='tide-parry'||k==='parry'&&learnedTide&&marks.some(q=>q.t===m.t&&q.e&&isTideParry(q.e)))continue;
   else if(j&&crabReturnContact(e,j.island,j.region)){
    const origin=crabReturnOrigin(e,s.events);
    if(!origin)crabContactInk(ink,pt,axes.X,axes.Y,axes.N,age,!!calm?.matches,j.projectiles);
   }
   else if(k==='reflect-contact'){if(age<=10){const f=1-sm((age-2)/8),o=copy(pt).addScaledVector(axes.N,.23);for(const sg of signs){const r=.088+.017*age,ca=copy(o).addScaledVector(axes.Y,sg*r),a=copy(ca).addScaledVector(axes.X,-.13),b=copy(ca).addScaledVector(axes.Y,sg*.06),c=copy(ca).addScaledVector(axes.X,.112);beam(ink,a,b,.037,'#b7d8c3',f,axes.N);beam(ink,b,c,.028,'#729a9b',f,axes.N);}}}
   else if(k==='heavy-start'){if(p.phase==='attack'&&!s.events.some(v=>v.epoch===epoch&&v.tick>=e.tick&&v.kind==='interrupt'&&v.target==='hero'))breaking.preview(ink,e,age,floorProbe);}
   else if(k==='break'){const d=V(e.nx,0,e.nz),forward=copy(axes.X).multiplyScalar(d.dot(axes.X)).addScaledVector(axes.Y,d.dot(axes.Y));if(forward.lengthSq()<.001)forward.copy(axes.X);forward.normalize();splitMaterial(ink,pt,forward,V().crossVectors(axes.N,forward).normalize(),axes.N,age);}
   else if(k==='ember-contact'){touchedWick(ink,pt,axes.X,axes.Y,axes.N,age);}
   else if(k==='updraft'&&j?.gliding)thermalPaper(ink,e,age,axes.X,axes.Y,axes.N,!!calm?.matches);
   else if(k==='glide-end'){if(age<=8){const f=1-sm(age/8),yaw=Math.atan2(e.nx,e.nz),side=V(Math.cos(yaw),0,-Math.sin(yaw));for(const n of signs){const a=copy(pt).addScaledVector(side,n*.12),b=copy(pt).addScaledVector(side,n*(.16+.023*age));a.y+=.031;b.y+=.031;beam(ink,a,b,.025,'#b5b99e',f*.8,groundNormal);}}}
   else contact(ink,m,t);}
  if(j?.gliding)glideWake(ink,glideRails,axes.N);
  // On the very first damaging ray there is not yet a swept area. Show a
  // short glint on the open blade itself, never a strip to an inactive pose.
  if(p.phase==='attack'&&p.phaseDuration===RULE.heroAttack&&p.phaseT===RULE.activeStart&&hist.length===1&&hist[0].tick===t){
   points.rewind();const q=hist[0],inside=V().subVectors(q.h,q.tip).normalize();
   beam(ink,copy(q.tip).addScaledVector(inside,.16),copy(q.tip).addScaledVector(inside,.028),.014,'#fff8e5',.78,axes.N);
  }
  ribbon(ink,hist,t,low);if(wake.length>1){const n=axes.N;for(let k=1;k<wake.length;k++){const a=wake[k-1],b=wake[k];if(a.p.distanceTo(b.p)>.02){beam(ink,a.p,b.p,.035,'#a77841',.38*(k/wake.length),n);beam(ink,a.p,b.p,.015,'#f2c279',.79*(k/wake.length),n)}}}ink.end();lastTick=t;
 }
 return{group,update,dispose(){roller.dispose();bronze.dispose();floor.dispose();otherFloor.dispose();ink.dispose();bits.dispose();group.clear()}};
}
export function FieldFX({runtime}:SceneProps){const {gl,scene,camera}=useThree();const low=useMemo(()=>{const coarse=typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches;return coarse||gl.capabilities.maxTextures<12||gl.domElement.clientWidth<700},[gl]);const system=useMemo(()=>createSystem(low),[low]);const afterimage=useMemo(createCrabReturnAfterimage,[]);useFrame(()=>{system.update(runtime,scene,camera);afterimage.draw(runtime.state,camera,gl.domElement)},0);useEffect(()=>()=>{afterimage.dispose();system.dispose()},[afterimage,system]);return <primitive object={system.group} dispose={null}/>}
