import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Box3,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Vector3,
} from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { WORLD, type V2 } from '../src/game/contract.ts';
import { len, readyPhysics } from '../src/game/physics.ts';
import {
  ARCHIPELAGO,
  groundHeight,
  PURPLE_SHORTCUT as bridge,
  routeDistance,
  signedLand,
  walkable,
} from '../src/islands/world.ts';
import { chimeBody, strikePoint } from '../src/islands/world-data/chime-layout.ts';
import { Paper } from '../src/scene/paperGeometry.ts';
import { chimeRack, makeChimes } from '../src/scene/puzzleChimes.ts';
import {
  leaveChimeSight,
  placeChimeSight,
  readChimeSight,
} from '../src/scene/chimeSight.ts';
import {
  createPurpleFoldBridgeScene,
  purpleFoldBridgeOpen,
} from '../src/scene/purpleFoldBridge.ts';
import { input, route } from './route-tools.ts';

await readyPhysics();

const ID = 'purple-bell' as const;
const LATCH = 'purple-wall-open';
const HERO_R = WORLD.metrics.heroRadius;
const realm = ARCHIPELAGO[ID];
const [apron, seam, knee, intersection, far] = bridge.points;
const secretWaypoints: V2[] = [
  { x: 39.86, z: -80.77 },
  { x: 41.8, z: -79.84 },
  { x: 43.35, z: -78.99 },
  { x: 44.723, z: -77.95 },
];
const closedDiary = JSON.parse(
  readFileSync(
    new URL('./fixtures/earned-purple-010-closed-native.json', import.meta.url),
    'utf8',
  ),
);
const openDiary = JSON.parse(
  readFileSync(
    new URL('./fixtures/earned-purple-010-open-native.json', import.meta.url),
    'utf8',
  ),
);

function mount(diary: Parameters<CampaignGame['load']>[0]) {
  const g = new CampaignGame('low');
  assert.ok(g.load(diary));
  g.start();
  g.step(input());
  return g;
}

function assertSafeOnLand(g: CampaignGame, hp: number, epoch: number) {
  const { state: s, journey: j } = g,
    h = s.hero;
  assert.equal(s.epoch, epoch, 'hero must never fall into the abyss or reset');
  assert.equal(j.island, ID);
  assert.equal(j.region, 'land');
  assert.equal(j.travel, 'foot');
  assert.equal(h.hp, hp);
  assert.equal(h.grounded, true, 'hero must stay grounded throughout traversal');
  assert.ok(
    h.y - groundHeight(ID, h) > -0.016,
    `hero vertical support dipped below deck: ${h.y - groundHeight(ID, h)}`,
  );
  assert.ok(
    walkable(ID, h, HERO_R, j.flags),
    `hero capsule left walkable support at (${h.x.toFixed(3)}, ${h.z.toFixed(3)})`,
  );
  if (j.flags.includes(LATCH) && signedLand(realm, h) > 0.12) {
    assert.ok(
      routeDistance(h, bridge) <= bridge.r - HERO_R + 0.0041,
      `hero exceeded bridge side guard rail over chasm: ${routeDistance(h, bridge)}`,
    );
  }
}

function sprintLeg(g: CampaignGame, target: V2, eps = 0.07) {
  const { state: s } = g,
    h = s.hero,
    hp = h.hp,
    epoch = s.epoch;
  const steps: number[] = [];
  for (let i = 0; i < 420; i++) {
    const dx = target.x - h.x,
      dz = target.z - h.z,
      d = Math.hypot(dx, dz);
    if (d <= eps) break;
    const bx = h.x,
      bz = h.z;
    g.step(input({ x: dx / d, z: dz / d, run: true }));
    assertSafeOnLand(g, hp, epoch);
    steps.push(Math.hypot(h.x - bx, h.z - bz));
  }
  assert.ok(
    len(h, target) <= eps,
    `failed to sprint to (${target.x}, ${target.z}), remaining=${len(h, target)}`,
  );
  return steps;
}

