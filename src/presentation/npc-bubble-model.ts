export type SpeakerBadgeTheme = Readonly<{
  id: string;
  mark: string;
  label: string;
  bg: string;
  ink: string;
  border: string;
  shadow: string;
  tiltDeg: number;
}>;

export type PageIndicatorState = 'hidden' | 'next' | 'done';

/** Minimum safe clearance (CSS px) from viewport top/left/right/bottom edges. */
export const BUBBLE_SAFE_GAP = 12;

/**
 * Character-specific tilted pill nameplate palettes for the 5 islanders.
 * Every (bg, ink) pair exceeds WCAG AA 4.5:1 contrast (all >= 7.0:1).
 */
export const SPEAKER_BADGE_THEMES: Readonly<Record<string, SpeakerBadgeTheme>> = {
  ake: {
    id: 'ake',
    mark: 'shell',
    label: '阿壳',
    bg: '#BFE39D',
    ink: '#1F4226',
    border: '#6E944F',
    shadow: 'rgba(65, 96, 44, 0.45)',
    tiltDeg: -2,
  },
  frog: {
    id: 'frog',
    mark: 'reed',
    label: '青蛙',
    bg: '#9ADAD0',
    ink: '#13423F',
    border: '#4D968C',
    shadow: 'rgba(34, 92, 86, 0.44)',
    tiltDeg: -2,
  },
  bell: {
    id: 'bell',
    mark: 'bell',
    label: '音痴钟壳兽',
    bg: '#D8C2EE',
    ink: '#3D2454',
    border: '#8E73AA',
    shadow: 'rgba(84, 56, 114, 0.44)',
    tiltDeg: -2.2,
  },
  fox: {
    id: 'fox',
    mark: 'leaf',
    label: '偷糖小狐狸',
    bg: '#FFB89E',
    ink: '#542116',
    border: '#BE6E53',
    shadow: 'rgba(130, 62, 42, 0.45)',
    tiltDeg: -2.4,
  },
  apprentice: {
    id: 'apprentice',
    mark: 'lamp',
    label: '修灯学徒',
    bg: '#FFE08A',
    ink: '#4E350D',
    border: '#B98D34',
    shadow: 'rgba(126, 92, 24, 0.45)',
    tiltDeg: -1.8,
  },
};

export const DEFAULT_SPEAKER_BADGE: SpeakerBadgeTheme = {
  id: 'default',
  mark: 'default',
  label: '岛民',
  bg: '#E8D8B8',
  ink: '#3E2D18',
  border: '#8C6D46',
  shadow: 'rgba(104, 78, 44, 0.45)',
  tiltDeg: -2,
};

const BY_MARK: Readonly<Record<string, SpeakerBadgeTheme>> = Object.fromEntries(
  Object.values(SPEAKER_BADGE_THEMES).map((theme) => [theme.mark, theme]),
);

const BY_LABEL: Readonly<Record<string, SpeakerBadgeTheme>> = Object.fromEntries(
  Object.values(SPEAKER_BADGE_THEMES).map((theme) => [theme.label, theme]),
);

/**
 * Resolve a speaker's pill nameplate theme by asset id, mark, or display name.
 * Falls back to DEFAULT_SPEAKER_BADGE for unknown or omitted speakers.
 */
export function resolveSpeakerBadge(
  speaker?: string | null,
  mark?: string | null,
): SpeakerBadgeTheme {
  const key = speaker?.trim();
  if (key) {
    const byId = SPEAKER_BADGE_THEMES[key.toLowerCase()];
    if (byId) return byId;
    const byLabel = BY_LABEL[key];
    if (byLabel) return byLabel;
  }
  const markKey = mark?.trim().toLowerCase();
  if (markKey) {
    const byMark = BY_MARK[markKey];
    if (byMark) return byMark;
  }
  return DEFAULT_SPEAKER_BADGE;
}

/**
 * Determine the bottom-right SVG page indicator state:
 * - 'hidden' while typewriter glyphs are still revealing (or empty page)
 * - 'next'   when the current page finished typing and more pages remain
 * - 'done'   when the final page finished typing
 */
export function resolvePageIndicator(
  visibleGlyphs: number,
  totalGlyphs: number,
  pageIndex: number,
  totalPages: number,
): PageIndicatorState {
  if (totalGlyphs <= 0 || totalPages <= 0 || visibleGlyphs < totalGlyphs) {
    return 'hidden';
  }
  return pageIndex + 1 < totalPages ? 'next' : 'done';
}

