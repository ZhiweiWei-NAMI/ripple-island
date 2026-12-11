import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  GUIDE_TAP_GAP_MS,
  QUEST_PREF_KEY,
  QuestPreference,
  questPreferenceStorage,
  type TaskStorage,
} from "../src/presentation/quest-preferences.ts";
import { clearTrail, readTrail, setTrail } from "../src/presentation/trail-link.ts";
import type { GameState } from "../src/game/contract.ts";
import type { Goal } from "../src/presentation/quest.ts";

function makeMemoryStorage() {
  let reads = 0;
  let writes = 0;
  const map = new Map<string, string>();
  const storage: TaskStorage = {
    getItem(key: string) {
      reads++;
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      writes++;
      map.set(key, value);
    },
  };
  return {
    storage,
    map,
    get reads() { return reads; },
    get writes() { return writes; },
  };
}

function withPatchedLocalStorage(
  descriptor: PropertyDescriptor,
  fn: () => void,
) {
  const hadOwn = Object.prototype.hasOwnProperty.call(globalThis, "localStorage");
  const original = hadOwn
    ? Object.getOwnPropertyDescriptor(globalThis, "localStorage")
    : undefined;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    ...descriptor,
  });
  try {
    fn();
  } finally {
    if (original) {
      Object.defineProperty(globalThis, "localStorage", original);
    } else {
      delete (globalThis as Record<string, unknown>).localStorage;
    }
  }
}

test("T-EDG-009 positive 1: guide dots switch enforces 200ms leading-edge throttle without trailing flip", () => {
  assert.equal(GUIDE_TAP_GAP_MS, 200);
  const mem = makeMemoryStorage();
  const pref = new QuestPreference(mem.storage);
  assert.deepEqual(pref.value, { lights: true, compact: false });
  assert.equal(mem.writes, 0);

  // First click succeeds immediately
  assert.equal(pref.canToggleGuide(1000), true);
  const first = pref.toggleGuide(1000);
  assert.deepEqual(first, { lights: false, compact: false });
  assert.equal(mem.writes, 1);

  // Rapid burst within < 200ms: all ignored, no state flip, no extra storage writes
  for (const t of [1000, 1005, 1050, 1120, 1199, 1199.99]) {
    assert.equal(pref.canToggleGuide(t), false, `expected throttled at ${t}ms`);
    assert.equal(pref.toggleGuide(t), null, `rapid tap at ${t}ms must be ignored`);
  }
  assert.equal(pref.value.lights, false);
  assert.equal(mem.writes, 1);

  // At exact >= 200ms boundary, next click toggles cleanly
  assert.equal(pref.canToggleGuide(1200), true);
  const second = pref.toggleGuide(1200);
  assert.deepEqual(second, { lights: true, compact: false });
  assert.equal(mem.writes, 2);

  // Immediate click right after second toggle is throttled again until 1400ms
  assert.equal(pref.toggleGuide(1250), null);
  assert.equal(pref.toggleGuide(1399.5), null);
  assert.equal(mem.writes, 2);
  assert.deepEqual(pref.toggleGuide(1400), { lights: false, compact: false });
  assert.equal(mem.writes, 3);

  // Non-finite timestamps are safely rejected
  for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(pref.canToggleGuide(bad), false);
    assert.equal(pref.toggleGuide(bad), null);
  }
  assert.equal(mem.writes, 3);
});

