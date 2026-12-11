import test from 'node:test';
import assert from 'node:assert/strict';
import { readyPhysics } from '../src/game/physics.ts';
import { RULE } from '../src/game/contract.ts';
import {
  CRAB_ARMOR_BREAK_STAGGER_TICKS,
  CRAB_BUBBLE_VOLLEY,
  CRAB_SHELL_MAX_LAYERS,
  classifyCrabArmorOutcome,
  inspectCrabBubbleVolley,
  isCrabArmorBrokenStagger,
} from '../src/game/foe-armor.ts';
import { fixture, mount, replay } from './armor-019-play.ts';
import { button, input } from './route-tools.ts';

await readyPhysics();
const books = fixture('guard-019-moon.json');

test('T-ISL2-015 正例1：拍浪蟹稳定发射 3 颗间隔均匀的泡泡弹，支持潮盾完美弹反与翻滚无敌帧躲避', () => {
  // 1) 发射规律：验证拍浪蟹进入 active 施放泡泡弹招式时稳定连续发射 3 颗、等角间隔 0.35 rad、速度 2.8、半径 0.28
  const gVolley = mount(books['moon-two-plates'], 'boss');
  try {
    button(gVolley, 'interact');
    let snap = inspectCrabBubbleVolley(gVolley.journey.projectiles);
    for (let t = 0; t < 160 && snap.count === 0; t++) {
      gVolley.step(input({ x: 1, z: 0, run: true }));
      snap = inspectCrabBubbleVolley(gVolley.journey.projectiles);
    }
    assert.equal(snap.count, CRAB_BUBBLE_VOLLEY.count, '拍浪蟹单次泡泡弹招式应稳定发射 3 颗泡泡弹');
    assert.equal(snap.uniformSpacing, true, '3 颗泡泡弹相邻角度间隔应严格均匀（0.35 rad）');
    assert.ok(Math.abs(snap.speed - CRAB_BUBBLE_VOLLEY.speed) < 1e-4, '泡泡弹初速度应为 2.8 m/s');
    assert.ok(Math.abs(snap.radius - CRAB_BUBBLE_VOLLEY.radius) < 1e-4, '泡泡弹碰撞半径应为 0.28 m');
  } finally {
    gVolley.dispose();
  }

  // 2) 潮盾完美弹反：面向来袭泡泡弹在 RULE.parry 窗内开盾，成功弹反回击拍浪蟹并触发受击硬直
  const gParry = mount(books['moon-two-plates'], 'boss');
  try {
    button(gParry, 'interact');
    let reflected = false;
    let reflectHit = false;
    for (let t = 1; t <= 155; t++) {
      gParry.step(
        input({
          x: t <= 110 ? 1 : 0,
          z: 0,
          run: true,
          edges: t === 109 ? new Set(['guard']) : new Set(),
          heldGuard: t >= 109 && t < 133,
        }),
      );
      if (gParry.journey.projectiles.some((q) => q.kind === 'bubble' && q.source === 'crab-king' && q.reflected)) {
        reflected = true;
      }
      if (
        gParry.state.events.some(
          (e) => e.tick === gParry.state.tick && e.kind === 'reflect-contact' && e.targetId === 'crab-king',
        )
      ) {
        reflectHit = true;
        assert.equal(gParry.state.boss?.phase, 'hurt', '被弹反泡泡弹回击后拍浪蟹应进入受击硬直');
      }
    }
    assert.equal(reflected, true, '潮盾完美弹反应将拍浪蟹泡泡弹反向弹回');
    assert.equal(reflectHit, true, '弹回的泡泡弹应命中拍浪蟹并结算 reflect-contact 伤害');
  } finally {
    gParry.dispose();
  }

  // 3) 翻滚躲避：朝来袭泡泡弹迎面触发 dodge，在 RULE.iframeFirst..iframeLast 无敌帧内安全穿泡（0 掉血且触发 whiff）
  const gDodge = mount(books['moon-two-plates'], 'boss');
  try {
    button(gDodge, 'interact');
    const hpBefore = gDodge.state.hero.hp;
    let dodgedBubble = false;
    let triggered = false;
    for (let t = 1; t <= 125; t++) {
      // RULE.iframeFirst=3..iframeLast=12：在第 104 帧起手翻滚，泡泡弹抵达时正处于无敌帧内
      const doDodge = t === 104;
      if (doDodge) triggered = true;
      gDodge.step(
        input({
          x: t <= 104 ? 1 : 0,
          z: 0,
          run: true,
          edges: doDodge ? new Set(['dodge']) : new Set(),
        }),
      );
      if (gDodge.state.events.some((e) => e.tick === gDodge.state.tick && e.kind === 'whiff')) {
        dodgedBubble = true;
        break;
      }
    }
    assert.equal(triggered, true, '应捕捉到逼近主角的拍浪蟹泡泡弹并触发翻滚');
    assert.equal(dodgedBubble, true, '翻滚无敌帧应可干脆闪避拍浪蟹泡泡弹并记录 whiff');
    assert.equal(gDodge.state.hero.hp, hpBefore, '无敌帧躲避泡泡弹必须严格 0 掉血');
  } finally {
    gDodge.dispose();
  }
});

