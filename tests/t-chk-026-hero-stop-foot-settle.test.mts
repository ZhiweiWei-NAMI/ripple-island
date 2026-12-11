import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {ARCHIPELAGO} from '../src/islands/world.ts';
import {makeCourier} from '../src/actors/courier.ts';
import {CourierPose} from '../src/actors/pose.ts';
import {
  ANKLE_STOP_LIMITS,
  clampAnkleLocalQuaternion,
  stopSettleLift,
  wrapAngle,
} from '../src/actors/hero-stop-settle.ts';
import {input} from './route-tools.ts';

await readyPhysics();

const DEG = 180 / Math.PI;
const RAD = Math.PI / 180;

type FootView = {
  p: T.Vector3;
  mode: 'plant' | 'swing' | 'settle';
  yaw: number;
  lift: number;
  pitch: number;
};

type PoseInternal = CourierPose & {
  ft: Record<'L' | 'R', FootView>;
  yaw: number;
  phase: number;
  neutral: (a: CampaignGame['state']['hero'], s: 'L' | 'R') => T.Vector3;
};

function readAnkleDeg(rig: ReturnType<typeof makeCourier>, side: 'L' | 'R') {
  const e = new T.Euler().setFromQuaternion(rig.b['boot' + side].quaternion, 'YXZ');
  return {x: e.x * DEG, y: e.y * DEG, z: e.z * DEG};
}

function assertAnkleWithinStopLimits(
  rig: ReturnType<typeof makeCourier>,
  side: 'L' | 'R',
  context: string,
) {
  const a = readAnkleDeg(rig, side);
  assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y) && Number.isFinite(a.z), `${context}: finite ankle angles`);
  assert.ok(
    Math.abs(a.x) <= ANKLE_STOP_LIMITS.maxPitchRad * DEG + 0.5,
    `${context} ${side} pitch ${a.x.toFixed(1)} deg exceeded safe limit`,
  );
  assert.ok(
    Math.abs(a.y) <= ANKLE_STOP_LIMITS.maxYawRad * DEG + 0.5,
    `${context} ${side} yaw ${a.y.toFixed(1)} deg exceeded safe limit`,
  );
  assert.ok(
    Math.abs(a.z) <= ANKLE_STOP_LIMITS.maxRollRad * DEG + 0.5,
    `${context} ${side} roll ${a.z.toFixed(1)} deg exceeded safe limit`,
  );
}

test('T-CHK-026 unit: ankle local clamp & micro-settle lift prevent over-twist and phantom hopping', () => {
  // Extreme twisted ankle (-80 deg yaw, -55 deg pitch, +32 deg roll) is clamped cleanly.
  const twisted = new T.Quaternion().setFromEuler(
    new T.Euler(-55 * RAD, -80 * RAD, 32 * RAD, 'YXZ'),
  );
  const clamped = clampAnkleLocalQuaternion(twisted);
  const e = new T.Euler().setFromQuaternion(clamped, 'YXZ');
  assert.ok(Math.abs(e.x * DEG) <= 34.05);
  assert.ok(Math.abs(e.y * DEG) <= 22.05);
  assert.ok(Math.abs(e.z * DEG) <= 16.05);

  // Neutral / safe ankle orientation is preserved bit-for-bit.
  const safe = new T.Quaternion().setFromEuler(new T.Euler(-9 * RAD, 2 * RAD, -1 * RAD, 'YXZ'));
  const unchanged = clampAnkleLocalQuaternion(safe);
  assert.ok(safe.angleTo(unchanged) < 1e-6);

  // Tiny micro-adjust (0.008m off neutral, 0 yaw) produces negligible lift (<0.005m, no hop in place).
  const microPeak = stopSettleLift(0.5, 0, 0.008, 0);
  assert.ok(microPeak < 0.005, `micro-settle should not hop in place (got ${microPeak.toFixed(4)}m)`);

  // Real stride gather (0.20m) produces natural clearance arc (~0.042m) and lands at 0.
  const fullPeak = stopSettleLift(0.5, 0, 0.2, 0);
  assert.ok(fullPeak >= 0.035 && fullPeak <= 0.05, `full gather peak lift should be natural (got ${fullPeak.toFixed(4)}m)`);
  assert.equal(stopSettleLift(1, 0.04, 0.2, 0), 0);
});

