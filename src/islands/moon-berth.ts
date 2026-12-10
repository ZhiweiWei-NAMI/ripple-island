// A small exact point query of the real Moon Shell quay. No surface is
// invented between boat and shore or outside the edge / across a seam.
import {ARCHIPELAGO,groundHeight} from './world.ts';
import {COASTS} from './world-data/coast-polygons.ts';
import {visitCoastFacets} from './coast-facets.ts';
import {quayLayout,plankAt} from './harbour-planks.ts';
const points=ARCHIPELAGO['moon-shell'].routes.find(r=>r.kind==='pier')!.points;
export const MOON_QUAY=quayLayout(points[0],points[1]);
const q=MOON_QUAY;
export const nearMoonQuay=(x:number,z:number,pad=0)=>{
 const a=x-q.a.x,b=z-q.a.z,t=a*q.ux+b*q.uz,w=a*q.uz-b*q.ux;
 return t>=-1.10-pad&&t<=q.len+1.10+pad&&Math.abs(w)<=1.30+pad;
};
type Face={a:number;b:number;c:number;d:number;e:number;f:number;g:number;h:number;i:number;den:number};
type Vertex=[number,number,number];
const lo=(x:number)=>Math.floor(x*2)/2,hi=(x:number)=>Math.ceil(x*2)/2;
const rect={minX:lo(Math.min(q.a.x,q.b.x)-2.2),maxX:hi(Math.max(q.a.x,q.b.x)+2.2),
 minZ:lo(Math.min(q.a.z,q.b.z)-2.4),maxZ:hi(Math.max(q.a.z,q.b.z)+2.4)};
function clip(poly:Vertex[],axis:0|2,k:number,side:number){
 const out:Vertex[]=[];for(let i=0;i<poly.length;i++){const a=poly[(i+poly.length-1)%poly.length],b=poly[i],u=(a[axis]-k)*side,v=(b[axis]-k)*side;
  if((u<0)!==(v<0)){const t=u/(u-v);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t]);}
  if(v>=0)out.push(b);}
 return out;
}
type Field={cells:Map<number,Face[]>;terrain:typeof rect&{xyz:Float32Array}};
let field:Field|undefined;
const key=(x:number,z:number)=>Math.floor(x*2)*8192+Math.floor(z*2);
function shoreField(){
 const cells=new Map<number,Face[]>(),xyz:number[]=[],f32=Math.fround;
 visitCoastFacets(COASTS['moon-shell'] as [number,number][][],(p,r,s)=>{
  if(Math.max(p[0],r[0],s[0])<rect.minX||Math.min(p[0],r[0],s[0])>rect.maxX||
     Math.max(p[1],r[1],s[1])<rect.minZ||Math.min(p[1],r[1],s[1])>rect.maxZ)return;
  const at=(p:[number,number])=>f32(groundHeight('moon-shell',{x:p[0],z:p[1]}));
  const a=f32(p[0]),b=at(p),c=f32(p[1]),d=f32(r[0]),e=at(r),f=f32(r[1]),g=f32(s[0]),h=at(s),i=f32(s[1]),den=(f-i)*(a-g)+(g-d)*(c-i);
  if(Math.abs(den)<1e-10)return;const facet={a,b,c,d,e,f,g,h,i,den};
  for(let xx=Math.floor(2*Math.min(a,d,g));xx<=Math.floor(2*Math.max(a,d,g));xx++)
   for(let zz=Math.floor(2*Math.min(c,f,i));zz<=Math.floor(2*Math.max(c,f,i));zz++){
    const k=xx*8192+zz,fs=cells.get(k);if(fs)fs.push(facet);else cells.set(k,[facet]);
   }
  // Replace only whole half-metre physics cells in this rectangle. Clip the
  // real cap against the apron boundary: the actual dry triangles end at
  // the shoreline and absolutely nothing is installed across open water.
  let poly:Vertex[]=[[a,b,c],[g,h,i],[d,e,f]];
  for(const [axis,edge,side] of [[0,rect.minX,1],[0,rect.maxX,-1],[2,rect.minZ,1],[2,rect.maxZ,-1]] as const)poly=clip(poly,axis,edge,side);
  for(let i=1;i+1<poly.length;i++){const [P,R,S]=[poly[0],poly[i],poly[i+1]];
   if(Math.abs((R[2]-P[2])*(S[0]-P[0])-(R[0]-P[0])*(S[2]-P[2]))>1e-9)xyz.push(...P,...R,...S);
  }
 });return {cells,terrain:{...rect,xyz:Float32Array.from(xyz)}};
}
/** Metres; -Infinity means no bearing wood or land at that XZ. */
export const moonQuayTerrain=()=> (field??=shoreField()).terrain;
export function moonShoeFloor(x:number,z:number){
 // The cheap actor-range gate must not sever the sand under a long shoe:
 // this wider query apron includes the complete footprint of both legs.
 if(!nearMoonQuay(x,z,2.05))return -Infinity;
 if(plankAt(q,x,z))return q.top;
 field??=shoreField();const faces=field.cells.get(key(x,z));let y=-Infinity;
 if(faces)for(const {a,b,c,d,e,f,g,h,i,den} of faces){
  const u=((f-i)*(x-g)+(g-d)*(z-i))/den,v=((i-c)*(x-g)+(a-g)*(z-i))/den,w=1-u-v;
  if(u>=-1e-7&&v>=-1e-7&&w>=-1e-7)y=Math.max(y,u*b+v*e+w*h);
 }
 return y;
}
export function moonShoeStart(x:number,z:number){const f=moonShoeFloor(x,z);return isFinite(f)?f:groundHeight('moon-shell',{x,z});}
const smooth=(u:number)=>{u=Math.max(0,Math.min(1,u));return u*u*(3-2*u);};
/** A weight transfer, not a new berth radius: rise on the push off, then
 * absorb the step on the high side. The reverse keeps its weight on the
 * high side before lowering to the skiff. XZ and all twenty ticks stay intact. */
export function moonStepY(lo:number,hi:number,upProgress:number,arc:number){
 const u=Math.min(1,Math.max(0,upProgress));return lo+(hi-lo)*smooth(u/.62)+arc*Math.sin(Math.PI*u)**2;
}
