import * as T from 'three';
import type {GameState} from '../game/contract.ts';
import {MOON_SLUICE_SOURCE,moonDrain,moonSluiceProgress} from '../game/moon-sluice.ts';
import {DT} from '../game/simulation.ts';
import {Paper,beam,box,type Vec} from './paperGeometry.ts';

/** Visual level only. The tide gate/wade still switch at their original
 * 118/220 physics thresholds. Ease the surface at both crossings, including
 * wrap; original valve drain damps both the basin and its actual float. */
export function moonTideVisualBlend(tick: number) {
  const phase = ((tick % 220) + 220) % 220 + 0.5;
  const fall = phase > 198 ? phase - 220 : phase;
  const t = fall < 22 ? (fall + 22) / 44 : (phase - 96) / 44;
  const x = Math.max(0, Math.min(1, t));
  const ease = x * x * (3 - 2 * x);
  return fall < 22 ? 1 - ease : ease;
}
export const moonTideWetFraction = (tick: number, drain: number) => moonTideVisualBlend(tick) * (1 - drain);
export const moonTideFloatY = (wet: number) => 0.156 + 0.384 * wet;
export const moonTideWaterLift = (wet: number) => 0.075 * wet;

/** Moon Shell (`moon-shell`) 220-tick tidal cycle constants (`campaign.ts` / `moon-wade.ts`). */
export const MOON_TIDE_CYCLE_TICKS = 220;
export const MOON_TIDE_EBB_TICKS = 118;
export const MOON_TIDE_WARNING_SECONDS = 3;
/**
 * Conceptual 11.0s tidal cycle (20 ticks / tide-second: 5.9s ebb + 5.1s high tide = 220 ticks).
 * In the fixed 60 Hz physics clock (`DT = 1/60s`), the 220-tick cycle runs at an exact 3:1
 * compression (3.6667s total, 1.9667s ebb, 1.7000s high tide), mapping the final 3 tide-seconds
 * (`180 / 3 = 60` ticks = `1.000s` real wall-clock) to `phase ∈ [58, 117]` while keeping
 * `phase ∈ [0, 57]` (`58` ticks = `0.9667s`) calm and steady.
 */
export const MOON_TIDE_DESIGN_CYCLE_SECONDS = 11;
export const MOON_TIDE_WARNING_PULSES = 3;

export const TIDE_FLOAT_LOW_Y = 0.156;
export const TIDE_FLOAT_HIGH_Y = 0.540;

export type TideGaugeMode = 'ebb-safe' | 'ebb-warning' | 'high-tide' | 'drained';

export interface TideClockConfig {
  cycleTicks?: number;
  ebbTicks?: number;
  dt?: number;
  warningSeconds?: number;
}

export interface TideGaugeEvaluation {
  mode: TideGaugeMode;
  phase: number;
  cycleTicks: number;
  ebbTicks: number;
  warningTicks: number;
  warningStartPhase: number;
  remainingEbbTicks: number;
  remainingRealSeconds: number;
  remainingTideSeconds: number;
  warningActive: boolean;
  /** 0 when inactive; oscillates across 3 pulses in [0.22, 1.0] when active (steady 1.0 under reduced motion). */
  blinkPulse: number;
  /** Target Y offset for the sliding float marker on the wooden staff (C1-continuous with T-CHK-061). */
  floatY: number;
  wetFraction: number;
  drained: boolean;
  drainProgress: number;
  reducedMotion: boolean;
}

export type ColorSlice = readonly [startFloat: number, endFloat: number];

const WARN_TROUGH_RGB: readonly [number, number, number] = [0.88, 0.36, 0.025];
const WARN_PEAK_RGB: readonly [number, number, number] = [1.48, 0.84, 0.045];
const WARN_STEADY_RGB: readonly [number, number, number] = [1.34, 0.72, 0.038];
const HIGH_TIDE_TOP_RGB: readonly [number, number, number] = [0.76, 0.92, 0.90];
const HIGH_TIDE_SUB_RGB: readonly [number, number, number] = [0.46, 0.63, 0.65];
const DRAINED_LOW_RGB: readonly [number, number, number] = [0.91, 0.82, 0.63];
const DRAINED_UPPER_RGB: readonly [number, number, number] = [0.76, 0.72, 0.60];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function normalizeTidePhase(tick: number, cycleTicks = MOON_TIDE_CYCLE_TICKS): number {
  const period = Math.max(2, Math.floor(cycleTicks));
  const whole = Math.floor(Number.isFinite(tick) ? tick : 0);
  return ((whole % period) + period) % period;
}

