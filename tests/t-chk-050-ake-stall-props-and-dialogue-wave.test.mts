import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {
  Box3,
  Euler,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshStandardMaterial,
  Scene,
  Vector3,
  type Object3D,
} from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {WORLD} from '../src/game/contract.ts';
import {
  AKE_GREET_REACH,
  KEEPER_MAX_DISTANCE,
  closeKeeperSpeech,
  keeperSpeech,
  keeperStand,
} from '../src/game/npc-dialogue.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {groundHeight, siteOf, walkable} from '../src/islands/world.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {AKE_DEFAULT_YAW, StallKeepers} from '../src/actors/stallKeepers.ts';
import {createAkeHermitRig} from '../src/islands/morning-moss/actors/ake-hermit/AkeHermitRig.ts';
import {
  AKE_STALL_PROPS,
  COAST_AKE_STALL_SITE,
  akeStallPaper,
} from '../src/scene/akeStallPaper.ts';
import {isoline, lineDist, sdf} from '../src/scene/paperGeometry.ts';
import {button, input, route} from './route-tools.ts';

await readyPhysics();

const DEG = Math.PI / 180;
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const span = (xs: readonly number[]) => Math.max(...xs) - Math.min(...xs);
const avg = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const eulerOf = (o: Object3D) => new Euler().setFromQuaternion(o.quaternion, 'YXZ');
const worldPos = (o: Object3D) => o.getWorldPosition(new Vector3());

function maxPairwiseDistance(pts: readonly Vector3[]): number {
  let best = 0;
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = pts[i].distanceTo(pts[j]);
      if (d > best) best = d;
    }
  }
  return best;
}

function mountAkeHarness() {
  const g = new CampaignGame('high');
  g.start();
  const s = g.state;
  const scene = new Scene();
  const hero = makeCourier();
  const heroPose = new CourierPose(hero);
  const palm =
    hero.world.getObjectByName('moss.hero.palm.L') ??
    hero.world.getObjectByName('moss.hero.travel.helm.L');
  assert.ok(palm, 'hero palm socket must exist');
  const keepers = new StallKeepers(palm);
  const trade = siteOf('morning-moss', 'trade')!;
  const mat = new MeshStandardMaterial({vertexColors: true});
  const emit = new MeshBasicMaterial({vertexColors: true});
  const stall = akeStallPaper(trade, mat, emit, {shadow: true});
  scene.add(hero.world, keepers.group, stall.root);

  const draw = () => {
    heroPose.update(s);
    hero.world.updateMatrixWorld(true);
    keepers.update(s);
    stall.present(s, false);
    stall.root.updateMatrixWorld(true);
  };
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      g.step(input());
      draw();
    }
  };
  const moveTo = (target: {x: number; z: number}, eps = 0.04) => {
    route(g, target, eps);
    step(4);
  };
  const interact = () => {
    button(g, 'interact');
    draw();
  };
  const node = (name: string, root: Object3D = keepers.group) => {
    const found = root.getObjectByName(name);
    assert.ok(found, `expected 3D node ${name}`);
    return found;
  };

  step(6);

  return {
    g,
    s,
    scene,
    keepers,
    stall,
    trade,
    stand: keeperStand('morning-moss', trade),
    draw,
    step,
    moveTo,
    interact,
    node,
    sampleAnimationWindow(frames: number) {
      const upperR = node('moss.trader.ake.upper_claw.R');
      const foreR = node('moss.trader.ake.fore_claw.R');
      const clawR = node('moss.trader.ake.claw.R');
      const fingerR = node('moss.trader.ake.finger.R');
      const tipR = node('moss.trader.ake.mount.claw.R');
      const head = node('moss.trader.ake.head.PEEK');
      const soles = [
        'moss.trader.ake.anchor.sole.1.L',
        'moss.trader.ake.anchor.sole.2.L',
        'moss.trader.ake.anchor.sole.3.L',
        'moss.trader.ake.anchor.sole.1.R',
        'moss.trader.ake.anchor.sole.2.R',
        'moss.trader.ake.anchor.sole.3.R',
      ].map(n => node(n));

      const upperPitch: number[] = [];
      const upperRoll: number[] = [];
      const foreYaw: number[] = [];
      const forePitch: number[] = [];
      const clawYaw: number[] = [];
      const clawRoll: number[] = [];
      const fingerYaw: number[] = [];
      const headPitch: number[] = [];
      const tipPositions: Vector3[] = [];
      const tipY: number[] = [];
      const soleYByFoot: number[][] = soles.map(() => []);

      for (let i = 0; i < frames; i++) {
        step(1);
        const eu = eulerOf(upperR);
        const ef = eulerOf(foreR);
        const ec = eulerOf(clawR);
        const ep = eulerOf(fingerR);
        const eh = eulerOf(head);
        const tp = worldPos(tipR);

        upperPitch.push(eu.x);
        upperRoll.push(eu.z);
        forePitch.push(ef.x);
        foreYaw.push(ef.y);
        clawYaw.push(ec.y);
        clawRoll.push(ec.z);
        fingerYaw.push(ep.y);
        headPitch.push(eh.x);
        tipPositions.push(tp);
        tipY.push(tp);
        soles.forEach((sole, idx) => soleYByFoot[idx].push(worldPos(sole).y));
      }

      const actorRoot = node('moss.trader.ake');
      return {
        yaw: actorRoot.rotation.y,
        motion: actorRoot.userData.motion as Record<string, unknown>,
        meanUpperPitch: avg(upperPitch),
        upperPitchSpan: span(upperPitch),
        upperRollSpan: span(upperRoll),
        forePitchSpan: span(forePitch),
        foreYawSpan: span(foreYaw),
        clawYawSpan: span(clawYaw),
        clawRollSpan: span(clawRoll),
        fingerYawSpan: span(fingerYaw),
        headPitchSpan: span(headPitch),
        meanTipY: avg(tipPositions.map(p => p.y)),
        maxTipY: Math.max(...tipPositions.map(p => p.y)),
        tipYSpan: span(tipPositions.map(p => p.y)),
        tipSwing3D: maxPairwiseDistance(tipPositions),
        maxSoleDrift: Math.max(...soleYByFoot.map(ys => span(ys))),
      };
    },
    dispose() {
      stall.dispose();
      mat.dispose();
      emit.dispose();
      keepers.dispose();
      hero.dispose();
      g.dispose();
    },
  };
}

