import {Vector3} from 'three';
import type {IslandId} from '../islands/contract.ts';
import {ARCHIPELAGO,PURPLE_SHORTCUT,groundHeight,routeDistance,signedLand} from '../islands/world.ts';
import {onMoonTerrace,terraceWalk} from '../islands/moon-shell/terrace.ts';
import {nearPurpleStone,purpleStoneTreads} from '../islands/world-data/purple-stone-lookout.ts';
import type {FloorProbe,SkillInk} from './skill-ink.ts';

/** T-EDG-005: Safe anti-Z-fighting vertical clearance offsets (metres) above conformed ground. */
export const GROUND_CONFORM_OFFSET=Object.freeze({
 min:.02,
 max:.06,
 aimBracket:.034,
 heavyRimOuter:.036,
 heavyRimInner:.041,
 heavyPreview:.045,
 emberRim:.043,
 windBase:.045,
});

/** Sample island walkable ground height including open fold-wall bridge spans, with finite guard. */
export function probeIslandGround(id:IslandId,x:number,z:number,flags:readonly string[]=[]):number|null{
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 const a=ARCHIPELAGO[id];if(!a)return null;
 const p={x,z};
 let d=signedLand(a,p);
 if(id==='purple-bell'&&flags.includes('purple-wall-open')){
  d=Math.min(d,routeDistance(p,PURPLE_SHORTCUT)-PURPLE_SHORTCUT.r);
 }
 if(d>.015)return null;
 const h=groundHeight(id,p);
 return Number.isFinite(h)?h:0;
}

/** Resolve a finite ground-conformed Y coordinate with anti-Z-fighting lift.
 * Returns null only when sample explicitly marks (x,z) as off-land (e.g. open water) or coords are non-finite. */
export function resolveGroundConformY(x:number,z:number,fallbackGroundY:number,lift:number,sample?:FloorProbe):number|null{
 if(!Number.isFinite(x)||!Number.isFinite(z))return null;
 const safeFallback=Number.isFinite(fallbackGroundY)?fallbackGroundY:0;
 const safeLift=Number.isFinite(lift)?lift:GROUND_CONFORM_OFFSET.heavyPreview;
 if(!sample)return safeFallback+safeLift;
 const raw=sample(x,z);
 if(raw===null)return null;
 return (Number.isFinite(raw)?raw:safeFallback)+safeLift;
}

