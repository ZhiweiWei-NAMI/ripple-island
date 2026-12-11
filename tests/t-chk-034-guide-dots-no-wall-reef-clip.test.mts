import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ARCHIPELAGO,
  SEA_REEFS,
  dist,
  sailable,
  walkable,
  type IslandId,
  type WorldPoint as P,
} from "../src/islands/world.ts";
import type { GameState } from "../src/game/contract.ts";
import type { Goal } from "../src/presentation/quest.ts";
import {
  chartPath,
  guideBeads,
  prepareGuide,
  segmentClear,
  spaceFor,
  type PlanSpace,
} from "../src/presentation/quest-path.ts";
import { clearTrail, readTrail, setTrail } from "../src/presentation/trail-link.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

function makeState(
  hero: P,
  region: "land" | "sea",
  island: IslandId,
  flags: string[] = [],
): GameState {
  return {
    hero,
    journey: { region, island, flags },
  } as unknown as GameState;
}

function assertDenseClear(
  points: readonly P[],
  legal: (p: P) => boolean,
  label: string,
  step = 0.01,
) {
  assert.ok(points.length >= 2, `${label}: expected at least 2 points`);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const samples = Math.max(1, Math.ceil(dist(a, b) / step));
    for (let k = 0; k <= samples; k++) {
      const t = k / samples;
      const q = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      assert.ok(
        legal(q),
        `${label}: obstacle clip on segment ${i - 1}->${i} at t=${t.toFixed(3)} (${q.x.toFixed(2)}, ${q.z.toFixed(2)})`,
      );
    }
  }
}

test("T-CHK-034 (positive - land): ground guide dots curve along walkable roads across all 5 outer islands without clipping walls or pillars", () => {
  const cases: Array<{ island: IslandId; siteId: string; optional?: boolean }> = [
    { island: "morning-moss", siteId: "boss" },
    { island: "morning-moss", siteId: "trade", optional: true },
    { island: "moon-shell", siteId: "puzzle", optional: true },
    { island: "moon-shell", siteId: "boss" },
    { island: "purple-bell", siteId: "puzzle-1", optional: true },
    { island: "purple-bell", siteId: "boss" },
    { island: "red-maple", siteId: "puzzle", optional: true },
    { island: "red-maple", siteId: "boss" },
    { island: "wind-lantern", siteId: "boss" },
    { island: "wind-lantern", siteId: "puzzle", optional: true },
  ];

  for (const { island, siteId, optional } of cases) {
    const isl = ARCHIPELAGO[island];
    const start = isl.dock.land;
    const site = isl.sites.find((s) => s.id === siteId);
    assert.ok(site, `missing site ${siteId} on ${island}`);

    const goal: Goal = {
      id: `t-chk-034:${island}:${siteId}`,
      title: "",
      instruction: "",
      island,
      region: "land",
      target: site,
      reach: site.reach || 0.8,
      optional,
    };
    const env = spaceFor(makeState(start, "land", island, []), goal);
    assert.ok(env, `spaceFor returned null for ${island}:${siteId}`);

    const spine = chartPath(start, site, (site.reach || 0.8) * 0.84, env);
    assert.ok(
      spine.length >= 2,
      `${island}:${siteId} should produce a valid multi-segment or clear land path`,
    );

    const line = prepareGuide(spine, env, 0.69);
    const beads = guideBeads(line, start, 0.69, 18, env);
    assert.ok(beads.length >= 2, `${island}:${siteId} should emit visible ground guide beads`);

    const legal = (p: P) => walkable(island, p, 0.32, []);
    assertDenseClear(spine, legal, `${island}:${siteId} spine`);
    assertDenseClear(line.points, legal, `${island}:${siteId} rounded guide`);
    assertDenseClear([start, ...beads], legal, `${island}:${siteId} visible beads`);

    for (let i = 1; i < spine.length; i++) {
      assert.equal(
        env.lead!(spine[i - 1], spine[i]),
        true,
        `${island}:${siteId} spine segment ${i - 1}->${i} failed continuous env.lead check`,
      );
    }
    const chain = [start, ...beads];
    for (let i = 1; i < chain.length; i++) {
      assert.equal(
        env.lead!(chain[i - 1], chain[i]),
        true,
        `${island}:${siteId} bead chord ${i - 1}->${i} failed continuous env.lead check`,
      );
    }
  }
});

