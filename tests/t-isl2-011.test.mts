import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire, registerHooks} from 'node:module';
import {createElement} from 'react';
import * as T from 'three';
import {_roots, advance, createRoot, unmountComponentAtNode} from '@react-three/fiber';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics, len} from '../src/game/physics.ts';
import {readReceipt} from '../src/game/pickup-receipt.ts';
import {parseDiary} from '../src/game/save.ts';
import {chestFoley, islandVoice} from '../src/fx/island-foley.ts';
import {MOON_TIDE_GATE, groundHeight, roomAt, siteOf} from '../src/islands/world.ts';
import {
 MOON_CHEST_FLAG,
 MOON_CHEST_LID_END,
 MOON_CHEST_LID_START,
 MOON_CHEST_NODES,
 MOON_CHEST_OPEN_RAD,
 MOON_CHEST_PARTICLE_COUNT,
 MOON_CHEST_PARTICLE_END,
 MOON_CHEST_PARTICLE_START,
 MOON_CHEST_PUZZLE_FLAG,
 MOON_CHEST_UNTIE_END,
 moonSecretChestFrame,
 moonSecretChestPaper,
} from '../src/scene/moonSecretChestPaper.ts';
import {button, input, route} from './route-tools.ts';

// Load the actual shipped MoonSecretChest.tsx component for R3F verification.
const require = createRequire(import.meta.resolve('vite'));
const {transformSync} = require('esbuild');
const compUrl = new URL('../src/scene/MoonSecretChest.tsx', import.meta.url);
const paperUrl = new URL('../src/scene/moonSecretChestPaper.ts', import.meta.url);
const hook = registerHooks({
 resolve(spec, ctx, next) {
  if (ctx.parentURL === compUrl.href && spec === './moonSecretChestPaper') {
   return next(paperUrl.href, ctx);
  }
  return next(spec, ctx);
 },
 load(url, ctx, next) {
  if (url !== compUrl.href) return next(url, ctx);
  const code = readFileSync(compUrl, 'utf8');
  return {
   format: 'module',
   shortCircuit: true,
   source: transformSync(code, {loader: 'tsx', jsx: 'automatic', format: 'esm'}).code,
  };
 },
});
const {MoonSecretChest} = await import(compUrl.href).finally(() => hook.deregister());

await readyPhysics();

const ISLAND = 'moon-shell' as const;
const CHEST = siteOf(ISLAND, 'chest')!;
const BASE_Y = groundHeight(ISLAND, CHEST);
const BEFORE_SLUICE = JSON.parse(
 readFileSync(new URL('./fixtures/earned-moon-before-sluice.json', import.meta.url), 'utf8'),
);

const wait = (g: CampaignGame, n: number) => {
 for (let i = 0; i < n; i++) g.step(input());
};

const pressE = (g: CampaignGame) => button(g, 'interact');

function openMoonBeforeSluice() {
 const g = new CampaignGame('low');
 assert.ok(g.load(BEFORE_SLUICE));
 g.start();
 return g;
}

function unlockSluiceAtLowTide(g: CampaignGame) {
 while (g.state.tick % 220 !== 38) g.step(input());
 pressE(g);
 assert.ok(g.journey.flags.includes(MOON_CHEST_PUZZLE_FLAG), 'moon sluice must unlock puzzle:moon-shell');
}

function walkToSecretChest(g: CampaignGame) {
 // Route from tide-maze through echo-cave and across opened MOON_TIDE_GATE into secret room.
 const approach = {x: CHEST.x - 0.08, z: CHEST.z + 0.56};
 route(g, approach, 0.14);
 wait(g, 6);
 assert.equal(roomAt(ISLAND, g.state.hero), '贝背折纸梯小密室');
 assert.ok(len(g.state.hero, CHEST) <= CHEST.reach, `expected hero within chest reach (${CHEST.reach}), got ${len(g.state.hero, CHEST)}`);
}

