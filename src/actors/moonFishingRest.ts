import {Vector3,Quaternion} from 'three';
import type {PaperRig} from './PaperRig.ts';
import {HERO_SCALE} from './courier.ts';
import {fishingStone as s,overFishingStone,fishingBeat,fishingMark,type FishingApproach} from '../islands/moon-shell/fishingStone.ts';

const point=new Vector3(),up=new Vector3(0,1,0);
type Side='L'|'R';type Contact={bottom:number[],soles:Record<Side,Vector3[]>};
const cache=new WeakMap<PaperRig,Contact>();
function surface(r:PaperRig){let known=cache.get(r);if(known)return known;
 const g=r.skin.geometry,src=g.userData.courierSourceParts,p=g.attributes.position;
 if(!src?.['01 • Under tunic & shorts'])return null;
 const ids=(key:string)=>{const [i,j]=src[key],seen=new Set<string>(),keep:number[]=[];for(let k=i;k<j;k++){const w=p.getX(k)+','+p.getY(k)+','+p.getZ(k);if(!seen.has(w)){seen.add(w);keep.push(k)}}return keep;};
 const sole=(side:Side)=>{const ankle=new Vector3(...r.station['boot'+side]);return ids('Boot • grounded layered sole '+side).map(i=>new Vector3().fromBufferAttribute(p,i).sub(ankle).multiplyScalar(HERO_SCALE));};
 known={bottom:ids('01 • Under tunic & shorts'),soles:{L:sole('L'),R:sole('R')}};cache.set(r,known);return known;
}
type Print={ankle:Vector3,q:Quaternion,gap:number};
const starts=new WeakMap<PaperRig,{epoch:number,action:number,first:Side,feet:Record<Side,Print>}>();
const soleDown=(cloud:Vector3[],q:Quaternion)=>{let bottom=Infinity;for(const p of cloud)bottom=Math.min(bottom,point.copy(p).applyQuaternion(q).y);return -bottom;};
/** Sample the two *previously displayed* boots, before advancing the root. One
 * holds its actual footprint until the other lands; only then does it gather. */
export function beginFishingFeet(r:PaperRig,epoch:number,action:number){const geo=surface(r);if(!geo)return;
 const earlier=starts.get(r);if(earlier?.epoch===epoch&&earlier.action===action)return;
 const read=(side:Side)=>{const foot=r.b['boot'+side],ankle=foot.getWorldPosition(new Vector3()),q=foot.getWorldQuaternion(new Quaternion());return {ankle,q,gap:ankle.y-soleDown(geo.soles[side],q)-s.y};};
 const feet={L:read('L'),R:read('R')};starts.set(r,{epoch,action,feet,first:feet.L.gap<=feet.R.gap?'L':'R'});
}
/** Alternate steps on sand. Heights come from the rotated sole skin's support
 * point (not an ankle marker); the existing two-link solve moves the whole leg. */
export function fishingFoot(r:PaperRig,side:Side,ankle:Vector3,q:Quaternion,age:number,anchor:FishingApproach){const geo=surface(r),route=starts.get(r);if(!geo||!route)return false;
 const initial=route.feet[side],first=side===route.first?1:0,last=anchor.strides;
 const beat=Math.max(0,age/fishingBeat),k=first+2*Math.floor((beat-first)/2);
 // The moving boot lands a little ahead of the shared root path. During
 // its partner's next step the same rotated sole holds the same patch of sand.
 const print=(index:number)=>{
  if(index<first)return initial;
  const m=fishingMark(anchor,index+1.48),sn=Math.sin(m.yaw),cs=Math.cos(m.yaw),u=side==='L'?s.ankleX:-s.ankleX;
  return {ankle:new Vector3(m.x+cs*u+sn*s.ankleZ,0,m.z-sn*u+cs*s.ankleZ),q:new Quaternion().setFromAxisAngle(up,m.yaw),gap:0};
 };
 const i=Math.min(k,last-((last-first)%2+2)%2),start=print(i-2),end=print(i);
 const t=i<first?1:Math.max(0,Math.min(1,beat-i)),u=t*t*(3-2*t);
 const distance=Math.hypot(end.ankle.x-start.ankle.x,end.ankle.z-start.ankle.z);
 const arc=i<first?0:Math.min(.043,distance*.24+start.q.angleTo(end.q)*.012)*Math.sin(Math.PI*t)**2;
 q.copy(start.q).slerp(end.q,u);
 const lift=arc+(side===route.first?0:Math.max(0,start.gap)*(1-u));
 ankle.set(start.ankle.x+(end.ankle.x-start.ankle.x)*u,s.y+soleDown(geo.soles[side],q)+lift,start.ankle.z+(end.ankle.z-start.ankle.z)*u);
 return lift<.00001;
}
/** Find the actual skinned garment above the same convex cut the artist drew.
 * Limit the descending pose at first contact. In the loaded pose the trouser
 * underside lies flat on the stone, not one fixed pelvis coordinate for all meshes. */
export function bearOnFishingStone(r:PaperRig,weight:number){const geo=surface(r);if(!geo||weight<=0)return;let min=Infinity;
 for(const i of geo.bottom){r.skin.getVertexPosition(i,point).applyMatrix4(r.skin.matrixWorld);if(overFishingStone(point.x,point.z))min=Math.min(min,point.y);}
 if(!Number.isFinite(min))return;const gap=s.y+s.top-min,dy=Math.max(0,gap)+Math.min(0,gap)*Math.max(0,(weight-.99)/.01);
 if(Math.abs(dy)>1e-8){r.b.hips.position.y+=dy/HERO_SCALE;r.b.hips.updateWorldMatrix(true,true);}
}

/** With a boot beside the lip, let the bent knee open on its own side.
 * During the retreat it must not fold the rigid cuff INTO the granite.
 * Once the clearance grows (or the leg points out), retain ordinary IK. */
export function fishingKnee(pole:Vector3,ankle:Vector3,a:FishingApproach,side:Side){
 const nx=Math.sin(a.yaw),nz=Math.cos(a.yaw),x=ankle.x-s.x,z=ankle.z-s.z-s.centerZ;
 const rim=Math.max(...s.rim.map(([x,z])=>x*nx+z*nz));
 const clear=x*nx+z*nz-rim,close=Math.max(0,Math.min(1,(.35-clear)/.17));
 const inward=Math.max(0,-(pole.x*nx+pole.z*nz)),outside=Math.sign(x*nz-z*nx)||(side==='L'?1:-1);
 const cant=close*inward*outside*.83;
 pole.x+=nz*cant;pole.z-=nx*cant;return pole;
}
