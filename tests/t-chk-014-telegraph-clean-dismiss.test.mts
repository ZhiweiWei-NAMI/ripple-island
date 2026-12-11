import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {RULE,type BellMeasure,type CombatCue,type Feedback,type GameState,type Pawn} from '../src/game/contract.ts';
import {evaluateTelegraphLifecycle,floorGauge} from '../src/fx/telegraph-lifecycle.ts';
import {bellPaper} from '../src/fx/bell-paper.ts';
import {rollerPaper} from '../src/fx/roll-paper.ts';
import {lanternSlamCue} from '../src/fx/lantern-gust-ink.ts';
import {button,input} from './route-tools.ts';

await readyPhysics();

const windFixture = JSON.parse(
  readFileSync(new URL('./fixtures/wind-fan-boundary-matrix.json', import.meta.url), 'utf8'),
);

function makePawn(overrides: Partial<Pawn> = {}): Pawn {
  return {
    id: 'moss-warden',
    x: 0,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: 0,
    attackYaw: 0,
    grounded: true,
    hp: 100,
    maxHp: 100,
    stamina: 100,
    maxStamina: 100,
    phase: 'windup',
    phaseT: 10,
    phaseDuration: 40,
    progress: 0.25,
    actionId: 10,
    variant: 0,
    hitFlash: 0,
    poise: 100,
    maxPoise: 100,
    ...overrides,
  } as Pawn;
}

function makeCue(overrides: Partial<CombatCue> = {}): CombatCue {
  return {
    kind: 'sweep',
    origin: {x: 0, z: 0},
    target: {x: 0, z: 2},
    yaw: 0,
    radius: 2.6,
    halfAngle: 0.9,
    distance: 2.6,
    progress: 0.5,
    activeFirst: RULE.sweepFirst,
    activeLast: RULE.sweepLast,
    sweepDirection: 1,
    ...overrides,
  };
}

function makeState(overrides: Partial<GameState> = {}): GameState {
  return {
    playing: true,
    paused: false,
    mode: 'arena',
    tick: 100,
    epoch: 1,
    hero: makePawn({id: 'hero', phase: 'idle', phaseT: 0, phaseDuration: 1, actionId: 1}),
    boss: makePawn({id: 'moss-warden', phase: 'windup', phaseT: 10, phaseDuration: 40, actionId: 10}),
    bossMove: 'sweep',
    cue: makeCue(),
    adds: [],
    addCues: [],
    bell: null,
    events: [] as Feedback[],
    journey: {
      island: 'morning-moss',
      region: 'arena',
      travel: 'foot',
      encounter: 'boss',
      skills: [],
      projectiles: [],
      ember: 0,
      gliding: false,
    },
    ...overrides,
  } as unknown as GameState;
}

function stepFloorGauge(
  gauge: ReturnType<typeof floorGauge>,
  s: GameState,
  foe: Pawn | null | undefined,
  cue: CombatCue | null | undefined,
  calm = false,
) {
  const life = evaluateTelegraphLifecycle(s, foe, cue);
  if (!life.visible || !foe || !cue) {
    gauge.clear();
    return life;
  }
  const {first, last, hot, arrived} = life;
  const tt = foe.phaseT;
  const yd = cue.sweepDirection;
  const ray =
    hot && cue.kind === 'sweep' && yd !== undefined && last > first
      ? yd * (2 * Math.max(0, Math.min(1, (tt - first) / (last - first))) - 1) * cue.halfAngle
      : 20;
  const launchOnly = foe === s.adds?.[0] && cue.kind === 'sweep' && foe.look !== 'scissor-crab';
  gauge.draw(cue, hot, ray, launchOnly, foe, first, calm, arrived, lanternSlamCue(s, foe, cue));
  return life;
}

