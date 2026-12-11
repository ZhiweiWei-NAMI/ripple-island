import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3, type SkinnedMesh } from 'three';
import { CampaignGame } from '../src/game/campaign.ts';
import { readyPhysics } from '../src/game/physics.ts';
import { phase } from '../src/game/simulation.ts';
import { advanceFixedFieldCast, displayFieldCast } from '../src/actors/fieldContactCast.ts';
import { actorCatalog } from '../src/actors/creatures.ts';
import { RedFoxRig } from '../src/islands/red-maple/actors/red-fox/index.ts';
import { GoldFoxRig } from '../src/islands/red-maple/actors/gold-fox/index.ts';
import type { Pawn } from '../src/game/contract.ts';
import type { ActorAdapter } from '../src/actors/assetAdapter.ts';
import { button, input } from './route-tools.ts';

await readyPhysics();

const book = JSON.parse(
  readFileSync(new URL('./fixtures/earned-maple-fox-gate.json', import.meta.url), 'utf8')
);

interface TelegraphPoseSample {
  label: string;
  phase: string;
  phaseT: number;
  phaseDuration: number;
  bodyY: number;
  chestY: number;
  chestPitch: number;
  shiftZ: number;
  headY: number;
  tailCurl: number;
  silhouetteAspect: number;
  minLocalY: number;
  gustCount: number;
}

function enterMapleDuet(): CampaignGame {
  const g = new CampaignGame('low');
  assert.ok(g.load(book));
  g.start();
  assert.equal(g.state.context?.id, 'boss');
  button(g, 'interact');
  assert.equal(g.state.journey?.island, 'red-maple');
  assert.equal(g.state.journey?.region, 'arena');
  assert.equal(g.state.journey?.encounter, 'boss');
  assert.equal(g.state.boss?.id, 'red-fox');
  assert.equal(g.state.boss?.hp, 82);
  assert.equal(g.state.adds?.[0]?.id, 'gold-fox');
  assert.equal(g.state.adds?.[0]?.hp, 63);
  return g;
}

function measureLiveFoxPose(
  g: CampaignGame,
  actor: ActorAdapter,
  pawn: Pawn,
  label: string,
  cueOrigin: { x: number; z: number } | null
): TelegraphPoseSample {
  actor.world.updateMatrixWorld(true);
  const mesh = actor.world.getObjectByName(
    `moss.cast.${pawn.id}.folded-and-bound`
  ) as SkinnedMesh;
  assert.ok(mesh?.isSkinnedMesh, `Expected SkinnedMesh for ${pawn.id}`);

  const prefix = `moss.cast.${pawn.id}.`;
  const cy = Math.cos(-actor.world.rotation.y);
  const sy = Math.sin(-actor.world.rotation.y);
  const toChar = (v: Vector3) =>
    new Vector3(v.x * cy + v.z * sy, v.y, -v.x * sy + v.z * cy);

  const jointChar = (joint: string) => {
    const obj =
      actor.world.getObjectByName(prefix + joint) ?? actor.world.getObjectByName(joint);
    assert.ok(obj, `Missing joint ${joint} on ${pawn.id}`);
    const v = new Vector3();
    obj.getWorldPosition(v).sub(actor.world.position);
    return toChar(v);
  };

  const bodyP = jointChar('body');
  const chestP = jointChar('chest');
  const headP = jointChar('head');
  const tailBaseP = jointChar('tail.base');
  const tailTipP = jointChar('anchor.tail.tip');

  const box = new Box3();
  const tmp = new Vector3();
  const posAttr = mesh.geometry.attributes.position;
  const count = mesh.geometry.index ? mesh.geometry.index.count : posAttr.count;
  for (let i = 0; i < count; i++) {
    const idx = mesh.geometry.index ? mesh.geometry.index.getX(i) : i;
    mesh.getVertexPosition(idx, tmp).applyMatrix4(mesh.matrixWorld).sub(actor.world.position);
    box.expandByPoint(toChar(tmp));
  }
  const size = box.getSize(new Vector3());

  const chestPitch = (Math.atan2(chestP.y - bodyP.y, chestP.z - bodyP.z) * 180) / Math.PI;
  const tailCurl =
    (Math.atan2(tailTipP.y - tailBaseP.y, -(tailTipP.z - tailBaseP.z)) * 180) / Math.PI;

  let worldSurgeZ = 0;
  if (cueOrigin) {
    const dx = pawn.x - cueOrigin.x;
    const dz = pawn.z - cueOrigin.z;
    worldSurgeZ = dx * Math.sin(pawn.attackYaw) + dz * Math.cos(pawn.attackYaw);
  }

  const gustCount =
    g.journey.projectiles.filter((p) => p.kind === 'gust' && p.source === 'gold-fox' && !p.reflected)
      .length;

  return {
    label,
    phase: pawn.phase,
    phaseT: pawn.phaseT,
    phaseDuration: pawn.phaseDuration,
    bodyY: Number((pawn.y + bodyP.y).toFixed(4)),
    chestY: Number((pawn.y + chestP.y).toFixed(4)),
    chestPitch: Number(chestPitch.toFixed(2)),
    shiftZ: Number((bodyP.z + worldSurgeZ).toFixed(4)),
    headY: Number((pawn.y + headP.y).toFixed(4)),
    tailCurl: Number(tailCurl.toFixed(2)),
    silhouetteAspect: Number((size.y / size.z).toFixed(4)),
    minLocalY: Number(box.min.y.toFixed(4)),
    gustCount
  };
}