function bridgeLookahead(p: V2, forward: boolean, lookDist = 1.45): V2 {
  const pts = forward ? bridge.points : [...bridge.points].reverse();
  let bestD = Infinity,
    bestSeg = 0,
    bestT = 0;
  const segLens: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i],
      b = pts[i + 1],
      dx = b.x - a.x,
      dz = b.z - a.z,
      L2 = dx * dx + dz * dz;
    segLens.push(Math.sqrt(L2));
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
    const d = Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
    if (d < bestD) {
      bestD = d;
      bestSeg = i;
      bestT = t;
    }
  }
  let rem = lookDist,
    seg = bestSeg,
    t = bestT;
  while (seg < pts.length - 1) {
    const segRem = (1 - t) * segLens[seg];
    if (rem <= segRem || seg === pts.length - 2) {
      const nt = Math.min(1, t + rem / segLens[seg]);
      const a = pts[seg],
        b = pts[seg + 1];
      return { x: a.x + (b.x - a.x) * nt, z: a.z + (b.z - a.z) * nt };
    }
    rem -= segRem;
    seg++;
    t = 0;
  }
  return pts[pts.length - 1];
}

function executeBridgeRollRun(
  forward: boolean,
  anglesDeg: readonly number[],
  rollCount = 10,
) {
  const g = mount(openDiary);
  try {
    assert.ok(purpleFoldBridgeOpen(g.state));
    const hp = g.state.hero.hp,
      epoch = g.state.epoch;
    const initWaypoints = forward
      ? [apron]
      : [apron, seam, knee, intersection, far];
    for (const wp of initWaypoints) sprintLeg(g, wp, 0.055);

    const rollDistances: number[] = [];
    let maxChasmOff = 0,
      minRelY = Infinity;

    for (let r = 0; r < rollCount; r++) {
      const h = g.state.hero;
      while (h.stamina < 32) {
        g.step(input());
        assertSafeOnLand(g, hp, epoch);
      }
      const ang = (anglesDeg[r % anglesDeg.length] * Math.PI) / 180,
        ca = Math.cos(ang),
        sa = Math.sin(ang);
      const aim = bridgeLookahead(h, forward);
      const tx = aim.x - h.x,
        tz = aim.z - h.z,
        td = Math.hypot(tx, tz) || 1;
      const ux = tx / td,
        uz = tz / td;
      const rx = ux * ca - uz * sa,
        rz = ux * sa + uz * ca;
      const startPos = { x: h.x, z: h.z };

      g.step(input({ x: rx, z: rz, heldDodge: true, edges: new Set(['dodge']) }));
      assert.equal(h.phase, 'dodge', `roll #${r + 1} must enter dodge phase`);
      for (let k = 0; k < 36; k++) {
        assertSafeOnLand(g, hp, epoch);
        if (signedLand(realm, h) > 0.12) {
          maxChasmOff = Math.max(maxChasmOff, routeDistance(h, bridge));
        }
        minRelY = Math.min(minRelY, h.y - groundHeight(ID, h));
        if (h.phase !== 'dodge') break;
        g.step(input({ x: rx, z: rz }));
      }
      rollDistances.push(len(h, startPos));
    }

    return {
      rollDistances,
      maxChasmOff,
      minRelY,
      endRoom: g.journey.room,
      endPos: { x: g.state.hero.x, z: g.state.hero.z },
    };
  } finally {
    g.dispose();
  }
}

test('T-CHK-078 Positive 1: purple-wall-open=true bidirectional full-speed sprint between corridor side and secret room without falling or bridge-end snagging', () => {
  const g = mount(openDiary);
  try {
    assert.ok(g.journey.flags.includes(LATCH));
    const hp = g.state.hero.hp,
      epoch = g.state.epoch;

    // Position at corridor side (共振柱连廊 resonance) first
    for (const wp of [apron, seam, knee, intersection, far]) {
      sprintLeg(g, wp, 0.065);
    }
    assert.equal(g.journey.room, '共振柱连廊');

    for (let k = 0; k < 10; k++) g.step(input());

    // 1) Corridor side (resonance) -> bridge -> echo-wing -> secret room (暖白折纸假墙后密室)
    const toSecretBridgeSteps = [
      ...sprintLeg(g, intersection, 0.065).slice(8),
      ...sprintLeg(g, knee, 0.065),
      ...sprintLeg(g, seam, 0.065),
      ...sprintLeg(g, apron, 0.065),
    ];
    for (const wp of secretWaypoints) sprintLeg(g, wp, 0.065);
    assert.equal(g.journey.room, '暖白折纸假墙后密室');
    assert.equal(g.state.context?.id, 'chest');

    for (let k = 0; k < 10; k++) g.step(input());

    // 2) Secret room -> echo-wing -> bridge -> corridor side (共振柱连廊 resonance)
    for (const wp of [...secretWaypoints].reverse().slice(1)) {
      sprintLeg(g, wp, 0.065);
    }
    sprintLeg(g, apron, 0.065);
    const toCorridorBridgeSteps = [
      ...sprintLeg(g, seam, 0.065).slice(4),
      ...sprintLeg(g, knee, 0.065),
      ...sprintLeg(g, intersection, 0.065),
      ...sprintLeg(g, far, 0.065),
    ];
    assert.equal(g.journey.room, '共振柱连廊');
    assertSafeOnLand(g, hp, epoch);

    // Verify smooth uninterrupted sprint velocity across both bridge ends and spans (zero trimesh seam or bridge-end stall)
    const minToSecretStep = Math.min(...toSecretBridgeSteps);
    const minToCorridorStep = Math.min(...toCorridorBridgeSteps);
    assert.ok(
      minToSecretStep > 0.055,
      `corridor->secret bridge sprint experienced snag frame: minStep=${minToSecretStep}`,
    );
    assert.ok(
      minToCorridorStep > 0.055,
      `secret->corridor bridge sprint experienced snag frame: minStep=${minToCorridorStep}`,
    );
  } finally {
    g.dispose();
  }
});

