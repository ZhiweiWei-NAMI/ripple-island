import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { makeCourier } from "../src/actors/courier.ts";
import { CourierPose } from "../src/actors/pose.ts";
import {
  createLiveWash,
  REFLECTION_FRAME_PRIORITY,
  washUniforms,
  wetReceivers,
} from "../src/scene/liveWash.ts";
import { createLocalWaterSprites } from "../src/scene/localWaterSprites.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

function makeWaterMat() {
  return new T.ShaderMaterial({ uniforms: washUniforms() });
}

function makeWetFloor(cx: number, cz: number, size: number, y: number): T.BufferGeometry {
  const geo = new T.PlaneGeometry(size, size, 1, 1);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, y, cz);
  geo.computeBoundingBox();
  return geo;
}

function makeSceneWithHero() {
  const scene = new T.Scene();
  const cast = new T.Group();
  cast.name = "moss.articulated-cast";
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  cast.add(rig.world);
  scene.add(cast);

  const cam = new T.OrthographicCamera(-6, 6, 4, -4, 0.1, 100);
  cam.position.set(0, 8.2, 11.15);
  cam.lookAt(0, 0.46, 0);
  cam.updateMatrixWorld();

  return { scene, cast, rig, pose, cam };
}

function expectedStampCenter(mat: T.ShaderMaterial, planeY: number) {
  const lo = mat.uniforms.washLow.value[0] as T.Vector4;
  const hi = mat.uniforms.washHigh.value[0] as T.Vector4;
  const view = mat.uniforms.washView.value as T.Vector2;
  const ax = lo.x + (lo.y - planeY) * view.x;
  const az = lo.z + (lo.y - planeY) * view.y;
  const bx = hi.x + (hi.y - planeY) * view.x;
  const bz = hi.z + (hi.y - planeY) * view.y;
  return { x: (ax + bx) * 0.5, z: (az + bz) * 0.5, ax, az, bx, bz };
}

function spriteCentroidXZ(mesh: T.Mesh) {
  const geo = mesh.geometry;
  const count = geo.drawRange.count;
  const pos = geo.getAttribute("position") as T.BufferAttribute;
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return { x: (minX + maxX) * 0.5, z: (minZ + maxZ) * 0.5, count };
}

test("T-CHK-027 positive: walk, sprint, roll, sudden stop & reversal stay 0-frame locked to hero (x, z)", () => {
  const game = new CampaignGame("low");
  game.start();
  const s = game.state;
  const { scene, rig, pose, cam } = makeSceneWithHero();
  const sea = makeWaterMat();
  const wet = makeWaterMat();
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);
  const wetY = s.hero.y + 0.01;
  const floor = makeWetFloor(s.hero.x, s.hero.z, 60, wetY);
  const inPool = wetReceivers([floor]);

  const checkFrame = (label: string) => {
    pose.update(s);
    wash.update(scene, cam, s, sea, wet, inPool);
    local.update(sea, wet, [floor], null, s.elapsed);

    assert.equal(wet.uniforms.washCount.value, 1, `${label}: hero wash must be active`);
    const lo = wet.uniforms.washLow.value[0] as T.Vector4;
    const err = Math.hypot(lo.x - s.hero.x, lo.z - s.hero.z);
    assert.ok(
      err < 1e-4,
      `${label}: reflection base must match hero (x,z) with 0-frame lag, got err=${err}`,
    );
    assert.equal(lo.x, s.hero.x, `${label}: exact X match`);
    assert.equal(lo.z, s.hero.z, `${label}: exact Z match`);

    assert.equal(local.mesh.visible, true, `${label}: low-tier local sprite must be visible`);
    const sprite = spriteCentroidXZ(local.mesh);
    assert.ok(sprite.count >= 6, `${label}: local sprite should emit clipped triangles`);
    const expected = expectedStampCenter(wet, wetY);
    const spriteErr = Math.hypot(sprite.x - expected.x, sprite.z - expected.z);
    assert.ok(
      spriteErr < 1e-3,
      `${label}: local sprite center must match same-frame stamp center (err=${spriteErr})`,
    );
  };

  try {
    // 1. Walk 20 frames
    for (let f = 0; f < 20; f++) {
      game.step(input({ x: 1, z: 0 }));
      checkFrame(`walk-${f}`);
    }
    // 2. Sprint 20 frames
    for (let f = 0; f < 20; f++) {
      game.step(input({ x: 1, z: 0.4, run: true }));
      checkFrame(`sprint-${f}`);
    }
    // 3. Roll / dodge 16 frames
    game.step(input({ x: -1, z: 0, dodge: true }));
    checkFrame("roll-start");
    for (let f = 1; f < 16; f++) {
      game.step(input({ x: -1, z: 0 }));
      checkFrame(`roll-${f}`);
    }
    // 4. Sudden stop & reversal
    for (let f = 0; f < 8; f++) {
      game.step(input({ x: 0, z: 0 }));
      checkFrame(`stop-${f}`);
    }
    for (let f = 0; f < 12; f++) {
      game.step(input({ x: -1, z: -0.5, run: true }));
      checkFrame(`reverse-${f}`);
    }
  } finally {
    local.dispose();
    floor.dispose();
    sea.dispose();
    wet.dispose();
    rig.dispose();
  }
});

