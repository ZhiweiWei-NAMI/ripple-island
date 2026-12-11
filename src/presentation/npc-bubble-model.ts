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
 * Opaque cream-paper backing, warm-brown rim, and ambient anti-glare halo tokens
 * ensuring dialogue remains crisp even directly over #FFFFFF sea specular glare
 * or sunlit Moon-Shell sand (#F1DDB3 / #EFD0A0).
 */
export const NPC_BUBBLE_SURFACE_TOKENS = Object.freeze({
  cardBgSolid: '#FFF8E7',
  cardBgTop: '#FFFDF5',
  cardBgMid: '#FFF8E7',
  cardBgBottom: '#FBF0D6',
  cardAlpha: 1,
  cardBorder: '#6E502D',
  cardLipShadow: '#8C6D46',
  cardKeylineShadow: '#5C4122',
  cardHaloFill: 'rgba(58, 39, 18, 0.14)',
  cardHaloBorder: 'rgba(92, 65, 34, 0.44)',
  cardHaloDropShadow: 'rgba(42, 28, 12, 0.38)',
  bodyInk: '#3B2C1D',
  actionInk: '#4E361E',
  folioInk: '#3C2918',
  pipNextInk: '#6E3B0E',
  pipDoneInk: '#255235',
});

/**
 * Character-specific tilted pill nameplate palettes for the 5 islanders.
 * Every (bg, ink) pair exceeds WCAG AAA 7.0:1 contrast, and outer borders
 * stay >= 3.0:1 against pure white (#FFFFFF) sea glare and coastal sand.
 */
export const SPEAKER_BADGE_THEMES: Readonly<Record<string, SpeakerBadgeTheme>> = {
  ake: {
    id: 'ake',
    mark: 'shell',
    label: '阿壳',
    bg: '#BFE39D',
    ink: '#1F4226',
    border: '#587B3B',
    shadow: 'rgba(54, 84, 34, 0.48)',
    tiltDeg: -2,
  },
  frog: {
    id: 'frog',
    mark: 'reed',
    label: '青蛙',
    bg: '#9ADAD0',
    ink: '#0E3936',
    border: '#2E6B64',
    shadow: 'rgba(20, 58, 53, 0.52)',
    tiltDeg: -2,
  },
  bell: {
    id: 'bell',
    mark: 'bell',
    label: '音痴钟壳兽',
    bg: '#D8C2EE',
    ink: '#3D2454',
    border: '#765B93',
    shadow: 'rgba(72, 46, 100, 0.48)',
    tiltDeg: -2.2,
  },
  fox: {
    id: 'fox',
    mark: 'leaf',
    label: '偷糖小狐狸',
    bg: '#FFB89E',
    ink: '#542116',
    border: '#9E543B',
    shadow: 'rgba(116, 52, 34, 0.48)',
    tiltDeg: -2.4,
  },
  apprentice: {
    id: 'apprentice',
    mark: 'lamp',
    label: '修灯学徒',
    bg: '#FFE08A',
    ink: '#4E350D',
    border: '#946E21',
    shadow: 'rgba(112, 80, 18, 0.48)',
    tiltDeg: -1.8,
  },
};

export const DEFAULT_SPEAKER_BADGE: SpeakerBadgeTheme = {
  id: 'default',
  mark: 'default',
  label: '岛民',
  bg: '#E8D8B8',
  ink: '#3E2D18',
  border: '#6E502D',
  shadow: 'rgba(88, 64, 34, 0.48)',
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

export type FrogBubbleBox = Readonly<{ l: number; t: number; r: number; b: number }>;
export type FrogBubbleHead = Readonly<{ x: number; y: number; w: number; h: number }>;
export type FrogBubbleSize = Readonly<{ w: number; h: number }>;
export type FrogBubbleChoice = {
  x: number;
  y: number;
  below: boolean;
  fit: boolean;
  catchSide?: 'left' | 'right';
  tipX?: number;
  tipY?: number;
};

const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const boxesIntersect = (a: FrogBubbleBox, b: FrogBubbleBox, pad = 0) =>
  a.l < b.r + pad && a.r > b.l - pad && a.t < b.b + pad && a.b > b.t - pad;

/**
 * Compute the full painted screen bounding box of a placed frog dialogue bubble,
 * including the -4px anti-glare halo skirt, the tilted top-left pill nameplate,
 * and the directional paper pointer tail.
 */
export function frogBubblePaintedBounds(
  choice: FrogBubbleChoice,
  size: FrogBubbleSize,
  headX: number,
): { sheet: FrogBubbleBox; tail: FrogBubbleBox } {
  const { x, y, below, catchSide } = choice;
  const sheet: FrogBubbleBox = {
    l: x - 4,
    r: x + size.w + 4,
    t: y - 2,
    b: y + size.h + 5,
  };
  if (catchSide === 'right') {
    const tipY = choice.tipY ?? Math.round(size.h * 0.5);
    return {
      sheet,
      tail: { l: x - 15, r: x + 2, t: y + tipY - 12, b: y + tipY + 12 },
    };
  }
  if (catchSide === 'left') {
    const tipY = choice.tipY ?? Math.round(size.h * 0.5);
    return {
      sheet,
      tail: { l: x + size.w - 2, r: x + size.w + 15, t: y + tipY - 12, b: y + tipY + 12 },
    };
  }
  const tipX = choice.tipX ?? Math.round(clampNum(headX - x, 15, size.w - 19));
  return {
    sheet,
    tail: below
      ? { l: x + tipX - 12, r: x + tipX + 12, t: y - 2, b: y + 14 }
      : { l: x + tipX - 12, r: x + tipX + 12, t: y + size.h - 4, b: y + size.h + 10 },
  };
}

/**
 * Position the Moon-Shell frog dialogue bubble clearly above (or upper-beside on
 * short mobile landscape viewports such as 844x390) the frog's head so that:
 * 1. Neither the card/nameplate nor the pointer tail overlaps the frog's face (`frogFace`).
 * 2. Neither the card/nameplate nor the pointer tail overflows the top/side safe inset
 *    or collides with top-bar / thumb HUD controls (`hud`).
 */
export function resolveFrogBubblePlacement(
  head: FrogBubbleHead,
  frogFace: FrogBubbleBox,
  hud: readonly FrogBubbleBox[],
  full: FrogBubbleSize,
  compact: FrogBubbleSize | null,
  touch: boolean,
): FrogBubbleChoice {
  const sideGap = BUBBLE_SAFE_GAP;
  // Respect desktop --T=14px and short-landscape --T=10..12px safe top margin, plus 2px nameplate tilt allowance.
  const topSafe = (head.h >= 416 ? 14 : BUBBLE_SAFE_GAP) + 2;
  const bottomSafe = head.h - BUBBLE_SAFE_GAP;
  const hudPad = touch ? 5 : 3;
  const facePad = 2;

  const variants: Array<readonly [boolean, FrogBubbleSize]> = [[false, full]];
  if (touch && compact) variants.push([true, compact]);

  const valid = (choice: FrogBubbleChoice, z: FrogBubbleSize): boolean => {
    const { sheet, tail } = frogBubblePaintedBounds(choice, z, head.x);
    if (
      sheet.l < sideGap - 4 ||
      sheet.r > head.w - sideGap + 4 ||
      choice.x < sideGap ||
      choice.x + z.w > head.w - sideGap ||
      sheet.t < topSafe - 2 ||
      choice.y < topSafe ||
      Math.max(sheet.b, tail.b) > bottomSafe
    ) {
      return false;
    }
    if (boxesIntersect(sheet, frogFace, facePad) || boxesIntersect(tail, frogFace, 1)) {
      return false;
    }
    for (const h of hud) {
      if (boxesIntersect(sheet, h, hudPad) || boxesIntersect(tail, h, hudPad)) {
        return false;
      }
    }
    return true;
  };

  // 1. Primary: pure overhead crown slot directly above frogFace.t (always fits on 1280x720,
  //    and fits on 844x390 whenever the frog is below the upper-third threshold).
  let bestOverheadChoice: FrogBubbleChoice | null = null;
  let bestOverheadCost = Infinity;
  for (const [fit, z] of variants) {
    const loX = Math.ceil(Math.max(sideGap, head.x - z.w + 19));
    const hiX = Math.floor(Math.min(head.w - z.w - sideGap, head.x - 15));
    const maxY = Math.floor(Math.min(bottomSafe - z.h - 10, frogFace.t - z.h - 12));
    if (loX > hiX || topSafe > maxY) continue;

    const idealX = clampNum(Math.round(head.x - z.w * 0.38), loX, hiX);
    const idealY = clampNum(Math.round(frogFace.t - z.h - 12), topSafe, maxY);
    const xs = new Set<number>([idealX, loX, hiX]);
    const ys = new Set<number>([idealY, topSafe]);
    for (const b of hud) {
      xs.add(clampNum(Math.floor(b.l - z.w - hudPad - 4), loX, hiX));
      xs.add(clampNum(Math.ceil(b.r + hudPad + 4), loX, hiX));
      ys.add(clampNum(Math.floor(b.t - z.h - 10 - hudPad), topSafe, maxY));
      ys.add(clampNum(Math.ceil(b.b + hudPad + 2), topSafe, maxY));
    }
    for (const y of ys) {
      for (const x of xs) {
        const tipX = Math.round(clampNum(head.x - x, 15, z.w - 19));
        if (Math.abs(x + tipX - head.x) > 48) continue;
        const candidate: FrogBubbleChoice = { x, y, below: false, fit, tipX };
        if (!valid(candidate, z)) continue;
        const cost =
          Math.abs(x - idealX) * 0.28 +
          Math.abs(y - idealY) * 2.5 +
          Math.abs(x + tipX - head.x) * 1.4 +
          (fit ? 24 : 0);
        if (cost < bestOverheadCost) {
          bestOverheadChoice = candidate;
          bestOverheadCost = cost;
        }
      }
    }
    if (bestOverheadChoice && !fit) return bestOverheadChoice;
  }
  if (bestOverheadChoice) return bestOverheadChoice;

  // 2. Short-landscape upper-head side-overhead slot (e.g. 844x390 when frog crown is high near top bar):
  //    anchor immediately beside the frog's upper head with horizontal pointer aimed at the head.
  let bestLateralChoice: FrogBubbleChoice | null = null;
  let bestLateralCost = Infinity;
  const aimY = clampNum(Math.round((frogFace.t + frogFace.b) * 0.45), frogFace.t + 4, frogFace.b - 4);
  for (const [fit, z] of variants) {
    const loX = sideGap;
    const hiX = Math.floor(head.w - z.w - sideGap);
    const maxY = Math.floor(bottomSafe - z.h - 5);
    if (loX > hiX || topSafe > maxY) continue;

    for (const side of ['right', 'left'] as const) {
      const x =
        side === 'right'
          ? Math.ceil(frogFace.r + 17)
          : Math.floor(frogFace.l - z.w - 17);
      if (x < loX || x > hiX) continue;
      const idealY = clampNum(Math.round(aimY - z.h * 0.52), topSafe, maxY);
      const ys = new Set<number>([
        idealY,
        topSafe,
        clampNum(Math.round(frogFace.t - 8), topSafe, maxY),
      ]);
      for (const b of hud) {
        ys.add(clampNum(Math.ceil(b.b + hudPad + 4), topSafe, maxY));
        ys.add(clampNum(Math.floor(b.t - z.h - hudPad - 5), topSafe, maxY));
      }
      for (const y of ys) {
        const tipY = Math.round(clampNum(aimY - y, 24, z.h - 18));
        if (Math.abs(y + tipY - aimY) > 40) continue;
        const candidate: FrogBubbleChoice = {
          x,
          y,
          below: false,
          fit,
          catchSide: side,
          tipY,
        };
        if (!valid(candidate, z)) continue;
        const distX = side === 'right' ? x - frogFace.r : frogFace.l - (x + z.w);
        const cost =
          distX * 0.35 +
          Math.abs(y - idealY) * 0.9 +
          Math.abs(y + tipY - aimY) * 1.8 +
          (fit ? 24 : 0);
        if (cost < bestLateralCost) {
          bestLateralChoice = candidate;
          bestLateralCost = cost;
        }
      }
    }
    if (bestLateralChoice && !fit) return bestLateralChoice;
  }
  if (bestLateralChoice) return bestLateralChoice;

  // 3. Final non-overlapping below-face fallback if both overhead and lateral corridors are blocked.
  for (const [fit, z] of variants) {
    const loX = sideGap;
    const hiX = Math.floor(head.w - z.w - sideGap);
    const minY = Math.max(topSafe, Math.ceil(frogFace.b + 14));
    const maxY = Math.floor(bottomSafe - z.h - 5);
    if (loX > hiX || minY > maxY) continue;
    const x = clampNum(Math.round(head.x - z.w * 0.38), loX, hiX);
    const tipX = Math.round(clampNum(head.x - x, 15, z.w - 19));
    const candidate: FrogBubbleChoice = { x, y: minY, below: true, fit, tipX };
    if (valid(candidate, z)) return candidate;
  }

  // Deterministic clamped safe bound if viewport is artificially tiny.
  const x = clampNum(Math.round(head.x - full.w * 0.38), sideGap, Math.max(sideGap, head.w - full.w - sideGap));
  const y = clampNum(Math.round(frogFace.t - full.h - 12), topSafe, Math.max(topSafe, bottomSafe - full.h - 5));
  return { x, y, below: false, fit: false, tipX: Math.round(clampNum(head.x - x, 15, full.w - 19)) };
}
