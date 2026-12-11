import type {V2} from './contract.ts';

type Can = (x:number,z:number)=>boolean;
const skin=.0015, feel=.016;
const firstBank=(x:number,z:number,dx:number,dz:number,can:Can)=>{
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.035));
  for(let i=1;i<=n;i++){
    const next=i/n;
    if(can(x+dx*next,z+dz*next))continue;
    let lo=(i-1)/n,hi=next;
    for(let k=0;k<10;k++){
      const m=(lo+hi)/2;
      if(can(x+dx*m,z+dz*m))lo=m;else hi=m;
    }
    return Math.max(0,lo-skin/Math.hypot(dx,dz));
  }
  return 1;
};

/** A red-Maple sugar step against its actual playable bank, not a global KCC
 * replacement. This only limits requested X/Z; Rapier still resolves solids. */
export function mapleBankStep(x:number,z:number,dx:number,dz:number,can:Can){
  const normals:V2[]=[];
  const size=Math.hypot(dx,dz);
  if(size<1e-8||!can(x,z))return {dx,dz,normals};
  const fraction=firstBank(x,z,dx,dz,can);
  if(fraction===1)return {dx,dz,normals};
  const ax=dx*fraction,az=dz*fraction,px=x+ax,pz=z+az,heading=Math.atan2(dz,dx);
  // Resolve the two usable sides of the real capsule boundary, then remove
  // the inward component. A square head-on approach has no useful tangent.
  const ray=(side:number)=>{
    let last=heading;
    for(let i=1;i<=32;i++){
      const near=heading+side*i*Math.PI/32;
      const free=(a:number)=>can(px+Math.cos(a)*feel,pz+Math.sin(a)*feel);
      if(free(near)){
        let open=near,closed=last;
        for(let k=0;k<6;k++){
          const m=(open+closed)*.5;if(free(m))open=m;else closed=m;
        }
        const a=open+side*Math.asin(skin/feel),tx=Math.cos(a),tz=Math.sin(a);
        return {tx,tz,along:(dx*tx+dz*tz)/size};
      }
      last=near;
    }
  };
  const left=ray(1),right=ray(-1),best=(left?.along??-1)>=(right?.along??-1)?left:right;
  if(!best||best.along<=.045){normals.push({x:dx/size,z:dz/size});return {dx:ax,dz:az,normals};}
  const {tx,tz,along}=best,sign=dx*tz-dz*tx>=0?1:-1;
  normals.push({x:tz*sign,z:-tx*sign});
  const remain=size*(1-fraction)*along,sx=tx*remain,sz=tz*remain;
  const t=firstBank(px,pz,sx,sz,can);
  if(t<1)normals.push({x:tx,z:tz});
  return {dx:ax+sx*t,dz:az+sz*t,normals};
}