test('T-CHK-050 Positive 1: Ake stall 3D props are complete, finite, grounded in single-island & campaign modes (high/low tiers), and leave >= 1.2m walkable interaction clearance', () => {
  // Verify scene integration wiring in both CampaignScene.tsx and MossScene.tsx.
  const campaignSceneSrc = readFileSync(new URL('../src/scene/CampaignScene.tsx', import.meta.url), 'utf8');
  const mossSceneSrc = readFileSync(new URL('../src/scene/MossScene.tsx', import.meta.url), 'utf8');
  assert.match(campaignSceneSrc, /s\.kind==='trade'&&id==='morning-moss'.*<AkeStallProps\b/);
  assert.match(mossSceneSrc, /<CampaignScene\b/);
  assert.match(mossSceneSrc, /<AkeStallProps\b.*includeCanopy/);

  const trade = siteOf('morning-moss', 'trade')!;
  const stand = keeperStand('morning-moss', trade);
  const campaignGroundY = groundHeight('morning-moss', trade);
  assert.equal(campaignGroundY, 0);

  // Verify standalone single-island CoastPrototype ('approach') anchor lies well inside the flat y = 0 stone shelf.
  const A = WORLD.approach;
  const coastFloor = isoline(
    (x, z) => Math.min(lineDist(A.path, x, z) - A.pathRadius - 0.15, lineDist(A.spur, x, z) - A.spurRadius - 0.10),
    -10,
    9,
    -4.5,
    4,
    0.18,
  );
  for (const [dx, dz] of [
    [-0.85, -0.95],
    [0.35, -0.95],
    [-0.85, -0.18],
    [0.35, -0.18],
  ] as const) {
    assert.ok(
      sdf(coastFloor, COAST_AKE_STALL_SITE.x + dx, COAST_AKE_STALL_SITE.z + dz) < -0.5,
      'single-island stall footprint must sit well inside flat y=0 approach shelf',
    );
  }

  // Test both campaign mode and standalone single-island mode across high and low quality tiers.
  for (const mode of ['campaign', 'single-island'] as const) {
    for (const tier of ['high', 'low'] as const) {
      const baseMat =
        tier === 'high'
          ? new MeshStandardMaterial({vertexColors: true})
          : new MeshLambertMaterial({vertexColors: true});
      const emitMat = new MeshBasicMaterial({vertexColors: true});
      const site = mode === 'campaign' ? trade : COAST_AKE_STALL_SITE;
      const includeCanopy = mode === 'single-island';
      const stall = akeStallPaper(site, baseMat, emitMat, {
        shadow: tier === 'high',
        includeCanopy,
        standaloneGroundY: mode === 'single-island' ? 0 : undefined,
      });

      try {
        assert.equal(stall.root.name, AKE_STALL_PROPS.root);
        assert.equal(stall.root.visible, true);

        const requiredMeshNames = [
          AKE_STALL_PROPS.mat,
          AKE_STALL_PROPS.table,
          AKE_STALL_PROPS.shells,
          AKE_STALL_PROPS.signPost,
          AKE_STALL_PROPS.signBoard,
          AKE_STALL_PROPS.lanternGlow,
          AKE_STALL_PROPS.wares,
          ...(includeCanopy ? [AKE_STALL_PROPS.canopy] : []),
        ];

        for (const name of requiredMeshNames) {
          const obj = stall.root.getObjectByName(name);
          assert.ok(obj && 'isMesh' in obj, `missing named prop mesh ${name} (${mode}/${tier})`);
          assert.equal(obj.visible, true, `${name} must be visible`);
        }

        // Validate every mesh geometry has > 0 vertices, valid normals/colors, and zero NaN/Infinity values.
        for (const mesh of stall.meshes) {
          const pos = mesh.geometry.getAttribute('position');
          const norm = mesh.geometry.getAttribute('normal');
          const col = mesh.geometry.getAttribute('color');
          assert.ok(pos && pos.count >= 24, `${mesh.name} must have non-trivial 3D triangles`);
          assert.equal(norm.count, pos.count, `${mesh.name} normal count mismatch`);
          assert.equal(col.count, pos.count, `${mesh.name} color count mismatch`);
          for (const attr of [pos, norm, col]) {
            for (let i = 0; i < attr.array.length; i++) {
              assert.ok(Number.isFinite(attr.array[i]), `${mesh.name} contains non-finite attribute value`);
            }
          }
        }

        // Verify shadow tier behavior.
        assert.equal(stall.tableMesh.castShadow, tier === 'high');
        assert.equal(stall.shellsMesh.castShadow, tier === 'high');
        assert.equal(stall.waresMesh.castShadow, tier === 'high');

        // Grounding check: all ground-resting props must sit flush on groundY = 0 (no floating, no underground clipping).
        const groundY = mode === 'campaign' ? campaignGroundY : 0;
        for (const grounded of stall.groundedMeshes) {
          const box = new Box3().setFromObject(grounded);
          assert.ok(
            Math.abs(box.min.y - groundY) < 1e-5,
            `${grounded.name} bottom (${box.min.y}) must sit flush on groundY (${groundY})`,
          );
          assert.ok(box.max.y > groundY + 0.015, `${grounded.name} must have positive 3D height`);
        }

        // Suspended signboard & lantern core hang cleanly above ground and respond to breeze/calm.
        const signBox = new Box3().setFromObject(stall.signBoardMesh);
        const glowBox = new Box3().setFromObject(stall.lanternGlowMesh);
        assert.ok(signBox.min.y > groundY + 0.70, 'hanging signboard must not clip ground or table');
        assert.ok(glowBox.min.y > groundY + 0.80, 'lantern glow must sit inside raised lantern frame');

        stall.present({elapsed: 0.95}, false);
        assert.ok(Math.abs(stall.signPivot.rotation.z) > 0.01, 'signboard gently sways in breeze');
        stall.present({elapsed: 0.95}, true);
        assert.equal(stall.signPivot.rotation.z, 0, 'reduced-motion calm mode zeroes signboard sway');

        if (mode === 'campaign') {
          // Ensure stall prop footprint never intrudes into Ake's >= 1.2m open plaza greeting arc.
          const totalBox = new Box3().setFromObject(stall.root);
          assert.ok(totalBox.max.x < stand.x - 0.50, 'stall props stay neatly on stall side west of Ake');
        }
      } finally {
        stall.dispose();
        baseMat.dispose();
        emitMat.dispose();
      }
    }
  }

  // Verify >= 1.2m unobstructed walkable interaction clearance around Ake across front & side plaza approaches.
  assert.ok(AKE_GREET_REACH >= 1.2, 'Ake interaction clearance contract must be >= 1.2m');
  const openPlazaAzimuths = [
    {label: 'SW (-45°)', angle: -Math.PI * 0.25, radius: 1.2},
    {label: 'S (0°)', angle: 0, radius: 1.2},
    {label: 'SE (+45°)', angle: Math.PI * 0.25, radius: 1.2},
    {label: 'E (+90°)', angle: Math.PI * 0.5, radius: 1.2},
    {label: 'NE (+135°)', angle: Math.PI * 0.75, radius: 1.2},
  ] as const;

  for (const {label, angle, radius} of openPlazaAzimuths) {
    const pt = {
      x: stand.x + Math.sin(angle) * radius,
      z: stand.z + Math.cos(angle) * radius,
    };
    assert.equal(
      walkable('morning-moss', pt, WORLD.metrics.heroRadius, []),
      true,
      `1.2m interaction ring around Ake must be walkable at ${label}`,
    );

    const g = new CampaignGame('low');
    g.start();
    try {
      route(g, pt, 0.04);
      for (let i = 0; i < 4; i++) g.step(input());
      assert.equal(g.state.context?.id, 'trade', `must offer Ake trade dialogue at 1.2m ${label}`);
      button(g, 'interact');
      assert.equal(keeperSpeech(g.state)?.name, '阿壳', `must open Ake dialogue from 1.2m ${label}`);
    } finally {
      g.dispose();
    }
  }
});

