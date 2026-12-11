/**
 * Name the paper wall already modeled beside the first bell. This registration
 * does not shift its mesh, its foot interaction, or the optional bridge.
 * The ability is a disc on XZ: the closed panel's real footprint is an
 * oriented rectangle. FX may originate on a face, but range uses the
 * actual footprint (0 when its center is inside), not the bell's landmark.
 */
export type FoldPoint={x:number,z:number,yaw?:number};
export const PURPLE_FOLD_WALL=Object.freeze({
 offsetX:-.73,offsetZ:.47,yaw:-.48,width:.82,height:.57,depth:.14,midY:.29,
});
/** Maximum hero distance (m) from the load-bearing wall end/face when releasing shell-break (`break`). */
export const PURPLE_FOLD_BREAK_MAX_DISTANCE=.6;
/** Maximum shock-center contact distance (m) to the wall end/face so back/sideways whiffs never break the wall. */
export const PURPLE_FOLD_BREAK_SHOCK_RADIUS=.6;
/** Land heavy-slam forward offset (m) from hero origin to shock center (`readyAim`). */
export const PURPLE_FOLD_HEAVY_AIM_OFFSET=.68;
const LAND_HEAVY_SITE_RADIUS=2.05;
const c=Math.cos(PURPLE_FOLD_WALL.yaw),s=Math.sin(PURPLE_FOLD_WALL.yaw);
export function foldWallRoot(site: FoldPoint) {
 return{x:site.x+PURPLE_FOLD_WALL.offsetX,z:site.z+PURPLE_FOLD_WALL.offsetZ};
}
function rawFoldTouch(site: FoldPoint, at: FoldPoint, radius:number) {
 if(!Number.isFinite(at.x+at.z+radius+site.x+site.z)||radius<0)return null;
 const root=foldWallRoot(site),dx=at.x-root.x,dz=at.z-root.z,
  u=c*dx-s*dz,v=s*dx+c*dz,w=PURPLE_FOLD_WALL.width/2,d=PURPLE_FOLD_WALL.depth/2;
 let x=Math.max(-w,Math.min(w,u)),z=Math.max(-d,Math.min(d,v));
 const du=u-x,dv=v-z,dsq=du*du+dv*dv;if(dsq>radius*radius+1e-12)return null;
 let nx=0,nz=0;
 if(dsq>1e-18){const l=Math.sqrt(dsq);nx=du/l;nz=dv/l;}
 else if(w-Math.abs(x)<d-Math.abs(z)){nx=x<0?-1:1;x=nx*w;}
 else{nz=z<0?-1:1;z=nz*d;}
 return {x:root.x+c*x+s*z,z:root.z-s*x+c*z,
   normal:{x:c*nx+s*nz,z:-s*nx+c*nz},distance:Math.sqrt(dsq)};
}
/**
 * T-CHK-077 geometric gate for cracking the warm-white fold wall with shell-break (`break`):
 * 1. Hero must be within `<= 0.6m` of the wall end/face at release (`> 0.6m` whiffs in air).
 * 2. The released shock ring must closely hug/cover the wall end/face (`<= 0.6m`) in the hero's
 *    forward slam hemisphere rather than landing behind or off to the side.
 */
export function foldBreakTouch(
 site: FoldPoint,
 heroAt: FoldPoint,
 shockAt: FoldPoint,
 shockRadius: number,
) {
 if(!Number.isFinite(shockRadius)||shockRadius<=0)return null;
 const heroFace=rawFoldTouch(site,heroAt,PURPLE_FOLD_BREAK_MAX_DISTANCE);
 if(!heroFace)return null;
 const face=rawFoldTouch(site,shockAt,Math.min(shockRadius,PURPLE_FOLD_BREAK_SHOCK_RADIUS));
 if(!face)return null;
 const sx=shockAt.x-heroAt.x,sz=shockAt.z-heroAt.z,sl=Math.hypot(sx,sz);
 if(sl>1e-6&&heroFace.distance>1e-4){
  const inwardDot=-(sx*heroFace.normal.x+sz*heroFace.normal.z)/sl;
  if(inwardDot<-.2)return null;
  const wx=face.x-heroAt.x,wz=face.z-heroAt.z,wl=Math.hypot(wx,wz);
  if(wl>1e-4&&(sx*wx+sz*wz)/(sl*wl)<=.2)return null;
 }
 return face;
}
export function foldTouch(site: FoldPoint, at: FoldPoint, radius:number) {
 if(typeof at.yaw==='number'&&Number.isFinite(at.yaw)&&Math.abs(radius-LAND_HEAVY_SITE_RADIUS)<1e-6){
  const heroAt={
   x:at.x-PURPLE_FOLD_HEAVY_AIM_OFFSET*Math.sin(at.yaw),
   z:at.z-PURPLE_FOLD_HEAVY_AIM_OFFSET*Math.cos(at.yaw),
  };
  return foldBreakTouch(site,heroAt,at,radius);
 }
 return rawFoldTouch(site,at,radius);
}