function assertFloorGaugeCleanlyZeroed(
  mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>,
  label: string,
): void {
  const u = mesh.material.uniforms;
  assert.equal(mesh.visible, false, `${label}: mesh.visible must be false`);
  assert.equal(u.uCharge.value.x, 0, `${label}: uCharge.x must be 0`);
  assert.equal(u.uCharge.value.y, 0, `${label}: uCharge.y (fill alpha) must be 0`);
  assert.equal(u.uCharge.value.z, 0, `${label}: uCharge.z (outer pulse rim) must be 0`);
  assert.equal(u.uCharge.value.w, 0, `${label}: uCharge.w (pigment) must be 0`);
  assert.equal(u.uActive.value, 0, `${label}: uActive must be 0`);
  assert.equal(u.uArrived.value, 0, `${label}: uArrived must be 0`);
  assert.equal(u.uGuide.value, 0, `${label}: uGuide must be 0`);
  assert.equal(u.uProgress.value, 0, `${label}: uProgress must be 0`);
  assert.equal(u.uLaunch.value, 0, `${label}: uLaunch must be 0`);
  assert.equal(u.uLanternSwirl.value.x, 0, `${label}: uLanternSwirl.x must be 0`);
  assert.equal(u.uLanternSwirl.value.y, 0, `${label}: uLanternSwirl.y must be 0`);
}

test('T-CHK-014 positive: sweep telegraph dismisses cleanly right after strike release (<= 1 frame) with zero semi-transparent ghost', () => {
  const gauge = floorGauge();
  const s = makeState();

  try {
    // 1. Windup frames: visible with non-zero charge fill
    s.tick = 100;
    s.boss!.phase = 'windup';
    s.boss!.phaseT = 36;
    s.boss!.phaseDuration = 40;
    s.boss!.actionId = 10;
    stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(gauge.mesh.visible, true);
    assert.ok(gauge.mesh.material.uniforms.uCharge.value.y > 0.4, 'windup fill opacity should be visible');

    // 2. Active pre-release frames (tt < sweepFirst): still warning cleanly
    s.boss!.phase = 'active';
    s.boss!.actionId = 11;
    for (let tt = 0; tt < RULE.sweepFirst; tt++) {
      s.tick++;
      s.boss!.phaseT = tt;
      stepFloorGauge(gauge, s, s.boss, s.cue);
      assert.equal(gauge.mesh.visible, true, `pre-release frame tt=${tt} remains visible`);
      assert.equal(gauge.mesh.material.uniforms.uActive.value, 0);
    }

    // 3. Exact strike release frame (tt === sweepFirst): at most 1 arrival frame
    s.tick++;
    s.boss!.phaseT = RULE.sweepFirst;
    const atRelease = stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(atRelease.visible, true);
    assert.equal(atRelease.arrived, true);
    assert.equal(gauge.mesh.visible, true);
    assert.equal(gauge.mesh.material.uniforms.uArrived.value, 1);

    // 4. Immediately after release (tt === sweepFirst + 1 .. sweepLast) and recover:
    //    MUST be visible = false and all opacity uniforms strictly 0 (zero lingering ghost!)
    for (let tt = RULE.sweepFirst + 1; tt <= RULE.sweepLast + 2; tt++) {
      s.tick++;
      s.boss!.phaseT = tt;
      const after = stepFloorGauge(gauge, s, s.boss, s.cue);
      assert.equal(after.visible, false);
      assert.equal(after.reason, 'strike-released');
      assertFloorGaugeCleanlyZeroed(gauge.mesh, `post-release sweep tt=${tt}`);
    }
  } finally {
    gauge.dispose();
  }
});

