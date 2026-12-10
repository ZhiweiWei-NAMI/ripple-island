import { Box3, Ray, Vector3 } from 'three';
import type { NativeCreature } from './creatures.ts';

/** Paper thickness/aim generosity, measured orthogonally to the finite steel ray.
 * This is not forward reach, and never shrinks/changes the hero's steel. */
export const KITE_PAPER_EDGE=.042;
const MIN_STEEL=.027, EPS=1e-7;
type P={x:number;y:number;z:number};
type Steel=P&{dx:number;dy:number;dz:number};
export type KiteSheetTouch=P&{span:number;gap:number;face:number;sheet:P;nx:number;nz:number};
type Face={id:number;ij:readonly [number,number,number];box:Box3};
type Template={readback:number[];faces:readonly {id:number;ij:readonly [number,number,number]}[]};
let authored:Template|undefined;
function topology(actor:NativeCreature):Template {
 if(authored)return authored;
 const t=actor.fieldTopology(), ids=new Map<number,number>(), readback:number[]=[];
 const strike=(i:number)=>/^body$|^nose$|^rim\.[LR]$/.test(t.b[i]?.[0]??'');
 const reliable=(v:number[])=>{
  if(v.length===4)return strike(v[3]);
  for(let i=3;i<v.length;i+=2)if(v[i+1]>0&&strike(v[i]))return true;
  return false;
 };
 const vertex=(source:number,meshIndex:number)=>{
  let j=ids.get(source);if(j===undefined){j=readback.length;readback.push(meshIndex);ids.set(source,j);}return j;
 };
 const faces:Array<Template['faces'][number]>=[];
 for(let id=0;id<t.f.length;id++){
  const [a,b,c]=t.f[id];if(![a,b,c].every(i=>reliable(t.v[i])))continue;
  faces.push({id,ij:[vertex(a,id*3),vertex(b,id*3+1),vertex(c,id*3+2)]});
 }
 if(!faces.length)throw Error('Paper kite native body/wing topology is missing');
 return authored={readback,faces};
}

function overlaps(a:Box3,b:Box3){return a.intersectsBox(b);}
function ahead(a:number,b:number,c:number,d:number){return Math.max(a,b,c)>=d;}
function inBand(v:number,low:number,high:number){return v>=low-EPS&&v<=high+EPS;}
/** Existing rig owns all transforms. The first use per submitted fixed step skins
 * each distinct body/wing vertex once; the short AABB test is only acceleration.
 * The decorative tail is not a hurtbox. No full-screen or framebuffer queries. */
