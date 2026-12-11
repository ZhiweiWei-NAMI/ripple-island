import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import * as THREE from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { WORLD, type V2 } from '../src/game/contract.ts';
import { validDiary } from '../src/game/simulation.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { activeMapleRest, canEnterMapleSpringRest } from '../src/game/maple-spring-rest.ts';
import {
  MAPLE_SPRING_POOL,
  MAPLE_SPRING_BASIN,
  MAPLE_SPRING_REST,
  mapleSpringPoolContains,
  mapleSpringPoolDistance,
} from '../src/islands/world-data/maple-spring-rest.ts';
import { ARCHIPELAGO, dist, roomAt, siteOf, walkable } from '../src/islands/world.ts';
import {
  MAPLE_STEAM_MAX_OPACITY,
  MAPLE_STEAM_SLICE_CAPACITY,
  createMapleSteamSpring,
} from '../src/islands/red-maple/assets/environment/maple-steam-spring/MapleSteamSpring.ts';
import { button, input, pathfind, route } from './route-tools.ts';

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
  const stagingR = Math.max(rPool, MAPLE_SPRING_POOL.waterRadius + 0.42);
  const staging: V2 =
    rPool < stagingR && rPool > 1e-6
      ? {
          x: MAPLE_SPRING_POOL.x + (dxPool / rPool) * stagingR,
          z: MAPLE_SPRING_POOL.z + (dzPool / rPool) * stagingR,
        }
      : target;
  // Choose dry normal-input waypoints; the berth does not install a world collider.
  const j=g.journey, a=ARCHIPELAGO[RED_MAPLE];
  const dry=(p:V2)=>walkable(RED_MAPLE,p,.34,j.flags) && !mapleSpringPoolContains(p, WORLD.metrics.heroRadius+.025);
  for(const p of pathfind(h,staging,dry,a.bounds,.23))route(g,p,.043);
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

test('T-CHK-084 positive 1: 8 azimuth approaches (including water-edge extremes) refill & persist vitals and stand up onto dry road-facing land', (t) => {
  const restSite = siteOf(RED_MAPLE, 'rest')!;
  assert.ok(restSite, 'red-maple rest site must exist');
  assert.equal(restSite.label, '暖泉纸灯盆');
  assert.equal(roomAt(RED_MAPLE, restSite), '蒸汽枫泉');
  assert.equal(walkable(RED_MAPLE, MAPLE_SPRING_REST.standAnchor, 0.34), true);
  assert.equal(mapleSpringPoolContains(MAPLE_SPRING_POOL), true);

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
          dist(h, MAPLE_SPRING_POOL) <= MAPLE_SPRING_POOL.waterRadius + WORLD.metrics.heroRadius + 0.055,
          `azimuth #${k} must test extreme water-edge proximity, got ${dist(h, MAPLE_SPRING_POOL)}`,
        );
      }

      const revBefore = g.saveRevision;
      assert.equal(canEnterMapleSpringRest(s), true);

      button(g, 'interact');
      assert.equal(h.phase, 'rest', `azimuth #${k} should enter rest phase`);
      assert.ok(activeMapleRest(s), `azimuth #${k} should register activeMapleRest`);
      const initialHp=h.hp;
      assert.ok(initialHp<100 && h.stamina<91 && g.tea===1);
      const physical=g.diary();
      assert.ok(dist(physical.hero,h)<1e-8 && physical.hero.hp===initialHp && physical.tea===1,
        'approach only saves the actual grounded point and original vitals');
      let minDry=mapleSpringPoolDistance(h),fixedSteps=0;
      const trail=[];
      while (trail.length<MAPLE_SPRING_REST.duration-MAPLE_SPRING_REST.standTicks &&
             activeMapleRest(s)?.seatedTick===undefined) {
        g.step(input());fixedSteps++;minDry=Math.min(minDry,mapleSpringPoolDistance(h));
        assert.equal(mapleSpringPoolContains(h,WORLD.metrics.heroRadius-.005),false);
        if(activeMapleRest(s)?.seatedTick===undefined)assert.ok(h.hp===initialHp && g.tea===1);
        trail.push(h.phaseT);
      }
      assert.equal(activeMapleRest(s)?.seatedTick,s.tick,'must earn one actual seated receipt');
      assert.ok(h.phaseT>=28 && h.grounded && dist(h,MAPLE_SPRING_REST.seatAnchor)<.026 && h.speed<.12);
      assert.equal(h.hp, 100, `azimuth #${k} seated HP must refill to 100`);
      assert.equal(h.stamina, 100, `azimuth #${k} seated stamina must refill to 100`);
      assert.equal(g.tea, g.journey.teaMax, `azimuth #${k} seated tea must refill to teaMax`);
      assert.ok(g.saveRevision > revBefore, `azimuth #${k} must persist saveRevision`);

      // Verify settled diary snapshot persists full vitals & safe dry stand anchor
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
        g.step(input());fixedSteps++;minDry=Math.min(minDry,mapleSpringPoolDistance(h));
        assert.equal(
          mapleSpringPoolContains(h, WORLD.metrics.heroRadius - 0.005),
          false,
          `azimuth #${k} (${mode}) must never clip into pool water during stand-up`,
        );
      }
      assert.notEqual(h.phase, 'rest', `azimuth #${k} (${mode}) must finish standing up`);
      assert.equal(s.mapleRest, undefined);

      // Stand-up landing safety assertions: strictly outside water polygon & radius on dry land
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
      t.diagnostic(JSON.stringify({azimuth:k,mode,controlledFixedSteps:fixedSteps,minDryBodyCenter: minDry,standDry:mapleSpringPoolDistance(h)}));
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
    const water=spring.root.getObjectByName('LayeredPapercraftWater') as THREE.Mesh;
    const a=water.geometry.getAttribute('position'),scale=MAPLE_SPRING_POOL.modelScale;
    let maxR=0,maxY=-Infinity;
    for(let i=0;i<a.count;i++){maxR=Math.max(maxR,Math.hypot(a.getX(i),a.getZ(i))*scale);maxY=Math.max(maxY,a.getY(i)*scale);}
    assert(MAPLE_SPRING_BASIN.r>=maxR && MAPLE_SPRING_BASIN.r-maxR<.01);
    assert(MAPLE_SPRING_BASIN.h>=maxY && MAPLE_SPRING_BASIN.h-maxY<.01);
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