/**
 * Resolves the exact ebb-end warning window in simulation ticks:
 * - If physical ebb duration (`ebbTicks * dt`) exceeds `warningSeconds` (e.g., 20Hz 220/118 -> 60,
 *   30Hz 330/177 -> 90, 60Hz 660/354 -> 180), uses direct `Math.round(warningSeconds / dt)`.
 * - If the cycle is compressed so `ebbTicks * dt <= warningSeconds` (live 60Hz `DT = 1/60s` with
 *   `220` total ticks / `118` ebb ticks = `1.9667s`), scales proportionally by the `11.0s` design
 *   tidal period (`220 * 3 / 11 = 60` ticks, leaving `0..57` calm and non-blinking).
 */
export function computeTideWarningTicks(cfg: TideClockConfig = {}): number {
  const cycleTicks = Math.max(4, Math.floor(cfg.cycleTicks ?? MOON_TIDE_CYCLE_TICKS));
  const ebbTicks = Math.max(2, Math.min(cycleTicks - 1, Math.floor(cfg.ebbTicks ?? MOON_TIDE_EBB_TICKS)));
  const dt = cfg.dt && cfg.dt > 0 ? cfg.dt : DT;
  const warningSeconds = cfg.warningSeconds && cfg.warningSeconds > 0 ? cfg.warningSeconds : MOON_TIDE_WARNING_SECONDS;
  const rawPhysicalTicks = Math.max(1, Math.round(warningSeconds / dt));
  const maxSafeWindow = Math.max(1, ebbTicks - 1);
  if (ebbTicks > rawPhysicalTicks) {
    return Math.min(maxSafeWindow, rawPhysicalTicks);
  }
  const scaledTicks = Math.round((warningSeconds / MOON_TIDE_DESIGN_CYCLE_SECONDS) * cycleTicks);
  return Math.max(1, Math.min(maxSafeWindow, scaledTicks));
}

export const MOON_TIDE_WARNING_TICKS = computeTideWarningTicks();
export const MOON_TIDE_WARNING_START_PHASE = MOON_TIDE_EBB_TICKS - MOON_TIDE_WARNING_TICKS;

export interface EvaluateTideGaugeInput extends TideClockConfig {
  tick: number;
  elapsed?: number;
  drained?: boolean;
  drainProgress?: number;
  reducedMotion?: boolean;
}

