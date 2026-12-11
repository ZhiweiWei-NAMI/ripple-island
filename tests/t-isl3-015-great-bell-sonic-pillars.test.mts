import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import {
  BELL,
  BELL_SONIC,
  GREAT_BELL_HP,
  bellCoverShieldsTarget,
  bellSegmentContact,
  bellSonicLanes,
  bellWaveRadius,
} from "../src/game/bell.ts";
import { WORLD } from "../src/game/contract.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const GREAT_BELL_BOOK = readFileSync(
  new URL("./fixtures/earned-two-seal-great-bell-gate.json", import.meta.url),
  "utf8",
);

function startGreatBellArena() {
  const g = new CampaignGame("low");
  assert.equal(g.load(JSON.parse(GREAT_BELL_BOOK)), true);
  g.start();
  button(g, "interact");
  return g;
}

test("T-ISL3-015 positive 1: Great Bell spawns with HP 147, emits 4 evenly-spaced sonic fan voices, and supports Tide Shield parry", () => {
  const g = startGreatBellArena();
  try {
    const boss = g.state.boss;
    assert.ok(boss, "Great Bell boss must be present in purple-bell arena");
    assert.equal(boss.id, "great-bell");
    assert.equal(boss.maxHp, GREAT_BELL_HP);
    assert.equal(boss.hp, 147);

    let waveStartTick = -1;
    let firstSnap: { yaw: number; x: number; z: number; alive: boolean }[] = [];
    let midSnap: { x: number; z: number; radius: number }[] = [];
    let parryEvents = 0;
    let reflectEvents = 0;

    for (let i = 1; i <= 175; i++) {
      const move = i <= 105 ? { x: 1, z: 0 } : {};
      const guard =
        i >= 115 && i <= 129
          ? {
              heldGuard: true,
              ...(i === 115 ? { edges: new Set(["guard" as const]) } : {}),
            }
          : {};
      g.step(input({ ...move, ...guard }));
      const s = g.state;
      const m = s.bell;
      if (m?.phase === "wave" && m.age === 1 && waveStartTick < 0) {
        waveStartTick = i;
        assert.ok(m.sonic, "4 sonic lanes must spawn on wave age 1");
        assert.equal(m.sonic.length, 4, "Great Bell must fire exactly 4 sonic projectiles");
        firstSnap = m.sonic.map((lane) => ({
          yaw: lane.yaw,
          x: lane.x,
          z: lane.z,
          alive: lane.alive,
        }));
        assert.deepEqual(
          firstSnap.map((v) => v.alive),
          [true, true, true, true],
          "all 4 sonic voices start alive",
        );
        // Verify symmetric 4-way fan angular spacing matches BELL_SONIC.offsets.
        for (let k = 0; k < 4; k++) {
          assert.ok(
            Math.abs(firstSnap[k].yaw - (m.yaw + BELL_SONIC.offsets[k])) < 1e-9,
            `lane ${k} yaw must match fan offset ${BELL_SONIC.offsets[k]}`,
          );
          if (k > 0) {
            const gap = firstSnap[k].yaw - firstSnap[k - 1].yaw;
            assert.ok(Math.abs(gap - 0.36) < 1e-9, `adjacent fan spacing must be 0.36 rad, got ${gap}`);
          }
        }
      }
      if (m?.phase === "wave" && m.age === 6 && m.sonic && !midSnap.length) {
        midSnap = m.sonic.map((lane) => ({
          x: lane.x,
          z: lane.z,
          radius: Math.hypot(lane.x - m.origin.x, lane.z - m.origin.z),
        }));
      }
      for (const e of s.events) {
        if (e.tick !== s.tick) continue;
        if (e.kind === "tide-parry") parryEvents++;
        if (e.kind === "reflect-contact" && e.targetId === "great-bell") reflectEvents++;
      }
    }

    assert.ok(waveStartTick > 0, "Great Bell must enter wave phase during encounter");
    assert.equal(midSnap.length, 4);
    const expectedR6 = bellWaveRadius(6);
    for (const lane of midSnap) {
      assert.ok(Math.abs(lane.radius - expectedR6) < 1e-6, "sonic voices must advance uniformly at wave speed");
    }
    assert.equal(parryEvents, 1, "Tide Shield must parry Great Bell sonic voice cleanly");
    assert.equal(reflectEvents, 1, "reflected orb must strike Great Bell");
    assert.equal(g.state.boss!.hp, 124, "Tide parry reflection must drop Great Bell HP from 147 to 124 (-23)");
    assert.equal(g.state.hero.hp, 56, "parried sonic voice must deal 0 damage to hero");
  } finally {
    g.dispose();
  }
});