test('T-CHK-084 no seat, reward or save outside the real resting reach', () => {
  const restSite=siteOf(RED_MAPLE,'rest')!;
  const g=openRedMaple();
  try{
    const s=g.state,h=s.hero;
    button(g,'tea');assert.ok(h.hp<100 && g.tea===1);
    route(g,{x:restSite.x+MAPLE_SPRING_REST.roadDir.x*1.12,z:restSite.z+MAPLE_SPRING_REST.roadDir.z*1.12},.035);
    stepN(g,4);const hp=h.hp,tea=g.tea,revision=g.saveRevision,at={x:h.x,z:h.z};
    assert.ok(dist(h,restSite)>restSite.reach);
    assert.equal(canEnterMapleSpringRest(s),false);
    assert.notEqual(s.context?.id,'rest');
    button(g,'interact');
    assert.notEqual(h.phase,'rest');
    assert.equal(s.mapleRest,undefined);
    assert.equal(h.hp,hp);assert.equal(g.tea,tea);assert.equal(g.saveRevision,revision);
    assert.ok(dist(h,at)<1e-5);
  }finally{g.dispose();}
});

test('A088 measured pond alone blocks genuine walk, sprint and roll; dry rim releases freely', (t) => {
  const basin=MAPLE_SPRING_BASIN, rr=basin.r+WORLD.metrics.heroRadius;
  for(let arm=0;arm<4;arm++){
    const g=openRedMaple();
    try{
      const h=g.state.hero;
      const v=MAPLE_SPRING_REST.standYaw+arm*Math.PI*.5;
      const out={x:Math.sin(v),z:Math.cos(v)};
      const start={x:basin.x+1.25*out.x,z:basin.z+1.25*out.z};
      route(g,start,.042);stepN(g,4);
      assert(h.grounded && dist(h,basin)>rr+.17);
      const near=()=>{const d=dist(h,basin);return {x:(basin.x-h.x)/d,z:(basin.z-h.z)/d};};
      let closest=Infinity,highest=-Infinity;
      const safe=()=>{
        closest=Math.min(closest,dist(h,basin));highest=Math.max(highest,h.y);
        assert(closest>=rr-.008 && highest<.035,`arm ${arm}: ${closest} m and height ${highest} m`);
      };
      for(let k=0;k<45;k++){g.step(input({...near(),run:arm%2===0}));safe();}
      assert.ok(dist(h,basin)<rr+.08,'near actual rim, not stopped elsewhere');
      for(let j=0;j<2;j++){
        while(h.stamina<25)g.step(input());
        g.step(input({...near(),edges:new Set(['dodge'])}));assert.equal(h.phase,'dodge');
        for(let k=0;k<45&&h.phase==='dodge';k++){safe();g.step(input());}safe();
      }
      const before={x:h.x,z:h.z};
      stepN(g,22,input({x:out.x,z:out.z}));
      assert.ok(dist(h,before)>.48 && dist(h,basin)>rr+.35,`arm ${arm} backed out immediately`);
      t.diagnostic(JSON.stringify({arm,locomotion:arm%2===0?'sprint':'walk',rolls:2,closestCenter:closest,feetPeak:highest,escapeMetres:dist(h,before)}));
      assert(walkable(RED_MAPLE,h,.32,g.journey.flags));
    }finally{g.dispose();}
  }
});
