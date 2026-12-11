import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD, type Pawn } from "../src/game/contract.ts";
import { floorLegal, len, readyPhysics, type Surface } from "../src/game/physics.ts";
import { ARCHIPELAGO, roomInfo } from "../src/islands/world.ts";
import { actorCatalog } from "../src/actors/creatures.ts";
import { button, input, route } from "./route-tools.ts";

await readyPhysics();

const gateDiary = JSON.parse(
  readFileSync(new URL("./fixtures/earned-zero-seal-moss-king-gate.json", import.meta.url), "utf8"),
);

function enterMorningBossArena(): CampaignGame {
  const g = new CampaignGame("low");
  assert.ok(g.load(gateDiary));
  g.start();
  assert.equal(g.state.journey?.island, "morning-moss");
  assert.equal(g.state.context?.id, "boss");
  button(g, "interact");
  assert.equal(g.journey.region, "arena");
  assert.equal(g.journey.encounter, "boss");
  assert.equal(g.state.boss?.id, "moss-king");
  assert.equal(g.state.boss?.hp, 104);
  return g;
}

function getSurface(g: CampaignGame): Surface {
  return (g as unknown as { body: Surface }).body;
}

function teleportPawnAndBody(g: CampaignGame, who: "hero" | "boss", x: number, z: number, yaw?: number) {
  const surface = getSurface(g);
  const p: Pawn = who === "hero" ? g.state.hero : g.state.boss!;
  p.x = x;
  p.z = z;
  p.vx = 0;
  p.vz = 0;
  p.speed = 0;
  if (yaw !== undefined) {
    p.yaw = yaw;
    p.attackYaw = yaw;
  }
  const rb = who === "hero" ? surface.heroBody : surface.foeBody!;
  const cur = rb.translation();
  rb.setTranslation({ x, y: cur.y, z }, true);
  rb.setNextKinematicTranslation({ x, y: cur.y, z });
  surface.world.step();
}

test("T-CHK-057 negative guard: living Moss King (hp > 0) enforces solid body push, Rapier collider, attack lock, and arena bounds", () => {
  const g = enterMorningBossArena();
  try {
    const s = g.state;
    const b = s.boss!;
    const surface = getSurface(g);
    const minSeparation = WORLD.metrics.heroRadius + WORLD.metrics.bossRadius + 0.035;

    assert.equal(surface.foeCollapsed, false);
    assert.equal(surface.foeCollider?.isSensor(), false);

    // Hold boss neutral so we strictly measure hero walking straight into the living boss trunk
    b.phase = "recover";
    b.phaseT = 0;
    b.phaseDuration = 180;
    teleportPawnAndBody(g, "boss", 1.5, 0.0, -Math.PI / 2);
    teleportPawnAndBody(g, "hero", -0.6, 0.0, Math.PI / 2);

    let minObservedGap = Infinity;
    for (let i = 0; i < 65; i++) {
      b.phase = "recover";
      b.phaseT = 1;
      b.phaseDuration = 180;
      g.step(input({ x: 1, z: 0, run: true }));
      assert.ok(b.hp > 0);
      const d = len(s.hero, b);
      minObservedGap = Math.min(minObservedGap, d);
      assert.ok(
        d >= minSeparation - 1e-3,
        `living boss must block overlap: got distance ${d.toFixed(4)} < ${minSeparation}`,
      );
      assert.ok(floorLegal("arena", s.hero, WORLD.metrics.heroRadius));
    }
    assert.ok(minObservedGap <= minSeparation + 0.05, "hero actually reached and pressed against living boss shell");

    // Living boss within 1.64m and 0.56 rad still attracts attack auto-aim
    const toBoss = Math.atan2(b.x - s.hero.x, b.z - s.hero.z);
    const offWish = toBoss + 0.32;
    g.step(
      input({
        x: Math.sin(offWish),
        z: Math.cos(offWish),
        heldAttack: true,
        edges: new Set(["attack"]),
      }),
    );
    const aimDiff = Math.abs(Math.atan2(Math.sin(s.hero.attackYaw - toBoss), Math.cos(s.hero.attackYaw - toBoss)));
    assert.ok(aimDiff < 1e-4, `living boss should lock attackYaw: diff=${aimDiff}`);

    // Arena outer boundary remains solid when pushing straight into north/south/east rims
    for (let i = 0; i < 120; i++) {
      g.step(input({ x: 0, z: -1, run: true }));
      assert.ok(floorLegal("arena", s.hero, WORLD.metrics.heroRadius));
    }
  } finally {
    g.dispose();
  }
});

