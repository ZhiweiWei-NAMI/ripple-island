import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics, len } from '../src/game/physics.ts';
import {
  ARCHIPELAGO,
  groundHeight,
  routeDistance,
  signedLand,
  siteOf,
  walkable,
} from '../src/islands/world.ts';
import {
  PURPLE_TERRACE_ARCS,
  PURPLE_TERRACE_BARRIERS,
  PURPLE_TERRACE_BENCH,
  PURPLE_TERRACE_CENTER,
  purpleTerraceBlocks,
  purpleTerraceSeatMark,
} from '../src/islands/world-data/purple-terrace-rail.ts';
import { Paper } from '../src/scene/paperGeometry.ts';
import {
  purpleTerraceBench,
  purpleTerraceRail,
} from '../src/scene/purpleTerraceRail.ts';
import { button, goSite, input } from './route-tools.ts';

await readyPhysics();

const ID = 'purple-bell' as const;
const ISLE = ARCHIPELAGO[ID];
const REST = siteOf(ID, 'rest')!;
const BERTH_DIARY = JSON.parse(
  fs.readFileSync(
    new URL('./fixtures/earned-two-seal-purple-berth.json', import.meta.url),
    'utf8',
  ),
);

function landOnPurpleBell(): CampaignGame {
  const g = new CampaignGame('low');
  assert.ok(g.load(structuredClone(BERTH_DIARY)));
  g.start();
  button(g, 'interact');
  while (g.journey.transition) g.step(input());
  assert.equal(g.journey.island, ID);
  assert.equal(g.journey.region, 'land');
  assert.equal(g.journey.travel, 'foot');
  return g;
}

function arriveAtWestTerrace() {
  const g = landOnPurpleBell();
  const wps = [
    ...ISLE.routes.find((r) => r.id === 'timber-pier')!.points.slice().reverse(),
    ...ISLE.routes.find((r) => r.id === 'terrace--stairs')!.points.slice().reverse(),
  ];
  let idx = 0;
  for (let t = 0; t < 600 && idx < wps.length; t++) {
    const h = g.state.hero,
      w = wps[idx],
      dx = w.x - h.x,
      dz = w.z - h.z,
      d = Math.hypot(dx, dz);
    if (d < 0.12) {
      idx++;
      continue;
    }
    g.step(input({ x: dx / d, z: dz / d, run: true }));
  }
  assert.equal(idx, wps.length);
  assert.ok(len(g.state.hero, PURPLE_TERRACE_CENTER) < 0.2);
  const diary = g.diary();
  g.dispose();
  return diary;
}

const TERRACE_DIARY = arriveAtWestTerrace();

function localOutwardAngle(p: { x: number; z: number }): number {
  let sx = 0,
    sz = 0;
  for (let i = 0; i < 64; i++) {
    const a = (i * 2 * Math.PI) / 64;
    const q = { x: p.x + Math.cos(a) * 0.032, z: p.z + Math.sin(a) * 0.032 };
    if (!walkable(ID, q, 0.32)) {
      sx += Math.cos(a);
      sz += Math.sin(a);
    }
  }
  return Math.atan2(sz, sx);
}

