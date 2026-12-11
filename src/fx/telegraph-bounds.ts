/**
 * T-CHK-015: Single-source ornament containment specification for all active in-game
 * enemy/Boss ground charge-telegraph shaders (FieldFX floorGauge, roll-paper, bell-paper).
 * Every outer stroke, ink rim, tick/tooth, curl, and anti-aliased fade must stay strictly
 * inside the real damage boundary (signed distance d <= 0 -> visualOuterRadius <= realDamageRadius).
 */

export interface TelegraphOrnamentSpec {
  readonly id: string;
  /** Shader strictly discards fragments at or outside the real damage boundary (d >= 0). */
  readonly hardClipAtBoundary: true;
  /** Maximum pulse scale factor applied to the outer telegraph boundary (must be <= 1). */
  readonly maxPulseScale: number;
  /**
   * Outermost signed offset of any border/ink/ornament stroke relative to the real
   * damage boundary (negative means strictly inside; 0 means flush with boundary).
   */
  readonly outerMostStrokeOffset: number;
  /** Innermost extent of the outer border band (ensures the ring reads clearly without shrinking). */
  readonly outerBorderInnerOffset: number;
}

export const FLOOR_GAUGE_ORNAMENT_SPEC: TelegraphOrnamentSpec = {
  id: 'floor-gauge',
  hardClipAtBoundary: true,
  maxPulseScale: 1.0,
  // edge: abs(d + 0.027) <= 0.022 -> d <= -0.005; under: abs(d + 0.049) <= 0.045 -> d <= -0.004
  outerMostStrokeOffset: -0.004,
  outerBorderInnerOffset: -0.094,
} as const;

export const ROLL_PAPER_WINDUP_SPEC: TelegraphOrnamentSpec = {
  id: 'roll-paper-windup',
  hardClipAtBoundary: true,
  maxPulseScale: 1.0,
  // outInk: abs(edge + 0.034) <= 0.024 -> edge <= -0.010; hard discard at edge >= 0
  outerMostStrokeOffset: -0.010,
  outerBorderInnerOffset: -0.058,
} as const;

export const ROLL_PAPER_ACTIVE_SPEC: TelegraphOrnamentSpec = {
  id: 'roll-paper-active',
  hardClipAtBoundary: true,
  maxPulseScale: 1.0,
  // fringe: abs(sd + 0.046) <= 0.032 -> sd <= -0.014; hard discard at sd >= 0
  outerMostStrokeOffset: -0.014,
  outerBorderInnerOffset: -0.078,
} as const;

export const BELL_PAPER_ORNAMENT_SPEC: TelegraphOrnamentSpec = {
  id: 'bell-paper',
  hardClipAtBoundary: true,
  maxPulseScale: 1.0,
  // outerLip at uOuter - 0.028 (half-width 0.019 -> -0.009); hard discard at r >= uOuter
  outerMostStrokeOffset: -0.009,
  outerBorderInnerOffset: -0.081,
} as const;

export const ALL_TELEGRAPH_ORNAMENT_SPECS: readonly TelegraphOrnamentSpec[] = [
  FLOOR_GAUGE_ORNAMENT_SPEC,
  ROLL_PAPER_WINDUP_SPEC,
  ROLL_PAPER_ACTIVE_SPEC,
  BELL_PAPER_ORNAMENT_SPEC,
];

/**
 * Computes the worst-case visual outer radius (including all borders, ink rims,
 * decorative ticks/curls, and peak charge pulse scale) for a given real damage radius.
 */
export function computeTelegraphVisualOuterRadius(
  realDamageRadius: number,
  spec: TelegraphOrnamentSpec,
): number {
  const r = Math.max(0, realDamageRadius);
  const scaled = r * spec.maxPulseScale;
  const strokeOuter = scaled + spec.outerMostStrokeOffset;
  return spec.hardClipAtBoundary ? Math.min(r, Math.max(0, strokeOuter)) : Math.max(0, strokeOuter);
}

/**
 * Verifies both upper containment (visualOuterRadius <= realDamageRadius) and
 * boundary alignment (does not shrink excessively away from the true edge).
 */
export function isOrnamentContainedInDamageRadius(
  visualOuterRadius: number,
  realDamageRadius: number,
  maxInwardMargin = 0.08,
): boolean {
  return (
    visualOuterRadius <= realDamageRadius + 1e-9 &&
    visualOuterRadius >= Math.max(0, realDamageRadius - maxInwardMargin) - 1e-9
  );
}

/**
 * Evaluates whether a hero standing at `distanceToCenter` is simultaneously outside
 * all ground telegraph visuals AND outside the real damage hit radius.
 */
export function evaluateOutsideMarginSafety(
  distanceToCenter: number,
  realDamageRadius: number,
  heroBodyRadius: number,
  spec: TelegraphOrnamentSpec,
): {
  visualOuterRadius: number;
  outsideVisualOrnament: boolean;
  outsideDamageRange: boolean;
} {
  const visualOuterRadius = computeTelegraphVisualOuterRadius(realDamageRadius, spec);
  return {
    visualOuterRadius,
    outsideVisualOrnament: distanceToCenter > visualOuterRadius,
    outsideDamageRange: distanceToCenter > realDamageRadius + heroBodyRadius,
  };
}
