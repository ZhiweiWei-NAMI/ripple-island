import {Quaternion, Vector3, type Object3D} from 'three';
import type {PaperRig} from './PaperRig';
import {chain,forceQ} from './pose.ts';
import {FrogFloatMesh} from './selectedGearAssets/frog-float/FrogFloatMesh.ts';

const up=new Vector3(0,1,0),axisX=new Vector3(1,0,0),sides=['L','R'] as const;
const unit=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>{n=unit(n);return n*n*(3-2*n)};
const span=(a:number,b:number,t:number)=>ease((t-a)/(b-a));
const W=(b:Object3D)=>b.getWorldPosition(new Vector3());
const Q=(b:Object3D)=>b.getWorldQuaternion(new Quaternion());

/** The little hop belongs to a *completed* second exchange, not to speech, bag contents or a saved
 * animation. The authored stand and its collider stay planted; the frog's original skeleton jumps. */
export class FrogFloatCatch {
  private readonly item=new FrogFloatMesh(); // A042 PR #13, independent of the worn blue gear.float.
  private readonly quiet=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  private readonly from=new Vector3();
  private at=-Infinity;
  constructor(private readonly rig:PaperRig,private readonly donor:Object3D|undefined) {
    this.item.root.name='moss.trader.frog.exchange.A042';
    this.item.root.visible=false;rig.world.add(this.item.root);
  }
  begin(tick:number) {
    // Actor adapters expose real left-hand/helm grips. Never spawn at a guessed screen coordinate.
    if(!this.donor)return;
    this.donor.getWorldPosition(this.from);this.at=tick;
  }
  active(tick:number){return tick>=this.at && tick-this.at<54;}
  stop(){this.at=-Infinity;this.item.root.visible=false;}
  dispose(){this.stop();this.item.root.removeFromParent();this.item.dispose();}

  sample(tick:number) {
    if(!this.active(tick)){this.item.root.visible=false;return;}
    const r=this.rig,age=tick-this.at,scale=r.world.scale.y,quiet=this.quiet?.matches??false;
    const t=unit((age-9)/27),arc=4*t*(1-t),tuck=Math.sin(t*Math.PI)**2;
    const compress=span(0,6,age)*(1-span(6,11,age))+.76*span(32,39,age)*(1-span(39,49,age));
    const lift=arc*(quiet?.135:.285),dip=compress*(quiet?.046:.087);
    // Cache the actual original idle ankles and bend planes at this phase, before moving the hips.
    const legs=sides.map(s=>{
      const ankle=r.b['foot.'+s],hip=r.b['leg.upper.'+s];
      return {ankle:W(ankle),q:Q(ankle),pole:W(r.b['leg.lower.'+s]).sub(W(hip))};
    });
    r.b['root.GROUND'].position.y+=lift/scale;
    r.b['body.core'].position.y-=dip/scale;
    r.b['gear.float'].position.y-=.32*dip/scale; // the original blue seat follows, but is not handed over
    r.b['body.chest'].quaternion.multiply(new Quaternion().setFromAxisAngle(axisX,.16*compress-.12*tuck));
    r.b['head.look'].quaternion.multiply(new Quaternion().setFromAxisAngle(axisX,-.12*tuck));
    r.b['jaw.yawn'].quaternion.multiply(new Quaternion().setFromAxisAngle(axisX,.19*tuck));
    const facing=Q(r.world);
    sides.forEach((s,i)=>{
      const l=legs[i],sign=i?1:-1;
      // Toe-off and landing target the ordinary on-ground skin. In flight the feet fold inward and
      // back under the belly using the real thigh and shin; the ankle doesn't stretch off its bones.
      const goal=l.ankle.add(new Vector3(-sign*.033,(quiet?.096:.161),-.095).multiplyScalar(tuck).applyQuaternion(facing)).addScaledVector(up,lift);
      chain(r,'leg.upper.'+s,'leg.lower.'+s,'foot.'+s,goal,l.pole);
      forceQ(r.b['foot.'+s],l.q.multiply(new Quaternion().setFromAxisAngle(axisX,-.22*tuck)));
    });

    const arrival=span(2,20,age),hug=span(22,34,age),stow=span(43,53,age);
    const hold=span(0,19,age)*(1-span(44,53,age)),size=1.12*(1-stow),roll=.66-.16*hug;
    const root=this.item.root;
    // The hero supplies the empty hand on the opening tick; at takeoff the green paper ring
    // comes to meet two outstretched frog palms. Hold for a readable beat before putting it away.
    const catchAt=r.world.localToWorld(new Vector3(0,.99+(lift-dip)/scale+.075*hug-.40*stow,.59-.075*hug-.095*stow));
    const rotation=facing.clone().multiply(new Quaternion().setFromAxisAngle(axisX,roll));
    // Use an actual point on the torus at the source, not the centre of the hole.
    const center=this.from.clone().sub(new Vector3(.178*size,0,0).applyQuaternion(rotation)).lerp(catchAt,arrival);
    center.y+=.08*Math.sin(Math.PI*arrival);
    root.scale.setScalar(size/scale);
    root.quaternion.setFromAxisAngle(axisX,roll);
    root.position.copy(r.world.worldToLocal(center.clone().sub(new Vector3(0,.055*size,0).applyQuaternion(rotation))));
    root.visible=size>.015;
    sides.forEach((s,i)=>{
      const hand=r.b['hand.'+s],shoulder=r.b['arm.upper.'+s],lower=r.b['arm.lower.'+s];
      const rim=catchAt.clone().add(new Vector3((i?1:-1)*.181*size,0,0).applyQuaternion(rotation));
      const goal=W(hand).lerp(rim,hold),pole=W(lower).sub(W(shoulder)),palm=Q(hand);
      chain(r,'arm.upper.'+s,'arm.lower.'+s,'hand.'+s,goal,pole);
      forceQ(hand,palm.multiply(new Quaternion().setFromAxisAngle(axisX,-.19*hold)));
    });
  }
}
