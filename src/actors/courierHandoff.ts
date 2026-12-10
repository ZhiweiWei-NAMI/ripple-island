import { Quaternion, Vector3 } from 'three';
import type { PaperRig } from './PaperRig';

const BODY = ['hips','spine','chest','head','capeShoulder','capeMid','capeTip','capeL','capeR','lapelL','lapelR'] as const;
const LEGS = ['thighL','shinL','bootL','thighR','shinR','bootR'] as const;
const ARMS = ['armL','elbowL','handL','armR','elbowR','handR'] as const;
const ENDPOINTS = ['handL','handR','blade'] as const;
const ENDPOINT_ARC = [28,28,31].map(d=>d*Math.PI/180);
// A sudden change in the two-link IK pole can land on the other side of
// its shortest arc. Set per-present limits on the arm chain during launch.
const LAUNCH_STEPS = [17, 16, 14, 17, 16, 14].map(d => d*Math.PI/180);

const DAMPING = {
  explore: [.165, 10], air: [.120, 20], attack: [5/60, 16],
  guard: [.100, 29], charge: [.197, 10], dodge: [.085, 24],
  rest: [.165, 16], helm: [.145, 17], glide: [.145, 17],
  sip: [.100, 21], hurt: [.075, 24], dead: [.115, 17]
} as const;

export type CourierBand = keyof typeof DAMPING;

/** Blend from the last pose actually displayed. Leg IK and gameplay remain
 * authoritative; we do not lerp planted shoes through the surface or use the
 * blend to change a hit, shield window, jump or input transition. */
export class CourierHandoff {
  private band: CourierBand | null = null;
  private age = Infinity;
  private keep = 0;
  private launchStep = 0;
  private settlingGlide = false;
  private easingEndpoints = false;
  private endpointTravel = 0;
  private endpointConverged = true;
  private readonly endpointQ = new Quaternion();
  private readonly parentQ = new Quaternion();
  private readonly endpoints;
  private readonly hips = new Vector3();
  private readonly blade = new Vector3();
  private readonly bladeTurn = new Quaternion();
  private readonly leafTurn = new Quaternion();
  private readonly body;
  private readonly arms;
  private readonly legs;
  constructor(private readonly r: PaperRig) {
    this.body = BODY.map(n => ({ bone: r.b[n], from: new Quaternion() }));
    this.arms = ARMS.map(n => ({ bone: r.b[n], from: new Quaternion() }));
    this.legs = LEGS.map(n => ({ bone: r.b[n], from: new Quaternion() }));
    this.endpoints = ENDPOINTS.map(n => ({ bone: r.b[n], from: new Quaternion() }));
  }
  reset() { this.band = null; this.age = Infinity; this.keep = 0; this.settlingGlide = false; this.easingEndpoints = false; }
  begin(band: CourierBand, dt: number, phaseTick: number, contiguousArrival = false) {
    if (band !== this.band || contiguousArrival) {
      if (this.band !== null) this.age = 0;
      this.settlingGlide = band === 'glide' && this.band !== null;
      this.easingEndpoints = this.band !== null&&(band==='explore'||band==='charge'||band==='guard'||band==='dodge'||band==='rest'||band==='helm');
      this.band = band;
    }
    const step = Math.min(1, 60*dt);
    this.launchStep = this.settlingGlide ? step : 0;
    // Preserve the authored whole-body spin after the roll has tucked.
    if(band==='dodge'&&phaseTick>=6)this.easingEndpoints=false;
    this.endpointTravel=step;this.endpointConverged=true;
    if(this.easingEndpoints)for(const b of this.endpoints)b.bone.getWorldQuaternion(b.from);
    this.age += dt;
    const [duration, strength] = DAMPING[band];
    const f = Math.min(1, this.age / duration);
    this.keep = f >= 1 || (band === 'attack' && phaseTick >= 5)
      ? 0 : (1 - f * f) * Math.exp(-strength * dt);
    // Start each iteration from the *last screen pose*, not the distant
    // entry snapshot. Capture the arm chain even after decay ends if it is
    // still catching up to the glide grip.
    if (this.keep || this.settlingGlide) {
      for (const b of this.arms) b.from.copy(b.bone.quaternion);
    }
    if (!this.keep) return;
    for (const b of this.body) b.from.copy(b.bone.quaternion);
    for (const b of this.legs) b.from.copy(b.bone.quaternion);
    this.hips.copy(this.r.b.hips.position);
    this.blade.copy(this.r.b.blade.position);
    this.bladeTurn.copy(this.r.b.blade.quaternion);
    this.leafTurn.copy(this.r.b.bladeLeaf.quaternion);
  }
  upper() {
    if (!this.keep) return;
    this.r.b.hips.position.lerp(this.hips, this.keep);
    for (const b of this.body) b.bone.quaternion.slerp(b.from, this.keep);
  }
  // Rotating a small amount on a shoulder, elbow and wrist can add up
  // to one large flip at the palm. Catch that composed end rotation too,
  // relative to the current courier facing, without moving a pivot.
  private catchEndpoint(i:number){
    if(!this.easingEndpoints)return false;
    const {bone,from}=this.endpoints[i],want=bone.getWorldQuaternion(this.endpointQ),
      arc=from.angleTo(want),limit=ENDPOINT_ARC[i]*this.endpointTravel;
    if(arc<=limit)return false;
    want.slerp(from,1-limit/arc);
    const parent=bone.parent!.getWorldQuaternion(this.parentQ).invert();
    bone.quaternion.copy(parent.multiply(want));bone.updateWorldMatrix(false,true);
    this.endpointConverged=false;return true;
  }
  wrists() {
    if (!this.keep && !this.settlingGlide && !this.easingEndpoints) return false;
    let tracking = false;
    for (let i=0; i<this.arms.length; i++) {
      const {bone,from} = this.arms[i], pose = bone.quaternion;
      if (this.keep) pose.slerp(from, this.keep);
      if (this.settlingGlide) {
        const arc = from.angleTo(pose), limit = LAUNCH_STEPS[i]*this.launchStep;
        if (arc > limit) {
          pose.slerp(from, 1 - limit/arc);
          tracking = true;
        }
      }
    }
    // End only after damping AND the arm chain both reach their live
    // target. A fixed cutoff can merely move the jump one frame later.
    if (!this.keep && !tracking) this.settlingGlide = false;
    this.catchEndpoint(0);this.catchEndpoint(1);
    return true;
  }
  unloadedLegs() {
    if (this.keep) for (const b of this.legs) b.bone.quaternion.slerp(b.from, this.keep);
  }
  weapon() {
    if (this.keep) {
      this.r.b.blade.position.lerp(this.blade, this.keep);
      this.r.b.blade.quaternion.slerp(this.bladeTurn, this.keep);
    }
    this.catchEndpoint(2);
    if(!this.keep&&this.endpointConverged)this.easingEndpoints=false;
    // The separate paper hinge cannot snap between folded poses just
    // because the grip is damped. Attacks retain the authored steel fold.
    if (!this.keep || this.band === 'attack') return false;
    this.r.b.bladeLeaf.quaternion.slerp(this.leafTurn, this.keep);
    return true;
  }
}