test("T-CHK-034 (positive - sea): sea guide dots route around islands and SEA_REEFS and reject reef-grazing shortcuts", () => {
  const seaPairs: Array<[IslandId, IslandId]> = [
    ["wind-lantern", "lighthouse-center"],
    ["morning-moss", "moon-shell"],
    ["moon-shell", "purple-bell"],
    ["purple-bell", "red-maple"],
    ["red-maple", "wind-lantern"],
    ["wind-lantern", "morning-moss"],
  ];

  for (const [fromId, toId] of seaPairs) {
    const start = ARCHIPELAGO[fromId].dock.water;
    const target = ARCHIPELAGO[toId].dock.water;
    const goal: Goal = {
      id: `sail:${toId}`,
      title: "",
      instruction: "",
      island: toId,
      region: "sea",
      target,
      reach: 0.65,
    };
    const env = spaceFor(makeState(start, "sea", fromId), goal);
    assert.ok(env, `sea spaceFor failed for ${fromId}->${toId}`);

    const spine = chartPath(start, target, 0.65 * 0.84, env);
    assert.ok(spine.length >= 2, `sea route ${fromId}->${toId} must exist`);

    const line = prepareGuide(spine, env, 1.2);
    const beads = guideBeads(line, start, 1.2, 18, env);
    assert.ok(beads.length >= 2, `sea route ${fromId}->${toId} must emit visible sea dots`);

    const seaLegal = (p: P) =>
      sailable(p, 0.42) && SEA_REEFS.every((reef) => dist(p, reef) >= reef.r + 0.42 - 1e-6);
    assertDenseClear(spine, seaLegal, `sea ${fromId}->${toId} spine`, 0.02);
    assertDenseClear([start, ...beads], seaLegal, `sea ${fromId}->${toId} beads`, 0.02);

    for (let i = 1; i < spine.length; i++) {
      assert.equal(env.lead!(spine[i - 1], spine[i]), true);
    }
  }

  // Exact reef-grazing regression: two endpoints outside reef disk whose straight chord clips SEA_REEFS[2].
  // Discrete segmentClear passes between sample ticks, but chartPath must refuse the straight chord and detour.
  const reef = SEA_REEFS[2];
  const radius = reef.r + 0.42;
  const a: P = { x: reef.x - 0.064, z: reef.z + radius - 0.00005 };
  const b: P = { x: reef.x + 0.064, z: a.z };
  const grazingGoal: Goal = {
    id: "sail:grazing-reef",
    title: "",
    instruction: "",
    island: "lighthouse-center",
    region: "sea",
    target: b,
    reach: 0,
  };
  const grazingEnv = spaceFor(makeState(a, "sea", "wind-lantern"), grazingGoal)!;
  assert.equal(sailable(a, 0.42) && sailable(b, 0.42), true);
  assert.equal(segmentClear(a, b, grazingEnv), true, "discrete sampling alone misses grazing chord");
  assert.equal(grazingEnv.lead!(a, b), false, "swept clearWater rejects grazing chord");

  const detoured = chartPath(a, b, 0, grazingEnv);
  assert.ok(detoured.length >= 3, "chartPath must detour around the reef rather than returning a 2-point grazing chord");
  for (let i = 1; i < detoured.length; i++) {
    assert.equal(grazingEnv.lead!(detoured[i - 1], detoured[i]), true);
  }
});

test("T-CHK-034 (negative guard): locked gates detour or degrade cleanly, and disabled trails emit zero residual dots", () => {
  // 1. Locked area target (chest behind unburned vine on red-maple with flags=[]):
  // must degrade cleanly to [] rather than drawing a straight line through the sealed vine wall.
  const maple = ARCHIPELAGO["red-maple"];
  const lockedChest = maple.sites.find((s) => s.id === "chest")!;
  const mapleGoal: Goal = {
    id: "side:chest:red-maple",
    title: "",
    instruction: "",
    island: "red-maple",
    region: "land",
    target: lockedChest,
    reach: lockedChest.reach || 0.8,
    optional: true,
  };
  const lockedEnv = spaceFor(makeState(maple.dock.land, "land", "red-maple", []), mapleGoal)!;
  assert.deepEqual(
    chartPath(maple.dock.land, lockedChest, (lockedChest.reach || 0.8) * 0.84, lockedEnv),
    [],
    "unreachable locked chest must return empty path instead of clipping through sealed barrier",
  );

  // 2. Wall-blocked synthetic space: guideBeads must never emit residual points across an opaque wall.
  const wallX = 2.0;
  const blockedSpace: PlanSpace = {
    bounds: { minX: 0, maxX: 4, minZ: -1, maxZ: 1 },
    cell: 0.4,
    sample: 0.05,
    legal: (p) => Math.abs(p.x - wallX) > 0.25 && p.x >= 0 && p.x <= 4 && p.z >= -1 && p.z <= 1,
  };
  assert.deepEqual(
    chartPath({ x: 0.5, z: 0 }, { x: 3.5, z: 0 }, 0.3, blockedSpace),
    [],
    "disconnected regions separated by a solid wall must return empty path",
  );

  // Even if a stale/corrupted GuideLine were supplied across a wall, guideBeads stops before any illegal segment.
  const staleLine = {
    points: [{ x: 0.5, z: 0 }, { x: 3.5, z: 0 }],
    distances: [0, 3.0],
    lengths: [3.0],
  };
  assert.deepEqual(
    guideBeads(staleLine, { x: 0.5, z: 0 }, 0.69, 18, blockedSpace),
    [],
    "guideBeads must refuse to emit dots across a blocked wall segment",
  );

  // 3. Disabled trail toggle & QuestTrail hide guard
  const dummyState = makeState(maple.dock.land, "land", "red-maple", []);
  setTrail(dummyState, false, mapleGoal);
  assert.equal(readTrail(dummyState)?.enabled, false);
  clearTrail(dummyState);
  assert.equal(readTrail(dummyState), undefined);

  const questTrailSrc = read("src/presentation/QuestTrail.tsx");
  assert.match(
    questTrailSrc,
    /if\(!s\.playing\|\|s\.paused\|\|!j\|\|!req\?\.enabled\|\|!g\?\.target/,
    "QuestTrail must immediately hide ground dots when guidance is disabled",
  );
  assert.match(
    questTrailSrc,
    /if\(!pts\.length\)\{hide\(\);c\.points=\[\];base\.userData\.waypoints=\[\];/,
    "QuestTrail must clear cached waypoints when no valid path exists",
  );
});
