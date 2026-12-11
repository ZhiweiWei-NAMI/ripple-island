import type { IslandId } from "../islands/contract.ts";

export type ReflectionQualityTier = "low" | "medium" | "high";
export type RGB = readonly [number, number, number];

export interface ReflectionWeatherProfile {
  readonly island: IslandId;
  readonly weatherName: string;
  readonly ambientHex: string;
  readonly ambientSrgb: RGB;
  readonly ambientLinear: RGB;
  readonly blendWeight: number;
  readonly opacityScale: number;
}

export interface ReflectionWeatherContext {
  readonly island?: IslandId | null;
  readonly region?: "land" | "sea" | "arena";
  readonly weatherWet?: boolean;
  readonly beaconLit?: boolean;
  readonly quality?: ReflectionQualityTier;
}

/** Strict perceptual sRGB luminance bounds preventing dead-black (#000000) or blown-out white (#ffffff) blocks. */
export const REFLECTION_SRGB_LUMA_MIN = 0.16;
export const REFLECTION_SRGB_LUMA_MAX = 0.76;
export const REFLECTION_CHANNEL_MIN = 0.08;
export const REFLECTION_CHANNEL_MAX = 0.86;
export const REFLECTION_MAX_SATURATION = 0.68;
export const REFLECTION_MAX_OPACITY = 0.72;

/** Equivalent linear luminance bounds used inside the WebGL reflection shaders. */
export const REFLECTION_LINEAR_LUMA_MIN = 0.028;
export const REFLECTION_LINEAR_LUMA_MAX = 0.54;

export function srgbChannelToLinear(c: number): number {
  const x = Math.min(1, Math.max(0, Number.isFinite(c) ? c : 0));
  return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
}

export function linearChannelToSrgb(c: number): number {
  const x = Math.min(1, Math.max(0, Number.isFinite(c) ? c : 0));
  return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
}

export function hexToSrgb(hex: string): RGB {
  const clean = hex.replace(/^#/, "");
  const n = parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function srgbToLinear(rgb: RGB): RGB {
  return [
    srgbChannelToLinear(rgb[0]),
    srgbChannelToLinear(rgb[1]),
    srgbChannelToLinear(rgb[2]),
  ];
}

export function linearToSrgb(rgb: RGB): RGB {
  return [
    linearChannelToSrgb(rgb[0]),
    linearChannelToSrgb(rgb[1]),
    linearChannelToSrgb(rgb[2]),
  ];
}

export function relativeLuminance(rgb: RGB): number {
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

export function rgbHueDegrees(rgb: RGB): number {
  const r = rgb[0], g = rgb[1], b = rgb[2];
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  if (d < 1e-6) return 0;
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

export function rgbSaturation(rgb: RGB): number {
  const max = Math.max(rgb[0], rgb[1], rgb[2]);
  const min = Math.min(rgb[0], rgb[1], rgb[2]);
  return max <= 1e-6 ? 0 : (max - min) / max;
}

function makeProfile(
  island: IslandId,
  weatherName: string,
  ambientHex: string,
  blendWeight: number,
  opacityScale: number,
): ReflectionWeatherProfile {
  const ambientSrgb = hexToSrgb(ambientHex);
  return Object.freeze({
    island,
    weatherName,
    ambientHex,
    ambientSrgb,
    ambientLinear: srgbToLinear(ambientSrgb),
    blendWeight,
    opacityScale,
  });
}

/** Five outer islands + central lighthouse open-sea reflection weather palettes. */
export const ISLAND_REFLECTION_PROFILES: Readonly<Record<IslandId, ReflectionWeatherProfile>> = Object.freeze({
  "morning-moss": makeProfile("morning-moss", "晨雾青绿", "#4c9c88", 0.42, 0.80),
  "moon-shell": makeProfile("moon-shell", "月白潮蓝", "#5d96bc", 0.44, 0.78),
  "purple-bell": makeProfile("purple-bell", "暮紫古铜", "#8870a6", 0.45, 0.76),
  "red-maple": makeProfile("red-maple", "秋枫暖金", "#c27a54", 0.44, 0.79),
  "wind-lantern": makeProfile("wind-lantern", "清风暖光", "#b5aa72", 0.42, 0.78),
  "lighthouse-center": makeProfile("lighthouse-center", "海风晴光", "#699fb0", 0.40, 0.78),
});

export function resolveReflectionWeatherTint(
  ctx: ReflectionWeatherContext,
): ReflectionWeatherProfile {
  const targetIsland: IslandId =
    ctx.region === "sea"
      ? "lighthouse-center"
      : ctx.island && ctx.island in ISLAND_REFLECTION_PROFILES
        ? ctx.island
        : "morning-moss";
  const base = ISLAND_REFLECTION_PROFILES[targetIsland];

  // Subtle live weather modulation without breaking island identity or clamping safety.
  let [r, g, b] = base.ambientSrgb;
  let blendWeight = base.blendWeight;
  let opacityScale = base.opacityScale;

  if (targetIsland === "moon-shell" && ctx.weatherWet) {
    // Passing lunar tide mist cools and softens slightly.
    r = r * 0.94 + 0.03;
    g = g * 0.97 + 0.02;
    b = Math.min(0.84, b * 1.04);
    blendWeight = Math.min(0.50, blendWeight + 0.03);
  } else if (targetIsland === "lighthouse-center" && ctx.beaconLit) {
    // Lit lighthouse warms the open sea reflection very gently.
    r = Math.min(0.82, r + 0.04);
    g = Math.min(0.82, g + 0.02);
  }

  if (ctx.quality === "low") {
    opacityScale = Math.min(opacityScale, 0.76);
  }

  const ambientSrgb: RGB = [
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, r)),
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, g)),
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, b)),
  ];

  return {
    island: base.island,
    weatherName: base.weatherName,
    ambientHex: base.ambientHex,
    ambientSrgb,
    ambientLinear: srgbToLinear(ambientSrgb),
    blendWeight,
    opacityScale,
  };
}

