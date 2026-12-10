import { OUTER } from "../game/campaign-types.ts";
import {
  ACTOR_VISUAL_CATALOG,
  normalizeActorVisualChoices,
} from "../actors/visualChoices.ts";
export const APPEARANCE_KEY = "ripple.archipelago.appearance.local.v1";
export type LocalSurface = Pick<Storage, "getItem" | "setItem">;
export type LocalLook = Readonly<Record<string, string>>;
type AppearanceRecord = { v: 1; fiveOuterSeals: true; choices: LocalLook };
/** Unlock with **these five distinct real seals** in the currently validated
 * journey. Visiting an island, merely landing on the title, or loading four
 * seals cannot set the browser's permanent award. */
export const outerSealCount = (keys: readonly string[] | undefined) =>
  OUTER.reduce((n, k) => n + Number(!!keys?.includes(k)), 0);
export const earnedArtBook = (keys: readonly string[] | undefined) =>
  outerSealCount(keys) === OUTER.length;
export function appearanceSurface(): LocalSurface | null {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}
const fromText = (text: string | null): AppearanceRecord | null => {
  try {
    if (!text || text.length > 24_000) return null;
    const r = JSON.parse(text);
    if (!r || r.v !== 1 || r.fiveOuterSeals !== true) return null;
    return {
      v: 1,
      fiveOuterSeals: true,
      choices: normalizeActorVisualChoices(r.choices),
    };
  } catch {
    return null;
  }
};
/** Cosmetics are an opt-in preference of this browser, never fields in
 * the user's journey, and never assigned by an imported file. The first
 * successful five-seal observation is sticky across new and older journeys. */
export class AppearancePrefs {
  unlocked = false;
  choices: LocalLook;
  durable: boolean;
  constructor(private readonly surface: LocalSurface | null) {
    this.durable = !!surface;
    this.choices = normalizeActorVisualChoices(null);
    if (surface) {
      try {
        const record = fromText(surface.getItem(APPEARANCE_KEY));
        if (record) {
          this.unlocked = true;
          this.choices = record.choices;
        }
      } catch {
        this.durable = false;
      }
    }
  }
  private persist() {
    if (!this.surface) {
      this.durable = false;
      return;
    }
    try {
      this.surface.setItem(
        APPEARANCE_KEY,
        JSON.stringify({ v: 1, fiveOuterSeals: true, choices: this.choices }),
      );
      this.durable = true;
    } catch {
      this.durable = false;
    }
  }
  recognize(keys: readonly string[] | undefined) {
    if (this.unlocked || !earnedArtBook(keys)) return false;
    this.unlocked = true;
    this.persist();
    return true;
  }
  choose(key: string, id: string): boolean {
    if (!this.unlocked) return false;
    const entry = ACTOR_VISUAL_CATALOG.find((e) => e.key === key);
    if (!entry || !entry.options.some((option) => option.id === id))
      return false;
    this.choices = normalizeActorVisualChoices({ ...this.choices, [key]: id });
    this.persist();
    return true;
  }
}
