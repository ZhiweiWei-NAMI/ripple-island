import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { makeCourier } from '../src/actors/courier.ts';
import { CourierPose } from '../src/actors/pose.ts';
import {
  HERO_UPRIGHT_WALK_BOUNDS,
  computeHeroUprightPosture,
} from '../src/actors/heroWalkPosture.ts';
import { input, goSite, button } from './route-tools.ts';

await readyPhysics();

const RAD_TO_DEG = 180 / Math.PI;
const MAX_PITCH_RAD = 0.14; // 8.02 deg upper bound from T-CHK-025

interface PostureSample {
  phase: string;
  speed: number;
  torsoPitchDeg: number;
  torsoPitchRad: number;
  headElevDeg: number;
  chestHeightM: number;
  headHeightM: number;
  armLXDeg: number;
  armRXDeg: number;
  elbowLXDeg: number;
  elbowRXDeg: number;
  chestYawDeg: number;
}

function measureHeroPosture(rig: ReturnType<typeof makeCourier>, s: CampaignGame['state']): PostureSample {
  const b = rig.b;
  rig.world.updateMatrixWorld(true);
  const yaw = rig.world.rotation.y;
  const fwd = new T.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const up = new T.Vector3(0, 1, 0);

  const chestQ = b.chest.getWorldQuaternion(new T.Quaternion());
  const chestUp = new T.Vector3(0, 1, 0).applyQuaternion(chestQ);
  const torsoPitchRad = Math.atan2(chestUp.dot(fwd), chestUp.dot(up));
  const torsoPitchDeg = torsoPitchRad * RAD_TO_DEG;

  const headQ = b.head.getWorldQuaternion(new T.Quaternion());
  const headFwd = new T.Vector3(0, 0, 1).applyQuaternion(headQ);
  const headElevDeg = Math.atan2(headFwd.y, Math.hypot(headFwd.x, headFwd.z)) * RAD_TO_DEG;

  return {
    phase: s.hero.phase,
    speed: s.hero.speed,
    torsoPitchDeg,
    torsoPitchRad,
    headElevDeg,
    chestHeightM: b.chest.getWorldPosition(new T.Vector3()).y - s.hero.y,
    headHeightM: b.head.getWorldPosition(new T.Vector3()).y - s.hero.y,
    armLXDeg: b.armL.rotation.x * RAD_TO_DEG,
    armRXDeg: b.armR.rotation.x * RAD_TO_DEG,
    elbowLXDeg: b.elbowL.rotation.x * RAD_TO_DEG,
    elbowRXDeg: b.elbowR.rotation.x * RAD_TO_DEG,
    chestYawDeg: b.chest.rotation.y * RAD_TO_DEG,
  };
}

test('T-CHK-025 pure posture calibration stays upright, lifted, and lively across speeds, phases, and turns', () => {
  const speeds = [0, 1.2, 2.6, 3.1, 3.8, 4.5, 5.0];
  let sawCounterTwist = false;
  let sawOpenArmSwing = false;
  let breathMin = Infinity;
  let breathMax = -Infinity;

  for (const speed of speeds) {
    for (let pi = 0; pi < 8; pi++) {
      const phase = pi / 8;
      for (const breath of [-1, 0, 1]) {
        const p = computeHeroUprightPosture({ speed, phase, breath, turn: 0.3, yaw: 0.5 });
        assert.ok(
          p.torsoPitchDeg >= HERO_UPRIGHT_WALK_BOUNDS.minTorsoPitchDeg &&
            p.torsoPitchDeg <= HERO_UPRIGHT_WALK_BOUNDS.maxTorsoPitchDeg,
          `torsoPitchDeg=${p.torsoPitchDeg.toFixed(2)} out of [0, 8] at speed=${speed}, phase=${phase}`,
        );
        assert.ok(
          (p.torsoPitchDeg * Math.PI) / 180 <= MAX_PITCH_RAD,
          `torso pitch rad exceeds 0.14 rad at speed=${speed}`,
        );
        // World head elevation = -(torsoPitchDeg + headRot[0])
        const worldHeadElevDeg = -(p.torsoPitchDeg + p.headRot[0]);
        assert.ok(
          worldHeadElevDeg >= HERO_UPRIGHT_WALK_BOUNDS.minHeadElevationDeg &&
            worldHeadElevDeg <= HERO_UPRIGHT_WALK_BOUNDS.maxHeadElevationDeg,
          `worldHeadElevDeg=${worldHeadElevDeg.toFixed(2)} should be level-to-slightly-lifted`,
        );

        if (speed >= 2.6 && Math.abs(Math.cos(Math.PI * 2 * phase)) > 0.8) {
          if (Math.sign(p.hipsRot[1]) !== 0 && Math.sign(p.hipsRot[1]) === -Math.sign(p.chestRot[1])) {
            sawCounterTwist = true;
          }
          if (p.armL.arm[0] > 20 || p.armR.arm[0] > 20) {
            sawOpenArmSwing = true;
          }
        }
        if (speed === 2.6 && pi === 0) {
          breathMin = Math.min(breathMin, p.chestRot[0]);
          breathMax = Math.max(breathMax, p.chestRot[0]);
        }
      }
    }
  }

  assert.equal(sawCounterTwist, true, 'walking must preserve pelvic-chest counter-twist');
  assert.equal(sawOpenArmSwing, true, 'arms must swing openly past the hip rather than tucking in front of chest');
  assert.ok(breathMax - breathMin >= 0.5, 'chest must preserve subtle breathing motion');
});

