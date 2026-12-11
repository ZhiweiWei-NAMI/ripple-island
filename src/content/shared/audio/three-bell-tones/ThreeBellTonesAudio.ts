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
  const n = Math.round(spec.durationSec * fs);
  const out = new Float32Array(n);
  const rnd = makeRng(64703);
  const ratios = spec.synthesisParameters.modalRatios;
  const amplitudes = [.06, .57, .17, .105, .065];
  const notes = Object.entries(spec.sprites) as Array<[ThreeBellTonesAudioVariant, [number, number]]>;
  for (const [note, [offsetMs, durationMs]] of notes) {
    const start = Math.round(offsetMs * fs / 1000), count = Math.round(durationMs * fs / 1000);
    const f = spec.synthesisParameters.pitchesHz[note];
    for (let i = 0; i < count && start + i < out.length; i++) {
      const t = i / fs, noise = (rnd() * 2 - 1) * .065 * envAd(t, .016, .001);
      let tone = 0;
      for (let k = 0; k < ratios.length; k++) {
        tone += (amplitudes[k] ?? .025) * Math.sin(TAU * f * ratios[k] * t) * envAd(t, .20 / (1 + k * .12), .002);
      }
      const fade = clamp((count - 1 - i) / (.022 * fs), 0, 1);
      out[start + i] = Math.tanh((tone + noise) * .97) * fade;
    }
  }
  return { channels: [out], sampleRate: fs, durationSec: spec.durationSec };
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
