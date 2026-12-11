import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { WORLD, type V2 } from '../src/game/contract.ts';
import { pawn, validDiary } from '../src/game/simulation.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { activeMapleRest, canEnterMapleSpringRest } from '../src/game/maple-spring-rest.ts';
import {
  MAPLE_SPRING_POOL,
  MAPLE_SPRING_REST,
  mapleSpringPoolBlocks,
  mapleSpringPoolContains,
  mapleSpringPoolDistance,
  mapleSpringWaterPolygonContains,
} from '../src/islands/world-data/maple-spring-rest.ts';
import { ARCHIPELAGO, dist, roomAt, siteOf, walkable } from '../src/islands/world.ts';
import {
  MAPLE_STEAM_MAX_OPACITY,
  MAPLE_STEAM_SLICE_CAPACITY,
  createMapleSteamSpring,
} from '../src/islands/red-maple/assets/environment/maple-steam-spring/MapleSteamSpring.ts';
import { button, input, route } from './route-tools.ts';

await readyPhysics();

const RED_MAPLE = 'red-maple';
const fixture = JSON.parse(
  readFileSync(new URL('./fixtures/earned-before-kettle.json', import.meta.url), 'utf8'),
);

function openRedMaple(seed = fixture): CampaignGame {
  const g = new CampaignGame('low');
  assert.equal(g.load(seed), true, 'expected red-maple diary fixture to load');
  g.start();
  return g;
}

function stepN(g: CampaignGame, n: number, fr = input()): void {
  for (let i = 0; i < n; i++) g.step(fr);
}

function wrapPi(a: number): number {
  let d = a % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Walks close to a target point via the pathfinder, then nudges directly toward `target`
 * so extreme water-rim trigger positions (within ~1-2 cm of the pool capsule wall) are reached.
 */
function moveHeroToSpot(g: CampaignGame, target: V2): void {
  const h = g.state.hero;
  const dxPool = target.x - MAPLE_SPRING_POOL.x;
  const dzPool = target.z - MAPLE_SPRING_POOL.z;
  const rPool = Math.hypot(dxPool, dzPool);
  const stagingR = Math.max(rPool, MAPLE_SPRING_POOL.r + 0.42);
  const staging: V2 =
    rPool < stagingR && rPool > 1e-6
      ? {
          x: MAPLE_SPRING_POOL.x + (dxPool / rPool) * stagingR,
          z: MAPLE_SPRING_POOL.z + (dzPool / rPool) * stagingR,
        }
      : target;
  route(g, staging, 0.05);
  for (let i = 0; i < 60; i++) {
    const dx = target.x - h.x;
    const dz = target.z - h.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.016) break;
    const mag = Math.min(1, Math.max(0.18, d / 0.45));
    g.step(input({ x: (dx / d) * mag, z: (dz / d) * mag }));
  }
  stepN(g, 4);
}

/** Spends stamina in-place via a stationary heavy-attack cast without displacing the hero. */
function spendStaminaInPlace(g: CampaignGame): void {
  const h = g.state.hero;
  for (let i = 0; i < 40 && h.phase !== 'charge'; i++) {
    g.step(input({ heldAttack: true }));
  }
  assert.equal(h.phase, 'charge');
  g.step(input({ heldAttack: false }));
  while (h.phase !== 'idle') g.step(input());
}

