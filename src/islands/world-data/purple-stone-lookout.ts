import {NORMALIZED} from './normalized.ts';
import type {V2} from '../../game/contract.ts';
const [a,b]=NORMALIZED['purple-bell'].routes.find(r=>r.id==='stairs--low-sign')!.points,
 dz=(b.z-a.z),dx=(b.x-a.x),len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len;
const at=(t:number,s:number)=>({x:a.x+ux*t+uz*s,z:a.z+uz*t-ux*s});
const begin=.35,end=3.15,W=.88;
const rise=[.06,.12,.18,.24,.18,.12,.06,0];
const stride=(end-begin)/rise.length,bevel=.132;
const v=(t:number,s:number,y:number)=>{const q=at(t,s);return [q.x,y,q.z] as const;};
/** Same continuous profile in the original centerline and in the actual paper surface.
 * The short dressed risers are steep; each top is genuinely level. */
export const purpleStoneTreads=rise.flatMap((y,i)=>{
 const x=begin+i*stride,k=x+bevel,e=x+stride,h=rise[i-1]??0;
 const draw=(x:number,k:number,h:number,y:number,riser:boolean)=>[
  {riser,triangle:[v(x,W,h),v(x,-W,h),v(k,-W,y)]},
  {riser,triangle:[v(x,W,h),v(k,-W,y),v(k,W,y)]}];
 // The final 0 m landing is already the original floor; no coplanar art/physics.
 return [...draw(x,k,h,y,true),...(y?draw(k,e,y,y,false):[])];
});
export const purpleStoneCap=new Float32Array(purpleStoneTreads.flatMap(f=>f.triangle.flat()));
export function purpleStoneY(p:V2){
 const x=p.x-a.x,z=p.z-a.z,t=(x*ux+z*uz)-begin,s=x*uz-z*ux;
 if(t<=0||t>=end-begin||Math.abs(s)>W)return 0;
 const i=Math.min(rise.length-1,Math.floor(t/stride)),h=rise[i-1]??0;
 return h+(rise[i]-h)*Math.min(1,(t-i*stride)/bevel);
}
const terrace=NORMALIZED['purple-bell'].rooms.find(r=>r.id==='terrace')!;
// Keep the two authored *visible* arcs, not the additional inward invisible chain.
const arcs=[[233,260,287,314,340],[54,87,121,154]];
const arcPoint=(deg:number)=>{const a=deg*Math.PI/180, r=terrace.r*.884;
 return {x:terrace.at.x+Math.cos(a)*r,z:terrace.at.z+Math.sin(a)*r};};
export function purpleLookoutRail(floor:(p:V2)=>number){
 return arcs.flatMap(arc=>arc.slice(1).map((deg,i)=>{
  const a=arcPoint(arc[i]),b=arcPoint(deg),x=(a.x+b.x)*.5,z=(a.z+b.z)*.5,base=Math.min(floor(a),floor(b),floor({x,z}))-.019;
  // Overlap the actual endcaps at each turn; both mesh and collider share the overlap.
  return {x,z,y:base+.29,w:Math.hypot(b.x-a.x,b.z-a.z)+.065,h:.58,d:.10,yaw:Math.atan2(a.z-b.z,b.x-a.x)};
 }));
}
/** Shoe reach beyond the exact stone faces; arms and ordinary path remain stock. */
export function nearPurpleStone(p:V2){
 const x=p.x-a.x,z=p.z-a.z,t=x*ux+z*uz,s=x*uz-z*ux;
 return t>begin-.40&&t<end+.40&&Math.abs(s)<W+.38;
}
