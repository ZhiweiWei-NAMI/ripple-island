/**
 * Lightweight combat multi-hit limiter & WebAudio master bus DynamicsCompressor
 * guard (T-CHK-024): prevents clipping/popping when 3–6 enemies are struck in
 * the same frame or short burst window (<= 40ms) while keeping single-target
 * hits crisp and full-volume.
 */

export const COMBAT_HIT_VOICES: ReadonlySet<string> = new Set([
  'hit',
  'heavy',
  'shell',
  'interrupt',
  'hurt',
  'slam',
  'parry',
  'block',
  'ember',
  'wick',
  'breeze',
  'pearl',
]);

export const HIT_LIMITER_CONFIG = {
  /** Short burst window in milliseconds (<= 40ms catches same-frame & 2–3 tick multi-hits). */
  windowMs: 40,
  /** Short burst window in 60Hz simulation ticks (~50ms across 3 ticks). */
  windowTicks: 3,
  /** Maximum concurrent combat hit voices allowed within one short burst window. */
  maxConcurrent: 3,
  /** Progressive gain scale for 1st, 2nd, 3rd hit inside the burst window. */
  gainCurve: [1.0, 0.65, 0.45] as readonly number[],
  /** Master bus DynamicsCompressorNode soft-limiter parameters. */
  compressor: {
    threshold: -6,
    knee: 12,
    ratio: 8,
    attack: 0.002,
    release: 0.09,
  },
} as const;

export type HitAdmission = {
  allowed: boolean;
  gainScale: number;
  activeInWindow: number;
};

type HitStamp = { tick: number; timeMs: number; voice: string };

export function isCombatHitVoice(kind: string): boolean {
  return COMBAT_HIT_VOICES.has(kind);
}

/**
 * Tracks combat impact SFX within a sliding short window (40ms / 3 ticks) and
 * returns a deterministic gain scale (1.0 -> 0.65 -> 0.45) or throttles excess
 * hits beyond maxConcurrent. Non-combat voices always pass with scale 1.0.
 */
export function createCombatHitLimiter(now: () => number = () => Date.now()) {
  const recent: HitStamp[] = [];
  let admitted = 0;
  let throttled = 0;

  function prune(tick: number, timeMs: number) {
    // Handle scene/epoch tick resets cleanly (tick jumped backwards)
    if (recent.length && tick < recent[recent.length - 1].tick) {
      recent.length = 0;
      return;
    }
    while (recent.length > 0) {
      const head = recent[0];
      const tickExpired = tick - head.tick >= HIT_LIMITER_CONFIG.windowTicks;
      const timeExpired = timeMs - head.timeMs > HIT_LIMITER_CONFIG.windowMs;
      if (tickExpired && timeExpired) {
        recent.shift();
      } else if (tick - head.tick >= HIT_LIMITER_CONFIG.windowTicks * 2) {
        // Pure simulation tests may advance ticks faster than wall clock
        recent.shift();
      } else {
        break;
      }
    }
  }

  function admit(voice: string, tick: number, timeMs = now()): HitAdmission {
    if (!isCombatHitVoice(voice)) {
      return { allowed: true, gainScale: 1, activeInWindow: recent.length };
    }
    prune(tick, timeMs);
    const count = recent.length;
    if (count >= HIT_LIMITER_CONFIG.maxConcurrent) {
      throttled++;
      return { allowed: false, gainScale: 0, activeInWindow: count };
    }
    const gainScale = HIT_LIMITER_CONFIG.gainCurve[count] ?? HIT_LIMITER_CONFIG.gainCurve[HIT_LIMITER_CONFIG.gainCurve.length - 1];
    recent.push({ tick, timeMs, voice });
    admitted++;
    return { allowed: true, gainScale, activeInWindow: recent.length };
  }

  function reset() {
    recent.length = 0;
  }

  function inspect() {
    return {
      activeInWindow: recent.length,
      admitted,
      throttled,
      maxConcurrent: HIT_LIMITER_CONFIG.maxConcurrent,
      windowMs: HIT_LIMITER_CONFIG.windowMs,
    };
  }

  return { admit, reset, inspect };
}

type BusLimiterHandle = {
  compressor: DynamicsCompressorNode;
  detach: () => void;
};

const attachedGains = new WeakMap<AudioNode, BusLimiterHandle>();

/**
 * Inserts a lightweight WebAudio DynamicsCompressorNode in series between
 * `masterGain` and `ctx.destination` (once per masterGain). Safely no-ops on
 * minimal/non-WebAudio shims that lack `createDynamicsCompressor` or `disconnect`.
 */
export function ensureMasterBusLimiter(
  ctx: AudioContext | null | undefined,
  masterGain: GainNode | null | undefined,
): BusLimiterHandle | null {
  if (!ctx || !masterGain) return null;
  const existing = attachedGains.get(masterGain);
  if (existing) return existing;
  if (
    typeof ctx.createDynamicsCompressor !== 'function' ||
    typeof masterGain.connect !== 'function' ||
    typeof masterGain.disconnect !== 'function' ||
    !ctx.destination
  ) {
    return null;
  }
  try {
    const comp = ctx.createDynamicsCompressor();
    const cfg = HIT_LIMITER_CONFIG.compressor;
    const setParam = (p: AudioParam | undefined, val: number) => {
      if (!p) return;
      if (typeof p.setValueAtTime === 'function' && typeof ctx.currentTime === 'number') {
        p.setValueAtTime(val, ctx.currentTime);
      } else {
        p.value = val;
      }
    };
    setParam(comp.threshold, cfg.threshold);
    setParam(comp.knee, cfg.knee);
    setParam(comp.ratio, cfg.ratio);
    setParam(comp.attack, cfg.attack);
    setParam(comp.release, cfg.release);

    masterGain.disconnect();
    masterGain.connect(comp);
    comp.connect(ctx.destination);

    let detached = false;
    const handle: BusLimiterHandle = {
      compressor: comp,
      detach: () => {
        if (detached) return;
        detached = true;
        attachedGains.delete(masterGain);
        try {
          masterGain.disconnect(comp);
        } catch {
          /* ignore if already disconnected */
        }
        try {
          comp.disconnect();
        } catch {
          /* ignore if already disconnected */
        }
        try {
          if (ctx.state !== 'closed') masterGain.connect(ctx.destination);
        } catch {
          /* ignore on closed context */
        }
      },
    };
    attachedGains.set(masterGain, handle);
    return handle;
  } catch {
    return null;
  }
}

/**
 * Analytical static gain-reduction curve of the configured soft-knee
 * DynamicsCompressorNode (threshold -6 dBFS, knee 12 dB, ratio 8:1), useful
 * for deterministic headless peak verification.
 */
export function compressLinearPeak(linearPeak: number): number {
  const x = Math.abs(linearPeak);
  if (x <= 1e-6) return 0;
  const db = 20 * Math.log10(x);
  const { threshold: T, knee: W, ratio: R } = HIT_LIMITER_CONFIG.compressor;
  let outDb: number;
  if (2 * (db - T) < -W) {
    outDb = db;
  } else if (2 * Math.abs(db - T) <= W) {
    const over = db - T + W / 2;
    outDb = db + ((1 / R - 1) * over * over) / (2 * W);
  } else {
    outDb = T + (db - T) / R;
  }
  return Math.pow(10, outDb / 20);
}
