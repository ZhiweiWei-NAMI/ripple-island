import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import * as T from "three";
import { bellPaper } from "../src/fx/bell-paper.ts";
import { makeInkLines, type SkillInk } from "../src/fx/frame-ink.ts";
import { createSkillInk } from "../src/fx/skill-ink.ts";
import {
  BELL,
  BELL_SONIC,
  bellStart,
  bellWaveRadius,
  isOccludedByPillars,
  sweptPillarImpact,
  touchesBellWave,
} from "../src/game/bell.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD, type V2 } from "../src/game/contract.ts";
import { type Surface, floorLegal, readyPhysics } from "../src/game/physics.ts";
import type { Cmd } from "../src/game/simulation.ts";
import { button, goSite, input } from "./route-tools.ts";

await readyPhysics();

const GATE_FIXTURE = new URL(
  "./fixtures/earned-two-seal-great-bell-gate.json",
  import.meta.url,
);

function enterBellHall(): CampaignGame {
  const g = new CampaignGame("low");
  assert.ok(g.load(JSON.parse(readFileSync(GATE_FIXTURE, "utf8"))));
  g.start();
  // Rest at Purple Bell shrine so HP=100, then enter Great Bell Hall via boss gate.
  goSite(g, "rest");
  button(g, "interact");
  for (let t = 0; t < 40; t++) g.step(input());
  goSite(g, "boss");
  assert.equal(g.state.context?.id, "boss");
  button(g, "interact");
  assert.equal(g.journey.island, "purple-bell");
  assert.equal(g.journey.region, "arena");
  assert.equal(g.journey.encounter, "boss");
  assert.equal(g.state.boss?.id, "great-bell");
  assert.equal(g.state.boss?.maxHp, 147);
  assert.equal(g.state.boss?.hp, 147);
  assert.equal(g.state.hero.hp, 100);
  return g;
}

function teleportArenaActors(
  g: CampaignGame,
  bossPos: V2,
  heroPos: V2,
): void {
  const body = (g as unknown as { body: Surface }).body;
  const s = g.state,
    b = s.boss!,
    h = s.hero;
  assert.ok(
    floorLegal("arena", bossPos, WORLD.metrics.bossRadius),
    "boss placement must be legal arena floor",
  );
  assert.ok(
    floorLegal("arena", heroPos, WORLD.metrics.heroRadius),
    "hero placement must be legal arena floor",
  );
  body.foeBody!.setTranslation({ x: bossPos.x, y: 0.9, z: bossPos.z }, true);
  body.heroBody!.setTranslation({ x: heroPos.x, y: 0.9, z: heroPos.z }, true);
  b.x = bossPos.x;
  b.z = bossPos.z;
  b.y = 0;
  b.vx = b.vz = b.speed = 0;
  h.x = heroPos.x;
  h.z = heroPos.z;
  h.y = 0;
  h.vx = h.vz = h.speed = 0;
  b.yaw = Math.atan2(heroPos.x - bossPos.x, heroPos.z - bossPos.z);
  h.yaw = Math.atan2(bossPos.x - heroPos.x, bossPos.z - heroPos.z);
}

const dist = (a: V2, b: V2) => Math.hypot(a.x - b.x, a.z - b.z);
const normAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

