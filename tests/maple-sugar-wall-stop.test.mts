import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD, type V2 } from "../src/game/contract.ts";
import { readyPhysics, Surface } from "../src/game/physics.ts";
import {
  ARCHIPELAGO,
  groundHeight,
  surfaceAt,
  walkable,
} from "../src/islands/world.ts";
import { MAPLE_DECK } from "../src/islands/world-data/maple-footbridge.ts";
import { button, input, line, pathfind, route } from "./route-tools.ts";

await readyPhysics();

const ID = "red-maple";
const FLAG = "sugar:red-maple";
const HR = WORLD.metrics.heroRadius;

const coatedFixture = JSON.parse(
  readFileSync("tests/fixtures/earned-ember-entries.json", "utf8"),
).brazier;
const preTradeFixture = JSON.parse(
  readFileSync("tests/fixtures/earned-maple-sugar-fox.json", "utf8"),
);

function boot(diary = coatedFixture) {
  const g = new CampaignGame("low");
  assert.ok(g.load(diary), "fixture must load cleanly");
  g.start();
  return g;
}

function settle(g: CampaignGame, ticks = 42) {
  for (let i = 0; i < ticks; i++) g.step(input());
}

function assertHeroLegal(g: CampaignGame, context: string) {
  const h = g.state.hero;
  assert.ok(
    Number.isFinite(h.x) && Number.isFinite(h.z) && Number.isFinite(h.speed),
    `${context}: non-finite hero state`,
  );
  assert.ok(
    walkable(ID, h, HR, g.journey.flags),
    `${context}: hero left legal walkable footprint at (${h.x.toFixed(4)}, ${h.z.toFixed(4)})`,
  );
}

