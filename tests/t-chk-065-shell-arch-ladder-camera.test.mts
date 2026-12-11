import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { RULE, WORLD, type V2 } from '../src/game/contract.ts';
import { clamp, len, readyPhysics, type Surface } from '../src/game/physics.ts';
import {
  ARCHIPELAGO,
  MOON_TIDE_GATE,
  OCEAN_Y,
  groundHeight,
  moonPassOpen,
  siteOf,
  walkable,
} from '../src/islands/world.ts';
import { Paper } from '../src/scene/paperGeometry.ts';
import {
  MOON_SHELL_DOMES,
  appendMoonOrigamiStairs,
  buildMoonShellArchGeometry,
  ensureCameraOutsideShellDomes,
  moonShellArchZoneWeights,
  newMoonShellArchView,
  sectionedMoonShellArch,
  signedShellDomeClearance,
  updateMoonShellArchCamera,
  type MoonShellArchView,
} from '../src/scene/moonShellArchCamera.ts';
import { button, input, route } from './route-tools.ts';

await readyPhysics();

const ISLAND = 'moon-shell' as const;
const DT = 1 / 60;
const EARNED_BEFORE_SLUICE = JSON.parse(
  fs.readFileSync(new URL('./fixtures/earned-moon-before-sluice.json', import.meta.url), 'utf8'),
);

/**
 * Replicates the live orthographic follow camera pose in `src/game/GameView.tsx`
 * for Moon Shell traversal across desktop (1280x720) and mobile (390x844) viewports.
 */
function createCameraHarness(width = 1280, height = 720) {
  const aspect = width / Math.max(1, height);
  const nearAspect = aspect < 0.83;
  const cam = new T.OrthographicCamera(-6, 6, 3.4, -3.4, 0.1, 110);
  const target = new T.Vector3();
  const mid = new T.Vector3();
  const archState: MoonShellArchView = newMoonShellArchView();
  let vs = 0;
  let epoch = -1;

  function stepCamera(g: CampaignGame): { cam: T.OrthographicCamera; mid: T.Vector3; arch: MoonShellArchView } {
    const s = g.state;
    const h = s.hero;
    const primary = s.boss;
    const secondary = s.adds?.find((q) => q.hp > 0);
    const foes = [primary, secondary].filter((q): q is NonNullable<typeof primary> => !!q && q.hp > 0);
    const b = foes.length
      ? {
          x: foes.reduce((acc, q) => acc + q.x, 0) / foes.length,
          z: foes.reduce((acc, q) => acc + q.z, 0) / foes.length,
          hp: 1,
        }
      : null;
    const sep = b ? Math.hypot(b.x - h.x, b.z - h.z) : 0;
    const pull = b ? clamp((sep - 1.4) * 0.11, 0.14, 0.45) : 0;
    const tx = s.mode === 'approach' ? h.x + (nearAspect ? 0.5 : 1.35) : h.x + (b ? b.x - h.x : 0) * pull;
    const tz = s.mode === 'approach' ? h.z - 0.2 : h.z + (b ? b.z - h.z : 0) * pull;

    const arch = updateMoonShellArchCamera(archState, s, DT);
    const hgt = (s.mode === 'arena' ? 1.11 : 0.46) + arch.focusLiftY;
    const focus = new T.Vector3(tx, hgt, tz);

    const minW = nearAspect ? (s.mode === 'arena' ? 7.4 : 7.3) : s.mode === 'arena' ? 11.8 : 12.1;
    const want = Math.max(
      minW,
      aspect * (s.mode === 'arena' ? 7.25 : 6.35),
      s.journey?.region === 'sea' ? (nearAspect ? 15.5 : 25.5) : 0,
    );

    if (vs === 0 || (epoch !== s.epoch && (!s.journey || s.mode === 'arena' || target.distanceTo(focus) > 14))) {
      target.copy(focus);
      vs = want;
      epoch = s.epoch;
    }
    epoch = s.epoch;
    const k = 1 - Math.exp(-DT * 5.7);
    target.lerp(focus, k);
    vs = T.MathUtils.lerp(vs, want, k * 0.72);

    mid.copy(target);
    cam.left = -vs / 2;
    cam.right = vs / 2;
    cam.top = vs / (aspect * 2);
    cam.bottom = -cam.top;
    cam.zoom = 1;
    cam.position.set(mid.x, mid.y + 8.2 + arch.backLiftY, mid.z + 11.15);
    if (s.journey?.island === ISLAND && s.journey.region === 'land') {
      ensureCameraOutsideShellDomes(cam.position, mid, cam.near);
    }
    cam.lookAt(mid);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    return { cam, mid: mid.clone(), arch: { ...arch } };
  }

  return { cam, stepCamera };
}

