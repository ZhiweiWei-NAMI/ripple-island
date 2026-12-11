import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import R from "@dimforge/rapier3d-compat";
import { CampaignGame } from "../src/game/campaign.ts";
import { Surface, len, readyPhysics } from "../src/game/physics.ts";
import { RULE, WORLD, type V2 } from "../src/game/contract.ts";
import {
  ARCHIPELAGO,
  OCEAN_Y,
  groundHeight,
  roomAt,
  signedLand,
  surfaceAt,
  walkable,
} from "../src/islands/world.ts";
import {
  MAPLE_DECK,
  MAPLE_LITTER,
} from "../src/islands/world-data/maple-footbridge.ts";
import { MapleFootLeaves } from "../src/fx/MapleFootLeaves.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

const ISLAND = "red-maple" as const;
const maple = ARCHIPELAGO[ISLAND];
const heroRadius = WORLD.metrics.heroRadius;
const baseDiary = JSON.parse(
  fs.readFileSync(
    new URL("./fixtures/earned-maple-fox-gate.json", import.meta.url),
    "utf8",
  ),
);

function spawnAt(at: V2, yaw = 0): CampaignGame {
  const g = new CampaignGame("low");
  const d = structuredClone(baseDiary);
  d.journey.island = ISLAND;
  d.journey.region = "land";
  d.journey.travel = "foot";
  d.journey.room = roomAt(ISLAND, at);
  d.journey.boat.yaw = yaw;
  d.hero.x = at.x;
  d.hero.z = at.z;
  d.hero.hp = 100;
  d.hero.stamina = 100;
  assert.ok(g.load(d), `expected lawful spawn at (${at.x}, ${at.z})`);
  g.start();
  g.step(input());
  return g;
}

function assertGroundedOnMaple(
  g: CampaignGame,
  epoch: number,
  hp: number,
  context: string,
) {
  const s = g.state;
  const j = g.journey;
  const h = s.hero;
  assert.equal(s.epoch, epoch, `${context}: unexpected fall/reset epoch change`);
  assert.equal(j.region, "land", `${context}: hero left land region`);
  assert.equal(j.travel, "foot", `${context}: hero left foot travel`);
  assert.equal(j.island, ISLAND, `${context}: hero left red-maple`);
  assert.equal(h.hp, hp, `${context}: unexpected health loss`);
  assert.equal(h.grounded, true, `${context}: hero lost ground support`);
  assert.ok(h.y >= 0 && h.y > OCEAN_Y + 0.65, `${context}: fell below bridge deck (y=${h.y})`);
  assert.ok(h.y < 0.24, `${context}: unexpected vertical pop (y=${h.y})`);
  assert.ok(
    walkable(ISLAND, h, heroRadius, j.flags),
    `${context}: hero exited walkable footprint at (${h.x.toFixed(4)}, ${h.z.toFixed(4)})`,
  );
  assert.ok(
    signedLand(maple, h) <= -heroRadius + 0.004,
    `${context}: capsule crossed shoreline safety margin`,
  );
}