test('T-ISL2-011 positive: secret room chest unties cord, opens lid, bursts gold particles, plays chest_open, awards +7 crystals, and persists across reload', () => {
 const g = openMoonBeforeSluice();
 const mat = new T.MeshBasicMaterial({side: T.DoubleSide, vertexColors: true});
 const art = moonSecretChestPaper(CHEST, mat);
 try {
  const s = g.state;
  const j = g.journey;
  const startCrystals = j.crystals;

  // Before sluice unlock: locked state
  const lockedFrame = art.present(s);
  assert.equal(lockedFrame.state, 'locked');
  assert.equal(lockedFrame.lidAngle, 0);
  assert.equal(lockedFrame.cordVisible, true);
  assert.equal(lockedFrame.particlesVisible, false);

  // Unlock sluice at low tide -> emits chest-rope
  unlockSluiceAtLowTide(g);
  const ropeEvent = s.events.find((e) => e.kind === 'chest-rope' && e.targetId === MOON_CHEST_FLAG);
  assert.ok(ropeEvent, 'unlocking sluice emits chest-rope targeting chest:moon-shell');
  assert.equal(chestFoley(ropeEvent, s), 'chest_rope');

  // Arrive at secret room high platform
  walkToSecretChest(g);
  const readyFrame = art.present(s);
  assert.equal(readyFrame.state, 'unlocked-closed');
  assert.equal(readyFrame.lidAngle, 0);
  assert.equal(readyFrame.cordVisible, true);
  assert.equal(readyFrame.particlesVisible, false);
  assert.equal(s.context?.id, 'chest');
  assert.equal(s.context?.label, '开启纸匣');

  // Open chest with E
  const revBefore = g.saveRevision;
  const hingeStart = art.hinge.position.clone();
  pressE(g);

  // Verify +7 crystals, pickup receipt, persistence revision, and chest_open SFX
  assert.equal(j.crystals, startCrystals + 7, 'opening chest awards exactly +7 crystals');
  assert.ok(j.flags.includes(MOON_CHEST_FLAG), 'chest:moon-shell flag is persisted');
  assert.ok(g.saveRevision > revBefore, 'saveRevision increments on chest open');
  assert.deepEqual(readReceipt(s)?.lines, [{item: {kind: 'crystal'}, quantity: 7}]);

  const paid = s.events.at(-1)!;
  assert.equal(paid.kind, 'pickup');
  assert.equal(paid.sourceId, MOON_CHEST_FLAG);
  assert.equal(paid.targetId, 'hero');
  assert.deepEqual([paid.x, paid.z], [CHEST.x, CHEST.z]);
  assert.equal(chestFoley(paid, s), 'chest_open');

  // Verify authored chest_open PCM audio clip
  const openClip = islandVoice('chest_open', 22050);
  assert.equal((openClip.channels[0].length / openClip.sampleRate).toFixed(3), '0.366');
  const openRms = Math.sqrt(
   openClip.channels[0].reduce((sum, v) => sum + v * v, 0) / openClip.channels[0].length,
  );
  assert.ok(openRms > 0.055, `chest_open audio must be audible, got RMS ${openRms}`);

  // Step through untie, lid-open, and gold particle animation frames
  const angles: number[] = [];
  let sawUntying = false;
  let sawCordSpread = false;
  let sawOpening = false;
  let peakActiveParticles = 0;
  let peakParticleOpacity = 0;
  let peakParticleY = 0;

  for (let age = 0; age <= MOON_CHEST_PARTICLE_END + 4; age++) {
   if (age > 0) wait(g, 1);
   const f = art.present(s);
   assert.ok(hingeStart.equals(art.hinge.position), 'rear hinge pivot stays fixed');
   angles.push(art.hinge.rotation.x);

   if (age < MOON_CHEST_LID_START) {
    assert.equal(f.state, 'untying');
    assert.equal(art.hinge.rotation.x, 0);
    sawUntying = true;
    if (age > 0 && art.cordLeft.position.x < -0.02 && art.cordRight.position.x > 0.02) {
     sawCordSpread = true;
    }
   }
   if (age >= MOON_CHEST_LID_START && age < MOON_CHEST_LID_END) {
    assert.equal(f.state, 'opening');
    sawOpening = true;
   }
   if (age >= MOON_CHEST_UNTIE_END) {
    assert.equal(art.cordLeft.visible, false);
    assert.equal(art.cordRight.visible, false);
   }
   if (age >= MOON_CHEST_PARTICLE_START && age < MOON_CHEST_PARTICLE_END) {
    assert.equal(art.particles.visible, true);
    peakActiveParticles = Math.max(peakActiveParticles, f.activeParticles);
    peakParticleOpacity = Math.max(peakParticleOpacity, art.particleMaterial.opacity);
    const pos = art.particles.geometry.getAttribute('position') as T.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
     peakParticleY = Math.max(peakParticleY, pos.getY(i));
    }
   }
  }

  assert.ok(sawUntying && sawCordSpread, 'cord untying and outward spread animation played');
  assert.ok(sawOpening, 'lid opening animation played');
  assert.equal(angles[0], 0);
  assert.ok(angles.every((v, i) => i === 0 || v <= angles[i - 1] + 1e-10), 'lid rotation is monotonic');
  assert.equal(angles.at(-1), MOON_CHEST_OPEN_RAD, 'lid settles at full open angle');
  assert.ok(peakActiveParticles >= 8 && peakActiveParticles <= MOON_CHEST_PARTICLE_COUNT, `gold particles burst peaked at ${peakActiveParticles}`);
  assert.ok(peakParticleOpacity > 0.75, `gold particle opacity peaked at ${peakParticleOpacity}`);
  assert.ok(peakParticleY > 0.45, `gold particles rose from interior to y=${peakParticleY}`);

  // Settled post-burst state
  const settled = art.present(s);
  assert.equal(settled.state, 'opened');
  assert.equal(settled.lidAngle, MOON_CHEST_OPEN_RAD);
  assert.equal(settled.cordVisible, false);
  assert.equal(settled.particlesVisible, false);
  assert.equal(art.particles.visible, false);
  assert.equal(art.particleMaterial.opacity, 0);

  // Persistence round-trip via exportDiary -> parseDiary -> cold CampaignGame load
  const rawDiary = JSON.stringify(g.diary());
  const parsedDiary = parseDiary(rawDiary);
  assert.ok(parsedDiary, 'exported diary must parse cleanly');

  const cold = new CampaignGame('low');
  try {
   assert.ok(cold.load(parsedDiary));
   cold.start();
   assert.equal(cold.journey.crystals, startCrystals + 7);
   assert.ok(cold.journey.flags.includes(MOON_CHEST_FLAG));
   assert.equal(roomAt(ISLAND, cold.state.hero), '贝背折纸梯小密室');

   const coldFrame = art.present(cold.state);
   assert.equal(coldFrame.age, Infinity);
   assert.equal(coldFrame.state, 'opened');
   assert.equal(coldFrame.lidAngle, MOON_CHEST_OPEN_RAD);
   assert.equal(art.hinge.rotation.x, MOON_CHEST_OPEN_RAD);
   assert.equal(art.cordLeft.visible, false);
   assert.equal(art.cordRight.visible, false);
   assert.equal(art.particles.visible, false);

   // Repeated E after reload must not re-award crystals or replay chest_open
   pressE(cold);
   assert.equal(cold.journey.crystals, startCrystals + 7);
   assert.equal(cold.journey.flags.filter((f) => f === MOON_CHEST_FLAG).length, 1);
   assert.equal(cold.state.events.some((e) => chestFoley(e, cold.state) === 'chest_open'), false);
   assert.equal(readReceipt(cold.state), null);
  } finally {
   cold.dispose();
  }
 } finally {
  art.dispose();
  mat.dispose();
  g.dispose();
 }
});

