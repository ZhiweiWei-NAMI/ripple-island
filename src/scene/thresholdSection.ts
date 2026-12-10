// An architectural cutaway: section only the sheets physically *between* the
// reader and the courier. The rest of the arch stays opaque; no X-ray player or
// screen fade. Also works on Lambert/low, with no stencil or second render.
import * as T from 'three';
type Vertex=number[];
type Plane=[number,number,number,number];
export function sectionedPaper(source:T.BufferGeometry){
 const A=source.attributes,src:Vertex[]=[],stride=11;
 for(let i=0;i<A.position.count;i++)src.push([A.position.getX(i),A.position.getY(i),A.position.getZ(i),A.normal.getX(i),A.normal.getY(i),A.normal.getZ(i),A.color.getX(i),A.color.getY(i),A.color.getZ(i),A.uv.getX(i),A.uv.getY(i)]);
 const section=new T.BufferGeometry();section.boundingSphere=source.boundingSphere?.clone()??null;
 let pool:T.InterleavedBuffer,arr:Float32Array;
 function allocate(n:number){arr=new Float32Array(n*stride);pool=new T.InterleavedBuffer(arr,stride).setUsage(T.DynamicDrawUsage);for(const [name,size,offset] of [['position',3,0],['normal',3,3],['color',3,6],['uv',2,9]] as const)section.setAttribute(name,new T.InterleavedBufferAttribute(pool,size,offset));}
 allocate(Math.ceil(src.length*1.55+96));
 const hash=(p:Plane,v:Vertex)=>p[0]*v[0]+p[1]*v[1]+p[2]*v[2]+p[3];
 const mix=(p:Vertex,q:Vertex,t:number)=>p.map((v,i)=>v+(q[i]-v)*t);
 const polys:Vertex[][]=[];
 return{source,dispose(){source.dispose();section.dispose();},
  cut(hero:{x:number;y:number;z:number},basis:T.Matrix4){
   const e=basis.elements,x=hero.x,y=hero.y+.89,z=hero.z,ps:Plane[]=[];
   const add=(i:number,j:number,k:number,b:number)=>ps.push([i,j,k,b-i*x-j*y-k*z]);
   // Projected portrait of body, boots and cap, softly chamfered in paper space.
   const frame=(u:number,v:number,edge:number)=>add(u*e[0]+v*e[4],u*e[1]+v*e[5],u*e[2]+v*e[6],-edge);
   frame(1,0,.47);frame(-1,0,.47);frame(0,1,.86);frame(0,-1,.82);
   for(const i of [-1,1])for(const j of [-1,1])frame(i*.79,j*.57,.72);
   const l=Math.hypot(e[8],e[10])||1;add(-e[8]/l,0,-e[10]/l,-.045);
   let n=0;polys.length=0;
   for(let i=0;i<src.length;i+=3){const tri=[src[i],src[i+1],src[i+2]];let all=511,any=0;
    for(const v of tri){let mask=0;for(let k=0;k<ps.length;k++)if(hash(ps[k],v)>0)mask|=1<<k;all&=mask;any|=mask;}
    if(all){polys.push(tri);n+=3;continue;}if(!any)continue;
    let inside=tri;for(const p of ps){if(!inside.length)break;const out:Vertex[]=[],rest:Vertex[]=[];
     let prev=inside[inside.length-1],da=hash(p,prev);
     for(const cur of inside){const db=hash(p,cur);if((da>0)!==(db>0)){const v=mix(prev,cur,da/(da-db));out.push(v);rest.push(v);} (db>0?out:rest).push(cur);prev=cur;da=db;}
     if(out.length>=3){polys.push(out);n+=(out.length-2)*3;}inside=rest;
    }
   }
   if(n*stride>arr.length){section.dispose();allocate(Math.ceil(n*1.15));}
   let at=0;for(const poly of polys)for(let j=1;j<poly.length-1;j++){arr.set(poly[0],at);arr.set(poly[j],at+stride);arr.set(poly[j+1],at+2*stride);at+=3*stride;}
   section.setDrawRange(0,n);pool.clearUpdateRanges();pool.addUpdateRange(0,at);pool.needsUpdate=true;return section;
  }};
}