function collectLive7Frames(who: 'red' | 'gold'): TelegraphPoseSample[] {
  const g = enterMapleDuet();
  try {
    const s = g.state;
    advanceFixedFieldCast(s);
    const target = who === 'red' ? s.boss! : s.adds![0];
    const actor = displayFieldCast(s, target);

    let neutralBaseline = measureLiveFoxPose(g, actor, target, 'F1_0%_idle', null);
    let cueOrigin: { x: number; z: number } | null = null;
    const samples = new Map<string, TelegraphPoseSample>();

    for (let stepIdx = 1; stepIdx <= 260; stepIdx++) {
      g.step(input({ x: who === 'gold' && stepIdx <= 42 ? 1 : 0 }));
      advanceFixedFieldCast(s);

      if (target.phase === 'idle') {
        neutralBaseline = measureLiveFoxPose(g, actor, target, 'F1_0%_idle', null);
      } else if (target.phase === 'windup') {
        if (!samples.has('F1')) {
          cueOrigin = { x: target.x, z: target.z };
          samples.set('F1', neutralBaseline);
        }
        if (target.phaseT === 6) {
          samples.set('F2', measureLiveFoxPose(g, actor, target, 'F2_0.1s_6t', cueOrigin));
        } else if (target.phaseT === 12) {
          samples.set('F3', measureLiveFoxPose(g, actor, target, 'F3_0.2s_12t', cueOrigin));
        } else if (target.phaseT === 18) {
          samples.set('F4', measureLiveFoxPose(g, actor, target, 'F4_0.3s_18t', cueOrigin));
        } else if (target.phaseT === 24) {
          samples.set('F5', measureLiveFoxPose(g, actor, target, 'F5_0.4s_24t', cueOrigin));
        }
        if (target.phaseT >= target.phaseDuration - 1) {
          samples.set('F6', measureLiveFoxPose(g, actor, target, 'F6_100%_peak', cueOrigin));
        }
      } else if (samples.has('F1') && target.phase === 'active') {
        const releaseTick = who === 'gold' ? 4 : 3;
        if (target.phaseT === releaseTick && !samples.has('F7')) {
          samples.set('F7', measureLiveFoxPose(g, actor, target, 'F7_release', cueOrigin));
          break;
        }
      }
    }

    const keys = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7'] as const;
    for (const k of keys) {
      assert.ok(samples.has(k), `Missing ${k} sample for ${who}-fox`);
    }
    return keys.map((k) => samples.get(k)!);
  } finally {
    g.dispose();
  }
}

