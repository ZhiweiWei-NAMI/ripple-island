import {Box3,Matrix4,Triangle,Vector3,type SkinnedMesh} from 'three';
import {workingSteelFaces,workingSteelMatrix,workingFlatSpeed,workingSteelRange} from '../game/chime-sweep.ts';
import {ORDINARY_CUT,bladeBlock,ordinaryInFront,ordinarySteel,verticalCombatSpeed,type SteelCover,type SteelRay} from '../game/ordinary-geometry.ts';
import type {GameState,Pawn} from '../game/contract.ts';
import {originalBodySource,type NativeSkinSource} from './creatures.ts';

type Pt=Vector3;type Facet={a:Pt;b:Pt;c:Pt;box:Box3};
const vec=()=>new Vector3(),M=new Matrix4(),N=new Matrix4(),tempBox=new Box3();
const skinWorld=new Vector3(),nA=vec(),nB=vec(),ab=vec(),ac=vec(),pt=vec(),temp=vec(),other=vec();
const eps=2e-8,faces:Facet[]=[],whole=new Box3(),tb=new Box3(),cache=new WeakMap<SkinnedMesh,SkinnedSurface>();
// The broad phase only rejects: a blend belongs to the convex hull of all weighted joints.
// All positive receipts below are actual face/face witnesses; no proxy radius, underside disk or anchor damage.
class SkinnedSurface{
 ids:number[]=[]; points:Pt[]=[]; seen:number[]=[];groups:{faces:number[];bounds:Map<number,Box3>;world:Box3}[]=[];tick=-1;private transforms:Matrix4[]=[];private cursor=0;private byBone=new Map<number,number>();
 constructor(readonly mesh:SkinnedMesh,readonly src:NativeSkinSource|undefined){}
 get length(){const g=this.mesh.geometry;return this.src?.f.length??(g.index?.count??g.attributes.position.count)/3;}
 index(offset:number){return this.mesh.geometry.index?.getX(offset)??offset;}
 compact(face:number,j:number){return this.src?this.src.f[face][j]:this.index(3*face+j);}
 visible(face:number){const m=this.mesh,g=m.geometry,r=g.drawRange,k=face*3;if(k<r.start||k+2>=r.start+r.count)return false;
  if(!Array.isArray(m.material))return m.material.visible;for(const q of g.groups)if(k>=q.start&&k+2<q.start+q.count&&m.material[q.materialIndex??0]?.visible)return true;return false;}

