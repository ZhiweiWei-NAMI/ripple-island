/**
 * Pure geometric mirror of `.q-touch .pf-faces` in `src/presentation/thumb-deck.css`
 * for verifying the upper-arc placement of tide-shield (guard) and interact
 * buttons relative to the primary attack button across mobile viewports.
 */

export type SafeAreaInsets = {
  top: number;
  right: number;
  bottom: number;
  left: number;
};

export type TouchViewport = {
  width: number;
  height: number;
  safeArea?: Partial<SafeAreaInsets>;
  /** Set true to check worst-case dodge satellite size during cliff-launch hint. */
  cliffLaunchDodge?: boolean;
};

export type CircleButtonBox = {
  id: "attack" | "dodge" | "guard" | "interact";
  cx: number;
  cy: number;
  size: number;
  radius: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
};

export type TouchFaceLayout = {
  viewport: { width: number; height: number };
  safeBounds: { left: number; right: number; top: number; bottom: number };
  attack: CircleButtonBox;
  dodge: CircleButtonBox;
  guard: CircleButtonBox;
  interact: CircleButtonBox;
};

export const TOUCH_ARC_SPEC = {
  /** Guard (潮盾) upper-left arc angle around attack centre: -132 deg (cos 48°, sin 48°). */
  guardCos: 0.6691,
  guardSin: 0.7431,
  /** Interact (互动) upper-right arc angle around attack centre: -76 deg (cos 76°, sin 76°). */
  interactCos: 0.2419,
  interactSin: 0.9703,
  /** Arc radial gap clamp: clamp(11px, 2.6vh, 16px). */
  arcGapMinPx: 11,
  arcGapVhRatio: 0.026,
  arcGapMaxPx: 16,
  /** Minimum required edge-to-edge separation between touch buttons. */
  minClearGapPx: 8,
  /** Minimum accessible touch hit target diameter. */
  minHitTargetPx: 44,
  /** Central core viewport zone (30%..70% on both axes) that action buttons must not intrude into. */
  centralZoneRatioMin: 0.3,
  centralZoneRatioMax: 0.7,
} as const;

const clamp = (lo: number, value: number, hi: number) =>
  Math.max(lo, Math.min(value, hi));

function makeCircle(
  id: CircleButtonBox["id"],
  cx: number,
  cy: number,
  size: number,
): CircleButtonBox {
  const radius = size / 2;
  return {
    id,
    cx,
    cy,
    size,
    radius,
    left: cx - radius,
    right: cx + radius,
    top: cy - radius,
    bottom: cy + radius,
  };
}

