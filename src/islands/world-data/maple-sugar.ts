/** The marked leaves corridor on the maze approach. This one footprint drives
 * both the land surface response and the rendered sugar facets. */
export const MAPLE_SUGAR=[
 {x:80.96,z:-60.97},{x:80.992,z:-59.95},{x:79.49,z:-58.08}
] as const;
export const MAPLE_SUGAR_WIDTH=.98;
export function mapleSugarDistance(p:{x:number;z:number}){
 let min=Infinity;
 for(let k=1;k<MAPLE_SUGAR.length;k++){
  const a=MAPLE_SUGAR[k-1],b=MAPLE_SUGAR[k],dx=b.x-a.x,dz=b.z-a.z;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz)));
  min=Math.min(min,Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz));
 }
 return min-MAPLE_SUGAR_WIDTH;
}
export const mapleSugarAt=(p:{x:number;z:number})=>mapleSugarDistance(p)<0;
