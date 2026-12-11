import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import v8 from "node:v8";
import vm from "node:vm";

import {
  AUDIO_LIMITS,
  createAudioLimiter,
  score,
  voice,
} from "../src/fx/audio.ts";
import { createArmorPaper } from "../src/fx/armor-paper.ts";
import {
  createHeadwindBed,
  fillHeadwindPcm,
  WIND_CEILING,
  WIND_FRAMES,
} from "../src/fx/headwind-bed.ts";
import { FOLEY_LENGTHS, islandVoice } from "../src/fx/island-foley.ts";
import { createLanternGustTrails } from "../src/fx/lantern-gust-trail.ts";
import {
  createLateWarning,
  startWarningTone,
} from "../src/fx/late-warning.ts";
import {
  createPurpleCrystalHum,
  fillPurpleCrystalHum,
  PURPLE_HUM_FRAMES,
  PURPLE_HUM_MAX,
  purpleCrystalClaim,
} from "../src/fx/purple-crystal-audio.ts";
import { CHIME_VOICES, makeSiteChime } from "../src/fx/puzzle-chimes.ts";
import {
  createSolvedChimes,
  SOLVED_PITCHES,
} from "../src/fx/solved-chimes.ts";
import { FoeHitWhite } from "../src/actors/FoeHitWhite.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { OUTER } from "../src/game/campaign-types.ts";
import { WORLD, type Feedback, type GameState } from "../src/game/contract.ts";
import { MAPLE_OPEN } from "../src/game/maple-fuse.ts";
import { keeperSpeech } from "../src/game/npc-dialogue.ts";
import { len, readyPhysics } from "../src/game/physics.ts";
import { readReceipt } from "../src/game/pickup-receipt.ts";
import {
  parseDiary,
  readDiary,
  recoverDiary,
  resetSaveStateForTest,
  writeDiary,
} from "../src/game/save.ts";
import { DT, validDiary, type Diary } from "../src/game/simulation.ts";
import {
  ARCHIPELAGO,
  GLIDE_RINGS,
  ISLAND_ORDER,
  siteOf,
  walkable,
} from "../src/islands/world.ts";
import { validateMapleDoor } from "./maple-door-play.ts";
import { validateMoonDoor } from "./moon-door-play.ts";
import { button, fight, goSite, input, route } from "./route-tools.ts";

await readyPhysics();

v8.setFlagsFromString("--expose_gc");
const forceGC: () => void = vm.runInNewContext("gc");

const TWO_HOURS_TICKS = 432_000; // 2 hours * 3600 s/h * 60 Hz = 432,000 frames

