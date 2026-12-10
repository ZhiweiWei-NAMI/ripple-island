import type {Hull} from './coastLand';
/** Exact clipped Euclidean coast distance. Interior spans have depth zero; an edge farther
 * than the old 3.7m search cap cannot influence this port of the same R8 material. */
export function shoreDepth(hulls:readonly Hull[],x0:number,z0:number,width:number,height:number,W:number,H:number){
 const n=W*H,limit=3.7,limit2=limit*limit,ground=new Uint8Array(n),d2=new Float64Array(n),out=new Uint8Array(n);
 const X=Float64Array.from({length:W},(_,i)=>x0+(i+.5)*width/W),Z=Float64Array.from({length:H},(_,i)=>z0+(i+.5)*height/H);
 d2.fill(limit2);
 const lower=(a:Float64Array,q:number)=>{let l=0,r=a.length;while(l<r){let m=(l+r)>>>1;if(a[m]<q)l=m+1;else r=m;}return l;};
 // Original point-in-polygon half-open edge rule, evaluated once per row instead of per pixel.
 for(const a of hulls){const p=a.water,lo=lower(Z,a.bb[2]),hi=Math.min(H,lower(Z,a.bb[3])+1),cut:number[]=[];
  for(let y=lo;y<hi;y++){let z=Z[y];cut.length=0;
   for(let i=0,j=p.length-1;i<p.length;j=i++){let a=p[i],b=p[j];if((a[1]>z)!==(b[1]>z))cut.push((b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]);}
   cut.sort((v,w)=>v-w);for(let k=1;k<cut.length;k+=2)ground.fill(1,y*W+lower(X,cut[k-1]),y*W+lower(X,cut[k]));
  }
 }
 for(const a of hulls){const p=a.water;for(let i=0,j=p.length-1;i<p.length;j=i++){const ax=p[i][0],az=p[i][1],bx=p[j][0],bz=p[j][1],dx=bx-ax,dz=bz-az,ll=dx*dx+dz*dz||1,ix0=lower(X,Math.min(ax,bx)-limit),ix1=Math.min(W,lower(X,Math.max(ax,bx)+limit)+1),iz0=lower(Z,Math.min(az,bz)-limit),iz1=Math.min(H,lower(Z,Math.max(az,bz)+limit)+1);
   for(let y=iz0;y<iz1;y++){const vz=Z[y]-az,zd=vz*dz,off=y*W;for(let x=ix0;x<ix1;x++){let k=off+x;if(ground[k])continue;const vx=X[x]-ax,t=Math.min(1,Math.max(0,(vx*dx+zd)/ll)),u=vx-t*dx,v=vz-t*dz,q=u*u+v*v;if(q<d2[k])d2[k]=q;}}
  }}
 for(let y=0;y<H;y++){let z=Z[y];for(let x=0;x<W;x++){let k=y*W+x;if(!ground[k]){let d=Math.sqrt(d2[k])*(.49+.09*Math.sin(X[x]*1.63+z*.81));out[k]=Math.round(255*Math.min(1,d/1.80));}}}
 return out;
}