test('T-CHK-084 positive 1: 8 azimuth approaches (including water-edge extremes) refill & persist vitals and stand up onto dry road-facing land', () => {
  const restSite = siteOf(RED_MAPLE, 'rest')!;
  assert.ok(restSite, 'red-maple rest site must exist');
  assert.equal(restSite.label, '暖泉纸灯盆');
  assert.equal(roomAt(RED_MAPLE, restSite), '蒸汽枫泉');
  assert.equal(walkable(RED_MAPLE, MAPLE_SPRING_REST.standAnchor, 0.34), true);
  assert.equal(mapleSpringPoolContains(MAPLE_SPRING_POOL), true);
  assert.equal(mapleSpringWaterPolygonContains(MAPLE_SPRING_POOL), true);

  const standModes = ['complete', 'move', 'dodge', 'interact'] as const;
  const azimuthRadii = [0.74, 0.74, 0.72, 0.57, 0.32, 0.57, 0.72, 0.74] as const;

  for (let k = 0; k < 8; k++) {
    const angle = MAPLE_SPRING_REST.standYaw + (k * Math.PI) / 4;
    const rOffset = azimuthRadii[k];
    const target: V2 = {
      x: restSite.x + Math.sin(angle) * rOffset,
      z: restSite.z + Math.cos(angle) * rOffset,
    };

    const g = openRedMaple();
    try {
      const s = g.state;
      const h = s.hero;

      // Fixture starts at hp=36, tea=2. Drink 1 tea -> hp=73 (<100), tea=1 (<teaMax=2).
      assert.equal(h.hp, 36);
      assert.equal(g.tea, 2);
      button(g, 'tea');
      assert.ok(h.hp > 36 && h.hp < 100, `expected injured hp before rest, got ${h.hp}`);
      assert.equal(g.tea, 1);

      moveHeroToSpot(g, target);

      // Face toward the spring pool to verify road-facing yaw recovery even from inward-facing approaches
      const toPoolX = MAPLE_SPRING_POOL.x - h.x;
      const toPoolZ = MAPLE_SPRING_POOL.z - h.z;
      const toPoolLen = Math.hypot(toPoolX, toPoolZ) || 1;
      g.step(input({ x: (toPoolX / toPoolLen) * 0.22, z: (toPoolZ / toPoolLen) * 0.22 }));
      g.step(input());

      // Spend stamina in-place via real heavy-attack input so HP (<100), stamina (<100), and tea (<2) are all depleted
      spendStaminaInPlace(g);
      assert.ok(h.stamina < 90, `expected depleted stamina before rest, got ${h.stamina}`);

      const actualAzimuth = Math.atan2(h.x - restSite.x, h.z - restSite.z);
      assert.ok(
        Math.abs(wrapPi(actualAzimuth - angle)) < 0.20,
        `azimuth #${k} angle mismatch: actual=${actualAzimuth}, expected=${angle}`,
      );
      assert.ok(
        dist(h, restSite) <= restSite.reach,
        `azimuth #${k} must be within rest reach (${dist(h, restSite)} <= ${restSite.reach})`,
      );
      if (k === 3 || k === 4 || k === 5) {
        // Extreme water-edge trigger verification: within ~5 cm of hero capsule collision boundary
        assert.ok(
          dist(h, MAPLE_SPRING_POOL) <= MAPLE_SPRING_POOL.r + WORLD.metrics.heroRadius + 0.055,
          `azimuth #${k} must test extreme water-edge proximity, got ${dist(h, MAPLE_SPRING_POOL)}`,
        );
      }

      const revBefore = g.saveRevision;
      assert.equal(canEnterMapleSpringRest(s), true);

      button(g, 'interact');
      assert.equal(h.phase, 'rest', `azimuth #${k} should enter rest phase`);
      assert.ok(activeMapleRest(s), `azimuth #${k} should register activeMapleRest`);
      assert.equal(h.hp, 100, `azimuth #${k} HP must refill to 100`);
      assert.equal(h.stamina, 100, `azimuth #${k} stamina must refill to 100`);
      assert.equal(g.tea, g.journey.teaMax, `azimuth #${k} warm tea must refill to teaMax`);
      assert.ok(g.saveRevision > revBefore, `azimuth #${k} must persist saveRevision`);

      // Verify mid-rest diary snapshot persists full vitals & safe dry stand anchor
      const saved = g.diary();
      assert.equal(validDiary(saved), true);
      assert.equal(saved.hero.hp, 100);
      assert.equal(saved.hero.stamina, 100);
      assert.equal(saved.tea, g.journey.teaMax);
      assert.equal(mapleSpringPoolContains(saved.hero, WORLD.metrics.heroRadius), false);

      const reloaded = openRedMaple(saved);
      try {
        assert.equal(reloaded.state.hero.hp, 100);
        assert.equal(reloaded.state.hero.stamina, 100);
        assert.equal(reloaded.tea, g.journey.teaMax);
        assert.equal(reloaded.state.hero.phase, 'idle');
        assert.equal(walkable(RED_MAPLE, reloaded.state.hero, 0.32, reloaded.journey.flags), true);
      } finally {
        reloaded.dispose();
      }

      // Exercise all 4 stand-up modes across the 8 azimuths
      const mode = standModes[k % standModes.length];
      for (let t = 0; t < MAPLE_SPRING_REST.minSitTicks + 4; t++) {
        g.step(input());
        assert.equal(
          mapleSpringPoolContains(h, WORLD.metrics.heroRadius - 0.005),
          false,
          `azimuth #${k} must never clip into pool water while sitting`,
        );
      }

      if (mode === 'move') {
        g.step(input({ x: MAPLE_SPRING_REST.roadDir.x, z: MAPLE_SPRING_REST.roadDir.z }));
      } else if (mode === 'dodge') {
        button(g, 'dodge');
      } else if (mode === 'interact') {
        const revSeated = g.saveRevision;
        button(g, 'interact');
        assert.equal(g.saveRevision, revSeated, 'second E wake-up must not double-save');
      }

      let guardTicks = 0;
      while (h.phase === 'rest' && guardTicks++ < 120) {
        g.step(input());
        assert.equal(
          mapleSpringPoolContains(h, WORLD.metrics.heroRadius - 0.005),
          false,
          `azimuth #${k} (${mode}) must never clip into pool water during stand-up`,
        );
      }
      assert.notEqual(h.phase, 'rest', `azimuth #${k} (${mode}) must finish standing up`);
      assert.equal(s.mapleRest, undefined);

      // Stand-up landing safety assertions: strictly outside water polygon & radius on dry land
      assert.equal(mapleSpringWaterPolygonContains(h), false);
      assert.equal(mapleSpringPoolContains(h, WORLD.metrics.heroRadius + 0.25), false);
      assert.ok(
        mapleSpringPoolDistance(h) >= 0.60,
        `azimuth #${k} stand-up point must have >=0.60m clearance outside water body, got ${mapleSpringPoolDistance(h)}`,
      );
      assert.equal(walkable(RED_MAPLE, h, 0.32, g.journey.flags), true);
      assert.ok(
        dist(h, MAPLE_SPRING_REST.standAnchor) < 0.05,
        `azimuth #${k} should land cleanly on dry standAnchor, dist=${dist(h, MAPLE_SPRING_REST.standAnchor)}`,
      );

      // Facing dry road (never facing pool water)
      const fwdX = Math.sin(h.yaw);
      const fwdZ = Math.cos(h.yaw);
      const vecToPoolX = MAPLE_SPRING_POOL.x - h.x;
      const vecToPoolZ = MAPLE_SPRING_POOL.z - h.z;
      const dotToPool =
        (fwdX * vecToPoolX + fwdZ * vecToPoolZ) / (Math.hypot(vecToPoolX, vecToPoolZ) || 1);
      assert.ok(
        dotToPool < -0.95,
        `azimuth #${k} stand-up yaw must face dry road away from pool water, dotToPool=${dotToPool}`,
      );

      // Immediate post-stand movement freedom in dry road & lateral directions without snagging
      const standPos = { x: h.x, z: h.z };
      const walkAngle = MAPLE_SPRING_REST.standYaw + ((k % 3) - 1) * 0.65;
      const wx = Math.sin(walkAngle);
      const wz = Math.cos(walkAngle);
      stepN(g, 18, input({ x: wx, z: wz }));
      assert.ok(
        dist(h, standPos) > 0.45,
        `azimuth #${k} first walk after standing must move smoothly without snagging, moved=${dist(h, standPos)}`,
      );
      assert.equal(walkable(RED_MAPLE, h, 0.32, g.journey.flags), true);
    } finally {
      g.dispose();
    }
  }
});