test("T-CHK-081 geometry & height continuity: dock-to-bridge-to-maze height field and Rapier deck seams are flush with zero step cliffs", () => {
  // 1. Verify C1 height continuity across the entire bridge room, dock apron, MAPLE_DECK, and bridge--maze corridor
  let checkedPairs = 0;
  let maxStep5cm = 0;
  for (let x = 73.5; x <= 81.8; x += 0.05) {
    for (let z = -75.0; z <= -57.5; z += 0.05) {
      const p0 = { x, z };
      if (!walkable(ISLAND, p0, heroRadius)) continue;
      const h0 = groundHeight(ISLAND, p0);
      for (const [dx, dz] of [
        [0.05, 0],
        [0, 0.05],
      ] as const) {
        const p1 = { x: x + dx, z: z + dz };
        if (!walkable(ISLAND, p1, heroRadius)) continue;
        const dh = Math.abs(groundHeight(ISLAND, p1) - h0);
        maxStep5cm = Math.max(maxStep5cm, dh);
        checkedPairs++;
      }
    }
  }
  assert.ok(checkedPairs > 3000, `expected dense grid coverage, got ${checkedPairs}`);
  assert.ok(
    maxStep5cm < 0.004,
    `expected smooth height field (< 4mm per 5cm), got ${maxStep5cm.toFixed(5)}m`,
  );

  // 2. Verify Rapier vertical ray casts across all four MAPLE_DECK seams match y = 0 with zero gap
  const s = new Surface("approach", maple.dock.land, null, {
    bounds: maple.bounds,
    walk: (p, r) => walkable(ISLAND, p, r, []),
    height: (p) => groundHeight(ISLAND, p),
    surface: (p) => surfaceAt(ISLAND, p, []),
    colliders: maple.colliders,
    flatDeck: MAPLE_DECK,
  });
  try {
    const rayY = (x: number, z: number) => {
      const hit = s.world.castRay(
        new R.Ray({ x, y: 1.5, z }, { x: 0, y: -1, z: 0 }),
        3,
        true,
        undefined,
        undefined,
        s.heroCollider,
      );
      return hit ? 1.5 - hit.timeOfImpact : -Infinity;
    };
    const seamZ = [
      MAPLE_DECK.minZ - 0.02,
      MAPLE_DECK.minZ - 0.0005,
      MAPLE_DECK.minZ,
      MAPLE_DECK.minZ + 0.0005,
      (MAPLE_DECK.minZ + MAPLE_DECK.maxZ) * 0.5,
      MAPLE_DECK.maxZ - 0.0005,
      MAPLE_DECK.maxZ,
      MAPLE_DECK.maxZ + 0.0005,
      MAPLE_DECK.maxZ + 0.02,
    ];
    const seamX = [
      MAPLE_DECK.minX + 0.05,
      (MAPLE_DECK.minX + MAPLE_DECK.maxX) * 0.5,
      MAPLE_DECK.maxX - 0.0005,
      MAPLE_DECK.maxX,
      MAPLE_DECK.maxX + 0.0005,
      MAPLE_DECK.maxX + 0.04,
    ];
    for (const z of seamZ) {
      for (const x of seamX) {
        const y = rayY(x, z);
        assert.ok(
          Math.abs(y - MAPLE_DECK.y) < 0.00005,
          `seam gap/step at (${x}, ${z}): rayY=${y}`,
        );
      }
    }
  } finally {
    s.dispose();
  }
});