test("T-CHK-080 geometry & FX: swept segment catches single-frame pillar tunneling, blocks radial wave behind covers, and clips ground paper shadow", () => {
  const covers = WORLD.arena.covers;
  assert.equal(covers.length, 2);

  for (const pillar of covers) {
    // 4.4m single-tick displacement straight through pillar center (far exceeding 2 * pillar.r)
    const from = { x: pillar.x + 2.2, z: pillar.z + 0.12 };
    const to = { x: pillar.x - 2.2, z: pillar.z + 0.12 };
    assert.ok(
      dist(to, pillar) > pillar.r + BELL_SONIC.radius,
      "discrete post-step endpoint lies completely outside pillar collider",
    );
    const hit = sweptPillarImpact(from, to, BELL_SONIC.radius, covers);
    assert.ok(hit, `sweptPillarImpact must catch tunneling across ${pillar.id}`);
    assert.equal(hit.id, pillar.id);
    assert.ok(hit.t > 0 && hit.t < 1);
    assert.ok(
      Math.abs(dist(hit.center, pillar) - (pillar.r + BELL_SONIC.radius)) < 1e-6,
    );
    assert.ok(Math.abs(dist(hit.surface, pillar) - pillar.r) < 1e-6);
    // Surface contact must sit on the incoming (+x) front face of the pillar.
    assert.ok(hit.surface.x > pillar.x && hit.nx > 0.9);

    // Acoustic occlusion blocks radial bell wave strictly behind the pillar within 3.84m range.
    const bellOrigin = { x: pillar.x + 1.85, z: pillar.z };
    const heroTightBehind = {
      x: pillar.x - (pillar.r + WORLD.metrics.heroRadius + 0.02),
      z: pillar.z,
    };
    const dHero = dist(bellOrigin, heroTightBehind);
    assert.ok(dHero < BELL.max && dHero > BELL.min);
    assert.equal(isOccludedByPillars(bellOrigin, heroTightBehind, covers), true);

    const yaw = Math.atan2(
      heroTightBehind.x - bellOrigin.x,
      heroTightBehind.z - bellOrigin.z,
    );
    const m = bellStart(bellOrigin, yaw, 1, 1);
    m.phase = "wave";
    for (let age = 1; age <= BELL.wave; age++) {
      m.age = age;
      m.radius = bellWaveRadius(age);
      assert.equal(
        touchesBellWave(m, heroTightBehind, WORLD.metrics.heroRadius, covers),
        false,
        `radial bell wave must deal 0 contact through ${pillar.id} at age=${age}`,
      );
    }
    // Without covers, at the matching radius the exact same position WOULD be touched.
    const matchAge = Array.from({ length: BELL.wave }, (_, i) => i + 1).reduce(
      (best, age) =>
        Math.abs(bellWaveRadius(age) - dHero) <
        Math.abs(bellWaveRadius(best) - dHero)
          ? age
          : best,
      1,
    );
    m.age = matchAge;
    m.radius = bellWaveRadius(matchAge);
    assert.equal(
      touchesBellWave(m, heroTightBehind, WORLD.metrics.heroRadius, []),
      true,
    );
  }

  // Verify ground warning/wave paper shader receives active pillar cover uniforms & live sonic ink draws cleanly.
  const floorMesh = new T.Mesh(new T.PlaneGeometry(16, 12));
  const paper = bellPaper(floorMesh);
  const m = bellStart({ x: 2.2, z: 0 }, -Math.PI / 2, 1, 3);
  m.phase = "wave";
  m.age = 10;
  m.radius = bellWaveRadius(10);
  paper.draw(m, false, true);
  const u = (paper.mesh.material as T.ShaderMaterial).uniforms;
  assert.equal(u.uCover0.value.z, covers[0].r);
  assert.equal(u.uCover1.value.z, covers[1].r);
  paper.draw(m, false, false, [covers[1].id]);
  assert.equal(u.uCover0.value.z, covers[0].r);
  assert.equal(u.uCover1.value.z, 0);

  const colors: string[] = [];
  const sink: SkillInk = {
    tri(_a, _b, _c, col) {
      colors.push(col);
    },
    quad(_a, _b, _c, _d, col) {
      colors.push(col);
    },
  };
  const skillInk = createSkillInk(makeInkLines().stroke);
  skillInk.liveShot(
    sink,
    {
      id: 1,
      kind: "wave",
      source: "great-bell",
      x: 1.1,
      y: 0.32,
      z: 0,
      vx: -BELL_SONIC.speed,
      vz: 0,
      radius: BELL_SONIC.radius,
      ttl: 20,
      reflected: false,
    },
    new T.Vector3(1, 0, 0),
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 0, 1),
    false,
    false,
  );
  assert.ok(colors.includes("#4d2d66") && colors.includes("#f2dcff"));
  paper.dispose();
  floorMesh.geometry.dispose();
});

