import {NORMALIZED} from '../world-data/normalized.ts';
import type {GameState,V2} from '../../game/contract.ts';
const r=NORMALIZED['moon-shell'].routes.find(r=>r.id==='echo-cave--shell-terrace')!;
const [base,end]=r.points.slice(-2),len=Math.hypot(end.x-base.x,end.z-base.z);
const dx=(end.x-base.x)/len,dz=(end.z-base.z)/len;
const at=(along:number,side=0):V2=>({x:base.x+dx*along+dz*side,z:base.z+dz*along-dx*side});
const axes=(p:V2)=>({along:(p.x-base.x)*dx+(p.z-base.z)*dz,side:(p.x-base.x)*dz-(p.z-base.z)*dx});
export const MOON_TERRACE={base,end,len,at,axes,yaw:Math.atan2(dx,dz), arch:1.72,archHalf:.22,pierSide:1.22};
export const archPoint=(depth:number,side:number):V2=>{const c=at(MOON_TERRACE.arch);return{x:c.x+side,z:c.z+depth};};
export function terraceStair(floor:(p:V2)=>number){
 const run=.302,begin=.16,halfWidth=.737,thick=.116;
 return Array.from({length:6},(_,i)=>{
  const a=begin+run*i,b=a+run,m=(a+b)*.5;
  const y=Math.max(...[-halfWidth,0,halfWidth].flatMap(s=>[a,m,b].map(t=>floor(at(t,s)))))+.011;
  return {...at(m),y,along:m,a,b,width:2*halfWidth,depth:run,skin:thick,yaw:MOON_TERRACE.yaw};
 });
}
const unit=(x:number)=>Math.max(0,Math.min(1,x)),smooth=(x:number)=>(x=unit(x),x*x*(3-2*x));
/** Exact support ribbons. Every riser has a short physical bevel while
 * each nacre panel keeps a wide level top. Adjacent triangles share vertices. */
export const MOON_TREAD_BEVEL=.117;
export function terraceWalk(floor:(p:V2)=>number){
 const panels=terraceStair(floor),first=panels[0];
 let h=floor(at(first.a))+.006;const faces:{ramp:boolean;tri:readonly (readonly [number,number,number])[]}[]=[];
 const v=(t:number,y:number,side:number)=>{const p=at(t,side);return [p.x,y,p.z] as const;};
 const push=(a:number,b:number,from:number,to:number,ramp:boolean)=>{
  const W=first.width*.5,l=v(a,from,-W),r=v(a,from,W),e=v(b,to,-W),f=v(b,to,W);
  faces.push({ramp,tri:[l,f,r]},{ramp,tri:[l,e,f]});
 };
 for(const p of panels){
  const mid=p.a+MOON_TREAD_BEVEL;
  push(p.a,mid,h,p.y,true);push(mid,p.b,p.y,p.y,false);h=p.y;
 }
 return faces;
}
export function terraceCap(floor:(p:V2)=>number){
 return new Float32Array(terraceWalk(floor).flatMap(f=>f.tri.flat()));
}
export const onMoonTerrace=(p:V2)=>{
 const {along,side}=axes(p);return along>-.64&&along<len+.57&&Math.abs(side)<1.18;
};
export function terraceSupport(floor:(p:V2)=>number,p:V2){
 const q=axes(p),panels=terraceStair(floor),i=panels.findIndex(t=>q.along>=t.a&&q.along<=t.b&&Math.abs(q.side)<=t.width*.5);
 if(i<0)return undefined;
 const t=panels[i],from=panels[i-1]?.y??floor(at(t.a))+.006;
 return from+(t.y-from)*unit((q.along-t.a)/MOON_TREAD_BEVEL);
}
export function moonTerraceLift(s:Pick<GameState,'journey'|'hero'>){
 const j=s.journey;if(j?.island!=='moon-shell'||j.region!=='land'||j.travel!=='foot'||j.transition)return 0;
 const {along,side}=axes(s.hero),weight=Math.min(smooth((along+.85)/.77),smooth((len+1.10-along)/.83))*
   smooth((1.34-Math.abs(side))/.55);
 return .77*s.hero.y*weight;
}
