import { ARCHIPELAGO, SEA_BOUNDS, dist, sailable, walkable, type WorldPoint as P } from '../islands/world.ts';
import { WORLD, type GameState } from '../game/contract.ts';
import { floorLegal } from '../game/physics.ts';
import type { Goal } from './quest.ts';
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
export interface PlanSpace { legal:(p:P)=>boolean; bounds:Bounds; cell:number; sample:number; }
export function spaceFor(s:GameState,g:Goal):PlanSpace|null{
 const j=s.journey;if(!j||!g.target||j.region!==g.region||j.gliding)return null;
 if(j.region==='sea'){const r=sailable(s.hero,.48)?.48:.42;return {bounds:SEA_BOUNDS,cell:1.25,sample:.13,legal:p=>sailable(p,r)};}
 if(j.region==='arena')return {bounds:{minX:-9.1,maxX:8.5,minZ:-6.45,maxZ:5.75},cell:.43,sample:.07,legal:p=>floorLegal('arena',p,.32)&&WORLD.arena.covers.every(v=>s.openedCovers?.includes(v.id)||dist(p,v)>=v.r+.32)};
 if(g.island!==j.island)return null;const a=ARCHIPELAGO[j.island],opt=a.sites.find(p=>p.kind==='skirmish'),r=walkable(j.island,s.hero,.365,j.flags)?.365:.32,alreadyAtFlag=opt&&dist(s.hero,opt)<=opt.reach+.25;return {bounds:a.bounds,cell:.49,sample:.065,legal:p=>walkable(j.island,p,r,j.flags)&&(g.optional||!opt||alreadyAtFlag||dist(p,opt)>opt.reach+.22)};
}
export function segmentClear(a:P,b:P,env:PlanSpace){const d=dist(a,b),num=Math.max(1,Math.ceil(d/env.sample));for(let i=0;i<=num;i++){const k=i/num;if(!env.legal({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k}))return false;}return true;}
class Heap{ a:{id:number,n:number}[]=[];push(id:number,n:number){let k=this.a.length;this.a.push({id,n});while(k){let p=(k-1)>>1;if(this.a[p].n<=n)break;this.a[k]=this.a[p];k=p;}this.a[k]={id,n};}pop(){const first=this.a[0],last=this.a.pop()!;if(this.a.length){let k=0;while(k*2+1<this.a.length){let c=k*2+1;if(c+1<this.a.length&&this.a[c+1].n<this.a[c].n)c++;if(last.n<=this.a[c].n)break;this.a[k]=this.a[c];k=c;}this.a[k]=last;}return first.id;}}
/** All final segments (including start/end attachments) must clear exact campaign surfaces. Never replace a failed route with a straight arrow. */
export function chartPath(start:P,target:P,reach:number,e:PlanSpace):P[]{
 if(!e.legal(start))return [];const same=(v:P)=>dist(v,target)<=reach; if(same(start)&&dist(start,target)<.24)return [start];
 const goals:P[]=[target];for(const proportion of [.6,.9])for(let k=0;k<16;k++){const t=k*Math.PI/8;goals.push({x:target.x+Math.cos(t)*reach*proportion,z:target.z+Math.sin(t)*reach*proportion});}const ends=goals.filter(q=>e.legal(q)).sort((a,b)=>dist(target,a)-dist(target,b)||dist(start,a)-dist(start,b));if(!ends.length)return [];
 for(const v of ends.slice(0,3))if(segmentClear(start,v,e))return [start,v];
 const c=e.cell,x0=Math.floor(e.bounds.minX/c)*c,z0=Math.floor(e.bounds.minZ/c)*c,nx=Math.ceil((e.bounds.maxX-x0)/c)+1,nz=Math.ceil((e.bounds.maxZ-z0)/c)+1,N=nx*nz,p=(n:number):P=>({x:x0+n%nx*c,z:z0+Math.floor(n/nx)*c}),nearest=(q:P)=>Math.min(nz-1,Math.max(0,Math.round((q.z-z0)/c)))*nx+Math.min(nx-1,Math.max(0,Math.round((q.x-x0)/c))),status=new Int8Array(N),ok=(n:number)=>{if(!status[n])status[n]=e.legal(p(n))?1:-1;return status[n]===1;};
 const before=new Int32Array(N);before.fill(-2);const cost=new Float64Array(N);cost.fill(Infinity);const heap=new Heap(),done=new Uint8Array(N);const base=nearest(start),bx=base%nx,bz=Math.floor(base/nx);
 for(let zz=-3;zz<=3;zz++)for(let xx=-3;xx<=3;xx++){const x=bx+xx,z=bz+zz;if(x<0||x>=nx||z<0||z>=nz)continue;const id=z*nx+x,q=p(id);if(dist(q,start)>c*3.25||!ok(id)||!segmentClear(start,q,e))continue;cost[id]=dist(start,q);before[id]=-1;heap.push(id,cost[id]+dist(q,target));}
 let finish=-1,end:P|undefined,steps=0;const offsets=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
 while(heap.a.length&&steps++<N*2){const id=heap.pop();if(done[id])continue;done[id]=1;const q=p(id),qx=id%nx,qz=Math.floor(id/nx);if(dist(q,target)<c*3+reach){end=ends.find(v=>dist(v,q)<=c*3.4&&segmentClear(q,v,e));if(end){finish=id;break;}}
  for(const [dx,dz]of offsets){const x=qx+dx,z=qz+dz;if(x<0||x>=nx||z<0||z>=nz)continue;const k=z*nx+x;if(done[k]||!ok(k))continue;const w=c*(dx&&dz?Math.SQRT2:1)+cost[id];if(w>=cost[k])continue;const pt=p(k);if(!segmentClear(q,pt,e))continue;before[k]=id;cost[k]=w;heap.push(k,w+dist(pt,target));}}
 if(finish<0||!end)return [];const raw:P[]=[end];for(let k=finish;k>=0;k=before[k])raw.push(p(k));raw.push(start);raw.reverse();const result=[raw[0]];for(let i=0;i<raw.length-1;){let k=i+1;while(k+1<raw.length&&segmentClear(raw[i],raw[k+1],e))k++;result.push(raw[k]);i=k;}return result;
}
export function beadsFrom(path:P[],origin:P,step=.72,count=20):P[]{
 if(path.length<2)return [];
 const starts=[0],lens:number[]=[]; let nearest=0,offset=Infinity,seg=0;
 for(let i=0;i<path.length-1;i++){
  const a=path[i],b=path[i+1],len=dist(a,b);lens.push(len);starts.push(starts[i]+len);
  const t=Math.min(1,Math.max(0,((origin.x-a.x)*(b.x-a.x)+(origin.z-a.z)*(b.z-a.z))/(len*len||1)));
  const delta=dist(origin,{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});if(delta<offset){offset=delta;nearest=starts[i]+t*len;seg=i;}
 }
 if(offset>1.45)return [];
 // Include every turn between the visible beads, including a final short leg.
 // Connecting two rendered positions cannot shave a corner off the accepted polyline.
 const total=starts[starts.length-1],horizon=Math.min(total,nearest+step*count),taps:number[]=[];
 for(let t=nearest+step*.90;t<horizon;t+=step)taps.push(t);
 for(let i=seg+1;i<starts.length;i++)if(starts[i]>nearest+.018&&starts[i]<=horizon)taps.push(starts[i]);
 taps.sort((a,b)=>a-b);const out:P[]=[];let last=-1;
 for(const t of taps){if(t-last<.002)continue;last=t;while(seg<lens.length-1&&starts[seg+1]<t)seg++;const a=path[seg],b=path[seg+1],k=Math.min(1,(t-starts[seg])/(lens[seg]||1));out.push({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k});if(out.length===count)break;}
 return out;
}