test('T-ISL2-011 negative: repeated interaction never grants extra crystals and distant interaction cannot open chest remotely', () => {
 const g = openMoonBeforeSluice();
 try {
  const s = g.state;
  const j = g.journey;
  const startCrystals = j.crystals;

  unlockSluiceAtLowTide(g);

  // Move just inside the tide gate, still clearly outside CHEST.reach (0.92m)
  route(g, MOON_TIDE_GATE.inside, 0.14);
  wait(g, 6);
  const farDist = len(s.hero, CHEST);
  assert.ok(farDist > CHEST.reach + 0.3, `expected hero well outside reach (${CHEST.reach}), got ${farDist}`);
  assert.notEqual(s.context?.id, 'chest');

  // Press E from afar -> must NOT open chest, award crystals, or emit chest_open
  pressE(g);
  assert.equal(j.crystals, startCrystals, 'remote E must not award crystals');
  assert.equal(j.flags.includes(MOON_CHEST_FLAG), false, 'remote E must not mark chest:moon-shell');
  assert.equal(moonSecretChestFrame(s).opened, false);
  assert.equal(s.events.some((e) => chestFoley(e, s) === 'chest_open'), false);

  // Now walk within reach and open once
  walkToSecretChest(g);
  pressE(g);
  assert.equal(j.crystals, startCrystals + 7);
  assert.equal(s.events.filter((e) => chestFoley(e, s) === 'chest_open').length, 1);

  // Repeated E attempts right next to chest must do nothing
  for (let k = 0; k < 3; k++) {
   wait(g, 3);
   assert.notEqual(s.context?.id, 'chest');
   pressE(g);
  }
  assert.equal(j.crystals, startCrystals + 7, 'repeated E must never add extra crystals');
  assert.equal(j.flags.filter((f) => f === MOON_CHEST_FLAG).length, 1);
  assert.equal(s.events.filter((e) => chestFoley(e, s) === 'chest_open').length, 1);
 } finally {
  g.dispose();
 }
});

