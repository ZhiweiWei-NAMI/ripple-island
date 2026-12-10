import { Quaternion, Vector3 } from 'three';
import type { PaperRig } from './PaperRig';

const BODY = ['hips','spine','chest','head','capeShoulder','capeMid','capeTip','capeL','capeR','lapelL','lapelR'] as const;
const LEGS = ['thighL','shinL','bootL','thighR','shinR','bootR'] as const;
const ARMS = ['armL','elbowL','handL','armR','elbowR','handR'] as const;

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
  reset() { this.band = null; this.age = Infinity; this.keep = 0; }
  begin(band: CourierBand, dt: number, phaseTick: number) {
    if (band !== this.band) {
      if (this.band !== null) this.age = 0;
      this.band = band;
    }
    this.age += dt;
    const [duration, strength] = DAMPING[band];
    const f = Math.min(1, this.age / duration);
    this.keep = f >= 1 || (band === 'attack' && phaseTick >= 5)
      ? 0 : (1 - f * f) * Math.exp(-strength * dt);
    if (!this.keep) return;
    // Start each iteration from the *last screen pose*, not the distant
    // entry snapshot. This avoids the shortest-arc direction reversing by
    // ~180 degrees when the old arm and the live IK target pass opposite.
    for (const b of this.body) b.from.copy(b.bone.quaternion);
    for (const b of this.arms) b.from.copy(b.bone.quaternion);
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
    if (!this.keep) return false;
    for (const b of this.arms) b.bone.quaternion.slerp(b.from, this.keep);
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
