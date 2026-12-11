import {Box3,Matrix4,Triangle,Vector3} from 'three';
import {groundHeight,type WorldSite} from '../islands/world.ts';
import {foldTouch,foldWallRoot,PURPLE_FOLD_WALL as wall} from '../islands/world-data/purple-fold-wall.ts';
import {workingSteelFaces,workingSteelMatrix} from './chime-sweep.ts';
import {ORDINARY_CUT,ordinarySteel} from './ordinary-geometry.ts';
import {skillIntersects} from './player-reach.ts';
import type {GameState,Pawn,V2} from './contract.ts';

export const FOLD_WALL_ID='purple-fold-wall';
export const FOLD_WALL_DEFLECT_LOCKED_NOTE='暖白折墙厚实，普通挥砍与回风斩震不开它。';
export const FOLD_WALL_DEFLECT_HEAVY_NOTE='暖白折墙弹开了轻砍，按住蓄力用破壳重击试试。';

const c=Math.cos(wall.yaw),s=Math.sin(wall.yaw);
const slab=new Box3(new Vector3(-wall.width/2,-wall.height/2,-wall.depth/2),new Vector3(wall.width/2,wall.height/2,wall.depth/2));
const tri=new Triangle(),steel=new Matrix4(),segA=new Vector3(),segB=new Vector3();
const axes=['x','y','z'] as const;

const deflects=new WeakMap<GameState,{epoch:number;tick:number;dir:number}>();
const shudderKeys=[[0,0],[2,.016],[5,-.010],[9,.005],[13,-.002],[16,0]] as const;

export function recordFoldWallDeflect(state:GameState,nx:number,nz:number){
 const localZ=s*nx+c*nz;
 deflects.set(state,{epoch:state.epoch,tick:state.tick,dir:localZ>=0?-1:1});
}

export function foldWallDeflectShudder(state:GameState):number{
 const j=state.journey,rec=deflects.get(state);
 if(!rec||rec.epoch!==state.epoch||j?.island!=='purple-bell'||j.region!=='land'||j.transition||j.flags.includes('purple-wall-open'))return 0;
 const age=state.tick-rec.tick;
 if(age<0||age>=16)return 0;
 for(let i=1;i<shudderKeys.length;i++){
  const [end,b]=shudderKeys[i];
  if(age===end)return b*rec.dir;
  if(age>end)continue;
  const [begin,a]=shudderKeys[i-1],q=(age-begin)/(end-begin),t=q*q*(3-2*q);
  return (a+(b-a)*t)*rec.dir;
 }
 return 0;
}

function facingFoldWall(hu:number,hv:number,fu:number,fv:number,distance:number):boolean{
 const w=wall.width/2,d=wall.depth/2;
 if(distance<=.05){
  const centerForward=-hu*fu-hv*fv;
  return Math.hypot(hu,hv)<=.01?fv>.1:centerForward>.005;
 }
 const maxCornerForward=(w*Math.abs(fu)-hu*fu)+(d*Math.abs(fv)-hv*fv);
 return maxCornerForward>.04;
}

function clipSegmentToSlab(
 site:WorldSite,
 root:V2,
 y:number,
 a:Vector3,
 b:Vector3,
 t:number,
 requireFront?:{hx:number;hz:number;fx:number;fz:number},
){
 let lo=0,hi=1,nAxis:typeof axes[number]|undefined,sign=0;
 for(const k of axes){
  const delta=b[k]-a[k],min=slab.min[k],max=slab.max[k];
  if(Math.abs(delta)<1e-10){if(a[k]<min||a[k]>max)return;continue;}
  const inT=((delta>0?min:max)-a[k])/delta,out=((delta>0?max:min)-a[k])/delta;
  if(inT>lo){lo=inT;nAxis=k;sign=delta>0?-1:1;}
  hi=Math.min(hi,out);
 }
 if(lo>hi||hi<0||lo>1)return;
 const ux=a.x+(b.x-a.x)*lo,uz=a.z+(b.z-a.z)*lo;
 // When an edge begins inside, snap to the nearest physical face rather than an interior FX origin.
 const face=foldTouch(site,{x:root.x+c*ux+s*uz,z:root.z-s*ux+c*uz},.0001);
 if(!face)return;
 if(requireFront){
  const cdx=face.x-requireFront.hx,cdz=face.z-requireFront.hz,cd=Math.hypot(cdx,cdz);
  if(cd>.04&&cdx*requireFront.fx+cdz*requireFront.fz<=.02)return;
 }
 const candidate={x:face.x,z:face.z,y:y+a.y+(b.y-a.y)*lo,nx:face.normal.x,nz:face.normal.z,t};
 if(nAxis==='x'){candidate.nx=c*sign;candidate.nz=-s*sign;}
 else if(nAxis==='z'){candidate.nx=s*sign;candidate.nz=c*sign;}
 return candidate;
}