test("T-EDG-009 positive 2: fold/expand and guide preferences persist in localStorage across island switches and page reloads", () => {
  const mem = makeMemoryStorage();

  withPatchedLocalStorage({ value: mem.storage, writable: true }, () => {
    // Session 1: toggle compact (collapsed) and turn guide lights off
    const s1 = new QuestPreference(questPreferenceStorage());
    assert.deepEqual(s1.value, { lights: true, compact: false });

    const folded = s1.toggleCompact();
    assert.deepEqual(folded, { lights: true, compact: true });
    assert.ok(mem.map.has(QUEST_PREF_KEY), "must write under dedicated QUEST_PREF_KEY");
    assert.deepEqual(JSON.parse(mem.map.get(QUEST_PREF_KEY)!), {
      v: 1,
      lights: true,
      compact: true,
    });

    const dimmed = s1.toggleGuide(500);
    assert.deepEqual(dimmed, { lights: false, compact: true });

    // Simulate island switch HUD rebuild across islands (e.g. morning-moss -> moon-shell -> purple-bell)
    const islands = ["morning-moss", "moon-shell", "purple-bell", "red-maple"] as const;
    for (const island of islands) {
      const rebuilt = new QuestPreference(questPreferenceStorage());
      assert.deepEqual(
        rebuilt.value,
        { lights: false, compact: true },
        `HUD rebuild on ${island} must restore persisted compact & lights state`,
      );
      const fakeState = { tick: 1 } as GameState;
      const fakeGoal = {
        id: `explore:${island}`,
        title: island,
        instruction: "",
        region: "land",
        combat: false,
      } as Goal;
      setTrail(fakeState, rebuilt.value.lights, fakeGoal);
      assert.equal(readTrail(fakeState)?.enabled, false);
      clearTrail(fakeState);
    }

    // Simulate page reload and switching back to expanded + lights on
    const reloaded = new QuestPreference(questPreferenceStorage());
    assert.deepEqual(reloaded.value, { lights: false, compact: true });
    reloaded.setCompact(false);
    reloaded.toggleGuide(1000);
    assert.deepEqual(reloaded.value, { lights: true, compact: false });

    // Second reload restores expanded + lights on without resetting
    const reloadedAgain = new QuestPreference(questPreferenceStorage());
    assert.deepEqual(reloadedAgain.value, { lights: true, compact: false });
  });

  // Verify PaperPresentation and QuestPanels wire QuestPreference properly
  const presentationSrc = readFileSync(
    new URL("../src/presentation/PaperPresentation.tsx", import.meta.url),
    "utf8",
  );
  const panelsSrc = readFileSync(
    new URL("../src/presentation/QuestPanels.tsx", import.meta.url),
    "utf8",
  );
  assert.match(presentationSrc, /new QuestPreference\(questPreferenceStorage\(\)\)/);
  assert.match(presentationSrc, /questPreference\.toggleGuide\(performance\.now\(\)\)/);
  assert.match(presentationSrc, /questPreference\.toggleCompact\(\)/);
  assert.match(panelsSrc, /data-player-compact=\{compact \? "" : undefined\}/);
});

test("T-EDG-009 negative guard: unavailable or throwing localStorage degrades safely to in-memory state without crashing", () => {
  // Case A: localStorage getter throws SecurityError (private mode / opaque iframe)
  withPatchedLocalStorage(
    {
      get() {
        throw new Error("SecurityError: localStorage access denied");
      },
    },
    () => {
      assert.equal(questPreferenceStorage(), null);
      const pref = new QuestPreference(questPreferenceStorage());
      assert.deepEqual(pref.value, { lights: true, compact: false });
      assert.deepEqual(pref.toggleCompact(), { lights: true, compact: true });
      assert.deepEqual(pref.toggleGuide(100), { lights: false, compact: true });
      assert.equal(pref.toggleGuide(250), null, "200ms throttle still works in memory fallback");
      assert.deepEqual(pref.toggleGuide(300), { lights: true, compact: true });
    },
  );

  // Case B: broken / partial localStorage stub missing methods
  withPatchedLocalStorage({ value: {}, writable: true }, () => {
    assert.equal(questPreferenceStorage(), null);
  });

  // Case C: getItem & setItem both throw (QuotaExceededError / SecurityError)
  const hostileStorage: TaskStorage = {
    getItem() {
      throw new Error("SecurityError: getItem blocked");
    },
    setItem() {
      throw new Error("QuotaExceededError: setItem blocked");
    },
  };
  const memFallback = new QuestPreference(hostileStorage);
  assert.deepEqual(memFallback.value, { lights: true, compact: false });
  assert.deepEqual(memFallback.toggleGuide(50), { lights: false, compact: false });
  assert.equal(memFallback.toggleGuide(249.9), null);
  assert.deepEqual(memFallback.toggleGuide(250), { lights: true, compact: false });
  assert.deepEqual(memFallback.toggleCompact(), { lights: true, compact: true });
  assert.deepEqual(memFallback.value, { lights: true, compact: true });

  // Case D: corrupt / oversized / wrong-version stored payloads safely reset to defaults
  const corrupt = makeMemoryStorage();
  for (const payload of [
    "not-json{",
    JSON.stringify({ v: 2, lights: false, compact: true }),
    JSON.stringify({ v: 1, lights: "false", compact: true }),
    "x".repeat(200),
  ]) {
    corrupt.storage.setItem(QUEST_PREF_KEY, payload);
    assert.deepEqual(new QuestPreference(corrupt.storage).value, {
      lights: true,
      compact: false,
    });
  }
});