// 9-point target bundle across the hero's boots, knees, torso, head, shoulders, and fore/aft volume
const HERO_SIGHT_OFFSETS: readonly [number, number, number][] = [
  [0, 0.16, 0],
  [0, 0.42, 0],
  [0, 0.68, 0],
  [0, 0.92, 0],
  [0, 1.18, 0],
  [-0.25, 0.84, 0],
  [0.25, 0.84, 0],
  [0, 0.74, -0.2],
  [0, 0.74, 0.2],
];

/**
 * Casts an orthographic camera-to-hero viewing cone bundle starting at the camera near plane
 * (`near = 0.1m`) straight along the camera's forward sightline to 9 body/head/boot points on the hero.
 */
function countSightlineBundleHits(
  cam: T.OrthographicCamera,
  hero: { x: number; y: number; z: number },
  targets: T.Object3D[],
  raycaster: T.Raycaster,
): number {
  const e = cam.matrixWorld.elements;
  const back = new T.Vector3(e[8], e[9], e[10]).normalize();
  const forward = back.clone().negate();
  let hits = 0;

  for (const [dx, dy, dz] of HERO_SIGHT_OFFSETS) {
    const heroPt = new T.Vector3(hero.x + dx, hero.y + dy, hero.z + dz);
    const distFromCamPlane = new T.Vector3().subVectors(cam.position, heroPt).dot(back);
    const startDist = Math.max(0.2, distFromCamPlane - cam.near);
    const origin = heroPt.clone().addScaledVector(back, startDist);
    raycaster.set(origin, forward);
    raycaster.near = 0;
    raycaster.far = startDist - 0.025;
    if (raycaster.intersectObjects(targets, false).length > 0) {
      hits++;
    }
  }
  return hits;
}

/**
 * Checks minimum signed exterior clearance of the camera position and 5 near-plane samples
 * against all Moon Shell dome volumes.
 */
function minCameraAndNearPlaneClearance(cam: T.OrthographicCamera): number {
  const e = cam.matrixWorld.elements;
  const right = new T.Vector3(e[0], e[1], e[2]);
  const up = new T.Vector3(e[4], e[5], e[6]);
  const forward = new T.Vector3(-e[8], -e[9], -e[10]).normalize();
  const nearCenter = cam.position.clone().addScaledVector(forward, cam.near);
  let worst = Math.min(signedShellDomeClearance(cam.position), signedShellDomeClearance(nearCenter));
  for (const [u, v] of [
    [-1.2, -1.0],
    [1.2, -1.0],
    [-1.2, 1.0],
    [1.2, 1.0],
  ] as const) {
    const sample = nearCenter.clone().addScaledVector(right, u).addScaledVector(up, v);
    worst = Math.min(worst, signedShellDomeClearance(sample));
  }
  return worst;
}