test("T-CHK-080 positive 1: Great Bell emits 4 spreading sonic waves on open sightline and hits an undodging player", () => {
  const g = enterBellHall();
  try {
    const s = g.state,
      b = s.boss!,
      h = s.hero;
    // Open central sightline (z = 0.15): clear of both slate-north (z=-2.5) and stump-south (z=2.74).
    teleportArenaActors(g, { x: 2.8, z: 0.15 }, { x: 0.2, z: 0.15 });
    assert.equal(isOccludedByPillars(b, h, WORLD.arena.covers), false);

    let ringTick = -1;
    let launchedBearings: number[] = [];
    for (let t = 1; t <= 165; t++) {
      g.step(input());
      const ring = s.events.find(
        (e) => e.tick === s.tick && e.kind === "bell-ring",
      );
      if (ring) {
        ringTick = s.tick;
        const waves = g.journey.projectiles.filter(
          (q) => q.source === "great-bell" && q.kind === "wave" && !q.reflected,
        );
        assert.equal(
          waves.length,
          4,
          "Great Bell must emit exactly 4 sonic wave projectiles",
        );
        const bellYaw = s.bell!.yaw;
        launchedBearings = waves
          .map((q) => normAngle(Math.atan2(q.vx, q.vz) - bellYaw))
          .sort((x, y) => x - y);
        for (let i = 0; i < 4; i++) {
          assert.ok(
            Math.abs(launchedBearings[i] - BELL_SONIC.offsets[i]) < 1e-6,
            `wave[${i}] bearing must match BELL_SONIC.offsets[${i}]`,
          );
        }
      }
    }

    assert.ok(ringTick > 0, "Great Bell must ring after windup");
    assert.equal(launchedBearings.length, 4);
    const hurt = s.events.find(
      (e) => e.kind === "hurt" && e.sourceId === "great-bell",
    );
    assert.ok(hurt, "unoccluded player must be hit by Great Bell sonic wave");
    assert.equal(hurt.health?.owner, "hero");
    assert.equal(hurt.health?.before, 100);
    assert.ok((hurt.health?.after ?? 100) < 100);
    assert.equal(h.hp, hurt.health?.after);
  } finally {
    g.dispose();
  }
});

test("T-CHK-080 positive 2: Tide Shield perfect parry reflects sonic wave into clapper, deals 23 damage and stuns Great Bell", () => {
  const g = enterBellHall();
  try {
    const s = g.state,
      b = s.boss!,
      h = s.hero;
    assert.ok(g.journey.skills.includes("tide"));
    teleportArenaActors(g, { x: 2.8, z: 0.15 }, { x: 0.2, z: 0.15 });

    let parried = false;
    let reflectedHit = false;
    for (let t = 1; t <= 185; t++) {
      // Raise Tide Shield right before sonic wave reaches the 2.6m open distance.
      const incoming = g.journey.projectiles.filter(
        (q) => q.source === "great-bell" && !q.reflected && q.ttl > 0,
      );
      const nearest = incoming.reduce(
        (best, q) => Math.min(best, dist(h, q)),
        Infinity,
      );
      const pressGuard =
        !parried &&
        h.phase !== "guard" &&
        nearest <=
          WORLD.metrics.heroRadius + BELL_SONIC.radius + BELL_SONIC.speed / 30;
      const holdGuard = !parried && (pressGuard || h.phase === "guard");
      const edges = new Set<Cmd>(pressGuard ? ["guard"] : []);
      g.step(input({ heldGuard: holdGuard, edges }));

      if (
        s.events.some((e) => e.tick === s.tick && e.kind === "tide-parry") &&
        s.events.some((e) => e.tick === s.tick && e.kind === "reflect")
      ) {
        parried = true;
        const returning = g.journey.projectiles.find(
          (q) => q.source === "great-bell" && q.reflected && q.ttl > 0,
        );
        assert.ok(
          returning?.resonator,
          "parried sonic wave must turn into a 3D clapper-homing resonator wave",
        );
      }
      const hit = s.events.find(
        (e) =>
          e.tick === s.tick &&
          e.kind === "reflect-contact" &&
          e.targetId === "great-bell",
      );
      if (hit) {
        reflectedHit = true;
        assert.deepEqual(hit.health, {
          owner: "great-bell",
          before: 147,
          after: 124,
        });
        assert.equal(b.phase, "hurt");
        assert.equal(b.phaseDuration, BELL.stunned);
        assert.equal(s.bell?.phase, "stunned");
        assert.equal(
          g.journey.projectiles.filter(
            (q) => q.source === "great-bell" && !q.reflected && q.ttl > 0,
          ).length,
          0,
          "staggering Great Bell must clear any unreflected sibling waves",
        );
      }
    }

    assert.equal(parried, true, "Tide Shield must parry incoming sonic wave");
    assert.equal(
      reflectedHit,
      true,
      "reflected sonic wave must strike Great Bell clapper",
    );
    assert.equal(h.hp, 100, "perfect parry must take 0 hero damage");
    assert.equal(
      s.events.some((e) => e.kind === "hurt" && e.target === "hero"),
      false,
    );
  } finally {
    g.dispose();
  }
});

