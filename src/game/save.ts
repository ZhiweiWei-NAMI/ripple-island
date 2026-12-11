import { validDiary, type Diary } from "./simulation.ts";
const DB = "ripple.archipelago.campaign.offline.v2",
  KEY = "diary";
let cache: Promise<IDBDatabase | null> | null = null;
function open() {
  return (cache ??= new Promise<IDBDatabase | null>((resolve) => {
    try {
      if (!globalThis.indexedDB) return resolve(null);
      let done = false;
      const r = globalThis.indexedDB.open(DB, 1),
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
        globalThis.clearTimeout(timer);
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
  if (!db) return { kind: "仅本次", found: null };
  return new Promise((resolve) => {
    try {
      const r = db.transaction("v1", "readonly").objectStore("v1").get(KEY);
      r.onsuccess = () =>
        resolve({
          kind: "IndexedDB",
          found: validDiary(r.result) ? r.result : null,
        });
      r.onerror = () => resolve({ kind: "仅本次", found: null });
    } catch {
      resolve({ kind: "仅本次", found: null });
    }
  });
}
export async function writeDiary(d: Diary): Promise<StorageMode> {
  const db = await open();
  if (!db) return "仅本次";
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("v1", "readwrite");
      tx.objectStore("v1").put(d, KEY);
      tx.oncomplete = () => resolve("IndexedDB");
      tx.onerror = tx.onabort = () => resolve("仅本次");
    } catch {
      resolve("仅本次");
    }
  });
}
export async function clearDiary(): Promise<StorageMode> {
  const db = await open();
  if (!db) return "仅本次";
  return new Promise((resolve) => {
    try {
      const tx = db.transaction("v1", "readwrite");
      tx.objectStore("v1").delete(KEY);
      tx.oncomplete = () => resolve("IndexedDB");
      tx.onerror = tx.onabort = () => resolve("仅本次");
    } catch {
      resolve("仅本次");
    }
  });
}
export async function resetDiaryCache(): Promise<void> {
  const pending = cache;
  cache = null;
  const db = await pending;
  db?.close();
}
export function serializeDiary(d: Diary): string {
  return JSON.stringify(d, null, 2);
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
    new Blob([serializeDiary(d)], { type: "application/json" }),
  );
  const x = document.createElement("a");
  x.href = url;
  x.download = "涟漪群岛-航海游记.json";
  document.body.appendChild(x);
  x.click();
  x.remove();
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
