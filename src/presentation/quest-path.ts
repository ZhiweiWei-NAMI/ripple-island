import { ARCHIPELAGO, OCEAN_Y, SEA_BOUNDS, SEA_REEFS, dist, groundHeight, sailable, walkable, type WorldPoint as P } from '../islands/world.ts';
import { WORLD, type GameState } from '../game/contract.ts';
import { floorLegal, surfaceHeight } from '../game/physics.ts';
import type { Goal } from './quest.ts';
import { readTrail } from './trail-link.ts';
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
type SegmentGuard=(a:P,b:P)=>boolean;
export interface PlanSpace {
 legal:(p:P)=>boolean;
 bounds:Bounds;
 cell:number;
 sample:number;
 lead?:SegmentGuard;
 turn?:SegmentGuard;
 penalty?:(p:P)=>number;
 pull?:SegmentGuard;
 roomy?:(p:P)=>boolean;
}
export const MAX_TRAIL_BEADS=64;
export const SEA_TRAIL_BEADS=18;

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
 let budget=64;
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
 const margin=(p:P)=>clear(p,.58,0)?.58:clear(p,.52,0)?.52:clear(p,.46,0)?.46:r;
 return {bounds:a.bounds,cell:.49,sample:.065,legal:p=>clear(p,r,0),
  lead:(a,b)=>clearByCover(a,b,(p,d)=>clear(p,.32,d)),
  turn:(a,b)=>clearByCover(a,b,(p,d)=>clear(p,.365,d)),
  penalty:p=>!clear(p,.48,0)?.45:!clear(p,.60,0)?.18:0,
  pull:(a,b)=>{const m=Math.min(margin(a),margin(b));return clearByCover(a,b,(p,d)=>clear(p,m,d));},
  roomy:p=>clear(p,.56,0)};
}
export function segmentClear(a:P,b:P,env:PlanSpace){const d=dist(a,b),num=Math.max(1,Math.ceil(d/env.sample));for(let i=0;i<=num;i++){const k=i/num;if(!env.legal({x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k}))return false;}return true;}
class Heap{ a:{id:number,n:number}[]=[];push(id:number,n:number){let k=this.a.length;this.a.push({id,n});while(k){let p=(k-1)>>1;if(this.a[p].n<=n)break;this.a[k]=this.a[p];k=p;}this.a[k]={id,n};}pop(){const first=this.a[0],last=this.a.pop()!;if(this.a.length){let k=0;while(k*2+1<this.a.length){let c=k*2+1;if(c+1<this.a.length&&this.a[c+1].n<this.a[c].n)c++;if(last.n<=this.a[c].n)break;this.a[k]=this.a[c];k=c;}this.a[k]=last;}return first.id;}}
/** All final segments (including start/end attachments) must clear exact campaign surfaces. Never replace a failed route with a straight arrow. */
export function chartPath(start:P,target:P,reach:number,e:PlanSpace):P[]{
 if(!e.legal(start))return [];const same=(v:P)=>dist(v,target)<=reach; if(same(start)&&dist(start,target)<.24)return [start];
 const goals:P[]=[target],rings=e.roomy?[.86,.72,.94,.56]:[.6,.9];
 for(const proportion of rings)for(let k=0;k<16;k++){const t=k*Math.PI/8;goals.push({x:target.x+Math.cos(t)*reach*proportion,z:target.z+Math.sin(t)*reach*proportion});}
 const stand=reach*.86,roomy=e.roomy;
 const ends=goals.filter(q=>e.legal(q)).sort((a,b)=>roomy
  ?(Number(roomy(b))-Number(roomy(a)))||Math.abs(dist(target,a)-stand)-Math.abs(dist(target,b)-stand)||dist(start,a)-dist(start,b)
  :dist(target,a)-dist(target,b)||dist(start,a)-dist(start,b));
 if(!ends.length)return [];
 const pullOk:SegmentGuard=e.pull??((a,b)=>segmentClear(a,b,e));
 for(const v of ends.slice(0,3))if(segmentClear(start,v,e)&&pullOk(start,v))return [start,v];
 const c=e.cell,x0=Math.floor(e.bounds.minX/c)*c,z0=Math.floor(e.bounds.minZ/c)*c,nx=Math.ceil((e.bounds.maxX-x0)/c)+1,nz=Math.ceil((e.bounds.maxZ-z0)/c)+1,N=nx*nz,p=(n:number):P=>({x:x0+n%nx*c,z:z0+Math.floor(n/nx)*c}),nearest=(q:P)=>Math.min(nz-1,Math.max(0,Math.round((q.z-z0)/c)))*nx+Math.min(nx-1,Math.max(0,Math.round((q.x-x0)/c))),status=new Int8Array(N),ok=(n:number)=>{if(!status[n])status[n]=e.legal(p(n))?1:-1;return status[n]===1;};
 const before=new Int32Array(N);before.fill(-2);const cost=new Float64Array(N);cost.fill(Infinity);const heap=new Heap(),done=new Uint8Array(N);const base=nearest(start),bx=base%nx,bz=Math.floor(base/nx);
 for(let zz=-3;zz<=3;zz++)for(let xx=-3;xx<=3;xx++){const x=bx+xx,z=bz+zz;if(x<0||x>=nx||z<0||z>=nz)continue;const id=z*nx+x,q=p(id);if(dist(q,start)>c*3.25||!ok(id)||!segmentClear(start,q,e))continue;cost[id]=dist(start,q)*(1+(e.penalty?e.penalty(q)*.5:0));before[id]=-1;heap.push(id,cost[id]+dist(q,target));}
 let finish=-1,end:P|undefined,steps=0;const offsets=[[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
 while(heap.a.length&&steps++<N*2){const id=heap.pop();if(done[id])continue;done[id]=1;const q=p(id),qx=id%nx,qz=Math.floor(id/nx);if(dist(q,target)<c*3+reach){end=ends.find(v=>dist(v,q)<=c*3.4&&segmentClear(q,v,e));if(end){finish=id;break;}}
  for(const [dx,dz]of offsets){const x=qx+dx,z=qz+dz;if(x<0||x>=nx||z<0||z>=nz)continue;const k=z*nx+x;if(done[k]||!ok(k))continue;const pt=p(k),pen=e.penalty?(e.penalty(q)+e.penalty(pt))*.5:0,w=c*(dx&&dz?Math.SQRT2:1)*(1+pen)+cost[id];if(w>=cost[k])continue;if(!segmentClear(q,pt,e))continue;before[k]=id;cost[k]=w;heap.push(k,w+dist(pt,target));}}
 if(finish<0||!end)return [];const raw:P[]=[end];for(let k=finish;k>=0;k=before[k])raw.push(p(k));raw.push(start);raw.reverse();
 const pull=[raw[0]];for(let i=0;i<raw.length-1;){let k=i+1;while(k+1<raw.length&&segmentClear(raw[i],raw[k+1],e)&&pullOk(raw[i],raw[k+1]))k++;pull.push(raw[k]);i=k;}
 return pull;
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
export interface GuideLine { points:P[]; distances:number[]; lengths:number[]; curved:boolean; }
function roundPass(input:readonly P[],safe:SegmentGuard,cosCap:number,legShare:number,trims:readonly number[]):P[]{
 if(input.length<3)return [...input];
 const points:P[]=[input[0]];
 const pushUnique=(q:P)=>{if(dist(points[points.length-1],q)>1e-5)points.push(q);};
 for(let i=1;i<input.length-1;i++){
  const a=input[i-1],b=input[i],c=input[i+1],ab=dist(a,b),bc=dist(b,c);
  const cosine=((b.x-a.x)*(c.x-b.x)+(b.z-a.z)*(c.z-b.z))/(ab*bc||1);
  let rounded=false;
  if(cosine<cosCap){
   const cap=Math.min(ab*legShare,bc*legShare);
   const candidates=[cap,...trims.filter(t=>t<cap-.01)].filter(t=>t>=trims[trims.length-1]);
   for(const trim of candidates){
    const u=between(b,a,trim/ab),v=between(b,c,trim/bc);
    const arc=Array.from({length:7},(_,k)=>{const t=k/6;return between(between(u,b,t),between(b,v,t),t);});
    if(!arc.slice(1).every((p,k)=>safe(arc[k],p)))continue;
    for(const q of arc)pushUnique(q);
    rounded=true;break;
   }
  }
  if(!rounded)pushUnique(b);
 }
 pushUnique(input[input.length-1]);
 return points;
}
export function prepareGuide(path:readonly P[],e:PlanSpace,step:number):GuideLine{
 const safe=e.turn??((a,b)=>segmentClear(a,b,{...e,sample:Math.min(.025,e.sample)}));
 const p1Trims=step>=1?[1.68,1.46,1.28,1.14,.98,.84,.70,.58,.46,.36,.28]:[1.12,.96,.82,.70,.58,.48,.39,.31,.24];
 const p2Trims=step>=1?[.72,.56,.42,.30,.20,.12]:[.50,.38,.28,.20,.13,.09];
 const pass1=roundPass(path,safe,.90,.42,p1Trims);
 const points=pass1.length>path.length?roundPass(pass1,safe,.98,.42,p2Trims):pass1;
 const distances=points.length?[0]:[],lengths=points.slice(1).map((p,i)=>{const d=dist(points[i],p);distances.push(distances[i]+d);return d;});
 return {points,distances,lengths,curved:points.length>2};
}
function at(line:GuideLine,s:number){
 let i=0;while(i+1<line.lengths.length&&line.distances[i+1]<s)i++;
 return between(line.points[i],line.points[i+1],Math.max(0,Math.min(1,(s-line.distances[i])/(line.lengths[i]||1))));
}
export function guideBeads(line:GuideLine,origin:P,step:number,count:number,e:PlanSpace):P[]{
 const {points,distances,lengths}=line;if(points.length<2||count<=0)return [];
 const lead=e.lead??((a,b)=>segmentClear(a,b,e));
 const safe=e.turn??((a,b)=>segmentClear(a,b,{...e,sample:Math.min(.025,e.sample)}));
 let near=0,offset=Infinity;
 for(let i=0;i<lengths.length;i++){
  const a=points[i],b=points[i+1],len=lengths[i],t=Math.max(0,Math.min(1,((origin.x-a.x)*(b.x-a.x)+(origin.z-a.z)*(b.z-a.z))/(len*len||1)));
  const gap=dot(origin.x-(a.x+(b.x-a.x)*t),origin.z-(a.z+(b.z-a.z)*t));
  if(gap<offset){offset=gap;near=distances[i]+t*len;}
 }
 if(offset>1.45**2)return [];
 const end=distances[distances.length-1];
 if(end-near<.08)return [];
 const effStep=line.curved?step*.68:step;
 const anchor=Math.floor(near*32)/32;
 const firstCheck=safe(origin,origin)?(a:P,b:P)=>lead(a,b)&&safe(a,b):lead;
 let s0=Math.min(end,anchor+effStep*.90);
 if(s0<=near+.02)s0=Math.min(end,near+Math.min(effStep*.75,(end-near)*.5));
 if(!firstCheck(origin,at(line,s0))){
  let found:number|undefined;
  for(const check of [firstCheck,lead]){
   for(const v of [anchor+effStep*.52,anchor+effStep*.34,anchor+.08,near+.06,near]){
    if(v>end||dist(origin,at(line,v))<.10)continue;
    if(check(origin,at(line,v))){found=v;break;}
   }
   if(found!==undefined)break;
  }
  if(found===undefined)return [];
  s0=found;
 }
 const maxSpan=effStep*Math.max(1,count-1);
 const sEnd=Math.min(end,s0+maxSpan);
 if(sEnd-s0<.06)return [at(line,s0)];
 const pins:number[]=[s0,sEnd];
 // Pin any unrounded sharp vertex between s0 and sEnd if a uniform chord across it would clip a wall.
 const buildUniform=(anchors:readonly number[])=>{
  const taps:number[]=[anchors[0]];
  for(let i=0;i<anchors.length-1;i++){
   const a=anchors[i],b=anchors[i+1],span=b-a;
   const segs=Math.max(1,Math.round(span/effStep));
   for(let k=1;k<=segs;k++)taps.push(a+span*(k/segs));
  }
  return taps;
 };
 let taps=buildUniform(pins);
 for(let guard=0;guard<points.length+4;guard++){
  let splitAt:number|undefined;
  for(let i=0;i<taps.length-1;i++){
   const u=taps[i],v=taps[i+1];
   if(!safe(at(line,u),at(line,v))){
    const mid=(u+v)*.5;
    let bestV:number|undefined,bestD=Infinity;
    for(const d of distances)if(d>u+.002&&d<v-.002&&!pins.some(p=>Math.abs(p-d)<.002)){
     const gap=Math.abs(d-mid);if(gap<bestD){bestD=gap;bestV=d;}
    }
    splitAt=bestV??(v-u>.04?mid:undefined);
    break;
   }
  }
  if(splitAt===undefined)break;
  pins.push(splitAt);pins.sort((a,b)=>a-b);
  taps=buildUniform(pins);
 }
 const out:P[]=[];
 for(const t of taps){
  if(out.length&&dist(out[out.length-1],at(line,t))<.002)continue;
  out.push(at(line,t));
  if(out.length===count)break;
 }
 return out;
}

export interface TrailMeshSink {
 visible:boolean;
 count:number;
 instanceMatrix:{needsUpdate:boolean};
 userData:Record<string,unknown>;
 setMatrixAt(index:number,matrix:unknown):void;
}
export interface MatrixCarrier {
 position:{set(x:number,y:number,z:number):void;y:number};
 rotation:{set(x:number,y:number,z:number):void};
 scale:{set(x:number,y:number,z:number):void};
 matrix:unknown;
 updateMatrix():void;
}
export interface GuideCache {
 key:string;
 line:GuideLine|null;
 env:PlanSpace|null;
 last:P;
 tick:number;
 checked:P|null;
 points:P[];
 ring:P|null;
}
export const emptyGuideCache=():GuideCache=>({key:'',line:null,env:null,last:{x:0,z:0},tick:0,checked:null,points:[],ring:null});
export function trailSurfaceY(s:GameState,p:P):number{
 const j=s.journey;
 if(!j||j.region==='sea')return OCEAN_Y;
 if(j.region==='arena')return surfaceHeight('arena',p);
 return groundHeight(j.island,p);
}
export function syncTrailMeshes(
 s:GameState,
 c:GuideCache,
 base:TrailMeshSink,
 glow:TrailMeshSink,
 halo:TrailMeshSink,
 ob:MatrixCarrier,
):{points:P[];ring:P|null}{
 const j=s.journey,req=readTrail(s),g=req?.goal;
 const hide=()=>{
  base.visible=glow.visible=halo.visible=false;
  if(base.count!==0||glow.count!==0||halo.count!==0){
   base.count=glow.count=halo.count=0;
   base.instanceMatrix.needsUpdate=true;
   glow.instanceMatrix.needsUpdate=true;
   halo.instanceMatrix.needsUpdate=true;
  }
  c.points=[];c.ring=null;c.checked=null;
  base.userData.waypoints=[];
  halo.userData.ring=null;
 };
 if(!s.playing||s.paused||!j||!req?.enabled||!g?.target||j.transition||s.cue||s.addCues?.length||g.combat||g.region!==j.region){
  hide();return {points:[],ring:null};
 }
 const p=s.hero,step=j.region==='sea'?1.20:.69,cap=j.region==='sea'?SEA_TRAIL_BEADS:MAX_TRAIL_BEADS;
 const key=[s.epoch,j.region,j.island,j.flags.join(','),j.region==='arena'?s.openedCovers?.length:0,g.id,g.target.x,g.target.z].join('/');
 if(key===c.key&&c.checked?.x===p.x&&c.checked.z===p.z&&c.points.length>0){
  base.visible=glow.visible=true;
  halo.visible=!!c.ring;
  return {points:c.points,ring:c.ring};
 }
 c.checked={x:p.x,z:p.z};
 let pts=key===c.key&&c.env&&c.line?guideBeads(c.line,p,step,cap,c.env):[];
 if(key!==c.key||(!pts.length&&dist(p,c.last)>.20&&s.tick-c.tick>=8)){
  c.key=key;c.env=spaceFor(s,g);c.last={x:p.x,z:p.z};c.tick=s.tick;
  c.line=c.env?prepareGuide(chartPath(c.last,g.target,(g.reach||.8)*.84,c.env),c.env,step):null;
  pts=c.env&&c.line?guideBeads(c.line,p,step,cap,c.env):[];
 }
 if(!pts.length){hide();base.userData.task=g.id;return {points:[],ring:null};}
 const endPt=c.line&&c.line.points.length?c.line.points[c.line.points.length-1]:pts[pts.length-1];
 const ring=j.region!=='sea'&&dist(endPt,g.target)<=Math.max(1.5,(g.reach||.8)+.2)&&dist(pts[pts.length-1],endPt)<=step*.45?endPt:null;
 base.visible=glow.visible=true;
 halo.visible=!!ring;
 if(
  base.userData.task===g.id&&
  pts.length===c.points.length&&
  pts.every((q,i)=>q.x===c.points[i].x&&q.z===c.points[i].z)&&
  ((ring===null&&c.ring===null)||(!!ring&&!!c.ring&&ring.x===c.ring.x&&ring.z===c.ring.z))
 )return {points:c.points,ring:c.ring};
 c.points=pts;c.ring=ring;
 base.count=glow.count=pts.length;
 for(let i=0;i<pts.length;i++){
  const t=pts[i],y=j.region==='sea'?OCEAN_Y+.075:j.region==='arena'?surfaceHeight('arena',t)+.053:groundHeight(j.island,t)+.054;
  const width=(j.region==='sea'?.20:.141)*(i%4===0?1.12:.9);
  ob.position.set(t.x,y,t.z);ob.rotation.set(0,Math.PI*.25,0);ob.scale.set(width,.029,width);ob.updateMatrix();base.setMatrixAt(i,ob.matrix);
  ob.position.y+=.024;ob.scale.set(width*.75,.028,width*.75);ob.updateMatrix();glow.setMatrixAt(i,ob.matrix);
 }
 base.instanceMatrix.needsUpdate=true;glow.instanceMatrix.needsUpdate=true;
 if(ring){
  const ry=j.region==='arena'?surfaceHeight('arena',ring)+.042:groundHeight(j.island,ring)+.042;
  halo.count=2;
  ob.position.set(ring.x,ry,ring.z);ob.rotation.set(-Math.PI*.5,0,0);ob.scale.set(1,1,1);ob.updateMatrix();halo.setMatrixAt(0,ob.matrix);
  ob.position.y+=.006;ob.scale.set(.74,.74,1);ob.updateMatrix();halo.setMatrixAt(1,ob.matrix);
 }else{
  halo.count=0;
 }
 halo.instanceMatrix.needsUpdate=true;
 base.userData.waypoints=pts;
 base.userData.task=g.id;
 halo.userData.ring=ring;
 return {points:pts,ring};
}