test("T-ISL3-015 positive 2: arena pillars strictly block Great Bell sonic voices with 0 hero damage", () => {
  const g = startGreatBellArena();
  try {
    const startHp = g.state.hero.hp;
    const northPillar = WORLD.arena.covers.find((c) => c.id === "slate-north")!;
    const southPillar = WORLD.arena.covers.find((c) => c.id === "stump-south")!;
    assert.ok(northPillar && southPillar, "both arena cover pillars must exist");

    const coverCrashes: { tick: number; x: number; z: number; targetId: string | undefined }[] = [];
    let heroHurtCount = 0;

    for (let i = 1; i <= 175; i++) {
      // Navigate behind the north stone pillar before the Great Bell wave reaches the cover.
      const cmd =
        i <= 24 || (i > 92 && i <= 102)
          ? { x: 1 }
          : i <= 92
            ? { x: 1, z: -1 }
            : {};
      g.step(input(cmd));
      const s = g.state;
      for (const e of s.events) {
        if (e.tick !== s.tick) continue;
        if (e.kind === "cover-crash" && e.sourceId === "great-bell" && e.target === "world") {
          coverCrashes.push({ tick: s.tick, x: e.x, z: e.z, targetId: e.targetId });
        }
        if (e.kind === "hurt" && e.target === "hero") heroHurtCount++;
      }
    }

    assert.ok(coverCrashes.length >= 2, "pillar cover must intercept incoming sonic lanes");
    for (const crash of coverCrashes) {
      assert.equal(crash.targetId, "slate-north");
      const dist = Math.hypot(crash.x - northPillar.x, crash.z - northPillar.z);
      assert.ok(Math.abs(dist - northPillar.r) < 1e-6, "sonic burst must dissipate on pillar surface");
    }
    assert.equal(heroHurtCount, 0, "hero sheltered behind pillar must take 0 damage");
    assert.equal(g.state.hero.hp, startHp, "hero HP must remain completely untouched behind pillar");

    // Analytical guard for both north & south arena pillars and degenerate segment inputs.
    const origin = { x: 3.25, z: -0.1 };
    const southYaw = Math.atan2(southPillar.x - origin.x, southPillar.z - origin.z);
    const behindSouth = {
      x: southPillar.x + Math.sin(southYaw) * (southPillar.r + 0.55),
      z: southPillar.z + Math.cos(southYaw) * (southPillar.r + 0.55),
    };
    assert.equal(
      bellCoverShieldsTarget(origin, southYaw, behindSouth, WORLD.metrics.heroRadius, WORLD.arena.covers, 6),
      true,
      "south pillar must also shelter hero along blocked ray",
    );
    assert.equal(bellSegmentContact(origin, behindSouth, southPillar, -0.5), null);
    assert.equal(bellSonicLanes(origin, southYaw).length, 4);
  } finally {
    g.dispose();
  }
});

test("T-ISL3-015 negative guards: exposed hero takes sonic damage, and out-of-range waves recycle with zero projectile leak", () => {
  // 1. Exposed hero in open lane takes real sonic damage (-16).
  const openGame = startGreatBellArena();
  try {
    const startHp = openGame.state.hero.hp;
    let hurtHits = 0;
    for (let i = 1; i <= 140; i++) {
      openGame.step(input(i <= 105 ? { x: 1, z: 0 } : {}));
      const s = openGame.state;
      if (s.events.some((e) => e.tick === s.tick && e.kind === "hurt" && e.target === "hero")) {
        hurtHits++;
      }
    }
    assert.equal(hurtHits, 1, "exposed hero in open sonic lane must be hit once");
    assert.equal(openGame.state.hero.hp, startHp - 16, "exposed hero must lose 16 HP from sonic hit");
  } finally {
    openGame.dispose();
  }

  // 2. Out-of-range wave completion recycles BellMeasure and leaks zero generic projectiles.
  const recycleGame = startGreatBellArena();
  try {
    let sawWave = false;
    let sawOpen = false;
    let sawRecycled = false;
    for (let i = 1; i <= 260; i++) {
      // Trigger Great Bell wave, then step back out of range so all 4 voices travel to BELL.max and expire.
      const cmd = i <= 60 ? { x: 1, z: 0 } : i <= 105 ? { x: -1, z: 0 } : {};
      recycleGame.step(input(cmd));
      const m = recycleGame.state.bell;
      if (m?.phase === "wave") sawWave = true;
      if (sawWave && m?.phase === "open") sawOpen = true;
      if (sawOpen && m === null) {
        sawRecycled = true;
        break;
      }
    }
    assert.equal(sawWave, true, "Great Bell must emit sonic wave");
    assert.equal(sawOpen, true, "wave must transition to open phase after exceeding BELL.wave ticks");
    assert.equal(sawRecycled, true, "BellMeasure and its 4 sonic lanes must recycle cleanly to null");
    assert.equal(
      recycleGame.journey.projectiles.length,
      0,
      "no sonic projectile may leak into journey.projectiles after wave expiry",
    );
  } finally {
    recycleGame.dispose();
  }
});
