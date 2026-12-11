/**
 * Lightweight UI audio throttle & combat-priority ducking gate (T-UIF-004).
 *
 * Guarantees:
 * - Rapid clicks / tab switches on the same UI voice are debounced within
 *   UI_AUDIO_MIN_INTERVAL_MS (>= 35ms) so rapid gestures never spawn WebAudio node storms.
 * - Cross-kind bursts are capped within UI_AUDIO_BURST_WINDOW_MS.
 * - Primary combat SFX (hit/parry/block/interrupt/heavy/hurt/shell/slam/dodge/reflect)
 *   are never throttled or preempted by UI audio; instead, UI voices gently duck during
 *   the active combat priority window.
 * - Zero state mutation when callers check muted / missing-WebAudio guards first.
 */

export const UI_AUDIO_MIN_INTERVAL_MS = 40;
export const UI_AUDIO_BURST_WINDOW_MS = 200;
export const UI_AUDIO_MAX_BURST = 6;
export const COMBAT_PRIORITY_WINDOW_MS = 120;
export const COMBAT_DUCK_GAIN_SCALE = 0.65;

export const COMBAT_PRIMARY_VOICES = new Set<string>([
  'hit',
  'parry',
  'block',
  'interrupt',
  'heavy',
  'hurt',
  'shell',
  'slam',
  'dodge',
  'heavy-ready',
  'reflect',
]);

export function isCombatPrimaryVoice(kind: string): boolean {
  return COMBAT_PRIMARY_VOICES.has(kind);
}

export type UiAudioThrottleOptions = Readonly<{
  minIntervalMs?: number;
  burstWindowMs?: number;
  maxBurst?: number;
  combatWindowMs?: number;
  combatDuckScale?: number;
  now?: () => number;
}>;

export type UiAudioGateResult = Readonly<{
  allowed: boolean;
  gain: number;
  ducked: boolean;
  reason?: 'kind-throttle' | 'burst-cap';
}>;

export type UiAudioThrottleSnapshot = Readonly<{
  minIntervalMs: number;
  burstWindowMs: number;
  maxBurst: number;
  combatWindowMs: number;
  accepted: number;
  dropped: number;
  ducked: number;
  combatActive: boolean;
}>;

const defaultNow = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();

export function createUiAudioThrottle(options: UiAudioThrottleOptions = {}) {
  const minIntervalMs = Math.max(35, options.minIntervalMs ?? UI_AUDIO_MIN_INTERVAL_MS);
  const burstWindowMs = Math.max(minIntervalMs, options.burstWindowMs ?? UI_AUDIO_BURST_WINDOW_MS);
  const maxBurst = Math.max(1, Math.floor(options.maxBurst ?? UI_AUDIO_MAX_BURST));
  const combatWindowMs = Math.max(0, options.combatWindowMs ?? COMBAT_PRIORITY_WINDOW_MS);
  const combatDuckScale = Math.max(0.1, Math.min(1, options.combatDuckScale ?? COMBAT_DUCK_GAIN_SCALE));
  const now = options.now ?? defaultNow;

  const lastByKind = new Map<string, number>();
  const recentStarts: number[] = [];
  let lastCombatAt = -Infinity;
  let accepted = 0;
  let dropped = 0;
  let duckedCount = 0;

  function pruneBurst(t: number): void {
    const cutoff = t - burstWindowMs;
    while (recentStarts.length > 0 && recentStarts[0] <= cutoff) {
      recentStarts.shift();
    }
  }

  function noteCombat(kind: string, nowMs?: number): void {
    if (!isCombatPrimaryVoice(kind)) return;
    const t = nowMs ?? now();
    if (t >= lastCombatAt) lastCombatAt = t;
  }

  function acquire(kind: string, baseGain: number, nowMs?: number): UiAudioGateResult {
    const t = nowMs ?? now();
    const prev = lastByKind.get(kind);
    if (prev !== undefined && t - prev < minIntervalMs) {
      dropped++;
      return { allowed: false, gain: 0, ducked: false, reason: 'kind-throttle' };
    }
    pruneBurst(t);
    if (recentStarts.length >= maxBurst) {
      dropped++;
      return { allowed: false, gain: 0, ducked: false, reason: 'burst-cap' };
    }
    lastByKind.set(kind, t);
    recentStarts.push(t);
    const combatActive = lastCombatAt > -Infinity && t - lastCombatAt <= combatWindowMs;
    const gain = Math.max(0, Math.min(1, combatActive ? baseGain * combatDuckScale : baseGain));
    accepted++;
    if (combatActive) duckedCount++;
    return { allowed: true, gain, ducked: combatActive };
  }

  function reset(): void {
    lastByKind.clear();
    recentStarts.length = 0;
    lastCombatAt = -Infinity;
    accepted = 0;
    dropped = 0;
    duckedCount = 0;
  }

  function inspect(nowMs?: number): UiAudioThrottleSnapshot {
    const t = nowMs ?? now();
    const combatActive = lastCombatAt > -Infinity && t - lastCombatAt <= combatWindowMs;
    return {
      minIntervalMs,
      burstWindowMs,
      maxBurst,
      combatWindowMs,
      accepted,
      dropped,
      ducked: duckedCount,
      combatActive,
    };
  }

  return { noteCombat, acquire, reset, inspect };
}

export type UiAudioThrottle = ReturnType<typeof createUiAudioThrottle>;
