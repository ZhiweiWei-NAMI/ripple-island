// Original low-poly papercraft scenery. Metres; x/z in footprint, +y skyward.
import * as T from 'three';
export type Pt=[number,number]; export type Vec=[number,number,number]; export type Hex=string;
export const V=(x:number,y:number,z:number):Vec=>[x,y,z];
export function rand(s:number){return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
let cache=new Map<string,T.Color>();
const col=(s:string)=>{let c=cache.get(s);if(!c){c=new T.Color(s);cache.set(s,c);}return c;};
export class Paper {
 p:number[]=[]; c:number[]=[]; n:number[]=[];
 tri(a:Vec,b:Vec,c:Vec,color:Hex,k=1,cc?:[Hex,Hex,Hex]) {
  const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2], vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,m=Math.hypot(nx,ny,nz);
  if(m<1e-7)return; nx/=m;ny/=m;nz/=m;
  let h=0;for(const q of [a,b,c]){this.p.push(...q);this.n.push(nx,ny,nz);const co=col(cc?cc[h++]:color);this.c.push(co.r*k,co.g*k,co.b*k);}
 }
 quad(a:Vec,b:Vec,c:Vec,d:Vec,k:Hex,f=1){this.tri(a,b,c,k,f);this.tri(a,c,d,k,f);}
 cap(loop:Pt[],y:number,color:Hex,gain=1){const idx=T.ShapeUtils.triangulateShape(loop.map(([x,z])=>new T.Vector2(x,z)),[]);for(const [i,j,k] of idx)this.tri(V(loop[i][0],y,loop[i][1]),V(loop[k][0],y,loop[k][1]),V(loop[j][0],y,loop[j][1]),color,gain);}
 surface(loop:Vec[],k:Hex){for(let j=1;j<loop.length-1;j++)this.tri(loop[0],loop[j],loop[j+1],k);}
 geom(){const b=new T.BufferGeometry();const uv:number[]=[];for(let i=0;i<this.p.length;i+=3){let nx=Math.abs(this.n[i]),ny=Math.abs(this.n[i+1]),nz=Math.abs(this.n[i+2]);uv.push((ny>nx&&ny>nz?this.p[i]:nx>nz?this.p[i+2]:this.p[i])*.67,(ny>nx&&ny>nz?this.p[i+2]:this.p[i+1])*.67);}b.setAttribute('uv',new T.Float32BufferAttribute(uv,2));b.setAttribute('position',new T.Float32BufferAttribute(this.p,3));b.setAttribute('normal',new T.Float32BufferAttribute(this.n,3));b.setAttribute('color',new T.Float32BufferAttribute(this.c,3));b.computeBoundingSphere();return b;}
}
export const area=(p:Pt[])=>p.reduce((a,v,i)=>a+(v[0]*p[(i+1)%p.length][1]-v[1]*p[(i+1)%p.length][0]),0)/2;
export const ccw=(p:Pt[])=>area(p)>0?p:p.reverse();
export function normal(loop:Pt[],i:number):Pt{let a=loop[(i+loop.length-1)%loop.length],b=loop[(i+1)%loop.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;return [dz/l,-dx/l]}
export function offset(p:Pt[],w:number){return p.map(([x,z],i):Pt=>{let n=normal(p,i);return [x+n[0]*w,z+n[1]*w]})}
export function sdf(p:Pt[],x:number,z:number){let d=Infinity,ins=false;for(let i=0,j=p.length-1;i<p.length;j=i++){let a=p[j],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],vx=x-a[0],vz=z-a[1],t=Math.min(1,Math.max(0,(vx*dx+vz*dz)/(dx*dx+dz*dz||1)));d=Math.min(d,(vx-dx*t)**2+(vz-dz*t)**2);if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])ins=!ins;}return Math.sqrt(d)*(ins?-1:1)}
export const lineDist=(p:readonly (readonly [number,number])[],x:number,z:number)=>{let d=1e4;for(let i=1;i<p.length;i++){let a=p[i-1],b=p[i],dx=b[0]-a[0],dz=b[1]-a[1],s=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-a[0]-dx*s,z-a[1]-dz*s))}return d};
export function cleanLoop(src:Pt[],step=.57,seed=30,jitter=.09):Pt[]{let r=rand(seed),s=ccw(src),out:Pt[]=[];for(let i=0;i<s.length;i++){let a=s[i],b=s[(i+1)%s.length],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz),n=Math.ceil(l/step);for(let j=0;j<n;j++){let t=j/n,q=j?(r()-.5)*2*jitter:0;out.push([a[0]+dx*t+dz/l*q,a[1]+dz*t-dx/l*q])}}return out}
export function isoline(f:(x:number,z:number)=>number,x0:number,x1:number,z0:number,z1:number,h=.21):Pt[]{
 const nx=Math.ceil((x1-x0)/h),nz=Math.ceil((z1-z0)/h),vals=new Float32Array((nx+1)*(nz+1));
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)vals[j*(nx+1)+i]=f(x0+i*h,z0+j*h);
 const links=new Map<string,string[]>(),pos=new Map<string,Pt>();const ep=(a:number,b:number):[string,Pt]=>{let aa=Math.min(a,b),bb=Math.max(a,b),u=vals[aa]/(vals[aa]-vals[bb]),ax=aa%(nx+1),az=Math.floor(aa/(nx+1)),bx=bb%(nx+1),bz=Math.floor(bb/(nx+1));return [aa+'_'+bb,[x0+(ax+(bx-ax)*u)*h,z0+(az+(bz-az)*u)*h]]};
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){let a=j*(nx+1)+i,v=[a,a+1,a+nx+2,a+nx+1],is:[string,Pt][]=[];for(let k=0;k<4;k++)if((vals[v[k]]<0)!==(vals[v[(k+1)%4]]<0))is.push(ep(v[k],v[(k+1)%4]));for(let k=0;k+1<is.length;k+=2){let [a,b]=[is[k],is[k+1]];pos.set(a[0],a[1]);pos.set(b[0],b[1]);if(!links.has(a[0]))links.set(a[0],[]);if(!links.has(b[0]))links.set(b[0],[]);links.get(a[0])!.push(b[0]);links.get(b[0])!.push(a[0]);}}
 let start=links.keys().next().value;if(start===undefined)return [];let curr=start,prev='',out:Pt[]=[];do{let p=pos.get(curr)!;if(!out.length||Math.hypot(p[0]-out[out.length-1][0],p[1]-out[out.length-1][1])>.34)out.push(p);let next=links.get(curr)!.find(k=>k!==prev);if(!next)break;prev=curr;curr=next;}while(curr!==start&&out.length<700);return ccw(out);}
