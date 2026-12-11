import test from 'node:test';
import assert from 'node:assert/strict';
import { readyPhysics } from '../src/game/physics.ts';
import { pawn } from '../src/game/simulation.ts';
import { CampaignGame } from '../src/game/campaign.ts';
import { WORLD, type Pawn } from '../src/game/contract.ts';
import {
  COMBO2_CLOSE_CORE,
  ORDINARY_CUT,
  ordinaryInFront,
  ordinarySliceAge,
  ordinarySliceCount,
  ordinarySteel,
} from '../src/game/ordinary-geometry.ts';
import { standardBodyCut } from '../src/game/cut-contact.ts';
import { ordinaryContacts } from '../src/game/ordinary-cut.ts';

await readyPhysics();

const SMALL_MOB_HEIGHT = 2 * (0.65 + 0.46); // Matches ArenaBody.addExtra(.65, .46) in ordinaryContacts

function makeCombo2Hero(attackYaw = 0, variant = 1): Pawn {
  return Object.assign(pawn({ x: 0, z: 0 }, 100, 0), {
    attackYaw,
    yaw: attackYaw,
    variant,
    phase: 'attack' as const,
    phaseDuration: 24,
    normalCut: 'rising' as const,
  });
}

function sweepHit(h: Pawn, mob: Pawn, height = SMALL_MOB_HEIGHT, limit = ORDINARY_CUT.radius) {
  for (let age = ORDINARY_CUT.activeFirst; age <= ORDINARY_CUT.activeLast; age++) {
    const samples = ordinarySliceCount(age);
    for (let i = 0; i < samples; i++) {
      const at = ordinarySliceAge(age, i);
      const l = ordinarySteel(h, at);
      const hit = standardBodyCut(h, l, mob, limit, height);
      if (hit) return { age: at, hit };
    }
  }
  return null;
}

test('T-CHK-002 正例：紧贴身位小怪（dist -> 0 至碰撞相切及侧前方微偏）在普攻第 2 击反手挥刀下 100% 命中无盲区', () => {
  const closePoints: ReadonlyArray<readonly [number, number]> = [
    [0, 0], // 完全重叠中心 (dist = 0)
    [0, 0.02], // 极近正前
    [0, 0.15], // 位于原 hilt=0.26 前移空洞内
    [0, 0.25], // 紧贴原 hilt 起点
    [0.12, 0.18], // 侧前方贴脸
    [-0.14, 0.16], // 另一侧前方贴脸
    [0, WORLD.metrics.heroRadius], // 与主角碰撞半径相切 (0.32m)
    [0.24, 0.30], // 近身侧前包络内 (0.384m)
    [-0.24, 0.30], // 对称侧前包络内
  ];

  for (const variant of [0, 1]) {
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const h = makeCombo2Hero(yaw, variant);
      const sin = Math.sin(yaw);
      const cos = Math.cos(yaw);
      for (const [localX, localZ] of closePoints) {
        const wx = localX * cos + localZ * sin;
        const wz = -localX * sin + localZ * cos;
        const mob = pawn({ x: wx, z: wz }, 20, 0);
        const res = sweepHit(h, mob);
        assert.ok(
          res,
          `combo2 missed close mob at local=(${localX},${localZ}), yaw=${yaw.toFixed(2)}, variant=${variant}`,
        );
        assert.ok(Number.isFinite(res.hit.span) && res.hit.span > 0);
      }
    }
  }
});

test('T-CHK-002 正例：通过 ordinaryContacts 完整管线验证紧贴身位小怪在普攻第 2 击稳定产生命中接触', () => {
  const g = new CampaignGame('low');
  try {
    for (const variant of [0, 1]) {
      const h = makeCombo2Hero(0, variant);
      const huggingMob = pawn({ x: 0.06, z: 0.14 }, 25, 0);
      let contacted = false;
      for (let age = ORDINARY_CUT.activeFirst; age <= ORDINARY_CUT.activeLast; age++) {
        const impacts = ordinaryContacts(g.state, h, age, [huggingMob], [], new Set());
        if (impacts.some((x) => x.type === 'body' && x.who === huggingMob)) {
          contacted = true;
          break;
        }
      }
      assert.ok(contacted, `ordinaryContacts missed hugging mob for variant=${variant}`);
    }
  } finally {
    g.dispose();
  }
});