test('T-CHK-065 static geometry: shell arch piers keep out of walkable corridor while vault & domes are enclosed in clearance volumes', () => {
  const archGeo = buildMoonShellArchGeometry();
  const sectioned = sectionedMoonShellArch(archGeo);
  const stairsPaper = new Paper();
  appendMoonOrigamiStairs(stairsPaper);
  const stairsGeo = stairsPaper.geom();

  try {
    assert.ok(sectioned.triangleCount >= 400 && sectioned.triangleCount <= 1200);
    assert.ok(stairsGeo.getAttribute('position').count >= 200);

    const pos = archGeo.getAttribute('position');
    const a = new T.Vector3();
    const b = new T.Vector3();
    const c = new T.Vector3();
    const ab = new T.Vector3();
    const ac = new T.Vector3();
    let overheadOverWalkway = 0;

    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i);
      b.fromBufferAttribute(pos, i + 1);
      c.fromBufferAttribute(pos, i + 2);
      for (const v of [a, b, c]) {
        assert.ok(Number.isFinite(v.x + v.y + v.z), 'no NaN/Inf vertices');
        const fy = groundHeight(ISLAND, { x: v.x, z: v.z });
        if (v.y > fy + 0.65) {
          assert.ok(
            signedShellDomeClearance(v) <= 0.05,
            `overhead vertex (${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}) must lie inside MOON_SHELL_DOMES`,
          );
        }
      }
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      assert.ok(ab.cross(ac).length() > 1e-9, 'zero degenerate triangles');

      const cx = (a.x + b.x + c.x) / 3;
      const cy = (a.y + b.y + c.y) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const floorY = groundHeight(ISLAND, { x: cx, z: cz });
      if (cy > floorY + 1.6 && walkable(ISLAND, { x: cx, z: cz }, WORLD.metrics.heroRadius, ['puzzle:moon-shell'])) {
        overheadOverWalkway++;
      }
    }
    assert.ok(overheadOverWalkway >= 40, 'giant shell arch genuinely spans overhead across the walkable stair corridor');

    // Analytic guard projects any hypothetical interior camera pose back outside every dome
    for (const dome of MOON_SHELL_DOMES) {
      const syntheticCam = new T.Vector3(dome.center.x, dome.center.y, dome.center.z + 0.05);
      const focus = new T.Vector3(dome.center.x, 0.46, dome.center.z - 2.0);
      assert.ok(signedShellDomeClearance(syntheticCam) < 0, 'synthetic probe starts inside dome');
      const after = ensureCameraOutsideShellDomes(syntheticCam, focus, 0.1, 0.45);
      assert.ok(after >= 0.45, `camera pushed safely outside ${dome.id}: clearance=${after}`);
    }
  } finally {
    stairsGeo.dispose();
    sectioned.dispose();
  }
});