test("T-CHK-057 extreme case 1: killing Moss King directly on top of the Seal #1 pedestal immediately clears collision/focus/aim-lock and allows straight-through pickup", () => {
  const g = enterMorningBossArena();
  try {
    const s = g.state;
    const j = g.journey;
    const b = s.boss!;
    const surface = getSurface(g);
    const pedestal = WORLD.arena.reward;

    // Position Moss King right on top of WORLD.arena.reward with lethal remaining HP
    teleportPawnAndBody(g, "boss", pedestal.x, pedestal.z, -Math.PI / 2);
    b.hp = 8;
    b.phase = "recover";
    b.phaseT = 5;
    b.phaseDuration = 60;

    // Position hero 1.32m west of the pedestal facing east (+X) and strike lethal ordinary cut
    teleportPawnAndBody(g, "hero", pedestal.x - 1.32, pedestal.z, Math.PI / 2);

    let killTick = -1;
    for (let i = 0; i < 20 && b.hp > 0; i++) {
      const press = i === 0;
      g.step(
        input({
          x: 0,
          z: 0,
          heldAttack: press,
          edges: press ? new Set(["attack"]) : new Set(),
        }),
      );
      if (b.hp <= 0) {
        killTick = s.tick;
        // Zero-delay collapse clearance on the very tick hp reaches 0
        assert.equal(b.phase, "dead");
        assert.equal(s.defeated, true);
        assert.equal(surface.foeCollapsed, true);
        assert.equal(surface.foeCollider?.isSensor(), true);
        assert.ok(len(b, pedestal) < 0.05, "Moss King died directly on top of the seal pedestal");
      }
    }
    assert.ok(killTick > 0, "Moss King was killed by real blade strike on pedestal");

    // Wait only until hero's attack animation finishes (still well inside dead phaseT < 32!),
    // then walk dead-straight (+X) right through Moss King's collapsing center onto the pedestal
    while (s.hero.phase === "attack") g.step(input());
    assert.ok(b.phase === "dead" && b.phaseT < 25, `still in early collapse animation: phaseT=${b.phaseT}`);

    let minCorpseDist = Infinity;
    let maxLateralDrift = 0;
    for (let i = 0; i < 55; i++) {
      g.step(input({ x: 1, z: 0 }));
      minCorpseDist = Math.min(minCorpseDist, len(s.hero, b));
      maxLateralDrift = Math.max(maxLateralDrift, Math.abs(s.hero.z - pedestal.z));
      if (len(s.hero, pedestal) < 0.12) break;
    }

    assert.ok(
      minCorpseDist < 0.15,
      `hero must pass freely right through collapsed Moss King center without invisible blocker (minDist=${minCorpseDist.toFixed(3)})`,
    );
    assert.ok(
      maxLateralDrift < 0.03,
      `hero straight walk must not be deflected sideways by dead boss (drift=${maxLateralDrift.toFixed(4)})`,
    );

    // Even while standing directly inside the collapsed boss footprint during collapse,
    // reward context is active and never hijacked by the dead boss
    assert.equal(s.context?.id, "reward");
    assert.equal(s.context?.label, "拾取钥印");

    button(g, "interact");
    assert.equal(s.claimed, true);
    assert.deepEqual(j.keys, ["morning-moss"]);
    assert.ok(j.skills.includes("wind"), "unlocked Whirlwind Slash (回风斩)");

    // Dead boss must NOT hijack attack auto-aim lock when swinging nearby off-axis
    teleportPawnAndBody(g, "hero", b.x - 0.85, b.z, Math.PI / 2);
    const toDeadBoss = Math.atan2(b.x - s.hero.x, b.z - s.hero.z);
    const desiredYaw = toDeadBoss + 0.36; // Within the 0.56 rad auto-lock cone if boss were alive
    const eventsBefore = s.events.length;
    g.step(
      input({
        x: Math.sin(desiredYaw),
        z: Math.cos(desiredYaw),
        heldAttack: true,
        edges: new Set(["attack"]),
      }),
    );
    const yawErr = Math.abs(Math.atan2(Math.sin(s.hero.attackYaw - desiredYaw), Math.cos(s.hero.attackYaw - desiredYaw)));
    assert.ok(yawErr < 1e-4, `dead boss must never hijack attackYaw: expected ${desiredYaw}, got ${s.hero.attackYaw}`);
    for (let i = 0; i < 14; i++) g.step(input());
    const newHitsOnCorpse = s.events
      .slice(eventsBefore)
      .filter((e) => e.target === "boss" && ["hit", "interrupt", "block"].includes(e.kind));
    assert.equal(newHitsOnCorpse.length, 0, "dead boss must not register combat hits or blocks");
  } finally {
    g.dispose();
  }
});