 /** Build the original index in bounded slices while both foxes are at their gates.
  * If a first-frame swing happens earlier, the rest is still tested exactly, without waiting. */
 warm(budget=96){const m=this.mesh,g=m.geometry,wi=g.attributes.skinIndex,ww=g.attributes.skinWeight;const end=Math.min(this.length,this.cursor+budget);
  for(;this.cursor<end;this.cursor++){const f=this.cursor,k=3*f;
   // Keep hidden material batches out at query time, not by changing geometry.
   let bone=-2;for(let j=0;j<3&&bone!==-1;j++){const i=this.index(k+j);for(let q=0;q<4;q++)if(ww.getComponent(i,q)>0){const n=wi.getComponent(i,q);if(bone===-2)bone=n;else if(bone!==n){bone=-1;break;}}}
   let i=this.byBone.get(bone);if(i===undefined||this.groups[i].faces.length>=24){i=this.groups.length;this.byBone.set(bone,i);this.groups.push({faces:[],bounds:new Map(),world:new Box3()});}
   const group=this.groups[i];group.faces.push(f);
   for(let j=0;j<3;j++){const p=this.index(k+j),id=this.compact(f,j);if(this.ids[id]===undefined)this.ids[id]=p;skinWorld.fromBufferAttribute(g.attributes.position,p);
    for(let t=0;t<4;t++){if(ww.getComponent(p,t)<=0)continue;const b=wi.getComponent(p,t);let box=group.bounds.get(b);if(!box)group.bounds.set(b,box=new Box3());box.expandByPoint(skinWorld);}}
  }
 }
 get pending(){return this.cursor;}
 bounds(tick:number){if(this.tick===tick)return;this.tick=tick;const m=this.mesh;
  for(let j=0;j<m.skeleton.bones.length;j++)(this.transforms[j]??=new Matrix4()).copy(m.matrixWorld).multiply(m.bindMatrixInverse).multiply(m.skeleton.bones[j].matrixWorld).multiply(m.skeleton.boneInverses[j]).multiply(m.bindMatrix);
  for(const g of this.groups){g.world.makeEmpty();for(const [j,b] of g.bounds){
   g.world.union(tempBox.copy(b).applyMatrix4(this.transforms[j]));}g.world.expandByScalar(eps);}
 }
 vertex(i:number,at:number){if(this.seen[i]!==this.tick){this.seen[i]=this.tick;const p=this.points[i]??=vec();this.mesh.getVertexPosition(this.ids[i]??at,p).applyMatrix4(this.mesh.matrixWorld);}return this.points[i];}
}
// Return an intersection point for segments piercing a face, including coplanar edge grazes.
function poles(a:Pt,n:Pt,x:Pt){return n.dot(temp.subVectors(x,a));}
function side(a:Pt,b:Pt,c:Pt,p:Pt){return Triangle.containsPoint(p,a,b,c);}
function line(a:Pt,b:Pt,d0:number,d1:number,x:Pt,y:Pt,z:Pt,n:Pt,cb:(p:Pt)=>void){
 if(Math.abs(d0)<=eps&&side(x,y,z,a))cb(a);
 if((d0<0)!==(d1<0)&&Math.abs(d0-d1)>1e-14){pt.lerpVectors(a,b,d0/(d0-d1));if(side(x,y,z,pt))cb(pt);}
 // Coplanar edges can cross even when neither triangle contains a vertex.
 if(Math.abs(d0)>eps||Math.abs(d1)>eps)return;
 const run=(u:Pt,v:Pt)=>{ab.subVectors(b,a);ac.subVectors(v,u);const dem=other.crossVectors(ab,ac).dot(n);if(Math.abs(dem)<1e-16)return;
  temp.subVectors(u,a);const t=other.crossVectors(temp,ac).dot(n)/dem,h=other.crossVectors(temp,ab).dot(n)/dem;
  if(t>=0&&t<=1&&h>=0&&h<=1)cb(pt.lerpVectors(a,b,t));};run(x,y);run(y,z);run(z,x);
}
function cross(a:Pt,b:Pt,c:Pt,f:Facet,cb:(p:Pt)=>void){const x=f.a,y=f.b,z=f.c;
 nB.crossVectors(ab.subVectors(y,x),ac.subVectors(z,x));const d=nB.length();if(d<1e-13)return;nB.multiplyScalar(1/d);
 const d0=poles(x,nB,a),d1=poles(x,nB,b),d2=poles(x,nB,c);if(Math.min(d0,d1,d2)>eps||Math.max(d0,d1,d2)<-eps)return;
 nA.crossVectors(ab.subVectors(b,a),ac.subVectors(c,a));const e=nA.length();if(e<1e-13)return;nA.multiplyScalar(1/e);
 const d3=poles(a,nA,x),d4=poles(a,nA,y),d5=poles(a,nA,z);if(Math.min(d3,d4,d5)>eps||Math.max(d3,d4,d5)<-eps)return;
 line(a,b,d0,d1,x,y,z,nB,cb);line(b,c,d1,d2,x,y,z,nB,cb);line(c,a,d2,d0,x,y,z,nB,cb);
 line(x,y,d3,d4,a,b,c,nA,cb);line(y,z,d4,d5,a,b,c,nA,cb);line(z,x,d5,d3,a,b,c,nA,cb);
}
// Exact Euclidean separation of two nonintersecting triangles comes from a vertex/face
// or an edge/edge pair. Used ONLY to prune time, never as an impact tolerance.
const U=vec(),V=vec(),W=vec(),K=vec(),R=vec(),triangle=new Triangle(),volume=new Box3(),expanded=new Box3();
const clamp01=(x:number)=>Math.max(0,Math.min(1,x));
function segDistance(a:Pt,b:Pt,c:Pt,d:Pt){U.subVectors(b,a);V.subVectors(d,c);W.subVectors(a,c);const u=U.lengthSq(),v=V.lengthSq(),uv=U.dot(V),uw=U.dot(W),vw=V.dot(W);
 let t=0,z=0;if(u<=1e-20){z=v?clamp01(vw/v):0;}else if(v<=1e-20){t=clamp01(-uw/u);}else{const den=u*v-uv*uv;t=den>1e-22?clamp01((uv*vw-uw*v)/den):0;z=(uv*t+vw)/v;if(z<0){z=0;t=clamp01(-uw/u);}else if(z>1){z=1;t=clamp01((uv-uw)/u);}}
 return K.copy(W).addScaledVector(U,t).addScaledVector(V,-z).lengthSq();}
