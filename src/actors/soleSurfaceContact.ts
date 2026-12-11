// Continuous contact: a narrow board/rope can touch the interior of a shoe
// triangle without passing beneath any one of its original vertices.
import {Vector3,Quaternion} from 'three';
import {Paper} from '../scene/paperGeometry.ts';
import {pilotHull,coil} from '../scene/skiffBody.ts';
import {MOON_QUAY as q,moonQuayTerrain} from '../islands/moon-berth.ts';
import type {PaperRig} from './PaperRig.ts';
export type HullPose={x:number;z:number;cs:number;sn:number;rc:number;rs:number;y:number};
type V=[number,number,number];
const eps=1e-10,cross=(x:number,z:number,u:number,v:number)=>x*v-u*z;
class Facet{
 x0=0;x1=0;z0=0;z1=0;y0=0;y1=0;ax=0;az=0;den=0;
 constructor(readonly p:[V,V,V]){this.sync();}
 sync(){const [a,b,c]=this.p,dx=b[0]-a[0],dz=b[2]-a[2],ex=c[0]-a[0],ez=c[2]-a[2],d=this.den=cross(dx,dz,ex,ez);
  this.x0=Math.min(a[0],b[0],c[0]);this.x1=Math.max(a[0],b[0],c[0]);this.y0=Math.min(a[1],b[1],c[1]);this.y1=Math.max(a[1],b[1],c[1]);this.z0=Math.min(a[2],b[2],c[2]);this.z1=Math.max(a[2],b[2],c[2]);
  if(Math.abs(d)>eps){this.ax=((b[1]-a[1])*ez-(c[1]-a[1])*dz)/d;this.az=(dx*(c[1]-a[1])-ex*(b[1]-a[1]))/d;}
 }
 y(x:number,z:number){const a=this.p[0];return a[1]+this.ax*(x-a[0])+this.az*(z-a[2]);}
 inside(v:V){const sg=Math.sign(this.den);for(let i=0;i<3;i++){const a=this.p[i],b=this.p[(i+1)%3];if(sg*cross(b[0]-a[0],b[2]-a[2],v[0]-a[0],v[2]-a[2])< -eps)return false;}return true;}
}
const tri=(a:V,b:V,c:V)=>new Facet([a,b,c]);
function paperFaces(a:ArrayLike<number>,keep:(i:number)=>boolean=()=>true){const fs:Facet[]=[];
 for(let i=0;i<a.length;i+=9){if(!keep(i))continue;
  const v=(j:number):V=>[Math.fround(a[i+j]),Math.fround(a[i+j+1]),Math.fround(a[i+j+2])];
  const f=tri(v(0),v(3),v(6));if(Math.abs(f.den)>eps)fs.push(f);
 }return fs;
}
function solids(){const patch=moonQuayTerrain(),land=paperFaces(patch.xyz),half=q.width/2,d=q.depth/2;for(const p of q.panels){
  const v=(s:number,t:number):V=>[Math.fround(p.x+q.uz*s+q.ux*t),Math.fround(q.top),Math.fround(p.z-q.ux*s+q.uz*t)];
  const a=v(-half,-d),b=v(half,-d),c=v(half,d),e=v(-half,d);land.push(tri(a,b,c),tri(a,c,e));
 }
 // Only the low coil sitting on the boards participates; posts, wall
 // graphics and distant decorative mesh are not invented walking planes.
 const rope=new Paper();coil(rope,q.a.x+(q.b.x-q.a.x)*.82+q.uz*.44,.095,q.a.z+(q.b.z-q.a.z)*.82-q.ux*.44,.68);
 land.push(...paperFaces(rope.p,i=>Math.abs(rope.n[i+1])>.4));
 const h=new Paper();pilotHull(h);return {land,hull:paperFaces(h.p,i=>Math.abs(h.n[i+1])>.4)};
}
let support:ReturnType<typeof solids>|undefined;
function shape(r:PaperRig,s:string){const g=r.skin.geometry,span=g.userData.courierSourceParts['Boot • grounded layered sole '+s],att=g.getAttribute('position');
 const index=new Map<string,number>(),base:V[]=[],world:V[]=[],faces:Facet[]=[];
 for(let i=span[0];i<span[1];i+=3){const frame:V[]=[];
  for(let j=0;j<3;j++){const n=i+j,p:V=[att.getX(n),att.getY(n),att.getZ(n)],key=p.join();let k=index.get(key);
   if(k===undefined){k=base.length;index.set(key,k);base.push(p);world.push([0,0,0]);}frame.push(world[k]);}
  faces.push(tri(frame[0],frame[1],frame[2]));
 }return {base,world,faces};
}
function overlap(a:Facet,b:Facet,best:number){
 if(Math.abs(a.den)<eps||Math.abs(b.den)<eps||a.x0>b.x1+eps||a.x1<b.x0-eps||a.z0>b.z1+eps||a.z1<b.z0-eps||b.y1-a.y0<=best)return best;
 for(const p of a.p)if(b.inside(p))best=Math.max(best,b.y(p[0],p[2])-p[1]);
 for(const p of b.p)if(a.inside(p))best=Math.max(best,p[1]-a.y(p[0],p[2]));
 for(let i=0;i<3;i++)for(let k=0;k<3;k++){
  const p=a.p[i],q=a.p[(i+1)%3],r=b.p[k],s=b.p[(k+1)%3],dx=q[0]-p[0],dz=q[2]-p[2],ex=s[0]-r[0],ez=s[2]-r[2],d=cross(dx,dz,ex,ez);
  if(Math.abs(d)<eps)continue;const wx=r[0]-p[0],wz=r[2]-p[2],t=cross(wx,wz,ex,ez)/d,u=cross(wx,wz,dx,dz)/d;
  if(t>=-eps&&t<=1+eps&&u>=-eps&&u<=1+eps)best=Math.max(best,r[1]+u*(s[1]-r[1])-(p[1]+t*(q[1]-p[1])));
 }return best;
}
export class SoleSurfaceContact{
 private map;private shoes;private moving;private patch:Facet[];private ready:HullPose|null=null;private v=new Vector3();
 constructor(r:PaperRig,private scale:number,extra?:Float32Array){this.patch=extra?paperFaces(extra):[];this.map=support??=solids();this.shoes={L:shape(r,'L'),R:shape(r,'R')};
  this.moving=this.map.hull.map(()=>tri([0,0,0],[0,0,0],[0,0,0]));
 }
 bearing(s:'L'|'R',pivot:Vector3,local:Vector3,rot:Quaternion,boat:HullPose|null,land:boolean,minimum:number){
  if(boat&&this.ready!==boat){const {cs,sn,rc,rs}=boat;
   for(let i=0;i<this.moving.length;i++){const base=this.map.hull[i],world=this.moving[i];for(let n=0;n<3;n++){
    const [x,y,z]=base.p[n],p=world.p[n],X=rc*x-rs*y;p[0]=boat.x+X*cs+z*sn;p[1]=boat.y+rs*x+rc*y;p[2]=boat.z-X*sn+z*cs;
   }world.sync();}this.ready=boat;
  }
  const h=this.shoes[s],v=this.v;let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;
  for(let i=0;i<h.base.length;i++){const b=h.base[i],t=h.world[i];v.set(...b).sub(local).multiplyScalar(this.scale).applyQuaternion(rot);
   t[0]=pivot.x+v.x;t[1]=v.y;t[2]=pivot.z+v.z;x0=Math.min(x0,t[0]);x1=Math.max(x1,t[0]);z0=Math.min(z0,t[2]);z1=Math.max(z1,t[2]);
  }for(const f of h.faces)f.sync();
  const check=(fs:Facet[])=>{for(const f of fs){if(f.x0>x1||f.x1<x0||f.z0>z1||f.z1<z0)continue;for(const shoe of h.faces)minimum=overlap(shoe,f,minimum);}};
  if(land)check(this.map.land);if(boat)check(this.moving);check(this.patch);return minimum;
 }
}
