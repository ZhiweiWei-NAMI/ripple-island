import {RULE,type Pawn,type V2} from './contract.ts';
import {PLAYER_REACH} from './player-reach.ts';

/** One physical swept paper blade. This is an active *arc*, not a solid cone damage pulse.
 * Air clears, rock occlusion and reach are solved per angular sample against the posed bodies. */
export const ORDINARY_CUT=Object.freeze({
 hilt:.26,radius:PLAYER_REACH.ordinary,
 activeFirst:RULE.activeStart,activeLast:RULE.activeEnd,
 centerAge:8,stepRadians:.34,halfAngle:(RULE.activeEnd-RULE.activeStart)*.34*.5,
 maxRearAngle:105*Math.PI/180,
});
const RAD=Math.PI/180,SLICE=6;
export const ordinaryBladeYaw=(yaw:number,variant:number,age:number)=>yaw+(variant?1:-1)*(age-ORDINARY_CUT.centerAge)*ORDINARY_CUT.stepRadians;
export const ordinaryBisector=(yaw:number,variant:number)=>ordinaryBladeYaw(yaw,variant,(ORDINARY_CUT.activeFirst+ORDINARY_CUT.activeLast)*.5);
export const ordinarySliceCount=(age:number)=>age<=ORDINARY_CUT.activeFirst?1:SLICE;
export const ordinarySliceAge=(age:number,i:number)=>age-i/SLICE;
export const ordinaryInFront=(h:Pawn,to:V2)=>{
 const x=to.x-h.x,z=to.z-h.z,d=Math.hypot(x,z);
 return d>.00001&&(x*Math.sin(h.attackYaw)+z*Math.cos(h.attackYaw))/d>Math.cos(ORDINARY_CUT.maxRearAngle);
};
const smooth=(x:number)=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u);};
export const stableTilt=(age:number)=>age<=8?6-3*smooth((age-6)/2):3+smooth((age-8)/3);
export const ordinaryGrip=(age:number)=>1.038-.012*smooth((age-7)/4);
export type SteelRay={x:number;y:number;z:number;dx:number;dy:number;dz:number};
export type SteelCover=V2&{id:string;r:number;h:number};
export type SteelContact=V2&{y:number;nx:number;nz:number;span:number};
export type CutImpact={
 hit:SteelContact;age:number;l:SteelRay;
}&({type:'body';who:Pawn}|{type:'cover';id:string});
export function ordinarySteel(h:Pawn,age:number,grip=ordinaryGrip(age),pitch=stableTilt(age)):SteelRay {
 const yaw=ordinaryBladeYaw(h.attackYaw,h.variant,age),tilt=pitch*RAD,c=Math.cos(tilt),a=h.attackYaw;
 return {x:h.x+ORDINARY_CUT.hilt*Math.sin(a),y:h.y+grip,z:h.z+ORDINARY_CUT.hilt*Math.cos(a),dx:Math.sin(yaw)*c,dy:Math.sin(tilt),dz:Math.cos(yaw)*c};
}
export function steelPoint(l:SteelRay,span:number){return {x:l.x+l.dx*span,y:l.y+l.dy*span,z:l.z+l.dz*span};}
export function steelImpact(l:SteelRay,span:number,c:V2):SteelContact{
 const p=steelPoint(l,span),x=p.x-c.x,z=p.z-c.z,d=Math.hypot(x,z);return {...p,span,nx:d>1e-6?x/d:-l.dx,nz:d>1e-6?z/d:-l.dz};
}
/** Intersect XZ and vertical intervals; do not allow a high arc to hit a low open stump. */
export function bladeBlock(l:SteelRay,covers:readonly SteelCover[],foil:number):({id:string;hit:SteelContact})|null{
 let best:null|{id:string;hit:SteelContact}=null,limit:number=ORDINARY_CUT.radius;
 const a=l.dx*l.dx+l.dz*l.dz;
 for(const c of covers){const x=l.x-c.x,z=l.z-c.z,b=x*l.dx+z*l.dz,det=b*b-a*(x*x+z*z-c.r*c.r);if(det<=0)continue;
  const k=Math.sqrt(det);let lo=Math.max(0,(-b-k)/a),hi=Math.min(limit,(-b+k)/a);
  if(Math.abs(l.dy)>.0001){const s=(-foil-l.y)/l.dy,t=(c.h+foil-l.y)/l.dy;lo=Math.max(lo,Math.min(s,t));hi=Math.min(hi,Math.max(s,t));}else if(l.y>c.h+foil||l.y<-foil)continue;
  if(lo>hi+1e-8)continue;best={id:c.id,hit:steelImpact(l,lo,c)};limit=lo;
 }
 return best;
}
