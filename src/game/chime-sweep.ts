/* Continuous contact between the paper courier's active steel and the open
 * moving bronze. A wide temporal envelope may only reject, never award a hit. */
import {Matrix4, Quaternion, Vector3, Triangle} from 'three';
import {CHIME_CAST,chimeEnergy,chimeSwing} from '../islands/world-data/chime-cast.ts';
import {ORDINARY_CUT,ordinarySteel} from './ordinary-geometry.ts';
import {PLAYER_REACH} from './player-reach.ts';
import type {Feedback,Pawn} from './contract.ts';
import type {WorldSite} from '../islands/world.ts';
import {NATIVE_BLADE,NATIVE_ROOT,COURIER_SCALE} from './native-blade-profile.ts';
import {FORK,bladeBank} from './toneblade-profile.ts';

type Cast={x:number;z:number;crown:number;scale:number;site:WorldSite};
type Rig={inverse:Matrix4;forward:Matrix4;slots:Slot[];native?:NativeFace[]};
type Slot=readonly [number,number,number,number,number,number];
type Pose={b:Cast;e?:Feedback;prior?:Feedback};
type Contact={site:WorldSite;point:Vector3;hilt:Vector3;age:number};
const Y=new Vector3(0,1,0),X=new Vector3(1,0,0),Z=new Vector3(0,0,1),one=new Vector3(1,1,1),zero=new Vector3();
const turn=new Quaternion(),qTmp=new Quaternion(),inverse=new Matrix4(),mt=new Matrix4(),toRig=new Matrix4(),cc=new Matrix4();
const axis=new Vector3(...CHIME_CAST.axis).normalize(),crown=new Vector3(),unit=new Vector3();
const stretch=PLAYER_REACH.ordinary/PLAYER_REACH.originalBlade;
const fold=new Vector3(...FORK.fold).multiplyScalar(FORK.scale),tip=new Vector3(...FORK.tip).multiplyScalar(FORK.scale);
const scaledTip=tip.clone();scaledTip.z*=stretch;
const orientNative=[tip,scaledTip].map(v=>new Quaternion().setFromUnitVectors(v.clone().normalize(),Z));
function rails(start:Vector3,end:Vector3,proximal:boolean):Rig{
 const dir=end.clone().sub(start),len=dir.length(),q=new Quaternion().setFromUnitVectors(Y,dir.normalize());
 // The fitter cancels the actor's bind scale. Only the common native blade's
 // longitudinal active stretch is retained, including its effect on the rim.
 const forward=new Matrix4().makeScale(1,1,stretch).multiply(new Matrix4().compose(start,q,one)),slots:Slot[]=[];
 for(const side of [-1,1])for(const rail of FORK.rails){
  const c=side*FORK.offset,begin=proximal?FORK.body+FORK.at-rail.height/2:0;
  slots.push([c-rail.width/2,begin,-rail.depth/2,c+rail.width/2,len,rail.depth/2]);
 }
 return {forward,inverse:forward.clone().invert(),slots};
}
const fork=[rails(zero,fold,true),rails(fold,tip,false)];
type Plane={axis:Vector3;offset:number};
type NativeFace={v:Vector3[];edges:Vector3[];planes:Plane[];bounds:Slot};
// Match the Float32 bind-space positions submitted to the skin. In the
// active interval the leaf is fully open and both bones share this transform.
const bladeFaces:NativeFace[]=NATIVE_BLADE.map(({xyz})=>{
 const v=xyz.map(p=>new Vector3(...p.map((x,j)=>(Math.fround(NATIVE_ROOT[j]+x)-NATIVE_ROOT[j])*COURIER_SCALE*(j===2?stretch:1)) as [number,number,number]));
 const edges=v.map((q,i)=>v[(i+1)%3].clone().sub(q)),n=edges[0].clone().cross(edges[1]).normalize(),pn=(axis:Vector3,at:Vector3)=>({axis,offset:axis.dot(at)});
 const planes=[pn(n,v[0]),pn(n.clone().negate(),v[0]),...edges.map((e,i)=>pn(n.clone().cross(e).normalize(),v[i]))];
 const axis=(a:'x'|'y'|'z')=>v.map(q=>q[a]);
 return {v,edges,planes,bounds:[Math.min(...axis('x')),Math.min(...axis('y')),Math.min(...axis('z')),Math.max(...axis('x')),Math.max(...axis('y')),Math.max(...axis('z'))]};
});
const native:Rig[]=[{forward:new Matrix4(),inverse:new Matrix4(),slots:bladeFaces.map(q=>q.bounds),native:bladeFaces}];
const pairStack:number[][]=[];
const limits=new Map<Rig,number[]>();for(const rig of [...fork,...native])limits.set(rig,Array.from({length:6},(_,i)=>(i<3?Math.min:Math.max)(...rig.slots.map(q=>q[i]))));
// Shared indexed open shell; no stand, wire, tongue or artificial base.
const n=CHIME_CAST.sides,vertices:Vector3[]=[],faces:number[]=[];
for(let k=0;k<CHIME_CAST.heights.length;k++)for(let j=0;j<n;j++){
 const a=CHIME_CAST.seam+2*Math.PI*j/n,r=CHIME_CAST.radii[k];
 vertices.push(new Vector3(r*Math.cos(a),CHIME_CAST.heights[k]-1.09,r*Math.sin(a)));
 if(k){const p=(k-1)*n,q=k*n,h=(j+1)%n;faces.push(p+j,p+h,q+h,p+j,q+h,q+j);}
}
const cap=vertices.length-1;for(let i=1;i<n-1;i++)faces.push(cap,cap-i,cap-i-1);
const castMin=new Vector3(Infinity,Infinity,Infinity),castMax=new Vector3(-Infinity,-Infinity,-Infinity);
for(const v of vertices){castMin.min(v);castMax.max(v);}
const castMid=castMin.clone().add(castMax).multiplyScalar(.5),castHalf=castMax.clone().sub(castMin).multiplyScalar(.5);
function limitsAt(layer:Layer){
 const a=layer.m.elements,c=layer.c.copy(castMid).applyMatrix4(layer.m),h=layer.h,
 H=castHalf;h.set(Math.abs(a[0])*H.x+Math.abs(a[4])*H.y+Math.abs(a[8])*H.z,Math.abs(a[1])*H.x+Math.abs(a[5])*H.y+Math.abs(a[9])*H.z,Math.abs(a[2])*H.x+Math.abs(a[6])*H.y+Math.abs(a[10])*H.z);
}
const polyA=Array.from({length:12},()=>new Vector3()),polyB=polyA.map(()=>new Vector3()),tri=new Triangle(),near=new Vector3(),contact=new Vector3();
/** Clip triangular copper, never a filled bell, against ONE prong/rim. */
function clip(a:Vector3,b:Vector3,c:Vector3,box:Slot,pad:number,want:boolean,rig:Rig,face?:NativeFace){
 let p=polyA,q=polyB,count=3;p[0].copy(a);p[1].copy(b);p[2].copy(c);
 for(let j=0;j<(face?5:6);j++){
  const plane=face?.planes[j];
  const axis=j%3,sign=j<3?1:-1,limit=box[j]-sign*pad;let out=0;
  let last=p[count-1],d0=plane?plane.axis.dot(last)-plane.offset+pad:(last.getComponent(axis)-limit)*sign;
  for(let i=0;i<count;i++){
   const cur=p[i],d1=plane?plane.axis.dot(cur)-plane.offset+pad:(cur.getComponent(axis)-limit)*sign;
   if((d0<0)!==(d1<0))q[out++].lerpVectors(last,cur,d0/(d0-d1));
   if(d1>=0)q[out++].copy(cur);
   last=cur;d0=d1;
  }
  if(!out)return false;
  [p,q]=[q,p];count=out;
 }
 if(!want)return true;
 // Nearest physical point to the hilt on this clipped polygon, including its
 // interior. Only needed for simultaneous surfaces at the initial contact.
 for(let i=0;i<count;i++)p[i].applyMatrix4(rig.forward);
 let best=Infinity;
 for(let i=1;i<Math.max(2,count-1);i++){
  tri.set(p[0],p[Math.min(i,count-1)],p[Math.min(i+1,count-1)]);
  // A face may clip to an edge/point; select vertices too.
  for(const v of [tri.a,tri.b,tri.c,tri.closestPointToPoint(zero,near)]){
   const d=v.lengthSq();if(d<best){contact.copy(v);best=d;}
  }
 }
 return true;
}
// Sweep each actual bronze facet through the separate rail's local coordinates.
// The chord hull of a moving triangle is bounded by its six endpoints, expanded
// ONLY while pruning for curvature. A hit always requires an actual clipping
// witness on the analytic pose below, never just overlap with this hull.
type Layer={v:Vector3[];seen:Int32Array;tag:number;m:Matrix4;c:Vector3;h:Vector3};
function vertex(g:Layer,i:number){if(g.seen[i]!==g.tag){(g.v[i]??(g.v[i]=new Vector3())).copy(vertices[i]).applyMatrix4(g.m);g.seen[i]=g.tag;}return g.v[i];};
type Frame={at:number;shape:Matrix4;hilt:Vector3;g:Layer[]};
const pool:Frame[]=[],six:Vector3[]=Array(6),ax0=new Vector3(),ax1=new Vector3(),normal=new Vector3();
const CENTRE=new Vector3(),HALF=new Vector3(),TOL=1e-8,MIN_DT=1/2**24;
let nativeAxis:NativeFace|undefined,nativePad=0;
function separated(x:number,y:number,z:number){
 let lo:number,hi:number;
 if(nativeAxis){const a=nativeAxis.v[0],b=nativeAxis.v[1],c=nativeAxis.v[2],u=x*a.x+y*a.y+z*a.z,v=x*b.x+y*b.y+z*b.z,w=x*c.x+y*c.y+z*c.z,margin=nativePad*(Math.abs(x)+Math.abs(y)+Math.abs(z));
  lo=Math.min(u,v,w)-margin;hi=Math.max(u,v,w)+margin;
 }else{const c=x*CENTRE.x+y*CENTRE.y+z*CENTRE.z,r=Math.abs(x)*HALF.x+Math.abs(y)*HALF.y+Math.abs(z)*HALF.z;lo=c-r;hi=c+r;}
 let neg=true,pos=true;
 for(let i=0;i<6&&(pos||neg);i++){const a=six[i],v=a.x*x+a.y*y+a.z*z;if(v>=lo)neg=false;if(v<=hi)pos=false;}
 return pos||neg;
}
function separatedHull(){
 // Any separating axis certifies a miss. Include the two native face normals,
 // sweep side normals, and the box-vs-hull edge-cross axes; extra axes are safe.
 if(nativeAxis){
  // A triangular face has its own plane and three true in-plane edges.
  // On the interval each test projects both endpoint copper faces across
  // that one constant axis. No positive decision is made by any SAT axis.
  for(const plane of nativeAxis.planes){
   const n=plane.axis,lo=plane.offset-nativePad*(Math.abs(n.x)+Math.abs(n.y)+Math.abs(n.z));let i=0;
   while(i<6&&six[i].dot(n)<lo)i++;if(i===6)return true;
  }
  for(let j=0;j<6;j+=3){
   ax0.subVectors(six[j+1],six[j]);ax1.subVectors(six[j+2],six[j]);normal.crossVectors(ax0,ax1);
   if(separated(normal.x,normal.y,normal.z))return true;
  }
  for(let i=0;i<3;i++){ax0.subVectors(six[(i+1)%3],six[i]);for(const edge of nativeAxis.edges){
   normal.crossVectors(ax0,edge);if(separated(normal.x,normal.y,normal.z))return true;
  }}
  return false;
 }
 for(const [a,b,c] of hullNormals){ax0.subVectors(six[b],six[a]);ax1.subVectors(six[c],six[a]);normal.crossVectors(ax0,ax1);
  if(separated(normal.x,normal.y,normal.z))return true;}
 for(let i=0;i<6;i++)for(let j=0;j<i;j++){ax0.subVectors(six[i],six[j]);const{x,y,z}=ax0;
  if(separated(0,z,-y)||separated(-z,0,x)||separated(y,-x,0))return true;}
 return false;
}
const hullNormals=[[0,1,2],[3,4,5]];
for(let i=0;i<4;i++)for(let j=i+1;j<5;j++)for(let k=j+1;k<6;k++)
 if(!(i===0&&j===1&&k===2)&&!(i===3&&j===4&&k===5))hullNormals.push([i,j,k]);