test('T-CHK-025 positive: 3D hero skeleton walks & jogs upright across headings and equipped gear with natural vitality', () => {
  const g = new CampaignGame('low');
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  try {
    g.start();
    const restChestH = rig.b.chest.getWorldPosition(new T.Vector3()).y;
    const restHeadH = rig.b.head.getWorldPosition(new T.Vector3()).y;
    const headings: Array<[string, number, number]> = [
      ['S', 0, 1],
      ['E', 1, 0],
      ['W', -1, 0],
      ['SE', 0.707, 0.707],
    ];

    for (const equipped of [false, true]) {
      if (equipped) {
        g.journey.owned.weapon = [0, 1, 2, 3, 4, 5];
        g.journey.owned.armor = [0, 1, 2, 3, 4, 5];
        g.journey.owned.hat = [0];
        g.journey.equipment.weapon = 5;
        g.journey.equipment.armor = 5;
        g.journey.equipment.hat = 0;
      }

      for (const run of [false, true]) {
        for (const [label, dx, dz] of headings) {
          goSite(g, 'trade');
          for (let i = 0; i < 15; i++) {
            g.step(input({}));
            pose.update(g.state);
          }

          let samples = 0;
          let maxChestYaw = 0;
          let minArm = Infinity;
          let maxArm = -Infinity;

          for (let i = 0; i < 55; i++) {
            g.step(input({ x: dx, z: dz, run }));
            pose.update(g.state);
            if (i >= 18 && g.state.hero.phase === 'walk' && g.state.hero.speed > 1.2) {
              const m = measureHeroPosture(rig, g.state);
              samples++;
              assert.ok(
                m.torsoPitchDeg >= -0.5 && m.torsoPitchDeg <= 8.0 && m.torsoPitchRad <= MAX_PITCH_RAD,
                `[${label} run=${run} eq=${equipped}] torsoPitchDeg=${m.torsoPitchDeg.toFixed(2)} exceeded upright range`,
              );
              assert.ok(
                m.headElevDeg >= 0,
                `[${label} run=${run} eq=${equipped}] headElevDeg=${m.headElevDeg.toFixed(2)} tilted downward`,
              );
              assert.ok(
                m.chestHeightM >= restChestH - 0.145 && m.headHeightM >= restHeadH - 0.145,
                `[${label} run=${run} eq=${equipped}] CoM slumped too low: chest=${m.chestHeightM.toFixed(3)}m head=${m.headHeightM.toFixed(3)}m`,
              );
              maxChestYaw = Math.max(maxChestYaw, Math.abs(m.chestYawDeg));
              minArm = Math.min(minArm, m.armLXDeg, m.armRXDeg);
              maxArm = Math.max(maxArm, m.armLXDeg, m.armRXDeg);
            }
          }

          assert.ok(samples >= 10, `expected steady walking samples for ${label} run=${run}`);
          assert.ok(maxChestYaw >= 2.0, `expected natural torso counter-twist for ${label}, got ${maxChestYaw.toFixed(2)}°`);
          assert.ok(maxArm >= 18 && maxArm - minArm >= 25, `expected open arm swing past hip for ${label}, got [${minArm.toFixed(1)}, ${maxArm.toFixed(1)}]`);
        }
      }
    }
  } finally {
    g.dispose();
    rig.dispose();
  }
});

test('T-CHK-025 positive: walking while sipping tea keeps upright posture instead of falling back to 24-deg thief hunch', () => {
  const g = new CampaignGame('low');
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  try {
    g.start();
    goSite(g, 'trade');
    for (let i = 0; i < 15; i++) {
      g.step(input({}));
      pose.update(g.state);
    }

    g.state.hero.hp = 55;
    g.step(input({ x: 1, z: 0, run: false, edges: new Set(['tea']) }));
    pose.update(g.state);

    let sipWalkingTicks = 0;
    for (let i = 0; i < 36; i++) {
      g.step(input({ x: 1, z: 0, run: false }));
      pose.update(g.state);
      const motion = rig.world.userData.motion as { sip?: number } | undefined;
      if (g.state.hero.phase === 'walk' && (motion?.sip ?? 0) > 0.05) {
        sipWalkingTicks++;
        const m = measureHeroPosture(rig, g.state);
        assert.ok(
          m.torsoPitchDeg >= -0.5 && m.torsoPitchDeg <= 8.0 && m.torsoPitchRad <= MAX_PITCH_RAD,
          `sip-walk torsoPitchDeg=${m.torsoPitchDeg.toFixed(2)} leaked hunched fallback`,
        );
      }
    }
    assert.ok(sipWalkingTicks >= 8, `expected active tea-sipping walk ticks, got ${sipWalkingTicks}`);
  } finally {
    g.dispose();
    rig.dispose();
  }
});