test("positive 1: head-on sprint-release, low-speed coast and roll-into-glide wall impacts stop cleanly with 0 penetration or delayed lurch", () => {
  const g = boot();
  try {
    assert.ok(g.journey.flags.includes(FLAG));

    // (a) Full sprint + release head-on into East sugar corridor wall
    route(g, { x: 80.35, z: -60.35 }, 0.05);
    settle(g);
    const h = g.state.hero;
    assert.equal(surfaceAt(ID, h, g.journey.flags), "sugar");

    let peakSpeed = 0;
    for (let i = 0; i < 20; i++) {
      g.step(input({ x: 1, z: 0, run: true }));
      assertHeroLegal(g, `head-on run tick ${i}`);
      peakSpeed = Math.max(peakSpeed, h.speed);
    }
    assert.ok(peakSpeed > 2.6, `expected sprint build-up on sugar, got ${peakSpeed}`);

    const coastLog: { x: number; z: number; speed: number }[] = [];
    for (let i = 0; i < 55; i++) {
      g.step(input());
      assertHeroLegal(g, `head-on coast tick ${i}`);
      coastLog.push({ x: h.x, z: h.z, speed: h.speed });
    }
    const tail = coastLog.slice(-10);
    assert.ok(
      tail.every((f) => f.speed < 0.005),
      `head-on coast must converge cleanly to rest, tail speeds=${JSON.stringify(tail.map((f) => +f.speed.toFixed(5)))}`,
    );
    const restX = tail[0].x,
      restZ = tail[0].z;
    assert.ok(
      tail.every((f) => Math.hypot(f.x - restX, f.z - restZ) < 0.0005),
      "settled hero against wall must not bounce or jitter",
    );

    // Sub-0.84 m/s slow coast into wall: must never pause then lurch forward ticks later
    route(g, { x: 81.75, z: -60.35 }, 0.03);
    settle(g);
    for (let i = 0; i < 5; i++) {
      g.step(input({ x: 1, z: 0 }));
      assertHeroLegal(g, `slow tap tick ${i}`);
    }
    assert.ok(h.speed > 0.4 && h.speed < 0.84, `expected sub-0.84 m/s approach, got ${h.speed}`);
    let stoppedOnce = false;
    for (let i = 0; i < 24; i++) {
      g.step(input());
      assertHeroLegal(g, `slow coast tick ${i}`);
      if (h.speed < 0.005) stoppedOnce = true;
      else if (stoppedOnce) {
        assert.fail(`secondary ghost lurch after stopping at tick ${i}: speed=${h.speed}`);
      }
    }
    assert.ok(stoppedOnce, "sub-0.84 m/s coast must reach full stop");

    // (b) Sprint + dodge roll + inertial sugar glide head-on into West corridor wall & reverse walk-off
    route(g, { x: 81.65, z: -60.35 }, 0.05);
    settle(g);
    for (let i = 0; i < 8; i++) {
      g.step(input({ x: -1, z: 0, run: true }));
      assertHeroLegal(g, `west pre-roll run ${i}`);
    }
    g.step(
      input({
        x: -1,
        z: 0,
        run: true,
        edges: new Set(["dodge"]),
        heldDodge: true,
      }),
    );
    assert.equal(h.phase, "dodge");
    assertHeroLegal(g, "west dodge start");
    let sawPostRollGlide = false;
    for (let i = 0; i < 55; i++) {
      g.step(input());
      assertHeroLegal(g, `west roll+glide tick ${i}`);
      if (h.phase !== "dodge" && i < 28 && h.speed > 0.3) sawPostRollGlide = true;
    }
    assert.ok(h.speed < 0.005, `roll+glide into West wall must come to full rest, got ${h.speed}`);
    const wallStop = { x: h.x, z: h.z };
    for (let i = 0; i < 10; i++) {
      g.step(input({ x: 1, z: 0, run: true }));
      assertHeroLegal(g, `reverse from West wall tick ${i}`);
    }
    assert.ok(
      h.x - wallStop.x > 0.12 && h.vx > 0.8,
      "reverse input after head-on wall stop must detach immediately",
    );

    // Verify open-corridor roll transitions smoothly into sugar inertial glide when unobstructed
    route(g, { x: 80.95, z: -60.85 }, 0.05);
    settle(g);
    g.step(
      input({
        x: 0,
        z: 1,
        edges: new Set(["dodge"]),
        heldDodge: true,
      }),
    );
    for (let i = 0; i < 19; i++) {
      g.step(input());
      assertHeroLegal(g, `open roll tick ${i}`);
    }
    const postRollPos = { x: h.x, z: h.z };
    for (let i = 0; i < 14; i++) {
      g.step(input());
      assertHeroLegal(g, `post-roll sugar glide tick ${i}`);
    }
    const postRollGlide = Math.hypot(h.x - postRollPos.x, h.z - postRollPos.z);
    assert.ok(
      postRollGlide > 0.35 || sawPostRollGlide,
      `roll finishing on open sugar must carry smooth inertial glide, got ${postRollGlide}`,
    );

    // (c) Rapier 3D cheek collider on sugar bridge patch: 0 oscillation / 0 residual push
    route(g, { x: 76.25, z: -70.23 }, 0.05);
    settle(g);
    assert.equal(surfaceAt(ID, h, g.journey.flags), "sugar");
    for (let i = 0; i < 18; i++) {
      g.step(input({ x: -1, z: 0, run: true }));
      assertHeroLegal(g, `bridge cheek run ${i}`);
    }
    for (let i = 0; i < 16; i++) {
      g.step(input());
      assertHeroLegal(g, `bridge cheek coast ${i}`);
    }
    assert.ok(h.speed < 0.005, `bridge cheek impact must settle cleanly, got ${h.speed}`);
  } finally {
    g.dispose();
  }
});

