import { Howl, Howler } from 'howler';
import assetSpecJson from './asset.json';
import { MP3_DATA_URI } from './mp3-inline';

export type ShoreAmbienceAudioSpec = typeof assetSpecJson;
export type ShoreAmbienceAudioVariant = 'shore_loop';

export interface SynthesizedPcmBuffer {
  channels: Float32Array[];
  sampleRate: number;
  durationSec: number;
}

export interface ShoreAmbienceAudioController {
  readonly spec: ShoreAmbienceAudioSpec;
  readonly isUnlocked: () => boolean;
  unlock: () => void;
  play: (variant?: ShoreAmbienceAudioVariant, stereoPan?: number, rate?: number) => number | null;
  stop: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  dispose: () => void;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo = -1, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 2463534242;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}



/**
 * Editable procedural PCM synthesizer for `A128 A10 海风／潮汐环境循环`.
 * Pure memory computation: creates zero AudioContext or Howl instances, and performs zero network I/O.
 */
export function synthesizeShoreAmbienceAudio(spec: ShoreAmbienceAudioSpec = assetSpecJson): SynthesizedPcmBuffer {
  const fs = spec.sampleRate, n = Math.round(spec.durationSec * fs);
  const left = new Float32Array(n), right = new Float32Array(n), noise = new Float32Array(n);
  const rnd = makeRng(64704);
  for (let i = 0; i < n; i++) noise[i] = rnd() * 2 - 1;
  let slow = 0, mid = 0;
  // Warm up with the same periodic noise before rendering the actual loop.
  for (let k = 0; k < 2 * n; k++) {
    const i = k % n, raw = noise[i], t = i / fs, w = TAU * i / n;
    slow += .035 * (raw - slow);
    mid += .19 * (raw - mid);
    if (k < n) continue;
    const rate = spec.synthesisParameters.swellCyclesPerLoop;
    const a = .5 - .5 * Math.cos(rate * w - .38), b = .5 - .5 * Math.cos(rate * w + .58);
    const wind = .24 * slow + .064 * (mid - slow);
    const land = (mid - slow) * .27;
    let horizon = 0;
    for (const [j, f] of spec.synthesisParameters.horizonHarmonicsHz.entries()) {
      horizon += Math.sin(TAU * f * t + j * .31) * (.020 / (j + 1));
    }
    left[i] = Math.tanh((wind + land * a) * 1.25 + horizon * (.52 + .31 * a));
    right[i] = Math.tanh((wind - land * b) * 1.25 + horizon * (.52 + .31 * b));
  }
  // Match endpoint value using a soft, short tail correction, without shortening the authored loop.
  const blend = Math.round(.090 * fs);
  for (const side of [left, right]) {
    const delta = side[0] - side[n - 1];
    for (let i = 0; i < blend; i++) {
      const q = i / (blend - 1);
      side[n - blend + i] += delta * q * q * (3 - 2 * q);
    }
  }
  return { channels: [left, right], sampleRate: fs, durationSec: spec.durationSec };
}

/**
 * Gesture-gated lazy Howler player backed by FFmpeg-encoded inline MP3 (`MP3_DATA_URI`).
 * Strictly creates ZERO Howl / AudioContext instances until `unlock()` is invoked inside a user gesture.
 */
export function createShoreAmbienceAudioPlayer(initialVolume = 0.62): ShoreAmbienceAudioController {
  let howl: Howl | null = null;
  let unlocked = false;
  let muted = false;
  let volume = clamp(initialVolume, 0, 1);

  const spriteMap = Object.fromEntries(
    Object.entries(assetSpecJson.sprites).map(([k, v]) => [k, [v[0], v[1], true]]),
  ) as Record<string, [number, number, boolean]>;

  function unlock(): void {
    if (!unlocked) {
      unlocked = true;
      howl = new Howl({
        src: [MP3_DATA_URI],
        format: ['mp3'],
        html5: false,
        preload: true,
        loop: true,
        volume,
        mute: muted,
        sprite: spriteMap,
      });
    }
    try {
      if (Howler.ctx && Howler.ctx.state === 'suspended') {
        void Howler.ctx.resume().catch(() => {});
      }
    } catch {
      // Ignore autoplay suspension when called outside browser audio context
    }
  }

  function play(variant: ShoreAmbienceAudioVariant = 'shore_loop', stereoPan = 0, rate = 1): number | null {
    const h = howl;
    if (!unlocked || !h || muted || volume <= 0.001) return null;
    const id = h.play(variant);
    h.volume(volume, id);
    h.rate(clamp(rate, 0.5, 2.0), id);
    void stereoPan;
    return id;
  }

  function stop(): void {
    howl?.stop();
  }

  function setMuted(next: boolean): void {
    muted = !!next;
    howl?.mute(muted);
  }

  function setVolume(next: number): void {
    volume = clamp(next, 0, 1);
    howl?.volume(volume);
  }

  function dispose(): void {
    howl?.unload();
    howl = null;
    unlocked = false;
  }

  return {
    spec: assetSpecJson,
    isUnlocked: () => unlocked,
    unlock,
    play,
    stop,
    setMuted,
    setVolume,
    dispose,
  };
}