test("T-CHK-057 extreme case 2: killing Moss King in the center of the narrow arena exit channel allows unobstructed straight walk out to Morning Moss grove", () => {
  const g = enterMorningBossArena();
  try {
    const s = g.state;
    const j = g.journey;
    const b = s.boss!;
    const exit = WORLD.arena.exit; // { x: -8.25, z: -0.05 }

    // Place Moss King squarely in the narrow west exit throat along the centerline z = exit.z
    const throatX = -7.05;
    teleportPawnAndBody(g, "boss", throatX, exit.z, Math.PI / 2);
    b.hp = 8;
    b.phase = "recover";
    b.phaseT = 4;
    b.phaseDuration = 60;

    // Hero stands east of the exit throat facing west (-X) and kills Moss King in the doorway
    teleportPawnAndBody(g, "hero", throatX + 1.32, exit.z, -Math.PI / 2);
    g.step(
      input({
        x: 0,
        z: 0,
        heldAttack: true,
        edges: new Set(["attack"]),
      }),
    );
    for (let i = 0; i < 16 && b.hp > 0; i++) g.step(input());
    assert.equal(b.hp, 0);
    assert.equal(b.phase, "dead");
    assert.equal(s.defeated, true);

    // Grant Seal #1 via real pedestal pickup first, or walk from east of corpse straight west through the exit
    teleportPawnAndBody(g, "hero", WORLD.arena.reward.x, WORLD.arena.reward.z, -Math.PI / 2);
    g.syncCtx();
    assert.equal(s.context?.id, "reward");
    button(g, "interact");
    assert.deepEqual(j.keys, ["morning-moss"]);
    assert.ok(j.skills.includes("wind"));

    // Now align hero east of the corpse in the exit channel and walk DEAD STRAIGHT west (-X)
    // directly over the corpse center (throatX, exit.z) to WORLD.arena.exit (-8.25, -0.05)
    teleportPawnAndBody(g, "hero", throatX + 1.5, exit.z, -Math.PI / 2);
    while (s.hero.phase !== "idle" && s.hero.phase !== "walk") g.step(input());

    let minDistToExitCorpse = Infinity;
    let maxZDeviation = 0;
    let prevX = s.hero.x;
    for (let i = 0; i < 95; i++) {
      g.step(input({ x: -1, z: 0 }));
      assert.ok(s.hero.x <= prevX + 1e-5, "hero must advance monotonically westward without rebound");
      prevX = s.hero.x;
      minDistToExitCorpse = Math.min(minDistToExitCorpse, len(s.hero, b));
      maxZDeviation = Math.max(maxZDeviation, Math.abs(s.hero.z - exit.z));
      if (len(s.hero, exit) <= 0.25) break;
    }

    assert.ok(
      minDistToExitCorpse < 0.12,
      `hero walked straight through the center of the dead boss in the exit throat (minDist=${minDistToExitCorpse.toFixed(3)})`,
    );
    assert.ok(
      maxZDeviation < 0.03,
      `no lateral deflection around corpse in narrow exit channel (maxZDev=${maxZDeviation.toFixed(4)})`,
    );
    assert.ok(len(s.hero, exit) <= 0.25, "hero reached arena exit threshold unobstructed");
    assert.equal(s.context?.id, "return");
    assert.equal(s.context?.label, "离开试场");

    // Exit arena gate -> reliably unsealed, transitions cleanly back to Morning Moss land
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.equal(j.encounter, null);
    assert.equal(s.mode, "approach");
    assert.equal(s.boss, null);

    // Walk along Morning Moss island routes all the way back to Moss Grove Plaza (苔林广场 / grove)
    const grove = ARCHIPELAGO["morning-moss"].rooms.find((r) => r.id === "grove")!;
    route(g, grove.at, 0.45);
    assert.equal(roomInfo("morning-moss", s.hero).id, "grove");
    assert.equal(j.room, "苔林广场");
  } finally {
    g.dispose();
  }
});

test("T-CHK-057 visual collapse preservation: defeated Moss King keeps papercraft collapse animation without vanishing or NaN transforms", () => {
  const g = enterMorningBossArena();
  try {
    const s = g.state;
    const b = s.boss!;
    const actor = actorCatalog["moss-king"].create("moss-king") as unknown as {
      world: T.Group;
      rig: { skin: T.SkinnedMesh };
      update: (st: typeof s, p: Pawn) => void;
      dispose: () => void;
    };
    try {
      const sampleTopY = () => {
        const skin = actor.rig.skin;
        const v = new T.Vector3();
        let top = -Infinity;
        for (let i = 0; i < skin.geometry.attributes.position.count; i++) {
          skin.getVertexPosition(i, v).applyMatrix4(skin.matrixWorld);
          assert.ok(Number.isFinite(v.x + v.y + v.z), "deformed vertex must stay finite");
          top = Math.max(top, v.y);
        }
        return top;
      };

      actor.update(s, b);
      const standingTop = sampleTopY();
      assert.ok(standingTop > 2.1, `expected standing height > 2.1m, got ${standingTop}`);

      b.hp = 0;
      b.phase = "dead";
      b.phaseDuration = 76;
      for (let t = 1; t <= 76; t++) {
        s.tick++;
        s.elapsed = s.tick / 60;
        b.phaseT = t;
        b.progress = t / 76;
        actor.update(s, b);
        assert.equal(actor.world.visible, true, "papercraft collapse mesh remains visible");
      }
      const collapsedTop = sampleTopY();
      assert.ok(
        collapsedTop < standingTop * 0.6,
        `expected collapsed papercraft height < 60% of standing (${standingTop.toFixed(2)}m), got ${collapsedTop.toFixed(2)}m`,
      );
    } finally {
      actor.dispose();
    }
  } finally {
    g.dispose();
  }
});