test('T-CHK-026 positive: stopping from multiple gait phases & sharp turn-stop settles smoothly with zero slip or ankle twist', () => {
  const g = new CampaignGame('low');
  try {
    g.start();
    const rig = makeCourier();
    const pose = new CourierPose(rig) as PoseInternal;
    const s = g.state;
    const target = ARCHIPELAGO['morning-moss'].rooms[0].at;

    // Test stopping at 4 different walk durations (covering distinct gait phases: max stride, single plant, mid-swing).
    for (const walkFrames of [28, 33, 38, 43]) {
      for (let i = 0; i < walkFrames; i++) {
        const dx = target.x - s.hero.x;
        const dz = target.z - s.hero.z;
        const d = Math.hypot(dx, dz) || 1;
        g.step(input({x: dx / d, z: dz / d}));
        pose.update(s);
      }

      const prevFoot: Record<'L' | 'R', T.Vector3> = {
        L: pose.ft.L.p.clone(),
        R: pose.ft.R.p.clone(),
      };

      for (let i = 0; i < 28; i++) {
        g.step(input({x: 0, z: 0}));
        pose.update(s);
        for (const side of ['L', 'R'] as const) {
          assertAnkleWithinStopLimits(rig, side, `straight-stop(${walkFrames}f) frame ${i}`);
          const stepDelta = pose.ft[side].p.distanceTo(prevFoot[side]);
          assert.ok(
            stepDelta < 0.095,
            `straight-stop(${walkFrames}f) ${side} jumped ${stepDelta.toFixed(3)}m on frame ${i}`,
          );
          prevFoot[side].copy(pose.ft[side].p);
        }
      }

      // After settling, both feet must be planted cleanly near neutral and aligned with hero yaw.
      for (const side of ['L', 'R'] as const) {
        const f = pose.ft[side];
        const dNeutral = pose.neutral(s.hero, side).distanceTo(f.p);
        const dYawDeg = Math.abs(wrapAngle(pose.yaw, f.yaw) * DEG);
        assert.equal(f.mode, 'plant', `${side} must finish planted after stop`);
        assert.equal(f.lift, 0, `${side} must be grounded after stop`);
        assert.equal(f.pitch, 0, `${side} pitch must be flat after stop`);
        assert.ok(dNeutral <= 0.06, `${side} must gather close to neutral (got ${dNeutral.toFixed(4)}m)`);
        assert.ok(dYawDeg <= 2.0, `${side} yaw must align with hero facing (got ${dYawDeg.toFixed(1)} deg)`);
      }

      // Hold idle for 20 extra frames: strictly zero sliding or empty-pedaling.
      const phaseAtRest = pose.phase;
      const settledPos = {L: pose.ft.L.p.clone(), R: pose.ft.R.p.clone()};
      for (let i = 0; i < 20; i++) {
        g.step(input({x: 0, z: 0}));
        pose.update(s);
        assert.equal(pose.phase, phaseAtRest, 'gait phase must not advance while stopped');
        for (const side of ['L', 'R'] as const) {
          assert.equal(pose.ft[side].mode, 'plant');
          assert.equal(pose.ft[side].lift, 0);
          assert.ok(
            pose.ft[side].p.distanceTo(settledPos[side]) < 1e-4,
            `${side} must not slip while standing still`,
          );
        }
      }
    }

    // Sharp 135-degree turn-stop: previously twisted planted ankle to ~80 deg yaw / ~29 deg roll.
    for (let i = 0; i < 20; i++) {
      g.step(input({x: 1, z: 0}));
      pose.update(s);
    }
    for (let i = 0; i < 5; i++) {
      g.step(input({x: -1, z: -1}));
      pose.update(s);
    }
    for (let i = 0; i < 28; i++) {
      g.step(input({x: 0, z: 0}));
      pose.update(s);
      for (const side of ['L', 'R'] as const) {
        assertAnkleWithinStopLimits(rig, side, `sharp-turn-stop frame ${i}`);
      }
    }
    for (const side of ['L', 'R'] as const) {
      const f = pose.ft[side];
      assert.equal(f.mode, 'plant');
      assert.equal(f.lift, 0);
      assert.ok(pose.neutral(s.hero, side).distanceTo(f.p) <= 0.06);
      assert.ok(Math.abs(wrapAngle(pose.yaw, f.yaw) * DEG) <= 2.0);
    }
  } finally {
    g.dispose();
  }
});