function within(a:Pt,b:Pt,c:Pt,F:Facet,r:number){const x=F.a,y=F.b,z=F.c,limit=r*r;
 triangle.set(a,b,c);if(triangle.closestPointToPoint(x,R).distanceToSquared(x)<=limit||triangle.closestPointToPoint(y,R).distanceToSquared(y)<=limit||triangle.closestPointToPoint(z,R).distanceToSquared(z)<=limit)return true;
 triangle.set(x,y,z);if(triangle.closestPointToPoint(a,R).distanceToSquared(a)<=limit||triangle.closestPointToPoint(b,R).distanceToSquared(b)<=limit||triangle.closestPointToPoint(c,R).distanceToSquared(c)<=limit)return true;
 return segDistance(a,b,x,y)<=limit||segDistance(a,b,y,z)<=limit||segDistance(a,b,z,x)<=limit||segDistance(b,c,x,y)<=limit||segDistance(b,c,y,z)<=limit||segDistance(b,c,z,x)<=limit||segDistance(c,a,x,y)<=limit||segDistance(c,a,y,z)<=limit||segDistance(c,a,z,x)<=limit;}
let last:WeakRef<GameState>|undefined,step=-1,offset=-1,prepared=0;
function prepare(s:GameState,h:Pawn,age:number,l:SteelRay){if(s===last?.deref()&&s.tick===step&&age===offset)return;if(last?.deref()!==s)last=new WeakRef(s);step=s.tick;offset=age;
 const template=workingSteelFaces(s.journey?.equipment.weapon===3);prepared=template.length;workingSteelMatrix(l,h,age,M);whole.makeEmpty();
 for(let i=0;i<prepared;i++){const f=faces[i]??(faces[i]={a:vec(),b:vec(),c:vec(),box:new Box3()});const [a,b,c]=template[i];f.a.copy(a).applyMatrix4(M);f.b.copy(b).applyMatrix4(M);f.c.copy(c).applyMatrix4(M);f.box.makeEmpty().expandByPoint(f.a).expandByPoint(f.b).expandByPoint(f.c).expandByScalar(eps);whole.union(f.box);}}
function forSkin(m:SkinnedMesh,submittedPractice=false){if(!m?.isSkinnedMesh||!m.visible)return;let surface=cache.get(m);if(!surface){const src=originalBodySource(m);if(!src&&!submittedPractice&&(m.userData.sourceRole!=='A017'||m.userData.triPartTags?.length!==(m.geometry.index?.count??m.geometry.attributes.position.count)/3))return;surface=new SkinnedSurface(m,src);cache.set(m,surface);}return surface;}
export function warmStorySkin(m:SkinnedMesh,submittedPractice=false){forSkin(m,submittedPractice)?.warm();}
/**
 * Broad-phase coordinates for one real set of finite working faces. A bone-space
 * box may only reject; all actual receipts still need a face/face witness.
 */