test('T-CHK-069-1: West Terrace balustrade and bench sit inside the coastal lip, leave both stairways open, and emit finite 3D paper geometry', () => {
  const rEnt = ISLE.routes.find((r) => r.id === 'entrance--terrace')!;
  const rSta = ISLE.routes.find((r) => r.id === 'terrace--stairs')!;

  for (const chain of [...PURPLE_TERRACE_ARCS, ...PURPLE_TERRACE_BARRIERS]) {
    for (let i = 1; i < chain.length; i++) {
      const a = chain[i - 1],
        c = chain[i];
      for (let k = 0; k <= 20; k++) {
        const u = k / 20,
          p = { x: a.x + (c.x - a.x) * u, z: a.z + (c.z - a.z) * u };
        assert.ok(
          signedLand(ISLE, p) < -0.11,
          `rail chord stays inside coastal lip at ${JSON.stringify(p)}`,
        );
        assert.ok(
          routeDistance(p, rEnt) > 0.72,
          'rail stays outside entrance--terrace walkable lane',
        );
        assert.ok(
          routeDistance(p, rSta) > 0.76,
          'rail stays outside terrace--stairs walkable lane',
        );
        assert.equal(walkable(ID, p, 0.32), false);
      }
    }
  }

  assert.equal(walkable(ID, REST, 0.34), true, 'rest pin remains walkable');
  assert.equal(
    walkable(ID, purpleTerraceSeatMark(REST), 0.34),
    true,
    'front seat mark remains walkable',
  );
  assert.equal(
    walkable(ID, PURPLE_TERRACE_BENCH, 0.32),
    false,
    'bench slab footprint blocks capsule walkability',
  );

  const paper = new Paper();
  purpleTerraceRail(paper);
  purpleTerraceBench(paper, REST.x, REST.z);
  assert.ok(paper.p.length / 9 > 120, 'balustrade & bench triangles authored');
  let minRelY = Infinity,
    maxRelY = -Infinity;
  for (let i = 0; i < paper.p.length; i += 3) {
    const x = paper.p[i],
      y = paper.p[i + 1],
      z = paper.p[i + 2];
    assert.ok(Number.isFinite(x + y + z));
    const rel = y - groundHeight(ID, { x, z });
    minRelY = Math.min(minRelY, rel);
    maxRelY = Math.max(maxRelY, rel);
  }
  assert.ok(minRelY < 0 && maxRelY > 0.45 && maxRelY < 0.72);
  const geom = paper.geom();
  assert.equal(geom.getAttribute('position').count, paper.p.length / 3);
  geom.dispose();

  const landSrc = fs.readFileSync(
    new URL('../src/scene/campaignLand.ts', import.meta.url),
    'utf8',
  );
  assert.match(landSrc, /if\(id==='purple-bell'\)purpleTerraceRail\(b\)/);
  assert.match(landSrc, /else if\(id==='purple-bell'\)purpleTerraceBench\(b,x,z\)/);
});