test('T-CHK-050 Positive 2: Ake smoothly turns to face the hero (< 0.18 rad / < 10°, dot > 0.98) from S, SE, E, W, NE, and SW during dialogue', () => {
  const h = mountAkeHarness();
  try {
    const directions = [
      {name: '正南 (S)', dx: 0, dz: 1.05},
      {name: '东南 (SE)', dx: 0.82, dz: 0.82},
      {name: '正东 (E)', dx: 1.08, dz: 0},
      {name: '东北 (NE)', dx: 0.80, dz: -0.80},
      {name: '正西 (W)', dx: -0.34, dz: 0},
      {name: '西南摊前 (SW)', dx: -0.92, dz: 0.52},
    ] as const;

    const akeRoot = h.node('moss.trader.ake');

    for (const dir of directions) {
      const targetPos = {x: h.stand.x + dir.dx, z: h.stand.z + dir.dz};
      assert.ok(
        walkable('morning-moss', targetPos, WORLD.metrics.heroRadius, []),
        `${dir.name} test position must be walkable`,
      );
      h.moveTo(targetPos, 0.035);
      assert.equal(keeperSpeech(h.s), null);
      assert.equal(h.s.context?.id, 'trade', `context must be trade at ${dir.name}`);

      const yawBefore = akeRoot.rotation.y;
      h.interact();
      const speech = keeperSpeech(h.s);
      assert.ok(speech && speech.name === '阿壳', `speech must open at ${dir.name}`);

      // Verify smooth non-instantaneous turn on frame 1 when angular delta is large, then full convergence.
      const expectedYaw = Math.atan2(
        h.s.hero.x - akeRoot.position.x,
        h.s.hero.z - akeRoot.position.z,
      );
      const initialGap = Math.abs(wrapAngle(expectedYaw - yawBefore));
      h.step(1);
      if (initialGap > 0.5) {
        const afterOneFrameGap = Math.abs(wrapAngle(expectedYaw - akeRoot.rotation.y));
        assert.ok(
          afterOneFrameGap > 0.05 && afterOneFrameGap < initialGap,
          `turn at ${dir.name} must interpolate smoothly rather than snapping in 1 frame`,
        );
      }

      h.step(35);
      const convergedYaw = akeRoot.rotation.y;
      const angleError = Math.abs(wrapAngle(expectedYaw - convergedYaw));
      const dot =
        Math.sin(convergedYaw) * Math.sin(expectedYaw) +
        Math.cos(convergedYaw) * Math.cos(expectedYaw);

      assert.ok(
        angleError < 0.18 && angleError < 10 * DEG,
        `${dir.name}: Ake yaw error ${angleError.toFixed(4)} rad must be < 0.18 rad (< 10°)`,
      );
      assert.ok(
        dot > 0.98,
        `${dir.name}: Ake horizontal forward dot product ${dot.toFixed(4)} must be > 0.98`,
      );

      closeKeeperSpeech(h.s);
      // Wait past KEEPER_RECOVERY_TICKS and let yaw settle between azimuth tests.
      h.step(55);
      assert.ok(
        Math.abs(wrapAngle(akeRoot.rotation.y - AKE_DEFAULT_YAW)) < 0.03,
        `Ake must settle back to default yaw after ${dir.name} dialogue closes`,
      );
    }
  } finally {
    h.dispose();
  }
});

