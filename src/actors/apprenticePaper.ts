/** A working paper toy and a cloth mask, drawn as folded surfaces in metres.
 * Silhouettes, brick/honey paper and the indigo stitched mask are keyed to
 * our flattened-red-pinwheel.svg and sea-breeze-eyemask.svg inventory prints.
 * Neither print is used as a texture, plane, sprite, or source mesh. */
import * as T from 'three';
import {Paper,beam,type Vec} from '../scene/paperGeometry.ts';
import type {PaperRig} from './PaperRig.ts';
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const clamp=(a:number)=>Math.min(1,Math.max(0,a));
function ease(t:number,a:number,b:number){const n=clamp((t-a)/(b-a));return n*n*(3-2*n);}
const EDGE='#FAF6EE',RED='#C95B48',FOLD='#E48970',SHADE='#9E3B2B',INK='#823829';
const END=136,SEMILIFT=-.26, REDUCED=()=>typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
const stem:Vec=[-.074,-.306,-.020],support:Vec=[-.017,-.074,-.022];
// One asymmetric sail folded twice around a raised ridge. The waist, pocket,
// separated tip and cream verso remain geometry even silhouetted from the side.
const sail:Vec[]=[[.008,.004,.018],[-.057,.085,.031],[-.166,.239,-.005],[.027,.266,.002],[.089,.113,.078],[.035,.050,.094],[-.024,.135,.068]];
const inkPoint=(a:Vec,b:Vec,t:number,z:number):Vec=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t+z];
function vane(i:number,shut:boolean){
 const p=new Paper();
 const transform=(a:Vec):Vec=>{
   const h=clamp((a[1]-.045)/.221),crushed=i%2===1;
   return shut?[a[0]*(crushed?.60:.83)+h*(crushed?.077:-.013),a[1]*(crushed?.36:.77)+Math.max(0,-a[0])*.11,
     .008+(a[2]-.008)*.14+h*(crushed?-.043:.010)]:[...a];
 };
 const [o,b,c,d,e,f,h]=sail.map(transform),isLight=i%2===0;
 p.tri(o,b,h,isLight?RED:'#B94B39');p.tri(b,c,h,isLight?'#DE7862':'#C95B48');
 p.tri(c,d,h,isLight?FOLD:'#E3826B');p.tri(d,e,h,isLight?RED:SHADE);
 p.tri(h,e,f,isLight?'#B44D3A':'#CB6250');p.tri(h,f,o,'#E89175');
 const lo=(v:Vec):Vec=>[v[0],v[1],v[2]-.010],ring=[o,b,c,d,e,f];
 for(let k=0;k<ring.length;k++){const a=ring[k],b=ring[(k+1)%ring.length];p.quad(a,lo(a),lo(b),b,k===1||k===2?EDGE:'#AE5D4A');}
 // The pale fold runs to the brass eye, not all the way around as a HUD outline.
 const a=inkPoint(c,h,.045,.003),z=inkPoint(c,h,.94,.003);
 p.quad(a,[a[0]+.008,a[1],a[2]], [z[0]+.004,z[1],z[2]],z,'#F7C9AD');
 p.tri(lo(c),lo(b),lo(h),'#C16753');p.tri(lo(d),lo(c),lo(h),'#B75C47');
 return p.geom();
}
function hub(){
 const p=new Paper();beam(p,stem,[0,0,-.02],.017,.020,'#C89B64','#91663D',6);
 beam(p,[0,0,-.052],[0,0,.049],.037,.037,EDGE,'#BD9874',8);
 beam(p,[0,0,.047],[0,0,.072],.025,.021,'#E3B55A','#9D742E',8);
 p.tri([-.014,.009,.073],[.008,.015,.073],[0,-.004,.078],'#F9DEA0');return p.geom();
}
function eyemask(){
 const p=new Paper();const trim='#2D4464',body='#51729C',eye='#FAEBCF';
 // The band arches backwards from the two ear seams. The body has a real
 // thickness and raised lobes on either side of the pinched nose bridge.
 for(let i=0;i<14;i++){const at=(j:number):Vec=>{const a=Math.PI*j/14;return[-.198*Math.cos(a),.020+.147*Math.sin(a),-.010-.069*Math.sin(a)]};
   beam(p,at(i),at(i+1),.012,.012,i%4===1?'#6686AA':trim,trim,5);}
 const outline:[number,number][]=[[-.213,.036],[-.198,.079],[-.148,.103],[-.081,.103],[-.032,.083],[0,.077],[.032,.083],[.081,.103],[.148,.103],[.198,.079],[.213,.036],[.207,-.017],[.179,-.061],[.136,-.078],[.075,-.075],[.032,-.052],[0,-.042],[-.032,-.052],[-.075,-.075],[-.136,-.078],[-.179,-.061],[-.207,-.017]];
 const R=(v:[number,number],s:number,z:number):Vec=>[v[0]*s,v[1]*s,z+Math.abs(v[0])*.042];
 for(let i=0;i<outline.length;i++){const a=outline[i],b=outline[(i+1)%outline.length],lobe=(a[0]+b[0])>=0?.090:-.090;
   p.quad(R(a,1,-.018),R(b,1,-.018),R(b,1,.004),R(a,1,.004),trim);
   p.quad(R(a,1,.004),R(b,1,.004),R(b,.94,.014),R(a,.94,.014),EDGE);
   p.quad(R(a,.94,.014),R(b,.94,.014),R(b,.84,.024),R(a,.84,.024),'#3E5B82');
   p.tri(R(a,.84,.024),R(b,.84,.024),[lobe,.016,.047],i%5===0?'#597CA6':body);
   p.tri(R(b,1,-.018),R(a,1,-.018),[0,.015,-.025],'#3E5B82');}
 // Fill the centre seam between the lobes with a darker quilting fold.
 p.quad([0,.065,.025],[.090,.016,.047],[0,-.035,.025],[-.090,.016,.047],body);
 for(const x of [-.095,.095]){
  const v=(u:number):Vec=>[x+u*.049,.007-.021*(1-u*u),.053-Math.abs(u)*.006];
  for(let k=0;k<6;k++)beam(p,v(k/3-1),v((k+1)/3-1),.0063,.0063,eye,eye,4);
  for(const u of [-.62,.12,.70]){const a=v(u);beam(p,a,[a[0]+u*.010,a[1]-.018,a[2]],.0045,.0038,eye,eye,4);}}
 for(const s of [-1,1]){
  p.tri([0,.165,-.054],[s*.054,.190,-.040],[s*.058,.156,-.038],'#6386B3');
  p.tri([0,.165,-.054],[s*.058,.156,-.038],[s*.026,.150,-.035],'#3E5B82');}
 return p.geom();
}
const seat=V(.126,.36,.255), tip=V(...stem);
// A narrow clamp/board from the actual canopy counter's open east end. The
// wind sand cabinet is ~1.6m away, has its own geometry, and is never addressed.
function jig(){
 const p=new Paper();
 const a:Vec=[-.607,.363,-.044],b:Vec=[.129,.343,.255];
 // The given, still-flat piece rests on a little inclined work pad before
 // the collar lifts. The box has no pickup, collision, timer or inventory.
 for(const x of [-.28,-.12]){
   beam(p,[x,.353,.104],[x,.465,.117],.018,.019,'#866549','#9D7C58',5);
   beam(p,[x,.456,.038],[x,.483,.194],.020,.020,'#AD8B60','#866549',5);}
 p.quad([-.308,.474,.037],[-.106,.474,.037],[-.106,.501,.196],[-.308,.501,.196],'#D6B280');
 p.quad([-.308,.474,.037],[-.308,.501,.196],[-.308,.489,.197],[-.308,.462,.038],'#947552');
 p.quad([-.308,.501,.196],[-.106,.501,.196],[-.106,.489,.197],[-.308,.489,.197],'#A17C55');
 beam(p,a,b,.041,.038,'#A77F55','#8B6547',5);
 beam(p,[-.590,.286,-.053],[-.210,.343,.122],.027,.025,'#856144','#76573D',5);
 beam(p,[.070,.345,.255],[.182,.345,.255],.046,.045,'#CB9D68','#916849',6);
 for(const k of [-1,1])beam(p,[seat.x+k*.026,.347,seat.z],[seat.x+k*.025,.384,seat.z],.015,.012,'#D0AA70','#956843',5);
 return p.geom();
}
const work=V(-.058,.747,.328),pickup=V(-.195,.525,.116);
const resultRot=new T.Euler(SEMILIFT,.07,-.11,'YXZ'),park=seat.clone().sub(tip.clone().applyEuler(resultRot));
/** Move an original pincer to the paper while preserving every bone length.
 * Each new sample starts from that same tick's authored idle/gesture pose. */