test('T-CHK-069-2: Ascending and descending outdoor stone stairs along centerline and left/right lanes (walk, sprint, and consecutive rolls) have zero air-wall toe-snags and smooth elevation continuity', () => {
  const routePlan: readonly [string, boolean][] = [
    ['timber-pier', true],
    ['terrace--stairs', true],
    ['entrance--terrace', true],
    ['carved-tunnel', false],
    ['carved-tunnel', true],
    ['low-sign--entrance', true],
    ['stairs--low-sign', true],
    ['stairs--entrance', false],
    ['entrance--terrace', false],
    ['terrace--stairs', false],
    ['timber-pier', false],
  ];

  for (const mode of ['walk', 'sprint', 'roll'] as const) {
    for (const laneOffset of [-0.36, 0, 0.36]) {
      const g = landOnPurpleBell();
      try {
        const wps: { x: number; z: number; rid: string; turn: boolean }[] = [];
        for (const [rid, rev] of routePlan) {
          const r = ISLE.routes.find((x) => x.id === rid)!;
          const pts = rev ? [...r.points].reverse() : r.points;
          for (let i = 0; i < pts.length; i++) {
            const prev = pts[Math.max(0, i - 1)],
              next = pts[Math.min(pts.length - 1, i + 1)],
              tx = next.x - prev.x,
              tz = next.z - prev.z,
              tl = Math.hypot(tx, tz) || 1,
              nx = -tz / tl,
              nz = tx / tl;
            let q = { x: pts[i].x + nx * laneOffset, z: pts[i].z + nz * laneOffset };
            if (!walkable(ID, q, 0.35)) q = pts[i];
            wps.push({ ...q, rid, turn: i === 0 || i === pts.length - 1 });
          }
        }

        let wi = 0,
          peakY = 0,
          minY = Infinity,
          lastTurnTick = -20,
          lastDir = { x: 0, z: 0 },
          rollStart: { x: number; z: number } | null = null;
        for (let t = 0; t < 3400 && wi < wps.length; t++) {
          const h = g.state.hero;
          h.stamina = 100;
          const target = wps[wi],
            dx = target.x - h.x,
            dz = target.z - h.z,
            d = Math.hypot(dx, dz);
          if (d < (mode === 'roll' && wi + 1 < wps.length ? 0.85 : 0.24)) {
            wi++;
            continue;
          }
          const ux = dx / d,
            uz = dz / d;
          if (ux * lastDir.x + uz * lastDir.z < 0.65) lastTurnTick = t;
          lastDir = { x: ux, z: uz };

          const bx = h.x,
            bz = h.z,
            by = h.y,
            prevPhase = h.phase;
          const edges =
            mode === 'roll' && h.phase !== 'dodge'
              ? new Set(['dodge' as const])
              : new Set<never>();
          if (edges.size) rollStart = { x: bx, z: bz };
          g.step(input({ x: ux, z: uz, run: mode !== 'walk', edges }));
          if (prevPhase === 'dodge' && h.phase !== 'dodge' && rollStart) {
            const rollSpan = len(h, rollStart);
            assert.ok(
              rollSpan > 1.05,
              `complete roll along ${target.rid} offset=${laneOffset} moved ${rollSpan.toFixed(3)}m`,
            );
            rollStart = null;
          }

          assert.equal(
            h.grounded,
            true,
            `hero stays grounded on ${target.rid} (mode=${mode}, offset=${laneOffset})`,
          );
          const dy = Math.abs(h.y - by);
          assert.ok(
            dy < 0.032,
            `elevation changes smoothly without step pop (dy=${dy.toFixed(4)})`,
          );
          assert.ok(
            Math.abs(h.y - groundHeight(ID, h)) < 0.035,
            'hero y tracks stone stair elevation continuously',
          );
          peakY = Math.max(peakY, h.y);
          minY = Math.min(minY, h.y);

          // On steady straight segments away from waypoint turns, verify zero 1..5mm trimesh-seam air-wall stalls.
          const moved = Math.hypot(h.x - bx, h.z - bz);
          if (t - lastTurnTick > 10 && d > 0.45) {
            if (mode === 'walk') {
              assert.ok(
                moved > 0.038,
                `walk stride swallowed at (${bx.toFixed(3)}, ${bz.toFixed(3)}): moved=${moved.toFixed(5)}`,
              );
            } else if (mode === 'sprint') {
              assert.ok(
                moved > 0.056,
                `sprint stride swallowed at (${bx.toFixed(3)}, ${bz.toFixed(3)}): moved=${moved.toFixed(5)}`,
              );
            } else if (prevPhase === 'dodge' && h.phase === 'dodge') {
              if (
                walkable(ID, { x: bx, z: bz }, 0.38) &&
                walkable(ID, h, 0.38)
              ) {
                assert.ok(
                  moved > 0.075,
                  `roll stride swallowed at (${bx.toFixed(3)}, ${bz.toFixed(3)}): moved=${moved.toFixed(5)}`,
                );
              }
            }
          }
        }

        assert.equal(
          wi,
          wps.length,
          `completed full outdoor stair circuit (mode=${mode}, offset=${laneOffset})`,
        );
        assert.ok(
          peakY > 0.42 && minY < 0.01,
          `climbed to West Terrace (${peakY.toFixed(3)}m) and descended smoothly to base (${minY.toFixed(3)}m)`,
        );
      } finally {
        g.dispose();
      }
    }
  }
});