test('T-CHK-002 正例：普攻第 2 击反手扇形覆盖连续且左右对称，沿弧线左/中/右各角度无夹角盲区', () => {
  const distances = [0.35, 0.55, 0.85, 1.15, 1.45];
  for (const variant of [0, 1]) {
    const h = makeCombo2Hero(0, variant);
    for (const dist of distances) {
      for (let deg = -60; deg <= 60; deg += 5) {
        const rad = (deg * Math.PI) / 180;
        const mob = pawn({ x: Math.sin(rad) * dist, z: Math.cos(rad) * dist }, 20, 0);
        const hit = sweepHit(h, mob);
        assert.ok(hit, `angular blind spot at dist=${dist}, deg=${deg}, variant=${variant}`);
      }
      // 验证左右镜像对称性：[-90..+90] 每 15 度两侧命中结果完全一致
      for (let deg = 15; deg <= 90; deg += 15) {
        const rad = (deg * Math.PI) / 180;
        const leftMob = pawn({ x: -Math.sin(rad) * dist, z: Math.cos(rad) * dist }, 20, 0);
        const rightMob = pawn({ x: Math.sin(rad) * dist, z: Math.cos(rad) * dist }, 20, 0);
        assert.equal(
          Boolean(sweepHit(h, leftMob)),
          Boolean(sweepHit(h, rightMob)),
          `left/right asymmetry at dist=${dist}, ±${deg}°, variant=${variant}`,
        );
      }
    }
  }
});

test('T-CHK-002 负例守卫：主角正后方且超出近身贴脸包络的小怪、已阵亡/滞空目标及被实心掩体遮挡目标不被误判命中', () => {
  const rearCases: ReadonlyArray<readonly [number, number]> = [
    [0, -(COMBO2_CLOSE_CORE.pointBlankRadius + 0.08)],
    [0, -0.60],
    [0, -1.00],
    [0, -1.40],
    [0.50, -0.60],
    [-0.50, -0.60],
  ];

  for (const variant of [0, 1]) {
    const h = makeCombo2Hero(0, variant);
    for (const [x, z] of rearCases) {
      const rearMob = pawn({ x, z }, 20, 0);
      assert.equal(ordinaryInFront(h, rearMob), false, `rear mob (${x},${z}) should not be in front`);
      assert.equal(sweepHit(h, rearMob), null, `rear mob (${x},${z}) must not be hit by combo2`);
    }

    // 阵亡与滞空小怪不命中
    const deadClose = pawn({ x: 0, z: 0.15 }, 0, 0);
    deadClose.phase = 'dead';
    assert.equal(sweepHit(h, deadClose), null);

    const airborneClose = pawn({ x: 0, z: 0.15 }, 20, 0);
    airborneClose.y = 0.90;
    assert.equal(sweepHit(h, airborneClose), null);

    // 紧贴身位但被极近实心掩体阻挡 (limit <= 0.05) 不穿墙误判
    const blockedClose = pawn({ x: 0, z: 0.20 }, 20, 0);
    assert.equal(sweepHit(h, blockedClose, SMALL_MOB_HEIGHT, 0.04), null);
  }

  // 作用域隔离：不越界改变第 1 击 (flat) 的 ordinaryInFront 既有行为
  const combo1Hero = Object.assign(pawn({ x: 0, z: 0 }, 100, 0), {
    attackYaw: 0,
    normalCut: 'flat' as const,
  });
  assert.equal(ordinaryInFront(combo1Hero, { x: 0, z: 0 }), false);
});