test('T-CHK-014 positive: slam telegraph dismisses cleanly on the tick after impact (and caps missed-impact ghosts)', () => {
  const gauge = floorGauge();
  const slamTarget = {x: 1.5, z: 2.0};
  const s = makeState({
    bossMove: 'slam',
    cue: makeCue({
      kind: 'slam',
      target: slamTarget,
      radius: RULE.slamRadius,
      activeFirst: RULE.slamImpact,
      activeLast: RULE.slamImpact,
    }),
  });

  try {
    // Windup
    s.tick = 200;
    s.boss!.phase = 'windup';
    s.boss!.phaseT = 30;
    s.boss!.phaseDuration = 40;
    s.boss!.actionId = 20;
    stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(gauge.mesh.visible, true);

    // Airborne active before impact
    s.tick = 210;
    s.boss!.phase = 'active';
    s.boss!.actionId = 21;
    s.boss!.phaseT = RULE.slamImpact - 1;
    s.boss!.grounded = false;
    s.boss!.y = 0.8;
    stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(gauge.mesh.visible, true);

    // Exact slam impact tick: 1 arrival frame
    s.tick = 211;
    s.boss!.phaseT = RULE.slamImpact;
    s.boss!.grounded = true;
    s.boss!.y = 0;
    s.events.push({
      id: 1,
      tick: 211,
      epoch: s.epoch,
      kind: 'slam',
      source: 'boss',
      target: 'world',
      x: slamTarget.x,
      y: 0,
      z: slamTarget.z,
      nx: 0,
      nz: 1,
      variant: 0,
    });
    stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(gauge.mesh.visible, true);
    assert.equal(gauge.mesh.material.uniforms.uArrived.value, 1);

    // Next tick after impact: immediately dismissed with zero uniforms
    s.tick = 212;
    s.boss!.phaseT = RULE.slamImpact + 1;
    const afterImpact = stepFloorGauge(gauge, s, s.boss, s.cue);
    assert.equal(afterImpact.visible, false);
    assert.equal(afterImpact.reason, 'strike-released');
    assertFloorGaugeCleanlyZeroed(gauge.mesh, 'post-slam-impact');

    // Edge case: even if slam event never fired (e.g. airborne cancel), hard cap tt > last + 1 dismisses
    const uncappedLife = evaluateTelegraphLifecycle(
      {...s, events: []},
      {...s.boss!, grounded: false, y: 0.5, phase: 'active', phaseT: RULE.slamImpact + 2},
      s.cue,
    );
    assert.equal(uncappedLife.visible, false);
    assert.equal(uncappedLife.reason, 'strike-released');
  } finally {
    gauge.dispose();
  }
});

