import {PLAYER_REACH} from './player-reach.ts';
import { WORLD, type Pawn, type V2 } from "./contract.ts";
/** Ordinary 24-tick swing only. All body filtering, edge tolerance and the
 * body/edge sizes are unchanged. The physical blade alone opens ten percent farther. */
const HILT=.26, BODY= WORLD.metrics.bossRadius*.91, EDGE=.06;
type Cover=V2&{id:string;r:number;h:number};
type Contact={x:number;y:number;z:number;nx:number;nz:number;span:number};
type Pick=({type:"body";who:Pawn}|{type:"cover";id:string})&Contact;
const smooth=(x:number)=>{const u=Math.min(1,Math.max(0,x));return u*u*(3-2*u);};
function stableTilt(age:number){return age<=8?6-3*smooth((age-6)/2):3+smooth((age-8)/3);}
export function standardCutHeight(foot:number,age:number,span:number) {
  // Same mounted physical wrist and gently rising edge as the authored paper rig.
  const tilt=stableTilt(age);
  return foot+1.038-.012*smooth((age-7)/4)+Math.tan(tilt*Math.PI/180)*span;
}
export function firstCutContact(h:Pawn,age:number,bodies:readonly (Pawn|null|undefined)[],covers:readonly Cover[],preferred:Pawn|null):Pick|null {
  const REACH=PLAYER_REACH.ordinary*Math.cos(stableTilt(age)*Math.PI/180),a=h.attackYaw,angle=a+(h.variant?1:-1)*(age-8)*.29,
    ux=Math.sin(angle),uz=Math.cos(angle),hx=h.x+HILT*Math.sin(a),hz=h.z+HILT*Math.cos(a);
  let pick:Pick|null=null;
  function where(span:number,c:V2):Contact {
    const x=hx+ux*span,z=hz+uz*span,dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz);
    return {span,x,y:standardCutHeight(h.y,age,span),z,nx:d>.00001?dx/d:-ux,nz:d>.00001?dz/d:-uz};
  }
  for(const b of bodies){
    if(!b||b.hp<=0||b.phase==="dead"||b.y>=.86)continue;
    const dx=b.x-hx,dz=b.z-hz,along=dx*ux+dz*uz,cross=Math.hypot(dx-along*ux,dz-along*uz);
    if(cross>=BODY+EDGE || along<=0)continue;
    const raw=along-Math.sqrt(Math.max(0,BODY*BODY-cross*cross));if(raw>=REACH)continue;
    const span=Math.max(.14,raw);
    // Aim assist is an exact-overlap tie breaker, never an exclusion of a different real body.
    if(!pick||span<pick.span-1e-7||(Math.abs(span-pick.span)<=1e-7&&b===preferred))pick={type:"body",who:b,...where(span,b)};
  }
  for(const c of covers){
    const dx=c.x-hx,dz=c.z-hz,along=dx*ux+dz*uz,perp2=dx*dx+dz*dz-along*along;
    if(perp2>=c.r*c.r)continue;const extent=Math.sqrt(Math.max(0,c.r*c.r-perp2)),far=along+extent,span=Math.max(0,along-extent);
    if(far<0 || span>REACH || (pick&&span>pick.span+1e-7))continue;
    const k=where(span,c);
    // A low open stump is not a wall to a high swing. The true foil has a
    // few centimetres of thickness; don't block the weapon visibly over a prop.
    if(k.y-.024>c.h || k.y+.024<0)continue;
    pick={type:"cover",id:c.id,...k};
  }
  return pick;
}