export function firstChimeContact(h:Pawn,age:number,tick:number,poses:Pose[],tone:boolean,previous?:{x:number;y:number;z:number}):Contact|undefined{
 if(!poses.length)return;
 const rigs=tone?fork:native,vertical=h.normalCut==='rising'||h.normalCut==='cleave';
 function frame(at:number,slot:number,beforeEndpoint=false):Frame{
  const f=pool[slot]??(pool[slot]={at:0,shape:new Matrix4(),hilt:new Vector3(),g:[]});f.at=at;
  const l=ordinarySteel(h,at);f.hilt.set(l.x,l.y,l.z);
  // Before the character-controller step: sweep between the two committed
  // root positions, not a whole previous interval teleported to its end.
  if(previous&&age>ORDINARY_CUT.activeFirst){const w=age-at;f.hilt.x+=(previous.x-h.x)*w;f.hilt.y+=(previous.y-h.y)*w;f.hilt.z+=(previous.z-h.z)*w;}
  turn.setFromAxisAngle(Y,Math.atan2(l.dx,l.dz)).multiply(qTmp.setFromAxisAngle(X,-Math.asin(l.dy)));
  turn.multiply(qTmp.setFromAxisAngle(Z,bladeBank(h.normalCut,h.variant,at))).multiply(orientNative[vertical?1:0]);
  f.shape.compose(f.hilt,turn,one);inverse.copy(f.shape).invert();
  let j=0;for(const {b,e:latest,prior} of poses){
   const e=latest?.tick===tick&&(at<age||beforeEndpoint)?prior:latest;
   const t=e?tick-e.tick+at-age:-1,sw=e?chimeSwing(b.scale,t,chimeEnergy(b.scale,t,e.kind==='chime-recall',e.nx<-.12?-1:1)):0;
   cc.compose(crown.set(b.x,b.crown,b.z),qTmp.setFromAxisAngle(axis,sw),unit.setScalar(b.scale));mt.multiplyMatrices(inverse,cc);
   for(const rig of rigs){const g=f.g[j]??(f.g[j]={v:[],seen:new Int32Array(vertices.length),tag:0,m:new Matrix4(),c:new Vector3(),h:new Vector3()});
    j++;g.tag++;g.m.multiplyMatrices(rig.inverse,mt);limitsAt(g);
   }
  }
  return f;
 }
 // For each real face pair keep only conservative surviving ancestors;
 // no array of geometry is allocated at the subdivision leaves.
 const layerCount=poses.length*rigs.length,slotBits=32,faceBits=128;
 const rootPairs:number[]=[];
 // At the root, transform/bound each copper face once for ALL paper
 // sections, rather than repeating six vertex lookups per native triangle.
 function broad(f:Frame,d:Frame,p:number){
  rootPairs.length=0;
  for(let j=0;j<layerCount;j++){const r=rigs[j%rigs.length],a=f.g[j],b=d.g[j],whole=limits.get(r)!;
   const l=a.c,v=a.h,u=b.c,w=b.h;
   if(Math.min(l.x-v.x,u.x-w.x)>whole[3]+p||Math.max(l.x+v.x,u.x+w.x)<whole[0]-p||
    Math.min(l.y-v.y,u.y-w.y)>whole[4]+p||Math.max(l.y+v.y,u.y+w.y)<whole[1]-p||
    Math.min(l.z-v.z,u.z-w.z)>whole[5]+p||Math.max(l.z+v.z,u.z+w.z)<whole[2]-p)continue;
   for(let k=0;k<faces.length;k+=3){
    const i0=faces[k],i1=faces[k+1],i2=faces[k+2],u=vertex(a,i0),v=vertex(a,i1),w=vertex(a,i2),x=vertex(b,i0),y=vertex(b,i1),z=vertex(b,i2);
    const x0=Math.min(u.x,v.x,w.x,x.x,y.x,z.x)-p,x1=Math.max(u.x,v.x,w.x,x.x,y.x,z.x)+p;
    if(x0>whole[3]||x1<whole[0])continue;
    const y0=Math.min(u.y,v.y,w.y,x.y,y.y,z.y)-p,y1=Math.max(u.y,v.y,w.y,x.y,y.y,z.y)+p;
    if(y0>whole[4]||y1<whole[1])continue;
    const z0=Math.min(u.z,v.z,w.z,x.z,y.z,z.z)-p,z1=Math.max(u.z,v.z,w.z,x.z,y.z,z.z)+p;
    if(z0>whole[5]||z1<whole[2])continue;
    for(let i=0;i<r.slots.length;i++){const q=r.slots[i];if(x1>=q[0]&&x0<=q[3]&&y1>=q[1]&&y0<=q[4]&&z1>=q[2]&&z0<=q[5])rootPairs.push((j*slotBits+i)*faceBits+k/3);}
   }
  }
  return rootPairs;
 }
 function contactOrHull(f:Frame,hull:Frame|undefined,source:number[],out?:number[],firstOnly=false):Contact|true|undefined {
  const dt=hull?hull.at-f.at:0;
  // Same conservative acceleration and non-smooth clamp bounds as the
  // certified fork sweep; the extra cross term bounds the rotating velocity
  // of the measured, linearly interpolated KCC displacement.
  const motion=previous?Math.hypot(h.x-previous.x,h.y-previous.y,h.z-previous.z):0;
  const kink=vertical?.13+(h.normalCut==='cleave'&&age>=10?1.8:0):0;
  const base=TOL+Math.min((5.50+motion)*dt,(6+motion)*dt*dt+kink*dt);
  let best=Infinity,res:Contact|undefined,oldLayer=-1,pad=base,a:Layer,d:Layer,rig:Rig,site:WorldSite;
  if(out)out.length=0;
  for(const id of source){
   const k=(id%faceBits)*3,slot=(id>>>7)%slotBits,j=id>>>12;
   if(oldLayer!==j){oldLayer=j;const inp=poses[Math.floor(j/rigs.length)];site=inp.b.site;rig=rigs[j%rigs.length];a=f.g[j];d=hull?.g[j]??a;
    const e=inp.e,t=e?tick-e.tick+f.at-age:-1,knot=e&&(e.tick===tick||t>=(e.kind==='chime-recall'?23:34));pad=base+(knot?.12*dt:0);}
   const box=rig!.slots[slot],face=rig!.native?.[slot],ix=faces[k],iy=faces[k+1],iz=faces[k+2],
    A=vertex(a!,ix),B=vertex(a!,iy),C=vertex(a!,iz),D=vertex(d!,ix),E=vertex(d!,iy),F=vertex(d!,iz);
   if(Math.min(A.x,B.x,C.x,D.x,E.x,F.x)>box[3]+pad||Math.max(A.x,B.x,C.x,D.x,E.x,F.x)<box[0]-pad||
      Math.min(A.y,B.y,C.y,D.y,E.y,F.y)>box[4]+pad||Math.max(A.y,B.y,C.y,D.y,E.y,F.y)<box[1]-pad||
      Math.min(A.z,B.z,C.z,D.z,E.z,F.z)>box[5]+pad||Math.max(A.z,B.z,C.z,D.z,E.z,F.z)<box[2]-pad)continue;
   if(hull){
    // Do not spend the full SAT on huge coarse envelopes; AABB overlap
    // can only keep extra candidates, never count as a hit.
    if(dt<=.125){six[0]=A;six[1]=B;six[2]=C;six[3]=D;six[4]=E;six[5]=F;nativeAxis=face;nativePad=pad;
     if(!face){CENTRE.set((box[0]+box[3])/2,(box[1]+box[4])/2,(box[2]+box[5])/2);HALF.set((box[3]-box[0])/2+pad,(box[4]-box[1])/2+pad,(box[5]-box[2])/2+pad);}
     if(separatedHull())continue;
    }
    if(firstOnly)return true;out!.push(id);
   }else if(clip(A,B,C,box,TOL,true,rig!,face)){const n=contact.lengthSq();if(n<best){best=n;res={site:site!,age:f.at,hilt:f.hilt.clone(),point:contact.clone().applyMatrix4(f.shape)};}}
  }
  return res;
 }
 const firstAge=age===ORDINARY_CUT.activeFirst?age:age-1,f=frame(firstAge,0),start=contactOrHull(f,undefined,broad(f,f,TOL));
 if(typeof start==='object')return start;if(age===firstAge)return;
 // A real new ring starts on its own integer event, not partway through the
 // previous trajectory. Visit the old surface up to Left(t), then the actual
 // post-event surface at t; never sweep a fictitious connecting rotation.
 const seam=poses.some(p=>p.e?.tick===tick);
 const buffers=pairStack;
 function visit(a:Frame,b:Frame,depth:number,input:number[]):Contact|undefined {
  const keep=tone?input:(buffers[depth]??(buffers[depth]=[]));if(tone){if(!contactOrHull(a,b,input,undefined,true))return;}else{contactOrHull(a,b,input,keep);if(!keep.length)return;}
  const mid=frame((a.at+b.at)/2,depth);
  if(b.at-a.at<=MIN_DT)return (contactOrHull(mid,undefined,keep)??contactOrHull(b,undefined,keep)) as Contact|undefined;
  return visit(a,mid,depth+1,keep)??visit(mid,b,depth+1,keep);
 }
 // Four short initial slabs avoid blowing up a whole-tick angular envelope.
 let left=f;
 const slabs=8,dt=1/slabs,move=previous?Math.hypot(previous.x-h.x,previous.y-h.y,previous.z-h.z):0;
 const rootPad=TOL+(6+move)*dt*dt+((vertical?.13+(h.normalCut==='cleave'&&age>=10?1.8:0):0)+.12)*dt;
 for(let i=1;i<=slabs;i++){const right=frame(firstAge+i*dt,i%2,seam&&i===slabs),input=broad(left,right,rootPad),found=input.length?visit(left,right,2,input):undefined;
  if(found)return found;left=right;
 }
 const endpoint=seam?frame(age,1):left;return contactOrHull(endpoint,undefined,broad(endpoint,endpoint,TOL)) as Contact|undefined;
}