test('T-CHK-014 positive: abnormal interrupts (stun/break/kill/phase-switch/bell-wave/roller-clear/scene-switch) immediately zero & hide all telegraph meshes', () => {
  const primary = floorGauge();
  const secondary = floorGauge();
  const bronze = bellPaper(primary.mesh);
  const roller = rollerPaper(primary.mesh);
  const s = makeState({
    adds: [makePawn({id: 'scissor-crab', look: 'scissor-crab', phase: 'windup', phaseT: 15, phaseDuration: 36, actionId: 5})],
    addCues: [makeCue({radius: 1.8})],
  });

  try {
    // Seed active windup on primary & secondary
    stepFloorGauge(primary, s, s.boss, s.cue);
    stepFloorGauge(secondary, s, s.adds![0], s.addCues![0]);
    assert.equal(primary.mesh.visible, true);
    assert.equal(secondary.mesh.visible, true);

    // 1. Mid-windup stun / guard-break interrupt (phase -> 'hurt' / 'recover')
    s.tick++;
    s.boss!.phase = 'hurt';
    s.adds![0].phase = 'recover';
    stepFloorGauge(primary, s, s.boss, s.cue);
    stepFloorGauge(secondary, s, s.adds![0], s.addCues![0]);
    assertFloorGaugeCleanlyZeroed(primary.mesh, 'boss interrupted (hurt)');
    assertFloorGaugeCleanlyZeroed(secondary.mesh, 'add interrupted (recover)');

    // 2. Re-arm windup, then kill mid-windup (hp = 0)
    s.tick++;
    s.boss!.phase = 'windup';
    s.boss!.actionId = 12;
    s.boss!.phaseT = 20;
    stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(primary.mesh.visible, true);

    s.tick++;
    s.boss!.hp = 0;
    const deadLife = stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(deadLife.reason, 'foe-dead');
    assertFloorGaugeCleanlyZeroed(primary.mesh, 'boss killed mid-windup (hp=0)');

    // 3. Great Bell windup -> wave release (age >= 1) immediately zeroes bellPaper uniforms
    const bellWindup = {
      phase: 'windup',
      age: 20,
      duration: 55,
      strikeId: 30,
      origin: {x: 0, z: 0},
      quietYaw: 0,
      quietHalf: 0.9,
      radius: 0,
      halfWidth: 0.13,
      sonic: [],
    } as unknown as BellMeasure;
    bronze.draw(bellWindup, false, false);
    assert.equal(bronze.mesh.visible, true);
    assert.ok(bronze.mesh.material.uniforms.uCharge.value.y > 0);

    // Dismiss on wave age >= 1 (matching FieldFX line 311)
    bronze.draw(null, false, false);
    assert.equal(bronze.mesh.visible, false, 'bell forecast dismisses on wave age >= 1');
    assert.equal(bronze.mesh.material.uniforms.uCharge.value.y, 0);
    assert.equal(bronze.mesh.material.uniforms.uWave.value, 0);
    assert.equal(bronze.mesh.material.uniforms.uArrived.value, 0);
    assert.equal(bronze.mesh.material.uniforms.uGuide.value, 0);
    assert.equal(bronze.mesh.material.uniforms.uAge.value, 0);

    // 4. Moss roller windup -> clear() zeroes rollerPaper uniforms
    roller.draw(
      {
        from: {x: -2, z: 0},
        to: {x: 2, z: 0},
        actor: {x: -2, z: 0},
        halfWidth: 0.65,
        near: null,
      },
      false,
      0,
      0.75,
    );
    assert.equal(roller.mesh.visible, true);
    assert.ok(roller.mesh.material.uniforms.uApproach.value > 0);

    roller.clear();
    assert.equal(roller.mesh.visible, false);
    assert.equal(roller.mesh.material.uniforms.uApproach.value, 0);
    assert.equal(roller.mesh.material.uniforms.uHot.value, 0);
    assert.equal(roller.mesh.material.uniforms.uSolid.value, 0);

    // 5. Scene/island switch (mode -> explore, region -> land, or playing -> false)
    s.boss!.hp = 100;
    s.boss!.phase = 'windup';
    s.boss!.actionId = 50;
    stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(primary.mesh.visible, true);

    s.mode = 'explore';
    const exploreLife = stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(exploreLife.reason, 'inactive-mode');
    assertFloorGaugeCleanlyZeroed(primary.mesh, 'mode=explore');

    s.mode = 'arena';
    stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(primary.mesh.visible, true);
    s.playing = false;
    const stopLife = stepFloorGauge(primary, s, s.boss, s.cue);
    assert.equal(stopLife.reason, 'inactive-mode');
    assertFloorGaugeCleanlyZeroed(primary.mesh, 'playing=false');

    // Verify FieldFX.tsx wires epoch change, !s.playing, and dispose() to clear all 4 ground gauges
    const fieldFxSrc = readFileSync(new URL('../src/fx/FieldFX.tsx', import.meta.url), 'utf8');
    assert.ok(
      fieldFxSrc.includes('floor.clear();otherFloor.clear();bronze.clear();roller.clear()'),
      'FieldFX.tsx must clear all 4 ground telegraph gauges on epoch change, !playing, and dispose',
    );
  } finally {
    roller.dispose();
    bronze.dispose();
    secondary.dispose();
    primary.dispose();
  }
});

