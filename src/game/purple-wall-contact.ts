import {Box3,Matrix4,Triangle,Vector3} from 'three';
import {groundHeight,type WorldSite} from '../islands/world.ts';
import {foldTouch,foldWallRoot,PURPLE_FOLD_WALL as wall} from '../islands/world-data/purple-fold-wall.ts';
import {workingSteelFaces,workingSteelMatrix} from './chime-sweep.ts';
import {ordinarySteel,type SteelCover} from './ordinary-geometry.ts';
import type {Pawn} from './contract.ts';

export const FOLD_WALL_ID='purple-fold-wall';
const c=Math.cos(wall.yaw),s=Math.sin(wall.yaw);
const slab=new Box3(new Vector3(-wall.width/2,-wall.height/2,-wall.depth/2),new Vector3(wall.width/2,wall.height/2,wall.depth/2));
const tri=new Triangle(),steel=new Matrix4();
const axes=['x','y','z'] as const;

// Exact finite 3-D slab, not a radius around the bell or a grant on the attack key.
// Native and alternate blade faces use their existing paper geometry and finite active time.
export function foldBladeTouch(site:WorldSite,h:Pawn,age:number,fork:boolean){
 if(!foldTouch(site,h,1.9))return;
 const root=foldWallRoot(site),y=groundHeight('purple-bell',site)+wall.midY;
 for(let step=age===6?4:1;step<=4;step++){
  const t=age-1+step/4,l=ordinarySteel(h,t);workingSteelMatrix(l,h,t,steel);
  for(const f of workingSteelFaces(fork)){
   for(const[v,i] of [[tri.a,0],[tri.b,1],[tri.c,2]] as const){
    v.copy(f[i]).applyMatrix4(steel);const x=v.x-root.x,z=v.z-root.z;v.set(c*x-s*z,v.y-y,s*x+c*z);
   }
   if(!slab.intersectsTriangle(tri))continue;
   for(const [a,b] of [[tri.a,tri.b],[tri.b,tri.c],[tri.c,tri.a]]){
    let lo=0,hi=1,nAxis:typeof axes[number]|undefined,sign=0;
    for(const k of axes){const d=b[k]-a[k],min=slab.min[k],max=slab.max[k];
     if(Math.abs(d)<1e-10){if(a[k]<min||a[k]>max){lo=2;break;}continue;}
     const inT=((d>0?min:max)-a[k])/d,out=((d>0?max:min)-a[k])/d;
     if(inT>lo){lo=inT;nAxis=k;sign=d>0?-1:1;}hi=Math.min(hi,out);
    }
    if(lo>hi||hi<0||lo>1)continue;
    const ux=a.x+(b.x-a.x)*lo,uz=a.z+(b.z-a.z)*lo;
    // When a triangle edge begins inside, use the nearest real side rather than an interior FX origin.
    const face=foldTouch(site,{x:root.x+c*ux+s*uz,z:root.z-s*ux+c*uz},.000001);
    if(!face)continue;
    const candidate={x:face.x,z:face.z,y:y+a.y+(b.y-a.y)*lo,nx:face.normal.x,nz:face.normal.z,t};
    if(nAxis==='x'){candidate.nx=c*sign;candidate.nz=-s*sign;}
    if(nAxis==='z'){candidate.nx=s*sign;candidate.nz=c*sign;}
    return candidate;
   }
  }
 }
}

/** Represent the unopened purple-bell false wall as a solid oriented melee cover; returns null once opened. */
export function falseWallSteelCover(site:WorldSite,opened:boolean):SteelCover|null{
 if(opened)return null;
 const root=foldWallRoot(site);
 return {
  id:FOLD_WALL_ID,
  x:root.x,
  z:root.z,
  r:Math.hypot(wall.width/2,wall.depth/2),
  h:wall.height,
  baseY:groundHeight('purple-bell',site),
  halfWidth:wall.width/2,
  halfDepth:wall.depth/2,
  yaw:wall.yaw,
  solid:true,
 };
}
