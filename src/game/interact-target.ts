/**
 * Single-target interaction selector, 3D overhead label resolver, and
 * single-event dispatch guard (T-EDG-006).
 *
 * Coordinate convention (matches src/game/contract.ts):
 *   XZ floor, +Y up, world yaw = atan2(dx, dz), so forward unit vector = (sin(yaw), cos(yaw)).
 */

export interface InteractActor {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface InteractCandidate {
  readonly id: string;
  readonly label: string;
  readonly detail?: string;
  readonly x: number;
  readonly z: number;
  readonly y?: number;
  readonly reach: number;
}

export interface ScoredInteractTarget<T extends InteractCandidate = InteractCandidate> {
  readonly target: T;
  readonly distance: number;
  readonly normalizedDistance: number;
  readonly facingAngleRad: number;
  readonly facingDot: number;
  readonly score: number;
}

export interface InteractSelectionOptions {
  /** Weight of facing alignment in [0, 1]. Default 0.62. */
  readonly facingWeight?: number;
  /** Weight of proximity (1 - distance / reach) in [0, 1]. Default 0.38. */
  readonly distanceWeight?: number;
  /** Small stickiness bonus for previousId to prevent bisector flicker. Default 0.03. */
  readonly hysteresisBonus?: number;
  /** Previously highlighted target id for smooth switching. */
  readonly previousId?: string | null;
}

export interface InteractOverheadLabel {
  readonly id: string;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface SingleInteractDispatchResult {
  readonly dispatched: boolean;
  readonly targetId: string | null;
  readonly label: string | null;
  readonly reason?: 'no-target' | 'already-dispatched' | 'missing-handler';
}

export const DEFAULT_FACING_WEIGHT = 0.62;
export const DEFAULT_DISTANCE_WEIGHT = 0.38;
export const DEFAULT_HYSTERESIS_BONUS = 0.03;
export const DEFAULT_OVERHEAD_Y = 0.12;

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, v));

function finite(n: number): boolean {
  return typeof n === 'number' && Number.isFinite(n);
}

/**
 * Scores a single interactable candidate by facing angle + normalized distance.
 * Returns null if the candidate is outside its effective reach radius or invalid.
 */
export function scoreInteractCandidate<T extends InteractCandidate>(
  actor: InteractActor,
  candidate: T,
  options: InteractSelectionOptions = {},
): ScoredInteractTarget<T> | null {
  if (
    !finite(actor.x) ||
    !finite(actor.z) ||
    !finite(actor.yaw) ||
    !finite(candidate.x) ||
    !finite(candidate.z) ||
    !finite(candidate.reach) ||
    candidate.reach <= 0
  ) {
    return null;
  }

  const dx = candidate.x - actor.x;
  const dz = candidate.z - actor.z;
  const distance = Math.hypot(dx, dz);
  if (distance > candidate.reach) return null;

  const normalizedDistance = clamp(distance / candidate.reach, 0, 1);
  const distanceScore = 1 - normalizedDistance;

  let facingDot = 1;
  let facingAngleRad = 0;
  if (distance > 1e-4) {
    const fx = Math.sin(actor.yaw);
    const fz = Math.cos(actor.yaw);
    facingDot = clamp((dx * fx + dz * fz) / distance, -1, 1);
    facingAngleRad = Math.acos(facingDot);
  }
  const facingScore = (facingDot + 1) * 0.5;

  const facingWeight = options.facingWeight ?? DEFAULT_FACING_WEIGHT;
  const distanceWeight = options.distanceWeight ?? DEFAULT_DISTANCE_WEIGHT;
  const hysteresis =
    options.previousId && options.previousId === candidate.id
      ? (options.hysteresisBonus ?? DEFAULT_HYSTERESIS_BONUS)
      : 0;

  const score = facingWeight * facingScore + distanceWeight * distanceScore + hysteresis;
  return {
    target: candidate,
    distance,
    normalizedDistance,
    facingAngleRad,
    facingDot,
    score,
  };
}

/**
 * Strictly selects at most ONE highlighted interactable target by combining
 * facing angle and distance. Returns null when no candidate is within radius.
 */
export function selectInteractTarget<T extends InteractCandidate>(
  actor: InteractActor,
  candidates: readonly T[],
  options: InteractSelectionOptions = {},
): ScoredInteractTarget<T> | null {
  let best: ScoredInteractTarget<T> | null = null;
  for (const candidate of candidates) {
    const scored = scoreInteractCandidate(actor, candidate, options);
    if (!scored) continue;
    if (!best) {
      best = scored;
      continue;
    }
    const diff = scored.score - best.score;
    if (
      diff > 1e-9 ||
      (Math.abs(diff) <= 1e-9 &&
        (scored.normalizedDistance < best.normalizedDistance - 1e-9 ||
          (Math.abs(scored.normalizedDistance - best.normalizedDistance) <= 1e-9 &&
            (scored.facingAngleRad < best.facingAngleRad - 1e-9 ||
              (Math.abs(scored.facingAngleRad - best.facingAngleRad) <= 1e-9 &&
                scored.target.id < best.target.id)))))
    ) {
      best = scored;
    }
  }
  return best;
}

/**
 * Resolves the single 3D overhead target label for the currently highlighted
 * target. Returns null when there is no active target or labels are disallowed,
 * preventing any residual overhead label.
 */
export function resolveOverheadInteractLabel(
  selected: Readonly<{ id: string; label?: string; x: number; y?: number; z: number }> | null | undefined,
  allowed = true,
): InteractOverheadLabel | null {
  if (!allowed || !selected) return null;
  const label = (selected.label ?? '').trim();
  if (!label || !finite(selected.x) || !finite(selected.z)) return null;
  return {
    id: selected.id,
    label,
    x: selected.x,
    y: finite(selected.y ?? NaN) ? (selected.y as number) : DEFAULT_OVERHEAD_Y,
    z: selected.z,
  };
}

/**
 * Guards a single interact key press so it dispatches strictly ONE event
 * for the unique highlighted target and never triggers two events on the
 * same press/tick or via reentrant callbacks.
 */
export function createSingleInteractDispatcher() {
  let lastEpoch = -1;
  let lastTick = -1;
  let inFlight = false;

  function dispatch<T extends Readonly<{ id: string; label: string }>>(
    epoch: number,
    tick: number,
    selected: T | null | undefined,
    handlers: Readonly<Record<string, ((target: T) => void) | undefined>>,
  ): SingleInteractDispatchResult {
    if (!selected) {
      return { dispatched: false, targetId: null, label: null, reason: 'no-target' };
    }
    if (inFlight || (epoch === lastEpoch && tick === lastTick)) {
      return { dispatched: false, targetId: null, label: null, reason: 'already-dispatched' };
    }
    const handler = handlers[selected.id];
    if (typeof handler !== 'function') {
      return { dispatched: false, targetId: null, label: null, reason: 'missing-handler' };
    }
    inFlight = true;
    lastEpoch = epoch;
    lastTick = tick;
    try {
      handler(selected);
    } finally {
      inFlight = false;
    }
    return { dispatched: true, targetId: selected.id, label: selected.label };
  }

  function reset(): void {
    lastEpoch = -1;
    lastTick = -1;
    inFlight = false;
  }

  return { dispatch, reset };
}
