import test from "node:test";
import assert from "node:assert/strict";
import {
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Object3D,
  OctahedronGeometry,
  RingGeometry,
  Vector3,
} from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { WORLD } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { parseDiary } from "../src/game/save.ts";
import {
  ARCHIPELAGO,
  MOSS_FOG_GATE,
  closedVaultAt,
  dist,
  groundHeight,
  mossFogOpen,
  roomAt,
  signedLand,
  siteOf,
  walkable,
  type WorldPoint as P,
} from "../src/islands/world.ts";
import {
  WalkNotes,
  objective,
  type Goal,
} from "../src/presentation/quest.ts";
import {
  MAX_TRAIL_BEADS,
  chartPath,
  emptyGuideCache,
  spaceFor,
  syncTrailMeshes,
} from "../src/presentation/quest-path.ts";
import { setTrail } from "../src/presentation/trail-link.ts";
import { button, fight, goSite, input, route } from "./route-tools.ts";

await readyPhysics();

const ID = "morning-moss" as const;
const ISLAND = ARCHIPELAGO[ID];
const GROVE = ISLAND.rooms.find((r) => r.id === "grove")!;
const MIST = ISLAND.rooms.find((r) => r.id === "mist")!;
const COVE = ISLAND.rooms.find((r) => r.id === "cove")!;
const CHEST = siteOf(ID, "chest")!;
const PUZZLE = siteOf(ID, "puzzle")!;
const BOSS = siteOf(ID, "boss")!;
const DOCK = ISLAND.dock.land;
const ARENA_EXIT_LAND: P = {
  x: ISLAND.landmarks.find((l) => l.id === "arena-return-safe")?.at.x ?? 4.858,
  z: ISLAND.landmarks.find((l) => l.id === "arena-return-safe")?.at.z ?? -9.46,
};

function fogAxes(p: P) {
  const dx = p.x - MOSS_FOG_GATE.center.x,
    dz = p.z - MOSS_FOG_GATE.center.z;
  return {
    along: dx * MOSS_FOG_GATE.forward.x + dz * MOSS_FOG_GATE.forward.z,
    side: Math.abs(dx * MOSS_FOG_GATE.side.x + dz * MOSS_FOG_GATE.side.z),
  };
}

function makeTrailRig() {
  const mat = new MeshBasicMaterial();
  const footing = new InstancedMesh(new OctahedronGeometry(1, 0), mat, MAX_TRAIL_BEADS);
  const lights = new InstancedMesh(new OctahedronGeometry(1, 0), mat, MAX_TRAIL_BEADS);
  const ring = new InstancedMesh(new RingGeometry(0.26, 0.38, 28), mat, 2);
  footing.visible = lights.visible = ring.visible = false;
  footing.count = lights.count = ring.count = 0;
  const cache = emptyGuideCache();
  const dummy = new Object3D();
  return { footing, lights, ring, cache, dummy };
}

function instanceY(mesh: InstancedMesh, index: number) {
  const m = new Matrix4();
  const pos = new Vector3();
  mesh.getMatrixAt(index, m);
  pos.setFromMatrixPosition(m);
  return pos.y;
}

function rest(g: CampaignGame, frames = 6) {
  for (let i = 0; i < frames; i++) g.step(input());
}

function blowOpenWaterfallFog(g: CampaignGame) {
  goSite(g, "puzzle");
  // Face downstream toward the paper-fog wind-knot and swing the 3-beat combo (3rd hit = wind slash).
  const fx = MOSS_FOG_GATE.forward.x,
    fz = MOSS_FOG_GATE.forward.z;
  g.step(input({ x: fx * 0.25, z: fz * 0.25 }));
  rest(g, 2);
  for (let guard = 0; guard < 12 && !g.journey.flags.includes("puzzle:morning-moss"); guard++) {
    button(g, "attack");
    for (let t = 0; t < 26 && !g.journey.flags.includes("puzzle:morning-moss"); t++) {
      g.step(input());
    }
  }
  assert.ok(
    g.journey.flags.includes("puzzle:morning-moss"),
    "3rd-beat wind slash must permanently clear puzzle:morning-moss",
  );
  assert.equal(mossFogOpen(g.journey.flags), true);
}

