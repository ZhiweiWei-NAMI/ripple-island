import { validDiary, type Diary } from "./simulation.ts";
const DB = "ripple.archipelago.campaign.offline.v2",
  KEY = "diary",
  BACKUP_KEY = "diary:backup";
let cache: Promise<IDBDatabase | null> | null = null;
function open() {
  return (cache ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (!globalThis.indexedDB) return resolve(null);
      let done = false;
      const r = indexedDB.open(DB, 1),
        timer = window.setTimeout(() => {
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
// Read one coherent store snapshot. An IndexedDB request error aborts its
// transaction, so a rescue read must not queue on that same transaction.
function readCommitted(
  db: IDBDatabase,
  first: typeof KEY | typeof BACKUP_KEY,
): Promise<Diary | null | undefined> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("v1", "readonly"),
        store = tx.objectStore("v1");
      let found: Diary | null = null;
      tx.oncomplete = () => resolve(found);
      tx.onabort = () => resolve(undefined);
      const read = (key: typeof KEY | typeof BACKUP_KEY) => {
        const request = store.get(key);
        request.onsuccess = () => {
          try {
            if (validDiary(request.result)) found = request.result;
            else if (key === KEY) read(BACKUP_KEY);
          } catch {
            tx.abort();
          }
        };
      };
      read(first);
    } catch {
      resolve(undefined);
    }
  });
}
export async function readDiary(): Promise<{
  kind: StorageMode;
  found: Diary | null;
}> {
  const db = await open();
  if (!db) return { kind: "仅本次", found: null };
  const found = await readCommitted(db, KEY);
  if (found !== undefined) return { kind: "IndexedDB", found };
  const backup = await readCommitted(db, BACKUP_KEY);
  return backup ? { kind: "IndexedDB", found: backup } : { kind: "仅本次", found: null };
}
export async function writeDiary(d: Diary): Promise<StorageMode> {
  let next: Diary;
  try {
    if (!validDiary(d)) return "仅本次";
    next = structuredClone(d);
  } catch {
    return "仅本次";
  }
  const db = await open();
  if (!db) return "仅本次";
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("v1", "readwrite"),
        store = tx.objectStore("v1"),
        current = store.get(KEY);
      tx.oncomplete = () => resolve("IndexedDB");
      tx.onabort = () => resolve("仅本次");
      current.onsuccess = () => {
        try {
          // A missing/corrupt primary cannot replace a valid backup. Rotate
          // only the previous durable primary, in the same commit as its successor.
          if (validDiary(current.result)) store.put(current.result, BACKUP_KEY);
          store.put(next, KEY);
        } catch {
          tx.abort();
        }
      };
      // The default request error aborts the transaction (including staged puts).
    } catch {
      resolve("仅本次");
    }
  });
}
export function parseDiary(text: string) {
  if (text.length > 12000) return null;
  try {
    const p: unknown = JSON.parse(text);
    return validDiary(p) ? p : null;
  } catch {
    return null;
  }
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