for (const scenario of [
  {
    pillarId: "slate-north",
    bossPos: { x: 0.72, z: -2.05 },
  },
  {
    pillarId: "stump-south",
    bossPos: { x: 3.35, z: 2.18 },
  },
] as const) {
  test(`T-CHK-080 negative (${scenario.pillarId}): colliding sonic waves shatter immediately on pillar front and deal strictly 0 damage to hero pressed tight behind pillar`, () => {
    const g = enterBellHall();
    try {
      const s = g.state,
        h = s.hero,
        pillar = WORLD.arena.covers.find((c) => c.id === scenario.pillarId)!;
      // Place hero pressed tight against the back of the pillar (2 cm skin clearance outside Rapier cover cylinder),
      // directly opposite Great Bell and well inside the 3.84m sonic wave max range.
      const awayX = pillar.x - scenario.bossPos.x,
        awayZ = pillar.z - scenario.bossPos.z,
        awayLen = Math.hypot(awayX, awayZ),
        ux = awayX / awayLen,
        uz = awayZ / awayLen;
      const heroTightBehind = {
        x: pillar.x + ux * (pillar.r + WORLD.metrics.heroRadius + 0.02),
        z: pillar.z + uz * (pillar.r + WORLD.metrics.heroRadius + 0.02),
      };
      teleportArenaActors(g, scenario.bossPos, heroTightBehind);

      const heroAnchor = { x: h.x, z: h.z };
      const rangeToHero = dist(scenario.bossPos, heroTightBehind);
      assert.ok(
        rangeToHero > BELL.min && rangeToHero < BELL.max - 0.35,
        `sheltered hero must stand inside Great Bell's nominal 3.84m sonic reach (got ${rangeToHero.toFixed(3)}m)`,
      );
      assert.equal(
        isOccludedByPillars(scenario.bossPos, heroTightBehind, WORLD.arena.covers),
        true,
      );

      let emittedCount = 0;
      let pillarCrashes = 0;
      for (let t = 1; t <= 155; t++) {
        g.step(input());
        if (
          s.events.some((e) => e.tick === s.tick && e.kind === "bell-ring")
        ) {
          const waves = g.journey.projectiles.filter(
            (q) => q.source === "great-bell" && !q.reflected,
          );
          emittedCount = waves.length;
        }
        for (const e of s.events) {
          if (
            e.tick === s.tick &&
            e.kind === "cover-crash" &&
            e.sourceId === "great-bell" &&
            e.targetId === pillar.id
          ) {
            pillarCrashes++;
            // Impact mark must sit on the front side of the pillar facing Great Bell, never behind it.
            const dotFront =
              (e.x - pillar.x) * -ux + (e.z - pillar.z) * -uz;
            assert.ok(
              dotFront > 0,
              "sonic wave dissipation must occur on the front stone surface facing Great Bell",
            );
          }
        }
        // No live projectile may ever tunnel through the pillar into its rear shadow.
        for (const q of g.journey.projectiles) {
          if (q.source !== "great-bell" || q.ttl <= 0) continue;
          assert.equal(
            isOccludedByPillars(
              s.bell?.origin ?? scenario.bossPos,
              q,
              [pillar],
            ),
            false,
            `live sonic wave must never tunnel through ${pillar.id} into its rear shadow`,
          );
        }
        // Strictly 0 hidden damage, 0 hitFlash, 0 hurt state, and 0 knockback on every tick.
        assert.equal(h.hp, 100);
        assert.equal(h.hitFlash, 0);
        assert.notEqual(h.phase, "hurt");
        assert.ok(
          dist(h, heroAnchor) < 0.03,
          "hero pressed tight behind pillar must experience 0 knockback",
        );
      }

      assert.equal(emittedCount, 4);
      assert.ok(
        pillarCrashes >= 2,
        `expected pillar-bound sonic rays to crash & dissipate on ${pillar.id} (got ${pillarCrashes})`,
      );
      assert.equal(
        s.events.some((e) => e.kind === "hurt" && e.target === "hero"),
        false,
        "strictly 0 hurt receipts behind stone pillar",
      );
    } finally {
      g.dispose();
    }
  });

  test(`T-CHK-080 anti-tunneling (${scenario.pillarId}): 4.0m/tick single-frame high-speed sonic waves cannot tunnel across pillar to hurt sheltered hero`, () => {
    const g = enterBellHall();
    try {
      const s = g.state,
        b = s.boss!,
        h = s.hero,
        pillar = WORLD.arena.covers.find((c) => c.id === scenario.pillarId)!;
      const awayX = pillar.x - scenario.bossPos.x,
        awayZ = pillar.z - scenario.bossPos.z,
        awayLen = Math.hypot(awayX, awayZ),
        ux = awayX / awayLen,
        uz = awayZ / awayLen;
      const heroTightBehind = {
        x: pillar.x + ux * (pillar.r + WORLD.metrics.heroRadius + 0.02),
        z: pillar.z + uz * (pillar.r + WORLD.metrics.heroRadius + 0.02),
      };
      teleportArenaActors(g, scenario.bossPos, heroTightBehind);

      // Step until Great Bell launches its 4 sonic waves, then boost their velocity to 240 m/s (4.0m in 1 tick)
      // so a single frame would jump right over the entire pillar AND through the hero without swept collision.
      let boosted = false;
      for (let t = 1; t <= 125; t++) {
        g.step(input());
        if (
          !boosted &&
          s.events.some((e) => e.tick === s.tick && e.kind === "bell-ring")
        ) {
          const waves = g.journey.projectiles.filter(
            (q) => q.source === "great-bell" && !q.reflected,
          );
          assert.equal(waves.length, 4);
          const aimYaw = Math.atan2(ux, uz);
          for (let i = 0; i < waves.length; i++) {
            const rayYaw = aimYaw + [-0.14, -0.05, 0.05, 0.14][i];
            waves[i].x = scenario.bossPos.x + Math.sin(rayYaw) * 0.55;
            waves[i].z = scenario.bossPos.z + Math.cos(rayYaw) * 0.55;
            waves[i].vx = Math.sin(rayYaw) * 240;
            waves[i].vz = Math.cos(rayYaw) * 240;
          }
          boosted = true;
          // Next single step advances 4.0m across the pillar!
          g.step(input());
          const crashes = s.events.filter(
            (e) =>
              e.tick === s.tick &&
              e.kind === "cover-crash" &&
              e.sourceId === "great-bell" &&
              e.targetId === pillar.id,
          );
          assert.equal(
            crashes.length,
            4,
            "all 4 high-speed rays crossing pillar must immediately shatter on the pillar in that single tick",
          );
          assert.equal(
            g.journey.projectiles.filter((q) => q.source === "great-bell")
              .length,
            0,
            "shattered high-speed waves must be immediately destroyed (ttl = 0)",
          );
          break;
        }
      }

      assert.equal(boosted, true);
      assert.equal(h.hp, 100);
      assert.equal(h.hitFlash, 0);
      assert.equal(
        s.events.some((e) => e.kind === "hurt" && e.target === "hero"),
        false,
      );
      assert.equal(b.hp, 147);
    } finally {
      g.dispose();
    }
  });
}