for (const [viewport, rolling] of [
  [[1280, 720], false],
  [[390, 844], true],
] as const) {
  test(`T-CHK-065 live stair traversal (${viewport[0]}x${viewport[1]}, ${rolling ? 'dodge-roll' : 'walk/pause/180-turn'}): shell-terrace <-> echo-cave <-> secret has zero dome occlusion, zero camera penetration, and smooth vertical follow`, (t) => {
    const g = new CampaignGame('low');
    const archSection = sectionedMoonShellArch(buildMoonShellArchGeometry());
    const stairsPaper = new Paper();
    appendMoonOrigamiStairs(stairsPaper);
    const stairsGeo = stairsPaper.geom();
    const doubleMat = new T.MeshBasicMaterial({ side: T.DoubleSide });
    const liveArchMesh = new T.Mesh(archSection.source, doubleMat);
    const uncutArchMesh = new T.Mesh(archSection.source, doubleMat);
    const stairsMesh = new T.Mesh(stairsGeo, doubleMat);
    liveArchMesh.updateMatrixWorld(true);
    uncutArchMesh.updateMatrixWorld(true);
    stairsMesh.updateMatrixWorld(true);
    const raycaster = new T.Raycaster();
    const { stepCamera } = createCameraHarness(viewport[0], viewport[1]);

    try {
      g.start();
      assert.ok(g.load(EARNED_BEFORE_SLUICE));
      const s = g.state;
      const h = s.hero;
      // Open the Moon Shell tide sluice at ebb tide via real player interact input so secret stair is open
      while (s.tick % 220 !== 38) g.step(input());
      button(g, 'interact');
      assert.ok(moonPassOpen(g.journey.flags), 'tide sluice opened via real interact');

      // Move to Market approach point and warm up camera follow
      route(g, { x: -24.8, z: -44.1 }, 0.12);
      for (let i = 0; i < 24; i++) {
        g.step(input());
        stepCamera(g);
      }

      // Instrument KCC move() to measure genuine stair foot-snagging (accepted vs requested stride)
      const body = (g as unknown as { body: Surface }).body;
      const origMove = body.move.bind(body);
      let sampledStairStrides = 0;
      const stairSnags: { tick: number; x: number; z: number; ratio: number }[] = [];
      body.move = (who, dx, dz, dy) => {
        const from = body.heroBody.translation();
        const out = origMove(who, dx, dz, dy);
        const req = Math.hypot(dx, dz);
        const onStairGrade = groundHeight(ISLAND, from) > 0.015 || groundHeight(ISLAND, { x: from.x + dx, z: from.z + dz }) > 0.015;
        if (
          who === 'hero' &&
          req > 0.035 &&
          onStairGrade &&
          [0, 0.5, 1].every((u) =>
            walkable(ISLAND, { x: from.x + dx * u, z: from.z + dz * u }, WORLD.metrics.heroRadius, g.journey.flags),
          )
        ) {
          const ratio = Math.hypot(out.dx, out.dz) / req;
          sampledStairStrides++;
          if (ratio < 0.45) {
            stairSnags.push({ tick: s.tick, x: +from.x.toFixed(2), z: +from.z.toFixed(2), ratio: +ratio.toFixed(3) });
          }
        }
        return out;
      };

      let totalFrames = 0;
      let liveOccludedRays = 0;
      let uncutOccludedFrames = 0;
      let minClearance = Infinity;
      let maxHeroYTerrace = 0;
      let maxHeroYSecret = 0;
      let maxCamDeltaY = 0;
      let maxCamAccelY = 0;
      let prevCamY: number | null = null;
      let prevVelY: number | null = null;
      let rollsTriggered = 0;

      const recordFrame = () => {
        const { cam, arch } = stepCamera(g);
        liveArchMesh.geometry = arch.active
          ? archSection.cut(h, cam.matrixWorld, arch.cutWeight)
          : archSection.source;

        const hitsLive = countSightlineBundleHits(cam, h, [liveArchMesh, stairsMesh], raycaster);
        const hitsUncut = countSightlineBundleHits(cam, h, [uncutArchMesh], raycaster);
        liveOccludedRays += hitsLive;
        if (hitsUncut > 0) uncutOccludedFrames++;

        const clr = minCameraAndNearPlaneClearance(cam);
        minClearance = Math.min(minClearance, clr);
        assert.ok(clr > 4.0, `camera & near plane must remain far outside shell domes (got ${clr.toFixed(3)}m)`);
        assert.equal(
          hitsLive,
          0,
          `frame ${totalFrames} at hero=(${h.x.toFixed(2)},${h.y.toFixed(2)},${h.z.toFixed(2)}) cutWeight=${arch.cutWeight.toFixed(3)} had ${hitsLive} blocked sightline rays`,
        );

        if (h.x < -15.0 && h.z < -48.0) maxHeroYTerrace = Math.max(maxHeroYTerrace, h.y);
        if (h.x > -10.5 && h.z < -56.5) maxHeroYSecret = Math.max(maxHeroYSecret, h.y);

        if (prevCamY !== null) {
          const velY = cam.position.y - prevCamY;
          maxCamDeltaY = Math.max(maxCamDeltaY, Math.abs(velY));
          if (prevVelY !== null) {
            maxCamAccelY = Math.max(maxCamAccelY, Math.abs(velY - prevVelY));
          }
          prevVelY = velY;
        }
        prevCamY = cam.position.y;
        assert.ok(h.grounded && h.y > OCEAN_Y + 0.65, 'hero remains grounded on stairs without falling');
        totalFrames++;
      };

      const walkSegment = (dest: V2, pauseMidway = false) => {
        const startDist = len(h, dest);
        let paused = false;
        for (let k = 0; k < 260 && len(h, dest) > 0.2; k++) {
          const d = len(h, dest);
          if (pauseMidway && !paused && d < startDist * 0.5) {
            paused = true;
            // Mid-stair stop, 180-degree turn back, pause, and resume climb
            const backX = -(dest.x - h.x) / d;
            const backZ = -(dest.z - h.z) / d;
            for (let p = 0; p < 12; p++) {
              g.step(input());
              recordFrame();
            }
            for (let p = 0; p < 10; p++) {
              g.step(input({ x: backX * 0.35, z: backZ * 0.35, run: false }));
              recordFrame();
            }
            for (let p = 0; p < 10; p++) {
              g.step(input());
              recordFrame();
            }
          }
          const dNow = len(h, dest);
          if (dNow <= 0.2) break;
          const early = h.phase === 'dodge' && h.phaseT === RULE.dodge - 2;
          const doRoll = rolling && dNow > 0.95 && h.stamina >= 20 && (h.phase === 'idle' || h.phase === 'walk' || early);
          const prevAction = h.actionId;
          g.step(
            input({
              x: (dest.x - h.x) / dNow,
              z: (dest.z - h.z) / dNow,
              run: true,
              heldDodge: doRoll,
              edges: doRoll ? new Set(['dodge']) : new Set(),
            }),
          );
          if (h.actionId !== prevAction && h.phase === 'dodge') rollsTriggered++;
          recordFrame();
        }
        assert.ok(len(h, dest) <= 0.24, `failed to reach stair waypoint ${JSON.stringify(dest)} (at ${h.x.toFixed(2)}, ${h.z.toFixed(2)})`);
      };

      const chest = siteOf(ISLAND, 'chest')!;
      // Uphill Market -> Shell-Terrace Giant Shell Arch -> Downhill Echo-Cave -> Uphill Secret Back-Stairs
      const outbound: [V2, boolean][] = [
        [{ x: -21.199, z: -46.608 }, false],
        [{ x: -19.077, z: -49.316 }, !rolling],
        [{ x: -18.357, z: -52.471 }, !rolling], // Crest of Giant Shell Arcade (y ≈ 0.48m)
        [{ x: -16.628, z: -51.065 }, false],
        [{ x: -13.716, z: -51.447 }, false],
        [{ x: -10.876, z: -53.089 }, false], // Echo-Cave
        [{ x: -9.447, z: -54.201 }, false],
        [MOON_TIDE_GATE.inside, !rolling],
        [{ x: -9.31, z: -57.48 }, !rolling], // Crest of Back-Shell Origami Stairs (secret)
        [{ x: chest.x, z: chest.z + 0.12 }, false],
      ];

      for (const [pt, pauseMid] of outbound) walkSegment(pt, pauseMid);
      assert.equal(g.journey.room, '贝背折纸梯小密室');

      // Full reverse descent & re-climb back to Market
      const inbound: [V2, boolean][] = [
        [MOON_TIDE_GATE.outside, false],
        [{ x: -10.876, z: -53.089 }, false],
        [{ x: -13.716, z: -51.447 }, false],
        [{ x: -16.628, z: -51.065 }, !rolling],
        [{ x: -18.357, z: -52.471 }, false],
        [{ x: -19.077, z: -49.316 }, !rolling],
        [{ x: -21.199, z: -46.608 }, false],
        [{ x: -24.8, z: -44.1 }, false],
      ];
      for (const [pt, pauseMid] of inbound) walkSegment(pt, pauseMid);
      assert.equal(g.journey.room, '沙洲集市');

      assert.equal(liveOccludedRays, 0, 'zero opaque shell dome/arch sightline occlusions across entire round-trip');
      assert.ok(
        uncutOccludedFrames >= 25,
        `counterfactual uncut shell arch/domes must genuinely intersect sightlines (got ${uncutOccludedFrames} frames)`,
      );
      assert.ok(maxHeroYTerrace >= 0.45, `hero climbed shell-terrace stairs smoothly to ${maxHeroYTerrace.toFixed(3)}m`);
      assert.ok(maxHeroYSecret >= 0.22, `hero climbed secret back-stairs smoothly to ${maxHeroYSecret.toFixed(3)}m`);
      assert.ok(sampledStairStrides >= 120, `sampled ${sampledStairStrides} active stair KCC strides`);
      assert.deepEqual(stairSnags, [], 'zero KCC foot-snagging across all ascending & descending origami stair strides');
      assert.ok(maxCamDeltaY < 0.045, `smooth per-frame camera vertical velocity (max Δcam.y=${maxCamDeltaY.toFixed(4)}m)`);
      assert.ok(maxCamAccelY < 0.015, `zero camera vertical snap/jitter (max Δ²cam.y=${maxCamAccelY.toFixed(4)}m)`);
      if (rolling) assert.ok(rollsTriggered >= 8, `executed ${rollsTriggered} dodge rolls across stairs`);

      t.diagnostic(
        JSON.stringify({
          viewport,
          rolling,
          totalFrames,
          sampledStairStrides,
          stairSnags: stairSnags.length,
          liveOccludedRays,
          uncutOccludedFrames,
          minClearance: +minClearance.toFixed(3),
          maxHeroYTerrace: +maxHeroYTerrace.toFixed(3),
          maxHeroYSecret: +maxHeroYSecret.toFixed(3),
          maxCamDeltaY: +maxCamDeltaY.toFixed(4),
          maxCamAccelY: +maxCamAccelY.toFixed(4),
          rollsTriggered,
        }),
      );
    } finally {
      stairsGeo.dispose();
      archSection.dispose();
      doubleMat.dispose();
      g.dispose();
    }
  });
}

