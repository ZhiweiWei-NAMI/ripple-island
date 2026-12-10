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
export const raisedGrip=(h:Pawn,age:number)=> (h.chimeLift??0)*smooth((age-2)/4)*smooth((17-age)/6);
export type SteelRay={x:number;y:number;z:number;dx:number;dy:number;dz:number};
export type SteelCover=V2&{id:string;r:number;h:number};
export type SteelContact=V2&{y:number;nx:number;nz:number;span:number};
export type CutImpact={
 hit:SteelContact;age:number;l:SteelRay;
}&({type:'body';who:Pawn}|{type:'cover';id:string});
// Authored vertical strokes in actual world metres/angles. The pose reads
// these same rays, as do both capsule and native-paper triangle contacts.
// Monotone cubic keys keep height/velocity continuous at contact boundaries;
// exact holds prevent overshooting a locked original horizontal outer edge.
type Key=readonly [number,number];
function course(keys:readonly Key[]){
 const slope=(i:number)=>(keys[i+1][1]-keys[i][1])/(keys[i+1][0]-keys[i][0]);
 const tangent=keys.map((_,i)=>{
  if(i===0||i===keys.length-1)return 0;
  const a=slope(i-1),b=slope(i);
  return a*b<=0?0:2*a*b/(a+b);
 });
 return (x:number):number=>{
  if(x<=keys[0][0])return keys[0][1];
  for(let i=0;i<keys.length-1;i++){
   const [a,u]=keys[i],[b,v]=keys[i+1];
   if(x>b)continue;
   const h=b-a,t=(x-a)/h,s=t*t,q=s*t;
   return (2*q-3*s+1)*u+(q-2*s+t)*h*tangent[i]+(-2*q+3*s)*v+(q-s)*h*tangent[i+1];
  }
  return keys[keys.length-1][1];
 };
}
const riseGrip=course([[0,-.215],[2,-.318],[4,-.312],[5,-.291],[6,-.256],[7,-.177],
 [8,-.082],[9,-.034],[10,.011],[11,.064],[12,.105],[14,.142],[16,.088],[20,-.085],[23,-.172],[24,-.205]]);
const risePitch=course([[0,-27],[2,-42],[4,-37],[5,-31],[6,-25],[7,-13],[8,3],
 [9,20],[10,36],[11,50],[12,59],[14,65],[16,61],[19,45],[22,24],[24,40]]);
// The practice's steeper baseline is derived from the little target, not
// guessed by the model. Preserve the low contact, then raise past it.
const fieldRise=course([[0,-12],[2,-17],[4,-13],[6,-7],[7,-3],[7.55,0],[8.55,0],
 [9,9],[10,23],[11,40],[12,55],[14,69],[16,76],[19,73],[22,55],[24,65]]);
const riseGripTurn=course([[0,-1.28],[2,-2.14],[3,-1.32],[4,-.88],[5,-.18],[6,0],[11,0],
 [12,-.13],[14,-.78],[16,-1.10],[20,-1.24],[24,-1.28]]);

// The third ordinary beat is a true descending sword, not a charge/heavy
// command. Wind/ember remain receipts from the same confirmed ordinary hit.
const fallGrip=course([[0,.048],[2,.214],[4,.224],[5,.183],[6,.135],[7,.075],
 [8,.023],[9,-.046],[10,-.106],[11,-.165],[12,-.210],[14,-.234],[16,-.205],[20,-.091],[24,-.220]]);
const fallPitch=course([[0,54],[2,78],[4,69],[5,58],[6,49],[7,27],[8,3],
 [9,-9],[10,-21],[11,-31],[12,-36],[14,-34],[16,-21],[20,25],[24,43]]);
const fallGripTurn=course([[0,-1.48],[2,-1.08],[4,-.72],[5,-.31],[6,0],[11,0],
 [12,.09],[14,.22],[16,-.15],[20,-.65],[24,-1.15]]);
// On a low practice target the falling sword reaches the original aimed
// ray at the first contact beat, rather than passing over the little mesh.
// It continues to descend during the same six true contact beats.
const fallFieldGrip=course([[0,.058],[2,.190],[4,.125],[5,.058],[6,0],[9,0],[10,-.071],[11,-.110],[12,-.14],[14,-.156],[16,-.17],[20,-.072],[24,-.22]]);
const fallFieldPitch=course([[0,55],[2,82],[3,70],[4,51],[5,20],[6,0],[9,0],[10,-2.8],[11,-4.5],[12,-7],[14,-8],[16,-5],[20,24],[24,54]]);

export function ordinarySteel(h:Pawn,age:number,grip=ordinaryGrip(age)+raisedGrip(h,age),pitch=stableTilt(age),field=false):SteelRay {
 const a=h.attackYaw,hilt=ORDINARY_CUT.hilt;
 if(h.normalCut==='rising'||h.normalCut==='cleave'){
  const down=h.normalCut==='cleave';
  const yaw=ordinaryBladeYaw(a,h.variant,Math.min(age,16)),sx=Math.sin(yaw),sz=Math.cos(yaw);
  const y=grip+(down?(field?fallFieldGrip(age):fallGrip(age)):riseGrip(age));
  const tipFloor=down ? .06+.16*Math.min(1,Math.max(0,(11-age)/5)) : .06+.06*Math.min(5,Math.max(0,age-6));
  const min=-Math.asin(Math.max(-1,Math.min(1,(y-tipFloor)/ORDINARY_CUT.radius)))/RAD;
  // In practice the body is a genuinely low native mesh. Transition from
  // a high wind-up into that existing low aim before the falling tail.
  const authored=down
   ?(field?pitch+fallFieldPitch(age):fallPitch(age))
   :(field?pitch+fieldRise(age):risePitch(age));
  const tilt=Math.max(min,authored)*RAD,c=Math.cos(tilt);
  const turn=a+(down?fallGripTurn(age):riseGripTurn(age));
  // Retreat the hilt along this same blade ray if its new tilt would push
  // the tip beyond the old projection. This caps each sub-ray's old tip,
  // including shallow-practice aim, without bending or lengthening steel.
  const retreat=Math.max(0,ORDINARY_CUT.radius*(c-Math.cos(pitch*RAD)));
  return {x:h.x+hilt*Math.sin(turn)-retreat*sx,y:h.y+y,z:h.z+hilt*Math.cos(turn)-retreat*sz,dx:sx*c,dy:Math.sin(tilt),dz:sz*c};
 }
 const yaw=ordinaryBladeYaw(a,h.variant,age),tilt=pitch*RAD,c=Math.cos(tilt);
 return {x:h.x+hilt*Math.sin(a),y:h.y+grip,z:h.z+hilt*Math.cos(a),dx:Math.sin(yaw)*c,dy:Math.sin(tilt),dz:Math.cos(yaw)*c};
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
