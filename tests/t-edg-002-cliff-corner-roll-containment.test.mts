import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics, Surface, type TerrainSpec } from "../src/game/physics.ts";
import {
  constrainMotionSubsteps,
  depenetrateColliders,
} from "../src/game/roll-containment.ts";
import { RULE, WORLD, type V2 } from "../src/game/contract.ts";
const DT = 1 / 60;
import {
  ARCHIPELAGO,
  groundHeight,
  walkable,
  type IslandId,
} from "../src/islands/world.ts";

await readyPhysics();

const HR = WORLD.metrics.heroRadius;
const FIVE_ISLANDS: readonly IslandId[] = [
  "morning-moss",
  "moon-shell",
  "purple-bell",
  "red-maple",
  "wind-lantern",
];

function buildIslandTerrain(id: IslandId): TerrainSpec {
  const space = ARCHIPELAGO[id];
  return {
    bounds: space.bounds,
    walk: (p, r) => walkable(id, p, r),
    height: (p) => groundHeight(id, p),
    surface: () => "grass",
    colliders: space.colliders,
  };
}

function performRoll(
  surf: Surface,
  dirX: number,
  dirZ: number,
  onTick?: (res: ReturnType<Surface["move"]>, frame: number) => void,
) {
  const norm = Math.hypot(dirX, dirZ) || 1;
  const ux = dirX / norm;
  const uz = dirZ / norm;
  let last = { x: 0, y: 0, z: 0, grounded: true, dx: 0, dz: 0 };
  for (let t = 0; t < RULE.dodge; t++) {
    const speed = 8.4 - (t / RULE.dodge) * 3.3;
    last = surf.move("hero", ux * speed * DT, uz * speed * DT, -0.025);
    surf.step();
    onTick?.(last, t);
  }
  return last;
}

test("T-EDG-002: 10 consecutive rolls toward cliff/sea edge on all 5 outer islands stay strictly inside legal land", () => {
  for (const id of FIVE_ISLANDS) {
    const space = ARCHIPELAGO[id];
    const terrain = buildIslandTerrain(id);
    const start: V2 = { x: space.dock.land.x, z: space.dock.land.z };
    assert.ok(
      walkable(id, start, HR),
      `${id} dock start must be legally walkable`,
    );

    // Direction pointing straight from island center out across the dock cliff/shoreline into the sea
    const outX = space.dock.water.x - space.dock.land.x;
    const outZ = space.dock.water.z - space.dock.land.z;

    const surf = new Surface("approach", start, null, terrain);
    try {
      for (let roll = 0; roll < 10; roll++) {
        performRoll(surf, outX, outZ, (pos, frame) => {
          assert.ok(
            Number.isFinite(pos.x + pos.y + pos.z),
            `${id} roll ${roll + 1} frame ${frame}: position must remain finite`,
          );
          assert.ok(
            walkable(id, pos, HR),
            `${id} roll ${roll + 1} frame ${frame}: hero left legal land at (${pos.x.toFixed(3)}, ${pos.z.toFixed(3)})`,
          );
          assert.ok(
            pos.y >= 0 && pos.y < 20,
            `${id} roll ${roll + 1} frame ${frame}: unexpected vertical drop y=${pos.y}`,
          );
          assert.ok(
            pos.x >= space.bounds.minX &&
              pos.x <= space.bounds.maxX &&
              pos.z >= space.bounds.minZ &&
              pos.z <= space.bounds.maxZ,
            `${id} roll ${roll + 1} frame ${frame}: hero escaped island bounds`,
          );
        });
      }
    } finally {
      surf.dispose();
    }
  }
});