test('T-CHK-084 positive 2: 600-frame warm spring rest steam stays soft (<= 0.42), 100% pooled in-place with 0 Geometry/Material allocations, and honors reduced-motion', () => {
  const spring = createMapleSteamSpring();
  try {
    const diag0 = spring.getSteamDiagnostics();
    assert.equal(diag0.capacity, MAPLE_STEAM_SLICE_CAPACITY);
    assert.ok(MAPLE_STEAM_MAX_OPACITY <= 0.42);

    const initialChildIds = spring.root.children.map((c) => c.uuid);
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    spring.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        geometries.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => materials.add(m));
        else materials.add(obj.material);
      }
    });

    const cloudMeshRef = diag0.cloudMesh;
    const wispMeshRef = diag0.wispMesh;
    const cloudPosArrayRef = (cloudMeshRef.geometry.attributes.position as THREE.BufferAttribute).array;
    const cloudNormArrayRef = (cloudMeshRef.geometry.attributes.normal as THREE.BufferAttribute).array;
    const wispPosArrayRef = (wispMeshRef.geometry.attributes.aWispPosScale as THREE.BufferAttribute).array;
    const wispStyleArrayRef = (wispMeshRef.geometry.attributes.aWispStyle as THREE.BufferAttribute).array;
    const sliceAlphasRef = diag0.sliceAlphas;

    const ambientPeakBefore = diag0.maxOpacity;
    assert.ok(ambientPeakBefore > 0.05 && ambientPeakBefore <= 0.42);

    // Warm up 10 frames before timing 600 frames of rest steam animation
    for (let i = 0; i < 10; i++) spring.update(1 / 60, i / 60);

    spring.setResting(true);
    let maxObservedOpacity = 0;
    let minObservedCloudOpacity = 1;
    let maxRestBlend = 0;

    const t0 = performance.now();
    for (let frame = 1; frame <= 600; frame++) {
      if (frame === 450) spring.setResting(false);
      const elapsed = (10 + frame) / 60;
      spring.update(1 / 60, elapsed);

      const d = spring.getSteamDiagnostics();
      assert.equal(d, diag0, 'diagnostics snapshot object must be reused in-place');
      assert.equal(d.sliceAlphas, sliceAlphasRef, 'sliceAlphas Float32Array must be reused in-place');
      assert.equal(d.activeCount, MAPLE_STEAM_SLICE_CAPACITY);
      assert.ok(
        d.cloudOpacity > 0 && d.cloudOpacity <= 0.42,
        `frame ${frame} cloudOpacity out of soft range: ${d.cloudOpacity}`,
      );
      for (let k = 0; k < d.activeCount; k++) {
        const a = d.sliceAlphas[k];
        assert.ok(
          a >= 0 && a <= 0.42,
          `frame ${frame} slice #${k} alpha exceeded soft threshold 0.42: ${a}`,
        );
      }
      if (d.maxOpacity > maxObservedOpacity) maxObservedOpacity = d.maxOpacity;
      if (d.cloudOpacity < minObservedCloudOpacity) minObservedCloudOpacity = d.cloudOpacity;
      if (d.restBlend > maxRestBlend) maxRestBlend = d.restBlend;
    }
    const avgFrameUs = ((performance.now() - t0) * 1000) / 600;

    assert.ok(
      maxRestBlend > 0.98,
      `restBlend should smoothly reach full soak swell, got ${maxRestBlend}`,
    );
    assert.ok(
      maxObservedOpacity > ambientPeakBefore && maxObservedOpacity <= 0.42,
      `resting steam should gently swell above ambient (${ambientPeakBefore}) while staying <= 0.42, got ${maxObservedOpacity}`,
    );
    assert.ok(minObservedCloudOpacity >= 0.12);
    assert.ok(
      avgFrameUs < 500,
      `expected microsecond-level per-frame steam update (< 500 us), got ${avgFrameUs.toFixed(2)} us`,
    );

    // Verify 100% in-place mesh, geometry, material, and TypedArray buffer reuse (0 new Geometry/Material)
    assert.deepEqual(
      spring.root.children.map((c) => c.uuid),
      initialChildIds,
    );
    let postMeshCount = 0;
    spring.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        postMeshCount++;
        assert.equal(geometries.has(obj.geometry), true, '0 new BufferGeometry allocations allowed');
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          assert.equal(materials.has(m), true, '0 new Material allocations allowed');
        }
      }
    });
    assert.equal(postMeshCount, 6);
    assert.equal((cloudMeshRef.geometry.attributes.position as THREE.BufferAttribute).array, cloudPosArrayRef);
    assert.equal((cloudMeshRef.geometry.attributes.normal as THREE.BufferAttribute).array, cloudNormArrayRef);
    assert.equal((wispMeshRef.geometry.attributes.aWispPosScale as THREE.BufferAttribute).array, wispPosArrayRef);
    assert.equal((wispMeshRef.geometry.attributes.aWispStyle as THREE.BufferAttribute).array, wispStyleArrayRef);

    // Verify graceful reduction under prefers-reduced-motion
    spring.setResting(true);
    spring.update(0.5, 20.0);
    const normalRestOpacity = spring.getSteamDiagnostics().maxOpacity;

    spring.setReducedMotion(true);
    spring.update(1 / 60, 20.0 + 1 / 60);
    const reducedDiag = spring.getSteamDiagnostics();
    assert.equal(reducedDiag.reducedMotion, true);
    assert.ok(reducedDiag.activeCount < MAPLE_STEAM_SLICE_CAPACITY);
    assert.equal(wispMeshRef.geometry.instanceCount, reducedDiag.activeCount);
    assert.ok(
      reducedDiag.maxOpacity < normalRestOpacity && reducedDiag.maxOpacity <= 0.30,
      `prefers-reduced-motion must lower steam intensity (${reducedDiag.maxOpacity} < ${normalRestOpacity})`,
    );
  } finally {
    spring.dispose();
  }
});

