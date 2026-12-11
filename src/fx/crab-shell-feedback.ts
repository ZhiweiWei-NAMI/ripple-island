import type { Feedback, Pawn } from '../game/contract.ts';

export const SHELL_CLINK_SECONDS = 0.195;
export const CRAB_ARMOR_SPARK_PALETTE = ['#fff7d6', '#ffd27d', '#9be2f0', '#e3f7ff'] as const;

type Stroke = (
  x: number,
  y: number,
  xx: number,
  yy: number,
  width: number,
  color: string,
  alpha: number,
) => void;

const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const rng = (s: number) => () => {
  s ^= s << 13;
  s ^= s >>> 17;
  s ^= s << 5;
  return (s >>> 0) / 4294967296;
};

/**
 * Attenuates neutral-phase ordinary melee damage against the armored Tide-Shell King
 * while at least one hard-shell layer remains intact, preserving frontal windup blocks (0),
 * active-phase contact tuning, and recovery openings.
 */
export function attenuateCrabShellDamage(
  rawDamage: number,
  target: Pick<Pawn, 'id' | 'phase'>,
  shieldLayers: number | null | undefined,
): number {
  if (rawDamage <= 0) return rawDamage;
  if (target.id !== 'crab-king' || (shieldLayers ?? 0) <= 0) return rawDamage;
  if (target.phase === 'idle' || target.phase === 'walk') {
    return Math.max(1, Math.round(rawDamage * 0.5));
  }
  return rawDamage;
}

/**
 * True only when an ordinary sword contact struck the armored Tide-Shell King
 * while at least one hard-shell layer remained intact.
 */
export function isCrabArmorGuarded(e: Feedback): boolean {
  if (e.moonShellCut !== 'guarded') return false;
  if (e.kind === 'block') {
    return e.source === 'boss' && e.sourceId === 'crab-king' && e.target === 'hero';
  }
  return (
    (e.kind === 'hit' || e.kind === 'interrupt') &&
    e.source === 'hero' &&
    e.target === 'boss' &&
    e.targetId === 'crab-king'
  );
}

/** Routes armored crab-king ordinary contacts to the crisp metallic shell clink voice. */
export function crabShellVoice(e: Feedback): 'shell-clink' | undefined {
  return isCrabArmorGuarded(e) ? 'shell-clink' : undefined;
}

/**
 * Synthesizes a short, crisp metallic clink with bright inharmonic overtones
 * to communicate "blade bounced off hard armor — break the shell".
 */
export function synthesizeShellClink(sampleRate = 22050) {
  const n = Math.ceil(sampleRate * SHELL_CLINK_SECONDS);
  const a = new Float32Array(n);
  const r = rng(0x5c4e117);
  let low = 0;
  let mid = 0;
  let hi = 0;
  const env = (t: number, d: number, atk = 0.00045) =>
    t < 0 ? 0 : (1 - Math.exp(-t / atk)) * Math.exp(-t / d);
  const tone = (t: number, f: number, d: number, atk = 0.00045) =>
    t < 0 ? 0 : Math.sin(TAU * f * t) * env(t, d, atk);

  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const x = r() * 2 - 1;
    low += 0.1 * (x - low);
    mid += 0.37 * (x - mid);
    hi += 0.78 * (x - hi);
    const strike = 0.34 * (hi - mid) * env(t, 0.0045, 0.00035);
    const ring =
      0.28 * tone(t, 1420, 0.056) +
      0.21 * tone(t, 2670, 0.042) +
      0.13 * tone(t, 3890, 0.028) +
      0.075 * tone(t, 5140, 0.018);
    const bounce =
      0.11 * tone(t - 0.014, 1980, 0.036, 0.0006) +
      0.065 * tone(t - 0.014, 3240, 0.022, 0.0006);
    const v = strike + ring + bounce + 0.04 * (mid - low) * env(t, 0.009);
    a[i] = Math.tanh(v) * clamp((n - 1 - i) / (sampleRate * 0.006));
  }
  return { channels: [a] as [Float32Array], sampleRate };
}

const CRAB_SPARK_RAYS = [
  [0.33, 0.24],
  [0.38, -0.06],
  [0.26, -0.28],
  [0.11, 0.35],
  [-0.14, 0.28],
] as const;

/**
 * Draws radiating metallic sparks anchored to the armored crab-king contact point.
 * Returns true if the event was handled as an armored crab-shell spark.
 */
export function drawCrabShellSparks(e: Feedback, age: number, stroke: Stroke): boolean {
  if (!isCrabArmorGuarded(e)) return false;
  if (age < 0 || age > 9) return true;
  const drift = Math.min(1, (age + 0.55) / 5.5);
  const fade = Math.min(1, (9.5 - age) / 4.2);
  for (const [x, y] of CRAB_SPARK_RAYS) {
    const a = 0.08 + 0.62 * drift;
    const b = 0.58 + 0.52 * drift;
    const m = (a + b) * 0.5;
    stroke(x * a, y * a, x * b, y * b, 0.056, '#2b5468', fade * 0.94);
    stroke(x * a, y * a, x * b, y * b, 0.030, '#ffd27d', fade);
    stroke(x * m, y * m, x * b, y * b, 0.015, '#f4fdff', fade);
  }
  if (age <= 3) {
    const glint = (1 - age / 3.8) * fade;
    stroke(-0.11, 0.0, 0.13, 0.0, 0.028, '#7ec8d1', glint);
    stroke(0.0, -0.11, 0.0, 0.13, 0.024, '#e8faf7', glint);
  }
  return true;
}