test('T-CHK-069-3: West Terrace full-perimeter cliffward/seaward sprint and 10 consecutive dodge rolls are 100% intercepted without falling', () => {
  const cliffAngles: number[] = [];
  for (let deg = 46; deg <= 164; deg += 10) cliffAngles.push(deg);
  for (let deg = 222; deg <= 348; deg += 10) cliffAngles.push(deg);

  for (const deg of cliffAngles) {
    const g = new CampaignGame('low');
    try {
      assert.ok(g.load(structuredClone(TERRACE_DIARY)));
      g.start();
      const epoch0 = g.state.epoch,
        rad = (deg * Math.PI) / 180,
        ux = Math.cos(rad),
        uz = Math.sin(rad);

      for (let t = 0; t < 40; t++) {
        g.step(input({ x: ux, z: uz, run: true }));
        const h = g.state.hero;
        assert.equal(g.state.epoch, epoch0);
        assert.equal(g.journey.region, 'land');
        assert.equal(h.grounded, true, `grounded during sprint at ${deg} deg`);
        assert.equal(walkable(ID, h, 0.316), true);
        const minMargin = (deg >= 68 && deg <= 135) || (deg >= 252 && deg <= 322) ? -0.44 : -0.312;
        assert.ok(
          signedLand(ISLE, h) <= minMargin,
          `sprint intercepted inside cliff lip at ${deg} deg (sl=${signedLand(ISLE, h).toFixed(3)})`,
        );
      }

      for (let roll = 0; roll < 10; roll++) {
        g.state.hero.stamina = 100;
        g.step(input({ x: ux, z: uz, run: true, edges: new Set(['dodge']) }));
        assert.equal(g.state.hero.phase, 'dodge');
        while (g.state.hero.phase === 'dodge') {
          g.step(input({ x: ux, z: uz, run: true }));
          const h = g.state.hero;
          assert.equal(g.state.epoch, epoch0);
          assert.equal(g.journey.region, 'land');
          assert.equal(
            h.grounded,
            true,
            `grounded during roll #${roll + 1} at ${deg} deg`,
          );
          assert.equal(walkable(ID, h, 0.316), true);
          const minMargin = (deg >= 68 && deg <= 135) || (deg >= 252 && deg <= 322) ? -0.44 : -0.312;
          assert.ok(
            signedLand(ISLE, h) <= minMargin,
            `roll #${roll + 1} intercepted inside cliff lip at ${deg} deg (sl=${signedLand(ISLE, h).toFixed(3)})`,
          );
        }
      }
    } finally {
      g.dispose();
    }
  }
});

test('T-CHK-069-4: Oblique sprints and rolls along West Terrace balustrades slide smoothly tangentially without corner dead-locks and exit freely at both stair mouths', () => {
  for (const deg of [65, 85, 105, 125, 145, 245, 265, 285, 305, 325]) {
    for (const side of [-1, 1] as const) {
      const g = new CampaignGame('low');
      try {
        assert.ok(g.load(structuredClone(TERRACE_DIARY)));
        g.start();
        const rad = (deg * Math.PI) / 180,
          ux = Math.cos(rad),
          uz = Math.sin(rad);
        for (let t = 0; t < 35; t++) g.step(input({ x: ux, z: uz, run: true }));

        const start = { x: g.state.hero.x, z: g.state.hero.z };

        // 28 ticks of continuous 48-deg oblique sprint pressing into & along the curved rail
        for (let t = 0; t < 28; t++) {
          const ob = localOutwardAngle(g.state.hero) + (side * 48 * Math.PI) / 180;
          g.step(input({ x: Math.cos(ob), z: Math.sin(ob), run: true }));
        }
        const sprintMoved = len(g.state.hero, start);
        assert.ok(
          sprintMoved > 0.38,
          `oblique sprint slides smoothly at deg=${deg}, side=${side} (moved=${sprintMoved.toFixed(3)}m)`,
        );

        // Follow up with an oblique dodge roll from the new rail contact point
        const beforeRoll = { x: g.state.hero.x, z: g.state.hero.z };
        const norm2 = localOutwardAngle(beforeRoll);
        const ob2 = norm2 + (side * 50 * Math.PI) / 180;
        g.state.hero.stamina = 100;
        g.step(
          input({
            x: Math.cos(ob2),
            z: Math.sin(ob2),
            run: true,
            edges: new Set(['dodge']),
          }),
        );
        while (g.state.hero.phase === 'dodge') {
          g.step(input({ x: Math.cos(ob2), z: Math.sin(ob2), run: true }));
        }
        const rollMoved = len(g.state.hero, beforeRoll);
        assert.ok(
          rollMoved > 0.42,
          `oblique roll slides smoothly at deg=${deg}, side=${side} (moved=${rollMoved.toFixed(3)}m)`,
        );
        assert.equal(g.state.hero.grounded, true);
      } finally {
        g.dispose();
      }
    }
  }
});