test('T-CHK-084 negative 1: out-of-reach distance or active combat aggro lock strictly rejects sitting, healing, and teleportation', () => {
  const restSite = siteOf(RED_MAPLE, 'rest')!;
  const g = openRedMaple();
  try {
    const s = g.state;
    const h = s.hero;

    // Drain tea and stamina so any accidental heal/refill would be immediately visible
    button(g, 'tea');
    assert.ok(h.hp < 100 && g.tea === 1);

    // Case A: Just outside rest interaction radius (1.12m > reach 0.95m)
    const outsideSpot: V2 = {
      x: restSite.x + MAPLE_SPRING_REST.roadDir.x * 1.12,
      z: restSite.z + MAPLE_SPRING_REST.roadDir.z * 1.12,
    };
    moveHeroToSpot(g, outsideSpot);
    spendStaminaInPlace(g);
    const staminaBeforeOutside = h.stamina;
    assert.ok(staminaBeforeOutside < 90);
    const distOutside = dist(h, restSite);
    assert.ok(distOutside > restSite.reach, `expected outside reach, got ${distOutside}`);
    const posBeforeOutside = { x: h.x, z: h.z };
    const hpBeforeOutside = h.hp;
    const teaBeforeOutside = g.tea;
    const revBeforeOutside = g.saveRevision;

    button(g, 'interact');
    assert.notEqual(h.phase, 'rest');
    assert.equal(s.mapleRest, undefined);
    assert.equal(h.hp, hpBeforeOutside);
    assert.equal(g.tea, teaBeforeOutside);
    assert.equal(g.saveRevision, revBeforeOutside);
    assert.ok(dist(h, posBeforeOutside) < 1e-6, 'out-of-reach interact must not move or teleport hero');

    // Case B: Inside rest interaction radius, but under combat aggro lock (active hostile add / cue / hitFlash)
    moveHeroToSpot(g, MAPLE_SPRING_REST.standAnchor);
    spendStaminaInPlace(g);
    assert.ok(dist(h, restSite) < 0.15);
    const hpBeforeAggro = h.hp;
    const posBeforeAggro = { x: h.x, z: h.z };
    const revBeforeAggro = g.saveRevision;

    // 1) Hostile aggro foe present
    s.adds = [pawn({ x: restSite.x + 1.4, z: restSite.z + 0.8 }, 30, 0)];
    g.syncCtx();
    assert.equal(canEnterMapleSpringRest(s), false);
    assert.notEqual(s.context?.id, 'rest');
    button(g, 'interact');
    assert.notEqual(h.phase, 'rest');
    assert.equal(s.mapleRest, undefined);
    assert.equal(h.hp, hpBeforeAggro);
    assert.equal(g.tea, 1);
    assert.equal(g.saveRevision, revBeforeAggro);
    assert.ok(dist(h, posBeforeAggro) < 1e-6, 'combat aggro lock must not teleport hero');

    // 2) Active damage hitFlash / encounter lock even after clearing adds array
    s.adds = [];
    h.hitFlash = 0.12;
    assert.equal(canEnterMapleSpringRest(s), false);
    button(g, 'interact');
    assert.notEqual(h.phase, 'rest');
    assert.equal(h.hp, hpBeforeAggro);
    assert.equal(g.tea, 1);
    assert.equal(g.saveRevision, revBeforeAggro);
    assert.ok(dist(h, posBeforeAggro) < 1e-6);
  } finally {
    g.dispose();
  }
});