test('T-ISL2-015 正例2 & 反例守卫：单层破甲（2->1）仅轻反馈不提前大硬直；双层归零（1->0）触发 150-tick 破甲大硬直并在结束后恢复战斗节奏', () => {
  const hand = books['moon-two-plates'];
  const g = mount(hand, 'boss');
  const s = g.state;
  try {
    button(g, 'interact');
    assert.equal(s.boss?.id, 'crab-king');
    assert.equal(s.boss?.foeArmor?.max, CRAB_SHELL_MAX_LAYERS);
    assert.equal(s.boss?.foeArmor?.layers, 2);

    // 重放两次正面重击破壳，并推进至完整 150-tick 硬直结束边缘
    const q = replay(g, [...hand.legs, [8, 145]]);
    const receipts = q.events.filter((e) => e.armorBreak);
    assert.equal(receipts.length, 2, '应依次产生两次真实护甲击破回执（2->1 与 1->0）');

    const [firstBreak, secondBreak] = receipts;
    // 反例守卫：仅击破第 1 层（剩余 1 层）只给轻反馈，绝不提前触发 150-tick 完整破甲大硬直
    assert.deepEqual(
      [firstBreak.armorBreak?.before, firstBreak.armorBreak?.after],
      [2, 1],
      '第 1 次重击应仅剥落 1 层护甲（2 -> 1）',
    );
    assert.equal(classifyCrabArmorOutcome(firstBreak.armorBreak), 'chip');
    const firstMotion = q.motion.find((m) => m.tick === firstBreak.tick);
    assert.ok(firstMotion, '应记录第 1 层破甲同帧运动快照');
    assert.equal(
      firstMotion.foes[0].duration,
      RULE.stun,
      `仅破第 1 层护甲时硬直时长应仅为轻反馈 RULE.stun(${RULE.stun})，不得提前触发 ${CRAB_ARMOR_BREAK_STAGGER_TICKS} 帧大硬直`,
    );
    assert.ok(firstMotion.foes[0].duration < CRAB_ARMOR_BREAK_STAGGER_TICKS);

    // 正例2：第 2 层护甲归零（1 -> 0）瞬间打断动作并进入完整 150-tick（2.5s）破甲大硬直输出窗
    assert.deepEqual(
      [secondBreak.armorBreak?.before, secondBreak.armorBreak?.after],
      [1, 0],
      '第 2 次重击应将护甲归零（1 -> 0）',
    );
    assert.equal(classifyCrabArmorOutcome(secondBreak.armorBreak), 'shatter');
    const secondMotion = q.motion.find((m) => m.tick === secondBreak.tick);
    assert.equal(
      secondMotion?.foes[0].duration,
      CRAB_ARMOR_BREAK_STAGGER_TICKS,
      '双层护甲归零瞬间必须进入 150-tick 破甲大硬直窗口',
    );

    // 整个 150-tick 破甲大硬直期间：持续保持 hurt 状态、无反击伤害、不发射新泡泡弹
    const staggerFrames = q.motion.filter(
      (m) => m.tick >= secondBreak.tick && m.tick < secondBreak.tick + CRAB_ARMOR_BREAK_STAGGER_TICKS,
    );
    assert.equal(staggerFrames.length, CRAB_ARMOR_BREAK_STAGGER_TICKS);
    assert.ok(
      staggerFrames.every((m) => m.foes[0]?.state === 'hurt'),
      '150-tick 破甲大硬直期间拍浪蟹应全程保持翻壳倒地 hurt 受创态',
    );
    const heroHurtDuringStagger = q.events.filter(
      (e) =>
        e.kind === 'hurt' &&
        e.targetId === 'hero' &&
        e.tick > secondBreak.tick &&
        e.tick < secondBreak.tick + CRAB_ARMOR_BREAK_STAGGER_TICKS,
    );
    assert.equal(heroHurtDuringStagger.length, 0, '破甲大硬直期间拍浪蟹严禁反击伤人');

    // 硬直结束瞬间（tick = secondBreak.tick + 150）脱离 hurt 并恢复正常战斗节奏
    const afterStagger = q.motion.find((m) => m.tick === secondBreak.tick + CRAB_ARMOR_BREAK_STAGGER_TICKS);
    assert.ok(afterStagger && afterStagger.foes[0]?.state !== 'hurt', '150-tick 结束后应退出破甲大硬直');

    // 验证当前状态已退出破甲大硬直，且继续步进后拍浪蟹能恢复正常出招（windup/active 并再次发射 3 颗泡泡弹）
    assert.equal(isCrabArmorBrokenStagger(s, s.boss), false);
    let resumedCombat = false;
    let firedAfterRecovery = false;
    const prevMaxId = Math.max(0, ...g.journey.projectiles.map((p) => p.id));
    for (let t = 0; t < 260; t++) {
      // 保持在安全中距避免被近身连击致死，观察拍浪蟹恢复正常战斗节奏与三连发泡
      g.step(input({ x: s.hero.x > -3.4 ? -1 : 0, z: s.hero.z < 1.2 ? 1 : 0 }));
      if (s.boss?.phase === 'windup' || s.boss?.phase === 'active') resumedCombat = true;
      const freshBubbles = g.journey.projectiles.filter(
        (p) => p.kind === 'bubble' && p.source === 'crab-king' && !p.reflected && p.id > prevMaxId,
      );
      if (freshBubbles.length === CRAB_BUBBLE_VOLLEY.count) {
        assert.equal(inspectCrabBubbleVolley(freshBubbles).uniformSpacing, true);
        firedAfterRecovery = true;
        break;
      }
    }
    assert.equal(resumedCombat, true, '破甲大硬直结束后拍浪蟹应恢复正常攻防状态机');
    assert.equal(firedAfterRecovery, true, '恢复正常节奏后拍浪蟹应能再次施放三连泡泡弹');
  } finally {
    g.dispose();
  }
});