test('T-CHK-069-5: Sitting and standing up at West Terrace bench prevents seaward fall under 10 consecutive rolls and preserves legacy saves', () => {
  const g = new CampaignGame('low');
  try {
    assert.ok(g.load(structuredClone(TERRACE_DIARY)));
    g.start();
    const epoch0 = g.state.epoch;

    goSite(g, 'rest');
    g.state.hero.hp = 38;
    g.tea = 0;
    button(g, 'interact');
    assert.equal(g.state.hero.phase, 'rest');
    assert.equal(g.state.hero.hp, 100);
    assert.equal(g.tea, g.journey.teaMax);

    for (let t = 0; t < 34; t++) g.step(input());
    // Stand up while pressing straight north toward the bench & ocean cliff
    for (let t = 0; t < 24; t++) g.step(input({ x: 0, z: -1, run: true }));
    assert.notEqual(g.state.hero.phase, 'rest');
    assert.equal(g.state.hero.grounded, true);

    const savedSeatedArea = g.diary();
    for (const deg of [245, 265, 280, 300, 320]) {
      const fork = new CampaignGame('low');
      assert.ok(fork.load(structuredClone(savedSeatedArea)));
      fork.start();
      const rad = (deg * Math.PI) / 180,
        ux = Math.cos(rad),
        uz = Math.sin(rad);
      for (let r = 0; r < 10; r++) {
        fork.state.hero.stamina = 100;
        fork.step(input({ x: ux, z: uz, run: true, edges: new Set(['dodge']) }));
        while (fork.state.hero.phase === 'dodge') {
          fork.step(input({ x: ux, z: uz, run: true }));
          assert.equal(fork.state.hero.grounded, true);
          assert.equal(fork.state.epoch, epoch0);
          assert.ok(signedLand(ISLE, fork.state.hero) <= -0.45);
        }
      }
      fork.dispose();
    }

    // Reloaded West Terrace diary preserves vitals, walkable footing, and full 10-roll seaward rail guard
    const rawJson = JSON.stringify(savedSeatedArea);
    const restored = new CampaignGame('low');
    assert.ok(restored.load(JSON.parse(rawJson)));
    restored.start();
    assert.equal(restored.state.hero.hp, 100);
    assert.equal(restored.tea, restored.journey.teaMax);
    assert.equal(walkable(ID, restored.state.hero, 0.32), true);
    for (let r = 0; r < 10; r++) {
      restored.state.hero.stamina = 100;
      restored.step(input({ x: 0, z: -1, run: true, edges: new Set(['dodge']) }));
      while (restored.state.hero.phase === 'dodge') {
        restored.step(input({ x: 0, z: -1, run: true }));
        assert.equal(restored.state.hero.grounded, true);
        assert.ok(signedLand(ISLE, restored.state.hero) <= -0.45);
      }
    }
    restored.dispose();
  } finally {
    g.dispose();
  }
});