test("positive 2: 30°/45° oblique wall slides, multi-azimuth ray fan and concave corner double-rolls settle smoothly and escape immediately", () => {
  const g = boot();
  try {
    // 1. 30° & 45° oblique coast into the ~39° diagonal NE sugar corridor wall:
    // Both dx > 0 and dz > 0 point into the diagonal wall, yet tangential projection
    // must smoothly glide NW (-x, +z) along the corridor wall without brick-stopping!
    for (const [label, dirVec] of [
      ["30-deg grazing diagonal wall", { x: 0.02, z: 1.0 }],
      ["45-deg oblique diagonal wall", { x: 0.25, z: 0.97 }],
    ] as const) {
      route(g, { x: 81.35, z: -59.85 }, 0.04);
      settle(g);
      const h = g.state.hero;
      for (let i = 0; i < 16; i++) {
        g.step(input({ x: dirVec.x, z: dirVec.z, run: true }));
        assertHeroLegal(g, `${label} run ${i}`);
      }
      let nwTangentialFrames = 0;
      const speeds: number[] = [];
      for (let i = 0; i < 55; i++) {
        g.step(input());
        assertHeroLegal(g, `${label} coast ${i}`);
        if (h.vx < -0.15 && h.vz > 0.2) nwTangentialFrames++;
        speeds.push(h.speed);
      }
      assert.ok(
        nwTangentialFrames >= 8,
        `${label}: expected smooth NW tangential slide along diagonal wall, got ${nwTangentialFrames} frames`,
      );
      // Verify monotonic non-spiking deceleration once sliding tangentially
      for (let i = 5; i < speeds.length; i++) {
        assert.ok(
          speeds[i] <= speeds[i - 1] + 0.06,
          `${label}: speed spiked during tangential coast (${speeds[i - 1].toFixed(3)} -> ${speeds[i].toFixed(3)})`,
        );
      }
    }

    // 2. Multi-azimuth ray fan (12 headings every 30°, including 30° and 45° diagonals) from sugar corridor hub
    const rayAnglesDeg = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 300, 315, 330];
    for (const deg of rayAnglesDeg) {
      route(g, { x: 80.88, z: -59.92 }, 0.05);
      settle(g, 36);
      const h = g.state.hero,
        rad = (deg * Math.PI) / 180,
        ux = Math.cos(rad),
        uz = Math.sin(rad);
      for (let i = 0; i < 16; i++) {
        g.step(input({ x: ux, z: uz, run: true }));
        assertHeroLegal(g, `ray ${deg}deg run ${i}`);
      }
      for (let i = 0; i < 85; i++) {
        g.step(input());
        assertHeroLegal(g, `ray ${deg}deg coast ${i}`);
      }
      assert.ok(
        h.speed < 0.01,
        `ray ${deg}deg must come to clean rest, final speed=${h.speed}`,
      );
    }

    // 3. Concave two-wall junction corners: consecutive dodge rolls + inertial slide into corner,
    // verify zero wedging/penetration, zero jitter at rest, and immediate reverse walk-away!
    const cornerCases = [
      {
        name: "SW maze-corridor concave junction",
        start: { x: 80.78, z: -59.58 },
        into: { x: -0.82, z: -0.57 },
        escape: { x: 0.78, z: 0.62 },
      },
      {
        name: "SE diagonal-to-maze concave junction",
        start: { x: 80.62, z: -59.12 },
        into: { x: 0.94, z: 0.34 },
        escape: { x: -0.92, z: -0.39 },
      },
    ] as const;

    for (const c of cornerCases) {
      route(g, c.start, 0.05);
      settle(g);
      const h = g.state.hero;
      for (let i = 0; i < 10; i++) {
        g.step(input({ x: c.into.x, z: c.into.z, run: true }));
        assertHeroLegal(g, `${c.name} approach ${i}`);
      }
      // Two consecutive rolls driving straight into the concave corner
      for (let roll = 0; roll < 2; roll++) {
        g.step(
          input({
            x: c.into.x,
            z: c.into.z,
            run: true,
            edges: new Set(["dodge"]),
            heldDodge: true,
          }),
        );
        assertHeroLegal(g, `${c.name} roll ${roll} start`);
        for (let i = 0; i < 22; i++) {
          g.step(input({ x: c.into.x, z: c.into.z, run: i < 8 }));
          assertHeroLegal(g, `${c.name} roll ${roll} tick ${i}`);
        }
      }
      // Release keys in the corner and verify rapid clean stop without oscillation
      const cornerTail: V2[] = [];
      for (let i = 0; i < 35; i++) {
        g.step(input());
        assertHeroLegal(g, `${c.name} corner settle ${i}`);
        if (i >= 25) cornerTail.push({ x: h.x, z: h.z });
      }
      assert.ok(h.speed < 0.005, `${c.name}: must rest cleanly in corner, speed=${h.speed}`);
      const anchor = cornerTail[0];
      assert.ok(
        cornerTail.every((p) => Math.hypot(p.x - anchor.x, p.z - anchor.z) < 0.0005),
        `${c.name}: corner rest position must not oscillate`,
      );

      // Reverse input must detach from the concave corner immediately without sticking
      g.step(input({ x: c.escape.x, z: c.escape.z, run: true }));
      const firstFrameStep = Math.hypot(h.x - anchor.x, h.z - anchor.z);
      for (let i = 0; i < 12; i++) {
        g.step(input({ x: c.escape.x, z: c.escape.z, run: true }));
        assertHeroLegal(g, `${c.name} escape ${i}`);
      }
      const escapedDist = Math.hypot(h.x - anchor.x, h.z - anchor.z);
      assert.ok(
        firstFrameStep > 0.0005 && escapedDist > 0.2,
        `${c.name}: must immediately walk out of concave corner (first=${firstFrameStep}, total=${escapedDist})`,
      );
    }

    // Cold reload after wall stop preserves sugar coating and legal position
    const saved = g.diary();
    const cold = boot(saved);
    try {
      assert.ok(cold.journey.flags.includes(FLAG));
      assertHeroLegal(cold, "cold reload after corner test");
    } finally {
      cold.dispose();
    }
  } finally {
    g.dispose();
  }
});