type Pt=readonly [number,number,number];
type Vertex={x:number;z:number;u:number;v:number;lift:number;alpha:number};
const scratch=()=>Array.from({length:10},():Vertex=>({x:0,z:0,u:0,v:0,lift:0,alpha:0}));
const eps=1e-8,moonBase=(p:{x:number;z:number})=>groundHeight('moon-shell',p);
// In both paper staircases the top is level from left to right. Read every
// real tread/riser joint from the same triangles that make the visible mesh.
function sheet(faces:readonly (readonly Pt[])[],left:Pt,right:Pt){
 const ox=left[0],oz=left[2],dx=right[0]-ox,dz=right[2]-oz,width=Math.hypot(dx,dz),vx=dx/width,vz=dz/width;
 const u=(x:number,z:number)=>(x-ox)*vz-(z-oz)*vx,v=(x:number,z:number)=>(x-ox)*vx+(z-oz)*vz;
 const knots:{u:number;y:number}[]=[];
 for(const f of faces)for(const p of f){const a=u(p[0],p[2]);if(!knots.some(k=>Math.abs(k.u-a)<1e-6))knots.push({u:a,y:p[1]});}
 knots.sort((a,b)=>a.u-b.u);
 const cuts=knots.map(k=>k.u),begin=cuts[0],end=cuts[cuts.length-1];
 function top(w:number){let i=1;while(i<knots.length-1&&w>knots[i].u)i++;
  const a=knots[i-1],b=knots[i];return a.y+(b.y-a.y)*Math.max(0,Math.min(1,(w-a.u)/(b.u-a.u)));}
 return{u,v,top,cuts,begin,end,width};
}
type Sheet=ReturnType<typeof sheet>;
export type HeavyTreadProbe=FloorProbe & {rim?:(b:SkillInk,p:readonly Vector3[],col:string,front:number,back:number)=>boolean};
export function makeHeavyTreadProbe(island:()=>IslandId,land:FloorProbe,flags?:()=>readonly string[]):HeavyTreadProbe{
 let moon:Sheet|undefined,purple:Sheet|undefined;
 const pt={x:0,z:0},O=scratch(),A=scratch(),B=scratch(),world=Array.from({length:10},()=>new Vector3());
 function near(x:number,z:number){pt.x=x;pt.z=z;const id=island();
  if(id==='moon-shell'&&onMoonTerrace(pt)){if(!moon){const faces=terraceWalk(moonBase).map(x=>x.tri);moon=sheet(faces,faces[0][0],faces[0][2]);}return moon;}
  if(id==='purple-bell'&&nearPurpleStone(pt)){if(!purple){const faces=purpleStoneTreads.map(x=>x.triangle);purple=sheet(faces,faces[0][0],faces[0][1]);}return purple;}
  return undefined;
 }
 const probe:HeavyTreadProbe=(x,z)=>{
  if(!Number.isFinite(x)||!Number.isFinite(z))return null;
  let base=land(x,z);
  if(base===null){
   const id=island();
   if(id==='purple-bell'&&flags?.().includes('purple-wall-open')){
    pt.x=x;pt.z=z;
    if(routeDistance(pt,PURPLE_SHORTCUT)<=PURPLE_SHORTCUT.r+.015)base=groundHeight(id,pt);
   }
  }
  if(base===null||!Number.isFinite(base))return null;
  const s=near(x,z);if(!s)return base;
  const u=s.u(x,z),v=s.v(x,z);return u>=s.begin-eps&&u<=s.end+eps&&v>=-eps&&v<=s.width+eps?Math.max(base,s.top(u)):base;
 };
 function copy(a:Vertex,b:Vertex){a.x=b.x;a.z=b.z;a.u=b.u;a.v=b.v;a.lift=b.lift;a.alpha=b.alpha;}
 function split(n:number,src:Vertex[],dst:Vertex[],axis:'u'|'v',edge:number,lo:boolean){
  let m=0,p=src[n-1],wp=p[axis]-edge,inside=lo?wp>=0:wp<=0;
  for(let i=0;i<n;i++){const q=src[i],wq=q[axis]-edge,inc=lo?wq>=0:wq<=0;
   if(inc!==inside){const t=wp/(wp-wq),v=dst[m++];v.x=p.x+(q.x-p.x)*t;v.z=p.z+(q.z-p.z)*t;v.u=p.u+(q.u-p.u)*t;v.v=p.v+(q.v-p.v)*t;v.lift=p.lift+(q.lift-p.lift)*t;v.alpha=p.alpha+(q.alpha-p.alpha)*t;}
   if(inc)copy(dst[m++],q);p=q;wp=wq;inside=inc;
  }return m;
 }
 // A triangle with just its four strip corners raised still cuts diagonally
 // THROUGH a vertical stair side. Split only facets crossing an actual joint;
 // clip in XZ so neither reach nor the projected cover silhouette can grow.
 probe.rim=(ink,p,col,front,back)=>{
  const s=near(p[0].x,p[0].z)??near(p[2].x,p[2].z);if(!s)return false;
  let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
  for(let i=0;i<4;i++){const a=O[i],q=p[i];a.x=q.x;a.z=q.z;a.u=s.u(a.x,a.z);a.v=s.v(a.x,a.z);a.lift=i<2?.036:.041;a.alpha=i<2?front:back;
   u0=Math.min(u0,a.u);u1=Math.max(u1,a.u);v0=Math.min(v0,a.v);v1=Math.max(v1,a.v);}
  if(u1<s.begin||u0>s.end||v1<0||v0>s.width)return false;
  if(!(v0<0&&v1>0)&&!(v0<s.width&&v1>s.width)&&!s.cuts.some(t=>u0<t&&u1>t))return false;
  for(let row=-1;row<=1;row++){
   // Leave 0.04 mm (several world-space Float32 ULPs here) on the
   // LOWER side of a vertical paper cut, so that it cannot round inside the top.
   const seam=.00004;
   const lv=row<0?-Infinity:row===0?0:s.width+seam,hv=row<0?-seam:row===0?s.width:Infinity;if(hv<=v0||lv>=v1)continue;
   const last=row===0?s.cuts.length:0;
   for(let ci=0;ci<=last;ci++){
    const lu=ci>0?s.cuts[ci-1]+(ci===last?seam:0):-Infinity,hu=ci<last?s.cuts[ci]-(ci===0?seam:0):Infinity;if(hu<=u0||lu>=u1)continue;
    let n=4;for(let j=0;j<4;j++)copy(A[j],O[j]);n=split(n,A,B,'v',lv,true);if(n<3)continue;n=split(n,B,A,'v',hv,false);if(n<3)continue;
    n=split(n,A,B,'u',lu,true);if(n<3)continue;n=split(n,B,A,'u',hu,false);if(n<3)continue;
    const above=row===0&&ci>0&&ci<last;let dry=true;
    for(let j=0;j<n;j++){const v=A[j],base=land(v.x,v.z);if(base===null||!Number.isFinite(base)){dry=false;break;}
     world[j].set(v.x,(above?Math.max(base,s.top(v.u)):base)+v.lift,v.z);}
    if(dry)for(let j=1;j<n-1;j++){const a=A[0],c=A[j],d=A[j+1];if(Math.abs((c.x-a.x)*(d.z-a.z)-(d.x-a.x)*(c.z-a.z))>eps)ink.tri(world[0],world[j],world[j+1],col,a.alpha,c.alpha,d.alpha);}
   }
  }return true;
 };
 return probe;
}
