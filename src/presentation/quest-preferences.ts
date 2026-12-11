export const QUEST_PREF_KEY = "ripple.archipelago.task-guide.v1";
export const GUIDE_TAP_GAP_MS = 200;
export type QuestSettings = Readonly<{ lights: boolean; compact: boolean }>;
export type TaskStorage = Pick<Storage, "getItem" | "setItem">;
const initial: QuestSettings = Object.freeze({ lights: true, compact: false });

export function questPreferenceStorage(): TaskStorage | null {
  try {
    const store = globalThis.localStorage;
    if (
      !store ||
      typeof store.getItem !== "function" ||
      typeof store.setItem !== "function"
    ) {
      return null;
    }
    return store;
  } catch {
    return null;
  }
}

function readStoredSettings(storage: TaskStorage | null): QuestSettings {
  try {
    const source = storage?.getItem(QUEST_PREF_KEY);
    if (!source || source.length > 160) return initial;
    const record = JSON.parse(source);
    if (
      record?.v === 1 &&
      typeof record.lights === "boolean" &&
      typeof record.compact === "boolean"
    ) {
      return Object.freeze({ lights: record.lights, compact: record.compact });
    }
  } catch {
    /* invalid or unavailable storage leaves the ordinary defaults */
  }
  return initial;
}

/** These are local presentation preferences, not diary or progression fields.
 * Narrow-screen auto compaction must never be written as a user preference. */
export class QuestPreference {
  private settings: QuestSettings;
  private lastAccepted = -Infinity;

  constructor(private readonly storage: TaskStorage | null = null) {
    this.settings = readStoredSettings(storage);
  }
  get value(): QuestSettings { return this.settings; }

  private commit(settings: QuestSettings): QuestSettings {
    this.settings = Object.freeze(settings);
    try { this.storage?.setItem(QUEST_PREF_KEY, JSON.stringify({ v: 1, ...this.settings })); }
    catch { /* a browser with denied storage still keeps the preference for this visit */ }
    return this.settings;
  }

  canToggleGuide(at: number): boolean {
    return Number.isFinite(at) && at - this.lastAccepted >= GUIDE_TAP_GAP_MS;
  }

  /** Leading edge, not a trailing timer: the rejected tap will never flip later. */
  toggleGuide(at: number): QuestSettings | null {
    if (!this.canToggleGuide(at)) return null;
    this.lastAccepted = at;
    return this.commit({ ...this.settings, lights: !this.settings.lights });
  }

  setCompact(compact: boolean): QuestSettings {
    return this.commit({ ...this.settings, compact });
  }

  toggleCompact(): QuestSettings {
    return this.setCompact(!this.settings.compact);
  }
}