test('T-CHK-087 正向验证 1：实战双灵战红狐低伏扑击 vs 金狐后坐挺胸卷尾吐风 7 帧定量矩阵极性相反且 0.4s 内一眼可辨', (t) => {
  const red7 = collectLive7Frames('red');
  const gold7 = collectLive7Frames('gold');

  const matrix = red7.map((r, idx) => {
    const g = gold7[idx];
    return {
      frame: idx + 1,
      window: r.label,
      red: {
        bodyY: r.bodyY,
        chestPitch: r.chestPitch,
        shiftZ: r.shiftZ,
        headY: r.headY,
        tailCurl: r.tailCurl,
        silhouetteAspect: r.silhouetteAspect
      },
      gold: {
        bodyY: g.bodyY,
        chestY: g.chestY,
        chestPitch: g.chestPitch,
        shiftZ: g.shiftZ,
        headY: g.headY,
        tailCurl: g.tailCurl,
        silhouetteAspect: g.silhouetteAspect,
        gustCount: g.gustCount
      },
      deltaGoldMinusRed: {
        pitchDeg: Number((g.chestPitch - r.chestPitch).toFixed(2)),
        shiftZ: Number((g.shiftZ - r.shiftZ).toFixed(4)),
        tailCurlDeg: Number((g.tailCurl - r.tailCurl).toFixed(2)),
        aspectRatio: Number((g.silhouetteAspect - r.silhouetteAspect).toFixed(4))
      }
    };
  });
  t.diagnostic('T-CHK-087 Live 7-Frame Comparison Matrix:\n' + JSON.stringify(matrix, null, 2));

  const redIdle = red7[0];
  const goldIdle = gold7[0];

  // 第 2–6 蓄势核心帧（覆盖 0.1s -> 0.4s 远镜头快速识别窗口直至 100% 蓄满）严格反向极性与单调分离断言
  for (let i = 1; i <= 5; i++) {
    const rf = red7[i];
    const gf = gold7[i];
    const prevR = red7[i - 1];
    const prevG = gold7[i - 1];

    // 1. 垂直高度与挺胸极性相反：红狐低伏 (bodyY < idleY, headY < idleY) vs 金狐挺胸昂首 (chestY > idleY, headY > idleY)
    assert.ok(rf.bodyY < redIdle.bodyY - 0.04, `Frame ${i + 1}: Red bodyY (${rf.bodyY}) must crouch below idle (${redIdle.bodyY})`);
    assert.ok(rf.headY < redIdle.headY - 0.10, `Frame ${i + 1}: Red headY (${rf.headY}) must lower below idle (${redIdle.headY})`);
    assert.ok(gf.chestY > goldIdle.chestY + 0.015, `Frame ${i + 1}: Gold chestY (${gf.chestY}) must rear above idle (${goldIdle.chestY})`);
    assert.ok(gf.headY > goldIdle.headY + 0.04, `Frame ${i + 1}: Gold headY (${gf.headY}) must rise above idle (${goldIdle.headY})`);

    // 2. 躯干俯仰角极性相反：红狐前倾俯身 (chestPitch < idlePitch) vs 金狐仰首挺胸 (chestPitch > idlePitch)
    assert.ok(rf.chestPitch < redIdle.chestPitch - 4.0, `Frame ${i + 1}: Red chestPitch (${rf.chestPitch}) must pitch down`);
    assert.ok(gf.chestPitch > goldIdle.chestPitch + 4.0, `Frame ${i + 1}: Gold chestPitch (${gf.chestPitch}) must pitch up`);

    // 3. 前后重心位移极性相反：红狐前压 (shiftZ > idleShiftZ) vs 金狐后坐 (shiftZ < idleShiftZ)
    assert.ok(rf.shiftZ > redIdle.shiftZ + 0.02, `Frame ${i + 1}: Red shiftZ (${rf.shiftZ}) must press forward (> ${redIdle.shiftZ})`);
    assert.ok(gf.shiftZ < goldIdle.shiftZ - 0.025, `Frame ${i + 1}: Gold shiftZ (${gf.shiftZ}) must sit backward (< ${goldIdle.shiftZ})`);

    // 4. 尾巴卷曲角度强反差：金狐高拱前卷 (> 90° 且高于待机角) vs 红狐向后平拉压低 (< 待机角)
    assert.ok(gf.tailCurl > goldIdle.tailCurl + 4.0 && gf.tailCurl > 90, `Frame ${i + 1}: Gold tailCurl (${gf.tailCurl}) must curl up & forward`);
    assert.ok(rf.tailCurl < redIdle.tailCurl - 12.0, `Frame ${i + 1}: Red tailCurl (${rf.tailCurl}) must flatten low`);
    assert.ok(gf.tailCurl - rf.tailCurl > 25.0, `Frame ${i + 1}: Gold vs Red tailCurl gap must exceed 25°`);

    // 5. 剪影高宽比反向单调推进且四爪稳踏地面不穿地
    assert.ok(rf.bodyY < prevR.bodyY && rf.silhouetteAspect < prevR.silhouetteAspect, `Frame ${i + 1}: Red crouch must progress monotonically`);
    assert.ok(gf.chestY > prevG.chestY && gf.silhouetteAspect > prevG.silhouetteAspect, `Frame ${i + 1}: Gold rear-up must progress monotonically`);
    assert.ok(rf.minLocalY >= 0.015 && gf.minLocalY >= 0.015, `Frame ${i + 1}: Grounded paws must not penetrate floor`);
  }

  // 重点巩固 T-ISL4-010：远镜头下前 0.4s (Frame 5 = 24 ticks) 内显著可辨阈值断言
  const redAt04s = red7[4];
  const goldAt04s = gold7[4];
  assert.ok(goldAt04s.chestPitch - redAt04s.chestPitch >= 35.0, `0.4s pitch gap must be >= 35°, got ${goldAt04s.chestPitch - redAt04s.chestPitch}`);
  assert.ok(goldAt04s.tailCurl - redAt04s.tailCurl >= 70.0, `0.4s tailCurl gap must be >= 70°, got ${goldAt04s.tailCurl - redAt04s.tailCurl}`);
  assert.ok(
    goldAt04s.silhouetteAspect - redAt04s.silhouetteAspect >= 0.45,
    `0.4s silhouetteAspect gap must be >= 0.45, got ${goldAt04s.silhouetteAspect - redAt04s.silhouetteAspect}`
  );

  // 第 7 帧（出招释放帧）：红狐腾跃前扑突进，金狐胸腔前甩释放两道青金风刃
  const redPeak = red7[5];
  const redRelease = red7[6];
  assert.equal(redRelease.phase, 'active');
  assert.ok(redRelease.bodyY > redIdle.bodyY + 0.5, `Frame 7: Red must leap into pounce (${redRelease.bodyY})`);
  assert.ok(redRelease.shiftZ > redPeak.shiftZ + 0.15, `Frame 7: Red must lunge forward (${redRelease.shiftZ} > ${redPeak.shiftZ})`);

  const goldPeak = gold7[5];
  const goldRelease = gold7[6];
  assert.equal(goldRelease.phase, 'active');
  assert.equal(goldRelease.gustCount, 2, 'Frame 7: Gold fox must emit paired twin cyan-gold wind blades');
  assert.ok(
    goldRelease.chestPitch < goldPeak.chestPitch - 35.0,
    `Frame 7: Gold chest must whip forward on exhale (${goldPeak.chestPitch} -> ${goldRelease.chestPitch})`
  );
  assert.ok(
    goldRelease.shiftZ > goldPeak.shiftZ + 0.15,
    `Frame 7: Gold torso must thrust forward on twin-gust release (${goldPeak.shiftZ} -> ${goldRelease.shiftZ})`
  );
});