test("T-EDG-002: 10 consecutive rolls into an acute two-rock crevice never overlap or wedge; 1 reverse frame escapes cleanly", () => {
  // Two adjacent rocks forming an acute V-wedge narrower than 2 * HR (gap = 0.24m < 0.64m)
  const rocks = [
    { x: -1.12, z: 2.0, r: 1.0, h: 2.4 },
    { x: 1.12, z: 2.0, r: 1.0, h: 2.4 },
  ] as const;

  const terrain: TerrainSpec = {
    bounds: { minX: -8, maxX: 8, minZ: -8, maxZ: 8 },
    walk: (p, r) =>
      Math.abs(p.x) <= 7.5 - r &&
      Math.abs(p.z) <= 7.5 - r &&
      rocks.every((c) => Math.hypot(p.x - c.x, p.z - c.z) >= r + c.r),
    height: () => 0,
    surface: () => "grass",
    colliders: rocks,
  };

  const surf = new Surface("approach", { x: 0, z: 0 }, null, terrain);
  try {
    let lastPos = { x: 0, y: 0, z: 0, grounded: true, dx: 0, dz: 0 };

    // Roll 10 consecutive times directly into the acute rock wedge (+Z with slight oscillation)
    for (let roll = 0; roll < 10; roll++) {
      const slightAngle = (roll % 2 === 0 ? 1 : -1) * 0.08;
      lastPos = performRoll(surf, slightAngle, 1, (pos, frame) => {
        assert.ok(
          Number.isFinite(pos.x + pos.y + pos.z),
          `rock wedge roll ${roll + 1} frame ${frame}: finite position`,
        );
        assert.ok(
          terrain.walk(pos, HR),
          `rock wedge roll ${roll + 1} frame ${frame}: must stay legally outside both rocks`,
        );
        for (const rock of rocks) {
          const dist = Math.hypot(pos.x - rock.x, pos.z - rock.z);
          assert.ok(
            dist >= HR + rock.r - 1e-5,
            `rock wedge overlap detected: dist=${dist.toFixed(5)} < ${HR + rock.r}`,
          );
        }
      });
    }

    // Confirm hero actually reached the rock wedge pocket before testing escape
    assert.ok(
      lastPos.z > 0.5,
      `hero should have pressed into the rock wedge (z=${lastPos.z.toFixed(3)})`,
    );

    // Single reverse movement frame (-Z at ordinary walk speed 4.6 m/s) must escape immediately
    const beforeEscapeZ = lastPos.z;
    const escaped = surf.move("hero", 0, -4.6 * DT, -0.025);
    surf.step();
    assert.ok(terrain.walk(escaped, HR), "escaped frame must remain legal");
    assert.ok(
      beforeEscapeZ - escaped.z > 0.04,
      `expected clean 1-frame reverse escape > 0.04m, moved ${(beforeEscapeZ - escaped.z).toFixed(4)}m`,
    );
  } finally {
    surf.dispose();
  }
});

test("T-EDG-002: substepped containment blocks tunneling across a thin cliff chasm and depenetration resolves dual-rock overlap", () => {
  // Thin 6cm illegal gap at x in (1.00, 1.06) with a fast 14cm dodge step from x=0.96 -> x=1.10
  const can = (x: number, _z: number) => x <= 1.0 || x >= 1.06;
  const res = constrainMotionSubsteps({ x: 0.96, z: 0 }, 0.14, 0, can);
  assert.equal(res.clamped, true);
  assert.ok(
    0.96 + res.dx <= 1.0 + 1e-9,
    `fast roll must stop before cliff gap, landed at ${0.96 + res.dx}`,
  );

  // Direct overlap between two adjacent rocks resolved cleanly by depenetrateColliders
  const dualRocks = [
    { x: -1.1, z: 0, r: 1.0 },
    { x: 1.1, z: 0, r: 1.0 },
  ];
  const rockCan = (x: number, z: number) =>
    dualRocks.every((c) => Math.hypot(x - c.x, z - c.z) >= HR + c.r);
  const sep = depenetrateColliders(
    { x: 0, z: -0.5 },
    { x: 0, z: -1.2 },
    HR,
    dualRocks,
    rockCan,
  );
  assert.equal(sep.pushed, true);
  assert.ok(rockCan(sep.x, sep.z), "separated point must clear both rocks");
});

test("T-EDG-002 negative guard: open flat-ground roll displacement and feel are completely unaffected", () => {
  const openTerrain: TerrainSpec = {
    bounds: { minX: -12, maxX: 12, minZ: -12, maxZ: 12 },
    walk: (p, r) => Math.abs(p.x) <= 11 - r && Math.abs(p.z) <= 11 - r,
    height: () => 0,
    surface: () => "grass",
    colliders: [],
  };

  let expectedDistance = 0;
  for (let t = 0; t < RULE.dodge; t++) {
    const step = (8.4 - (t / RULE.dodge) * 3.3) * DT;
    expectedDistance += step;
    const check = constrainMotionSubsteps(
      { x: 0, z: 0 },
      step,
      0,
      (x, z) => openTerrain.walk({ x, z }, HR),
    );
    assert.equal(check.clamped, false);
    assert.equal(check.dx, step);
    assert.equal(check.dz, 0);
  }

  const surf = new Surface("approach", { x: 0, z: 0 }, null, openTerrain);
  try {
    const end = performRoll(surf, 1, 0);
    const actualDistance = Math.hypot(end.x, end.z);
    assert.ok(
      Math.abs(actualDistance - expectedDistance) < 0.025,
      `open flat-ground roll distance changed: actual=${actualDistance.toFixed(4)}m vs expected=${expectedDistance.toFixed(4)}m`,
    );
  } finally {
    surf.dispose();
  }
});
