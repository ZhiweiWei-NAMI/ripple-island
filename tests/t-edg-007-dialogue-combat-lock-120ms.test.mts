import test from 'node:test';
import assert from 'node:assert/strict';
import { CampaignGame } from '../src/game/campaign.ts';
import { Controls } from '../src/game/input.ts';
import { readyPhysics } from '../src/game/physics.ts';
import type { Cmd, Frame } from '../src/game/simulation.ts';
import {
  KEEPER_LOCKED_COMBAT_ACTIONS,
  KEEPER_RECOVERY_MS,
  KEEPER_RECOVERY_TICKS,
  advanceKeeperSpeech,
  cancelKeeperReading,
  closeKeeperSpeech,
  isKeeperCombatLocked,
  keeperCombatLockRemainingMs,
  keeperLockGeneration,
  keeperSpeech,
  protectKeeperInput,
  speakAtTrade,
} from '../src/game/npc-dialogue.ts';
import { button, goSite, input } from './route-tools.ts';

await readyPhysics();

function makeCombatFrame(edges: Cmd[] = [], held: Partial<Pick<Frame, 'heldAttack' | 'heldGuard' | 'heldDodge'>> = {}) {
  return {
    x: 0,
    z: 0,
    run: false,
    heldAttack: false,
    heldGuard: false,
    heldDodge: false,
    ...held,
    edges: new Set<Cmd>(edges),
  };
}

function withMockWindow(fn: (emitKey: (code: string, repeat?: boolean) => void) => void) {
  const g = globalThis as Record<string, unknown>;
  const prevWindow = g.window;
  const prevInput = g.HTMLInputElement;
  const prevTextArea = g.HTMLTextAreaElement;
  const prevButton = g.HTMLButtonElement;
  if (!g.HTMLInputElement) g.HTMLInputElement = class {};
  if (!g.HTMLTextAreaElement) g.HTMLTextAreaElement = class {};
  if (!g.HTMLButtonElement) g.HTMLButtonElement = class {};
  const listeners = new Map<string, Set<(e: unknown) => void>>();
  g.window = {
    addEventListener(type: string, cb: (e: unknown) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(cb);
    },
    removeEventListener(type: string, cb: (e: unknown) => void) {
      listeners.get(type)?.delete(cb);
    },
  };
  try {
    fn((code: string, repeat = false) => {
      for (const cb of listeners.get('keydown') ?? []) {
        cb({
          code,
          repeat,
          altKey: false,
          ctrlKey: false,
          metaKey: false,
          defaultPrevented: false,
          target: null,
          preventDefault() {},
        });
      }
    });
  } finally {
    if (prevWindow === undefined) delete g.window; else g.window = prevWindow;
    if (prevInput === undefined) delete g.HTMLInputElement; else g.HTMLInputElement = prevInput;
    if (prevTextArea === undefined) delete g.HTMLTextAreaElement; else g.HTMLTextAreaElement = prevTextArea;
    if (prevButton === undefined) delete g.HTMLButtonElement; else g.HTMLButtonElement = prevButton;
  }
}

test('T-EDG-007 正例1：动森风对话气泡开启期间锁定全部普攻/蓄力/技能/闪避，仅保留翻页且零误挥刀', () => {
  const g = new CampaignGame('low');
  const s = g.state;
  try {
    g.start();
    goSite(g, 'trade');
    button(g, 'interact');
    const line = keeperSpeech(s);
    assert.ok(line && line.pages.length >= 2, '应在 NPC 处打开动森风多页对话气泡');
    assert.equal(KEEPER_RECOVERY_MS, 120);
    assert.deepEqual([...KEEPER_LOCKED_COMBAT_ACTIONS], ['attack', 'guard', 'dodge']);
    assert.equal(isKeeperCombatLocked(s), true);
    assert.equal(keeperCombatLockRemainingMs(s), 120);

    // 1) 对话期间在模拟步中连按普攻、蓄力按住、格挡、闪避，均应被锁定，不触发任何挥刀/蓄力/闪避
    const actionIdBefore = s.hero.actionId;
    for (let i = 0; i < 6; i++) {
      g.step(
        makeCombatFrame(['attack', 'guard', 'dodge'], {
          heldAttack: true,
          heldGuard: true,
          heldDodge: true,
        }),
      );
      assert.equal(s.hero.phase, 'idle', '对话期间角色不得进入挥刀/蓄力/格挡/闪避动作阶段');
      assert.equal(s.hero.actionId, actionIdBefore, '对话期间不得提交新的战斗动作 ID');
    }
    assert.equal(
      s.events.filter((e) => e.kind === 'swing' || e.kind === 'dodge').length,
      0,
      '对话期间不得产生任何挥刀或闪避战斗事件',
    );

    // 2) Controls 输入控制器层：键盘 J/K/L 与触控战斗键在对话期间全部被拦截，E 翻页正常放行
    withMockWindow((emitKey) => {
      let paused = 0;
      const controls = new Controls(
        () => true,
        () => {},
        () => {
          paused++;
        },
        () => cancelKeeperReading(s),
        () => isKeeperCombatLocked(s),
      );
      try {
        emitKey('KeyJ'); // attack
        emitKey('KeyK'); // guard / skill
        emitKey('Space'); // dodge
        controls.press('attack', 'touch');
        controls.press('guard', 'touch');
        controls.press('dodge', 'touch');
        controls.press('interact', 'touch');
        const frame = controls.frame();
        assert.equal(frame.edges.has('attack'), false, '对话期间普攻边沿应被拦截');
        assert.equal(frame.edges.has('guard'), false, '对话期间格挡/技能边沿应被拦截');
        assert.equal(frame.edges.has('dodge'), false, '对话期间闪避边沿应被拦截');
        assert.equal(frame.edges.has('interact'), true, '对话期间翻页/确认输入必须保留');
        assert.equal(paused, 0);
      } finally {
        controls.dispose();
      }
    });

    // 3) 翻页仍可正常推进直至结束，且全程无挥刀
    while (keeperSpeech(s)) {
      button(g, 'interact');
    }
    assert.equal(keeperSpeech(s), null, '翻至末页后对话气泡应正常关闭');
    assert.equal(
      s.events.filter((e) => e.kind === 'swing' || e.kind === 'dodge').length,
      0,
      '翻页结束对话时不得误挥刀',
    );
  } finally {
    g.dispose();
  }
});