test("T-CHK-081 positive sprint continuity: bidirectional center, left, and right lanes from dock across Maple Bridge into maze run monotonically with zero seam stalls", () => {
  const dock = maple.dock.land;
  const pierRoot = { x: 77.62, z: -72.47 };
  const mazeMid = { x: 80.907, z: -64.212 };
  const mazeBend = { x: 80.992, z: -59.95 };
  const mazeEntry = { x: 79.185, z: -57.696 };

  const lanes: { name: string; points: V2[] }[] = [
    {
      name: "center-forward",
      points: [
        dock,
        pierRoot,
        { x: 76.25, z: -72.15 },
        { x: 76.25, z: -70.5 },
        { x: 76.25, z: -69.1 },
        { x: 79.642, z: -68.255 },
        mazeMid,
        mazeBend,
        mazeEntry,
      ],
    },
    {
      name: "left-forward",
      points: [
        dock,
        pierRoot,
        { x: 75.88, z: -72.1 },
        { x: 75.88, z: -70.5 },
        { x: 75.88, z: -69.22 },
        { x: 79.25, z: -68.05 },
        mazeMid,
      ],
    },
    {
      name: "right-forward",
      points: [
        dock,
        pierRoot,
        { x: 76.92, z: -72.1 },
        { x: 76.92, z: -70.5 },
        { x: 76.92, z: -69.15 },
        { x: 79.88, z: -68.38 },
        mazeMid,
      ],
    },
    {
      name: "center-reverse",
      points: [
        mazeEntry,
        mazeBend,
        mazeMid,
        { x: 79.642, z: -68.255 },
        { x: 76.45, z: -69.15 },
        { x: 76.25, z: -70.5 },
        { x: 76.25, z: -72.15 },
        pierRoot,
        dock,
      ],
    },
  ];

  for (const lane of lanes) {
    const start = lane.points[0];
    const next0 = lane.points[1];
    const g = spawnAt(start, Math.atan2(next0.x - start.x, next0.z - start.z));
    const leaves = new MapleFootLeaves(false);
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      const hp = h.hp;
      let prevY = h.y;
      let minSteadySpeed = Infinity;
      let maxDeltaY = 0;
      let leafSpawns = 0;
      let totalFrames = 0;

      for (let wi = 1; wi < lane.points.length; wi++) {
        const wp = lane.points[wi];
        let prevDist = len(h, wp);
        let framesOnLeg = 0;
        while (prevDist > 0.18 && framesOnLeg < 420) {
          const dx = wp.x - h.x;
          const dz = wp.z - h.z;
          const d = Math.hypot(dx, dz);
          const prevX = h.x;
          const prevZ = h.z;
          prevY = h.y;

          g.step(input({ x: dx / d, z: dz / d, run: true }));
          totalFrames++;
          framesOnLeg++;

          assertGroundedOnMaple(g, epoch, hp, `${lane.name} wp=${wi} f=${totalFrames}`);

          const stepDist = Math.hypot(h.x - prevX, h.z - prevZ);
          const dy = Math.abs(h.y - prevY);
          maxDeltaY = Math.max(maxDeltaY, dy);
          if (totalFrames > 8) {
            minSteadySpeed = Math.min(minSteadySpeed, h.speed);
            assert.ok(
              stepDist > 0.035,
              `${lane.name}: sudden velocity stall (${stepDist.toFixed(5)}m) at (${h.x.toFixed(3)}, ${h.z.toFixed(3)})`,
            );
          }
          assert.ok(
            dy < 0.012,
            `${lane.name}: vertical height jump dy=${dy.toFixed(5)}m at (${h.x.toFixed(3)}, ${h.z.toFixed(3)})`,
          );

          const newDist = len(h, wp);
          assert.ok(
            newDist < prevDist - 0.005,
            `${lane.name}: non-monotonic progress toward wp ${wi} (${prevDist.toFixed(4)} -> ${newDist.toFixed(4)})`,
          );
          prevDist = newDist;

          // Verify sprinting over embedded bridge leaves triggers paper leaf particles
          if (
            MAPLE_LITTER.some((lf) => Math.hypot(h.x - lf.x, h.z - lf.z) < 0.09)
          ) {
            leaves.sync(g.state, {
              epoch: g.state.epoch,
              tick: g.state.tick,
              mask: 1,
              points: [
                { x: h.x, y: h.y, z: h.z },
                { x: h.x, y: h.y, z: h.z },
              ],
            });
            leafSpawns = Math.max(leafSpawns, leaves.mesh.count);
          }
        }
        assert.ok(
          len(h, wp) <= 0.18,
          `${lane.name}: failed to reach waypoint ${wi} (${wp.x}, ${wp.z})`,
        );
      }

      assert.ok(
        minSteadySpeed > 2.4,
        `${lane.name}: steady sprint speed dropped too low (${minSteadySpeed.toFixed(3)} m/s)`,
      );
      assert.ok(maxDeltaY < 0.012, `${lane.name}: excessive maxDeltaY=${maxDeltaY}`);
      if (lane.name === "center-forward") {
        assert.ok(leafSpawns >= 3, "expected sprinting across Maple Bridge litter to lift leaf cuttings");
      }
    } finally {
      leaves.dispose();
      g.dispose();
    }
  }
});

