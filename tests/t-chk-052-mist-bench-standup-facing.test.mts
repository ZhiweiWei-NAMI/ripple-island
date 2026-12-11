import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { CampaignGame } from '../src/game/campaign.ts';
import { MossGame, blank, pawn, validDiary, type Frame } from '../src/game/simulation.ts';
import { WORLD, type V2 } from '../src/game/contract.ts';
import { floorLegal, readyPhysics } from '../src/game/physics.ts';
import {
  LOOKOUT_REST,
  MIST_REST,
  benchBlocks,
  benchClearance,
  benchWorld,
  type RoadBenchSpec,
} from '../src/islands/world-data/mist-rest.ts';
import { ARCHIPELAGO, signedLand, siteOf, walkable } from '../src/islands/world.ts';

const hook = registerHooks({
  resolve(spec, ctx, next) {
    try {
      return next(spec, ctx);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ERR_MODULE_NOT_FOUND' || !spec.startsWith('.')) throw e;
      try {
        return next(spec + '.ts', ctx);
      } catch {
        throw e;
      }
    }
  },
  load(url, ctx, next) {
    if (url.endsWith(".json")) {
      return next(url, { ...ctx, importAttributes: { ...ctx.importAttributes, type: "json" } });
    }
    return next(url, ctx);
  },
});
const { CourierEquipment } = await import('../src/actors/wearables.ts');
const { makeCourier } = await import('../src/actors/courier.ts');
const { buildIsle } = await import('../src/scene/campaignLand.ts');
const { buildCoast } = await import('../src/scene/coastLand.ts');
hook.deregister();

await readyPhysics();

type StandupMode =
  | 'natural'
  | 'move-road'
  | 'move-road-lateral'
  | 'move-rear-wall'
  | 'dodge-k'
  | 'interact-e';

const AZIMUTHS_DEG = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const STANDUP_MODES: readonly StandupMode[] = [
  'natural',
  'move-road',
  'move-road-lateral',
  'move-rear-wall',
  'dodge-k',
  'interact-e',
];

function frame(overrides: Partial<Frame> = {}): Frame {
  return { ...blank(), ...overrides };
}

function keyEdge(cmd: 'interact' | 'dodge', dir: V2 = { x: 0, z: 0 }): Frame {
  return frame({ x: dir.x, z: dir.z, edges: new Set([cmd]) });
}

function approachSpot(bench: RoadBenchSpec, azDeg: number): V2 {
  const rad = (azDeg * Math.PI) / 180;
  const dirFront = Math.cos(rad);
  const dirSide = Math.sin(rad);
  for (let r = 0.4; r <= 1.5; r += 0.005) {
    const p = benchWorld(bench, dirSide * r, dirFront * r);
    if (benchClearance(bench, p, WORLD.metrics.heroRadius) >= 0.06) return p;
  }
  return bench.frontPad;
}

function modeInput(bench: RoadBenchSpec, mode: StandupMode): V2 {
  switch (mode) {
    case 'move-road':
      return bench.roadNormal;
    case 'move-road-lateral':
      return {
        x: bench.roadNormal.x * 0.65 + bench.tangent.x * 0.76,
        z: bench.roadNormal.z * 0.65 + bench.tangent.z * 0.76,
      };
    case 'move-rear-wall':
      return bench.rearWallNormal;
    default:
      return { x: 0, z: 0 };
  }
}

function executeStandup(g: MossGame, bench: RoadBenchSpec, mode: StandupMode): void {
  const mv = modeInput(bench, mode);
  if (mode === 'natural') {
    for (let i = 0; i < 95 && g.state.hero.phase === 'rest'; i++) g.step(frame());
    return;
  }
  for (let i = 0; i < 34 && g.state.hero.phase === 'rest'; i++) g.step(frame());
  if (mode === 'interact-e') {
    g.step(keyEdge('interact'));
    return;
  }
  if (mode === 'dodge-k') {
    g.step(keyEdge('dodge'));
    return;
  }
  for (let i = 0; i < 36 && g.state.hero.phase === 'rest'; i++) {
    g.step(frame({ x: mv.x, z: mv.z }));
  }
}

function openMorningMossAt(spot: V2): CampaignGame {
  const seed = new CampaignGame('low');
  seed.start();
  const base = seed.diary();
  base.hero.x = spot.x;
  base.hero.z = spot.z;
  base.hero.hp = 42;
  base.hero.stamina = 35;
  base.tea = 0;
  seed.dispose();

  const g = new CampaignGame('low');
  assert.equal(g.load(base), true, 'expected morning-moss diary at spot to load');
  g.start();
  return g;
}