test('T-EDG-007 正例2：关闭气泡后 0–119ms 内继续拦截战斗输入，满 120ms 后自动恢复正常挥刀', () => {
  const g = new CampaignGame('low');
  const s = g.state;
  try {
    g.start();
    goSite(g, 'trade');
    button(g, 'interact');
    assert.ok(keeperSpeech(s));

    // A) 精确毫秒时间窗验证（0ms..119ms 锁定，>=120ms 恢复）
    const tClose = 2000;
    closeKeeperSpeech(s, tClose);
    assert.equal(keeperSpeech(s), null);

    for (const offset of [0, 16, 50, 100, 119]) {
      const now = tClose + offset;
      assert.equal(isKeeperCombatLocked(s, now), true, `关闭后 ${offset}ms 必须保持战斗锁定`);
      assert.equal(keeperCombatLockRemainingMs(s, now), 120 - offset);
      const frame = makeCombatFrame(['attack', 'guard', 'dodge'], { heldAttack: true });
      assert.equal(protectKeeperInput(s, frame, false, now), true);
      assert.equal(frame.edges.has('attack'), false);
      assert.equal(frame.edges.has('guard'), false);
      assert.equal(frame.edges.has('dodge'), false);
      assert.equal(frame.heldAttack, false);
    }

    // 满 120ms 后自动恢复（需松开曾被吞掉的按键后重新按下）
    assert.equal(isKeeperCombatLocked(s, tClose + 120), false, '关闭满 120ms 必须解除锁定');
    assert.equal(keeperCombatLockRemainingMs(s, tClose + 120), 0);
    // 先送一帧松开状态重置 heldMask
    protectKeeperInput(s, makeCombatFrame([], { heldAttack: false }), false, tClose + 120);
    const unlockedFrame = makeCombatFrame(['attack'], { heldAttack: true });
    assert.equal(protectKeeperInput(s, unlockedFrame, false, tClose + 120), false);
    assert.equal(unlockedFrame.edges.has('attack'), true, '满 120ms 后普攻输入应立即恢复');
    assert.equal(unlockedFrame.heldAttack, true);

    // B) 60Hz 真实 CampaignGame 端到端验证：关闭后 0..7 tick (<120ms) 连按普攻严格 0 挥刀，第 8 tick (>=120ms) 恢复挥刀
    button(g, 'interact');
    assert.ok(keeperSpeech(s));
    while (keeperSpeech(s)) {
      advanceKeeperSpeech(s);
    }
    assert.equal(keeperSpeech(s), null);
    const swingsBefore = s.events.filter((e) => e.kind === 'swing').length;

    // 8 ticks at 60Hz: ticks 0..7 cover 0ms..116.7ms (<120ms)
    assert.equal(KEEPER_RECOVERY_TICKS, 8);
    for (let i = 0; i < KEEPER_RECOVERY_TICKS; i++) {
      assert.equal(isKeeperCombatLocked(s), true, `关闭后第 ${i} tick 仍应处于 120ms 冷却窗内`);
      g.step(makeCombatFrame(['attack'], { heldAttack: false }));
      assert.equal(
        s.events.filter((e) => e.kind === 'swing').length,
        swingsBefore,
        `关闭后第 ${i} tick 连按普攻严禁误挥刀`,
      );
    }

    // 冷却窗结束（tick >= guardUntil，>= 120ms）后，普攻正常出刀
    assert.equal(isKeeperCombatLocked(s), false, '满 120ms（8 ticks）后应自动恢复战斗输入');
    g.step(makeCombatFrame(['attack'], { heldAttack: false }));
    assert.equal(
      s.events.filter((e) => e.kind === 'swing').length,
      swingsBefore + 1,
      '满 120ms 后普攻应正常触发挥刀',
    );
  } finally {
    g.dispose();
  }
});

