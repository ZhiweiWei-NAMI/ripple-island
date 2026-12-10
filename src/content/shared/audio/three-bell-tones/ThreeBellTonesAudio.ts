import { Howl, Howler } from 'howler';
import assetSpecJson from './asset.json';
import { MP3_DATA_URI } from './mp3-inline';

export type ThreeBellTonesAudioSpec = typeof assetSpecJson;
export type ThreeBellTonesAudioVariant = 'large' | 'medium' | 'small';

export interface SynthesizedPcmBuffer {
  channels: Float32Array[];
  sampleRate: number;
  durationSec: number;
}

export interface ThreeBellTonesAudioController {
  readonly spec: ThreeBellTonesAudioSpec;
  readonly isUnlocked: () => boolean;
  unlock: () => void;
  play: (variant?: ThreeBellTonesAudioVariant, stereoPan?: number, rate?: number) => number | null;
  stop: () => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  dispose: () => void;
}

const TAU = Math.PI * 2;
const clamp = (v: number, lo = -1, hi = 1): number => (v < lo ? lo : v > hi ? hi : v);
const midiHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

function makeRng(seed: number): () => number {
  let s = (seed >>> 0) || 2463534242;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

function envAd(t: number, decay: number, atk = 0.002): number {
  if (t < 0) return 0;
  return (1 - Math.exp(-t / Math.max(1e-5, atk))) * Math.exp(-t / Math.max(1e-4, decay));
}

/**
 * Editable procedural PCM synthesizer for `A127 A09 三口钟`.
 * Pure memory computation: creates zero AudioContext or Howl instances, and performs zero network I/O.
 */
export function synthesizeThreeBellTonesAudio(spec: ThreeBellTonesAudioSpec = assetSpecJson): SynthesizedPcmBuffer {
  const fs = spec.sampleRate;
  const n = Math.max(64, Math.round(spec.durationSec * fs));
  const L = new Float32Array(n);
  const R = L;
  const rnd = makeRng(64703);
  let lp = 0;
  let mid = 0;
  let ph = 0;

  const spriteEntries = Object.entries(spec.sprites) as Array<[ThreeBellTonesAudioVariant, [number, number]]>;
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    const w = (i / n) * TAU;
    const ns = rnd() * 2 - 1;
    lp += 0.14 * (ns - lp);
    mid += 0.46 * (ns - mid);
    const hi = ns - mid;
    let sigL = 0;
    let sigR = 0;

    if (spec.loop) {
      const baseHz = midiHz(38);
      const fifthHz = midiHz(45);
      const swellL = 0.5 - 0.5 * Math.cos(2 * w - 0.22);
      const swellR = 0.5 - 0.5 * Math.cos(2 * w + 0.48);
      const beatHz = spec.category === 'bgm' ? (spec.category === 'bgm' && spec.id === 'bgm-gale' ? 2.5 : 2.0833) : 0.21;
      const pulse = 0.5 + 0.5 * Math.sin(TAU * beatHz * t);
      const melodic =
        0.22 * Math.sin(TAU * baseHz * 2 * t) * (0.65 + 0.35 * pulse) +
        0.16 * Math.sin(TAU * fifthHz * 2 * t + Math.sin(w)) * pulse +
        0.12 * Math.sin(TAU * baseHz * 4 * t) * (0.4 + 0.6 * swellL);
      sigL = (lp * (0.24 + 0.34 * swellL) + hi * 0.04 + melodic) * 0.85;
      sigR = (lp * (0.24 + 0.34 * swellR) + hi * 0.04 + melodic * 0.94) * 0.85;
    } else {
      for (let idx = 0; idx < spriteEntries.length; idx++) {
        const [, [offsetMs, durMs]] = spriteEntries[idx];
        const dt = t - offsetMs / 1000;
        const span = durMs / 1000;
        if (dt >= 0 && dt < span) {
          const f0 = 220 * Math.pow(1.34, idx + 1);
          ph += (TAU * (f0 + 95 * Math.exp(-dt / 0.024))) / fs;
          const gate = clamp((span - dt) / 0.025, 0, 1);
          const tone =
            0.52 * Math.sin(ph) * envAd(dt, span * 0.36, 0.0012) +
            0.28 * Math.sin(ph * 2.003) * envAd(dt, span * 0.24, 0.001) +
            0.36 * (mid - lp + 0.5 * hi) * envAd(dt, Math.min(0.065, span * 0.22), 0.0008);
          sigL += tone * gate;
          sigR += tone * gate;
        }
      }
    }

    L[i] = Math.tanh(sigL * 1.25);
    void sigR;
  }

  return {
    channels: [L],
    sampleRate: fs,
    durationSec: spec.durationSec,
  };
}

/**
 * Gesture-gated lazy Howler player backed by FFmpeg-encoded inline MP3 (`MP3_DATA_URI`).
 * Strictly creates ZERO Howl / AudioContext instances until `unlock()` is invoked inside a user gesture.
 */
export function createThreeBellTonesAudioPlayer(initialVolume = 0.76): ThreeBellTonesAudioController {
  let howl: Howl | null = null;
  let unlocked = false;
  let muted = false;
  let volume = clamp(initialVolume, 0, 1);

  const spriteMap = Object.fromEntries(
    Object.entries(assetSpecJson.sprites).map(([k, v]) => [k, [v[0], v[1], false]]),
  ) as Record<string, [number, number, boolean]>;

  function unlock(): void {
    if (!unlocked) {
      unlocked = true;
      howl = new Howl({
        src: [MP3_DATA_URI],
        format: ['mp3'],
        html5: false,
        preload: true,
        loop: false,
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

  function play(variant: ThreeBellTonesAudioVariant = 'large', stereoPan = 0, rate = 1): number | null {
    const h = howl;
    if (!unlocked || !h || muted || volume <= 0.001) return null;
    const id = h.play(variant);
    h.volume(volume, id);
    h.rate(clamp(rate, 0.5, 2.0), id);
    h.stereo(clamp(stereoPan, -0.6, 0.6), id);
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