/** Visual overhang (CSS px) of the outer halo border (::before inset: -4px). */
export const BUBBLE_OUTER_STROKE_BLEED = 4;

/**
 * Extra top visual overhang (CSS px) above the wrapper box to protect the
 * floating tilted nameplate (.ri-npc-label) and outer halo stroke from clipping.
 */
export const BUBBLE_TOP_BADGE_BLEED = 6;

export type BubbleBox = Readonly<{ l: number; r: number; t: number; b: number }>;

export type BubbleSafeInsets = Readonly<{
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}>;

export type BubbleSafeMargins = Readonly<{
  safeTop: number;
  safeRight: number;
  safeBottom: number;
  safeLeft: number;
  minY: number;
  minX: number;
  maxRightInset: number;
  maxBottomInset: number;
  topBleed: number;
  sideBleed: number;
}>;

export type BubblePlacementInput = Readonly<{
  headX: number;
  headY: number;
  viewportW: number;
  viewportH: number;
  bubbleW: number;
  bubbleH: number;
  touch?: boolean;
  blocks?: readonly BubbleBox[];
  work?: BubbleBox | null;
  insets?: BubbleSafeInsets;
  topBleed?: number;
  sideBleed?: number;
}>;

export type BubblePlacementResult = Readonly<{
  x: number;
  y: number;
  below: boolean;
  tipX: number;
  cover: number;
  visualTop: number;
  visualLeft: number;
  visualRight: number;
  safeTop: number;
}>;

const clampFinite = (value: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, value));

export function isValidScreenAnchor(
  headX: number,
  headY: number,
  viewportW: number,
  viewportH: number,
): boolean {
  return (
    Number.isFinite(headX) &&
    Number.isFinite(headY) &&
    Number.isFinite(viewportW) &&
    Number.isFinite(viewportH) &&
    viewportW > 0 &&
    viewportH > 0
  );
}