test("T-CHK-027 positive: teleport, island-landing reset, and same-tick jump sync on frame 0 without lag", () => {
  const game = new CampaignGame("low");
  game.start();
  const s = game.state;
  const { scene, rig, pose, cam } = makeSceneWithHero();
  const sea = makeWaterMat();
  const wet = makeWaterMat();
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);
  const floor = makeWetFloor(0, 0, 200, 0.02);
  const inPool = wetReceivers([floor]);

  try {
    // Initial frame
    pose.update(s);
    wash.update(scene, cam, s, sea, wet, inPool);

    // Case A: Small same-tick jump (< 1.8m) without incrementing s.tick
    s.hero.x += 0.95;
    s.hero.z -= 0.72;
    pose.update(s);
    wash.update(scene, cam, s, sea, wet, inPool);
    local.update(sea, wet, [floor], null, s.elapsed);
    const loA = wet.uniforms.washLow.value[0] as T.Vector4;
    assert.equal(loA.x, s.hero.x);
    assert.equal(loA.z, s.hero.z);

    // Case B: Large teleport + epoch reset (simulating island landing), even if wash.update runs before pose.update
    s.epoch += 1;
    s.hero.x = 24.5;
    s.hero.z = -18.25;
    wash.update(scene, cam, s, sea, wet, inPool);
    const loB = wet.uniforms.washLow.value[0] as T.Vector4;
    assert.equal(loB.x, 24.5, "teleport reflection X must have 0-frame lag even before pose.update");
    assert.equal(loB.z, -18.25, "teleport reflection Z must have 0-frame lag even before pose.update");
    const hiB = wet.uniforms.washHigh.value[0] as T.Vector4;
    assert.ok(
      Math.hypot(hiB.x - 24.5, hiB.z - -18.25) < 0.35,
      "upper-body reflection anchor must also teleport immediately with 0-frame lag",
    );
  } finally {
    local.dispose();
    floor.dispose();
    sea.dispose();
    wet.dispose();
    rig.dispose();
  }
});

test("T-CHK-027 positive: useFrame priority order enforces camera < actors < water reflection", () => {
  assert.ok(
    REFLECTION_FRAME_PRIORITY.camera < REFLECTION_FRAME_PRIORITY.actors,
    "camera must update before actors",
  );
  assert.ok(
    REFLECTION_FRAME_PRIORITY.actors < REFLECTION_FRAME_PRIORITY.coastWater,
    "actors must update before coast water reflection",
  );
  assert.ok(
    REFLECTION_FRAME_PRIORITY.actors < REFLECTION_FRAME_PRIORITY.campaignWater,
    "actors must update before campaign water reflection",
  );

  const actorsSrc = readFileSync(new URL("../src/actors/MossActors.tsx", import.meta.url), "utf8");
  const mossSrc = readFileSync(new URL("../src/scene/MossScene.tsx", import.meta.url), "utf8");
  const campSrc = readFileSync(new URL("../src/scene/CampaignScene.tsx", import.meta.url), "utf8");

  assert.match(actorsSrc, /REFLECTION_FRAME_PRIORITY\.actors/, "MossActors must bind actors priority");
  assert.match(mossSrc, /REFLECTION_FRAME_PRIORITY\.coastWater/, "MossScene must bind coastWater priority");
  assert.match(campSrc, /\},\s*-2\);\s*return <group ref=\{water\}/, "CampaignScene IslandWaters must run at priority -2 after actors (-20)");
});