// Exact finite 3-D slab, not a radius around the bell or a grant on the attack key.
// Covers all 3 ordinary combo stages (flat / rising / cleave, both variants) and point-blank reach while rejecting back-turned or out-of-range whiffs.
export function foldBladeTouch(site:WorldSite,h:Pawn,age:number,fork:boolean){
 const near=foldTouch(site,h,1.9);
 if(!near)return;
 const root=foldWallRoot(site),dx=h.x-root.x,dz=h.z-root.z;
 const hu=c*dx-s*dz,hv=s*dx+c*dz;
 const fx=Math.sin(h.attackYaw),fz=Math.cos(h.attackYaw);
 const fu=c*fx-s*fz,fv=s*fx+c*fz;
 if(!facingFoldWall(hu,hv,fu,fv,near.distance))return;
 const baseY=groundHeight('purple-bell',site),y=baseY+wall.midY;
 const frontGuard=near.distance>.05?{hx:h.x,hz:h.z,fx,fz}:undefined;
 const faces=workingSteelFaces(fork);
 const sweepRay=(l:ReturnType<typeof ordinarySteel>,t:number)=>{
  workingSteelMatrix(l,h,t,steel);
  for(const f of faces){
   for(const[v,i] of [[tri.a,0],[tri.b,1],[tri.c,2]] as const){
    v.copy(f[i]).applyMatrix4(steel);
    const x=v.x-root.x,z=v.z-root.z;
    v.set(c*x-s*z,v.y-y,s*x+c*z);
   }
   if(!slab.intersectsTriangle(tri))continue;
   for(const [a,b] of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]] as const){
    const hit=clipSegmentToSlab(site,root,y,a,b,t,frontGuard);
    if(hit)return hit;
   }
  }
 };
 for(let step=age===6?4:1;step<=4;step++){
  const t=age-1+step/4;
  if(h.normalCut!=='flat'){
   const direct=sweepRay(ordinarySteel(h,t),t);
   if(direct)return direct;
  }
  const lowPlane=sweepRay(ordinarySteel(h,t,wall.midY,0,true),t);
  if(lowPlane)return lowPlane;
 }
 // Point-blank forearm-to-hilt bridge when pressed against the thin 0.14m slab so hilt=0.26m cannot overshoot.
 if(near.distance<ORDINARY_CUT.hilt+.08&&age>=7){
  const reach=ORDINARY_CUT.hilt+.16;
  segA.set(hu,0,hv);
  segB.set(hu+fu*reach,0,hv+fv*reach);
  const hit=clipSegmentToSlab(site,root,y,segA,segB,age,frontGuard);
  if(hit){
   if(hit.nx*fx+hit.nz*fz>.1){
    const side=Math.abs(fv)>=Math.abs(fu)?{nx:-Math.sign(fv||1)*s,nz:-Math.sign(fv||1)*c}:{nx:-Math.sign(fu||1)*c,nz:Math.sign(fu||1)*s};
    hit.nx=side.nx;hit.nz=side.nz;
   }
   return hit;
  }
 }
}

export function foldWindTouch(site:WorldSite,from:V2,yaw:number,rad:number,half:number){
 const face=foldTouch(site,from,rad);
 if(!face)return null;
 const root=foldWallRoot(site),dx=from.x-root.x,dz=from.z-root.z;
 const hu=c*dx-s*dz,hv=s*dx+c*dz;
 const fx=Math.sin(yaw),fz=Math.cos(yaw);
 const fu=c*fx-s*fz,fv=s*fx+c*fz;
 if(!facingFoldWall(hu,hv,fu,fv,face.distance))return null;
 if(face.distance<=.05)return face;
 if((face.x-from.x)*fx+(face.z-from.z)*fz>.02&&skillIntersects(from,yaw,face,0,rad,half))return face;
 const w=wall.width/2,d=wall.depth/2,faceZ=hv<=0?-d:d;
 for(let k=-4;k<=4;k++){
  const u=(k/4)*w;
  const sample=foldTouch(site,{x:root.x+c*u+s*faceZ,z:root.z-s*u+c*faceZ},.001);
  if(!sample)continue;
  if((sample.x-from.x)*fx+(sample.z-from.z)*fz>.02&&skillIntersects(from,yaw,sample,0,rad,half))return sample;
 }
 return null;
}