test("T-CHK-080 input-only campaign route: pure WASD navigation behind slate-north shatters Great Bell sonic waves on stone with strictly 0 hidden damage", () => {
  const g = enterBellHall();
  try {
    const s = g.state,
      h = s.hero,
      b = s.boss!,
      pillar = WORLD.arena.covers[0]; // slate-north (-1.24, -2.5, r=0.64)
    let occludedRings = 0;
    let crashes = 0;

    for (let t = 1; t <= 340; t++) {
      const refOrigin = s.bell ? s.bell.origin : b;
      const awayX = pillar.x - refOrigin.x,
        awayZ = pillar.z - refOrigin.z,
        L = Math.hypot(awayX, awayZ) || 1;
      const tx =
        pillar.x + (awayX / L) * (pillar.r + WORLD.metrics.heroRadius + 0.01);
      const tz =
        pillar.z + (awayZ / L) * (pillar.r + WORLD.metrics.heroRadius + 0.01);
      const dx = tx - h.x,
        dz = tz - h.z,
        d = Math.hypot(dx, dz);
      // Walk behind slate-north and hold flush against the stone's rear face during windup, then stand hands-off during wave flight.
      const cmd =
        s.bell?.phase === "wave"
          ? {}
          : d > 0.025
            ? { x: dx / d, z: dz / d, run: d > 0.3 }
            : { x: -awayX / L, z: -awayZ / L, run: false };
      g.step(input(cmd));

      if (
        s.events.some((e) => e.tick === s.tick && e.kind === "bell-ring") &&
        s.bell &&
        dist(s.bell.origin, h) < BELL.max &&
        isOccludedByPillars(s.bell.origin, h, [pillar])
      ) {
        occludedRings++;
      }
      crashes += s.events.filter(
        (e) =>
          e.tick === s.tick &&
          e.kind === "cover-crash" &&
          e.sourceId === "great-bell" &&
          e.targetId === pillar.id,
      ).length;
      assert.equal(h.hp, 100);
      assert.equal(h.hitFlash, 0);
    }

    assert.ok(
      occludedRings >= 1,
      "Great Bell must discharge within 3.84m range while hero is sheltered behind slate-north",
    );
    assert.ok(
      crashes >= 2,
      `incoming sonic waves must shatter on slate-north (got ${crashes})`,
    );
    assert.equal(
      s.events.some((e) => e.kind === "hurt" && e.target === "hero"),
      false,
    );
  } finally {
    g.dispose();
  }
});