test('T-CHK-078 Positive 2: purple-wall-open=true bidirectional 10 consecutive straight & diagonal rolls and lateral guard-rail rolls never fall or snag', () => {
  // Secret/echo-wing side -> corridor side: 10 straight rolls, 10 alternating ±32° diagonal rolls, 10 alternating ±42° diagonal rolls
  for (const pattern of [[0], [32, -32], [42, -42]] as const) {
    const fwd = executeBridgeRollRun(true, pattern, 10);
    assert.equal(fwd.rollDistances.length, 10);
    for (const [idx, dist] of fwd.rollDistances.entries()) {
      assert.ok(
        dist > 1.15,
        `echo->resonance roll #${idx + 1} (${pattern.join('/')}) snagged at ${dist.toFixed(3)}m`,
      );
    }
    assert.ok(
      fwd.maxChasmOff <= bridge.r - HERO_R + 0.0041,
      `echo->resonance guard rail exceeded: ${fwd.maxChasmOff}`,
    );
    assert.ok(fwd.minRelY > -0.016);
    assert.equal(fwd.endRoom, '共振柱连廊');
  }

  // Corridor side -> echo-wing/secret side: 10 straight rolls, 10 alternating ±32° diagonal rolls, 10 alternating ±42° diagonal rolls
  for (const pattern of [[0], [32, -32], [42, -42]] as const) {
    const rev = executeBridgeRollRun(false, pattern, 10);
    assert.equal(rev.rollDistances.length, 10);
    for (const [idx, dist] of rev.rollDistances.entries()) {
      assert.ok(
        dist > 1.05,
        `resonance->echo roll #${idx + 1} (${pattern.join('/')}) snagged at ${dist.toFixed(3)}m`,
      );
    }
    assert.ok(
      rev.maxChasmOff <= bridge.r - HERO_R + 0.0041,
      `resonance->echo guard rail exceeded: ${rev.maxChasmOff}`,
    );
    assert.ok(rev.minRelY > -0.016);
    assert.equal(rev.endRoom, '回音左翼');
  }

  // Deliberate 90° perpendicular rolls directly into both abyss side rails over mid-chasm
  const g = mount(openDiary);
  try {
    const hp = g.state.hero.hp,
      epoch = g.state.epoch,
      h = g.state.hero;
    const midSpan = {
      x: (seam.x + knee.x) * 0.5,
      z: (seam.z + knee.z) * 0.5,
    };
    for (const wp of [apron, seam, midSpan]) sprintLeg(g, wp, 0.045);
    assert.ok(signedLand(realm, h) > 0.25, 'must stand over deep chasm water');

    const segLen = len(seam, knee);
    const fx = (knee.x - seam.x) / segLen,
      fz = (knee.z - seam.z) / segLen;
    const normals: V2[] = [
      { x: fz, z: -fx },
      { x: fz, z: -fx },
      { x: -fz, z: fx },
      { x: -fz, z: fx },
    ];
    for (const n of normals) {
      while (h.stamina < 32) g.step(input());
      g.step(input({ x: n.x, z: n.z, heldDodge: true, edges: new Set(['dodge']) }));
      let maxOff = 0;
      for (let k = 0; k < 35; k++) {
        assertSafeOnLand(g, hp, epoch);
        maxOff = Math.max(maxOff, routeDistance(h, bridge));
        if (h.phase !== 'dodge') break;
        g.step(input({ x: n.x, z: n.z }));
      }
      assert.ok(maxOff > 0.42 && maxOff <= bridge.r - HERO_R + 0.0041);
    }
  } finally {
    g.dispose();
  }
});

