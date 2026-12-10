import { Quaternion, Vector3 } from 'three';
import type { PaperRig } from './PaperRig';

const BODY = ['hips','spine','chest','head','capeShoulder','capeMid','capeTip','capeL','capeR','lapelL','lapelR'] as const;
const LEGS = ['thighL','shinL','bootL','thighR','shinR','bootR'] as const;
const ARMS = ['armL','elbowL','handL','armR','elbowR','handR'] as const;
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
  private readonly hips = new Vector3();
  private readonly blade = new Vector3();
  private readonly bladeTurn = new Quaternion();
  private readonly body;
  private readonly arms;
  private readonly legs;
  constructor(private readonly r: PaperRig) {
    this.body = BODY.map(n => ({ bone: r.b[n], from: new Quaternion() }));
    this.arms = ARMS.map(n => ({ bone: r.b[n], from: new Quaternion() }));
    this.legs = LEGS.map(n => ({ bone: r.b[n], from: new Quaternion() }));
  }
  reset() { this.band = null; this.age = Infinity; this.keep = 0; this.settlingGlide = false; }
  begin(band: CourierBand, dt: number, phaseTick: number) {
    if (band !== this.band) {
      if (this.band !== null) this.age = 0;
      this.settlingGlide = band === 'glide' && this.band !== null;
      this.band = band;
    }
    this.launchStep = this.settlingGlide ? Math.min(1, 60*dt) : 0;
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
  }
  upper() {
    if (!this.keep) return;
    this.r.b.hips.position.lerp(this.hips, this.keep);
    for (const b of this.body) b.bone.quaternion.slerp(b.from, this.keep);
  }
  wrists() {
    if (!this.keep && !this.settlingGlide) return false;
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
    return true;
  }
  unloadedLegs() {
    if (this.keep) for (const b of this.legs) b.bone.quaternion.slerp(b.from, this.keep);
  }
  weapon() {
    if (!this.keep) return;
    this.r.b.blade.position.lerp(this.blade, this.keep);
    this.r.b.blade.quaternion.slerp(this.bladeTurn, this.keep);
  }
}
