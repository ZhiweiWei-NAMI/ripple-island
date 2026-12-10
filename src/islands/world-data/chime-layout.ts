import {groundHeight,type WorldSite} from '../world.ts';
type Order=1|2|3;type XZ={x:number,z:number};
// Recess the middle hanger inside its own bay: its bronze skirt stays above/right
// of the child's hood at the normal E footpoint. Share this anchor with the rack,
// moving shell, score tab and actual strike point; none of the three E sites move.
const sizes=[1.08,.83,.61]as const,dx=[-.828,.12,.522]as const,dz=[-.024,-.36,.168]as const,liftedLip=[.79,1.17,1.03]as const;
/** Fixed original walk-to/E locations do not move. These are the actual suspended casts off those player footpoints. */
export function chimeBody(site:XZ,order:Order){const i=order-1,scale=sizes[i],x=site.x+dx[i],z=site.z+dz[i],floor=groundHeight('purple-bell',{x,z}),rim=floor+liftedLip[i],base=rim-.44*scale;
 return {x,z,scale,base,floor,rim,crown:base+1.09*scale};
}
export function bronzeRim(site:XZ,order:Order){const b=chimeBody(site,order);return Array.from({length:10},(_,i)=>{let a=.12+i*Math.PI/5;return{x:b.x+Math.cos(a)*.35*b.scale,y:b.rim,z:b.z+Math.sin(a)*.35*b.scale};});}
/** Pick a true point on the exposed folded lower bronze lip, not a hidden striker behind it.
 * A physically distant E can aim at this point, but a model that cannot reach must not fake a touch. */
export function strikePoint(site:Pick<WorldSite,'x'|'z'>,order:Order,from?:XZ){const b=chimeBody(site,order),p=from??{x:b.x+.04,z:b.z+1},ring=bronzeRim(site,order);
 let best=ring[0],d=Infinity;for(let i=0;i<ring.length;i++){const a=ring[i],c=ring[(i+1)%ring.length],x=c.x-a.x,z=c.z-a.z,t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.z-a.z)*z)/(x*x+z*z))),qx=a.x+t*x,qz=a.z+t*z,dd=(qx-p.x)**2+(qz-p.z)**2;if(dd<d){d=dd;best={x:qx,y:b.rim,z:qz};}}
 return best;
}