function openLookoutAt(spot: V2): MossGame {
  const seed = new MossGame('low');
  seed.start();
  const base = seed.diary();
  base.hero.x = spot.x;
  base.hero.z = spot.z;
  base.hero.hp = 38;
  base.hero.stamina = 40;
  base.tea = 0;
  seed.dispose();

  const g = new MossGame('low');
  assert.equal(g.load(base), true, 'expected lookout diary at spot to load');
  g.start();
  return g;
}

function rearCliffClearance(p: V2): number {
  const { x: nx, z: nz } = LOOKOUT_REST.rearWallNormal;
  let lastLegal = 0;
  for (let d = 0.01; d <= 3.5; d += 0.005) {
    const q = { x: p.x + nx * d, z: p.z + nz * d };
    if (floorLegal('approach', q, WORLD.metrics.heroRadius) || benchBlocks(LOOKOUT_REST, q, WORLD.metrics.heroRadius)) {
      lastLegal = d;
    } else {
      return lastLegal;
    }
  }
  return lastLegal;
}

test('T-CHK-052 CampaignGame 纸雾长椅 8 方位 × 6 起身分支朝向开阔道路中心、满补给存盘与头顶暖茶蒸汽', () => {
  const moss = ARCHIPELAGO['morning-moss'];
  const restSite = siteOf('morning-moss', 'rest')!;
  assert.ok(restSite, 'expected morning-moss rest site');

  // Verify 3D island mesh builds cleanly with road-aligned bench geometry.
  const isleMesh = buildIsle('morning-moss');
  assert.ok(isleMesh.solid.getAttribute('position').count > 100);
  isleMesh.solid.dispose();
  isleMesh.plants.dispose();
  isleMesh.emit.dispose();
  isleMesh.wet.dispose();

  const actor = makeCourier();
  const equip = new CourierEquipment(actor);

  let minRoadDot = Infinity;
  let maxWallDot = -Infinity;
  let minBenchClr = Infinity;
  let minWallClr = Infinity;

  for (const az of AZIMUTHS_DEG) {
    const spot = approachSpot(MIST_REST, az);
    assert.equal(
      walkable('morning-moss', spot, WORLD.metrics.heroRadius),
      true,
      `azimuth ${az} spot (${spot.x.toFixed(3)}, ${spot.z.toFixed(3)}) must be walkable`,
    );

    for (const mode of STANDUP_MODES) {
      const g = openMorningMossAt(spot);
      const revBefore = g.saveRevision;
      g.syncCtx();
      assert.equal(g.state.context?.id, 'rest', `azimuth ${az} mode ${mode} must detect rest context`);

      g.step(keyEdge('interact'));
      assert.equal(g.state.hero.phase, 'rest', `azimuth ${az} mode ${mode} must enter rest phase`);
      assert.equal(g.state.hero.hp, g.state.hero.maxHp);
      assert.equal(g.state.hero.stamina, 100);
      assert.equal(g.tea, g.state.journey!.teaMax);
      assert.ok(g.saveRevision > revBefore, 'sitting must auto-save');

      equip.action(g.state);
      const steamDuring = actor.world.userData.restSteam;
      assert.equal(steamDuring?.active, true, 'overhead warm tea steam must be active during rest');
      assert.equal(steamDuring?.wisps, 3);

      executeStandup(g, MIST_REST, mode);
      assert.notEqual(g.state.hero.phase, 'rest', `azimuth ${az} mode ${mode} must exit rest`);

      equip.action(g.state);
      assert.equal(actor.world.userData.restSteam?.active, false, 'tea steam must hide after standing up');

      const h = g.state.hero;
      assert.equal(
        walkable('morning-moss', h, WORLD.metrics.heroRadius),
        true,
        `standup spot at azimuth ${az} mode ${mode} must be walkable`,
      );

      const fwd = { x: Math.sin(h.yaw), z: Math.cos(h.yaw) };
      const roadDot = fwd.x * MIST_REST.roadNormal.x + fwd.z * MIST_REST.roadNormal.z;
      const wallDot = fwd.x * MIST_REST.rearWallNormal.x + fwd.z * MIST_REST.rearWallNormal.z;
      const bClr = benchClearance(MIST_REST, h, WORLD.metrics.heroRadius);
      const wClr = -signedLand(moss, h) - WORLD.metrics.heroRadius;

      minRoadDot = Math.min(minRoadDot, roadDot);
      maxWallDot = Math.max(maxWallDot, wallDot);
      minBenchClr = Math.min(minBenchClr, bClr);
      minWallClr = Math.min(minWallClr, wClr);

      assert.ok(roadDot > 0.85, `az=${az} mode=${mode} roadDot=${roadDot.toFixed(4)} must exceed 0.85`);
      assert.ok(wallDot < -0.5, `az=${az} mode=${mode} wallDot=${wallDot.toFixed(4)} must be < -0.5`);
      assert.ok(bClr > 0.04, `az=${az} mode=${mode} benchClearance=${bClr.toFixed(4)} must not clip bench`);
      assert.ok(wClr > 1.2, `az=${az} mode=${mode} wallClearance=${wClr.toFixed(4)} must stay well clear of rear wall`);

      const p0 = { x: h.x, z: h.z };
      for (let k = 0; k < 6; k++) g.step(frame());
      const jitter = Math.hypot(h.x - p0.x, h.z - p0.z);
      assert.ok(jitter < 0.004, `standup idle jitter=${jitter.toFixed(5)} must be < 4mm`);

      for (let k = 0; k < 22; k++) {
        g.step(frame({ x: MIST_REST.roadNormal.x, z: MIST_REST.roadNormal.z }));
      }
      const walkAdvance =
        (h.x - p0.x) * MIST_REST.roadNormal.x + (h.z - p0.z) * MIST_REST.roadNormal.z;
      assert.ok(walkAdvance > 0.65, `forward road walk=${walkAdvance.toFixed(3)}m must be unobstructed`);

      g.dispose();
    }
  }

  equip.dispose();
  assert.equal(actor.world.getObjectByName('moss.hero.rest-steam'), undefined);
  assert.ok(minRoadDot > 0.85);
  assert.ok(maxWallDot < -0.5);
  assert.ok(minBenchClr > 0.05);
  assert.ok(minWallClr > 1.5);
});

