import {Box3,Matrix4,Ray,SkinnedMesh,Vector3} from 'three';
import type {ActorAdapter} from './assetAdapter.ts';
import type {Pawn} from '../game/contract.ts';
type Line={x:number;y:number;z:number;dx:number;dy:number;dz:number};
type Counts={queries:number;triangles:number;mixedVerts:number;maxFaces:number;maxVerts:number};
/** Contribution rigs need not have the Astra source topology. Index the live,
 * rendered, bound mesh itself. No invisible donor parts, cached prototype radius,
 * bind-pose bounds in world space or independently animated collision duplicate. */
export class SelectedPracticeSurface {
 private m:SkinnedMesh; private pos:Vector3[]=[];
 private rigid:{j:number;faces:number[];box:Box3;inverse:Matrix4}[]=[];private mixed:number[]=[];
 private idx:number[]=[];private deformed:Vector3[]=[];private stamp:Int32Array;private at=-1;
 private src=new Vector3();private dir=new Vector3();private ray=new Ray();private local=new Ray();
 private L=new Vector3();private D=new Vector3();private Q=new Vector3();
 constructor(a:ActorAdapter,id:string){
  const m=a.world.getObjectByName('moss.cast.'+id+'.folded-and-bound') as SkinnedMesh;
  if(!m?.isSkinnedMesh)throw Error('Missing real field skin: '+id);this.m=m;
  const g=m.geometry,p=g.getAttribute('position'),bi=g.getAttribute('skinIndex'),bw=g.getAttribute('skinWeight'),groups=new Map<number,number[]>();
  const one=Array.from({length:p.count},(_,i)=>{
   this.pos[i]=new Vector3().fromBufferAttribute(p,i);let j=-1,w=0;
   for(let k=0;k<4;k++){const v=bw.getComponent(i,k);if(v<=0)continue;const bone=bi.getComponent(i,k);if(j!==-1&&bone!==j)return -1;j=bone;w+=v;}return Math.abs(w-1)<1e-6?j:-1;
  });
  const mi=g.index,n=mi?.count??p.count,materials=Array.isArray(m.material)?m.material:[m.material];
  // Non-rendered draw ranges or hidden material batches must not award a hit.
  const ranges=Array.isArray(m.material)?g.groups:[{start:0,count:n,materialIndex:0}];
  for(const group of ranges){if(!materials[group.materialIndex??0]?.visible)continue;
   const lo=Math.max(group.start,g.drawRange.start),hi=Math.min(n,group.start+group.count,g.drawRange.start+g.drawRange.count);
   for(let k=lo;k+2<hi;k+=3){const i0=mi?mi.getX(k):k,i1=mi?mi.getX(k+1):k+1,i2=mi?mi.getX(k+2):k+2,f=k/3,j=one[i0];
    this.idx[3*f]=i0;this.idx[3*f+1]=i1;this.idx[3*f+2]=i2;
    if(j>=0&&one[i1]===j&&one[i2]===j){if(!groups.has(j))groups.set(j,[]);groups.get(j)!.push(f);}else this.mixed.push(f);
   }
  }
  for(const [j,faces] of groups){const box=new Box3();for(const f of faces)for(let i=0;i<3;i++)box.expandByPoint(this.pos[this.idx[3*f+i]]);this.rigid.push({j,faces,box:box.expandByScalar(.000001),inverse:new Matrix4()});}
  this.stamp=new Int32Array(p.count).fill(-1);
 }
 touch(tick:number,l:Line,lim:number,b:Pawn,stats:Counts){
  const m=this.m;if(!m.visible)return null;
  this.src.set(l.x,l.y,l.z);this.dir.set(l.dx,l.dy,l.dz);this.ray.set(this.src,this.dir);let near=lim,face=-1,tris=0,verts=0;
  if(this.at!==tick){this.at=tick;for(const g of this.rigid)g.inverse.copy(m.matrixWorld).multiply(m.bindMatrixInverse).multiply(m.skeleton.bones[g.j].matrixWorld).multiply(m.skeleton.boneInverses[g.j]).multiply(m.bindMatrix).invert();}
  for(const g of this.rigid){this.L.copy(this.src).applyMatrix4(g.inverse);this.D.copy(this.src).add(this.dir).applyMatrix4(g.inverse).sub(this.L);const scale=this.D.length();if(scale<1e-10)continue;
   this.local.set(this.L,this.D.multiplyScalar(1/scale));if(!this.local.intersectsBox(g.box))continue;
   for(const f of g.faces){tris++;const i=3*f;if(!this.local.intersectTriangle(this.pos[this.idx[i]],this.pos[this.idx[i+1]],this.pos[this.idx[i+2]],false,this.Q))continue;
    const d=this.Q.distanceTo(this.L)/scale;if(d>=.027&&d<near){near=d;face=f;}}
  }
  const world=(i:number)=>{if(this.stamp[i]!==tick){this.stamp[i]=tick;const v=this.deformed[i]??=new Vector3();m.getVertexPosition(i,v).applyMatrix4(m.matrixWorld);verts++;}return this.deformed[i];};
  for(const f of this.mixed){tris++;const i=3*f;if(!this.ray.intersectTriangle(world(this.idx[i]),world(this.idx[i+1]),world(this.idx[i+2]),false,this.Q))continue;
   const d=this.Q.distanceTo(this.src);if(d>=.027&&d<near){near=d;face=f;}}
  stats.queries++;stats.triangles+=tris;stats.mixedVerts+=verts;stats.maxFaces=Math.max(stats.maxFaces,tris);stats.maxVerts=Math.max(stats.maxVerts,verts);
  if(face<0)return null;const x=l.x+near*l.dx,y=l.y+near*l.dy,z=l.z+near*l.dz,n=Math.hypot(x-b.x,z-b.z)||1;
  return {span:near,x,y,z,nx:(x-b.x)/n,nz:(z-b.z)/n,face};
 }
}