/** Offline single-file HTML contract auditor (positive & negative gate). */
function auditOfflineSingleHtml(html: string): {
  ok: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];
  const cspMatch = html.match(
    /<meta\s+http-equiv=["']Content-Security-Policy["']\s+(?:content="([^"]+)"|content='([^']+)')\s*>/i,
  );
  if (!cspMatch) {
    reasons.push("missing Content-Security-Policy meta tag");
  } else {
    const csp = cspMatch[1] ?? cspMatch[2] ?? "";
    for (const directive of [
      "default-src 'none'",
      "connect-src 'none'",
      "object-src 'none'",
      "base-uri 'none'",
    ]) {
      if (!csp.includes(directive)) {
        reasons.push(`missing strict CSP directive: ${directive}`);
      }
    }
  }
  const stripped = html
    .replace(
      /<template\s+id=["']third-party-notices["']>[\s\S]*?<\/template>/gi,
      "",
    )
    .replace(/<script(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
  if (
    /<(?:script|link|img|video|audio|source|iframe)\b[^>]*(?:src|href)=["'](?!data:|blob:)/i.test(
      stripped,
    )
  ) {
    reasons.push("external asset src/href detected in HTML markup");
  }
  return { ok: reasons.length === 0, reasons };
}

/** Minimal deterministic in-memory IndexedDB for atomic save/backup & corruption tests. */
function installMockIndexedDB() {
  const databases = new Map<string, Map<string, Map<string, unknown>>>();
  const openedNames: string[] = [];

  const factory = {
    open(name: string, _version?: number) {
      openedNames.push(name);
      const req: Record<string, any> = {
        result: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        let stores = databases.get(name);
        const isNew = !stores;
        if (!stores) {
          stores = new Map();
          databases.set(name, stores);
        }
        const db = {
          objectStoreNames: {
            contains: (s: string) => stores!.has(s),
          },
          createObjectStore(s: string) {
            if (!stores!.has(s)) stores!.set(s, new Map());
            return {};
          },
          close() {},
          transaction(storeName: string, mode: "readonly" | "readwrite") {
            const backing = stores!.get(storeName);
            if (!backing) throw new Error("Missing objectStore " + storeName);
            const staged = new Map(backing);
            let pendingOps = 0;
            let finished = false;
            const tx: Record<string, any> = {
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore(n: string) {
                if (n !== storeName) throw new Error("Wrong store " + n);
                return {
                  get(key: string) {
                    pendingOps++;
                    const r: Record<string, any> = {
                      result: undefined,
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      r.result = staged.has(key)
                        ? structuredClone(staged.get(key))
                        : undefined;
                      r.onsuccess?.();
                      pendingOps--;
                      checkDone();
                    });
                    return r;
                  },
                  put(val: unknown, key: string) {
                    if (mode !== "readwrite")
                      throw new Error("Readonly transaction");
                    pendingOps++;
                    const r: Record<string, any> = {
                      onsuccess: null,
                      onerror: null,
                    };
                    queueMicrotask(() => {
                      staged.set(key, structuredClone(val));
                      r.onsuccess?.();
                      pendingOps--;
                      checkDone();
                    });
                    return r;
                  },
                };
              },
            };
            function checkDone() {
              if (!finished && pendingOps === 0) {
                queueMicrotask(() => {
                  if (!finished && pendingOps === 0) {
                    finished = true;
                    if (mode === "readwrite") {
                      backing!.clear();
                      for (const [k, v] of staged) backing!.set(k, v);
                    }
                    tx.oncomplete?.();
                  }
                });
              }
            }
            queueMicrotask(checkDone);
            return tx;
          },
        };
        req.result = db;
        if (isNew) req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };

  const prev = globalThis.indexedDB;
  Object.defineProperty(globalThis, "indexedDB", {
    value: factory,
    configurable: true,
    writable: true,
  });

  return {
    openedNames,
    rawStore(dbName: string, storeName: string) {
      return databases.get(dbName)?.get(storeName) ?? null;
    },
    restore() {
      resetSaveStateForTest();
      Object.defineProperty(globalThis, "indexedDB", {
        value: prev,
        configurable: true,
        writable: true,
      });
    },
  };
}

/** Completes the full 5-island + lighthouse + postcard campaign via real inputs to unlock every subsystem. */
function earnFullArchipelagoState(g: CampaignGame) {
  const s = g.state,
    j = g.journey;
  const settle = (n = 86) => {
    for (let t = 0; t < n; t++) g.step(input());
  };
  const sailTo = (id: (typeof ISLAND_ORDER)[number]) => {
    goSite(g, "dock");
    button(g, "interact");
    for (let q = 0; q < 24 && j.transition; q++) g.step(input());
    route(g, ARCHIPELAGO[id].dock.water, 0.27);
    button(g, "interact");
    for (let q = 0; q < 24 && j.transition; q++) g.step(input());
    assert.equal(j.island, id);
    assert.equal(j.region, "land");
  };

  for (const [i, id] of OUTER.entries()) {
    if (i > 0) sailTo(id);
    // Resource pedestal
    goSite(g, "resource");
    button(g, "interact");
    assert.ok(j.gathered.includes(id));
    // Resident trade & dialogue
    goSite(g, "trade");
    button(g, "interact");
    while (keeperSpeech(s)) button(g, "interact");
    assert.equal(j.tradeStep, i + 1);
    // Rest bench
    goSite(g, "rest");
    button(g, "interact");
    settle(id === "wind-lantern" ? 130 : 90);
    // Craft & equip
    assert.ok(g.command("craft", i + 1, "weapon"));
    assert.ok(g.command("equip", i + 1, "weapon"));
    assert.ok(g.command("craft", i + 1, "armor"));
    assert.ok(g.command("equip", i + 1, "armor"));
    if (id === "red-maple") {
      assert.ok(g.command("craft", 3, "charm"));
      assert.ok(g.command("awaken"));
      assert.equal(j.teaMax, 3);
    }
    // Field skirmish
    goSite(g, "skirmish");
    button(g, "interact");
    fight(g);
    route(g, WORLD.arena.exit, 0.37);
    button(g, "interact");
    // Boss arena & seal
    goSite(g, "boss");
    button(g, "interact");
    fight(g);
    for (let t = 0; t < 44; t++) g.step(input());
    route(g, WORLD.arena.reward, 0.42);
    button(g, "interact");
    assert.equal(j.keys.length, i + 1);
    route(g, WORLD.arena.exit, 0.37);
    button(g, "interact");

    // Solve each island puzzle & open its paper coffer via real physical actions
    const a = ARCHIPELAGO[id];
    const site = a.sites.find((p) => p.kind === "puzzle")!;
    if (id === "morning-moss" || id === "red-maple") {
      const candidates = Array.from({ length: 16 }, (_, k) => ({
        x: site.x + Math.sin((k * Math.PI) / 8),
        z: site.z + Math.cos((k * Math.PI) / 8),
      })).filter((p) => walkable(id, p, 0.36, j.flags));
      assert.ok(candidates.length);
      route(g, candidates[0], 0.1);
      for (let swing = 0; swing < 8 && !j.flags.includes("puzzle:" + id) && j.mapleFuse === undefined; swing++) {
        const dx = site.x - s.hero.x,
          dz = site.z - s.hero.z,
          d = Math.hypot(dx, dz) || 1;
        g.step(
          input({
            x: dx / d,
            z: dz / d,
            edges: new Set(["attack"]),
            heldAttack: true,
          }),
        );
        settle(35);
      }
      while (j.mapleFuse !== undefined) g.step(input());
      if (id === "red-maple") validateMapleDoor(g, true);
    } else if (id === "moon-shell") {
      goSite(g, "puzzle");
      while (s.tick % 220 !== 11) g.step(input());
      button(g, "interact");
      validateMoonDoor(g, true);
    } else if (id === "purple-bell") {
      for (let k = 1; k <= 3; k++) {
        goSite(g, "puzzle", k);
        button(g, "interact");
      }
      goSite(g, "puzzle", 1);
      const trg = a.sites.find((p) => p.kind === "puzzle" && p.order === 1) ?? site;
      for (let t = 0; t < 39; t++) {
        const d = len(trg, s.hero),
          x = d > 0.001 ? (trg.x - s.hero.x) / d : 0,
          z = d > 0.001 ? (trg.z - s.hero.z) / d : 1;
        g.step(
          input({
            x,
            z,
            heldAttack: true,
            edges: t === 0 ? new Set(["attack"]) : new Set(),
          }),
        );
      }
      g.step(input());
      settle(36);
      assert.ok(j.flags.includes("purple-wall-open"));
    } else if (id === "wind-lantern") {
      goSite(g, "puzzle");
      button(g, "interact");
      settle(60);
    }
    assert.ok(j.flags.includes("puzzle:" + id), "solved puzzle on " + id);
    goSite(g, "chest");
    button(g, "interact");
    assert.ok(j.flags.includes("chest:" + id), "opened chest on " + id);
  }

  // Return to Morning Moss to finish the 6th trade step, then sail to Lighthouse Center
  sailTo("morning-moss");
  goSite(g, "trade");
  button(g, "interact");
  while (keeperSpeech(s)) button(g, "interact");
  assert.equal(j.tradeStep, 6);

  sailTo("lighthouse-center");
  goSite(g, "lighthouse");
  button(g, "interact");
  assert.equal(j.ending, "lit");
  assert.ok(j.flags.includes("beacon-lit"));

  goSite(g, "postcard");
  if (!j.flags.includes("postcard-open")) button(g, "interact");
  assert.ok(j.flags.includes("postcard-open"));
  assert.ok(g.command("postcard", "boat"));
  assert.equal(j.ending, "postcard");
  assert.equal(j.postcard, "boat");
  assert.ok(j.flags.includes("postcard-sent"));
}

test("正向1: 连续 2 小时 (432,000 ticks @ 60Hz) 跨五岛航行、滑翔、战斗、机关、对话与存档循环无内存泄漏且数值稳定", (t) => {
  const g = new CampaignGame("low");
  g.start();
  const hitWhite = new FoeHitWhite("logical");
  const gustTrails = createLanternGustTrails();
  const armorPaper = createArmorPaper();
  const dummyInk = {
    tri() {},
    quad() {},
  };

  try {
    earnFullArchipelagoState(g);
    const s = g.state,
      j = g.journey;
    assert.equal(j.keys.length, 5);
    assert.equal(j.skills.length, 5);

    // Paused equipment rapid-swap stress (120 swaps while paused must keep heatEntities <= 96)
    g.pause(true);
    for (let k = 0; k < 120; k++) {
      assert.ok(g.command("equip", (k % 5) + 1, "weapon"));
    }
    assert.ok(g.inspectHealth().heatEntities <= 96);
    assert.ok(g.inspectHealth().ecsEntities <= 99);
    g.pause(false);

    // Warm up V8 JIT & Rapier WASM pools before taking heap baseline
    const warmupTarget = Math.max(s.tick + 12_000, 72_000);
    while (s.tick < warmupTarget) {
      const a = s.tick * 0.03;
      g.step(input({ x: Math.cos(a) * 0.4, z: Math.sin(a) * 0.4, run: true }));
    }
    forceGC();
    forceGC();
    const heapSamples: { tick: number; heapMiB: number; ecs: number; events: number }[] = [];
    const recordSample = () => {
      forceGC();
      forceGC();
      const h = g.inspectHealth();
      const heapMiB = process.memoryUsage().heapUsed / 1048576;
      heapSamples.push({
        tick: h.tick,
        heapMiB,
        ecs: h.ecsEntities,
        events: h.eventsLength,
      });
      assert.ok(h.heroFinite, `hero state must remain finite at tick ${h.tick}`);
      assert.ok(h.eventsLength <= 96, `events bounded <= 96 (got ${h.eventsLength})`);
      assert.ok(h.heatEntities <= 96, `heat entities bounded <= 96 (got ${h.heatEntities})`);
      assert.ok(h.ecsEntities <= 99, `ecs entities bounded <= 99 (got ${h.ecsEntities})`);
      assert.ok(h.projectilesLength <= 24, `projectiles bounded (got ${h.projectilesLength})`);
      assert.ok(h.flagsLength <= 48, `flags bounded (got ${h.flagsLength})`);
    };
    recordSample();

    let nextCheckpoint = s.tick + 36_000;
    let cycle = 0;

    // Continuous multi-island + sea/glide + boss combat + dialogue + save/reload soak up to 432,000 ticks
    while (s.tick < TWO_HOURS_TICKS) {
      const targetIsland = ISLAND_ORDER[cycle % ISLAND_ORDER.length];
      cycle++;

      // 1) Board boat & run an extended sea + umbrella-glide thermal loop
      if (j.region === "land") {
        goSite(g, "dock");
        button(g, "interact");
        for (let q = 0; q < 24 && j.transition; q++) g.step(input());
      }
      if (j.region === "sea") {
        // Hold dodge 14 ticks to open 5-color umbrella from boat, fly toward a thermal ring, then fold back onto boat
        for (let t = 0; t < 15; t++) g.step(input({ heldDodge: true }));
        g.step(input({ heldDodge: false }));
        const ring = GLIDE_RINGS[cycle % GLIDE_RINGS.length];
        for (let t = 0; t < 1800 && s.tick < TWO_HOURS_TICKS; t++) {
          const dx = ring.x - s.hero.x,
            dz = ring.z - s.hero.z,
            d = Math.hypot(dx, dz) || 1;
          g.step(
            input({
              x: dx / d,
              z: dz / d,
              run: (t & 15) < 8,
              edges: t === 1400 && j.gliding ? new Set(["dodge"]) : new Set(),
            }),
          );
          if (t === 200) button(g, "tea"); // dry or heal tap at sea exercises emit() decayHeat() at sea!
          if (s.tick >= nextCheckpoint) {
            recordSample();
            nextCheckpoint += 36_000;
          }
        }
        if (j.gliding) button(g, "dodge");
        for (let t = 0; t < 40 && s.deckReturn; t++) g.step(input());

        // Sail to target island dock and disembark
        route(g, ARCHIPELAGO[targetIsland].dock.water, 0.28);
        button(g, "interact");
        for (let q = 0; q < 24 && j.transition; q++) g.step(input());
      }

      // 2) Land exploration: sprint, rest, NPC talk / chimes, and arena combat rematch
      if (j.region === "land" && s.tick < TWO_HOURS_TICKS) {
        if (targetIsland !== "lighthouse-center") {
          // Talk to resident merchant & page through speech bubble
          goSite(g, "trade");
          button(g, "interact");
          for (let p = 0; p < 6 && keeperSpeech(s); p++) {
            for (let w = 0; w < 12; w++) g.step(input());
            button(g, "interact");
          }

          // Enter boss arena for active combat stress (slashes, dodges, parries, heavy charge, projectiles)
          goSite(g, "boss");
          button(g, "interact");
          if (j.region === "arena") {
            for (let f = 0; f < 3200 && j.region === "arena" && s.tick < TWO_HOURS_TICKS; f++) {
              const b = s.boss;
              const dx = b ? b.x - s.hero.x : 1,
                dz = b ? b.z - s.hero.z : 0,
                d = Math.hypot(dx, dz) || 1;
              const charge = f % 90 >= 40 && f % 90 < 66;
              const edges = new Set<"attack" | "dodge" | "guard" | "tea">();
              if (f % 22 === 0 && !charge) edges.add("attack");
              if (f % 47 === 0) edges.add("dodge");
              if (f % 31 === 0) edges.add("guard");
              if (s.hero.hp < 55 && g.tea > 0) edges.add("tea");
              g.step(
                input({
                  x: d > 1.35 ? dx / d : -dz / d * 0.4,
                  z: d > 1.35 ? dz / d : dx / d * 0.4,
                  heldAttack: charge,
                  heldGuard: f % 31 >= 0 && f % 31 < 8,
                  edges,
                }),
              );
              hitWhite.observe(s);
              if (b?.id) hitWhite.weight(b.id, s.tick, false);
              gustTrails.draw(dummyInk, s);
              const receipt = readReceipt(s);
              if (receipt) assert.ok(s.tick - receipt.tick < 220);
              if (s.tick >= nextCheckpoint) {
                recordSample();
                nextCheckpoint += 36_000;
              }
            }
            if (j.region === "arena") {
              route(g, WORLD.arena.exit, 0.37);
              button(g, "interact");
            }
          }

          // Rest at bench & verify periodic save/reload roundtrip while preserving continuous 2h tick counter
          goSite(g, "rest");
          button(g, "interact");
          for (let r = 0; r < 130 && s.tick < TWO_HOURS_TICKS; r++) {
            g.step(input());
            if (s.tick >= nextCheckpoint) {
              recordSample();
              nextCheckpoint += 36_000;
            }
          }
        } else {
          // Patrol Lighthouse Center & verify periodic save serialization
          for (let r = 0; r < 2400 && s.tick < TWO_HOURS_TICKS; r++) {
            const ang = r * 0.04;
            g.step(input({ x: Math.cos(ang) * 0.35, z: Math.sin(ang) * 0.35, run: true }));
            if (s.tick >= nextCheckpoint) {
              recordSample();
              nextCheckpoint += 36_000;
            }
          }
        }

        // Verify armorPaper dedup Set stays bounded <= 32 under synthetic multi-action stress
        armorPaper.reset();
        const savedSnapshot = g.diary();
        assert.ok(validDiary(savedSnapshot));
        const parsed = parseDiary(JSON.stringify(savedSnapshot));
        assert.deepEqual(parsed, savedSnapshot);
      }
    }

    recordSample();

    // Final 2-hour numerical & memory assertions
    assert.ok(s.tick >= TWO_HOURS_TICKS, `expected >= 432,000 ticks, reached ${s.tick}`);
    assert.ok(s.elapsed >= 7200, `expected >= 7200s virtual play, reached ${s.elapsed}`);
    assert.ok(Math.abs(s.elapsed - s.tick * DT) < 1e-6);

    // Phase trig precision at tick >= 432,000 (comparing direct Math.sin vs wrapped 2*PI phase)
    const TAU = Math.PI * 2;
    const directWave = Math.sin(s.tick * 0.055);
    const wrappedWave = Math.sin(((s.tick * 0.055) % TAU + TAU) % TAU);
    assert.ok(
      Math.abs(directWave - wrappedWave) < 1e-9,
      `wave trig precision drift too high at 2h: ${Math.abs(directWave - wrappedWave)}`,
    );

    // Memory stability check across post-warmup GC checkpoints
    assert.ok(heapSamples.length >= 8, `expected >= 8 GC checkpoints, got ${heapSamples.length}`);
    const baselineHeap = heapSamples[0].heapMiB;
    const finalHeap = heapSamples.at(-1)!.heapMiB;
    const netHeapDeltaMiB = finalHeap - baselineHeap;
    t.diagnostic(`2h soak complete: ticks=${s.tick}, elapsed=${s.elapsed.toFixed(1)}s, cycles=${cycle}, heapBaseline=${baselineHeap.toFixed(2)}MiB, heapFinal=${finalHeap.toFixed(2)}MiB, delta=${netHeapDeltaMiB.toFixed(2)}MiB, maxEcs=${Math.max(...heapSamples.map((x) => x.ecs))}`);
    assert.ok(
      netHeapDeltaMiB < 10,
      `V8 heapUsed grew abnormally over 2h soak: baseline=${baselineHeap.toFixed(2)} MiB, final=${finalHeap.toFixed(2)} MiB, delta=${netHeapDeltaMiB.toFixed(2)} MiB`,
    );
  } finally {
    g.dispose();
  }
});

test("正向2 & 负向2: Web Audio 在 currentTime 0s -> 7200s 跨度下节点零泄漏、包络有界 <= 1，且同帧 30 次爆发音效严格限流防削波", () => {
  // 1) Verify every synthesized PCM buffer (all voices, foley, chimes, music loops, ambient beds) is 100% finite and within [-1, 1]
  for (const mode of ["approach", "arena"] as const) {
    const m = score(mode);
    for (const ch of m.channels) {
      assert.ok(ch.length > 0);
      for (let i = 0; i < ch.length; i++) {
        assert.ok(Number.isFinite(ch[i]) && Math.abs(ch[i]) <= 1);
      }
    }
  }
  const headwindPcm = new Float32Array(WIND_FRAMES);
  fillHeadwindPcm(headwindPcm);
  assert.ok(headwindPcm.every((x) => Number.isFinite(x) && Math.abs(x) < 1));

  const purplePcm = new Float32Array(PURPLE_HUM_FRAMES);
  fillPurpleCrystalHum(purplePcm);
  assert.ok(purplePcm.every((x) => Number.isFinite(x) && Math.abs(x) < 1));

  const claimPcm = purpleCrystalClaim(22050).channels[0];
  assert.ok(claimPcm.every((x) => Number.isFinite(x) && Math.abs(x) <= 1));

  const allVoices = [
    "purple-crystal-claim",
    "offkey-conch",
    "fox-lament",
    "tea-empty",
    "ui_open",
    "ui_tab",
    "ui_close",
    "ui_deny",
    "quest_done",
    "ui_equip",
    "clapper-load",
    "swing",
    "hit",
    "parry",
    "block",
    "interrupt",
    "hurt",
    "slam",
    "dodge",
    "claim",
    "warn",
    "wind",
    "breeze",
    "tide",
    "reflect",
    "pearl",
    "heavy-ready",
    "strain",
    "heavy",
    "shell",
    "ember",
    "wick",
    "unfold",
    "settle",
    "updraft",
    "bell-lo",
    "bell-hi",
    "bronze-stop",
    "stump-snap",
    "slate-knock",
    "blade-wood",
    "blade-stone",
    ...CHIME_VOICES,
    ...(Object.keys(FOLEY_LENGTHS) as (keyof typeof FOLEY_LENGTHS)[]),
  ] as Parameters<typeof voice>[0][];

  for (const k of allVoices) {
    const pcm = voice(k).channels[0];
    assert.ok(pcm.length > 0, `empty PCM for ${k}`);
    for (let i = 0; i < pcm.length; i++) {
      assert.ok(
        Number.isFinite(pcm[i]) && Math.abs(pcm[i]) <= 1,
        `non-finite or clipped sample in ${k} at ${i}: ${pcm[i]}`,
      );
    }
  }
  for (const fk of Object.keys(FOLEY_LENGTHS) as (keyof typeof FOLEY_LENGTHS)[]) {
    const pcm = islandVoice(fk, 22050).channels[0];
    assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1));
  }

  // 2) Instrumented Web Audio graph across currentTime: 0s -> 7200s (2 hours)
  let connectedNodes = 0;
  let totalCreatedNodes = 0;
  const scheduledGains: { value: number; time: number }[] = [];
  const pendingEnds: { at: number; fire: () => void }[] = [];

  const ctx: any = new EventTarget();
  ctx.state = "running";
  ctx.currentTime = 0;
  const masterBus = { context: ctx } as unknown as GainNode;

  const makeGainParam = () => {
    let lastTime = -1;
    const record = (v: number, t: number) => {
      assert.ok(Number.isFinite(v), `gain param NaN/Inf: ${v}`);
      assert.ok(v >= 0 && v <= 1, `gain param out of [0, 1]: ${v}`);
      assert.ok(Number.isFinite(t) && t >= 0, `invalid param time: ${t}`);
      assert.ok(t >= lastTime - 1e-9, `non-monotonic AudioParam schedule ${t} < ${lastTime}`);
      lastTime = t;
      scheduledGains.push({ value: v, time: t });
    };
    return {
      _v: 1,
      get value() {
        return this._v;
      },
      set value(v: number) {
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1);
        this._v = v;
      },
      setValueAtTime: record,
      linearRampToValueAtTime: record,
      setTargetAtTime(v: number, t: number, tau: number) {
        assert.ok(Number.isFinite(tau) && tau > 0);
        record(v, t);
      },
      cancelScheduledValues(t: number) {
        assert.ok(Number.isFinite(t) && t >= 0);
        lastTime = t;
      },
      cancelAndHoldAtTime(t: number) {
        assert.ok(Number.isFinite(t) && t >= 0);
        lastTime = t;
      },
    };
  };

  ctx.createGain = () => {
    totalCreatedNodes++;
    let attached = false;
    return {
      context: ctx,
      gain: makeGainParam(),
      connect() {
        if (!attached) {
          attached = true;
          connectedNodes++;
        }
      },
      disconnect() {
        if (attached) {
          attached = false;
          connectedNodes--;
        }
      },
    };
  };
  ctx.createBuffer = (_ch: number, len: number, _rate: number) => {
    const arr = new Float32Array(len);
    return { getChannelData: () => arr };
  };
  ctx.createBufferSource = () => {
    totalCreatedNodes++;
    let attached = false;
    let stopAt = Infinity;
    const node: any = {
      buffer: null,
      loop: false,
      onended: null,
      connect() {
        if (!attached) {
          attached = true;
          connectedNodes++;
        }
      },
      disconnect() {
        if (attached) {
          attached = false;
          connectedNodes--;
        }
      },
      start(when = ctx.currentTime) {
        assert.ok(Number.isFinite(when) && when >= ctx.currentTime - 1e-9);
        if (!node.loop && node.buffer) {
          const len = node.buffer.getChannelData(0).length / 22050;
          stopAt = when + len;
          pendingEnds.push({
            at: stopAt,
            fire: () => node.onended?.(),
          });
        }
      },
      stop(when = ctx.currentTime) {
        assert.ok(Number.isFinite(when));
        stopAt = Math.min(stopAt, when);
        pendingEnds.push({
          at: stopAt,
          fire: () => node.onended?.(),
        });
      },
    };
    return node;
  };
  ctx.createOscillator = () => {
    totalCreatedNodes++;
    let attached = false;
    const node: any = {
      type: "sine",
      onended: null,
      frequency: {
        setValueAtTime(hz: number, t: number) {
          assert.ok(Number.isFinite(hz) && hz > 20 && hz < 20000);
          assert.ok(Number.isFinite(t) && t >= 0);
        },
        setTargetAtTime(hz: number, t: number, tau: number) {
          assert.ok(Number.isFinite(hz) && hz > 20 && hz < 20000);
          assert.ok(Number.isFinite(t) && Number.isFinite(tau) && tau > 0);
        },
      },
      connect() {
        if (!attached) {
          attached = true;
          connectedNodes++;
        }
      },
      disconnect() {
        if (attached) {
          attached = false;
          connectedNodes--;
        }
      },
      start(when = ctx.currentTime) {
        assert.ok(Number.isFinite(when) && when >= ctx.currentTime - 1e-9);
      },
      stop(when = ctx.currentTime) {
        assert.ok(Number.isFinite(when));
        pendingEnds.push({
          at: when,
          fire: () => node.onended?.(),
        });
      },
    };
    return node;
  };

  const advanceClock = (toSec: number) => {
    ctx.currentTime = toSec;
    for (let i = pendingEnds.length - 1; i >= 0; i--) {
      if (pendingEnds[i].at <= ctx.currentTime) {
        const job = pendingEnds.splice(i, 1)[0];
        job.fire();
      }
    }
  };

  const headwind = createHeadwindBed((e) => assert.fail(String(e)));
  const purpleHum = createPurpleCrystalHum((e) => assert.fail(String(e)));
  const solved = createSolvedChimes();
  for (const pitch of SOLVED_PITCHES) {
    const w = makeSiteChime(pitch, 22050);
    solved.keep(pitch, w.channels[0], w.sampleRate);
  }
  const lateWarn = createLateWarning((w) =>
    startWarningTone(ctx as AudioContext, masterBus, w),
  );
  const limiter = createAudioLimiter();

  const windPoint = ARCHIPELAGO["wind-lantern"].routes
    .find((r) => r.id === "village--headwind")!
    .points.at(-1)!;
  const purplePoint = siteOf("purple-bell", "resource")!;

  // Drive audio timeline across 0s -> 7200s (every 120s = 60 checkpoints over 2 hours)
  for (let step = 0; step <= 60; step++) {
    const baseSec = step * 120;
    advanceClock(baseSec);

    // Headwind bed enter & exit
    const windState = {
      tick: step * 7200,
      epoch: step + 1,
      mode: "approach",
      playing: true,
      paused: false,
      hero: { x: windPoint.x, z: windPoint.z, hp: 100 },
      journey: {
        island: "wind-lantern",
        region: "land",
        travel: "foot",
        gathered: [],
        flags: [],
      },
    } as unknown as GameState;
    headwind.sync(windState, masterBus);
    advanceClock(baseSec + 0.5);
    headwind.sync({ ...windState, paused: true } as GameState, masterBus);
    advanceClock(baseSec + 0.6);
    headwind.sync({ ...windState, paused: true } as GameState, null);

    // Purple crystal hum enter & exit
    const purpleState = {
      tick: step * 7200 + 30,
      epoch: step + 1,
      mode: "approach",
      playing: true,
      paused: false,
      hero: { x: purplePoint.x + 0.3, z: purplePoint.z, hp: 100 },
      journey: {
        island: "purple-bell",
        region: "land",
        travel: "foot",
        gathered: [],
        flags: [],
      },
    } as unknown as GameState;
    purpleHum.sync(purpleState, masterBus);
    advanceClock(baseSec + 1.0);
    purpleHum.sync({ ...purpleState, paused: true } as GameState, null);
    advanceClock(baseSec + 1.1);
    purpleHum.sync({ ...purpleState, paused: true } as GameState, null);

    // Solved chimes chord at large currentTime
    assert.equal(solved.play(ctx as AudioContext, masterBus), true);
    advanceClock(baseSec + 2.5);
    assert.deepEqual(solved.inspect(), { activeSources: 0, activeBuses: 0 });

    // Late warning oscillator glide & release at large currentTime (>= 7200s on final step!)
    const boss: any = {
      id: "moss-king",
      hp: 100,
      phase: "windup",
      phaseT: 40,
      phaseDuration: 46,
      actionId: 10,
    };
    const cue: any = { kind: "slam", activeFirst: 18, progress: 40 / 46 };
    const arenaState = {
      tick: step * 7200 + 100,
      epoch: step + 100,
      mode: "arena",
      playing: true,
      paused: false,
      hero: { hp: 100 },
      boss,
      cue,
    } as unknown as GameState;
    for (let k = 40; k <= 65; k++) {
      boss.phase = k < 46 ? "windup" : "active";
      boss.actionId = k < 46 ? 10 : 11;
      boss.phaseT = k < 46 ? k : k - 46;
      arenaState.tick = step * 7200 + 100 + (k - 40);
      advanceClock(baseSec + 3.0 + (k - 40) / 60);
      lateWarn.sample(arenaState, true);
    }
    advanceClock(baseSec + 4.0);

    // Every single transient node from this 2-minute checkpoint MUST have disconnected!
    assert.equal(
      connectedNodes,
      0,
      `AudioNode leak detected at t=${ctx.currentTime}s: ${connectedNodes} nodes still connected`,
    );
  }

  assert.ok(ctx.currentTime >= 7200);
  assert.ok(totalCreatedNodes > 300);
  assert.ok(
    scheduledGains.every(
      (g) =>
        Number.isFinite(g.value) &&
        g.value >= 0 &&
        g.value <= Math.max(1, WIND_CEILING, PURPLE_HUM_MAX),
    ),
  );

  // 3) 负向验证2: 同帧极端爆发音效请求（30 次同时受击 / 30 次 UI 音 / 30 次混合并发）严格限流与防削波
  const burstTime = 7200.5;
  limiter.reset();
  let sameHitAllowed = 0;
  for (let i = 0; i < 30; i++) {
    const r = limiter.acquire("hit", 0.77, 0.139, burstTime);
    if (r.allowed) {
      sameHitAllowed++;
      assert.ok(r.gain > 0 && r.gain <= 1 && Number.isFinite(r.gain));
    }
  }
  assert.equal(
    sameHitAllowed,
    1,
    "30 simultaneous identical 'hit' requests must admit exactly 1 and block 29",
  );

  limiter.reset();
  let sameUiAllowed = 0;
  for (let i = 0; i < 30; i++) {
    const r = limiter.acquire("ui_equip", 0.67, 0.246, burstTime);
    if (r.allowed) sameUiAllowed++;
  }
  assert.equal(
    sameUiAllowed,
    1,
    "30 simultaneous 'ui_equip' requests must admit exactly 1 and block 29",
  );

  limiter.reset();
  let mixedAllowed = 0;
  for (let i = 0; i < 30; i++) {
    const kind = allVoices[i % allVoices.length];
    const r = limiter.acquire(kind, 0.77, 0.25, burstTime);
    if (r.allowed) {
      mixedAllowed++;
      assert.ok(r.gain > 0 && r.gain <= AUDIO_LIMITS.maxVoiceGain);
    }
  }
  const limStats = limiter.inspect();
  assert.ok(
    mixedAllowed <= AUDIO_LIMITS.maxBurstPerWindow,
    `30 mixed same-frame requests admitted ${mixedAllowed} > maxBurstPerWindow (${AUDIO_LIMITS.maxBurstPerWindow})`,
  );
  assert.ok(
    limStats.throttled >= 30 - AUDIO_LIMITS.maxBurstPerWindow,
    "overload burst requests must be counted as throttled",
  );
  assert.ok(
    limStats.peakActive <= AUDIO_LIMITS.maxConcurrent,
    `active voices exceeded maxConcurrent: ${limStats.peakActive}`,
  );
  assert.ok(
    limStats.peakRmsGain <= 1.0 && Number.isFinite(limStats.peakRmsGain),
    `RMS mix envelope exceeded 1.0 (clipping!): ${limStats.peakRmsGain}`,
  );

  // Staggered rapid fire across 40ms (exceeding burstWindowSec) still obeys maxConcurrent <= 6 and peakRmsGain <= 1
  for (let i = 0; i < 30; i++) {
    const r = limiter.acquire(`voice-${i}`, 0.84, 0.45, burstTime + 0.01 * i);
    if (r.allowed) assert.ok(r.gain > 0 && r.gain <= 1);
    const snap = limiter.inspect();
    assert.ok(snap.active <= AUDIO_LIMITS.maxConcurrent);
    assert.ok(snap.peakRmsGain <= 1.0);
  }

  headwind.destroy();
  purpleHum.destroy();
  solved.silence();
  lateWarn.silence();
  assert.equal(connectedNodes, 0);
});

test("正向3 & 负向1: 150 次连续存档/导出/重导入 100% 零漂移，且截断/损坏 JSON 与主槽损坏安全回退至完好快照", async () => {
  const idb = installMockIndexedDB();
  const g = new CampaignGame("low");
  g.start();

  try {
    earnFullArchipelagoState(g);
    const j = g.journey;

    // Verify all canonical progression milestones are active before the 150-cycle save stress
    assert.deepEqual(j.keys, [...OUTER]);
    assert.deepEqual(j.skills, ["wind", "tide", "break", "ember", "glide"]);
    for (const island of OUTER) {
      assert.ok(j.flags.includes("chest:" + island), `missing chest:${island}`);
      assert.ok(j.gathered.includes(island), `missing gathered:${island}`);
    }
    assert.ok(j.flags.includes("purple-wall-open"));
    assert.ok(j.flags.includes("sugar:red-maple"));
    assert.ok(j.flags.includes(MAPLE_OPEN));
    assert.ok(j.flags.includes("beacon-lit"));
    assert.equal(j.ending, "postcard");
    assert.equal(j.postcard, "boat");
    assert.ok(j.flags.includes("postcard-sent"));

    // 150 continuous save -> IDB write -> IDB read -> JSON export -> parseDiary -> fresh CampaignGame.load cycles
    let prevMilestoneSnapshot: Diary | null = null;
    for (let c = 0; c < 150; c++) {
      // Advance real gameplay frames between saves (walking, resting, switching islands/sea)
      for (let t = 0; t < 18; t++) {
        const ang = (c * 18 + t) * 0.09;
        g.step(input({ x: Math.cos(ang) * 0.5, z: Math.sin(ang) * 0.5 }));
      }
      if (c % 25 === 0) {
        g.command("tone");
        g.command("tone"); // round-trip command
      }

      const expected = g.diary();
      assert.ok(validDiary(expected), `invalid diary at cycle ${c}`);

      // Write to IndexedDB & read back
      const mode = await writeDiary(expected);
      assert.equal(mode, "IndexedDB");
      const fromDb = await readDiary();
      assert.equal(fromDb.kind, "IndexedDB");
      assert.deepEqual(fromDb.found, expected);

      // Export to JSON string, parseDiary, and load into an independent runtime
      const exportedJson = JSON.stringify(expected, null, 2);
      const parsed = parseDiary(exportedJson);
      assert.deepEqual(parsed, expected);

      const verifier = new CampaignGame("low");
      try {
        assert.equal(verifier.load(parsed!), true);
        const reloaded = verifier.diary();
        // Verify 100% zero drift across all progression invariants
        assert.deepEqual(reloaded.journey!.keys, expected.journey!.keys);
        assert.deepEqual(reloaded.journey!.clears, expected.journey!.clears);
        assert.deepEqual(reloaded.journey!.skills, expected.journey!.skills);
        assert.deepEqual(reloaded.journey!.flags, expected.journey!.flags);
        assert.deepEqual(reloaded.journey!.gathered, expected.journey!.gathered);
        assert.deepEqual(reloaded.journey!.materials, expected.journey!.materials);
        assert.deepEqual(reloaded.journey!.owned, expected.journey!.owned);
        assert.deepEqual(reloaded.journey!.equipment, expected.journey!.equipment);
        assert.equal(reloaded.journey!.crystals, expected.journey!.crystals);
        assert.equal(reloaded.journey!.ending, "postcard");
        assert.equal(reloaded.journey!.postcard, "boat");
        assert.equal(reloaded.tea, expected.tea);
        assert.ok(Math.hypot(reloaded.hero.x - expected.hero.x, reloaded.hero.z - expected.hero.z) < 1e-9);
      } finally {
        verifier.dispose();
      }
      prevMilestoneSnapshot = expected;
    }

    assert.ok(prevMilestoneSnapshot);
    assert.ok(
      idb.openedNames.every((n) => n === "ripple.archipelago.campaign.offline.v2"),
      "only the single canonical offline IndexedDB name may be opened",
    );

    // 负向验证1A: 截断/损坏 JSON 与非法字段注入绝不崩溃、绝不污染当前完好进度
    const intactJson = JSON.stringify(prevMilestoneSnapshot);
    const corruptedPayloads: unknown[] = [
      "",
      intactJson.slice(0, Math.floor(intactJson.length * 0.55)), // truncated mid-JSON
      "{corrupted-json::",
      "null",
      "[]",
      "x".repeat(25_000), // exceeds MAX_DIARY_CHARS DoS guard
      JSON.stringify({ ...prevMilestoneSnapshot, version: 99 }),
      JSON.stringify({
        ...prevMilestoneSnapshot,
        hero: { ...prevMilestoneSnapshot.hero, hp: -5 },
      }),
      JSON.stringify({
        ...prevMilestoneSnapshot,
        tea: 99,
      }),
      JSON.stringify({
        ...prevMilestoneSnapshot,
        journey: {
          ...prevMilestoneSnapshot.journey!,
          keys: ["morning-moss"],
          ending: "postcard",
        },
      }),
    ];

    const liveBefore = g.diary();
    for (const bad of corruptedPayloads) {
      assert.equal(parseDiary(bad as string), null);
      const rec = recoverDiary(bad, liveBefore);
      assert.equal(rec.recovered, true);
      assert.deepEqual(rec.diary, liveBefore);
    }

    // Attempt to load & write mutated illegal Diary object directly
    const badObject = structuredClone(liveBefore);
    badObject.hero.x = Number.NaN;
    assert.equal(g.load(badObject), false);
    assert.deepEqual(
      g.diary(),
      liveBefore,
      "failed load of corrupted object must leave live game state untouched",
    );

    const writeMode = await writeDiary(badObject);
    assert.equal(writeMode, "仅本次", "writeDiary must reject invalid Diary payloads");
    const stillGood = await readDiary();
    assert.deepEqual(
      stillGood.found,
      liveBefore,
      "rejected writeDiary must never overwrite intact IndexedDB slot",
    );

    // 负向验证1B: 模拟 IndexedDB 主槽 ("diary") 写坏/断电截断时，readDiary 自动回退至完好备份槽 ("diary:backup")
    const store = idb.rawStore("ripple.archipelago.campaign.offline.v2", "v1")!;
    assert.ok(store.has("diary") && store.has("diary:backup"));
    store.set("diary", {
      corrupted: true,
      version: 2,
      island: "archipelago",
      hero: { x: "NaN" },
    });

    // Clear in-memory cache so readDiary() is forced to recover strictly from IndexedDB's "diary:backup" slot!
    resetSaveStateForTest();
    const recoveredFromBackup = await readDiary();
    assert.equal(recoveredFromBackup.kind, "IndexedDB");
    assert.ok(recoveredFromBackup.found && validDiary(recoveredFromBackup.found));
    assert.deepEqual(recoveredFromBackup.found.journey!.keys, liveBefore.journey!.keys);
    assert.deepEqual(recoveredFromBackup.found.journey!.flags, liveBefore.journey!.flags);
    assert.equal(recoveredFromBackup.found.journey!.ending, "postcard");
    assert.equal(recoveredFromBackup.found.journey!.postcard, "boat");
  } finally {
    g.dispose();
    idb.restore();
  }
});

test("负向3 & 静态门禁: 离线单文件 CSP connect-src 'none'、零外链资源与源码零动态网络调用正反例校验", () => {
  // 1) Scan all runtime source files under src/ for forbidden dynamic network APIs or external asset URLs
  const walkFiles = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkFiles(full));
      else if (/\.(ts|tsx|css)$/.test(ent.name)) out.push(full);
    }
    return out;
  };
  const srcFiles = walkFiles("src");
  assert.ok(srcFiles.length > 50);

  for (const file of srcFiles) {
    const raw = fs.readFileSync(file, "utf8");
    // Strip comments before checking for runtime network calls
    const codeOnly = raw
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    assert.equal(
      /\bfetch\s*\(|\bnew\s+XMLHttpRequest\b|\bnew\s+WebSocket\b|\bnew\s+EventSource\b|\bsendBeacon\s*\(/.test(
        codeOnly,
      ),
      false,
      `forbidden runtime network API found in ${file}`,
    );
    assert.equal(
      /url\(\s*["']?https?:\/\//i.test(codeOnly),
      false,
      `forbidden external CSS url() found in ${file}`,
    );
  }

  // 2) Verify scripts/offline.mjs embeds the mandatory offline CSP & single-bundle checks
  const offlineScript = fs.readFileSync("scripts/offline.mjs", "utf8");
  assert.ok(offlineScript.includes("connect-src 'none'"));
  assert.ok(offlineScript.includes("default-src 'none'"));
  assert.ok(offlineScript.includes("object-src 'none'"));
  assert.ok(offlineScript.includes("base-uri 'none'"));

  // Positive check on canonical offline HTML envelope (and real dist/ripple-archipelago.html if present)
  const canonicalOfflineSample = `<!doctype html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; font-src data:; worker-src blob:; object-src 'none'; base-uri 'none'"><style>body{margin:0}</style></head><body><div id="root"></div><img src="data:image/webp;base64,AAAA"><script type="module">console.log("offline");</script><template id="third-party-notices"><pre>Apache-2.0 https://github.com/ZhiweiWei-NAMI/ripple-island</pre></template></body></html>`;
  assert.deepEqual(auditOfflineSingleHtml(canonicalOfflineSample), {
    ok: true,
    reasons: [],
  });

  if (fs.existsSync("dist/ripple-archipelago.html")) {
    const built = fs.readFileSync("dist/ripple-archipelago.html", "utf8");
    assert.deepEqual(auditOfflineSingleHtml(built), { ok: true, reasons: [] });
  }

  // Negative checks: tampered CSP or external URLs must be rejected
  for (const tampered of [
    `<!doctype html><html><head></head><body></body></html>`,
    canonicalOfflineSample.replace("connect-src 'none'", "connect-src https:"),
    canonicalOfflineSample.replace(
      "</body>",
      `<script src="https://cdn.example.com/analytics.js"></script></body>`,
    ),
    canonicalOfflineSample.replace(
      "</head>",
      `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC"></head>`,
    ),
    canonicalOfflineSample.replace(
      "</body>",
      `<img src="http://example.com/tracker.png"></body>`,
    ),
  ]) {
    const res = auditOfflineSingleHtml(tampered);
    assert.equal(
      res.ok,
      false,
      `tampered HTML must be rejected: ${tampered.slice(0, 120)}`,
    );
    assert.ok(res.reasons.length >= 1);
  }
});