/**
 * Adapts a linear reflection color to the active island's weather/ambient light
 * and clamps perceptual luminance & saturation so reflections never collapse to
 * dead black (#000000) or blow out to pure white (#ffffff).
 */
export function adaptReflectionColor(
  baseLinear: RGB,
  profile: ReflectionWeatherProfile,
): { linear: RGB; srgb: RGB } {
  const safeLinear: RGB = [
    Math.min(1, Math.max(0, Number.isFinite(baseLinear[0]) ? baseLinear[0] : 0)),
    Math.min(1, Math.max(0, Number.isFinite(baseLinear[1]) ? baseLinear[1] : 0)),
    Math.min(1, Math.max(0, Number.isFinite(baseLinear[2]) ? baseLinear[2] : 0)),
  ];
  const baseSrgb = linearToSrgb(safeLinear);
  const w = Math.min(0.58, Math.max(0.25, profile.blendWeight));

  // Blend in sRGB space for natural watercolor/papercraft hue harmony.
  let r = baseSrgb[0] * (1 - w) + profile.ambientSrgb[0] * w;
  let g = baseSrgb[1] * (1 - w) + profile.ambientSrgb[1] * w;
  let b = baseSrgb[2] * (1 - w) + profile.ambientSrgb[2] * w;

  // Clamp extreme saturation toward perceptual luminance while keeping hue clear.
  const sat = rgbSaturation([r, g, b]);
  if (sat > REFLECTION_MAX_SATURATION) {
    const luma = relativeLuminance([r, g, b]);
    const scale = REFLECTION_MAX_SATURATION / sat;
    r = luma + (r - luma) * scale;
    g = luma + (g - luma) * scale;
    b = luma + (b - luma) * scale;
  }

  // Clamp perceptual sRGB luminance to prevent pure black or pure white blocks.
  let luma = relativeLuminance([r, g, b]);
  if (luma < REFLECTION_SRGB_LUMA_MIN) {
    const lift = REFLECTION_SRGB_LUMA_MIN - luma;
    r += lift * (0.65 + 0.55 * profile.ambientSrgb[0]);
    g += lift * (0.65 + 0.55 * profile.ambientSrgb[1]);
    b += lift * (0.65 + 0.55 * profile.ambientSrgb[2]);
  } else if (luma > REFLECTION_SRGB_LUMA_MAX) {
    const scale = REFLECTION_SRGB_LUMA_MAX / luma;
    r *= scale;
    g *= scale;
    b *= scale;
  }

  // Final per-channel safety guard.
  const srgb: RGB = [
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, r)),
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, g)),
    Math.min(REFLECTION_CHANNEL_MAX, Math.max(REFLECTION_CHANNEL_MIN, b)),
  ];

  // Re-verify luminance after per-channel clamp.
  luma = relativeLuminance(srgb);
  let finalSrgb: RGB = srgb;
  if (luma < REFLECTION_SRGB_LUMA_MIN) {
    const add = REFLECTION_SRGB_LUMA_MIN - luma;
    finalSrgb = [
      Math.min(REFLECTION_CHANNEL_MAX, srgb[0] + add),
      Math.min(REFLECTION_CHANNEL_MAX, srgb[1] + add),
      Math.min(REFLECTION_CHANNEL_MAX, srgb[2] + add),
    ];
  } else if (luma > REFLECTION_SRGB_LUMA_MAX) {
    const k = REFLECTION_SRGB_LUMA_MAX / luma;
    finalSrgb = [
      Math.max(REFLECTION_CHANNEL_MIN, srgb[0] * k),
      Math.max(REFLECTION_CHANNEL_MIN, srgb[1] * k),
      Math.max(REFLECTION_CHANNEL_MIN, srgb[2] * k),
    ];
  }

  return { srgb: finalSrgb, linear: srgbToLinear(finalSrgb) };
}

export function clampReflectionOpacity(
  rawOpacity: number,
  profile: ReflectionWeatherProfile,
): number {
  const safe = Number.isFinite(rawOpacity) ? Math.max(0, rawOpacity) : 0;
  return Math.min(REFLECTION_MAX_OPACITY, safe * profile.opacityScale);
}