test('T-CHK-052 MossGame 望潮台长椅 8 方位 × 6 起身分支朝向道路中心与防坠崖净距验证', () => {
  const coastMesh = buildCoast('approach');
  assert.ok(coastMesh.land.getAttribute('position').count > 100);
  coastMesh.land.dispose();
  coastMesh.greens.dispose();
  coastMesh.warm.dispose();
  coastMesh.wet.dispose();

  let minRoadDot = Infinity;
  let maxWallDot = -Infinity;
  let minBenchClr = Infinity;
  let minCliffClr = Infinity;

  for (const az of AZIMUTHS_DEG) {
    const spot = approachSpot(LOOKOUT_REST, az);
    assert.equal(
      floorLegal('approach', spot, WORLD.metrics.heroRadius),
      true,
      `lookout azimuth ${az} spot must satisfy floorLegal`,
    );

    for (const mode of STANDUP_MODES) {
      const g = openLookoutAt(spot);
      g.syncCtx();
      assert.equal(g.state.context?.id, 'rest', `lookout azimuth ${az} mode ${mode} must detect rest`);
      g.step(keyEdge('interact'));
      assert.equal(g.state.hero.phase, 'rest');
      assert.equal(g.state.hero.hp, 100);
      assert.equal(g.tea, 2);

      executeStandup(g, LOOKOUT_REST, mode);
      assert.notEqual(g.state.hero.phase, 'rest');

      const h = g.state.hero;
      assert.equal(floorLegal('approach', h, WORLD.metrics.heroRadius), true);

      const fwd = { x: Math.sin(h.yaw), z: Math.cos(h.yaw) };
      const roadDot = fwd.x * LOOKOUT_REST.roadNormal.x + fwd.z * LOOKOUT_REST.roadNormal.z;
      const wallDot = fwd.x * LOOKOUT_REST.rearWallNormal.x + fwd.z * LOOKOUT_REST.rearWallNormal.z;
      const bClr = benchClearance(LOOKOUT_REST, h, WORLD.metrics.heroRadius);
      const cClr = rearCliffClearance(h);

      minRoadDot = Math.min(minRoadDot, roadDot);
      maxWallDot = Math.max(maxWallDot, wallDot);
      minBenchClr = Math.min(minBenchClr, bClr);
      minCliffClr = Math.min(minCliffClr, cClr);

      assert.ok(roadDot > 0.85, `lookout az=${az} mode=${mode} roadDot=${roadDot.toFixed(4)}`);
      assert.ok(wallDot < -0.5, `lookout az=${az} mode=${mode} wallDot=${wallDot.toFixed(4)}`);
      assert.ok(bClr > 0.04, `lookout az=${az} mode=${mode} benchClr=${bClr.toFixed(4)}`);
      assert.ok(cClr > 1.35, `lookout az=${az} mode=${mode} cliffClr=${cClr.toFixed(4)}`);

      g.dispose();
    }
  }

  assert.ok(minRoadDot > 0.85);
  assert.ok(maxWallDot < -0.5);
  assert.ok(minBenchClr > 0.05);
  assert.ok(minCliffClr > 1.35);
});

