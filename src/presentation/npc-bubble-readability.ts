export const NPC_BUBBLE_MIN_MOBILE_FONT_PX = 13;
export const NPC_BUBBLE_MIN_LINE_HEIGHT = 1.35;
export const NPC_BUBBLE_WCAG_AA_MIN = 4.5;
export const NPC_BUBBLE_WCAG_AAA_TARGET = 7.0;

/** Warm cream card gradient stops in `npc-bubble.css`. */
export const NPC_BUBBLE_CARD_SURFACES = ["#FFFDF5", "#FFF8E7", "#FBF0D6"] as const;
export const NPC_BUBBLE_BODY_INK = "#433424";
export const NPC_BUBBLE_CONTROL_INK = "#5B4126";
export const NPC_BUBBLE_BELL_FOLIO_INK = "#755B3B";

export interface MobileBubbleTypographySpec {
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly isShortLandscape: boolean;
  readonly bubbleWidthPx: number;
  readonly innerTextWidthPx: number;
  readonly bodyFontPx: number;
  readonly effectiveBodyFontPx: number;
  readonly bodyLineHeight: number;
  readonly labelFontPx: number;
  readonly effectiveLabelFontPx: number;
  readonly stepFontPx: number;
  readonly turnFontPx: number;
  readonly ancestorScale: number;
  readonly meetsFontFloor: boolean;
}

function parseHexRgb(hex: string): readonly [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : clean;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function wcagContrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const clamp = (lo: number, value: number, hi: number) =>
  Math.max(lo, Math.min(hi, value));

/**
 * Computes effective NPC bubble typography and box width for a given mobile
 * landscape viewport, mirroring `src/presentation/npc-bubble.css`.
 */
export function computeMobileBubbleTypography(
  viewportWidth: number,
  viewportHeight: number,
  options?: {
    readonly touch?: boolean;
    readonly overheadFit?: boolean;
    readonly bellRail?: boolean;
    readonly ancestorScale?: number;
  },
): MobileBubbleTypographySpec {
  const touch = options?.touch ?? true;
  const overheadFit = options?.overheadFit ?? false;
  const bellRail = options?.bellRail ?? false;
  const ancestorScale = options?.ancestorScale ?? 1;
  const isShortLandscape = viewportHeight <= 415;

  const maxCardWidth = Math.max(0, viewportWidth - 24);
  let rawWidth: number;
  if (touch && bellRail) {
    rawWidth = 224;
  } else if (touch && overheadFit) {
    rawWidth = 152;
  } else if (touch) {
    rawWidth = clamp(212, 0.3 * viewportWidth, 278);
  } else if (isShortLandscape) {
    rawWidth = clamp(224, 0.32 * viewportWidth, 286);
  } else {
    rawWidth = clamp(248, 0.32 * viewportWidth, 352);
  }
  const bubbleWidthPx = Math.min(rawWidth, maxCardWidth);

  const horizontalPadding =
    touch && bellRail
      ? 10 + 4 + 104
      : touch && overheadFit
        ? 14
        : touch
          ? 24
          : isShortLandscape
            ? 55
            : 64;
  const innerTextWidthPx = Math.max(0, bubbleWidthPx - horizontalPadding - 5);

  const bodyFontPx = isShortLandscape ? 13.5 : 15.5;
  const bodyLineHeight = isShortLandscape ? 1.42 : 1.5;
  const labelFontPx = isShortLandscape ? 13 : 13.5;
  const stepFontPx = 13;
  const turnFontPx = isShortLandscape ? 13 : 13.5;

  const effectiveBodyFontPx = bodyFontPx * ancestorScale;
  const effectiveLabelFontPx = labelFontPx * ancestorScale;

  return {
    viewportWidth,
    viewportHeight,
    isShortLandscape,
    bubbleWidthPx,
    innerTextWidthPx,
    bodyFontPx,
    effectiveBodyFontPx,
    bodyLineHeight,
    labelFontPx,
    effectiveLabelFontPx,
    stepFontPx,
    turnFontPx,
    ancestorScale,
    meetsFontFloor:
      effectiveBodyFontPx >= NPC_BUBBLE_MIN_MOBILE_FONT_PX &&
      effectiveLabelFontPx >= NPC_BUBBLE_MIN_MOBILE_FONT_PX &&
      stepFontPx * ancestorScale >= NPC_BUBBLE_MIN_MOBILE_FONT_PX &&
      turnFontPx * ancestorScale >= NPC_BUBBLE_MIN_MOBILE_FONT_PX,
  };
}