test('T-ISL2-015 破甲窗口实时查询：双层破甲大硬直期间 isCrabArmorBrokenStagger 为 true 且不产生新泡泡弹', () => {
  const hand = books['moon-two-plates'];
  const g = mount(hand, 'boss');
  const s = g.state;
  try {
    button(g, 'interact');
    // 执行至双层破甲完成（hand.legs 刚好在第二次重击后不久）
    replay(g, hand.legs);
    assert.equal(s.boss?.foeArmor?.layers, 0);
    assert.equal(isCrabArmorBrokenStagger(s, s.boss), true, '双层破甲后大硬直期内 isCrabArmorBrokenStagger 必须为 true');
    assert.equal(s.cue, null, '破甲大硬直瞬间必须打断当前招式预警 cue');

    const maxBubbleIdBefore = Math.max(
      0,
      ...g.journey.projectiles.filter((q) => q.source === 'crab-king').map((q) => q.id),
    );
    const remaining = (s.moonCrackedUntil ?? s.tick) - s.tick;
    assert.ok(remaining > 0 && remaining <= CRAB_ARMOR_BREAK_STAGGER_TICKS);

    for (let i = 0; i < remaining; i++) {
      assert.equal(isCrabArmorBrokenStagger(s, s.boss), true);
      g.step(input());
      const newBubbles = g.journey.projectiles.filter(
        (q) => q.source === 'crab-king' && q.id > maxBubbleIdBefore,
      );
      assert.equal(newBubbles.length, 0, '破甲大硬直窗口内严禁新发射泡泡弹');
    }
    assert.equal(isCrabArmorBrokenStagger(s, s.boss), false, '大硬直倒计时归零后 isCrabArmorBrokenStagger 应立即恢复为 false');
  } finally {
    g.dispose();
  }
});