test("T-CHK-081 positive roll continuity: chained rolls and oblique seam-crossing rolls maintain full stride without snagging on bridge or trimesh seams", () => {
  // 1. Diagonal & axial double buffered rolls (40 frames = ~4.5m) across every bridge seam and former trimesh snag point
  const obliqueCases: {
    name: string;
    start: V2;
    dir: V2;
  }[] = [
    {
      name: "south-bridgehead-oblique-NE",
      start: { x: 75.95, z: -72.45 },
      dir: { x: 0.55, z: 0.83 },
    },
    {
      name: "center-axial-north-across-both-seams",
      start: { x: 76.55, z: -73.38 },
      dir: { x: 0.0, z: 1.0 },
    },
    {
      name: "center-axial-south-across-both-seams",
      start: { x: 76.55, z: -68.92 },
      dir: { x: 0.0, z: -1.0 },
    },
    {
      name: "east-deck-seam-oblique-into-maze-corridor",
      start: { x: 76.35, z: -70.45 },
      dir: { x: 0.8, z: 0.6 },
    },
    {
      name: "north-east-corner-seam-into-bridge-maze",
      start: { x: 76.45, z: -69.95 },
      dir: { x: 0.78, z: 0.63 },
    },
    {
      name: "former-trimesh-snag-77.78_-70.92",
      start: { x: 78.3, z: -70.7 },
      dir: { x: -0.92, z: -0.39 },
    },
  ];

  for (const tc of obliqueCases) {
    const mag = Math.hypot(tc.dir.x, tc.dir.z);
    const ux = tc.dir.x / mag;
    const uz = tc.dir.z / mag;
    const g = spawnAt(tc.start, Math.atan2(ux, uz));
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      const hp = h.hp;
      let dodgeFrames = 0;

      // Chain two back-to-back rolls using the real rollInputTail action buffer!
      for (let f = 0; f < 40; f++) {
        const prevX = h.x;
        const prevZ = h.z;
        const prevY = h.y;
        const triggerRoll =
          f === 0 || (h.phase === "dodge" && h.phaseT === RULE.dodge - 2);
        g.step(
          input({
            x: ux,
            z: uz,
            run: true,
            heldDodge: triggerRoll,
            edges: triggerRoll ? new Set(["dodge"]) : new Set(),
          }),
        );
        assertGroundedOnMaple(g, epoch, hp, `${tc.name} f=${f}`);
        assert.equal(h.phase, "dodge", `${tc.name} f=${f}: expected buffered continuous dodge`);
        dodgeFrames++;

        const expectedSpeed = 8.4 - (h.phaseT / RULE.dodge) * 3.3;
        const expectedStep = expectedSpeed / 60;
        const actualStep = Math.hypot(h.x - prevX, h.z - prevZ);
        const forwardProj = (h.x - prevX) * ux + (h.z - prevZ) * uz;
        const dy = Math.abs(h.y - prevY);

        assert.ok(
          Math.abs(actualStep - expectedStep) < 0.0025,
          `${tc.name} f=${f}: seam snagged roll stride (got ${actualStep.toFixed(5)}m vs expected ${expectedStep.toFixed(5)}m)`,
        );
        assert.ok(
          forwardProj > expectedStep * 0.98,
          `${tc.name} f=${f}: unexpected deflection across open seam`,
        );
        assert.ok(dy < 0.008, `${tc.name} f=${f}: height jump dy=${dy.toFixed(5)}m`);
      }
      assert.equal(dodgeFrames, 40);
    } finally {
      g.dispose();
    }
  }

  // 2. Full route traversal from dock across Maple Bridge into maze and back using continuous rolling + sprint
  for (const [label, waypoints] of [
    [
      "roll-dock-to-maze",
      [
        maple.dock.land,
        { x: 76.3, z: -72.1 },
        { x: 76.3, z: -70.5 },
        { x: 76.45, z: -69.15 },
        { x: 79.642, z: -68.255 },
        { x: 80.907, z: -64.212 },
        { x: 80.992, z: -59.95 },
        { x: 79.185, z: -57.696 },
      ],
    ],
    [
      "roll-maze-to-dock",
      [
        { x: 79.185, z: -57.696 },
        { x: 80.992, z: -59.95 },
        { x: 80.907, z: -64.212 },
        { x: 79.642, z: -68.255 },
        { x: 76.55, z: -69.25 },
        { x: 76.3, z: -70.5 },
        { x: 76.3, z: -72.1 },
        maple.dock.land,
      ],
    ],
  ] as const) {
    const g = spawnAt(
      waypoints[0],
      Math.atan2(
        waypoints[1].x - waypoints[0].x,
        waypoints[1].z - waypoints[0].z,
      ),
    );
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      const hp = h.hp;
      let rollsCommitted = 0;

      for (let wi = 1; wi < waypoints.length; wi++) {
        const wp = waypoints[wi];
        let ticks = 0;
        while (len(h, wp) > 0.22 && ticks < 480) {
          const dx = wp.x - h.x;
          const dz = wp.z - h.z;
          const d = Math.hypot(dx, dz);
          const prevX = h.x;
          const prevZ = h.z;
          const prevY = h.y;
          const canRoll =
            d > 0.75 &&
            (h.phase === "walk" ||
              h.phase === "idle" ||
              (h.phase === "dodge" && h.phaseT === RULE.dodge - 2)) &&
            h.stamina >= 20;
          const prevActionId = h.actionId;

          g.step(
            input({
              x: dx / d,
              z: dz / d,
              run: true,
              heldDodge: canRoll,
              edges: canRoll ? new Set(["dodge"]) : new Set(),
            }),
          );
          ticks++;
          if (h.phase === "dodge" && h.actionId !== prevActionId) {
            rollsCommitted++;
          }
          assertGroundedOnMaple(g, epoch, hp, `${label} wp=${wi} t=${ticks}`);
          const moved = Math.hypot(h.x - prevX, h.z - prevZ);
          if (ticks > 4) {
            assert.ok(
              moved > 0.01,
              `${label}: stalled at (${h.x.toFixed(3)}, ${h.z.toFixed(3)}) phase=${h.phase}`,
            );
          }
          assert.ok(
            Math.abs(h.y - prevY) < 0.014,
            `${label}: vertical pop dy=${Math.abs(h.y - prevY).toFixed(5)}`,
          );
        }
        assert.ok(len(h, wp) <= 0.22, `${label}: missed waypoint ${wi}`);
      }
      assert.ok(rollsCommitted >= 6, `${label}: expected >= 6 rolls, got ${rollsCommitted}`);
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-081 negative guardrail & shoreline protection: oblique rolls and sprints into both bridge sides block sea falls and slide smoothly without corner lockups", () => {
  const cheek = MAPLE_DECK.cheek;
  const cheekInnerLimit = cheek.x + cheek.w * 0.5 + 0.29;

  // 1. Direct perpendicular roll & sprint into the coastal guardrail (MAPLE_DECK.cheek): reliable block, zero penetration
  {
    const g = spawnAt({ x: 76.3, z: cheek.z }, -Math.PI * 0.5);
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      for (let i = 0; i < 45; i++) {
        const dodge = i === 0 || i === 22;
        g.step(
          input({
            x: -1,
            z: 0,
            run: true,
            heldDodge: dodge,
            edges: dodge ? new Set(["dodge"]) : new Set(),
          }),
        );
        assertGroundedOnMaple(g, epoch, 100, `west-cheek-direct f=${i}`);
        assert.ok(
          h.x > cheekInnerLimit,
          `hero penetrated west bridge cheek: x=${h.x} <= ${cheekInnerLimit}`,
        );
      }
    } finally {
      g.dispose();
    }
  }

  // 2. Direct seaward charge & roll off the end of timber-pier toward open sea: blocked reliably before dock.water
  {
    const toSea = {
      x: maple.dock.water.x - maple.dock.land.x,
      z: maple.dock.water.z - maple.dock.land.z,
    };
    const m = Math.hypot(toSea.x, toSea.z);
    const ux = toSea.x / m;
    const uz = toSea.z / m;
    const g = spawnAt(maple.dock.land, maple.dock.yaw);
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      for (let i = 0; i < 36; i++) {
        const dodge = i === 0 || i === 20;
        g.step(
          input({
            x: ux,
            z: uz,
            run: true,
            heldDodge: dodge,
            edges: dodge ? new Set(["dodge"]) : new Set(),
          }),
        );
        assertGroundedOnMaple(g, epoch, 100, `pier-seaward-toe-block f=${i}`);
        assert.ok(
          len(h, maple.dock.water) > 1.0,
          `hero rolled off pier into berth water: dist=${len(h, maple.dock.water)}`,
        );
      }
    } finally {
      g.dispose();
    }
  }

  // 3. Oblique rolls & sprints against west coastal cheek (both directions + past rounded rail ends)
  //    and against east bridge shoreline, north bridge->maze concave notch, south bridge->pier notch, and both pier sides
  const slideCases: {
    name: string;
    start: V2;
    dir: V2;
    frames: number;
    minSlideDistance: number;
    checkCheekSpan?: boolean;
  }[] = [
    {
      name: "west-cheek-oblique-NW-slide-and-endcap",
      start: { x: 76.1, z: -71.25 },
      dir: { x: -0.7, z: 0.71 },
      frames: 38,
      minSlideDistance: 1.8,
      checkCheekSpan: true,
    },
    {
      name: "west-cheek-oblique-SW-slide-and-endcap",
      start: { x: 76.1, z: -69.75 },
      dir: { x: -0.7, z: -0.71 },
      frames: 38,
      minSlideDistance: 2.2,
      checkCheekSpan: true,
    },
    {
      name: "north-shore-to-maze-concave-notch-slide",
      start: { x: 76.25, z: -69.25 },
      dir: { x: 0.55, z: 0.83 },
      frames: 40,
      minSlideDistance: 1.35,
    },
    {
      name: "east-bridge-shoreline-oblique-slide",
      start: { x: 77.55, z: -71.8 },
      dir: { x: 0.86, z: 0.51 },
      frames: 38,
      minSlideDistance: 1.65,
    },
    {
      name: "south-bridge-to-pier-concave-notch-slide",
      start: { x: 76.35, z: -73.25 },
      dir: { x: 0.82, z: -0.57 },
      frames: 40,
      minSlideDistance: 1.5,
    },
    {
      name: "pier-northeast-edge-oblique-slide",
      start: { x: 77.68, z: -72.55 },
      dir: { x: 0.88, z: -0.47 },
      frames: 20,
      minSlideDistance: 1.25,
    },
    {
      name: "pier-southwest-edge-oblique-slide",
      start: { x: 78.65, z: -73.95 },
      dir: { x: -0.86, z: 0.51 },
      frames: 32,
      minSlideDistance: 1.1,
    },
  ];

  for (const sc of slideCases) {
    const mag = Math.hypot(sc.dir.x, sc.dir.z);
    const ux = sc.dir.x / mag;
    const uz = sc.dir.z / mag;
    const g = spawnAt(sc.start, Math.atan2(ux, uz));
    try {
      const h = g.state.hero;
      const epoch = g.state.epoch;
      let zeroStreak = 0;
      let maxZeroStreak = 0;

      for (let i = 0; i < sc.frames; i++) {
        const prevX = h.x;
        const prevZ = h.z;
        const triggerRoll =
          i === 0 || (h.phase === "dodge" && h.phaseT === RULE.dodge - 2);
        g.step(
          input({
            x: ux,
            z: uz,
            run: true,
            heldDodge: triggerRoll,
            edges: triggerRoll ? new Set(["dodge"]) : new Set(),
          }),
        );
        assertGroundedOnMaple(g, epoch, 100, `${sc.name} f=${i}`);

        if (
          sc.checkCheekSpan &&
          h.z >= cheek.z - cheek.d * 0.5 + 0.06 &&
          h.z <= cheek.z + cheek.d * 0.5 - 0.06
        ) {
          assert.ok(
            h.x > cheekInnerLimit,
            `${sc.name} f=${i}: crossed west cheek barrier (x=${h.x}, z=${h.z})`,
          );
        }

        const stepDist = Math.hypot(h.x - prevX, h.z - prevZ);
        if (stepDist < 0.003) {
          zeroStreak++;
          maxZeroStreak = Math.max(maxZeroStreak, zeroStreak);
        } else {
          zeroStreak = 0;
        }
      }

      const netSlide = len(h, sc.start);
      assert.ok(
        netSlide >= sc.minSlideDistance,
        `${sc.name}: expected smooth tangential slide >= ${sc.minSlideDistance}m, got ${netSlide.toFixed(3)}m`,
      );
      assert.equal(
        maxZeroStreak,
        0,
        `${sc.name}: locked in guardrail/shoreline angle (${maxZeroStreak} stalled frames)`,
      );
    } finally {
      g.dispose();
    }
  }
});