test('T-CHK-078 Positive 3: before & after bridge opening, bridge body and fold wall have 0 occlusion on all 3 bells across 3D camera/eye rays, chimeSight bounds, and approach paths', () => {
  const puzzleSites = realm.sites
    .filter((s) => s.kind === 'puzzle')
    .sort((a, b) => a.order! - b.order!);
  assert.equal(puzzleSites.length, 3);

  const bridgeScene = createPurpleFoldBridgeScene(puzzleSites[0]);
  const mat = new MeshBasicMaterial({ side: DoubleSide });
  const ch = makeChimes();
  const bronze = new Mesh(ch.geom, mat);
  const rackPaper = new Paper();
  chimeRack(rackPaper);
  const rack = new Mesh(rackPaper.geom(), mat);

  const towardCamera = new Vector3(0, 8.2, 11.15).normalize(),
    right = new Vector3(1, 0, 0),
    up = towardCamera.clone().cross(right),
    ray = new Raycaster(),
    tmp = new Vector3();

  try {
    // Geometric elevation & lateral envelope invariant: bridge deck sits strictly below and west of all 3 suspended bells
    bridgeScene.deck.geometry.computeBoundingBox();
    const deckBox = bridgeScene.deck.geometry.boundingBox!;
    const bellBodies = puzzleSites.map((s) =>
      chimeBody(s, s.order as 1 | 2 | 3),
    );
    for (const [idx, b] of bellBodies.entries()) {
      assert.ok(
        deckBox.max.y < b.base - 0.65,
        `bridge deck top (${deckBox.max.y}) must sit well below bell #${idx + 1} base (${b.base})`,
      );
      assert.ok(
        deckBox.max.x < b.x - 0.35,
        `bridge deck east edge (${deckBox.max.x}) must not intrude on bell #${idx + 1} body (${b.x})`,
      );
    }

    const eyeOrigins: { name: string; pos: Vector3 }[] = [
      { name: 'echo-wing-west-entrance', pos: new Vector3(36.294, 1.15, -81.283) },
      { name: 'echo-wing-center', pos: new Vector3(39.239, 1.15, -80.325) },
      { name: 'bridge-apron', pos: new Vector3(apron.x, 1.15, apron.z) },
      ...puzzleSites.map((s) => ({
        name: `stance-${s.id}`,
        pos: new Vector3(s.x - 0.55, 1.15, s.z - 0.12),
      })),
    ];

    const vertices = bronze.geometry.getAttribute('position');

    for (const opened of [false, true]) {
      bridgeScene.sync(opened);
      assert.equal(bridgeScene.openGroup.visible, opened);
      assert.equal(bridgeScene.closedGroup.visible, !opened);

      const activeBridgeMesh = opened ? bridgeScene.deck : bridgeScene.wallSlab;
      const objects = [rack, bronze, activeBridgeMesh];

      // A) Orthographic gameplay camera 31x31 silhouette raycast across each of the 3 bronze bell skirts
      for (const [i, { start, mid, end }] of ch.range.entries()) {
        let L = Infinity,
          R = -Infinity,
          B = Infinity,
          T = -Infinity,
          hits = 0;
        const wireTriangles = 16,
          shellFirst = start / 3 + wireTriangles,
          shellEnd = mid / 3;
        const isShell = (face: number) => face >= shellFirst && face < shellEnd;
        const isThisBell = (face: number) => face >= start / 3 && face < end / 3;

        for (let j = shellFirst * 3; j < mid; j++) {
          tmp.fromBufferAttribute(vertices, j);
          const v = tmp.dot(up);
          L = Math.min(L, tmp.x);
          R = Math.max(R, tmp.x);
          B = Math.min(B, v);
          T = Math.max(T, v);
        }

        for (let row = 0; row < 31; row++) {
          for (let col = 0; col < 31; col++) {
            const x = L + ((R - L) * (col + 0.5)) / 31,
              y = B + ((T - B) * (row + 0.5)) / 31;
            ray.set(
              new Vector3(x, 0, 0)
                .addScaledVector(up, y)
                .addScaledVector(towardCamera, 30),
              towardCamera.clone().negate(),
            );
            const intersects = ray.intersectObjects(objects, false);
            const target = intersects.find(
              (v) => v.object === bronze && isShell(v.faceIndex!),
            );
            if (!target) continue;
            hits++;
            const blocker = intersects.find(
              (v) =>
                v.distance < target.distance - 1e-4 &&
                (v.object !== bronze || !isThisBell(v.faceIndex!)),
            );
            assert.equal(
              blocker,
              undefined,
              `bell #${i + 1} occluded along gameplay camera sightline (opened=${opened}) by ${blocker?.object.name}`,
            );
          }
        }
        assert.ok(hits > 500, `bell #${i + 1} must register >500 unobstructed rays`);
      }

      // B) 3D eye-level sightlines from echo-wing entrance, room center, bridge apron, and puzzle stances to all 3 bells
      for (const origin of eyeOrigins) {
        for (const [i, bell] of bellBodies.entries()) {
          for (const targetY of [
            bell.base + 0.08,
            bell.rim,
            (bell.rim + bell.crown) * 0.5,
          ]) {
            const goal = new Vector3(bell.x, targetY, bell.z);
            const dir = goal.clone().sub(origin.pos);
            const maxDist = dir.length();
            dir.normalize();
            ray.set(origin.pos, dir);
            const bridgeHits = ray
              .intersectObject(activeBridgeMesh, false)
              .filter((hit) => hit.distance < maxDist - 1e-4);
            assert.equal(
              bridgeHits.length,
              0,
              `3D sightline from ${origin.name} to bell #${i + 1} (y=${targetY.toFixed(2)}) blocked by ${activeBridgeMesh.name} (opened=${opened})`,
            );
          }
        }
      }
    }

    // C) chimeSight registration & physical walking approach + striking all 3 bells after bridge opening
    const g = mount(openDiary);
    try {
      for (let i = 0; i < 3; i++) ch.pose(i, -1, false, 1);
      placeChimeSight(g.state, ch.sight);
      assert.equal(ch.sight.length, 3);
      const deckWorldBox = new Box3().setFromObject(bridgeScene.deck);

      for (const site of puzzleSites) {
        route(g, site, 0.075);
        for (let k = 0; k < 7; k++) g.step(input());
        assert.equal(g.state.context?.id, site.id);

        const boxes = readChimeSight(g.state);
        assert.equal(boxes?.length, 3);
        const box = boxes![site.order! - 1];
        const bellWorldBox = new Box3(
          new Vector3(box.minX, box.minY, box.minZ),
          new Vector3(box.maxX, box.maxY, box.maxZ),
        );
        assert.equal(
          deckWorldBox.intersectsBox(bellWorldBox),
          false,
          `bridge 3D bounding box must never overlap ${site.id} chimeSight box`,
        );

        const rim = strikePoint(site, site.order as 1 | 2 | 3, g.state.hero);
        assert.ok(len(g.state.hero, rim) < 0.95);

        g.step(input({ edges: new Set(['interact']) }));
        for (let k = 0; k < 40; k++) g.step(input());
        const strike = g.state.events.findLast(
          (e) => e.kind === 'chime-strike' && e.targetId === site.id,
        );
        assert.ok(strike, `must cleanly strike ${site.id} without bridge interference`);
        assert.equal(g.journey.puzzles[ID], site.order);
      }
      assert.ok(g.journey.flags.includes('puzzle:purple-bell'));
      leaveChimeSight(g.state, ch.sight);
    } finally {
      g.dispose();
    }
  } finally {
    bridgeScene.dispose();
    rack.geometry.dispose();
    ch.geom.dispose();
    mat.dispose();
  }
});