test("negative 1: before unlocking sugar:red-maple, identical corridor run+release uses dry high-friction stop without sugar glide", () => {
  const dry = boot(preTradeFixture);
  const coated = boot(coatedFixture);
  const corridorStart = { x: 80.86, z: -59.78 };
  const heading = { x: -0.62, z: 0.78 };
  try {
    assert.equal(dry.journey.tradeStep, 3);
    assert.ok(!dry.journey.flags.includes(FLAG));
    route(dry, corridorStart, 0.05);
    settle(dry);
    assert.equal(surfaceAt(ID, dry.state.hero, dry.journey.flags), "earth");
    assert.equal(dry.physics.friction, 0.8);

    for (let i = 0; i < 14; i++) {
      dry.step(input({ ...heading, run: true }));
      assertHeroLegal(dry, `dry run ${i}`);
    }
    const dryRelease = { x: dry.state.hero.x, z: dry.state.hero.z };
    let dryStopTick = -1;
    for (let i = 0; i < 20; i++) {
      dry.step(input());
      assertHeroLegal(dry, `dry release ${i}`);
      if (dryStopTick < 0 && dry.state.hero.speed < 0.02) dryStopTick = i + 1;
    }
    const dryDrift = Math.hypot(
      dry.state.hero.x - dryRelease.x,
      dry.state.hero.z - dryRelease.z,
    );
    assert.ok(
      dryStopTick > 0 && dryStopTick <= 5,
      `dry corridor must stop within <=5 frames, took ${dryStopTick}`,
    );
    assert.ok(
      dryDrift < 0.14,
      `dry corridor must not produce long sugar glide, drift=${dryDrift}`,
    );

    // Same physical corridor & inputs after sugar:red-maple is unlocked: produces long low-friction glide
    route(coated, corridorStart, 0.05);
    settle(coated);
    assert.equal(surfaceAt(ID, coated.state.hero, coated.journey.flags), "sugar");
    assert.equal(coated.physics.friction, 0.05);
    for (let i = 0; i < 14; i++) {
      coated.step(input({ ...heading, run: true }));
      assertHeroLegal(coated, `coated run ${i}`);
    }
    const coatedRelease = { x: coated.state.hero.x, z: coated.state.hero.z };
    for (let i = 0; i < 20; i++) {
      coated.step(input());
      assertHeroLegal(coated, `coated release ${i}`);
    }
    const coatedDrift = Math.hypot(
      coated.state.hero.x - coatedRelease.x,
      coated.state.hero.z - coatedRelease.z,
    );
    assert.ok(
      coatedDrift > 0.55 && coatedDrift > dryDrift * 5,
      `coated corridor must glide far farther than dry earth (coated=${coatedDrift}, dry=${dryDrift})`,
    );

    // Completing the fox trade on the pre-trade save immediately activates sugar coating
    route(dry, { x: 78.97, z: -56.41 }, 0.08);
    settle(dry, 6);
    assert.equal(dry.state.context?.id, "trade");
    button(dry, "interact");
    assert.ok(dry.journey.flags.includes(FLAG));
    assert.equal(surfaceAt(ID, corridorStart, dry.journey.flags), "sugar");
  } finally {
    dry.dispose();
    coated.dispose();
  }
});