export function resolveBubbleSafeMargins(
  insets?: BubbleSafeInsets,
  topBleed = BUBBLE_TOP_BADGE_BLEED,
  sideBleed = BUBBLE_OUTER_STROKE_BLEED,
): BubbleSafeMargins {
  const clean = (v?: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  const safeTop = Math.max(BUBBLE_SAFE_GAP, Math.ceil(clean(insets?.top)));
  const safeRight = Math.max(BUBBLE_SAFE_GAP, Math.ceil(clean(insets?.right)));
  const safeBottom = Math.max(BUBBLE_SAFE_GAP, Math.ceil(clean(insets?.bottom)));
  const safeLeft = Math.max(BUBBLE_SAFE_GAP, Math.ceil(clean(insets?.left)));
  const tb = Math.max(0, Math.ceil(clean(topBleed)));
  const sb = Math.max(0, Math.ceil(clean(sideBleed)));
  return {
    safeTop,
    safeRight,
    safeBottom,
    safeLeft,
    minY: safeTop + tb,
    minX: safeLeft + sb,
    maxRightInset: safeRight + sb,
    maxBottomInset: safeBottom,
    topBleed: tb,
    sideBleed: sb,
  };
}

export function clampBubbleToViewport(
  left: number,
  top: number,
  bubbleW: number,
  bubbleH: number,
  viewportW: number,
  viewportH: number,
  insets?: BubbleSafeInsets,
  topBleed = BUBBLE_TOP_BADGE_BLEED,
  sideBleed = BUBBLE_OUTER_STROKE_BLEED,
): { x: number; y: number; safeTop: number; minX: number; maxX: number; minY: number; maxY: number } {
  const m = resolveBubbleSafeMargins(insets, topBleed, sideBleed);
  const maxX = viewportW - bubbleW - m.maxRightInset;
  const maxY = viewportH - bubbleH - m.maxBottomInset;
  const x =
    maxX < m.minX
      ? Math.max(0, Math.floor((viewportW - bubbleW) / 2))
      : clampFinite(left, m.minX, maxX);
  // Always prioritize top edge safety (y >= minY) so badge + outer stroke never clip top.
  const y = maxY < m.minY ? m.minY : clampFinite(top, m.minY, maxY);
  return { x, y, safeTop: m.safeTop, minX: m.minX, maxX, minY: m.minY, maxY };
}

export function computeBubbleTipX(headX: number, bubbleX: number, bubbleW: number): number {
  const hi = Math.max(15, bubbleW - 19);
  return Math.round(clampFinite(headX - bubbleX, 15, hi));
}

/**
 * Pure screen-space placement solver for the Animal Crossing style NPC bubble.
 * Uses the actual dynamic bubble dimensions (1-line or 3-4 line pages) and
 * enforces strict top/horizontal safe-area bounds across 1280x720 and 844x390.
 */
export function solveNpcBubblePlacement(
  input: BubblePlacementInput,
): BubblePlacementResult | null {
  const {
    headX,
    headY,
    viewportW,
    viewportH,
    bubbleW: w,
    bubbleH: h,
    touch = false,
    blocks = [],
    work = null,
    insets,
    topBleed = BUBBLE_TOP_BADGE_BLEED,
    sideBleed = BUBBLE_OUTER_STROKE_BLEED,
  } = input;

  if (!isValidScreenAnchor(headX, headY, viewportW, viewportH)) return null;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) return null;

  const m = resolveBubbleSafeMargins(insets, topBleed, sideBleed);
  const avoid: BubbleBox[] = work
    ? [...blocks, { l: work.l - 3, r: work.r + 3, t: work.t - 5, b: work.b + 18 }]
    : [...blocks];
  const clearance = touch ? 5 : 2;
  const ideal = (below: boolean) =>
    below
      ? Math.max(headY + 15, work ? work.b + 24 : -Infinity)
      : Math.min(headY - h - 12, work ? work.t - h - 15 : Infinity);

  let best: { cost: number; cover: number; x: number; y: number; below: boolean } = {
    cost: Infinity,
    cover: Infinity,
    x: m.minX,
    y: m.minY,
    below: false,
  };

  const tryPlace = (left: number, top: number, below: boolean, offset: number) => {
    const clamped = clampBubbleToViewport(left, top, w, h, viewportW, viewportH, insets, topBleed, sideBleed);
    const x = touch ? Math.round(clamped.x) : clamped.x;
    const y = touch ? Math.round(clamped.y) : clamped.y;
    let cover = 0;
    for (const b of avoid) {
      cover +=
        Math.max(0, Math.min(b.r + clearance, x + w + m.sideBleed) - Math.max(b.l - clearance, x - m.sideBleed)) *
        Math.max(0, Math.min(b.b + clearance, y + h) - Math.max(b.t - clearance, y - m.topBleed));
    }
    const cost = (below ? 100 : 0) + offset + Math.abs(y - ideal(below)) * 3 + cover * (touch ? 32 : 1);
    if (cost < best.cost) best = { cost, cover, x, y, below };
  };

  for (const below of [false, true]) {
    for (const shift of [0.38, 0.57, 0.22, 0.71, 0.05]) {
      tryPlace(headX - w * shift, ideal(below), below, Math.abs(shift - 0.38) * 25);
    }
  }

  if (best.cover > 0) {
    const xs = avoid.flatMap((b) => [Math.floor(b.l - w - clearance - m.sideBleed), Math.ceil(b.r + clearance + m.sideBleed)]);
    for (const below of [false, true]) {
      for (const x of xs) {
        tryPlace(x, ideal(below), below, Math.abs(headX - w * 0.38 - x) * 0.27);
      }
    }
    if (best.cover > 0) {
      for (const below of [false, true]) {
        for (const b of avoid) {
          const y = below ? Math.ceil(b.b + clearance + m.topBleed) : Math.floor(b.t - h - clearance);
          if (below ? y < headY + 6 : y + h > headY - 4) continue;
          for (const x of [headX - w * 0.38, ...xs]) {
            tryPlace(x, y, below, Math.abs(headX - w * 0.38 - x) * 0.27);
          }
        }
      }
    }
  }

  const finalX = Math.round(best.x);
  const finalY = Math.round(best.y);
  const guarded = clampBubbleToViewport(finalX, finalY, w, h, viewportW, viewportH, insets, topBleed, sideBleed);
  const x = Math.round(guarded.x);
  const y = Math.round(guarded.y);
  return {
    x,
    y,
    below: best.below,
    tipX: computeBubbleTipX(headX, x, w),
    cover: best.cover,
    visualTop: y - m.topBleed,
    visualLeft: x - m.sideBleed,
    visualRight: x + w + m.sideBleed,
    safeTop: m.safeTop,
  };
}
