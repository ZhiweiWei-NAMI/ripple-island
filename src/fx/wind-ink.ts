import {Vector3} from 'three';
import {WORLD,type Feedback} from '../game/contract.ts';
import {clearReach} from '../game/player-reach.ts';
import type {SkillInk} from './skill-ink';

const PI=Math.PI,TAU=2*PI,eps=1e-8,aroundTangent=2e-6;
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v));
const silk=(v:number)=>(v=clamp(v),v*v*(3-2*v));
const routeU=.105,routeV=.790; // The short rear curl; no detached outline outside the live sector.
/** T-CHK-003: Single-source cyan-white palette for the 3rd-hit Return Wind crescent blade. */
export const WIND_BLADE_PALETTE=Object.freeze({
 deepInk:'#24575a',
 cyanBody:'#32a99c',
 whiteEdge:'#f3f9e0',
 foldInk:'#407a82',
 cyanHighlight:'#8fcebb',
 leafMint:'#8ec9a6',
 leafWhite:'#d6efd5',
});
const paint=[
 WIND_BLADE_PALETTE.deepInk,
 WIND_BLADE_PALETTE.cyanBody,
 WIND_BLADE_PALETTE.whiteEdge,
 WIND_BLADE_PALETTE.foldInk,
 WIND_BLADE_PALETTE.cyanHighlight,
 WIND_BLADE_PALETTE.leafMint,
 WIND_BLADE_PALETTE.leafWhite,
] as const;
const PALETTE_SET:ReadonlySet<string>=new Set(paint);
export function isCyanWhiteWindColor(hex:string):boolean{
 return PALETTE_SET.has(hex.toLowerCase());
}
const covers=WORLD.arena.covers;
type GuardShape={angle:number,half:number,mask:number};
type Track={count:number,u:Float64Array,sin:Float64Array,cos:Float64Array,arch:Float64Array,fold:Float64Array,bound:Float64Array};
function track():Track{
 const cap=26+2*covers.length;
 return {count:0,u:new Float64Array(cap),sin:new Float64Array(cap),cos:new Float64Array(cap),
  arch:new Float64Array(cap),fold:new Float64Array(cap),bound:new Float64Array(cap)};
}

/** One committed wind, assembled in the existing dynamic vertex batch.
 * The field reserve never relies on the general 20-tick receipt queue.
 * Callers cannot start wind by input, pose, combo numeral, or a stale hit. */
