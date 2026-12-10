// The visible boxes are separated by genuine 14 mm seams; neither a route
// capsule nor a bounding disk describes this finite, square-ended floor.
export type XZ={x:number;z:number};
export const PLANK={bottom:.018,thickness:.058,width:1.24,pitch:.24,seam:.014} as const;
export const PLANK_TOP=PLANK.bottom+PLANK.thickness;
export function quayLayout(a:XZ,b:XZ){
 const dx=b.x-a.x,dz=b.z-a.z,len=Math.hypot(dx,dz),ux=dx/len,uz=dz/len,n=Math.ceil(len/PLANK.pitch),spacing=len/n;
 const panels=Array.from({length:n+1},(_,i)=>({x:a.x+dx*(i/n),z:a.z+dz*(i/n)}));
 return {a,b,len,ux,uz,n,spacing,panels,yaw:Math.atan2(ux,uz),width:PLANK.width,depth:spacing-PLANK.seam,bottom:PLANK.bottom,top:PLANK_TOP};
}
export type Quay=ReturnType<typeof quayLayout>;
export function plankAt(q:Quay,x:number,z:number){
 const dx=x-q.a.x,dz=z-q.a.z,t=dx*q.ux+dz*q.uz,s=dx*q.uz-dz*q.ux,i=Math.round(t/q.spacing);
 return i>=0&&i<=q.n&&Math.abs(t-i*q.spacing)<=q.depth/2+1e-7&&Math.abs(s)<=q.width/2+1e-7;
}
