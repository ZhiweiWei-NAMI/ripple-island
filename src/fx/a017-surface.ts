import {Ray,SkinnedMesh,Triangle,Vector3,type Object3D,type Scene} from 'three';
import type {SkillInk} from './skill-ink';
import {RULE,type Feedback} from '../game/contract.ts';
import {PLAYER_REACH} from '../game/player-reach.ts';

/** A visual witness only: the solver already accepted or rejected the hit.
 * Never move, create, delay or repeat a hit; do not paint a collider floating beside the robe.
 * Keep the original face and its barycentrics, not a stale world position or a lamp socket. */
export type RobeWitness={skin:SkinnedMesh;ids:[number,number,number];b:Vector3};
const xyz=()=>new Vector3(),a=xyz(),b=xyz(),c=xyz(),p=xyz(),n=xyz(),e0=xyz(),ht=xyz(),tip=xyz(),d=xyz();
const ray=new Ray();
let indexedXYZ:Float64Array|undefined;
const x=xyz(),y=xyz(),z=xyz(),q=xyz(),r=xyz(),u=xyz(),bary=xyz();
/** The detached paper starts at the actual steel solver's committed point.
 * The robe decal below is separate: never invent a facet when the real blade
 * touched the physical hurt body without crossing a painted triangle there. */
export function trueRobeDamage(e:Feedback){
 const hp=e.health,h=e.bladeHilt,age=e.bladeContactAge;
 return e.source==='hero'&&e.target==='boss'&&e.targetId==='sea-lantern'&&e.bladeActionId!==undefined&&
  (e.kind==='hit'||e.kind==='interrupt')&&!!hp&&hp.owner===e.targetId&&hp.after<hp.before&&
  !!h&&age!==undefined&&age>=RULE.activeStart&&age<=RULE.activeEnd&&e.y>=.019&&
  Math.hypot(e.x-h.x,e.y-h.y,e.z-h.z)<=PLAYER_REACH.ordinary+.001&&
  Math.hypot(e.nx,e.nz)>.5&&Number.isFinite(Math.hypot(e.nx,e.nz));
}
export function a017Skin(scene:Scene,e:Feedback){
 if(!(e.kind==='hit'||trueRobeDamage(e))||e.source!=='hero'||e.target!=='boss'||e.targetId!=='sea-lantern')return null;
 const m=scene.getObjectByName('moss.cast.sea-lantern.folded-and-bound') as SkinnedMesh|undefined;
 return m?.isSkinnedMesh&&m.userData.sourceRole==='A017'?m:null;
}
function read(s:SkinnedMesh,i:number,out:Vector3){return s.getVertexPosition(i,out).applyMatrix4(s.matrixWorld);}
export function witness(s:SkinnedMesh,e:Feedback,h?:Object3D,l?:Object3D,out?:RobeWitness):RobeWitness|null{
 if(!h||!l)return null;
 h.getWorldPosition(ht);l.getWorldPosition(tip);const length=d.subVectors(tip,ht).length();if(!(length>.11&&length<2.4))return null;
 ray.set(ht,d.multiplyScalar(1/length));e0.set(e.x,e.y,e.z);
 // The fixed resolver's transverse edge allowance is .06 world units. No projected/nearby substitution.
 const tolerance=.06;if(ray.distanceSqToPoint(e0)>tolerance*tolerance)return null;
 const g=s.geometry,idx=g.index,total=g.attributes.position.count,nidx=idx?.count??total;
 // The native robe has independent triangle corners. Stream them into a,b,c;
 // do not create a Vector3 per vertex on the first genuine blade intersection.
 // Indexed replacements still skin each vertex just once, at full JS precision.
 let packed:Float64Array|undefined;
 if(idx){
  if(!indexedXYZ||indexedXYZ.length<3*total)indexedXYZ=new Float64Array(3*total);
  packed=indexedXYZ;
  for(let i=0;i<total;i++)read(s,i,a).toArray(packed,3*i);
 }
 let face=-1,fa=0,fb=0,fc=0,bu=0,bv=0,bw=0,best=tolerance*tolerance;
 for(let k=0;k<nidx;k+=3){
  const i=idx?idx.getX(k):k,j=idx?idx.getX(k+1):k+1,m=idx?idx.getX(k+2):k+2;
  const A=packed?a.fromArray(packed,3*i):read(s,i,a);
  const B=packed?b.fromArray(packed,3*j):read(s,j,b);
  const C=packed?c.fromArray(packed,3*m):read(s,m,c);
  if(!ray.intersectTriangle(A,B,C,false,p)||p.distanceToSquared(ht)>length*length)continue;
  const gap=p.distanceToSquared(e0);if(gap>best)continue;
  if(!Triangle.getBarycoord(p,A,B,C,bary))continue;
  best=gap;face=k;fa=i;fb=j;fc=m;bu=bary.x;bv=bary.y;bw=bary.z;
 }
 if(face<0)return null;
 if(out){out.skin=s;out.ids[0]=fa;out.ids[1]=fb;out.ids[2]=fc;out.b.set(bu,bv,bw);return out;}
 return {skin:s,ids:[fa,fb,fc],b:xyz().set(bu,bv,bw)};
}
export function drawRobeWitness(ink:SkillInk,w:RobeWitness,age:number){
 if(age<0||age>7||!w.skin.parent)return;
 read(w.skin,w.ids[0],a);read(w.skin,w.ids[1],b);read(w.skin,w.ids[2],c);
 const max=Math.max(a.distanceTo(b),a.distanceTo(c),b.distanceTo(c));if(max<.006)return;
 // A tiny triangle of the original paper takes the load. Every point stays inside that facet,
 // with two millimetres of surface offset against z-fighting. No camera-facing depth bias.
 p.copy(a).multiplyScalar(w.b.x).addScaledVector(b,w.b.y).addScaledVector(c,w.b.z);
 Triangle.getNormal(a,b,c,n).multiplyScalar(.002);
 const k=Math.min(1,.18/max);x.copy(p).lerp(a,k).add(n);y.copy(p).lerp(b,k).add(n);z.copy(p).lerp(c,k).add(n);
 const fade=Math.min(1,(8-age)/5);ink.tri(x,y,z,'#8c653e',.78*fade,.70*fade,.12*fade);
 q.copy(y).lerp(z,.23);r.copy(x).lerp(z,.20);u.copy(x).lerp(r,.44);
 ink.quad(x,y,q,u,'#f0c789',.77*fade,.12*fade);
}