const gripBounds=[false,true].map(fork=>{const box=new Box3().setFromPoints(workingSteelFaces(fork).flat());return {center:box.getCenter(vec()),half:box.getSize(vec()).multiplyScalar(.5)};});
type TimeProbe={radius:number;maybe:boolean};
export type SteelSlab={o:Vector3;d:Vector3;margin:Vector3;near:number;far:number};
export function bindBladeBounds(inverse:Matrix4,scale:Pt,out:Box3,fork:boolean,pad:number,l:SteelRay,slab:SteelSlab){
 const g=gripBounds[fork?1:0],e=inverse.elements,r=pad+1e-7,v=N.multiplyMatrices(inverse,M).elements,c=temp.copy(g.center).applyMatrix4(N),h=g.half;
 // The exact affine AABB of the bind envelope, plus a conservative time margin.
 const x=Math.abs(v[0])*h.x+Math.abs(v[4])*h.y+Math.abs(v[8])*h.z+r*scale.x,y=Math.abs(v[1])*h.x+Math.abs(v[5])*h.y+Math.abs(v[9])*h.z+r*scale.y,z=Math.abs(v[2])*h.x+Math.abs(v[6])*h.y+Math.abs(v[10])*h.z+r*scale.z;
 out.min.set(c.x-x,c.y-y,c.z-z);out.max.set(c.x+x,c.y+y,c.z+z);slab.o.set(l.x,l.y,l.z).applyMatrix4(inverse);
 slab.d.set(e[0]*l.dx+e[4]*l.dy+e[8]*l.dz,e[1]*l.dx+e[5]*l.dy+e[9]*l.dz,e[2]*l.dx+e[6]*l.dy+e[10]*l.dz);
 const range=workingSteelRange(fork);slab.near=range.near;slab.far=range.far;slab.margin.copy(scale).multiplyScalar(range.width+r);
}
type SkinVisitor=(test:(face:number,a:Pt,b:Pt,c:Pt)=>void,indexed:{box:Box3;direct:Box3})=>void;
export function finiteBladeContact(s:GameState,h:Pawn,age:number,l:SteelRay,b:Pawn,covers:readonly SteelCover[],temporal:TimeProbe|undefined,
 visit:SkinVisitor,axialLimit?:number,parts?:string[]){
 if(b.hp<=0||b.phase==='dead'||!ordinaryInFront(h,b))return null;
 prepare(s,h,age,l);const pad=temporal?.radius??0;volume.copy(whole).expandByScalar(pad);
 let near=Infinity,x=0,y=0,z=0,face=-1,checking=-1;
 const witness=(p:Pt)=>{const dx=p.x-l.x,dy=p.y-l.y,dz=p.z-l.z,len=Math.hypot(dx,dy,dz);if(len>=near||len<.027)return;
  if(axialLimit!==undefined){const along=dx*l.dx+dy*l.dy+dz*l.dz;if(along<.027||along>axialLimit+1e-7)return;}
  // Occlude this exact point on the working edge; the gap between fork rails is never solid.
  if(covers.length){const block=bladeBlock({...l,dx:dx/len,dy:dy/len,dz:dz/len},covers,.024);if(block&&block.hit.span<len-1e-7)return;}
  near=len;x=p.x;y=p.y;z=p.z;face=checking;};
 const test=(f:number,a:Pt,b:Pt,c:Pt)=>{checking=f;tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);if(!tb.intersectsBox(volume)||temporal?.maybe&&!tb.intersectsBox(whole))return;
  for(let i=0;i<prepared;i++){const p=faces[i];if(p.box.intersectsBox(tb))cross(a,b,c,p,witness);
   if(temporal&&!temporal.maybe&&expanded.copy(p.box).expandByScalar(pad).intersectsBox(tb)&&within(a,b,c,p,pad))temporal.maybe=true;}};
 visit(test,{box:volume,direct:whole});
 if(near===Infinity)return null;const n=Math.hypot(x-b.x,z-b.z)||1;return {x,y,z,span:near,face,part:parts?.[face],nx:(x-b.x)/n,nz:(z-b.z)/n};
}
export function storyBladeContact(s:GameState,h:Pawn,age:number,l:SteelRay,b:Pawn,covers:readonly SteelCover[],m:SkinnedMesh,temporal?:TimeProbe,submittedPractice=false){
 if(b.hp<=0||b.phase==='dead'||!ordinaryInFront(h,b))return null;
 const surface=forSkin(m,submittedPractice);if(!surface)return null;
 surface.bounds(s.tick);
 return finiteBladeContact(s,h,age,l,b,covers,temporal,(accept,v)=>{
  const test=(f:number)=>{if(!surface.visible(f))return;const at=f*3;accept(f,surface.vertex(surface.compact(f,0),surface.index(at)),surface.vertex(surface.compact(f,1),surface.index(at+1)),surface.vertex(surface.compact(f,2),surface.index(at+2)));};
  for(const g of surface.groups){if(g.world.intersectsBox(temporal?.maybe?v.direct:v.box))for(const f of g.faces)test(f);}
  // No global wait or empty receiver while an index cold-starts.
  for(let f=surface.pending;f<surface.length;f++){const k=3*f,r=m.geometry.drawRange;if(k>=r.start&&k+2<r.start+r.count)test(f);}
 },submittedPractice?bladeBlock(l,covers,.024)?.hit.span??ORDINARY_CUT.radius:undefined,m.userData.triPartTags);
}
/** A missed one-sixth tick can still contain a genuine skirt-edge crossing. Search the
 * committed live target at real intermediate blade poses. The interval radius can only
 * reject; even at the last subdivision a witness must be on BOTH exposed surfaces.
 * Flat speed bounds use the actual steel radii (roll only moves their thin transverse span).
 * The monotone keyed vertical arcs have a looser bound that includes both ends' grip travel. */
