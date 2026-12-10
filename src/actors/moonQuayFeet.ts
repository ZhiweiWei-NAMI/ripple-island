import {SoleSurfaceContact,type HullPose} from './soleSurfaceContact.ts';
// No guessed ankle radius: the rigid, named soles of this exact child are
// sampled in their own local space and solved through the existing leg IK.
import {Vector3,Quaternion} from 'three';
import {ARCHIPELAGO,OCEAN_Y} from '../islands/world.ts';
import {moonShoeFloor,moonStepY} from '../islands/moon-berth.ts';
import type {GameState} from '../game/contract.ts';
import type {PaperRig} from './PaperRig.ts';
type Side='L'|'R';
type Anchor={p:Vector3;yaw:number};
type Boat={x:number;z:number;yaw:number};
const hullPose=(b:Boat,y:number,roll:number):HullPose=>({x:b.x,z:b.z,cs:Math.cos(b.yaw),sn:Math.sin(b.yaw),rc:Math.cos(roll),rs:Math.sin(roll),y});

type Move={p:Vector3;goal:Vector3;mode:'plant'|'settle'|'swing';pitch:number;lift:number;heel:boolean;yaw:number};
const Y=new Vector3(0,1,0),V=new Vector3(),phase=(u:number)=>Math.min(1,Math.max(0,u)),smooth=(u:number)=>{u=phase(u);return u*u*(3-2*u);};
const lowDeck=OCEAN_Y+.31,moon=ARCHIPELAGO['moon-shell'].dock;
function sole(r:PaperRig,s:Side){
 const g=r.skin.geometry,a=g.getAttribute('position'),range=g.userData.courierSourceParts['Boot • grounded layered sole '+s] as [number,number];
 const set=new Set<string>(),out:number[]=[];const take=(x:number,y:number,z:number)=>{const key=x+','+y+','+z;if(!set.has(key)){set.add(key);out.push(x,y,z);}};
 // The footprint includes triangle centres/edges, so a thin seam under a
 // single landmark cannot cause the entire load-bearing shoe to drop.
 for(let i=range[0];i<range[1];i+=3){let X=0,y=0,Z=0;for(let k=0;k<3;k++){
  const j=i+k,l=i+(k+1)%3,x=a.getX(j),v=a.getY(j),z=a.getZ(j);X+=x;y+=v;Z+=z;
  take(x,v,z);if(Math.max(v,a.getY(l))<.024)take((x+a.getX(l))/2,(v+a.getY(l))/2,(z+a.getZ(l))/2);
 }if(y/3<.024)take(X/3,y/3,Z/3);}
 return Float32Array.from(out);
}
type Span={from:Anchor;to:Anchor;t:number;low:number;high:number};
export function moonHelmWeight(S:GameState){
 const j=S.journey;if(!j||j.region!=='sea'||j.travel!=='boat'||j.transition||S.deckReturn||S.hero.locomotion!=='helm')return 0;
 const d=Math.hypot(S.hero.x-moon.water.x,S.hero.z-moon.water.z);
 return 1-smooth((d-1.75)/1.0);
}
export class MoonQuayFeet{
 private readonly contour:SoleSurfaceContact;private readonly clouds;private path:Record<Side,Span>|null=null;private boat:HullPose|null=null;private afloat=0;
 private readonly restY:Record<Side,number>={L:-Infinity,R:-Infinity};
 constructor(r:PaperRig,private scale:number){this.contour=new SoleSurfaceContact(r,scale);this.clouds={L:sole(r,'L'),R:sole(r,'R')};}
 done(S:GameState,w:number){
  this.path=null;this.afloat=w;
  this.boat=w>0?hullPose({...S.journey!.boat,yaw:S.hero.yaw},S.hero.y,Math.sin(S.elapsed*1.52)*.014):null;
 }
 off(){this.path=null;this.boat=null;this.afloat=0;this.restY.L=this.restY.R=-Infinity;}
 private level(s:Side,a:Anchor,hull:HullPose|null,otherwise:number){
  const cloud=this.clouds[s],g=s==='L'?1:-1;let bottom=Infinity;
  for(let i=1;i<cloud.length;i+=3)bottom=Math.min(bottom,(cloud[i]-.008)*this.scale);
  const best=this.contour.bearing(s,a.p,new Vector3(g*.15,.008,.045),new Quaternion().setFromAxisAngle(Y,a.yaw),hull,!hull,-Infinity);
  return Number.isFinite(best)?best+bottom:otherwise;
 }
 private neutral(p:{x:number;z:number},yaw:number,s:Side,boat:boolean):Anchor{
   const g=s==='L'?1:-1,x=g*(.15*this.scale+(boat?.064:0)),z=.045*this.scale+(boat?g*.061:0);
   return {p:new Vector3(x,0,z).applyAxisAngle(Y,yaw).add(new Vector3(p.x,0,p.z)),yaw};
 }
 begin(S:GameState,feet:Partial<Record<Side,Anchor>>){
  if(this.path)return;
  const j=S.journey!,fromSea=j.transition!.kind==='land';this.boat=hullPose(j.boat,lowDeck,0);this.afloat=0;
  const path={} as Record<Side,Span>;
  for(const s of ['L','R'] as const){
   const source=feet[s]??(fromSea?this.neutral(j.boat,j.boat.yaw,s,true):this.neutral(S.hero,S.hero.yaw,s,false));
   // Never move the piloting shoe to the centre of a made-up platform.
   const to=fromSea?this.neutral(moon.land,moon.yaw+Math.PI,s,false):this.neutral(j.boat,j.boat.yaw,s,true);
   const from={p:source.p.clone(),yaw:source.yaw};
   path[s]={from,to,t:0,low:this.level(s,fromSea?from:to,this.boat,lowDeck-.015),
    high:this.level(s,fromSea?to:from,null,fromSea?moonShoeFloor(moon.land.x,moon.land.z):S.hero.y)};
  }
  this.path=path;
 }
 step(S:GameState,s:Side,f:Move){
  const p=this.path![s],transition=S.journey!.transition!,u=transition.progress,up=transition.kind==='land';
  // Stagger foot release and acceptance. Horizontal travel is a short
  // step-hop where the gap is wider than a single child's leg.
  const first=s===(up?'L':'R'),a=first?0:.11,b=first?.885:1;
  const t=p.t=phase((u-a)/(b-a)),k=smooth(t),d=p.to.yaw-p.from.yaw;
  f.p.lerpVectors(p.from.p,p.to.p,k);f.yaw=p.from.yaw+Math.atan2(Math.sin(d),Math.cos(d))*k;
  f.pitch=(up?12:-10)*Math.sin(2*Math.PI*t);f.heel=f.pitch<0;f.lift=.060*Math.sin(Math.PI*t)**2;
  f.mode=t>0&&t<1?'swing':'plant';
 }
 height(S:GameState,s:Side,pivot:Vector3,local:Vector3,q:Quaternion,f:Move,dt:number){
  let bottom=Infinity,ahead=-Infinity;
  const gx=f.goal.x-f.p.x,gz=f.goal.z-f.p.z,length=Math.hypot(gx,gz);
  const cast=!this.path&&!this.boat&&f.mode==='swing'&&length>.015;
  const nx=cast?gx/length:0,nz=cast?gz/length:0;
  const cloud=this.clouds[s],boat=this.boat;
  if(cast||this.path)for(let i=0;i<cloud.length;i+=3){
   V.fromArray(cloud,i).sub(local).multiplyScalar(this.scale).applyQuaternion(q);
   const x=pivot.x+V.x,z=pivot.z+V.z;
   bottom=Math.min(bottom,V.y);
   // Only an already airborne foot anticipates an actual slat in its OWN
   // remaining path. Start picking up the toe before the vertical timber
   // lip arrives; a planted shoe in sand never borrows that height.
   if(cast&&cloud[i+1]<.024)for(const look of [.09,.18,.28]){
    const d=Math.min(look,length);
    ahead=Math.max(ahead,moonShoeFloor(x+d*nx,z+d*nz)-V.y-d*.31);
    if(d===length)break;
   }
  }
  // Solve the extremum over each true projected triangle intersection as
  // well: a corner inside a facet is not necessarily under any skin vertex.
  const bearing=this.contour.bearing(s,pivot,local,q,boat,!this.afloat,-Infinity);
  if(this.afloat){return Number.isFinite(bearing)?pivot.y+(bearing+.00015-pivot.y)*this.afloat:pivot.y;}
  if(this.path&&boat){
   const path=this.path[s],up=S.journey!.transition!.kind==='land',t=path.t;
   const high=path.high;
   // The planted start/end is the highest real hull or ground facet under
   // that shoe. Else the trajectory is unsupported flight, NOT water contact.
   const airborne=moonStepY(path.low,high,up?t:1-t,.067+f.lift)-bottom;
   if((t===0||t===1)&&Number.isFinite(bearing))return bearing+.00015;
   return Math.max(airborne,bearing)+.00015;
  }
  if(!Number.isFinite(bearing))return pivot.y;
  // Do not teleport a swinging foot down from the final plank. The required
  // true contact is a hard lower bound; a free descending foot can ease down.
  const level=this.restY[s]=Math.max(bearing,ahead,this.restY[s]-dt*1.50);
  return level+f.lift+.00015;
 }
}
