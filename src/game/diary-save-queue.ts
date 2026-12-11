import type { Diary } from "./simulation.ts";
import type { StorageMode } from "./save.ts";

export type DiarySaveStatus = "unwritten" | "saving" | "durable" | "session-only";
export type DiarySaveView = { storage: StorageMode; diaryStatus: DiarySaveStatus };

export function openedDiaryView(storage: StorageMode, restored: boolean): DiarySaveView {
  return {
    storage,
    diaryStatus: storage === "仅本次" ? "session-only" : restored ? "durable" : "unwritten",
  };
}

type Request = { rev: number; diary: Diary; explicit: boolean };

export function createDiarySaveQueue({
  initial, revision, snapshot, write, publish,
}: {
  initial: DiarySaveView;
  revision: () => number;
  snapshot: () => Diary;
  write: (d: Diary) => Promise<StorageMode>;
  publish: (s: DiarySaveView) => void;
}) {
  let wanted: Request | undefined;
  let pending: Promise<void> | undefined;
  let attemptedRev: number | undefined;
  let durableRev = initial.diaryStatus === "durable" ? revision() : undefined;
  let failedRev: number | undefined;
  let view = initial;

  const show = (storage: StorageMode, diaryStatus: DiarySaveStatus) => {
    if (view.storage === storage && view.diaryStatus === diaryStatus) return;
    view = { storage, diaryStatus };
    publish(view);
  };

  async function drain() {
    let result: StorageMode = "仅本次";
    try {
      while (wanted) {
        const next = wanted;
        wanted = undefined;
        // A pause or pagehide can enqueue while the earlier write is pending.
        // If that write fails, only a real explicit request may retry the same revision.
        if (!next.explicit && next.rev === failedRev) continue;
        attemptedRev = next.rev;
        try {
          result = await write(next.diary);
        } catch {
          result = "仅本次";
        }
        if (result === "IndexedDB") {
          durableRev = next.rev;
          failedRev = undefined;
        } else {
          failedRev = next.rev;
        }
      }
    } finally {
      pending = undefined;
      show(result, result === "IndexedDB" ? "durable" : "session-only");
    }
  }

  function request(explicit: boolean) {
    const rev = revision();
    if (!explicit && rev === failedRev) return pending;
    // Capture the current game, never a snapshot retained from a failed attempt.
    // New requests replace queued work, while the running transaction stays serialized.
    wanted = { rev, diary: snapshot(), explicit: explicit || !!(wanted?.rev === rev && wanted.explicit) };
    if (!pending) {
      pending = Promise.resolve().then(drain);
      show(view.storage, "saving");
    }
    return pending;
  }

  return {
    /** Same underlying operation for the existing named Save button and import. */
    store: () => request(true)!,
    checkpoint: () => request(false),
    autosave: () => !pending && attemptedRev !== revision() ? request(false) : undefined,
    get view() { return view; },
    get revisions() { return { attempted: attemptedRev, durable: durableRev }; },
  };
}