test('T-CHK-065 negative guard: open areas (Market, Tide-Maze, Duel, Optional-Hunt) and boat travel keep Giant Shell Arcade 100% uncut & opaque', () => {
  const g = new CampaignGame('low');
  const archSection = sectionedMoonShellArch(buildMoonShellArchGeometry());
  const { stepCamera } = createCameraHarness(1280, 720);

  try {
    g.start();
    assert.ok(g.load(EARNED_BEFORE_SLUICE));
    const isle = ARCHIPELAGO[ISLAND];
    const openCheckpoints: { name: string; at: V2 }[] = [
      { name: 'market-center', at: isle.rooms.find((r) => r.id === 'market')!.at },
      { name: 'market-dock', at: isle.dock.land },
      { name: 'market-frog-stall', at: { x: -24.0, z: -44.4 } },
      { name: 'tide-maze-center', at: isle.rooms.find((r) => r.id === 'tide-maze')!.at },
      { name: 'tide-maze-sluice', at: siteOf(ISLAND, 'puzzle')! },
      { name: 'tide-maze-fishing-rest', at: { x: -15.4, z: -41.1 } },
      { name: 'duel-arena-threshold', at: siteOf(ISLAND, 'boss')! },
      { name: 'optional-hunt', at: siteOf(ISLAND, 'skirmish')! },
    ];

    for (const cp of openCheckpoints) {
      route(g, cp.at, 0.16);
      for (let i = 0; i < 18; i++) {
        g.step(input());
        const { cam, arch } = stepCamera(g);
        const weights = moonShellArchZoneWeights(g.state.hero);
        assert.equal(weights.cutWeight, 0, `${cp.name} spatial cutWeight must be 0`);
        assert.equal(arch.active, false, `${cp.name} must NOT activate shell arch cutaway`);
        assert.equal(arch.cutWeight, 0, `${cp.name} effective cutWeight must be 0`);
        const geom = arch.active ? archSection.cut(g.state.hero, cam.matrixWorld, arch.cutWeight) : archSection.source;
        assert.equal(geom, archSection.source, `${cp.name} must bind untouched opaque source geometry`);
        assert.equal(
          geom.getAttribute('position').count,
          archSection.triangleCount * 3,
          `${cp.name} retains 100% opaque triangle count`,
        );
      }
    }

    // Enter the boss arena (`拍浪浅滩`) and verify cutaway stays strictly inactive
    route(g, siteOf(ISLAND, 'boss')!, 0.18);
    button(g, 'interact');
    for (let i = 0; i < 12; i++) {
      g.step(input());
      const { arch } = stepCamera(g);
      assert.equal(g.journey.region, 'arena');
      assert.equal(arch.active, false);
      assert.equal(arch.cutWeight, 0);
      assert.equal(arch.focusLiftY, 0);
      assert.equal(arch.backLiftY, 0);
    }
  } finally {
    archSection.dispose();
    g.dispose();
  }
});