export function evaluateTideGauge(input: EvaluateTideGaugeInput): TideGaugeEvaluation {
  const cycleTicks = Math.max(4, Math.floor(input.cycleTicks ?? MOON_TIDE_CYCLE_TICKS));
  const ebbTicks = Math.max(2, Math.min(cycleTicks - 1, Math.floor(input.ebbTicks ?? MOON_TIDE_EBB_TICKS)));
  const dt = input.dt && input.dt > 0 ? input.dt : DT;
  const warningTicks = computeTideWarningTicks({
    cycleTicks,
    ebbTicks,
    dt,
    warningSeconds: input.warningSeconds,
  });
  const warningStartPhase = ebbTicks - warningTicks;
  const phase = normalizeTidePhase(input.tick, cycleTicks);
  const reducedMotion = input.reducedMotion ?? prefersReducedMotion();
  const drained = Boolean(input.drained);
  const drainProgress = drained ? clamp01(input.drainProgress ?? 1) : 0;
  const scaledTick = cycleTicks === MOON_TIDE_CYCLE_TICKS ? input.tick : (phase / cycleTicks) * MOON_TIDE_CYCLE_TICKS;
  const wetFraction = moonTideWetFraction(scaledTick, drainProgress);
  const floatY = moonTideFloatY(wetFraction);

  if (drained) {
    return {
      mode: 'drained',
      phase,
      cycleTicks,
      ebbTicks,
      warningTicks,
      warningStartPhase,
      remainingEbbTicks: 0,
      remainingRealSeconds: 0,
      remainingTideSeconds: 0,
      warningActive: false,
      blinkPulse: 0,
      floatY,
      wetFraction,
      drained: true,
      drainProgress,
      reducedMotion,
    };
  }

  const tideSecPerTick =
    ebbTicks * dt > (input.warningSeconds ?? MOON_TIDE_WARNING_SECONDS)
      ? dt
      : MOON_TIDE_DESIGN_CYCLE_SECONDS / cycleTicks;

  if (phase >= ebbTicks) {
    return {
      mode: 'high-tide',
      phase,
      cycleTicks,
      ebbTicks,
      warningTicks,
      warningStartPhase,
      remainingEbbTicks: 0,
      remainingRealSeconds: 0,
      remainingTideSeconds: 0,
      warningActive: false,
      blinkPulse: 0,
      floatY,
      wetFraction,
      drained: false,
      drainProgress: 0,
      reducedMotion,
    };
  }

  const remainingEbbTicks = ebbTicks - phase;
  const remainingRealSeconds = remainingEbbTicks * dt;
  const remainingTideSeconds = remainingEbbTicks * tideSecPerTick;

  if (phase < warningStartPhase) {
    return {
      mode: 'ebb-safe',
      phase,
      cycleTicks,
      ebbTicks,
      warningTicks,
      warningStartPhase,
      remainingEbbTicks,
      remainingRealSeconds,
      remainingTideSeconds,
      warningActive: false,
      blinkPulse: 0,
      floatY,
      wetFraction,
      drained: false,
      drainProgress: 0,
      reducedMotion,
    };
  }

  const offset = phase - warningStartPhase;
  let blinkPulse = 1;
  if (!reducedMotion) {
    const pulsePeriod = Math.max(2, warningTicks / MOON_TIDE_WARNING_PULSES);
    const local = ((offset % pulsePeriod) + 0.5) / pulsePeriod;
    const wave = 0.5 - 0.5 * Math.cos(2 * Math.PI * local);
    blinkPulse = 0.22 + 0.78 * Math.pow(wave, 0.85);
  }

  return {
    mode: 'ebb-warning',
    phase,
    cycleTicks,
    ebbTicks,
    warningTicks,
    warningStartPhase,
    remainingEbbTicks,
    remainingRealSeconds,
    remainingTideSeconds,
    warningActive: true,
    blinkPulse,
    floatY,
    wetFraction,
    drained: false,
    drainProgress: 0,
    reducedMotion,
  };
}

export function evaluateTideGaugeForState(
  state: Pick<GameState, 'tick' | 'elapsed' | 'journey' | 'events' | 'epoch'>,
  reducedMotion?: boolean,
  cfg?: TideClockConfig,
): TideGaugeEvaluation {
  const drained = Boolean(state.journey?.flags.includes(MOON_SLUICE_SOURCE));
  const drainProgress = drained ? moonDrain(moonSluiceProgress(state)) : 0;
  return evaluateTideGauge({
    ...cfg,
    tick: state.tick,
    elapsed: state.elapsed,
    drained,
    drainProgress,
    reducedMotion,
  });
}

function writeSliceTint(
  out: Float32Array,
  base: Float32Array,
  slice: ColorSlice,
  target: readonly [number, number, number],
  mix: number,
) {
  const t = clamp01(mix);
  const inv = 1 - t;
  for (let i = slice[0]; i < slice[1]; i += 3) {
    out[i] = base[i] * inv + target[0] * t;
    out[i + 1] = base[i + 1] * inv + target[1] * t;
    out[i + 2] = base[i + 2] * inv + target[2] * t;
  }
}

function copySliceBase(out: Float32Array, base: Float32Array, slice: ColorSlice) {
  for (let i = slice[0]; i < slice[1]; i++) out[i] = base[i];
}

function warningTargetRgb(ev: TideGaugeEvaluation): readonly [number, number, number] {
  if (ev.reducedMotion) return WARN_STEADY_RGB;
  const u = clamp01((ev.blinkPulse - 0.22) / 0.78);
  return [
    WARN_TROUGH_RGB[0] + (WARN_PEAK_RGB[0] - WARN_TROUGH_RGB[0]) * u,
    WARN_TROUGH_RGB[1] + (WARN_PEAK_RGB[1] - WARN_TROUGH_RGB[1]) * u,
    WARN_TROUGH_RGB[2] + (WARN_PEAK_RGB[2] - WARN_TROUGH_RGB[2]) * u,
  ];
}