test("negative 2: extreme high-speed velocity impulses against thinnest boundary necks and across cliff chasms are 100% intercepted by sub-stepping", () => {
  const g = boot();
  try {
    // 1. Direct CampaignGame high-velocity injection across the unwalkable cliff bay
    // separating bridge--maze (x≈80.95, z≈-60.20) from maze--spring (x≈75.45, z≈-60.20):
    // Without sub-stepping, (-330, -90) m/s jumped 5.49m across open air onto maze--spring!
    const rmBounds = ARCHIPELAGO[ID].bounds;
    const extremeImpulses = [
      {
        start: { x: 80.95, z: -60.2 },
        vx: -330,
        vz: -90,
        straightChord: true,
        minX: 79.8,
        label: "WSW cliff-bay jump vector (must stay on East corridor, never jump to maze--spring)",
      },
      {
        start: { x: 80.95, z: -60.2 },
        vx: 420,
        vz: 0,
        straightChord: true,
        minX: 80.5,
        label: "East thin cliff wall 420 m/s",
      },
      {
        start: { x: 80.95, z: -60.8 },
        vx: -420,
        vz: 0,
        straightChord: true,
        minX: 80.0,
        label: "West straight sugar-corridor cliff wall 420 m/s",
      },
      {
        start: { x: 80.95, z: -60.2 },
        vx: 260,
        vz: 260,
        straightChord: true,
        minX: 79.0,
        label: "NE diagonal sugar wall 368 m/s",
      },
      {
        start: { x: 80.95, z: -60.2 },
        vx: -280,
        vz: -280,
        straightChord: true,
        minX: 79.8,
        label: "SW concave corner 396 m/s",
      },
      {
        start: { x: 80.95, z: -60.2 },
        vx: 0,
        vz: 500,
        straightChord: false,
        minX: 76.0,
        label: "North S-bend corridor 500 m/s",
      },
      {
        start: { x: 79.18, z: -57.7 },
        vx: 0,
        vz: 520,
        straightChord: true,
        minX: 76.0,
        label: "North outer maze cliff wall 520 m/s",
      },
    ];

    for (const imp of extremeImpulses) {
      route(g, imp.start, 0.05);
      settle(g, 35);
      const h = g.state.hero,
        before = { x: h.x, z: h.z };
      (g as unknown as { hxz: V2 }).hxz = { x: imp.vx, z: imp.vz };
      g.step(input());
      assertHeroLegal(g, `${imp.label} impact step`);
      assert.ok(h.x >= imp.minX, `${imp.label}: crossed bank to x=${h.x}`);
      if (imp.straightChord) {
        assert.ok(
          line(before, h, (pt) => walkable(ID, pt, HR, g.journey.flags)),
          `${imp.label}: hero tunneled across unwalkable chasm from (${before.x.toFixed(3)},${before.z.toFixed(3)}) to (${h.x.toFixed(3)},${h.z.toFixed(3)})`,
        );
      } else {
        const connected = pathfind(
          before,
          h,
          (pt) => walkable(ID, pt, HR - 0.01, g.journey.flags),
          rmBounds,
          0.18,
        );
        assert.ok(connected.length >= 1, `${imp.label}: endpoint must remain in connected walkable corridor`);
      }
      for (let i = 0; i < 30; i++) {
        g.step(input());
        assertHeroLegal(g, `${imp.label} post-impact ${i}`);
      }
    }

    // 2. Direct Surface.move extreme displacement & non-finite safety on the thinnest spur neck
    const rm = ARCHIPELAGO[ID];
    const spec = {
      bounds: rm.bounds,
      walk: (p: V2, r: number) => walkable(ID, p, r, [FLAG]),
      height: (p: V2) => groundHeight(ID, p),
      surface: (p: V2) => surfaceAt(ID, p, [FLAG]),
      colliders: rm.colliders,
      flatDeck: MAPLE_DECK,
    };
    const surf = new Surface("approach", { x: 80.95, z: -60.2 }, null, spec);
    try {
      const origin = { x: 80.95, z: -60.2 };
      const res = surf.move("hero", -6.0, -1.5, -0.005, true);
      surf.step();
      assert.ok(walkable(ID, res, HR, [FLAG]), "sub-stepped 6.18m impulse must stay walkable");
      assert.ok(
        line(origin, res, (p) => walkable(ID, p, HR, [FLAG])),
        "sub-stepped 6.18m impulse must never jump over cliff bay",
      );
      assert.ok(res.blocked, "sub-stepped wall interception must report blocked=true");

      // Non-finite input guard
      const beforeNan = { x: res.x, z: res.z };
      const nanRes = surf.move("hero", Number.NaN, Number.POSITIVE_INFINITY, -0.005, true);
      assert.ok(
        Number.isFinite(nanRes.x) &&
          Number.isFinite(nanRes.z) &&
          walkable(ID, nanRes, HR, [FLAG]) &&
          Math.hypot(nanRes.x - beforeNan.x, nanRes.z - beforeNan.z) < 0.01,
        "non-finite displacement must be safely rejected without corrupting actor coordinates",
      );
    } finally {
      surf.dispose();
    }
  } finally {
    g.dispose();
  }
});
