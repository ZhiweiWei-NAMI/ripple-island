/**
 * Name the paper wall already modeled beside the first bell. This registration
 * does not shift its mesh, its foot interaction, or the optional bridge.
 * The ability is a disc on XZ: the closed panel's real footprint is an
 * oriented rectangle. FX may originate on a face, but range uses the
 * actual footprint (0 when its center is inside), not the bell's landmark.
 */
export type FoldPoint={x:number,z:number};
export const PURPLE_FOLD_WALL=Object.freeze({
 offsetX:-.73,offsetZ:.47,yaw:-.48,width:.82,height:.57,depth:.14,midY:.29,
});
const c=Math.cos(PURPLE_FOLD_WALL.yaw),s=Math.sin(PURPLE_FOLD_WALL.yaw);
export function foldWallRoot(site: FoldPoint) {
 return{x:site.x+PURPLE_FOLD_WALL.offsetX,z:site.z+PURPLE_FOLD_WALL.offsetZ};
}
export function foldTouch(site: FoldPoint, at: FoldPoint, radius:number) {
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