/**
 * Reusable vertex-color updater for tide-level collar bands (used on `MoonTideBridge` gateposts).
 * Preserves single-draw-call merged geometry and skips GPU buffer uploads when state is unchanged.
 */
export function createTideBandPainter(geometry: T.BufferGeometry, slices: readonly ColorSlice[]) {
  const attr = geometry.getAttribute('color') as T.BufferAttribute;
  const arr = attr.array as Float32Array;
  const base = new Float32Array(arr);
  let lastSig = '';
  return function paint(
    state: Pick<GameState, 'tick' | 'elapsed' | 'journey' | 'events' | 'epoch'>,
    reducedMotion?: boolean,
    cfg?: TideClockConfig,
  ): TideGaugeEvaluation {
    const ev = evaluateTideGaugeForState(state, reducedMotion, cfg);
    const sig =
      ev.mode === 'ebb-warning'
        ? `w:${ev.reducedMotion ? 'r' : ev.blinkPulse.toFixed(4)}`
        : ev.mode === 'drained'
          ? `d:${ev.drainProgress.toFixed(3)}`
          : ev.mode;
    if (sig === lastSig) return ev;
    lastSig = sig;
    if (ev.mode === 'ebb-warning') {
      const rgb = warningTargetRgb(ev);
      const mix = ev.reducedMotion ? 0.92 : 0.74 + 0.26 * clamp01((ev.blinkPulse - 0.22) / 0.78);
      for (const s of slices) writeSliceTint(arr, base, s, rgb, mix);
    } else if (ev.mode === 'high-tide') {
      for (const s of slices) writeSliceTint(arr, base, s, HIGH_TIDE_TOP_RGB, 0.52);
    } else if (ev.mode === 'drained') {
      for (const s of slices) writeSliceTint(arr, base, s, DRAINED_UPPER_RGB, 0.35 * ev.drainProgress);
    } else {
      for (const s of slices) copySliceBase(arr, base, s);
    }
    attr.needsUpdate = true;
    return ev;
  };
}