test('T-CHK-052 负例守卫：T-ISL1-011 追击小怪禁坐、超距禁坐、后侧 5 连滚零穿模与旧椅面存档自动前移', () => {
  const gAggro = openMorningMossAt(MIST_REST.frontPad);
  const foe = pawn(
    { x: MIST_REST.frontPad.x - 1.2, z: MIST_REST.frontPad.z - 0.8 },
    40,
    0,
  );
  foe.phase = 'walk';
  gAggro.state.adds = [foe];
  gAggro.state.hero.hp = 50;
  gAggro.tea = 0;
  gAggro.step(keyEdge('interact'));
  assert.notEqual(gAggro.state.hero.phase, 'rest', 'must reject sitting when aggro foe is nearby');
  assert.equal(gAggro.state.hero.hp, 50, 'must not heal when sitting is rejected');
  assert.equal(gAggro.tea, 0);
  gAggro.dispose();

  const farSpot: V2 = {
    x: MIST_REST.site.x + MIST_REST.roadNormal.x * 1.42,
    z: MIST_REST.site.z + MIST_REST.roadNormal.z * 1.42,
  };
  const gFar = openMorningMossAt(farSpot);
  gFar.syncCtx();
  assert.notEqual(gFar.state.context?.id, 'rest', 'beyond reach must not expose rest prompt');
  gFar.step(keyEdge('interact'));
  assert.notEqual(gFar.state.hero.phase, 'rest');
  gFar.dispose();

  const rearSpot = approachSpot(MIST_REST, 180);
  const gRoll = openMorningMossAt(rearSpot);
  const intoBench: V2 = {
    x: MIST_REST.roadNormal.x * 0.92 + MIST_REST.tangent.x * 0.39,
    z: MIST_REST.roadNormal.z * 0.92 + MIST_REST.tangent.z * 0.39,
  };
  for (let r = 0; r < 5; r++) {
    gRoll.state.hero.stamina = 100;
    gRoll.step(keyEdge('dodge', intoBench));
    for (let t = 0; t < 26; t++) {
      gRoll.step(frame({ x: intoBench.x, z: intoBench.z }));
      const clr = benchClearance(MIST_REST, gRoll.state.hero, WORLD.metrics.heroRadius);
      assert.ok(clr >= -0.002, `roll ${r} tick ${t} must not penetrate bench OBB (clr=${clr.toFixed(4)})`);
    }
  }
  const beforeEscape = { x: gRoll.state.hero.x, z: gRoll.state.hero.z };
  for (let t = 0; t < 30; t++) {
    gRoll.step(frame({ x: MIST_REST.tangent.x, z: MIST_REST.tangent.z, run: true }));
  }
  assert.ok(
    Math.hypot(gRoll.state.hero.x - beforeEscape.x, gRoll.state.hero.z - beforeEscape.z) > 0.45,
    'hero must slide/escape freely from behind backrest without getting stuck',
  );
  gRoll.dispose();

  const seed = new CampaignGame('low');
  seed.start();
  const legacy = seed.diary();
  legacy.hero.x = MIST_REST.benchCenter.x;
  legacy.hero.z = MIST_REST.benchCenter.z;
  seed.dispose();

  assert.equal(validDiary(legacy), true);
  const gLegacy = new CampaignGame('low');
  assert.equal(gLegacy.load(legacy), true);
  assert.equal(
    walkable('morning-moss', gLegacy.state.hero, WORLD.metrics.heroRadius),
    true,
    'legacy hero on bench planks must migrate to walkable frontPad',
  );
  assert.ok(
    Math.hypot(gLegacy.state.hero.x - MIST_REST.frontPad.x, gLegacy.state.hero.z - MIST_REST.frontPad.z) < 0.02,
  );
  gLegacy.dispose();
});