test("T-CHK-027 negative: 60 frames high-speed sprint + abrupt reversal has zero overshoot and zero lag separation", () => {
  const game = new CampaignGame("low");
  game.start();
  const s = game.state;
  const { scene, rig, pose, cam } = makeSceneWithHero();
  const sea = makeWaterMat();
  const wet = makeWaterMat();
  const wash = createLiveWash(true);
  const floor = makeWetFloor(s.hero.x, s.hero.z, 120, s.hero.y + 0.01);
  const inPool = wetReceivers([floor]);

  try {
    let peakHeroX = -Infinity;
    for (let f = 0; f < 60; f++) {
      game.step(input({ x: 1, z: 0, run: true }));
      pose.update(s);
      wash.update(scene, cam, s, sea, wet, inPool);
      const lo = wet.uniforms.washLow.value[0] as T.Vector4;
      if (s.hero.x > peakHeroX) peakHeroX = s.hero.x;
      assert.equal(lo.x, s.hero.x, `sprint frame ${f}: reflection X must not lag`);
      assert.equal(lo.z, s.hero.z, `sprint frame ${f}: reflection Z must not lag`);
    }

    // Abrupt 180-degree reversal
    for (let f = 0; f < 25; f++) {
      game.step(input({ x: -1, z: 0, run: true }));
      pose.update(s);
      wash.update(scene, cam, s, sea, wet, inPool);
      const lo = wet.uniforms.washLow.value[0] as T.Vector4;
      assert.equal(lo.x, s.hero.x, `reversal frame ${f}: reflection X must reverse on same frame`);
      assert.equal(lo.z, s.hero.z, `reversal frame ${f}: reflection Z must stay locked`);
      assert.ok(
        lo.x <= Math.max(peakHeroX, s.hero.x) + 1e-6,
        `reversal frame ${f}: reflection must not overshoot past hero peak X`,
      );
    }
  } finally {
    floor.dispose();
    sea.dispose();
    wet.dispose();
    rig.dispose();
  }
});

test("T-CHK-027 negative: stationary hero has zero jitter; hidden/gliding/detached guards behave cleanly", () => {
  const game = new CampaignGame("low");
  game.start();
  const s = game.state;
  const { scene, cast, rig, pose, cam } = makeSceneWithHero();
  const sea = makeWaterMat();
  const wet = makeWaterMat();
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);
  const floor = makeWetFloor(s.hero.x, s.hero.z, 40, s.hero.y + 0.01);
  const inPool = wetReceivers([floor]);

  try {
    // Settle completely stationary
    for (let f = 0; f < 15; f++) {
      game.step(input());
      pose.update(s);
    }
    const anchorX = s.hero.x;
    const anchorZ = s.hero.z;
    for (let f = 0; f < 30; f++) {
      game.step(input());
      pose.update(s);
      wash.update(scene, cam, s, sea, wet, inPool);
      const lo = wet.uniforms.washLow.value[0] as T.Vector4;
      assert.equal(lo.x, anchorX, `idle frame ${f}: stationary reflection X must not jitter`);
      assert.equal(lo.z, anchorZ, `idle frame ${f}: stationary reflection Z must not jitter`);
    }

    // Hidden hero produces no reflection
    rig.world.visible = false;
    wash.update(scene, cam, s, sea, wet, inPool);
    local.update(sea, wet, [floor], null, s.elapsed);
    assert.equal(wet.uniforms.washCount.value, 0, "hidden hero must clear washCount");
    assert.equal(local.mesh.visible, false, "hidden hero must hide low-tier sprite");
    rig.world.visible = true;

    // Remounted cast without epoch change still resolves on same frame
    scene.remove(cast);
    const newCast = new T.Group();
    newCast.name = "moss.articulated-cast";
    newCast.add(rig.world);
    scene.add(newCast);
    s.hero.x += 1.25;
    pose.update(s);
    wash.update(scene, cam, s, sea, wet, inPool);
    assert.equal(wet.uniforms.washCount.value, 1, "remounted hero must re-resolve immediately");
    assert.equal((wet.uniforms.washLow.value[0] as T.Vector4).x, s.hero.x);
  } finally {
    local.dispose();
    floor.dispose();
    sea.dispose();
    wet.dispose();
    rig.dispose();
  }
});