test('T-CHK-014 negative guard: consecutive multi-windup cycles on the same enemy reuse cleanly without lockup or stacked ghost meshes', () => {
  const group = new T.Group();
  const gauge = floorGauge();
  group.add(gauge.mesh);
  const s = makeState();

  try {
    for (let cycle = 0; cycle < 3; cycle++) {
      const windAction = 100 + cycle * 4;
      const activeAction = windAction + 1;

      // Start of new windup: progress restarts cleanly near 0 (not stuck at 1 from prior cycle)
      s.tick++;
      s.boss!.phase = 'windup';
      s.boss!.actionId = windAction;
      s.boss!.phaseDuration = 40;
      s.boss!.phaseT = 2;
      s.cue = makeCue({progress: 0.05});
      stepFloorGauge(gauge, s, s.boss, s.cue);

      assert.equal(gauge.mesh.visible, true, `cycle ${cycle}: windup must re-display cleanly`);
      assert.ok(
        gauge.mesh.material.uniforms.uCharge.value.x < 0.15,
        `cycle ${cycle}: uCharge.x should restart fresh near 0, got ${gauge.mesh.material.uniforms.uCharge.value.x}`,
      );

      // Strike release frame
      s.tick++;
      s.boss!.phase = 'active';
      s.boss!.actionId = activeAction;
      s.boss!.phaseT = RULE.sweepFirst;
      stepFloorGauge(gauge, s, s.boss, s.cue);
      assert.equal(gauge.mesh.visible, true);

      // Post-release frame: immediately dismissed
      s.tick++;
      s.boss!.phaseT = RULE.sweepFirst + 1;
      stepFloorGauge(gauge, s, s.boss, s.cue);
      assertFloorGaugeCleanlyZeroed(gauge.mesh, `cycle ${cycle} post-release`);

      // Recover frame: remains cleanly hidden
      s.tick++;
      s.boss!.phase = 'recover';
      s.boss!.actionId = activeAction + 1;
      s.boss!.phaseT = 0;
      stepFloorGauge(gauge, s, s.boss, s.cue);
      assertFloorGaugeCleanlyZeroed(gauge.mesh, `cycle ${cycle} recover`);
    }

    // Single pooled mesh only, zero duplicate/stacked meshes
    assert.equal(group.children.length, 1, 'pooled telegraph mesh count must remain 1');
  } finally {
    gauge.dispose();
  }
});

test('T-CHK-014 live CampaignGame integration: real Wind Lantern boss slam & sweep dismiss cleanly without lingering ghost', () => {
  const game = new CampaignGame('low');
  const gauge = floorGauge();

  try {
    assert.ok(game.load(windFixture.book));
    game.start();
    assert.equal(game.state.context?.id, 'boss');
    button(game, 'interact');
    const boss = game.state.boss!;
    assert.equal(boss.id, 'sea-lantern');

    let sawSlamWindup = false;
    let sawSlamImpactArrival = false;
    let sawSlamPostImpactDismiss = false;
    let sawSweepWindup = false;
    let sawSweepPostReleaseDismiss = false;
    let lingerFrames = 0;

    for (let i = 1; i <= 260; i++) {
      game.step(input({x: i <= 111 ? 1 : 0, z: 0}));
      const s = game.state;
      const b = s.boss;
      const c = s.cue;
      const life = stepFloorGauge(gauge, s, b, c);

      if (b && c && !c.lane) {
        if (c.kind === 'slam') {
          if (b.phase === 'windup') {
            assert.equal(gauge.mesh.visible, true);
            sawSlamWindup = true;
          } else if (b.phase === 'active' && life.arrived) {
            sawSlamImpactArrival = true;
          } else if (sawSlamImpactArrival && b.phase === 'active') {
            if (gauge.mesh.visible) lingerFrames++;
            assertFloorGaugeCleanlyZeroed(gauge.mesh, `live slam post-impact step=${i}`);
            sawSlamPostImpactDismiss = true;
          }
        } else if (c.kind === 'sweep') {
          if (b.phase === 'windup') {
            assert.equal(gauge.mesh.visible, true);
            sawSweepWindup = true;
          } else if (b.phase === 'active' && b.phaseT > (c.activeFirst ?? RULE.sweepFirst)) {
            if (gauge.mesh.visible) lingerFrames++;
            assertFloorGaugeCleanlyZeroed(gauge.mesh, `live sweep post-release step=${i}`);
            sawSweepPostReleaseDismiss = true;
          }
        }
      } else if ((sawSlamWindup || sawSweepWindup) && (!b || b.phase === 'recover' || b.phase === 'idle')) {
        assertFloorGaugeCleanlyZeroed(gauge.mesh, `live recover/idle step=${i}`);
      }
    }

    assert.equal(lingerFrames, 0, 'zero lingering ghost frames after strike release in live boss fight');
    assert.ok(sawSlamWindup && sawSlamImpactArrival && sawSlamPostImpactDismiss, 'expected live slam windup -> impact -> clean dismiss');
    assert.ok(sawSweepWindup && sawSweepPostReleaseDismiss, 'expected live sweep windup -> release -> clean dismiss');
  } finally {
    gauge.dispose();
    game.dispose();
  }
});