export function createWindInk(){
 let pending:Feedback|null=null,theta=0,reach=0,half=0,total=0,mask=0,guardCount=0;
 const mobile=track(),desktop=track();
 const shadows:GuardShape[]=covers.map(()=>({angle:0,half:0,mask:0}));
 // Allocation is confined to creating the renderer, not a frame or a strike.
 const A=new Vector3(),B=new Vector3(),C=new Vector3(),D=new Vector3();
 function bounds(a:number,b:number){
  let end=reach;
  for(let i=0;i<guardCount;i++){
   const g=shadows[i];
   const lo=g.angle-g.half,hi=g.angle+g.half;
   if(b<=lo-aroundTangent*.5||a>=hi+aroundTangent*.5)continue;
   // Reach to the near face of a physical disc is smallest at the ray closest
   // to its center within this angular interval. All triangles fit that safe
   // minimum; a facet cannot bridge behind a cover between two free endpoints.
   // A tangent must not become a full-length edge due to Float32
   // rounding. The 2 µrad guard below keeps the mathematical tangent
   // on the cover side, without changing any unclipped world metre.
   const x=clamp(clamp(g.angle,a,b),lo+aroundTangent*.001,hi-aroundTangent*.001)+theta;
   end=Math.min(end,clearReach(pending!,Math.sin(x),Math.cos(x),reach,g.mask));
  }
  return end<reach?Math.max(0,end-.002):reach;
 }
 function key(t:Track,u:number){
  if(u<eps||u>1-eps)return;
  let j=0;while(j<t.count&&t.u[j]<u-eps)j++;
  if(j<t.count&&Math.abs(t.u[j]-u)<eps)return;
  for(let i=t.count;i>j;i--)t.u[i]=t.u[i-1];t.u[j]=u;t.count++;
 }
 function bake(t:Track,n:number){
  t.count=n+1;for(let j=0;j<=n;j++)t.u[j]=j/n;
  key(t,routeU);key(t,routeV);
  for(let i=0;i<guardCount;i++){
   const g=shadows[i];key(t,.5+(g.angle-g.half-aroundTangent)/(2*half));key(t,.5+(g.angle+g.half+aroundTangent)/(2*half));
  }
  for(let j=0;j<t.count;j++){
   const u=t.u[j],angle=theta+(2*u-1)*half;
   t.sin[j]=Math.sin(angle);t.cos[j]=Math.cos(angle);
   t.arch[j]=Math.sin(PI*u);t.fold[j]=Math.sin(PI*clamp((u-routeU)/(routeV-routeU)));
   if(j>0)t.bound[j-1]=bounds((2*t.u[j-1]-1)*half,(2*u-1)*half);
  }
 }
 function begin(e:Feedback){
  if(e.kind!=='wind-release'||e.source!=='hero'||e.target!=='world')return;
  const n=e.windVisualTicks??0,r=e.radius??e.distance??0,h=e.halfAngle??0;
  if(!Number.isInteger(n)||n<=0||r<=.01||h<=.01||!Number.isFinite(r+h))return;
  pending=e;theta=Math.atan2(e.nx,e.nz);reach=r;half=h;total=n;mask=e.skillCoverMask??0;guardCount=0;
  for(let i=0;i<covers.length;i++){
   if(!(mask&(1<<i)))continue;
   const o=covers[i],dx=o.x-e.x,dz=o.z-e.z,dist=Math.hypot(dx,dz);
   if(dist-o.r>=r)continue;
   let a=Math.atan2(dx,dz)-theta;a=((a+3*PI)%TAU)-PI;
   const g=shadows[guardCount++];g.angle=a;g.half=dist<=o.r?PI:Math.asin(o.r/dist);g.mask=(1<<i);
   // When the origin is inside a cover, even a ray pointing away starts in
   // the physical solid. Existing clearReach is authoritative at each ray.
   if(dist<=o.r){g.angle=0;g.half=PI;}
  }
  bake(mobile,16);bake(desktop,23);
 }
 function point(p:Vector3,t:Track,i:number,r:number,y:number){
  p.set(pending!.x+t.sin[i]*r,pending!.y+y,pending!.z+t.cos[i]*r);
 }
 function paintStrip(b:SkillInk,t:Track,i:number,cap:number,r0:number,r1:number,inside0:number,inside1:number,
  height0:number,height1:number,c:string,alpha:number,atEnd=alpha){
  const a=Math.min(cap,r0),d=Math.min(cap,r1),q=Math.min(cap,Math.max(0,inside0)),z=Math.min(cap,Math.max(0,inside1));
  if(cap<=.01||Math.max(a-q,d-z)<.002)return;
  point(A,t,i,a,height0);point(B,t,i,q,height0-.008);
  point(C,t,i+1,z,height1-.008);point(D,t,i+1,d,height1);b.quad(A,B,C,D,c,alpha,atEnd);
 }
 function leafPt(p:Vector3,t:number,r:number,y:number){const ang=theta+(2*t-1)*half;p.set(pending!.x+Math.sin(ang)*r,pending!.y+y,pending!.z+Math.cos(ang)*r);}
 function draw(b:SkillInk,tick:number,low:boolean,calm:boolean){
  if(!pending)return;
  const age=tick-pending.tick;if(age<0)return;if(age>=total){pending=null;return;}
  const t=low?mobile:desktop,p=age/Math.max(1,total-1),f=1-.85*silk((p-.11)/.89),
    drift=calm?0:silk(p),mainW=1-.42*drift;
  for(let i=0;i<t.count-1;i++){
   const left=t.u[i],right=t.u[i+1],s0=t.arch[i],s1=t.arch[i+1],cap=t.bound[i];
   const w0=reach*(.025+.139*s0)*mainW,w1=reach*(.025+.139*s1)*mainW;
   const y0=.077+.096*s0*(.61+left*.39),y1=.077+.096*s1*(.61+right*.39);
   // The crisp paper nose lives ON the real r for every uncovered ray. It
   // neither expands nor contracts by an animation factor on the hit tick.
   paintStrip(b,t,i,cap,reach,reach,reach-w0,reach-w1,y0,y1,paint[0],f*.86);
   paintStrip(b,t,i,cap,reach-.018,reach-.018,reach-w0*.73,reach-w1*.73,y0+.012,y1+.012,paint[1],f*.84);
   const bright=calm?.91:.80+.18*silk(1-Math.abs((left+right)*.5-(.19+.62*drift))/.38);
   paintStrip(b,t,i,cap,reach,reach,reach-(.028+.059*s0),reach-(.028+.059*s1),y0+.023,y1+.023,paint[2],f*bright);
   if(left+eps<routeU||right-eps>routeV)continue;
   const u=(left-routeU)/(routeV-routeU),v=(right-routeU)/(routeV-routeU);
   const f0=t.fold[i],f1=t.fold[i+1],a=reach*(.690+.097*f0+.036*u-.052*drift),z=reach*(.690+.097*f1+.036*v-.052*drift);
   const ya=.14+.10*f0,yz=.14+.10*f1;
   paintStrip(b,t,i,cap,a,z,a-reach*(.027+.080*f0),z-reach*(.027+.080*f1),ya,yz,paint[3],f*.82);
   paintStrip(b,t,i,cap,a-.012,z-.012,a-reach*(.020+.056*f0),z-reach*(.020+.056*f1),ya+.013,yz+.013,paint[4],f*.88);
  }
  // Paper leaves are not sparks or extra hits; fold facets stay behind the
  // cutting edge, within the same angular and occlusion contract. The wind's
  // width and timing stay readable with motion reduction, but the scraps go.
  if(calm||age<2)return;
  const n=low?4:6;
  for(let i=0;i<n;i++){
   const offset=i%2===0?1:-1;
   const u=.18+i*.094+drift*.086,span=.0145+((i*31)%5)*.0015;
   const rad=reach*(.51+i*.026-.14*drift),size=.107+((i*17)%5)*.01;
   if(rad+size>=bounds((2*(u-span)-1)*half,(2*(u+span)-1)*half))continue;
   const y=.10+.21*drift+.033*(i%3),opacity=f*.82*silk((age-1)/4);
   leafPt(A,u+span*offset,rad+size,y+.051);
   leafPt(B,u-span,rad-.013,y+.013);
   leafPt(C,u-span*offset*.31,rad-size*.82,y);
   leafPt(D,u+span*.69,rad-size*.03,y+.024);
   b.tri(A,B,C,paint[5],opacity);b.tri(A,C,D,paint[6],opacity);
  }
 }
 return{begin,draw,reset(){pending=null}};
}