/** The two actually fitted, independently open prongs (including their fine paper rims),
 * or the native folded paper leaves. In grip coordinates after longitudinal stretch.
 * Share the authored geometry with the bell rather than borrowing its copper or trigger. */
const workingFaces=()=>{
 const set:Vector3[][]=[];
 for(const r of fork)for(const s of r.slots){const v=Array.from({length:8},(_,i)=>new Vector3(s[i&1?3:0],s[i&2?4:1],s[i&4?5:2]).applyMatrix4(r.forward));
  for(const [a,b,c,d] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])set.push([v[a],v[b],v[c]],[v[a],v[c],v[d]]);
 }return set;
};
const forkWorking=workingFaces(),nativeWorking=bladeFaces.map(f=>f.v);
export function workingSteelFaces(tone:boolean){return tone?forkWorking:nativeWorking;}
/** Registered active wrist/leaf in the same coordinates as the drawable area. */
// The roll is about the blade's long Z axis, not about the hilt sideways.
 // Conservative Euclidean vertex-speed bounds on a fixed-root flat cut, ages 6..11.
 const steelRanges=[nativeWorking,forkWorking].map(faces=>{let radius=0,rollRadius=0,min=Infinity,max=-Infinity;const p=new Vector3();
  for(const f of faces)for(const v of f){p.copy(v).applyQuaternion(orientNative[1]);radius=Math.max(radius,p.length());rollRadius=Math.max(rollRadius,Math.hypot(p.x,p.y));min=Math.min(min,p.z);max=Math.max(max,p.z);}
  return {near:min,far:max,width:rollRadius,speed:.005+radius*(.34+.040)+rollRadius*.455+1e-8};
 });
 export function workingFlatSpeed(tone:boolean){return steelRanges[tone?1:0].speed;}
export const workingSteelRange=(tone:boolean)=>steelRanges[tone?1:0];
export function workingSteelMatrix(l:{x:number;y:number;z:number;dx:number;dy:number;dz:number},h:Pawn,age:number,out:Matrix4){
 const rot=turn.setFromAxisAngle(Y,Math.atan2(l.dx,l.dz)).multiply(qTmp.setFromAxisAngle(X,-Math.asin(l.dy))).multiply(qTmp.setFromAxisAngle(Z,bladeBank(h.normalCut,h.variant,age))).multiply(orientNative[1]);
 return out.compose(crown.set(l.x,l.y,l.z),rot,one);
}
