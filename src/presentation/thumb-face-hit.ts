import { FACE_SLOTS, type FaceName } from "./bindings.ts";

export const TOUCH_PRIMARY_MIN_DIAMETER_PX = 72;
export const TOUCH_SECONDARY_MIN_DIAMETER_PX = 44;
export const TOUCH_PRIMARY_SECONDARY_MIN_RATIO = 1.25;
export const TOUCH_FACE_EDGE_SAFETY_RING_RATIO = 0.96;

export type TouchFaceTier = "primary" | "secondary";

export interface FaceRectLike {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface SafeAreaInsets {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface TouchFaceGeometry {
  readonly id: FaceName;
  readonly tier: TouchFaceTier;
  /** Center X in viewport coordinates (px from left). */
  readonly cx: number;
  /** Center Y in viewport coordinates (px from top). */
  readonly cy: number;
  readonly diameter: number;
  readonly radius: number;
  readonly rect: FaceRectLike;
  /** Distance from button's outer edge to the safe-area edges (>= 0 means no clipping). */
  readonly safeClearance: {
    readonly left: number;
    readonly right: number;
    readonly top: number;
    readonly bottom: number;
  };
}

export interface TouchFaceLayout {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly safeInsets: SafeAreaInsets;
  readonly safeWidth: number;
  readonly safeHeight: number;
  readonly faces: readonly TouchFaceGeometry[];
  readonly byId: Readonly<Record<FaceName, TouchFaceGeometry>>;
  readonly attackDiameter: number;
  readonly maxSecondaryDiameter: number;
  readonly minSecondaryDiameter: number;
  readonly primaryToSecondaryRatio: number;
}

export function touchFaceTier(id: FaceName): TouchFaceTier {
  return id === "attack" ? "primary" : "secondary";
}

/**
 * Enforces circular hit-testing for mobile touch action buttons so taps in
 * rectangular bounding-box corners or inter-button dead-zone gaps never
 * mis-trigger a button, while taps inside the circle (including the edge
 * safety ring) reliably register.
 */
export function isWithinCircularFaceHitbox(
  clientX: number,
  clientY: number,
  rect: FaceRectLike,
  perimeterTolerancePx = 0.5,
): boolean {
  if (rect.width <= 0 || rect.height <= 0) return true;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const radius = Math.min(rect.width, rect.height) / 2;
  return Math.hypot(clientX - cx, clientY - cy) <= radius + perimeterTolerancePx;
}

const clamp = (lo: number, value: number, hi: number) =>
  Math.max(lo, Math.min(hi, value));

export function defaultSafeAreaInsets(
  viewportWidth: number,
  viewportHeight: number,
): SafeAreaInsets {
  // Mirrors field.css safe-area variable breakpoints when env(safe-area-inset-*) is 0.
  let left = 17;
  let right = 17;
  let top = 14;
  let bottom = 15;
  if (viewportWidth <= 900) {
    left = 12;
    right = 12;
    top = 10;
    bottom = 10;
  }
  if (viewportHeight <= 490 && viewportWidth > viewportHeight) {
    top = 6;
    bottom = 7;
  }
  if (viewportWidth <= 370) {
    left = 5;
    right = 5;
  }
  return { left, right, top, bottom };
}

/**
 * Evaluates the exact mobile touch face geometry defined by `thumb-deck.css`
 * for any viewport size and safe-area inset configuration.
 */
export function computeTouchFaceLayout(
  viewportWidth: number,
  viewportHeight: number,
  safeInsets: SafeAreaInsets = defaultSafeAreaInsets(viewportWidth, viewportHeight),
  options?: { readonly cliffLaunch?: boolean },
): TouchFaceLayout {
  const safeWidth = Math.max(0, viewportWidth - safeInsets.left - safeInsets.right);
  const safeHeight = Math.max(0, viewportHeight - safeInsets.top - safeInsets.bottom);
  const isPortraitOrSquare = viewportWidth <= viewportHeight;

  const ax = isPortraitOrSquare ? 43 : clamp(46, 0.098 * safeWidth, 113);
  const ay = isPortraitOrSquare ? 50 : clamp(39, 0.163 * safeHeight, 95);
  const dx = isPortraitOrSquare ? 78 : clamp(55, 0.111 * safeWidth, 114);
  const sx = isPortraitOrSquare ? 53 : clamp(37, 0.071 * safeWidth, 78);
  const ix = isPortraitOrSquare ? 10 : clamp(12, 0.028 * safeWidth, 30);
  const sy = isPortraitOrSquare ? 59 : clamp(46, 0.154 * safeHeight, 84);
  const iy = isPortraitOrSquare ? 75 : clamp(53, 0.182 * safeHeight, 95);
  const dyOffset = isPortraitOrSquare ? 0 : clamp(5, 0.021 * safeHeight, 13);

  const main = isPortraitOrSquare
    ? 72
    : clamp(
        TOUCH_PRIMARY_MIN_DIAMETER_PX,
        Math.min(0.195 * viewportHeight, 0.113 * viewportWidth),
        100,
      );
  const sat = isPortraitOrSquare
    ? 49
    : clamp(46, Math.min(0.133 * viewportHeight, 0.078 * viewportWidth), 67);
  const dodgeSize = options?.cliffLaunch ? Math.max(49, sat) : sat;

  const rightFromSafeEdge: Record<FaceName, { rx: number; by: number; d: number }> = {
    attack: { rx: ax, by: ay, d: main },
    dodge: { rx: ax + dx, by: ay - dyOffset, d: dodgeSize },
    guard: { rx: ax + sx, by: ay + sy, d: sat },
    interact: { rx: ax - ix, by: ay + iy, d: sat },
  };

  const safeLeft = safeInsets.left;
  const safeRight = viewportWidth - safeInsets.right;
  const safeTop = safeInsets.top;
  const safeBottom = viewportHeight - safeInsets.bottom;

  const faces: TouchFaceGeometry[] = FACE_SLOTS.map((id) => {
    const spec = rightFromSafeEdge[id];
    const radius = spec.d / 2;
    const cx = safeRight - spec.rx;
    const cy = safeBottom - spec.by;
    const rect: FaceRectLike = {
      left: cx - radius,
      top: cy - radius,
      width: spec.d,
      height: spec.d,
    };
    return {
      id,
      tier: touchFaceTier(id),
      cx,
      cy,
      diameter: spec.d,
      radius,
      rect,
      safeClearance: {
        left: rect.left - safeLeft,
        right: safeRight - (rect.left + rect.width),
        top: rect.top - safeTop,
        bottom: safeBottom - (rect.top + rect.height),
      },
    };
  });

  const byId = Object.fromEntries(
    faces.map((face) => [face.id, face]),
  ) as Record<FaceName, TouchFaceGeometry>;

  const secondaryDiameters = faces
    .filter((face) => face.tier === "secondary")
    .map((face) => face.diameter);
  const maxSecondaryDiameter = Math.max(...secondaryDiameters);
  const minSecondaryDiameter = Math.min(...secondaryDiameters);
  const attackDiameter = byId.attack.diameter;

  return {
    viewportWidth,
    viewportHeight,
    safeInsets,
    safeWidth,
    safeHeight,
    faces,
    byId,
    attackDiameter,
    maxSecondaryDiameter,
    minSecondaryDiameter,
    primaryToSecondaryRatio: attackDiameter / maxSecondaryDiameter,
  };
}

export function faceEdgeGap(a: TouchFaceGeometry, b: TouchFaceGeometry): number {
  return Math.hypot(a.cx - b.cx, a.cy - b.cy) - (a.radius + b.radius);
}

/**
 * Resolves which touch action button (if any) receives a pointer contact at
 * `(x, y)` using strict circular hit-testing. Returns `null` for dead-zone gaps.
 */
export function resolveTouchFaceHit(
  x: number,
  y: number,
  layout: TouchFaceLayout,
): FaceName | null {
  for (const face of layout.faces) {
    if (isWithinCircularFaceHitbox(x, y, face.rect)) {
      return face.id;
    }
  }
  return null;
}