test('T-CHK-087 正向验证 2：独立程序化折纸 Boss Rig (RedFoxRig vs GoldFoxRig) 7 帧蓄势与出招曲线同构反向可辨', () => {
  const redRig = new RedFoxRig();
  const goldRig = new GoldFoxRig();
  try {
    const sampleRig = (
      rig: RedFoxRig | GoldFoxRig,
      clip: 'charge' | 'attack',
      u: number
    ) => {
      rig.sampleClip(clip, u * rig.getClipDurationSec(clip));
      rig.root.updateMatrixWorld(true);
      const b = rig.bones;
      const bodyP = b.body_pelvis.getWorldPosition(new Vector3());
      const chestP = b.spine_chest.getWorldPosition(new Vector3());
      const headP = b.head.getWorldPosition(new Vector3());
      const tailBaseP = b.tail_base.getWorldPosition(new Vector3());
      const tailTipP = rig.getSocketWorldPosition('tailTip');
      const box = new Box3().setFromObject(rig.root);
      const size = box.getSize(new Vector3());
      return {
        bodyY: bodyP.y,
        chestY: chestP.y,
        headY: headP.y,
        shiftZ: bodyP.z,
        chestPitch: (Math.atan2(chestP.y - bodyP.y, chestP.z - bodyP.z) * 180) / Math.PI,
        tailCurl:
          (Math.atan2(tailTipP.y - tailBaseP.y, -(tailTipP.z - tailBaseP.z)) * 180) / Math.PI,
        silhouetteAspect: size.y / size.z,
        minY: box.min.y
      };
    };

    const chargeFractions = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
    const rFrames = [
      ...chargeFractions.map((u) => sampleRig(redRig, 'charge', u)),
      sampleRig(redRig, 'attack', 0.35)
    ];
    const gFrames = [
      ...chargeFractions.map((u) => sampleRig(goldRig, 'charge', u)),
      sampleRig(goldRig, 'attack', 0.18)
    ];

    for (let i = 1; i <= 5; i++) {
      assert.ok(rFrames[i].bodyY < rFrames[0].bodyY - 0.03);
      assert.ok(rFrames[i].headY < rFrames[0].headY - 0.08);
      assert.ok(rFrames[i].shiftZ > rFrames[0].shiftZ + 0.02);
      assert.ok(rFrames[i].chestPitch < rFrames[0].chestPitch - 5.0);
      assert.ok(rFrames[i].tailCurl < rFrames[0].tailCurl - 15.0);
      assert.ok(rFrames[i].silhouetteAspect < rFrames[0].silhouetteAspect - 0.08);
      assert.ok(rFrames[i].minY >= -0.01);

      assert.ok(gFrames[i].chestY > gFrames[0].chestY + 0.02);
      assert.ok(gFrames[i].headY > gFrames[0].headY + 0.05);
      assert.ok(gFrames[i].shiftZ < gFrames[0].shiftZ - 0.025);
      assert.ok(gFrames[i].chestPitch > gFrames[0].chestPitch + 7.0);
      assert.ok(gFrames[i].tailCurl > gFrames[0].tailCurl + 12.0 && gFrames[i].tailCurl > 105);
      assert.ok(gFrames[i].silhouetteAspect > gFrames[0].silhouetteAspect + 0.06);
      assert.ok(gFrames[i].minY >= -0.003);
    }

    // Frame 7 release check on standalone procedural rigs
    assert.ok(rFrames[6].bodyY > rFrames[0].bodyY + 0.15 && rFrames[6].shiftZ > rFrames[5].shiftZ);
    assert.ok(gFrames[6].chestPitch < gFrames[5].chestPitch - 25.0 && gFrames[6].shiftZ > gFrames[5].shiftZ + 0.15);
  } finally {
    redRig.dispose();
    goldRig.dispose();
  }
});

