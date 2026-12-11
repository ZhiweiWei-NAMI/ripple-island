import type { OrthographicCamera } from "three";
import { isTideParry } from "../fx/tide-ink.ts";
import { RULE, type Feedback, type GameState } from "../game/contract.ts";
import { clamp } from "../game/physics.ts";
import { isMorningStory } from "../game/story-surfaces.ts";

/** Fixed 60 Hz duration: 12 ticks = 0.20s (strictly <= 0.22s anti-nausea cap). */
export const MOSS_STOMP_SHAKE_TICKS = 12;
export const MOSS_STOMP_SHAKE_MAX_SECONDS = MOSS_STOMP_SHAKE_TICKS / 60;

/** Desktop vertical 3D peak displacement in meters (strictly <= 0.08m–0.12m). */
export const MOSS_STOMP_PEAK_METERS = 0.068;

export interface ViewportSize {
  readonly width: number;
  readonly height: number;
}

export interface MossStompShakeOptions {
  readonly reducedMotion?: boolean;
  readonly coarsePointer?: boolean;
}

export interface MossStompCameraOffset {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly envelope: number;
  readonly scale: number;
  readonly age: number;
  readonly active: boolean;
}

const ZERO_OFFSET: MossStompCameraOffset = Object.freeze({
  x: 0,
  y: 0,
  z: 0,
  envelope: 0,
  scale: 0,
  age: -1,
  active: false,
});

/**
 * Proportionally attenuates 3D camera micro-shake on narrow, short, or coarse-pointer
 * mobile viewports so phone play stays crisp and free of vestibular motion sickness.
 */
export function mossStompViewportScale(
  size: ViewportSize,
  coarsePointer = false,
): number {
  const w = Math.max(1, size.width);
  const h = Math.max(1, size.height);
  const shortSide = Math.min(w, h);
  const shortScale = clamp(shortSide / 720, 0.52, 1);
  const widthScale = clamp(w / 960, 0.55, 1);
  const pointerCap = coarsePointer ? 0.72 : 1;
  return Math.min(shortScale, widthScale, pointerCap);
}

/**
 * Monotonically decaying exponential-quadratic envelope in [0, 1] over [0, 12) ticks,
 * reaching exact 0 at age >= 12 ticks (0.20s).
 */
export function mossStompEnvelope(ageTicks: number): number {
  if (
    !Number.isFinite(ageTicks) ||
    ageTicks < 0 ||
    ageTicks >= MOSS_STOMP_SHAKE_TICKS
  ) {
    return 0;
  }
  const u = ageTicks / MOSS_STOMP_SHAKE_TICKS;
  const tail = 1 - u;
  return Math.exp(-2.4 * u) * tail * tail;
}

function isMossKingSlamReceipt(e: Feedback): boolean {
  return (
    e.kind === "slam" &&
    e.source === "boss" &&
    (!e.sourceId || e.sourceId === "moss-king")
  );
}

/**
 * Pure frame-ephemeral 3D vertical camera offset for Morning Moss King jump-slam touchdown.
 * Never mutates simulation state, camera chase targets, camera rotation, or DOM/HUD layers.
 */
export function mossStompCameraOffset(
  s: GameState,
  size: ViewportSize,
  opts?: MossStompShakeOptions,
): MossStompCameraOffset {
  if (
    opts?.reducedMotion ||
    !s.playing ||
    s.paused ||
    s.defeated ||
    !isMorningStory(s)
  ) {
    return ZERO_OFFSET;
  }
  const b = s.boss;
  if (!b || b.hp <= 0 || b.phase === "dead") {
    return ZERO_OFFSET;
  }
  // Never shake prematurely during windup crouch or airborne leap before grounded touchdown.
  if (
    b.phase === "windup" ||
    !b.grounded ||
    b.y >= 0.07 ||
    (b.phase === "active" && b.phaseT < RULE.slamImpact)
  ) {
    return ZERO_OFFSET;
  }
  if (!s.events.length) return ZERO_OFFSET;

  const minPhaseFloor =
    b.phase === "active" || b.phase === "recover"
      ? s.tick - (b.phaseT + (b.phase === "recover" ? RULE.slamActive : 0))
      : s.tick - MOSS_STOMP_SHAKE_TICKS;

  for (let i = s.events.length - 1; i >= 0; i--) {
    const e = s.events[i];
    const age = s.tick - e.tick;
    if (age >= MOSS_STOMP_SHAKE_TICKS) break;
    if (age < 0 || e.epoch !== s.epoch) continue;
    if (isTideParry(e)) return ZERO_OFFSET;
    if (!isMossKingSlamReceipt(e) || e.tick < minPhaseFloor) continue;

    const scale = mossStompViewportScale(size, !!opts?.coarsePointer);
    const envelope = MOSS_STOMP_PEAK_METERS * scale * mossStompEnvelope(age);
    if (envelope <= 0) return ZERO_OFFSET;
    const u = age / MOSS_STOMP_SHAKE_TICKS;
    const y = envelope * Math.cos(1.35 * Math.PI * u);
    return {
      x: 0,
      y,
      z: 0,
      envelope,
      scale,
      age,
      active: Math.abs(y) > 0,
    };
  }
  return ZERO_OFFSET;
}

/**
 * Applies restrained vertical-only 3D camera micro-shake after HUD/world-label projection
 * so only the 3D WebGL scene receives the landing thud while all UI and touch hit targets
 * stay at 0px shake offset.
 */
export function shiftMossStompCamera(
  cam: OrthographicCamera,
  s: GameState,
  size: ViewportSize,
  opts?: MossStompShakeOptions,
): number {
  const off = mossStompCameraOffset(s, size, opts);
  cam.userData.mossStompShakeY = off.y;
  if (off.y !== 0) {
    cam.position.y += off.y;
    cam.updateMatrixWorld();
  }
  return off.y;
}