export function ellipse(x:number,z:number,rx:number,rz:number,n=12,seed=1,rough=.06):Pt[]{let r=rand(seed);return Array.from({length:n},(_,i):Pt=>{let a=i*2*Math.PI/n,q=1+(r()-.5)*rough;return [x+Math.cos(a)*rx*q,z+Math.sin(a)*rz*q]});}
export function strips(b:Paper,a:Vec[],c:Vec[],colors:Hex[],seed=1){const r=rand(seed);for(let j=0;j<a.length;j++){let k=(j+1)%a.length;b.quad(a[j],a[k],c[k],c[j],colors[Math.floor(r()*colors.length)])}}
export function beam(b:Paper,a:Vec,c:Vec,r1:number,r2:number,color:Hex,side='#503f38',seg=6){let v=new T.Vector3(...c).sub(new T.Vector3(...a)).normalize(),n=new T.Vector3(Math.abs(v.y)>.9?1:0,Math.abs(v.y)>.9?0:1,0).cross(v).normalize(),s=v.clone().cross(n).normalize();let old:Vec[]=[],next:Vec[]=[];for(let i=0;i<seg;i++){let t=Math.PI*2*i/seg,w=n.clone().multiplyScalar(Math.cos(t)).addScaledVector(s,Math.sin(t));old.push([a[0]+w.x*r1,a[1]+w.y*r1,a[2]+w.z*r1]);next.push([c[0]+w.x*r2,c[1]+w.y*r2,c[2]+w.z*r2]);}for(let i=0;i<seg;i++){let j=(i+1)%seg;b.quad(old[i],old[j],next[j],next[i],i===2?side:color)}b.surface(next,color);}
export function drum(b:Paper,x:number,z:number,ys:number[],rs:number[],palette:Hex[][],n=9,rot=.12,rz=1){let rings=ys.map((y,i)=>Array.from({length:n},(_,j):Vec=>{let a=rot+j*Math.PI*2/n;return [x+Math.cos(a)*rs[i],y,z+Math.sin(a)*rs[i]*rz]}));for(let j=1;j<ys.length;j++)strips(b,rings[j-1],rings[j],palette[(j-1)%palette.length],Math.round(20+j*5));b.surface([...rings[rings.length-1]].reverse(),palette[palette.length-1][0]);}
export function ribbon(b:Paper,points:Vec[],width:number,col:Hex){for(let i=1;i<points.length;i++){let a=points[i-1],c=points[i],dx=c[0]-a[0],dz=c[2]-a[2],h=Math.hypot(dx,dz)||1,v:Pt=[-dz/h*width*.5,dx/h*width*.5];b.quad([a[0]-v[0],a[1],a[2]-v[1]],[a[0]+v[0],a[1],a[2]+v[1]],[c[0]+v[0],c[1],c[2]+v[1]],[c[0]-v[0],c[1],c[2]-v[1]],col);}}
export function arc(b:Paper,x:number,y:number,z:number,rx:number,rz:number,from:number,to:number,w:number,k:Hex,n=18){ribbon(b,Array.from({length:n+1},(_,j):Vec=>{let a=from+(to-from)*j/n;return [x+rx*Math.cos(a),y,z+rz*Math.sin(a)]}),w,k)}
export function box(b:Paper,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:Hex,top:Hex,angle=0){let cx=Math.cos(angle),sn=Math.sin(angle),vs=(h:number)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]):Vec=>[x+i*sx*.5*cx-j*sz*.5*sn,y+h*sy,z+i*sx*.5*sn+j*sz*.5*cx]);let a=vs(0),d=vs(1);strips(b,a,d,[color]);b.surface(d.reverse(),top)}
export function tile(b:Paper,x:number,y:number,z:number,sl:number,ss:number,ang:number,co:Hex,r:()=>number){let arr:Pt[]=[],cs=Math.cos(ang),sn=Math.sin(ang);for(let [a,k] of [[-.49,-.29],[-.33,-.48],[.37,-.42],[.5,-.13],[.45,.36],[.18,.48],[-.42,.39]]){let u=(a+(r()-.5)*.11)*sl,v=(k+(r()-.5)*.13)*ss;arr.push([x+u*cs-v*sn,z+u*sn+v*cs])}b.cap(arr,y,co)}
export function hash2(x:number,z:number){let m=Math.sin(x*127.1+z*311.7)*43758.5453123;return m-Math.floor(m)}
