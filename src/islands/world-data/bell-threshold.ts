// The route is authoritative. The lintel, both load-bearing feet and the roof shade
// use one metre frame across its first cut; nothing moves a waypoint or a footstep.
import {NORMALIZED} from './normalized.ts';
const path=NORMALIZED['purple-bell'].routes.find(r=>r.id==='carved-tunnel')!.points;
const [a,b]=path,dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz);
export const bellMouth={x:a.x+.54*dx,z:a.z+.54*dz,fx:dx/len,fz:dz/len,post:1.21,foot:.245,spring:1.42} as const;
export const vestibuleEnd=path[path.length-1];
export function mouthAt(t:number,v:number){const m=bellMouth;return{x:m.x+m.fx*t-m.fz*v,z:m.z+m.fz*t+m.fx*v};}
export function mouthUV(x:number,z:number){const m=bellMouth,dx=x-m.x,dz=z-m.z;return{t:dx*m.fx+dz*m.fz,v:-dx*m.fz+dz*m.fx};}
export const thresholdFeet=[
 ...[-1,1].map(s=>({...mouthAt(0,s*bellMouth.post),r:bellMouth.foot,h:bellMouth.spring})),
 ...[[.31,-1.43],[.60,-1.56]].map(([t,v])=>({...mouthAt(t,v),r:.234,h:.92})),
];
export const thresholdLamps=[
 {t:.205,v:1.12,shelf:.62,wick:.952,power:3.3,range:1.68},
 {t:.57,v:-1.48,shelf:.83,wick:1.24,power:6.0,range:2.15},
] as const;
const smooth=(a:number,b:number,x:number)=>{const k=Math.max(0,Math.min(1,(x-a)/(b-a)));return k*k*(3-2*k);};
// Outdoor sheet → sheltered sheet, with a soft finite margin on EVERY side. The
// final centre follows the real bend in the vestibule, not an infinite shader stripe.
export function mouthWash(x:number,z:number){
 const {t,v}=mouthUV(x,z),bend=-.61*smooth(.65,1.78,t);
 const footprint=smooth(-2.18,-1.62,t)*(1-smooth(1.97,3.12,t))*(1-smooth(.88,1.73,Math.abs(v-bend)));
 return{weight:footprint,inside:smooth(-1.03,1.28,t)};
}
