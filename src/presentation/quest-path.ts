import { ARCHIPELAGO, SEA_BOUNDS, SEA_REEFS, dist, sailable, walkable, type WorldPoint as P } from '../islands/world.ts';
import { WORLD, type GameState } from '../game/contract.ts';
import { floorLegal } from '../game/physics.ts';
import type { Goal } from './quest.ts';
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
type SegmentGuard=(a:P,b:P)=>boolean;
export interface PlanSpace { legal:(p:P)=>boolean; bounds:Bounds; cell:number; sample:number; lead?:SegmentGuard; turn?:SegmentGuard; }

const between=(a:P,b:P,t:number):P=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const dot=(x:number,z:number)=>x*x+z*z;
function pointSpan(p:P,a:P,b:P){const x=b.x-a.x,z=b.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(dot(x,z)||1)));return dot(p.x-a.x-x*t,p.z-a.z-z*t);}
const orient=(a:P,b:P,p:P)=>(b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x);
function spanSpan(a:P,b:P,c:P,d:P){
 if(orient(a,b,c)*orient(a,b,d)<0&&orient(c,d,a)*orient(c,d,b)<0)return 0;
 return Math.min(pointSpan(a,c,d),pointSpan(b,c,d),pointSpan(c,a,b),pointSpan(d,a,b));
}
// Sail-space is a rectangle minus the same reef disks, room disks and corridor capsules used by sailable().
// A swept check is cheap for a short lead and catches a grazing obstacle skipped by point sampling.
const sailIslands=Object.values(ARCHIPELAGO);
function clearWater(a:P,b:P,r:number){
 const ax=Math.min(a.x,b.x),bx=Math.max(a.x,b.x),az=Math.min(a.z,b.z),bz=Math.max(a.z,b.z);
 if(!Number.isFinite(ax+bx+az+bz)||ax<SEA_BOUNDS.minX+r||bx>SEA_BOUNDS.maxX-r||az<SEA_BOUNDS.minZ+r||bz>SEA_BOUNDS.maxZ-r)return false;
 for(const reef of SEA_REEFS)if(pointSpan(reef,a,b)<(reef.r+r)**2)return false;
 for(const island of sailIslands){
  const q=island.bounds;if(bx<q.minX-r||ax>q.maxX+r||bz<q.minZ-r||az>q.maxZ+r)continue;
  for(const room of island.rooms)if(!room.arena&&pointSpan(room.at,a,b)<(room.r+r)**2)return false;
  for(const route of island.routes)for(let i=1;i<route.points.length;i++)if(spanSpan(a,b,route.points[i-1],route.points[i])<(route.r+r)**2)return false;
 }
 return true;
}
// Certify the whole short land segment with overlapping clear discs, using walkable()/floorLegal()
// at the protected radius plus the furthest point in each span. Uncertain thin joins are never lit.
function clearByCover(a:P,b:P,legal:(p:P,extra:number)=>boolean){
 const length=dist(a,b);if(!Number.isFinite(length))return false;
 let budget=Math.min(512,Math.max(64,Math.ceil(length*24)));
 const visit=(lo:number,hi:number):boolean=>{
  if(--budget<0)return false;
  const m=(lo+hi)*.5,q=between(a,b,m),half=(hi-lo)*length*.5;
  if(legal(q,half))return true;
  return half>.004&&legal(q,0)&&visit(lo,m)&&visit(m,hi);
 };
 return visit(0,1);
}
export function spaceFor(s:GameState,g:Goal):PlanSpace|null{
 const j=s.journey;if(!j||!g.target||j.region!==g.region||j.gliding)return null;
 if(j.region==='sea'){
  const r=sailable(s.hero,.48)?.48:.42;
  return {bounds:SEA_BOUNDS,cell:1.25,sample:.13,legal:p=>sailable(p,r),lead:(a,b)=>clearWater(a,b,.42),turn:(a,b)=>clearWater(a,b,.48)};
 }
 if(j.region==='arena'){
  const covers=WORLD.arena.covers.filter(v=>!s.openedCovers?.includes(v.id));
  const clear=(p:P,d:number)=>floorLegal('arena',p,.32+d)&&covers.every(v=>dist(p,v)>=v.r+.32+d);
  const segment:SegmentGuard=(a,b)=>clearByCover(a,b,clear);
  return {bounds:{minX:-9.1,maxX:8.5,minZ:-6.45,maxZ:5.75},cell:.43,sample:.07,legal:p=>clear(p,0),lead:segment,turn:segment};
 }
 if(g.island!==j.island)return null;
 const a=ARCHIPELAGO[j.island],opt=a.sites.find(p=>p.kind==='skirmish'),r=walkable(j.island,s.hero,.365,j.flags)?.365:.32;
 // A delivery is optional, but its light trail must not lead through a practice flag.
 const protect=opt&&(!g.optional||g.id.startsWith('trade:'))&&dist(s.hero,opt)>opt.reach+.25?opt:null;
 const clear=(p:P,body:number,pad:number)=>walkable(j.island,p,body+pad,j.flags)&&(!protect||dist(p,protect)>protect.reach+.22+pad);
 return {bounds:a.bounds,cell:.49,sample:.065,legal:p=>clear(p,r,0),
  lead:(a,b)=>clearByCover(a,b,(p,d)=>clear(p,.32,d)),turn:(a,b)=>clearByCover(a,b,(p,d)=>clear(p,.365,d))};
}
export function segmentClear(a:P,b:P,env:PlanSpace){const d=dist(a,b),num=Math.max(1,Math.ceil(d/env.sample));for(let i=0;i<=num;i++){const k=i/num;if(!env.legal({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k}))return false;}return true;}
class Heap{ a:{id:number,n:number}[]=[];push(id:number,n:number){let k=this.a.length;this.a.push({id,n});while(k){let p=(k-1)>>1;if(this.a[p].n<=n)break;this.a[k]=this.a[p];k=p;}this.a[k]={id,n};}pop(){const first=this.a[0],last=this.a.pop()!;if(this.a.length){let k=0;while(k*2+1<this.a.length){let c=k*2+1;if(c+1<this.a.length&&this.a[c+1].n<this.a[c].n)c++;if(last.n<=this.a[c].n)break;this.a[k]=this.a[c];k=c;}this.a[k]=last;}return first.id;}}
/** All final segments (including start/end attachments) must clear exact campaign surfaces. Never replace a failed route with a straight arrow. */
export function chartPath(start:P,target:P,reach:number,e:PlanSpace):P[]{
 if(!e.legal(start))return [];const same=(v:P)=>dist(v,target)<=reach; if(same(start)&&dist(start,target)<.24)return [start];
 const clearSpan=(a:P,b:P)=>segmentClear(a,b,e)&&(!e.lead||e.lead(a,b));
 const goals:P[]=[target];for(const proportion of [.6,.9])for(let k=0;k<16;k++){const t=k*Math.PI/8;goals.push({x:target.x+Math.cos(t)*reach*proportion,z:target.z+Math.sin(t)*reach*proportion});}const ends=goals.filter(q=>e.legal(q)).sort((a,b)=>dist(target,a)-dist(target,b)||dist(start,a)-dist(start,b));if(!ends.length)return [];
 for(const v of ends.slice(0,3))if(clearSpan(start,v))return [start,v];
 const c=e.cell,x0=Math.floor(e.bounds.minX/c)*c,z0=Math.floor(e.bounds.minZ/c)*c,nx=Math.ceil((e.bounds.maxX-x0)/c)+1,nz=Math.ceil((e.bounds.maxZ-z0)/c)+1,N=nx*nz,p=(n:number):P=>({x:x0+n%nx*c,z:z0+Math.floor(n/nx)*c}),nearest=(q:P)=>Math.min(nz-1,Math.max(0,Math.round((q.z-z0)/c)))*nx+Math.min(nx-1,Math.max(0,Math.round((q.x-x0)/c))),status=new Int8Array(N),ok=(n:number)=>{if(!status[n])status[n]=e.legal(p(n))?1:-1;return status[n]===1;};
 const before=new Int32Array(N);before.fill(-2);const cost=new Float64Array(N);cost.fill(Infinity);const heap=new Heap(),done=new Uint8Array(N);const base=nearest(start),bx=base%nx,bz=Math.floor(base/nx);
 for(let zz=-3;zz<=3;zz++)for(let xx=-3;xx<=3;xx++){const x=bx+xx,z=bz+zz;if(x<0||x>=nx||z<0||z>=nz)continue;const id=z*nx+x,q=p(id);if(dist(q,start)>c*3.25||!ok(id)||!clearSpan(start,q))continue;cost[id]=dist(start,q);before[id]=-1;heap.push(id,cost[id]+dist(q,target));}
 let finish=-1,end:P|undefined,steps=0;const offsets=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
 while(heap.a.length&&steps++<N*2){const id=heap.pop();if(done[id])continue;done[id]=1;const q=p(id),qx=id%nx,qz=Math.floor(id/nx);if(dist(q,target)<c*3+reach){end=ends.find(v=>dist(v,q)<=c*3.4&&clearSpan(q,v));if(end){finish=id;break;}}
  for(const [dx,dz]of offsets){const x=qx+dx,z=qz+dz;if(x<0||x>=nx||z<0||z>=nz)continue;const k=z*nx+x;if(done[k]||!ok(k))continue;const w=c*(dx&&dz?Math.SQRT2:1)+cost[id];if(w>=cost[k])continue;const pt=p(k);if(!clearSpan(q,pt))continue;before[k]=id;cost[k]=w;heap.push(k,w+dist(pt,target));}}
 if(finish<0||!end)return [];const raw:P[]=[end];for(let k=finish;k>=0;k=before[k])raw.push(p(k));raw.push(start);raw.reverse();const result=[raw[0]];for(let i=0;i<raw.length-1;){let k=i+1;while(k+1<raw.length&&clearSpan(raw[i],raw[k+1]))k++;result.push(raw[k]);i=k;}return result;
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

/** Render-only spacing, never changes steering, goals or the core route solver. */
export interface GuideLine { points:P[]; distances:number[]; lengths:number[]; }
export function prepareGuide(path:readonly P[],e:PlanSpace,step:number):GuideLine{
 const points:P[]=path.length?[path[0]]:[];
 const safe=e.turn??((a,b)=>segmentClear(a,b,{...e,sample:Math.min(.025,e.sample)}));
 for(let i=1;i<path.length-1;i++){
  const a=path[i-1],b=path[i],c=path[i+1],ab=dist(a,b),bc=dist(b,c);
  const cosine=((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(ab*bc||1);
  let rounded=false;
  if(cosine<.90){
   // Enough room to separate the visual beads; adjacent turns cannot consume the same leg.
   const cap=Math.min(step>=1?1.16:.94,ab*.32,bc*.32);
   for(let trim=cap;trim>=Math.min(.31,step*.43);trim*=.55){
    const u=between(b,a,trim/ab),v=between(b,c,trim/bc);
    const arc=Array.from({length:5},(_,i)=>{const t=i/4;return between(between(u,b,t),between(b,v,t),t);});
    if(!arc.slice(1).every((p,k)=>safe(arc[k],p)))continue;
    points.push(...arc);rounded=true;break;
   }
  }
  if(!rounded)points.push(b);
 }
 if(path.length>1)points.push(path[path.length-1]);
 const distances=points.length?[0]:[],lengths=points.slice(1).map((p,i)=>{const d=dist(points[i],p);distances.push(distances[i]+d);return d;});
 return {points,distances,lengths};
}
function at(line:GuideLine,s:number){
 let i=0;while(i+1<line.lengths.length&&line.distances[i+1]<s)i++;
 return between(line.points[i],line.points[i+1],Math.max(0,Math.min(1,(s-line.distances[i])/(line.lengths[i]||1))));
}
export function guideBeads(line:GuideLine,origin:P,step:number,count:number,e:PlanSpace):P[]{
 const {points,distances,lengths}=line;if(points.length<2)return [];
 const lead=e.lead??((a,b)=>segmentClear(a,b,e));
 let near=0,offset=Infinity;
 for(let i=0;i<lengths.length;i++){
  const a=points[i],b=points[i+1],len=lengths[i],t=Math.max(0,Math.min(1,((origin.x-a.x)*(b.x-a.x)+(origin.z-a.z)*(b.z-a.z))/(len*len||1)));
  const gap=dot(origin.x-(a.x+(b.x-a.x)*t),origin.z-(a.z+(b.z-a.z)*t));
  if(gap<offset){offset=gap;near=distances[i]+t*len;}
 }
 if(offset>1.45**2)return [];
 const end=distances[distances.length-1],anchor=Math.floor(near*32)/32;
 const horizon=Math.min(end,anchor+step*count),vertices=distances.filter(v=>v>anchor+.018&&v<=horizon);
 const taps=[...vertices];
 for(let t=anchor+step*.90,k=0;t<horizon&&k<count;t+=step,k++){if(!vertices.some(v=>Math.abs(v-t)<step*.26))taps.push(t);}
 taps.sort((a,b)=>a-b);
 if(!taps.length)return [];
 const first=taps[0];let replacement:number|undefined;
 if(!lead(origin,at(line,first))){
  // Rejoin the accepted segment before the distant or occluded bead. If the front of the cached
  // path can't be rejoined locally, no guide is drawn until a bounded replan succeeds.
  for(const v of [anchor+step*.34,anchor+.055,near]){
   if(v>=first-.018||v>end||dist(origin,at(line,v))<.10)continue;
   if(lead(origin,at(line,v))){replacement=v;break;}
  }
  if(replacement===undefined)return [];
 }
 if(replacement!==undefined){
  // Retain every original vertex separating the join and the next sample (including a near vertex
  // omitted by the normal spacing rule). The connecting chord cannot jump across a corner.
  for(const v of distances)if(v>replacement+.002&&v<first-.002)taps.unshift(v);
  taps.unshift(replacement);taps.sort((a,b)=>a-b);
 }
 const out:P[]=[];let last=-1,prev=origin;
 for(const t of taps){if(t-last<.002)continue;const pt=at(line,t);if(!e.legal(pt)||!lead(prev,pt))return [];last=t;out.push(pt);prev=pt;if(out.length===count)break;}
 return out;
}