/** Tide staff fixed to the valve's pool, not to the player/HUD. Each group consumes one draw. */
export function tideGauge() {
  const stave = new Paper();
  const float = new Paper();
  const x = 0.72;
  const z = 0.63;

  for (const [y, h, c] of [
    [0, 0.075, '#7a7665'],
    [0.075, 0.64, '#786e58'],
    [0.715, 0.075, '#96896a'],
  ] as const) {
    box(stave, x, y, z, y === 0 ? 0.16 : 0.082, h, y === 0 ? 0.13 : 0.083, c, c);
  }
  const postFloatCount = stave.c.length;

  const tickSlices: ColorSlice[] = [];
  for (const [y, l, c] of [
    [0.174, 0.21, '#e4cc9a'],
    [0.346, 0.125, '#b7b599'],
    [0.548, 0.21, '#e5d4aa'],
  ] as const) {
    const start = stave.c.length;
    box(stave, x, y, z + 0.047, l, 0.033, 0.021, c, c);
    tickSlices.push([start, stave.c.length]);
  }

  // A two-tone *float*, not a label or a HUD glow. Its dark lower face remains distinct on bright sand.
  const face: Vec[] = [
    [-0.198, 0.039, 0.072],
    [-0.148, 0.103, 0.072],
    [0.123, 0.103, 0.072],
    [0.204, 0.052, 0.072],
    [0.112, -0.031, 0.072],
    [-0.13, -0.022, 0.072],
  ];
  const back = face.map(([a, b, c]): Vec => [a, b, c - 0.115]);
  const floatUpperSlices: ColorSlice[] = [];
  for (let i = 0; i < face.length; i++) {
    const j = (i + 1) % 6;
    const start = float.c.length;
    float.quad(back[i], back[j], face[j], face[i], i < 3 ? '#dae1c6' : '#375962');
    if (i < 3) floatUpperSlices.push([start, float.c.length]);
  }
  const frontUpperStart = float.c.length;
  float.tri(face[0], face[1], face[2], '#d5dfbd');
  float.tri(face[0], face[2], face[3], '#c4d6b4');
  floatUpperSlices.push([frontUpperStart, float.c.length]);
  float.tri(face[0], face[3], face[4], '#52777b');
  float.tri(face[0], face[4], face[5], '#4c6b6e');
  const topBarStart = float.c.length;
  beam(float, [-0.128, 0.111, 0.01], [0.13, 0.111, 0.01], 0.014, 0.014, '#e5dab1', '#b6b293', 4);
  const topBarSlice: ColorSlice = [topBarStart, float.c.length];

  const staveGeom = stave.geom();
  const floatGeom = float.geom();
  const staveAttr = staveGeom.getAttribute('color') as T.BufferAttribute;
  const floatAttr = floatGeom.getAttribute('color') as T.BufferAttribute;
  const staveArr = staveAttr.array as Float32Array;
  const floatArr = floatAttr.array as Float32Array;
  const baseStave = new Float32Array(staveArr);
  const baseFloat = new Float32Array(floatArr);
  let lastColorSig = 'ebb-safe';

  function applyEvaluation(ev: TideGaugeEvaluation, floatMesh?: T.Object3D | null): TideGaugeEvaluation {
    if (floatMesh) {
      floatMesh.position.y = ev.floatY;
    }
    const sig =
      ev.mode === 'ebb-warning'
        ? `w:${ev.reducedMotion ? 'r' : ev.blinkPulse.toFixed(4)}`
        : ev.mode === 'drained'
          ? `d:${ev.drainProgress.toFixed(3)}`
          : ev.mode;
    if (sig === lastColorSig) return ev;
    lastColorSig = sig;

    if (ev.mode === 'ebb-warning') {
      const rgb = warningTargetRgb(ev);
      const barMix = ev.reducedMotion ? 0.94 : 0.76 + 0.24 * clamp01((ev.blinkPulse - 0.22) / 0.78);
      const crestMix = ev.reducedMotion ? 0.84 : 0.58 + 0.36 * clamp01((ev.blinkPulse - 0.22) / 0.78);
      for (const slice of tickSlices) writeSliceTint(staveArr, baseStave, slice, rgb, barMix);
      writeSliceTint(floatArr, baseFloat, topBarSlice, rgb, barMix);
      for (const slice of floatUpperSlices) writeSliceTint(floatArr, baseFloat, slice, rgb, crestMix);
    } else if (ev.mode === 'high-tide') {
      writeSliceTint(staveArr, baseStave, tickSlices[0], HIGH_TIDE_SUB_RGB, 0.58);
      writeSliceTint(staveArr, baseStave, tickSlices[1], HIGH_TIDE_SUB_RGB, 0.44);
      writeSliceTint(staveArr, baseStave, tickSlices[2], HIGH_TIDE_TOP_RGB, 0.65);
      writeSliceTint(floatArr, baseFloat, topBarSlice, HIGH_TIDE_TOP_RGB, 0.45);
      for (const slice of floatUpperSlices) copySliceBase(floatArr, baseFloat, slice);
    } else if (ev.mode === 'drained') {
      writeSliceTint(staveArr, baseStave, tickSlices[0], DRAINED_LOW_RGB, 0.42 * ev.drainProgress);
      copySliceBase(staveArr, baseStave, tickSlices[1]);
      writeSliceTint(staveArr, baseStave, tickSlices[2], DRAINED_UPPER_RGB, 0.38 * ev.drainProgress);
      copySliceBase(floatArr, baseFloat, topBarSlice);
      for (const slice of floatUpperSlices) copySliceBase(floatArr, baseFloat, slice);
    } else {
      for (const slice of tickSlices) copySliceBase(staveArr, baseStave, slice);
      copySliceBase(floatArr, baseFloat, topBarSlice);
      for (const slice of floatUpperSlices) copySliceBase(floatArr, baseFloat, slice);
    }

    staveAttr.needsUpdate = true;
    floatAttr.needsUpdate = true;
    return ev;
  }

  function present(
    state: Pick<GameState, 'tick' | 'elapsed' | 'journey' | 'events' | 'epoch'>,
    floatMesh?: T.Object3D | null,
    reducedMotion?: boolean,
    cfg?: TideClockConfig,
  ): TideGaugeEvaluation {
    const ev = evaluateTideGaugeForState(state, reducedMotion, cfg);
    return applyEvaluation(ev, floatMesh);
  }

  return {
    stave: staveGeom,
    float: floatGeom,
    x,
    z,
    postFloatCount,
    tickSlices: tickSlices as readonly ColorSlice[],
    topBarSlice,
    floatUpperSlices: floatUpperSlices as readonly ColorSlice[],
    present,
    applyEvaluation,
  };
}