test('T-CHK-050 Positive 3: dialogue continuously drives clear waving bone rotations (>= 25°) and hand world-space arc across 90 frames', t => {
  const h = mountAkeHarness();
  try {
    // 1. Sample 90-frame calm idle baseline before opening dialogue.
    h.moveTo({x: h.stand.x + 0.72, z: h.stand.z + 0.78}, 0.035);
    assert.equal(keeperSpeech(h.s), null);
    const idleSample = h.sampleAnimationWindow(90);

    assert.equal(idleSample.motion.waving, false);
    assert.equal(idleSample.motion.greetMix, 0);
    assert.ok(idleSample.foreYawSpan < 0.05, `idle forearm yaw span (${idleSample.foreYawSpan}) must stay calm`);
    assert.ok(idleSample.tipSwing3D < 0.03, `idle claw tip 3D span (${idleSample.tipSwing3D}m) must stay small`);

    // 2. Trigger first dialogue (includes 0->1 swim-ring handoff!) and advance 18 frames into steady greeting wave,
    // then sample 90 consecutive frames (frames 19..108, well past the old 37-tick decay cutoff!).
    h.interact();
    assert.equal(keeperSpeech(h.s)?.name, '阿壳');
    h.step(18);
    const talkSampleFirst = h.sampleAnimationWindow(90);

    const shoulderRaiseRad = Math.abs(talkSampleFirst.meanUpperPitch - idleSample.meanUpperPitch);
    assert.ok(
      shoulderRaiseRad >= 25 * DEG,
      `waving shoulder pitch raise (${(shoulderRaiseRad / DEG).toFixed(1)}°) must be >= 25° above idle`,
    );
    assert.ok(
      talkSampleFirst.upperRollSpan >= 25 * DEG,
      `waving shoulder roll span (${(talkSampleFirst.upperRollSpan / DEG).toFixed(1)}°) must be >= 25°`,
    );
    assert.ok(
      talkSampleFirst.foreYawSpan >= 35 * DEG,
      `waving forearm lateral swing (${(talkSampleFirst.foreYawSpan / DEG).toFixed(1)}°) must be >= 35° (>> 25°)`,
    );
    assert.ok(
      talkSampleFirst.clawYawSpan >= 25 * DEG,
      `waving wrist/claw follow-through (${(talkSampleFirst.clawYawSpan / DEG).toFixed(1)}°) must be >= 25°`,
    );
    assert.ok(
      talkSampleFirst.meanTipY - idleSample.meanTipY >= 0.35,
      `waving hand mean height (${talkSampleFirst.meanTipY.toFixed(3)}m) must rise >= 0.35m above idle (${idleSample.meanTipY.toFixed(3)}m)`,
    );
    assert.ok(
      talkSampleFirst.tipSwing3D >= 0.24 && talkSampleFirst.tipSwing3D > idleSample.tipSwing3D * 10,
      `waving hand world-space 3D swing (${talkSampleFirst.tipSwing3D.toFixed(3)}m) must be >= 0.24m and >10x idle`,
    );
    assert.ok(
      talkSampleFirst.headPitchSpan > idleSample.headPitchSpan * 3,
      'waving dialogue includes gentle head nod accompaniment',
    );
    assert.ok(
      talkSampleFirst.maxSoleDrift < 0.003,
      `all 6 walking-leg soles must remain planted (< 3mm drift, got ${talkSampleFirst.maxSoleDrift.toFixed(5)}m)`,
    );
    assert.equal(talkSampleFirst.motion.waving, true);

    // 3. Also verify non-handoff revisit dialogue (missing-item / chat) keeps waving continuously across 90 frames.
    closeKeeperSpeech(h.s);
    h.step(55);
    h.interact();
    assert.equal(keeperSpeech(h.s)?.dialogueState, 'missing-item');
    h.step(18);
    const talkSampleRevisit = h.sampleAnimationWindow(90);
    assert.ok(talkSampleRevisit.foreYawSpan >= 35 * DEG);
    assert.ok(talkSampleRevisit.tipSwing3D >= 0.24);

    // 4. Verify standalone procedural AkeHermitRig also supports continuous 'wave' & updateDialogueGreeting.
    const hermit = createAkeHermitRig();
    try {
      const targetYaw = Math.PI * 0.5;
      const armRoll: number[] = [];
      const clawTips: Vector3[] = [];
      for (let i = 0; i < 90; i++) {
        hermit.updateDialogueGreeting({talking: true, targetYawRad: targetYaw, defaultYawRad: AKE_DEFAULT_YAW}, 1 / 60);
        if (i >= 18) {
          armRoll.push(hermit.bones.arm_r.rotation.z);
          clawTips.push(hermit.getSocketWorldPosition('clawTipR', new Vector3()));
        }
      }
      assert.ok(Math.abs(wrapAngle(hermit.getFacingYaw() - targetYaw)) < 0.05);
      assert.ok(span(armRoll) >= 25 * DEG, 'AkeHermitRig wave roll span must be >= 25°');
      assert.ok(maxPairwiseDistance(clawTips) >= 0.08, 'AkeHermitRig right claw tip must swing visibly');
      t.diagnostic(JSON.stringify({
        idleForeYawDeg: +(idleSample.foreYawSpan / DEG).toFixed(2),
        idleTipSwingM: +idleSample.tipSwing3D.toFixed(4),
        idleMeanTipYM: +idleSample.meanTipY.toFixed(4),
        waveShoulderRaiseDeg: +(shoulderRaiseRad / DEG).toFixed(2),
        waveShoulderRollSpanDeg: +(talkSampleFirst.upperRollSpan / DEG).toFixed(2),
        waveForeYawSpanDeg: +(talkSampleFirst.foreYawSpan / DEG).toFixed(2),
        waveWristYawSpanDeg: +(talkSampleFirst.clawYawSpan / DEG).toFixed(2),
        waveMeanTipYM: +talkSampleFirst.meanTipY.toFixed(4),
        waveTipSwing3DM: +talkSampleFirst.tipSwing3D.toFixed(4),
        maxSoleDriftM: +talkSampleFirst.maxSoleDrift.toFixed(6),
        hermitWaveRollDeg: +(span(armRoll) / DEG).toFixed(2),
        hermitTipSwingM: +maxPairwiseDistance(clawTips).toFixed(4),
      }));
    } finally {
      hermit.dispose();
    }
  } finally {
    h.dispose();
  }
});