test('T-CHK-078 Negative Guard: purple-wall-open=false blocks both sprinting and 10x straight/diagonal rolls from crossing chasm on either side', () => {
  // 1) From echo-wing side toward knee / resonance when bridge is closed
  const fromEcho = mount(closedDiary);
  try {
    assert.equal(purpleFoldBridgeOpen(fromEcho.state), false);
    assert.equal(fromEcho.journey.flags.includes(LATCH), false);
    const hp = fromEcho.state.hero.hp,
      epoch = fromEcho.state.epoch,
      h = fromEcho.state.hero;

    // Walk to bridge apron & seam rim on echo-wing shore
    for (const wp of [{ x: 38.83, z: -80.72 }, apron, seam]) {
      sprintLeg(fromEcho, wp, 0.065);
    }

    // Attempt full-speed sprint straight toward chasm knee for 120 ticks
    for (let i = 0; i < 120; i++) {
      const dx = knee.x - h.x,
        dz = knee.z - h.z,
        d = Math.hypot(dx, dz);
      fromEcho.step(input({ x: dx / d, z: dz / d, run: true }));
      assertSafeOnLand(fromEcho, hp, epoch);
      assert.ok(
        signedLand(realm, h) <= -HERO_R + 0.0041,
        'closed bridge must never allow stepping over chasm water',
      );
    }
    assert.ok(len(h, knee) > 1.5, `sprint leaked onto closed bridge: distToKnee=${len(h, knee)}`);

    // Attempt 10 consecutive straight & diagonal rolls toward knee / resonance
    const angles = [0, 22, -22, 35, -35, 0, 15, -15, 28, -28];
    for (let r = 0; r < 10; r++) {
      while (h.stamina < 32) fromEcho.step(input());
      const ang = (angles[r] * Math.PI) / 180,
        ca = Math.cos(ang),
        sa = Math.sin(ang);
      const tx = knee.x - h.x,
        tz = knee.z - h.z,
        td = Math.hypot(tx, tz) || 1;
      const ux = tx / td,
        uz = tz / td;
      const rx = ux * ca - uz * sa,
        rz = ux * sa + uz * ca;
      fromEcho.step(input({ x: rx, z: rz, heldDodge: true, edges: new Set(['dodge']) }));
      for (let k = 0; k < 35; k++) {
        assertSafeOnLand(fromEcho, hp, epoch);
        assert.ok(
          signedLand(realm, h) <= -HERO_R + 0.0041,
          `roll #${r + 1} crossed onto closed chasm`,
        );
        if (h.phase !== 'dodge') break;
        fromEcho.step(input({ x: rx, z: rz }));
      }
      assert.ok(len(h, knee) > 1.35, `roll #${r + 1} approached mid-chasm knee illegally`);
    }
    assert.equal(fromEcho.journey.flags.includes(LATCH), false);
  } finally {
    fromEcho.dispose();
  }

  // 2) From corridor side (intersection & resonance) attempting to sprint & roll across closed chasm into echo-wing / secret room
  const fromCorridor = mount(closedDiary);
  try {
    const hp = fromCorridor.state.hero.hp,
      epoch = fromCorridor.state.epoch,
      h = fromCorridor.state.hero;

    // Walk around via legal vestibule corridor to intersection (vestibule--middle-forge)
    const toVestibule = realm.routes.find((r) => r.id === 'echo-wing--vestibule')!;
    for (const wp of toVestibule.points.slice(1)) route(fromCorridor, wp, 0.08);
    route(fromCorridor, intersection, 0.08);

    // Attempt full-speed sprint + 10 rolls from corridor side toward knee / echo-wing / secret room
    for (let i = 0; i < 100; i++) {
      const dx = knee.x - h.x,
        dz = knee.z - h.z,
        d = Math.hypot(dx, dz);
      fromCorridor.step(input({ x: dx / d, z: dz / d, run: true }));
      assertSafeOnLand(fromCorridor, hp, epoch);
      assert.ok(signedLand(realm, h) <= -HERO_R + 0.0041);
    }
    assert.ok(len(h, knee) > 2.2, `corridor sprint leaked toward closed chasm: ${len(h, knee)}`);

    const angles = [0, 20, -20, 35, -35, 0, 25, -25, 12, -12];
    for (let r = 0; r < 10; r++) {
      while (h.stamina < 32) fromCorridor.step(input());
      const ang = (angles[r] * Math.PI) / 180,
        ca = Math.cos(ang),
        sa = Math.sin(ang);
      const tx = apron.x - h.x,
        tz = apron.z - h.z,
        td = Math.hypot(tx, tz) || 1;
      const ux = tx / td,
        uz = tz / td;
      const rx = ux * ca - uz * sa,
        rz = ux * sa + uz * ca;
      fromCorridor.step(
        input({ x: rx, z: rz, heldDodge: true, edges: new Set(['dodge']) }),
      );
      for (let k = 0; k < 35; k++) {
        assertSafeOnLand(fromCorridor, hp, epoch);
        assert.ok(signedLand(realm, h) <= -HERO_R + 0.0041);
        assert.notEqual(fromCorridor.journey.room, '回音左翼');
        assert.notEqual(fromCorridor.journey.room, '暖白折纸假墙后密室');
        if (h.phase !== 'dodge') break;
        fromCorridor.step(input({ x: rx, z: rz }));
      }
    }
    assert.equal(fromCorridor.journey.flags.includes(LATCH), false);
  } finally {
    fromCorridor.dispose();
  }
});