test('T-CHK-087 负向验证 1：待机与巡逻 (idle / walk, telegraph = 0) 及非 Boss 商贩狐绝不误触发低伏或后坐卷尾预警姿态', () => {
  const g = enterMapleDuet();
  try {
    const s = g.state;
    const red = s.boss!;
    const gold = s.adds![0];
    advanceFixedFieldCast(s);
    const redActor = displayFieldCast(s, red);
    const goldActor = displayFieldCast(s, gold);

    const redIdle0 = measureLiveFoxPose(g, redActor, red, 'red_idle0', null);
    const goldIdle0 = measureLiveFoxPose(g, goldActor, gold, 'gold_idle0', null);

    // 停留在安全门廊区令双狐处于纯待机/巡逻 (cue = null, addCues = []) 连续推进 45 帧
    let checkedIdleOrWalk = 0;
    for (let i = 0; i < 45; i++) {
      g.step(input({}));
      advanceFixedFieldCast(s);
      assert.equal(s.cue, null);
      assert.equal(s.addCues?.length ?? 0, 0);
      assert.ok(red.phase === 'idle' || red.phase === 'walk');
      assert.ok(gold.phase === 'idle' || gold.phase === 'walk');

      const rp = measureLiveFoxPose(g, redActor, red, `red_neutral_${i}`, null);
      const gp = measureLiveFoxPose(g, goldActor, gold, `gold_neutral_${i}`, null);

      // 红狐不得误触发低伏前压
      assert.ok(Math.abs(rp.bodyY - redIdle0.bodyY) < 0.045, `Red neutral bodyY drifted: ${rp.bodyY}`);
      assert.ok(Math.abs(rp.chestPitch - redIdle0.chestPitch) < 5.0, `Red neutral pitch drifted: ${rp.chestPitch}`);
      assert.ok(rp.tailCurl > 70.0, `Red neutral tail flattened falsely: ${rp.tailCurl}`);

      // 金狐不得误触发后坐挺胸卷尾
      assert.ok(Math.abs(gp.chestY - goldIdle0.chestY) < 0.04, `Gold neutral chestY drifted: ${gp.chestY}`);
      assert.ok(Math.abs(gp.chestPitch - goldIdle0.chestPitch) < 5.0, `Gold neutral pitch drifted: ${gp.chestPitch}`);
      assert.ok(Math.abs(gp.shiftZ - goldIdle0.shiftZ) < 0.02, `Gold neutral shiftZ drifted: ${gp.shiftZ}`);
      assert.ok(gp.tailCurl < 93.0, `Gold neutral tail curled falsely: ${gp.tailCurl}`);
      checkedIdleOrWalk++;
    }
    assert.equal(checkedIdleOrWalk, 45);

    // 非 Boss 场景（如商贩金狐 id !== 'gold-fox'）即使同为 maple-gold 也不挂载蓄风起手适配器
    const shopFox = actorCatalog['maple-gold'].create('vendor-maple-fox');
    try {
      const fakePawn: Pawn = { ...gold, id: 'vendor-maple-fox', phase: 'windup', phaseT: 24, phaseDuration: 46 };
      shopFox.update(s, fakePawn);
      const shopPose = measureLiveFoxPose(g, shopFox, fakePawn, 'shop_fox', null);
      assert.ok(shopPose.chestPitch < 30.0, 'Travelling shop fox must never trigger boss twin-gust rear-up');
    } finally {
      shopFox.dispose();
    }
  } finally {
    g.dispose();
  }
});

