import { validDiary, type Diary } from "./simulation.ts";
const DB = "ripple.archipelago.campaign.offline.v2",
  KEY = "diary",
  BACKUP_KEY = "diary:backup",
  MAX_DIARY_CHARS = 24000;
let cache: Promise<IDBDatabase | null> | null = null,
  lastGood: Diary | null = null;
export function resetSaveStateForTest() {
  const prev = cache;
  cache = null;
  lastGood = null;
  void prev?.then((db) => db?.close()).catch(() => {});
}
function open() {
  return (cache ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (!globalThis.indexedDB) return resolve(null);
      let done = false;
      const r = indexedDB.open(DB, 1),
        timer = globalThis.setTimeout(() => {
          if (!done) {
            done = true;
            resolve(null);
          }
        }, 1800);
      const end = (v: IDBDatabase | null) => {
        if (done) {
          v?.close();
          return;
        }
        done = true;
        clearTimeout(timer);
        resolve(v);
      };
      r.onupgradeneeded = () => {
        if (!r.result.objectStoreNames.contains("v1"))
          r.result.createObjectStore("v1");
      };
      r.onblocked = () => end(null);
      r.onerror = () => end(null);
      r.onsuccess = () => end(r.result);
    } catch {
      resolve(null);
    }
  }));
}
export type StorageMode = "IndexedDB" | "仅本次";
export async function readDiary(): Promise<{
  kind: StorageMode;
  found: Diary | null;
}> {
  const db = await open();
  if (!db)
    return {
      kind: "仅本次",
      found:
        lastGood && validDiary(lastGood) ? structuredClone(lastGood) : null,
    };
  return new Promise((resolve) => {
    try {
      const store = db.transaction("v1", "readonly").objectStore("v1"),
        r = store.get(KEY);
      const fallback = () =>
        lastGood && validDiary(lastGood) ? structuredClone(lastGood) : null;
      r.onsuccess = () => {
        if (validDiary(r.result)) {
          const clean = structuredClone(r.result);
          lastGood = structuredClone(clean);
          resolve({ kind: "IndexedDB", found: clean });
          return;
        }
        try {
          const b = store.get(BACKUP_KEY);
          b.onsuccess = () => {
            if (validDiary(b.result)) {
              const clean = structuredClone(b.result);
              lastGood = structuredClone(clean);
              resolve({ kind: "IndexedDB", found: clean });
            } else {
              resolve({ kind: "IndexedDB", found: fallback() });
            }
          };
          b.onerror = () => resolve({ kind: "IndexedDB", found: fallback() });
        } catch {
          resolve({ kind: "IndexedDB", found: fallback() });
        }
      };
      r.onerror = () => resolve({ kind: "仅本次", found: fallback() });
    } catch {
      resolve({
        kind: "仅本次",
        found:
          lastGood && validDiary(lastGood) ? structuredClone(lastGood) : null,
      });
    }
  });
}
export async function writeDiary(d: Diary): Promise<StorageMode> {
  if (!validDiary(d)) return "仅本次";
  const clean = structuredClone(d),
    prior = lastGood;
  lastGood = structuredClone(clean);
  const db = await open();
  if (!db) return "仅本次";
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("v1", "readwrite"),
        store = tx.objectStore("v1"),
        cur = store.get(KEY);
      cur.onsuccess = () => {
        if (validDiary(cur.result))
          store.put(structuredClone(cur.result), BACKUP_KEY);
        else if (prior && validDiary(prior))
          store.put(structuredClone(prior), BACKUP_KEY);
        store.put(clean, KEY);
      };
      cur.onerror = () => {
        if (prior && validDiary(prior))
          store.put(structuredClone(prior), BACKUP_KEY);
        store.put(clean, KEY);
      };
      tx.oncomplete = () => resolve("IndexedDB");
      tx.onerror = tx.onabort = () => resolve("仅本次");
    } catch {
      resolve("仅本次");
    }
  });
}
export function parseDiary(text: string): Diary | null {
  if (typeof text !== "string" || text.length === 0 || text.length > MAX_DIARY_CHARS)
    return null;
  try {
    const p: unknown = JSON.parse(text);
    return validDiary(p) ? structuredClone(p) : null;
  } catch {
    return null;
  }
}
export function recoverDiary(
  input: unknown,
  fallback: Diary | null = lastGood,
): { diary: Diary | null; recovered: boolean } {
  const direct =
    typeof input === "string"
      ? parseDiary(input)
      : validDiary(input)
        ? structuredClone(input)
        : null;
  if (direct) return { diary: direct, recovered: false };
  if (fallback && validDiary(fallback))
    return { diary: structuredClone(fallback), recovered: true };
  return { diary: null, recovered: false };
}
export function exportDiary(d: Diary) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(d, null, 2)], { type: "application/json" }),
  );
  const x = document.createElement("a");
  x.href = url;
  x.download = "涟漪群岛-航海游记.json";
  document.body.appendChild(x);
  x.click();
  x.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