function auditFogCrossingTrail(
  g: CampaignGame,
  label: string,
  goal: Goal,
  expectChestDepth = true,
) {
  const rig = makeTrailRig();
  setTrail(g.state, true, goal);
  const snap = syncTrailMeshes(
    g.state,
    rig.cache,
    rig.footing,
    rig.lights,
    rig.ring,
    rig.dummy,
  );
  assert.ok(snap.points.length >= 5, `${label}: expected continuous bead sequence`);
  assert.equal(rig.footing.visible, true);
  assert.equal(rig.lights.visible, true);
  assert.equal(rig.ring.visible, true);
  assert.equal(rig.footing.count, snap.points.length);
  assert.equal(rig.lights.count, snap.points.length);
  assert.equal(rig.ring.count, 2);
  assert.ok(snap.ring, `${label}: expected ground convergence ring`);

  const chain: P[] = [{ x: g.state.hero.x, z: g.state.hero.z }, ...snap.points];
  let samplesInFogBand = 0;
  let minDistToFogCenter = Infinity;
  let minWallGorge = Infinity;
  let minCollider = Infinity;
  let maxAlong = -Infinity;

  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1],
      b = chain[i],
      segLen = dist(a, b),
      steps = Math.max(1, Math.ceil(segLen / 0.008));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const pt: P = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      assert.equal(
        walkable(ID, pt, 0.32, g.journey.flags),
        true,
        `${label}: sample (${pt.x.toFixed(3)}, ${pt.z.toFixed(3)}) must be walkable`,
      );
      const { along, side } = fogAxes(pt);
      maxAlong = Math.max(maxAlong, along);
      minDistToFogCenter = Math.min(minDistToFogCenter, dist(pt, MOSS_FOG_GATE.center));
      if (Math.abs(along) <= 0.35 && side <= MOSS_FOG_GATE.halfWidth) {
        samplesInFogBand++;
      }
      if (along >= -1.4 && along <= 0.8 && side <= MOSS_FOG_GATE.halfWidth + 0.25) {
        const wallMargin = -signedLand(ISLAND, pt);
        minWallGorge = Math.min(minWallGorge, wallMargin);
      }
      for (const c of ISLAND.colliders) {
        minCollider = Math.min(minCollider, Math.hypot(pt.x - c.x, pt.z - c.z) - c.r);
      }
    }
  }

  const adjSteps: number[] = [];
  for (let i = 1; i < snap.points.length; i++) {
    adjSteps.push(dist(snap.points[i - 1], snap.points[i]));
  }
  const minStep = Math.min(...adjSteps);
  const maxStep = Math.max(...adjSteps);

  // Terrain flush check: every bead and convergence ring locks to groundHeight without floating or burying.
  for (let i = 0; i < snap.points.length; i++) {
    const gh = groundHeight(ID, snap.points[i]);
    const fy = instanceY(rig.footing, i);
    const ly = instanceY(rig.lights, i);
    assert.ok(Math.abs(fy - (gh + 0.054)) < 1e-5, `${label}: footing[${i}] height mismatch`);
    assert.ok(Math.abs(ly - (gh + 0.078)) < 1e-5, `${label}: lights[${i}] height mismatch`);
  }
  const ringGh = groundHeight(ID, snap.ring!);
  assert.ok(Math.abs(instanceY(rig.ring, 0) - (ringGh + 0.042)) < 1e-5);
  assert.ok(Math.abs(instanceY(rig.ring, 1) - (ringGh + 0.048)) < 1e-5);

  const ringTargetDist = dist(snap.ring!, goal.target!);
  assert.ok(samplesInFogBand >= 40, `${label}: expected dense samples through former fog band, got ${samplesInFogBand}`);
  assert.ok(minDistToFogCenter <= 0.32, `${label}: trail must pass near fog doorway center, got ${minDistToFogCenter}`);
  assert.ok(minWallGorge >= 0.56, `${label}: gorge wall clearance too tight: ${minWallGorge}`);
  assert.ok(minCollider >= 0.36, `${label}: collider clearance too tight: ${minCollider}`);
  assert.ok(minStep >= 0.36 && maxStep <= 0.74, `${label}: uneven bead spacing [${minStep}, ${maxStep}]`);
  assert.ok(maxStep - minStep <= 0.06, `${label}: adjacent bead steps must be uniform [${minStep}, ${maxStep}]`);
  assert.ok(
    maxAlong > (expectChestDepth ? 0.95 : 0.50),
    `${label}: trail must penetrate inside secret chamber, maxAlong=${maxAlong}`,
  );
  assert.equal(roomAt(ID, snap.points[snap.points.length - 1]), "瀑布密室");
  assert.equal(roomAt(ID, snap.ring!), "瀑布密室");
  assert.ok(ringTargetDist <= 1.5, `${label}: convergence ring must sit <= 1.5m before target, got ${ringTargetDist}`);
  assert.ok(ringTargetDist <= (goal.reach ?? 0.92), `${label}: convergence ring must sit within interaction reach`);

  return {
    beads: snap.points.length,
    minStep: Number(minStep.toFixed(3)),
    maxStep: Number(maxStep.toFixed(3)),
    minDistToFogCenter: Number(minDistToFogCenter.toFixed(3)),
    minWallGorge: Number(minWallGorge.toFixed(3)),
    minCollider: Number(minCollider.toFixed(3)),
    samplesInFogBand,
    maxAlong: Number(maxAlong.toFixed(3)),
    ringTargetDist: Number(ringTargetDist.toFixed(3)),
  };
}