export class KiteContactSurface {
 readonly bodyVertices:number;
 readonly bodyFaces:number;
 private readonly template:Template;
 private readonly verts:Vector3[];
 private readonly faces:Face[];
 private readonly body=new Box3();
 private readonly band=new Box3();
 private readonly o=new Vector3();
 private readonly u=new Vector3();
 private readonly ray=new Ray();
 private readonly q=new Vector3();
 private readonly edge=new Vector3();
 private readonly temp=new Vector3();
 private readonly capA=new Vector3();
 private readonly capB=new Vector3();
 private seen=-1;
 constructor(private readonly actor:NativeCreature){
  this.template=topology(actor);
  this.verts=this.template.readback.map(()=>new Vector3());
  this.faces=this.template.faces.map(f=>({...f,box:new Box3()}));
  this.bodyVertices=this.verts.length;this.bodyFaces=this.faces.length;
 }
 private pose(tick:number){
  if(this.seen===tick)return;this.seen=tick;
  const m=this.actor.rig.skin;this.body.makeEmpty();
  this.verts.forEach((v,i)=>{m.getVertexPosition(this.template.readback[i],v).applyMatrix4(m.matrixWorld);this.body.expandByPoint(v);});
  for(const {ij:[a,b,c],box} of this.faces)box.makeEmpty().expandByPoint(this.verts[a]).expandByPoint(this.verts[b]).expandByPoint(this.verts[c]);
 }
 touch(poseTick:number,l:Steel,limit:number,origin:P,visible:(p:P)=>boolean=()=>true):KiteSheetTouch|null{
  if(limit<=MIN_STEEL+EPS||poseTick<0)return null;
  this.pose(poseTick);
  const {o,u,ray,q,band,temp}=this,lo=MIN_STEEL,hi=limit-EPS;
  o.set(l.x,l.y,l.z);u.set(l.dx,l.dy,l.dz);ray.set(o,u);
  band.makeEmpty().expandByPoint(q.copy(o).addScaledVector(u,lo))
    .expandByPoint(q.copy(o).addScaledVector(u,hi)).expandByScalar(KITE_PAPER_EDGE);
  if(!overlaps(this.body,band))return null;
  let best:KiteSheetTouch|null=null,front=hi,bestGap=Infinity;
  const spanOf=(p:Vector3)=>(p.x-o.x)*u.x+(p.y-o.y)*u.y+(p.z-o.z)*u.z;
  const claim=(p:Vector3,span:number,face:number)=>{
   if(!inBand(span,lo,front)||span>=limit)return;
   const x=l.x+span*l.dx,y=l.y+span*l.dy,z=l.z+span*l.dz, gap2=(p.x-x)**2+(p.y-y)**2+(p.z-z)**2;
   if(gap2>KITE_PAPER_EDGE*KITE_PAPER_EDGE+EPS*EPS||(Math.abs(front-span)<EPS&&gap2>=bestGap)||!visible(p))return;
   const n=Math.hypot(x-origin.x,z-origin.z)||1;
   front=span;bestGap=gap2;
   best={x,y,z,nx:(x-origin.x)/n,nz:(z-origin.z)/n,span,face,gap:Math.sqrt(gap2),sheet:{x:p.x,y:p.y,z:p.z}};
  };
  // Nearest point on an edge after clipping the edge to the blade's axial
  // interval. Its gap is orthogonal, so not even a wing tip beyond the point
  // of the actual steel or cover can sneak in through an end-cap sphere.
  const checkEdge=(a:Vector3,b:Vector3,s:number,t:number,id:number)=>{
   const d=t-s;let first=0,last=1;
   if(Math.abs(d)>EPS){const x=(lo-s)/d,y=(front-s)/d;first=Math.max(0,Math.min(x,y));last=Math.min(1,Math.max(x,y));}
   else if(!inBand(s,lo,front))return;
   if(first>last)return;
   this.edge.subVectors(b,a).addScaledVector(u,-d);
   const vx=a.x-o.x-s*u.x,vy=a.y-o.y-s*u.y,vz=a.z-o.z-s*u.z;
   const n=this.edge.lengthSq(),i=n<EPS*EPS?first:Math.min(last,Math.max(first,-(vx*this.edge.x+vy*this.edge.y+vz*this.edge.z)/n));
   claim(temp.copy(a).lerp(b,i),s+d*i,id);
  };
  for(const {id,ij:[i,j,k],box} of this.faces){
   if(!overlaps(box,band))continue;
   const a=this.verts[i],b=this.verts[j],c=this.verts[k],sa=spanOf(a),sb=spanOf(b),sc=spanOf(c);
   if(!ahead(sa,sb,sc,lo)||Math.min(sa,sb,sc)>front)continue;
   if(ray.intersectTriangle(a,b,c,false,q)){const raw=spanOf(q);if(inBand(raw,lo,front)){claim(q,raw,id);continue;}}
   checkEdge(a,b,sa,sb,id);checkEdge(b,c,sb,sc,id);checkEdge(c,a,sc,sa,id);
   // Clipping creates two additional boundaries at the flat ends of the
   // swept segment. Their edges are real points on this same visible face.
   // If the projected origin is inside, the exact ray branch above owns it.
   const cap=(cut:number)=>{
    if(cut<=Math.min(sa,sb,sc)+EPS||cut>=Math.max(sa,sb,sc)-EPS)return;
    let count=0;
    const take=(x:Vector3,y:Vector3,n:number,m:number)=>{
     if((n<=cut&&m>cut)||(m<=cut&&n>cut)){(count++===0?this.capA:this.capB).copy(x).lerp(y,(cut-n)/(m-n));}
    };
    take(a,b,sa,sb);take(b,c,sb,sc);take(c,a,sc,sa);
    if(count===2)checkEdge(this.capA,this.capB,cut,cut,id);
   };
   cap(lo);cap(front);
  }
  return best;
 }
}
