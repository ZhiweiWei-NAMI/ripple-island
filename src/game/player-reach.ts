import {WORLD,type V2} from './contract.ts';
/** Bounds of player-owned shapes only. Enemy body sizes, parry/iframe windows and site interaction ranges are independent. */
export const PLAYER_REACH=Object.freeze({ordinary:1.559448,originalBlade:1.1814,wind:3.36,windHalf:.93,heavy:2.71,ember:3.00});
export const SITE_REACH=Object.freeze({wind:2.55,windHalf:.88,heavy:2.05,ember:2.28});
export type SkillKey='wind'|'heavy'|'ember';
export function skillRange(kind:SkillKey,combat:boolean){return (combat?PLAYER_REACH:SITE_REACH)[kind];}
export function skillHalf(kind:SkillKey,combat:boolean){return kind==='wind'?(combat?PLAYER_REACH:SITE_REACH).windHalf:Math.PI;}
export function skillIntersects(from:V2,yaw:number,to:V2,pad:number,r:number,half:number){
 const dx=to.x-from.x,dz=to.z-from.z,dist=Math.hypot(dx,dz);if(dist>r+pad)return false;if(half>=Math.PI)return true;
 const off=Math.atan2(dx,dz)-yaw;return Math.abs(Math.atan2(Math.sin(off),Math.cos(off)))<half+Math.asin(Math.min(.65,pad/Math.max(.32,dist)));
}
/** Finite blocking interval at the height of a ground slash or pressure wave. Same solid list drives the ink. */
export function intactMask(opened?:readonly string[]){return WORLD.arena.covers.reduce((m,o,i)=>opened?.includes(o.id)?m:m|(1<<i),0);}
export function clearReach(from:V2,ux:number,uz:number,reach:number,mask:number){
 let best=reach;if(!mask)return best;
 for(let i=0;i<WORLD.arena.covers.length;i++){if(!(mask&(1<<i)))continue;const o=WORLD.arena.covers[i],dx=o.x-from.x,dz=o.z-from.z,along=dx*ux+dz*uz,perp2=dx*dx+dz*dz-along*along,det=o.r*o.r-perp2;if(det<=0)continue;
  const ex=Math.sqrt(det);if(along+ex<=.00001)continue;best=Math.min(best,Math.max(0,along-ex));}return best;
}
export function exposed(from:V2,to:V2,mask:number){const dx=to.x-from.x,dz=to.z-from.z,d=Math.hypot(dx,dz);return d<.00001||clearReach(from,dx/d,dz/d,d,mask)>=d-.00001;}