test('T-ISL2-011 geometry & R3F: recessed coffer, rear-hinged lid, and live R3F frame updates', async () => {
 const g = openMoonBeforeSluice();
 const scene = new T.Scene();
 const material = new T.MeshBasicMaterial({side: T.DoubleSide, vertexColors: true});
 const canvas = {width: 96, height: 64} as unknown as HTMLCanvasElement;
 const snapshots: {tick: number; lidRx: number; cordVisible: boolean; particlesVisible: boolean}[] = [];
 const renderer = {
  setSize() {},
  setPixelRatio() {},
  xr: {addEventListener() {}, removeEventListener() {}, isPresenting: false},
  render(s: T.Scene) {
   const hinge = s.getObjectByName(MOON_CHEST_NODES.hinge);
   const cordLeft = s.getObjectByName(MOON_CHEST_NODES.cordLeft);
   const particles = s.getObjectByName(MOON_CHEST_NODES.particles);
   assert.ok(hinge && cordLeft && particles, 'MoonSecretChest R3F nodes must exist');
   snapshots.push({
    tick: g.state.tick,
    lidRx: hinge.rotation.x,
    cordVisible: cordLeft.visible,
    particlesVisible: particles.visible,
   });
  },
 };

 try {
  // Verify geometry structure via raycast
  const probe = moonSecretChestPaper(CHEST, material);
  try {
   assert.equal(probe.root.name, MOON_CHEST_NODES.root);
   assert.deepEqual(probe.root.position.toArray(), [CHEST.x, BASE_Y, CHEST.z]);
   const ray = new T.Raycaster();
   const V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
   const rayY = (x: number, obj: T.Object3D) => {
    probe.root.updateMatrixWorld(true);
    ray.set(probe.root.localToWorld(V(x, 2, 0)), V(0, -1, 0));
    return ray.intersectObject(obj, true)[0]?.point.y;
   };
   const floorY = rayY(0, probe.body)!;
   const rimY = rayY(0.36, probe.body)!;
   const closedLidY = rayY(0, probe.hinge)!;
   assert.ok(rimY - floorY > 0.16 && rimY - floorY < 0.22, 'body has a physical recessed interior');
   assert.ok(closedLidY - floorY > 0.24, 'closed lid sits above the recessed floor');

   probe.hinge.rotation.x = MOON_CHEST_OPEN_RAD;
   assert.equal(rayY(0, probe.hinge), undefined, 'opened lid clears space above interior floor');
   assert.ok(probe.lid.geometry.attributes.position.count >= 160, 'lid has detailed double-faced origami geometry');
  } finally {
   probe.dispose();
  }

  // Mount real MoonSecretChest.tsx in R3F and advance frames across open sequence
  const root = createRoot(canvas);
  await root.configure({
   gl: renderer as unknown as T.WebGLRenderer,
   scene,
   frameloop: 'never',
   dpr: 1,
   size: {width: 96, height: 64, top: 0, left: 0},
  });
  root.render(createElement(MoonSecretChest, {runtime: g, site: CHEST, material}));
  advance(100);
  assert.equal(snapshots.at(-1)?.lidRx, 0);
  assert.equal(snapshots.at(-1)?.cordVisible, true);
  assert.equal(snapshots.at(-1)?.particlesVisible, false);

  unlockSluiceAtLowTide(g);
  walkToSecretChest(g);
  pressE(g);

  wait(g, 16);
  advance(200);
  const mid = snapshots.at(-1)!;
  assert.ok(mid.lidRx < -0.1 && mid.lidRx > MOON_CHEST_OPEN_RAD, `mid-open lid angle=${mid.lidRx}`);
  assert.equal(mid.cordVisible, false);
  assert.equal(mid.particlesVisible, true);

  wait(g, 35);
  advance(300);
  const end = snapshots.at(-1)!;
  assert.equal(end.lidRx, MOON_CHEST_OPEN_RAD);
  assert.equal(end.cordVisible, false);
  assert.equal(end.particlesVisible, false);
 } finally {
  if (_roots.has(canvas)) {
   await new Promise<void>((done) => unmountComponentAtNode(canvas, () => done()));
  }
  material.dispose();
  g.dispose();
 }
});
