import {PURPLE_FOLD_WALL as wall,type FoldPoint} from '../islands/world-data/purple-fold-wall.ts';
import {Vector3,Vector4,type Camera,type Mesh} from 'three';

export type FoldStallWindow={rect:Vector4;front:number};
export const newFoldStallWindow=():FoldStallWindow=>({rect:new Vector4(3,3,4,4),front:-2});
const point=new Vector3();
export const resetFoldStallWindow=(out:FoldStallWindow)=>{out.rect.set(3,3,4,4);out.front=-2;};
export function projectFoldStallWindow(out:FoldStallWindow,piece:Mesh,camera:Camera){
 const attr=piece.geometry.getAttribute('position');
 if(!attr?.count){resetFoldStallWindow(out);return;}
 piece.updateWorldMatrix(true,false);
 let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,front=Infinity;
 for(let i=0;i<attr.count;i++){
  point.fromBufferAttribute(attr,i).applyMatrix4(piece.matrixWorld).project(camera);
  l=Math.min(l,point.x);r=Math.max(r,point.x);b=Math.min(b,point.y);t=Math.max(t,point.y);front=Math.min(front,point.z);
 }
 // A compact frame around the physical piece, not a scene/HUD rectangle.
 out.rect.set(l-.011,b-.017,r+.011,t+.017);out.front=front;
}
const cs=Math.cos(wall.yaw),sn=Math.sin(wall.yaw);
export function foldStallDistance(root:FoldPoint,h:FoldPoint){
 const dx=h.x-root.x,dz=h.z-root.z;
 return Math.hypot(Math.max(0,Math.abs(cs*dx-sn*dz)-wall.width/2),Math.max(0,Math.abs(sn*dx+cs*dz)-wall.depth/2));
}
export const foldStallWantsWindow=(onIsland:boolean,tradeReading:boolean,phaseVisible:boolean,wallDistance:number)=>
 onIsland&&(!tradeReading||phaseVisible)&&wallDistance<1.25;
export function foldStallOcclusion(out:FoldStallWindow,p:Vector3){
 const r=out.rect,u=Math.min(p.x-r.x,r.z-p.x,p.y-r.y,r.w-p.y)/.013;
 const v=Math.max(0,Math.min(1,u));return p.z<=out.front?v*v*(3-2*v):0;
}