const steelRadius=[false,true].map(fork=>Math.max(...workingSteelFaces(fork).flatMap(f=>f.map(v=>v.length()))));
export function storyBetween(s:GameState,h:Pawn,age:number,b:Pawn,covers:readonly SteelCover[],m:SkinnedMesh,sample:typeof storyBladeContact=storyBladeContact){
 if(age<=6||b.hp<=0||b.phase==='dead'||!ordinaryInFront(h,b))return;
 const fork=s.journey?.equipment.weapon===3,vmax=h.normalCut==='flat'?workingFlatSpeed(fork):verticalCombatSpeed(h,steelRadius[fork?1:0]),flag={radius:0,maybe:false};let visited=0;
 function find(a:number,z:number,depth:number):{hit:NonNullable<ReturnType<typeof storyBladeContact>>;age:number;l:SteelRay}|undefined{
  if(++visited>384)return;const at=(a+z)*.5,l=ordinarySteel(h,at);flag.radius=vmax*(z-a)*.5+1e-8;flag.maybe=false;
  const hit=sample(s,h,at,l,b,covers,m,flag);if(hit)return{hit,age:at,l};
  if(!flag.maybe||depth>=16)return;return find(a,at,depth+1)??find(at,z,depth+1);
 }
 // Practice has already sampled the six discrete poses. Query small brackets independently
 // to keep conservative time envelopes tight on thousands of tiny shell scales.
 if(sample!==storyBladeContact){for(let i=0;i<6;i++){const u=age-1+i/6,hit=find(u,age-1+(i+1)/6,0);if(hit)return hit;}return;}
 return find(age-1,age,0);
}