test('T-CHK-087 负向验证 2：蓄势中途受击打断 (hurt) 或脱战重置 (idle / epoch 重置) 后骨骼姿态立即平滑归零不卡死', () => {
  // 1) 红狐低伏蓄势中途被打断与脱战重置
  {
    const g = enterMapleDuet();
    try {
      const s = g.state;
      const red = s.boss!;
      advanceFixedFieldCast(s);
      const redActor = displayFieldCast(s, red);
      const redIdle = measureLiveFoxPose(g, redActor, red, 'red_idle_base', null);

      let interruptedFromDeepCrouch = false;
      for (let i = 1; i <= 260; i++) {
        g.step(input({}));
        advanceFixedFieldCast(s);
        if (red.phase === 'windup' && red.phaseT === 24) {
          const midCrouch = measureLiveFoxPose(g, redActor, red, 'red_mid_crouch', null);
          assert.ok(midCrouch.bodyY < redIdle.bodyY - 0.14, 'Red must be deeply crouched before interrupt');

          // 模拟弹反/破招受击打断：进入 hurt 并清空预警 cue
          s.cue = null;
          s.bossMove = null;
          phase(red, 'hurt', 16);
          s.tick++;
          advanceFixedFieldCast(s);
          const hurtPose = measureLiveFoxPose(g, redActor, red, 'red_interrupted_hurt', null);
          assert.ok(hurtPose.tailCurl > midCrouch.tailCurl + 25.0, 'Red flattened tail must release immediately on hurt interrupt');
          assert.ok(hurtPose.shiftZ < midCrouch.shiftZ - 0.04, 'Red forward pounce shift must clear on hurt interrupt');

          // 脱战重置回待机 (epoch 重置 + idle, telegraph = 0)
          s.epoch++;
          s.tick++;
          phase(red, 'idle', 1);
          advanceFixedFieldCast(s);
          const resetActor = displayFieldCast(s, red);
          const resetPose = measureLiveFoxPose(g, resetActor, red, 'red_reset_idle', null);
          assert.ok(Math.abs(resetPose.bodyY - redIdle.bodyY) < 0.015, `Red reset bodyY stuck: ${resetPose.bodyY} vs ${redIdle.bodyY}`);
          assert.ok(Math.abs(resetPose.chestPitch - redIdle.chestPitch) < 1.5, `Red reset pitch stuck: ${resetPose.chestPitch}`);
          assert.ok(Math.abs(resetPose.shiftZ - redIdle.shiftZ) < 0.01, `Red reset shiftZ stuck: ${resetPose.shiftZ}`);
          assert.ok(Math.abs(resetPose.tailCurl - redIdle.tailCurl) < 2.5, `Red reset tailCurl stuck: ${resetPose.tailCurl}`);
          interruptedFromDeepCrouch = true;
          break;
        }
      }
      assert.ok(interruptedFromDeepCrouch, 'Expected Red Fox to reach windup tick 24 for interrupt verification');
    } finally {
      g.dispose();
    }
  }

  // 2) 金狐后坐挺胸卷尾蓄势中途被打断与脱战重置
  {
    const g = enterMapleDuet();
    try {
      const s = g.state;
      const gold = s.adds![0];
      advanceFixedFieldCast(s);
      const goldActor = displayFieldCast(s, gold);
      const goldIdle = measureLiveFoxPose(g, goldActor, gold, 'gold_idle_base', null);

      let interruptedFromRearUp = false;
      for (let i = 1; i <= 260; i++) {
        g.step(input({ x: i <= 42 ? 1 : 0 }));
        advanceFixedFieldCast(s);
        if (gold.phase === 'windup' && gold.phaseT === 24) {
          const midRear = measureLiveFoxPose(g, goldActor, gold, 'gold_mid_rear', null);
          assert.ok(midRear.chestPitch > goldIdle.chestPitch + 18.0, 'Gold must be strongly reared up before interrupt');
          assert.ok(midRear.tailCurl > 102.0, 'Gold tail must be curled forward before interrupt');

          // 模拟潮返弹反受击打断：清空 addCues 并切入 hurt，随后自然恢复至 idle
          s.addCues = [];
          phase(gold, 'hurt', 16);
          s.tick++;
          advanceFixedFieldCast(s);
          const hurtPose = measureLiveFoxPose(g, goldActor, gold, 'gold_interrupted_hurt', null);
          assert.ok(hurtPose.chestPitch < midRear.chestPitch - 12.0, 'Gold reared chest must release immediately on hurt interrupt');
          assert.ok(hurtPose.tailCurl < midRear.tailCurl - 10.0, 'Gold curled tail must release immediately on hurt interrupt');

          // 恢复至待机 (idle) 及脱战重置后零残留检验
          phase(gold, 'idle', 1);
          for (let k = 0; k < 12; k++) {
            s.tick++;
            s.elapsed = s.tick / 60;
            advanceFixedFieldCast(s);
          }
          const recoveredPose = measureLiveFoxPose(g, goldActor, gold, 'gold_recovered_idle', null);
          assert.ok(Math.abs(recoveredPose.chestY - goldIdle.chestY) < 0.02, `Gold recovered chestY stuck: ${recoveredPose.chestY}`);
          assert.ok(Math.abs(recoveredPose.chestPitch - goldIdle.chestPitch) < 2.0, `Gold recovered pitch stuck: ${recoveredPose.chestPitch}`);
          assert.ok(Math.abs(recoveredPose.shiftZ - goldIdle.shiftZ) < 0.015, `Gold recovered shiftZ stuck: ${recoveredPose.shiftZ}`);
          assert.ok(Math.abs(recoveredPose.tailCurl - goldIdle.tailCurl) < 3.0, `Gold recovered tailCurl stuck: ${recoveredPose.tailCurl}`);
          interruptedFromRearUp = true;
          break;
        }
      }
      assert.ok(interruptedFromRearUp, 'Expected Gold Fox to reach windup tick 24 for interrupt verification');
    } finally {
      g.dispose();
    }
  }
});