function reach(r:PaperRig,side:'L'|'R',point:T.Vector3,strength:number){
 if(strength<=0)return;
 const hand=r.b['mount.grip.'+side];hand.getWorldPosition(start);
 goal.copy(start).lerp(point,strength);
 const chain=[r.b['claw.'+side],r.b['arm.lower.'+side],r.b['arm.upper.'+side]];
 for(let k=0;k<9;k++){
  for(const joint of chain){hand.getWorldPosition(end);joint.getWorldPosition(pivot);
   d0.subVectors(end,pivot).normalize();d1.subVectors(goal,pivot).normalize();delta.setFromUnitVectors(d0,d1);
   joint.parent!.getWorldQuaternion(parentQ);corr.copy(parentQ).invert().multiply(delta).multiply(parentQ);
   joint.quaternion.premultiply(corr);joint.updateWorldMatrix(false,false);}
  if(hand.getWorldPosition(end).distanceToSquared(goal)<.000012)break;
 }
}
const start=V(),goal=V(),end=V(),pivot=V(),d0=V(),d1=V(),delta=new T.Quaternion(),parentQ=new T.Quaternion(),corr=new T.Quaternion();
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export class ApprenticePaper{
 group=new T.Group();private fan=new T.Group();private blades:T.Mesh[]=[];private mask:T.Mesh;private stick:T.Mesh;
 private mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});private shapes:T.BufferGeometry[]=[];
 private calm=REDUCED();private at=-1;private line=-1;private bounds=new T.Box3();private partBox=new T.Box3();
 private pt=V();private shaft=V();private crease=V();private palm=V();private left=V();private right=V();private hand=V();private facing=V();
 constructor(private rig:PaperRig){
  const mesh=(name:string,g:T.BufferGeometry,parent:T.Object3D)=>{this.shapes.push(g);g.computeBoundingBox();const m=new T.Mesh(g,this.mat);m.name='wind-apprentice.'+name;parent.add(m);return m;};
  this.group.name='wind-apprentice.paper-work';this.fan.name='wind-apprentice.brick-pinwheel';
  this.rig.world.add(this.group);this.group.add(this.fan);mesh('cedar-wing-clamp',jig(),this.group);this.stick=mesh('wooden-shaft-and-pin',hub(),this.fan);
  for(let i=0;i<4;i++){const folded=vane(i,true),open=vane(i,false);
   folded.morphAttributes.position=[open.getAttribute('position')];folded.morphAttributes.normal=[open.getAttribute('normal')];
   const b=mesh('folded-sail.'+i,folded,this.fan);b.rotation.z=-Math.PI*.5*i;this.blades.push(b);open.dispose();}
  this.mask=mesh('stitched-nap-mask',eyemask(),this.group);this.mask.visible=false;this.fan.visible=false;
 }
 accept(tick:number,line:number){this.at=tick;this.line=line;}
 reset(){this.at=-1;this.line=-1;this.mask.visible=false;}
 private frame(tick:number){return this.at<0?-1:tick-this.at;}
 get envelope(){return this.at<0?null:this.bounds;}
 face(t:number,yaw:number){const a=this.frame(t);if(a<0)return yaw;
   const w=ease(a,0,21)*(1-ease(a,72,96));return yaw+Math.atan2(Math.sin(-.28-yaw),Math.cos(-.28-yaw))*w;}
 private settle(show:boolean){this.fan.visible=show;this.mask.visible=false;
   if(!show)return;this.fan.position.copy(park);this.fan.rotation.copy(resultRot);
   for(const b of this.blades)b.morphTargetInfluences![0]=1;
 }
 update(tick:number,currentLine:number,owned:boolean,hero:{x:number;z:number}){
  const r=this.rig,origin=r.world.position;this.group.scale.setScalar(1/r.world.scale.x);this.group.quaternion.copy(r.world.quaternion).invert();
  let t=this.frame(tick);if(t>=END||currentLine!==this.line||!owned){this.reset();t=-1;}
  if(t<0){this.settle(owned);return;}
  const less=this.calm?.matches===true;
  const lift=ease(t,16,30),lay=ease(t,63,85);this.fan.visible=true;
  this.fan.position.copy(pickup).lerp(work,lift).lerp(park,lay);
  this.fan.position.y+=(less?0:.027)*Math.sin(Math.PI*lay);
  this.fan.rotation.order='YXZ';this.fan.rotation.set(mix(mix(-1.17,-.28,lift),SEMILIFT,lay),
   mix(mix(-.28,-.10,lift),resultRot.y,lay),mix(mix(-.44,-.11,lift)+(!less?.095:0)*Math.sin(Math.PI*ease(t,48,64)),resultRot.z,lay),'YXZ');
  for(let i=0;i<4;i++){const delay=[2,0,5,9][i];this.blades[i].morphTargetInfluences![0]=ease(t,27+delay,48+delay);}
  // The right claw holds the actual stem. The left catches the actual raised
  // corner of the east sail (vertex e in vane 1), pulls the fold and then
  // takes over the stem to seat its end directly in the two cedar pegs.
  r.world.updateWorldMatrix(true,true);
  this.shaft.set(...support);this.fan.localToWorld(this.shaft);
  const b=this.blades[1],u=b.morphTargetInfluences![0],e=sail[4],h=(e[1]-.045)/.221;
  this.crease.set(mix(e[0]*.60+h*.077,e[0],u),mix(e[1]*.36,e[1],u),mix(.008+(e[2]-.008)*.14-h*.043,e[2],u));
  b.localToWorld(this.crease);
  this.left.copy(this.crease).lerp(this.shaft,ease(t,57,66));
  
  this.right.copy(this.shaft);
  const extract=ease(t,94,105),offer=ease(t,100,112);
  this.facing.set(hero.x-origin.x,0,hero.z-origin.z);if(this.facing.lengthSq()>.00001)this.facing.normalize();
  this.palm.set(-.11,.636,.252).add(origin);
  // After the shaft is seated, the near claw lifts the cloth from its own
  // apron, then reaches FORWARD toward the guest, where the shell does not
  // cover either embroidered eye. The other claw lets go of the wooden shaft.
  this.hand.set(-.016+.151*this.facing.x,.782,.462+.052*Math.max(0,this.facing.z)).add(origin);
  this.right.lerp(this.palm,ease(t,66,82));
  reach(r,'R',this.right,ease(t,0,11)*(1-ease(t,82,98)));
  this.left.lerp(this.palm,ease(t,84,94));this.left.lerp(this.hand,ease(t,94,109));
  reach(r,'L',this.left,ease(t,5,20)*(1-ease(t,129,136)));
  this.mask.visible=t>=93&&t<130;
  if(this.mask.visible){r.b['mount.grip.L'].getWorldPosition(this.pt);this.pt.sub(origin);
   this.mask.rotation.set(mix(-.28,-.65,offer),mix(-1.12,.30,extract),mix(-.28,.07,offer),'YXZ');
   this.mask.scale.set(mix(.50,1,extract),mix(.72,1,extract),1);
   // Working fingers hook the upper-right band on its reverse, not either stitched eye.
   this.hand.set(.128,.132,-.063).multiply(this.mask.scale).applyEuler(this.mask.rotation);
   this.mask.position.copy(this.pt).sub(this.hand);}
  r.world.updateWorldMatrix(true,true);
  this.bounds.makeEmpty();for(const m of [this.stick,...this.blades,this.mask])if(m.visible){
   this.partBox.copy(m.geometry.boundingBox!).applyMatrix4(m.matrixWorld);this.bounds.union(this.partBox);}
  for(const n of ['mount.grip.L','mount.grip.R'])this.bounds.expandByPoint(r.b[n].getWorldPosition(this.pt));this.bounds.expandByScalar(.027);
 }
 dispose(){this.rig.world.remove(this.group);for(const g of this.shapes)g.dispose();this.mat.dispose();}
}