test('T-CHK-050 Negative Guards: passing nearby without dialogue neither turns nor waves; closing dialogue or walking > KEEPER_MAX_DISTANCE away smoothly restores default yaw and idle baseline', () => {
  const h = mountAkeHarness();
  try {
    const akeRoot = h.node('moss.trader.ake');

    // Negative Guard 1: Standing far away and walking past close to Ake (East -> Southeast -> South) without opening dialogue.
    for (const waypoint of [
      {x: h.stand.x + 2.8, z: h.stand.z + 2.2},
      {x: h.stand.x + 1.05, z: h.stand.z},
      {x: h.stand.x + 0.78, z: h.stand.z + 0.78},
      {x: h.stand.x, z: h.stand.z + 0.95},
    ]) {
      h.moveTo(waypoint, 0.04);
      const passSample = h.sampleAnimationWindow(35);
      assert.equal(keeperSpeech(h.s), null);
      assert.ok(
        Math.abs(wrapAngle(passSample.yaw - AKE_DEFAULT_YAW)) < 1e-4,
        `without dialogue, Ake must hold default stall yaw (${AKE_DEFAULT_YAW}), got ${passSample.yaw}`,
      );
      assert.equal(passSample.motion.target, 'stall');
      assert.equal(passSample.motion.waving, false);
      assert.equal(passSample.motion.greetMix, 0);
      assert.ok(passSample.foreYawSpan < 0.05, 'no phantom waving while player merely passes by');
      assert.ok(passSample.tipSwing3D < 0.03, 'hand stays at calm idle breath without dialogue');
    }

    // Negative Guard 2: Behind-counter NW pocket remains blocked against through-counter interaction.
    h.moveTo({x: h.trade.x + 0.625, z: h.trade.z - 0.70}, 0.025);
    assert.notEqual(h.s.context?.id, 'trade');
    h.interact();
    assert.equal(keeperSpeech(h.s), null);

    // Negative Guard 3A: Open dialogue from due East (+90°), then close dialogue and verify smooth return to default yaw & idle wave baseline.
    h.moveTo({x: h.stand.x + 1.05, z: h.stand.z}, 0.035);
    h.interact();
    assert.equal(keeperSpeech(h.s)?.name, '阿壳');
    h.step(40);
    const activeYaw = akeRoot.rotation.y;
    assert.ok(Math.abs(wrapAngle(activeYaw - Math.PI * 0.5)) < 0.05, 'facing due East during dialogue');
    assert.ok((akeRoot.userData.motion as {greetMix: number}).greetMix > 0.95);

    closeKeeperSpeech(h.s);
    assert.equal(keeperSpeech(h.s), null);

    // Mid-decay check (frame 6): smooth interpolation, neither frozen at East nor snapped instantly to -0.25.
    h.step(6);
    const midYaw = akeRoot.rotation.y;
    const midMix = (akeRoot.userData.motion as {greetMix: number}).greetMix;
    assert.ok(
      Math.abs(wrapAngle(midYaw - AKE_DEFAULT_YAW)) > 0.25 &&
        Math.abs(wrapAngle(midYaw - activeYaw)) > 0.25,
      'post-dialogue yaw return must ease smoothly',
    );
    assert.ok(midMix > 0.15 && midMix < 0.85, 'post-dialogue wave mix must damp smoothly');

    // Converged check (after 75 total frames): back at default yaw and calm idle baseline.
    h.step(70);
    const settledAfterClose = h.sampleAnimationWindow(60);
    assert.ok(
      Math.abs(wrapAngle(settledAfterClose.yaw - AKE_DEFAULT_YAW)) < 0.01,
      `yaw must return to default ${AKE_DEFAULT_YAW}, got ${settledAfterClose.yaw}`,
    );
    assert.equal(settledAfterClose.motion.waving, false);
    assert.equal(settledAfterClose.motion.greetMix, 0);
    assert.ok(settledAfterClose.foreYawSpan < 0.05, 'forearm swing must return to calm idle baseline');
    assert.ok(settledAfterClose.tipSwing3D < 0.03, 'hand spatial swing must return to calm idle baseline');
    assert.ok(settledAfterClose.meanTipY < 0.45, 'right claw must lower back to calm idle rest height');

    // Negative Guard 3B: Open dialogue from Southeast, then walk > KEEPER_MAX_DISTANCE (3.5m+) away so bubble auto-closes,
    // and verify Ake smoothly returns to default stall yaw and idle posture.
    h.moveTo({x: h.stand.x + 0.78, z: h.stand.z + 0.78}, 0.035);
    h.interact();
    assert.ok(keeperSpeech(h.s));
    h.step(36);
    assert.ok(Math.abs(wrapAngle(akeRoot.rotation.y - Math.PI * 0.25)) < 0.08);

    // Walk south-west past 3.7m from Ake's stand (> KEEPER_MAX_DISTANCE, works for both 3.2m and 3.5m).
    h.moveTo({x: -3.45, z: 7.35}, 0.055);
    const distFromStand = Math.hypot(h.s.hero.x - h.stand.x, h.s.hero.z - h.stand.z);
    assert.ok(distFromStand > KEEPER_MAX_DISTANCE && distFromStand > 3.55, `expected >3.55m, got ${distFromStand}`);
    assert.equal(keeperSpeech(h.s), null, 'dialogue bubble must auto-close beyond KEEPER_MAX_DISTANCE');

    h.step(75);
    const settledAfterWalkAway = h.sampleAnimationWindow(60);
    assert.ok(Math.abs(wrapAngle(settledAfterWalkAway.yaw - AKE_DEFAULT_YAW)) < 0.01);
    assert.equal(settledAfterWalkAway.motion.waving, false);
    assert.equal(settledAfterWalkAway.motion.greetMix, 0);
    assert.ok(settledAfterWalkAway.foreYawSpan < 0.05);
    assert.ok(settledAfterWalkAway.tipSwing3D < 0.03);
  } finally {
    h.dispose();
  }
});