test('T-CHK-084 negative 2: walking, sprinting, or dodge-rolling straight from stand-up anchor into spring pool center is blocked cleanly without wedging', () => {
  const g = openRedMaple();
  try {
    const s = g.state;
    const h = s.hero;

    moveHeroToSpot(g, MAPLE_SPRING_REST.standAnchor);
    button(g, 'interact');
    assert.equal(h.phase, 'rest');
    while (h.phase === 'rest') g.step(input());

    // 1) Sprint straight toward the spring pool center for 120 frames
    for (let i = 0; i < 120; i++) {
      const dx = MAPLE_SPRING_POOL.x - h.x;
      const dz = MAPLE_SPRING_POOL.z - h.z;
      const d = Math.hypot(dx, dz) || 1;
      g.step(input({ x: dx / d, z: dz / d, run: true }));

      assert.equal(
        mapleSpringWaterPolygonContains(h),
        false,
        `sprint frame ${i} penetrated water polygon at (${h.x}, ${h.z})`,
      );
      assert.equal(
        mapleSpringPoolBlocks(h, WORLD.metrics.heroRadius - 0.008),
        false,
        `sprint frame ${i} penetrated pool collision boundary: dist=${dist(h, MAPLE_SPRING_POOL)}`,
      );
    }

    // 2) Attempt two consecutive dodge-rolls straight into the spring pool center
    for (let roll = 0; roll < 2; roll++) {
      while (h.stamina < 25) g.step(input());
      const dx = MAPLE_SPRING_POOL.x - h.x;
      const dz = MAPLE_SPRING_POOL.z - h.z;
      const d = Math.hypot(dx, dz) || 1;
      g.step(input({ x: dx / d, z: dz / d, edges: new Set(['dodge']) }));
      assert.equal(h.phase, 'dodge');
      while (h.phase === 'dodge') {
        const rx = MAPLE_SPRING_POOL.x - h.x;
        const rz = MAPLE_SPRING_POOL.z - h.z;
        const rd = Math.hypot(rx, rz) || 1;
        g.step(input({ x: rx / rd, z: rz / rd }));
        assert.equal(mapleSpringWaterPolygonContains(h), false);
        assert.ok(
          dist(h, MAPLE_SPRING_POOL) >= MAPLE_SPRING_POOL.r + WORLD.metrics.heroRadius - 0.008,
          `dodge roll #${roll} penetrated spring pool: dist=${dist(h, MAPLE_SPRING_POOL)}`,
        );
      }
    }

    // 3) Verify zero wedging: reversing back toward dry plaza road & sideways immediately moves freely
    const rimPos = { x: h.x, z: h.z };
    stepN(
      g,
      20,
      input({ x: MAPLE_SPRING_REST.roadDir.x, z: MAPLE_SPRING_REST.roadDir.z }),
    );
    assert.ok(
      dist(h, rimPos) > 0.50,
      `hero must immediately walk away from pool rim without being wedged, moved=${dist(h, rimPos)}`,
    );
    assert.equal(walkable(RED_MAPLE, h, 0.32, g.journey.flags), true);

    // Also verify nearby Red Maple amber resource remains reachable and unobstructed
    const amber = ARCHIPELAGO[RED_MAPLE].sites.find((site) => site.kind === 'resource')!;
    assert.equal(walkable(RED_MAPLE, amber, 0.34, g.journey.flags), true);
  } finally {
    g.dispose();
  }
});