test('T-CHK-025 negative guard: transient dodge/attack/rest actions allow temporary pitch, then recover cleanly with zero residual hunch', () => {
  const g = new CampaignGame('low');
  const rig = makeCourier();
  const pose = new CourierPose(rig);
  try {
    g.start();
    goSite(g, 'trade');
    for (let i = 0; i < 15; i++) {
      g.step(input({}));
      pose.update(g.state);
    }

    // 1. Dodge roll: transient forward tuck > 8 deg allowed during dodge, zero residual after handoff
    g.step(input({ x: 1, z: 0, run: false, edges: new Set(['dodge']) }));
    pose.update(g.state);
    let dodgePeakDeg = 0;
    const postDodgeWalk: PostureSample[] = [];
    for (let i = 0; i < 70; i++) {
      g.step(input({ x: 1, z: 0, run: false }));
      pose.update(g.state);
      const m = measureHeroPosture(rig, g.state);
      if (m.phase === 'dodge') dodgePeakDeg = Math.max(dodgePeakDeg, Math.abs(m.torsoPitchDeg));
      else if (m.phase === 'walk') postDodgeWalk.push(m);
    }
    assert.ok(dodgePeakDeg > 20, `dodge must retain expressive forward roll pitch, got ${dodgePeakDeg.toFixed(2)}°`);
    assert.ok(postDodgeWalk.length >= 25, 'expected continuous walk after dodge');
    for (let i = 12; i < postDodgeWalk.length; i++) {
      const m = postDodgeWalk[i];
      assert.ok(
        m.torsoPitchDeg >= -0.5 && m.torsoPitchDeg <= 8.0 && m.torsoPitchRad <= MAX_PITCH_RAD,
        `post-dodge walk[${i}] leaked residual hunch: ${m.torsoPitchDeg.toFixed(2)}°`,
      );
      assert.ok(
        m.headElevDeg >= 0,
        `post-dodge walk[${i}] leaked downward head tilt: ${m.headElevDeg.toFixed(2)}°`,
      );
    }

    // 2. Attack swing -> immediate upright walk recovery
    goSite(g, 'trade');
    for (let i = 0; i < 10; i++) {
      g.step(input({}));
      pose.update(g.state);
    }
    g.step(input({ x: 0, z: 1, run: false, edges: new Set(['attack']) }));
    pose.update(g.state);
    const postAttackWalk: PostureSample[] = [];
    for (let i = 0; i < 70; i++) {
      g.step(input({ x: 0, z: 1, run: false }));
      pose.update(g.state);
      const m = measureHeroPosture(rig, g.state);
      if (m.phase === 'walk') postAttackWalk.push(m);
    }
    assert.ok(postAttackWalk.length >= 20, 'expected continuous walk after attack');
    for (let i = 12; i < postAttackWalk.length; i++) {
      const m = postAttackWalk[i];
      assert.ok(
        m.torsoPitchDeg >= -0.5 && m.torsoPitchDeg <= 8.0,
        `post-attack walk[${i}] leaked residual hunch: ${m.torsoPitchDeg.toFixed(2)}°`,
      );
      assert.ok(m.headElevDeg >= 0, `post-attack walk[${i}] head tilted down: ${m.headElevDeg.toFixed(2)}°`);
    }

    // 3. Stand up from rest -> upright walk recovery without 17-deg thief hunch
    goSite(g, 'rest');
    button(g, 'interact');
    for (let i = 0; i < 20; i++) {
      g.step(input({}));
      pose.update(g.state);
    }
    const postRestWalk: PostureSample[] = [];
    for (let i = 0; i < 55; i++) {
      g.step(input({ x: 0, z: 1, run: false }));
      pose.update(g.state);
      const m = measureHeroPosture(rig, g.state);
      if (m.phase === 'walk') postRestWalk.push(m);
    }
    assert.ok(postRestWalk.length >= 20, 'expected continuous walk after standing up from rest');
    for (let i = 12; i < postRestWalk.length; i++) {
      const m = postRestWalk[i];
      assert.ok(
        m.torsoPitchDeg >= -0.5 && m.torsoPitchDeg <= 8.0,
        `post-rest walk[${i}] leaked residual hunch: ${m.torsoPitchDeg.toFixed(2)}°`,
      );
      assert.ok(m.headElevDeg >= 0, `post-rest walk[${i}] head tilted down: ${m.headElevDeg.toFixed(2)}°`);
    }
  } finally {
    g.dispose();
    rig.dispose();
  }
});