test('T-CHK-026 negative guard: rapid 0.3s walk -> stop cycles do not accumulate phase drift or ankle jitter', () => {
  const g = new CampaignGame('low');
  try {
    g.start();
    const rig = makeCourier();
    const pose = new CourierPose(rig) as PoseInternal;
    const s = g.state;
    const dirs = [
      {x: 1, z: 0},
      {x: 0, z: -1},
      {x: -1, z: 0},
      {x: 0, z: 1},
    ];

    for (let cycle = 0; cycle < 12; cycle++) {
      const dir = dirs[cycle % dirs.length];
      // Walk ~0.3s (18 ticks at 60Hz)
      for (let i = 0; i < 18; i++) {
        g.step(input(dir));
        pose.update(s);
      }
      // Abrupt stop for 26 ticks (~0.43s)
      for (let i = 0; i < 26; i++) {
        g.step(input({x: 0, z: 0}));
        pose.update(s);
        assert.ok(pose.phase >= 0 && pose.phase < 1, `phase must remain bounded in [0, 1) (got ${pose.phase})`);
        for (const side of ['L', 'R'] as const) {
          assertAnkleWithinStopLimits(rig, side, `rapid-cycle ${cycle} stop frame ${i}`);
        }
      }
      for (const side of ['L', 'R'] as const) {
        const f = pose.ft[side];
        assert.equal(f.mode, 'plant', `cycle ${cycle} ${side} should finish planted`);
        assert.equal(f.lift, 0, `cycle ${cycle} ${side} should finish grounded`);
        assert.ok(
          pose.neutral(s.hero, side).distanceTo(f.p) <= 0.06,
          `cycle ${cycle} ${side} should gather without cumulative drift`,
        );
        assert.ok(
          Math.abs(wrapAngle(pose.yaw, f.yaw) * DEG) <= 2.0,
          `cycle ${cycle} ${side} yaw should align without cumulative drift`,
        );
      }
    }
  } finally {
    g.dispose();
  }
});

test('T-CHK-026 negative guard: continuous normal walking stride rhythm and swing lift remain intact', () => {
  const g = new CampaignGame('low');
  try {
    g.start();
    const rig = makeCourier();
    const pose = new CourierPose(rig) as PoseInternal;
    const s = g.state;
    const target = ARCHIPELAGO['morning-moss'].rooms[0].at;

    let swingFramesL = 0;
    let swingFramesR = 0;
    let peakLiftL = 0;
    let peakLiftR = 0;

    for (let i = 0; i < 60; i++) {
      const dx = target.x - s.hero.x;
      const dz = target.z - s.hero.z;
      const d = Math.hypot(dx, dz) || 1;
      g.step(input({x: dx / d, z: dz / d}));
      pose.update(s);
      if (pose.ft.L.mode === 'swing') swingFramesL++;
      if (pose.ft.R.mode === 'swing') swingFramesR++;
      peakLiftL = Math.max(peakLiftL, pose.ft.L.lift);
      peakLiftR = Math.max(peakLiftR, pose.ft.R.lift);
    }

    assert.ok(swingFramesL >= 8 && swingFramesR >= 8, `both feet must swing rhythmically (L=${swingFramesL}, R=${swingFramesR})`);
    assert.ok(peakLiftL >= 0.05 && peakLiftR >= 0.05, `walking swing lift must stay natural (L=${peakLiftL.toFixed(3)}, R=${peakLiftR.toFixed(3)})`);
  } finally {
    g.dispose();
  }
});
