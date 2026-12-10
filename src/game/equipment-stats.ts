import type { Journey } from "./campaign-types.ts";

type Tone = Journey["tone"];

/** The campaign's existing physical hit coefficients. UI can ask for the same
 * calculation, with or without tone/assist, rather than reimplementing balance. */
export const weaponFactor = (level: number, tone?: Tone) =>
  1 + 0.07 * level + (tone === "wind" ? 0.03 : 0);
const armorValue = (base: number, level: number, tone?: Tone, assist = false, blessing = 0) =>
  base * (1 - level * 0.055) *
  (tone === "tide" ? 0.9 : 1) *
  (assist ? 1 - Math.min(3, blessing) * 0.17 : 1);

export const armorFactor = (level: number, tone?: Tone, assist = false, blessing = 0) =>
  armorValue(1,level,tone,assist,blessing);

export const dealtDamage = (base: number, level: number, tone: Tone) =>
  Math.max(1, Math.round(base * weaponFactor(level, tone)));
export const receivedDamage = (base: number, level: number, tone: Tone, assist: boolean, blessing: number) =>
  Math.max(4, Math.round(armorValue(base, level, tone, assist, blessing)));
