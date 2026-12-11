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

export type BubblePopCycle = 'a' | 'b';

export type BubblePopState = Readonly<{
  lineId: number;
  cycle: BubblePopCycle | null;
}>;

export const INITIAL_BUBBLE_POP_STATE: BubblePopState = {
  lineId: -1,
  cycle: null,
};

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

/**
 * Advance the NPC bubble entrance spring-pop cycle (`'a'` <-> `'b'`):
 * - Resets cleanly when dialogue closes (`lineId < 0` or nullish).
 * - Toggles `'a'` <-> `'b'` whenever a new speech line / NPC opens so CSS
 *   replays the `scale(0.85 -> 1)` spring pop without forcing a layout reflow.
 * - Stays stable while the same speech line is open (never re-triggers on
 *   typewriter glyph ticks or same-speech updates).
 */
export function advanceBubblePopState(
  prev: BubblePopState,
  nextLineId: number | null | undefined,
): BubblePopState {
  if (
    nextLineId === null ||
    nextLineId === undefined ||
    !Number.isInteger(nextLineId) ||
    nextLineId < 0
  ) {
    return INITIAL_BUBBLE_POP_STATE;
  }
  if (prev.lineId === nextLineId && prev.cycle !== null) {
    return prev;
  }
  return {
    lineId: nextLineId,
    cycle: prev.cycle === 'a' ? 'b' : 'a',
  };
}