/** Computes exact pixel coordinates of the four right-hand touch buttons. */
export function computeTouchFaceLayout(input: TouchViewport): TouchFaceLayout {
  const { width: w, height: h, cliffLaunchDodge = false } = input;
  const safe = {
    top: Math.max(14, input.safeArea?.top ?? 0),
    right: Math.max(17, input.safeArea?.right ?? 0),
    bottom: Math.max(15, input.safeArea?.bottom ?? 0),
    left: Math.max(17, input.safeArea?.left ?? 0),
  };

  const safeBounds = {
    left: safe.left,
    right: w - safe.right,
    top: safe.top,
    bottom: h - safe.bottom,
  };

  const rw = safeBounds.right - safeBounds.left;
  const rh = safeBounds.bottom - safeBounds.top;
  const isPortraitOrSquare = w <= h;

  let ax: number;
  let ay: number;
  let dx: number;
  let sx: number;
  let sy: number;
  let ix: number;
  let iy: number;
  let main: number;
  let sat: number;

  if (isPortraitOrSquare) {
    ax = 43;
    ay = 50;
    dx = 78;
    sx = 53;
    ix = 10;
    sy = 59;
    iy = 75;
    main = 66;
    sat = 49;
  } else {
    ax = clamp(46, 0.098 * rw, 113);
    ay = clamp(39, 0.163 * rh, 95);
    dx = clamp(55, 0.111 * rw, 114);
    main = clamp(62, Math.min(0.195 * h, 0.113 * w), 100);
    sat = clamp(46, Math.min(0.133 * h, 0.078 * w), 67);
    const arcGap = clamp(
      TOUCH_ARC_SPEC.arcGapMinPx,
      TOUCH_ARC_SPEC.arcGapVhRatio * h,
      TOUCH_ARC_SPEC.arcGapMaxPx,
    );
    const arcRadius = (main + sat) / 2 + arcGap;
    sx = arcRadius * TOUCH_ARC_SPEC.guardCos;
    sy = arcRadius * TOUCH_ARC_SPEC.guardSin;
    ix = Math.min(arcRadius * TOUCH_ARC_SPEC.interactCos, Math.max(0, ax - sat / 2));
    iy = arcRadius * TOUCH_ARC_SPEC.interactSin;
  }

  const dodgeYOffset = clamp(5, 0.021 * rh, 13);
  const dodgeSize = cliffLaunchDodge ? Math.max(49, sat) : sat;

  const toScreen = (xFromRight: number, yFromBottom: number) => ({
    cx: safeBounds.right - xFromRight,
    cy: safeBounds.bottom - yFromBottom,
  });

  const attackPos = toScreen(ax, ay);
  const dodgePos = toScreen(ax + dx, ay - dodgeYOffset);
  const guardPos = toScreen(ax + sx, ay + sy);
  const interactPos = toScreen(ax - ix, ay + iy);

  return {
    viewport: { width: w, height: h },
    safeBounds,
    attack: makeCircle("attack", attackPos.cx, attackPos.cy, main),
    dodge: makeCircle("dodge", dodgePos.cx, dodgePos.cy, dodgeSize),
    guard: makeCircle("guard", guardPos.cx, guardPos.cy, sat),
    interact: makeCircle("interact", interactPos.cx, interactPos.cy, sat),
  };
}

/** Edge-to-edge Euclidean clearance between two circular touch targets (< 0 means overlap). */
export function circleEdgeGap(a: CircleButtonBox, b: CircleButtonBox): number {
  return Math.hypot(a.cx - b.cx, a.cy - b.cy) - a.radius - b.radius;
}

/** Polar coordinates (radius and angle in degrees; -90 is straight up) relative to attack centre. */
export function polarFromAttack(
  target: CircleButtonBox,
  attack: CircleButtonBox,
): { radius: number; angleDeg: number } {
  const dx = target.cx - attack.cx;
  const dy = target.cy - attack.cy;
  return {
    radius: Math.hypot(dx, dy),
    angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

/** True if a button's bounding box intrudes into the central 30%–70% core viewport zone. */
export function intersectsCentralViewport(
  button: CircleButtonBox,
  viewport: { width: number; height: number },
): boolean {
  const cLeft = viewport.width * TOUCH_ARC_SPEC.centralZoneRatioMin;
  const cRight = viewport.width * TOUCH_ARC_SPEC.centralZoneRatioMax;
  const cTop = viewport.height * TOUCH_ARC_SPEC.centralZoneRatioMin;
  const cBottom = viewport.height * TOUCH_ARC_SPEC.centralZoneRatioMax;
  return !(
    button.right <= cLeft ||
    button.left >= cRight ||
    button.bottom <= cTop ||
    button.top >= cBottom
  );
}

/** True if a button sits completely within the safe-area rectangle. */
export function isWithinSafeBounds(
  button: CircleButtonBox,
  safeBounds: TouchFaceLayout["safeBounds"],
): boolean {
  const eps = 0.05;
  return (
    button.left >= safeBounds.left - eps &&
    button.right <= safeBounds.right + eps &&
    button.top >= safeBounds.top - eps &&
    button.bottom <= safeBounds.bottom + eps
  );
}