test('T-EDG-007 额外守卫：Esc 关闭气泡时同步清空预缓冲战斗边沿，防止退场帧残留误挥刀', () => {
  const g = new CampaignGame('low');
  const s = g.state;
  try {
    g.start();
    goSite(g, 'trade');
    button(g, 'interact');
    assert.ok(keeperSpeech(s));

    withMockWindow((emitKey) => {
      const controls = new Controls(
        () => true,
        () => {},
        () => {},
        () => cancelKeeperReading(s),
        () => isKeeperCombatLocked(s),
      );
      try {
        // 先在未锁定时人为压入攻击边沿或通过 press 尝试压入，再按 Escape 退出对话
        controls.press('interact', 'touch');
        controls.press('attack', 'touch');
        emitKey('Escape');
        assert.equal(keeperSpeech(s), null, 'Escape 应关闭当前对话气泡');
        assert.equal(isKeeperCombatLocked(s), true, 'Escape 关闭后应进入 120ms 防误挥刀冷却窗');
        const frame = controls.frame();
        assert.equal(frame.edges.has('attack'), false, 'Escape 退出帧不得残留 attack 边沿');
        assert.equal(frame.edges.has('interact'), false, 'Escape 退出帧不得残留 interact 边沿');
      } finally {
        controls.dispose();
      }
    });
  } finally {
    g.dispose();
  }
});

test('T-EDG-007 反例守卫：关闭后 120ms 内再次打开新对话，立即重新锁定并失效旧恢复计时器', () => {
  const g = new CampaignGame('low');
  const s = g.state;
  try {
    g.start();
    goSite(g, 'trade');
    const site = g.journey.island === 'morning-moss' ? { x: s.hero.x, z: s.hero.z } : { x: 0, z: 0 };

    // 1) 打开第一段对话并关闭，启动 120ms 恢复计时（t=1000ms -> 原定 1120ms 解锁）
    speakAtTrade(s, 'morning-moss', site, null, 0, 'first');
    const gen1 = keeperLockGeneration(s);
    assert.equal(isKeeperCombatLocked(s, 1000), true);
    closeKeeperSpeech(s, 1000);
    assert.equal(isKeeperCombatLocked(s, 1050), true);

    // 2) 仅过 50ms（<120ms）重新打开第二段对话，旧计时器必须立即失效且世代号递增
    speakAtTrade(s, 'morning-moss', site, null, 0, 'repeat');
    const gen2 = keeperLockGeneration(s);
    assert.ok(gen2 > gen1, '重开对话必须递增 lockGeneration 以失效旧恢复计时器');

    // 3) 即使时间跨过旧的 1120ms 解锁点，只要新对话仍开启，战斗输入绝对不能被旧计时器误解锁
    for (const now of [1119, 1120, 1150, 1300]) {
      assert.equal(isKeeperCombatLocked(s, now), true, `新对话开启期间 t=${now}ms 严禁被旧计时器提前解锁`);
      const frame = makeCombatFrame(['attack', 'guard', 'dodge'], { heldAttack: true });
      assert.equal(protectKeeperInput(s, frame, false, now), true);
      assert.equal(frame.edges.size, 0);
      assert.equal(frame.heldAttack, false);
    }

    // 4) 关闭第二段对话（t=1300ms）后，必须重新完整等待 120ms（至 1420ms）才能恢复
    closeKeeperSpeech(s, 1300);
    assert.equal(isKeeperCombatLocked(s, 1350), true);
    assert.equal(isKeeperCombatLocked(s, 1419), true);
    assert.equal(isKeeperCombatLocked(s, 1420), false, '第二段对话关闭满 120ms 后才应恢复战斗输入');

    // 5) 真实 60Hz 步进验证：关闭后 3 tick (<120ms) 重开，跨过旧 8 tick 边界仍严禁挥刀
    button(g, 'interact');
    assert.ok(keeperSpeech(s));
    closeKeeperSpeech(s);
    for (let i = 0; i < 3; i++) g.step(input());
    assert.equal(isKeeperCombatLocked(s), true);
    button(g, 'interact'); // 120ms 内重开新气泡
    assert.ok(keeperSpeech(s), '120ms 内重开对话应成功进入新会话');
    const swingsBefore = s.events.filter((e) => e.kind === 'swing').length;
    for (let i = 0; i < 10; i++) {
      g.step(makeCombatFrame(['attack'], { heldAttack: true }));
      assert.equal(
        s.events.filter((e) => e.kind === 'swing').length,
        swingsBefore,
        '跨过旧恢复点时新对话仍开启，严禁提前解锁误挥刀',
      );
    }
  } finally {
    g.dispose();
  }
});