test("T-CHK-053: pre-fog negative guards, wind-slash fog clear, multi-origin smooth fog-crossing trail, toggle-off zeroing, and save/reload parity", () => {
  const g = new CampaignGame("low");
  const notes = new WalkNotes();
  try {
    g.start();
    rest(g, 6);

    // 1. Negative Guard A (0 seals, before wind): closed fog blocks physical entry & all cove/chest trails.
    assert.equal(g.journey.skills.includes("wind"), false);
    assert.equal(g.journey.flags.includes("puzzle:morning-moss"), false);
    assert.equal(walkable(ID, PUZZLE, 0.365, g.journey.flags), true, "upstream puzzle spot stays reachable");
    assert.equal(walkable(ID, COVE.at, 0.32, g.journey.flags), false, "closed fog seals cove room");
    assert.equal(walkable(ID, CHEST, 0.32, g.journey.flags), false, "closed fog seals cove chest");

    // Mainline trail at 0 seals never enters the fog zone.
    const main0 = objective(g.state, "keys", notes, "main")!;
    assert.ok(main0.target);
    const main0Env = spaceFor(g.state, main0)!;
    const main0Path = chartPath(g.state.hero, main0.target!, (main0.reach ?? 0.8) * 0.84, main0Env);
    for (const pt of main0Path) {
      assert.ok(fogAxes(pt).along < -0.45, "0-seal mainline path must never enter fog doorway");
    }

    // Secret branch at 0 seals returns locked-cove with no misleading ground trail.
    const secret0 = objective(g.state, "keys", notes, "secret")!;
    assert.equal(secret0.id, "locked-cove");
    assert.equal(secret0.target, undefined);
    const rig0 = makeTrailRig();
    setTrail(g.state, true, secret0);
    syncTrailMeshes(g.state, rig0.cache, rig0.footing, rig0.lights, rig0.ring, rig0.dummy);
    assert.deepEqual([rig0.footing.count, rig0.lights.count, rig0.ring.count], [0, 0, 0]);

    // Explicit request to cove or chest before fog is blown open yields 0 beads (never clips barrier).
    const explicitChestGoal: Goal = {
      id: "side:morning-moss:chest",
      title: "选做：打开折纸收藏匣",
      instruction: "",
      target: CHEST,
      reach: CHEST.reach,
      region: "land",
      island: ID,
      optional: true,
    };
    const explicitCoveGoal: Goal = {
      id: "explicit:morning-moss:cove",
      title: "探索瀑布密室",
      instruction: "",
      target: COVE.at,
      reach: 0.9,
      region: "land",
      island: ID,
      optional: true,
    };
    for (const blockedGoal of [explicitChestGoal, explicitCoveGoal]) {
      const env = spaceFor(g.state, blockedGoal)!;
      assert.deepEqual(chartPath(g.state.hero, blockedGoal.target!, (blockedGoal.reach ?? 0.9) * 0.84, env), []);
      setTrail(g.state, true, blockedGoal);
      syncTrailMeshes(g.state, rig0.cache, rig0.footing, rig0.lights, rig0.ring, rig0.dummy);
      assert.deepEqual([rig0.footing.count, rig0.lights.count, rig0.ring.count], [0, 0, 0]);
    }

    // Physical walk + roll against closed fog barrier cannot pierce into cove.
    route(g, PUZZLE, 0.14);
    for (let t = 0; t < 55; t++) {
      const edges = t % 18 === 0 ? new Set(["dodge" as const]) : undefined;
      g.step(input({ x: MOSS_FOG_GATE.forward.x, z: MOSS_FOG_GATE.forward.z, run: true, ...(edges ? { edges } : {}) }));
      assert.ok(
        fogAxes(g.state.hero).along < -MOSS_FOG_GATE.halfDepth - 0.28,
        "physical walk/roll must stop outside closed paper fog",
      );
      assert.notEqual(roomAt(ID, g.state.hero), "瀑布密室");
    }

    // 2. Defeat Moss King, claim 1st seal (wind), exit arena, verify pre-blow 1-seal curtain guidance.
    goSite(g, "boss");
    button(g, "interact");
    rest(g, 8);
    fight(g);
    route(g, WORLD.arena.reward, 0.25);
    rest(g, 40);
    button(g, "interact");
    assert.ok(g.journey.skills.includes("wind"), "must acquire wind seal");
    route(g, WORLD.arena.exit, 0.25);
    button(g, "interact");
    rest(g, 8);
    assert.equal(g.journey.region, "land");

    // Pre-blow 1-seal secret objective guides to swing spot in front of waterfall curtain without crossing fog.
    const preBlowGoal = objective(g.state, "keys", notes, "secret")!;
    assert.equal(preBlowGoal.id, "side:puzzle:morning-moss");
    assert.ok(preBlowGoal.target);
    setTrail(g.state, true, preBlowGoal);
    const preSnap = syncTrailMeshes(g.state, rig0.cache, rig0.footing, rig0.lights, rig0.ring, rig0.dummy);
    assert.ok(preSnap.points.length >= 6);
    const preCurtainMaxAlong = Math.max(...preSnap.points.map((p) => fogAxes(p).along));
    const preCurtainEndDist = dist(preSnap.points[preSnap.points.length - 1], PUZZLE);
    assert.ok(preCurtainMaxAlong < -0.47, `1-seal pre-blow guide must stop before closed fog: ${preCurtainMaxAlong}`);
    assert.ok(preCurtainEndDist <= PUZZLE.reach, `1-seal pre-blow guide must reach swing range: ${preCurtainEndDist}`);

    // Explicit chest trail is STILL blocked until the 3rd-hit wind slash actually clears the fog.
    setTrail(g.state, true, explicitChestGoal);
    syncTrailMeshes(g.state, rig0.cache, rig0.footing, rig0.lights, rig0.ring, rig0.dummy);
    assert.deepEqual([rig0.footing.count, rig0.lights.count, rig0.ring.count], [0, 0, 0]);

    // 3. Blow open the waterfall paper fog with the 3rd-hit wind slash.
    blowOpenWaterfallFog(g);
    assert.equal(walkable(ID, COVE.at, 0.32, g.journey.flags), true);
    assert.equal(walkable(ID, CHEST, 0.32, g.journey.flags), true);

    const postBlowSecret = objective(g.state, "keys", notes, "secret")!;
    assert.equal(postBlowSecret.id, "side:morning-moss:chest");

    // 4. Multi-origin positive verification: grove, arena-exit, dock, boss-gate, mist -> cove chest & cove room.
    const origins: [string, P][] = [
      ["grove", GROVE.at],
      ["arena-exit", ARENA_EXIT_LAND],
      ["dock", DOCK],
      ["boss-gate", { x: BOSS.x - 0.55, z: BOSS.z - 0.25 }],
      ["mist", MIST.at],
    ];
    const metrics: Record<string, ReturnType<typeof auditFogCrossingTrail>> = {};
    for (const [name, targetOrigin] of origins) {
      route(g, targetOrigin, 0.14);
      rest(g, 3);
      const goalNow = objective(g.state, "keys", notes, "secret")!;
      assert.equal(goalNow.id, "side:morning-moss:chest");
      metrics[name] = auditFogCrossingTrail(g, `${name}->chest`, goalNow, true);
    }

    // Also verify explicit cove-room target from grove passes smoothly through former fog doorway into cove.
    route(g, GROVE.at, 0.14);
    rest(g, 3);
    metrics["grove->cove"] = auditFogCrossingTrail(g, "grove->cove", explicitCoveGoal, false);

    // 5. Negative Guard B: Task-bar toggle-off zeroes all instanced meshes immediately, and toggle-on restores.
    const toggleRig = makeTrailRig();
    const activeGoal = objective(g.state, "keys", notes, "secret")!;
    setTrail(g.state, true, activeGoal);
    const on1 = syncTrailMeshes(
      g.state,
      toggleRig.cache,
      toggleRig.footing,
      toggleRig.lights,
      toggleRig.ring,
      toggleRig.dummy,
    );
    assert.ok(on1.points.length >= 30);
    assert.equal(toggleRig.ring.count, 2);

    setTrail(g.state, false, activeGoal);
    const offSnap = syncTrailMeshes(
      g.state,
      toggleRig.cache,
      toggleRig.footing,
      toggleRig.lights,
      toggleRig.ring,
      toggleRig.dummy,
    );
    assert.equal(offSnap.points.length, 0);
    assert.equal(offSnap.ring, null);
    assert.deepEqual(
      [toggleRig.footing.visible, toggleRig.lights.visible, toggleRig.ring.visible],
      [false, false, false],
    );
    assert.deepEqual(
      [toggleRig.footing.count, toggleRig.lights.count, toggleRig.ring.count],
      [0, 0, 0],
    );
    assert.deepEqual(toggleRig.footing.userData.waypoints, []);

    // Re-enable at the exact same hero pose without moving -> full sequence and ring immediately restore.
    setTrail(g.state, true, activeGoal);
    const on2 = syncTrailMeshes(
      g.state,
      toggleRig.cache,
      toggleRig.footing,
      toggleRig.lights,
      toggleRig.ring,
      toggleRig.dummy,
    );
    assert.deepEqual(on2.points, on1.points);
    assert.deepEqual(on2.ring, on1.ring);
    assert.equal(toggleRig.footing.count, on1.points.length);
    assert.equal(toggleRig.ring.count, 2);

    // 6. Save / reload parity: reloading the fog-cleared diary preserves puzzle:morning-moss and identical trail.
    const savedText = JSON.stringify(g.diary(), null, 2);
    const parsed = parseDiary(savedText);
    assert.ok(parsed, "fog-cleared diary must serialize and pass parseDiary validation");
    const reloaded = new CampaignGame("low");
    try {
      assert.equal(reloaded.load(parsed!), true);
      reloaded.start();
      rest(reloaded, 4);
      assert.ok(reloaded.journey.flags.includes("puzzle:morning-moss"));
      const reloadGoal = objective(reloaded.state, "keys", new WalkNotes(), "secret")!;
      assert.equal(reloadGoal.id, "side:morning-moss:chest");
      const reloadAudit = auditFogCrossingTrail(reloaded, "reloaded-grove->chest", reloadGoal, true);
      assert.equal(reloadAudit.beads, metrics.grove.beads);
      assert.equal(reloadAudit.ringTargetDist, metrics.grove.ringTargetDist);
    } finally {
      reloaded.dispose();
    }

    // 7. Legacy closed-vault safety guard: loading an older diary inside cove WITHOUT puzzle:morning-moss
    // places the hero safely outside MOSS_FOG_GATE without granting puzzle:morning-moss.
    const legacyRaw = g.diary();
    legacyRaw.journey.flags = legacyRaw.journey.flags.filter((f) => f !== "puzzle:morning-moss");
    legacyRaw.hero.x = COVE.at.x;
    legacyRaw.hero.z = COVE.at.z;
    assert.ok(closedVaultAt(ID, COVE.at, 0.28, legacyRaw.journey.flags));
    const recovered = new CampaignGame("low");
    try {
      assert.equal(recovered.load(legacyRaw), true);
      assert.equal(recovered.journey.flags.includes("puzzle:morning-moss"), false);
      assert.ok(dist(recovered.state.hero, MOSS_FOG_GATE.safeReturn) < 0.05);
      assert.notEqual(roomAt(ID, recovered.state.hero), "瀑布密室");
    } finally {
      recovered.dispose();
    }

    console.log(
      "# T-CHK-053-METRICS",
      JSON.stringify({
        preCurtainMaxAlong: Number(preCurtainMaxAlong.toFixed(3)),
        preCurtainEndDist: Number(preCurtainEndDist.toFixed(3)),
        metrics,
      }),
    );
  } finally {
    g.dispose();
  }
});
