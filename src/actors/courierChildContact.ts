/** Visual support and the real mouth of *this* sculpt only. Never writes to physics, events or a Pawn. */
import * as T from 'three';import type {GameState} from '../game/contract';import{surfaceHeight}from'../game/physics.ts';import{ARCHIPELAGO,groundHeight,signedLand,PURPLE_SHORTCUT,routeDistance}from'../islands/world.ts';import type {PaperRig} from './PaperRig';
const xz={x:0,z:0},P=new T.Vector3(),cache=new WeakMap<T.BufferGeometry,Float32Array>();
function unique(g:T.BufferGeometry,ok:(i:number)=>boolean,origin:T.Vector3){const attr=g.attributes.position,points:number[]=[],seen=new Set<string>();for(let i=0;i<attr.count;i++){if(!ok(i))continue;const x=attr.getX(i)-origin.x,y=attr.getY(i)-origin.y,z=attr.getZ(i)-origin.z,k=x+','+y+','+z;if(!seen.has(k)){seen.add(k);points.push(x,y,z)}}return Float32Array.from(points)}
export class ChildContact{
 readonly localMouth:T.Vector3;readonly headCloud:Float32Array;
 constructor(private r:PaperRig){const g=r.skin.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,index=r.index.head,station=new T.Vector3(...r.station.head),lip=g.userData.courierSourceParts['Face • tiny quiet smile'] as [number,number];this.headCloud=unique(g,i=>si.getX(i)===index&&sw.getX(i)>.9999,station);const box=new T.Box3();for(let i=lip[0];i<lip[1];i++)box.expandByPoint(P.fromBufferAttribute(g.attributes.position,i));this.localMouth=box.getCenter(new T.Vector3()).sub(station);}
 static for(r:PaperRig){const g=r.skin.geometry;return g.userData.rippleCourierSurfaceV1?.schema==='ripple.courier.surfaces/v1'&&g.userData.courierSourceParts?.['Face • tiny quiet smile']?new ChildContact(r):null}
 /** Each candidate's *own world XZ*, not a zero floor or one infinitely extended cliff-top plane. No support over open water. */
 floorLift(s:GameState){const j=s.journey,land=j?.region==='land'&&s.mode!=='arena'?ARCHIPELAGO[j.island]:null,arena=j?.region==='arena'||s.mode==='arena',pad=.010;let lift=0;
  // The same 0.5 m lattice/diagonal as Surface's Rapier terrain (x0,z0 are integers).
  // Cache just the four corners of each local cell for this animation tick. Analytic ground remains an independent upper check.
  const corners=new Map<number,number>();const heightCorner=(ix:number,iz:number)=>{const key=(ix+2048)*8192+iz+2048;if(corners.has(key))return corners.get(key)!;const value=groundHeight(j!.island,{x:ix*.5,z:iz*.5});corners.set(key,value);return value;};
  const pier=land?.routes.find(r=>r.kind==='pier');const terrain=(x:number,z:number)=>{const ix=Math.floor(2*x),iz=Math.floor(2*z),u=2*x-ix,v=2*z-iz,a=heightCorner(ix+1,iz),b=heightCorner(ix,iz+1),phys=u+v<=1?(1-u-v)*heightCorner(ix,iz)+u*a+v*b:(u+v-1)*heightCorner(ix+1,iz+1)+(1-v)*a+(1-u)*b;let top=Math.max(phys,groundHeight(j!.island,xz));
   // The regular visible pier boards are 1.24m wide with top y=.047. Do not extend them sideways across open water.
   if(top<.047&&pier&&routeDistance(xz,pier)<.62)top=.047;return top;};
  const run=(a:Float32Array,world:T.Matrix4)=>{const e=world.elements;let co=e[13],lastMin=Infinity;
   // The arena floor is flat. Use the rotated local basis directly: no object/raycast per vertex.
   for(let i=0;i<a.length;i+=3){const x=a[i],y=a[i+1],z=a[i+2],wy=e[1]*x+e[5]*y+e[9]*z+co;
    if(arena){lastMin=Math.min(lastMin,wy);continue;}
    if(wy>=Math.max(s.hero.y+.12,.87)+pad-lift)continue; // island terrain capped at .85; leaves, steps and current raised support are lower
    xz.x=e[0]*x+e[4]*y+e[8]*z+e[12];xz.z=e[2]*x+e[6]*y+e[10]*z+e[14];let level:number;
    if(land&&j){level=terrain(xz.x,xz.z);if(level+pad-wy<=lift)continue;
     const onLand=signedLand(land,xz)<=.003||j.island==='purple-bell'&&j.flags.includes('purple-wall-open')&&routeDistance(xz,PURPLE_SHORTCUT)<=PURPLE_SHORTCUT.r;if(!onLand)continue;
    }else level=surfaceHeight(s.mode||'arena',xz);
    lift=Math.max(lift,level+pad-wy);
   }if(arena)lift=Math.max(lift,pad-lastMin);
  };
  run(this.headCloud,this.r.b.head.matrixWorld);
  // A worn cap/real rigid attachments follow the same lift as the whole skeleton, not a detached head.
  const hat=this.r.named['moss.hero.gear.hat'];hat?.traverseVisible(o=>{const m=o as T.Mesh;if(!m.isMesh)return;let pts=cache.get(m.geometry);if(!pts){pts=unique(m.geometry,()=>true,new T.Vector3());cache.set(m.geometry,pts)}run(pts,m.matrixWorld)});
  return lift;
 }
}
