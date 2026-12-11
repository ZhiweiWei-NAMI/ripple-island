import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import {
  breakFlashAge,
  createBreakReadyGate,
  heldBreak,
  readyBreakAge,
} from "../src/fx/break-charge.ts";
import { createBreakInk } from "../src/fx/break-ink.ts";
import type { SkillInk } from "../src/fx/frame-ink.ts";
import type { ControlFrame, Feedback } from "../src/game/contract.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

const fixtureBook = JSON.parse(
  readFileSync(
    new URL("./fixtures/earned-break-wind-gate.json", import.meta.url),
    "utf8",
  ),
);

const LATCH_FLASH_HEX = "#fff3c5";

function createGame() {
  const g = new CampaignGame("low");
  assert.ok(g.load(fixtureBook));
  g.start();
  assert.ok(g.journey.skills.includes("break"));
  g.state.hero.stamina = g.state.hero.maxStamina;
  return g;
}

function sampleFlashPrimitives(
  g: CampaignGame,
  breakInk: ReturnType<typeof createBreakInk>,
) {
  const held = heldBreak(g);
  const flashAge = breakFlashAge(g, held);
  let latchDraws = 0;
  let totalDraws = 0;
  const spy: SkillInk = {
    reset() {},
    tri(_a, _b, _c, hex) {
      totalDraws++;
      if (hex === LATCH_FLASH_HEX) latchDraws++;
    },
    quad(_a, _b, _c, _d, hex) {
      totalDraws++;
      if (hex === LATCH_FLASH_HEX) latchDraws++;
    },
    flush() {},
    dispose() {},
  };
  const h = g.state.hero;
  breakInk.charge(
    spy,
    h,
    held,
    flashAge,
    { X: new Vector3(1, 0, 0), Y: new Vector3(0, 1, 0), N: new Vector3(0, 0, 1) },
    false,
    false,
  );
  return { held, flashAge, latchDraws, totalDraws };
}

function stepAndSample(
  g: CampaignGame,
  frame: ControlFrame,
  gate: ReturnType<typeof createBreakReadyGate>,
  breakInk: ReturnType<typeof createBreakInk>,
  seenEvents: Map<number, Feedback>,
) {
  g.step(frame);
  for (const e of g.state.events) seenEvents.set(e.id, e);
  const { held, flashAge, latchDraws, totalDraws } = sampleFlashPrimitives(
    g,
    breakInk,
  );
  const readyAge = readyBreakAge(g, held);
  const audioCueTick = gate(g, held);
  return {
    tick: g.state.tick,
    phase: g.state.hero.phase,
    held,
    readyAge,
    flashAge,
    latchDraws,
    totalDraws,
    audioCueTick,
  };
}

test("T-CHK-018 正例 1：蓄力第 1..22 帧不提前触发；恰好满 23 帧当帧单次触发蓄满闪光 + 提示音，持续按住绝不连环重播", () => {
  const g = createGame();
  const gate = createBreakReadyGate();
  const breakInk = createBreakInk();
  const events = new Map<number, Feedback>();

  try {
    const audioCueTicks: number[] = [];
    const flashStartFrames: number[] = [];

    // 第 1..22 帧：持续按住蓄力键，处于蓄力态但未满蓄
    for (let f = 1; f <= 22; f++) {
      const sample = stepAndSample(
        g,
        input({
          heldAttack: true,
          edges: new Set(f === 1 ? ["attack"] : []),
        }),
        gate,
        breakInk,
        events,
      );
      assert.deepEqual(sample.held, {
        heldTicks: f,
        readyTicks: 23,
        ready: false,
      });
      assert.equal(sample.readyAge, -1, `第 ${f} 帧不应进入满蓄态`);
      assert.equal(sample.flashAge, -1, `第 ${f} 帧不应提前触发蓄满闪光`);
      assert.equal(sample.latchDraws, 0, `第 ${f} 帧不应绘制蓄满闪光星芒`);
      assert.equal(sample.audioCueTick, null, `第 ${f} 帧不应提前播放蓄满提示音`);
    }

    // 恰好抵达第 23 帧：当帧立刻单次触发高对比蓄满闪光 + heavy-ready 提示音
    const frame23 = stepAndSample(
      g,
      input({ heldAttack: true }),
      gate,
      breakInk,
      events,
    );
    assert.deepEqual(frame23.held, {
      heldTicks: 23,
      readyTicks: 23,
      ready: true,
    });
    assert.equal(frame23.phase, "charge");
    assert.equal(frame23.readyAge, 0, "第 23 帧 readyAge 必须恰好为 0");
    assert.equal(frame23.flashAge, 0, "第 23 帧 flashAge 必须恰好为 0");
    assert.ok(
      frame23.latchDraws >= 7,
      `第 23 帧必须绘制高对比蓄满闪光星芒，实际=${frame23.latchDraws}`,
    );
    assert.equal(
      frame23.audioCueTick,
      frame23.tick,
      "第 23 帧必须精准触发一次 heavy-ready 提示音",
    );
    audioCueTicks.push(frame23.audioCueTick);
    flashStartFrames.push(23);

    // 第 24..45 帧：继续按住维持满蓄，提示音绝不连环重播，闪光在 7 帧窗口后自然收束
    for (let f = 24; f <= 45; f++) {
      const sample = stepAndSample(
        g,
        input({ heldAttack: true }),
        gate,
        breakInk,
        events,
      );
      assert.equal(sample.held?.ready, true);
      assert.equal(sample.held?.heldTicks, f);
      assert.equal(
        sample.audioCueTick,
        null,
        `持续按住第 ${f} 帧绝不可重复触发蓄满提示音`,
      );
      if (f <= 29) {
        assert.equal(sample.flashAge, f - 23);
        assert.ok(sample.latchDraws >= 7, `闪光窗口第 ${f} 帧应持续可见`);
      } else {
        assert.equal(sample.latchDraws, 0, `第 ${f} 帧闪光窗结束后应收束归零`);
      }
    }

    assert.equal(audioCueTicks.length, 1, "单次满蓄全程只应播放 1 次提示音");
    assert.deepEqual(flashStartFrames, [23]);
  } finally {
    g.dispose();
  }
});

test("T-CHK-018 正例 2：满蓄释放后再次重新蓄力，二次满 23 帧正常重新触发闪光与提示音", () => {
  const g = createGame();
  const gate = createBreakReadyGate();
  const breakInk = createBreakInk();
  const events = new Map<number, Feedback>();

  try {
    // 第一次蓄满 23 帧
    let firstAudioTick: number | null = null;
    for (let f = 1; f <= 23; f++) {
      const s = stepAndSample(
        g,
        input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
        gate,
        breakInk,
        events,
      );
      if (s.audioCueTick !== null) firstAudioTick = s.audioCueTick;
    }
    assert.ok(firstAudioTick !== null, "第一次满 23 帧必须触发提示音");

    // 松手释放重击并等待收招、补满体力
    for (let i = 0; i < 40; i++) {
      stepAndSample(g, input({}), gate, breakInk, events);
    }
    const heavyStartsAfterFirst = [...events.values()].filter(
      (e) => e.kind === "heavy-start",
    );
    assert.equal(heavyStartsAfterFirst.length, 1, "第一次满蓄松手应触发 heavy-start");
    assert.equal(g.chargeStatus, null);
    g.state.hero.stamina = g.state.hero.maxStamina;

    // 第二次重新蓄力 23 帧
    let secondAudioTick: number | null = null;
    for (let f = 1; f <= 23; f++) {
      const s = stepAndSample(
        g,
        input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
        gate,
        breakInk,
        events,
      );
      if (f < 23) {
        assert.equal(s.audioCueTick, null, `第二次蓄力第 ${f} 帧不应提前播音`);
        assert.equal(s.latchDraws, 0, `第二次蓄力第 ${f} 帧不应提前闪光`);
      } else {
        assert.equal(s.flashAge, 0, "第二次满 23 帧必须重新触发闪光");
        assert.ok(s.latchDraws >= 7, "第二次满 23 帧必须绘制高对比蓄满闪光");
        assert.equal(s.audioCueTick, s.tick, "第二次满 23 帧必须重新触发提示音");
        secondAudioTick = s.audioCueTick;
      }
    }
    assert.ok(
      secondAudioTick !== null && secondAudioTick > firstAudioTick!,
      "二次蓄力满 23 帧必须以新 tick 再次触发提示音",
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-018 负例 1：蓄力不足 23 帧（第 10 帧 / 第 22 帧）提前松手，绝不触发蓄满闪光或提示音", () => {
  for (const earlyTicks of [10, 22]) {
    const g = createGame();
    const gate = createBreakReadyGate();
    const breakInk = createBreakInk();
    const events = new Map<number, Feedback>();

    try {
      for (let f = 1; f <= earlyTicks; f++) {
        const s = stepAndSample(
          g,
          input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
          gate,
          breakInk,
          events,
        );
        assert.equal(s.latchDraws, 0, `按住 ${earlyTicks} 帧场景第 ${f} 帧不应闪光`);
        assert.equal(s.audioCueTick, null, `按住 ${earlyTicks} 帧场景第 ${f} 帧不应播音`);
      }
      // 提前松手后继续推进 15 帧
      for (let i = 0; i < 15; i++) {
        const s = stepAndSample(g, input({}), gate, breakInk, events);
        assert.equal(s.flashAge, -1);
        assert.equal(s.latchDraws, 0);
        assert.equal(s.audioCueTick, null);
      }
      const heavyStarts = [...events.values()].filter(
        (e) => e.kind === "heavy-start",
      );
      assert.equal(heavyStarts.length, 0, `按住 ${earlyTicks} 帧提前松手不应触发重击`);
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-018 负例 2：蓄力第 15 帧中途翻滚/闪避打断，即使继续按住攻击键也绝不误触发闪光或提示音", () => {
  const g = createGame();
  const gate = createBreakReadyGate();
  const breakInk = createBreakInk();
  const events = new Map<number, Feedback>();

  try {
    // 先蓄力 14 帧
    for (let f = 1; f <= 14; f++) {
      const s = stepAndSample(
        g,
        input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
        gate,
        breakInk,
        events,
      );
      assert.equal(s.held?.heldTicks, f);
      assert.equal(s.audioCueTick, null);
      assert.equal(s.latchDraws, 0);
    }

    // 第 15 帧按下翻滚/闪避，同时保持 heldAttack = true
    const dodgeFrame = stepAndSample(
      g,
      input({ heldAttack: true, edges: new Set(["dodge"]) }),
      gate,
      breakInk,
      events,
    );
    assert.equal(dodgeFrame.phase, "dodge", "第 15 帧应进入翻滚态");
    assert.equal(dodgeFrame.held, null, "翻滚打断当帧蓄力状态必须立刻归零");
    assert.equal(dodgeFrame.latchDraws, 0);
    assert.equal(dodgeFrame.audioCueTick, null);

    // 翻滚期间及结束后仍持续按住攻击键 35 帧：绝不能悄悄累积到 23 帧并误触发闪光或提示音
    for (let i = 0; i < 35; i++) {
      const s = stepAndSample(
        g,
        input({ heldAttack: true }),
        gate,
        breakInk,
        events,
      );
      assert.equal(s.held, null, `打断后未松手重按第 ${i + 1} 帧不应重新累计蓄力`);
      assert.equal(s.flashAge, -1);
      assert.equal(s.latchDraws, 0);
      assert.equal(s.audioCueTick, null);
    }

    // 松开攻击键 1 帧后再重新蓄满 23 帧，应恢复正常触发
    stepAndSample(g, input({}), gate, breakInk, events);
    g.state.hero.stamina = g.state.hero.maxStamina;
    let recoveredCue: number | null = null;
    for (let f = 1; f <= 23; f++) {
      const s = stepAndSample(
        g,
        input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
        gate,
        breakInk,
        events,
      );
      if (f === 23) {
        assert.equal(s.flashAge, 0);
        assert.ok(s.latchDraws >= 7);
        recoveredCue = s.audioCueTick;
      }
    }
    assert.ok(recoveredCue !== null, "松手后重新完整蓄力 23 帧应正常触发提示音");
  } finally {
    g.dispose();
  }
});

test("T-CHK-018 负例 3：蓄力中途受击硬直（未满蓄第 15 帧 & 满蓄第 23 帧）均立刻清零蓄力，绝不误触发或残留重击", () => {
  // 场景 A：第 15 帧未满蓄时受击进入 hurt，持续按住攻击键通过硬直后 30 帧仍不误触发
  {
    const g = createGame();
    const gate = createBreakReadyGate();
    const breakInk = createBreakInk();
    const events = new Map<number, Feedback>();
    try {
      for (let f = 1; f <= 15; f++) {
        stepAndSample(
          g,
          input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
          gate,
          breakInk,
          events,
        );
      }
      // 模拟受击进入 hurt 硬直
      g.state.hero.phase = "hurt";
      g.state.hero.phaseT = 0;
      g.state.hero.phaseDuration = 12;

      for (let i = 0; i < 40; i++) {
        const s = stepAndSample(
          g,
          input({ heldAttack: true }),
          gate,
          breakInk,
          events,
        );
        assert.equal(s.held, null, `受击打断后第 ${i + 1} 帧不应继续累计蓄力`);
        assert.equal(s.flashAge, -1);
        assert.equal(s.latchDraws, 0);
        assert.equal(s.audioCueTick, null);
      }
    } finally {
      g.dispose();
    }
  }

  // 场景 B：满蓄第 23 帧后受击进入 hurt，立刻清空蓄满状态与 chargeAim，松手后不误发 heavy-start
  {
    const g = createGame();
    const gate = createBreakReadyGate();
    const breakInk = createBreakInk();
    const events = new Map<number, Feedback>();
    try {
      for (let f = 1; f <= 23; f++) {
        stepAndSample(
          g,
          input({ heldAttack: true, edges: new Set(f === 1 ? ["attack"] : []) }),
          gate,
          breakInk,
          events,
        );
      }
      assert.equal(g.chargeStatus?.ready, true);
      assert.ok(g.state.chargeAim !== null);

      g.state.hero.phase = "hurt";
      g.state.hero.phaseT = 0;
      g.state.hero.phaseDuration = 12;

      const hurtSample = stepAndSample(
        g,
        input({ heldAttack: true }),
        gate,
        breakInk,
        events,
      );
      assert.equal(hurtSample.held, null, "满蓄后受击当帧蓄力态必须立刻清零");
      assert.equal(g.state.chargeAim, null, "满蓄后受击当帧 chargeAim 必须清零");
      assert.equal(hurtSample.audioCueTick, null);

      // 松手后推进 20 帧，绝不误触发 heavy-start
      for (let i = 0; i < 20; i++) {
        stepAndSample(g, input({}), gate, breakInk, events);
      }
      const heavyStarts = [...events.values()].filter(
        (e) => e.kind === "heavy-start",
      );
      assert.equal(heavyStarts.length, 0, "满蓄被受击打断后松手绝不可误触发 heavy-start");
    } finally {
      g.dispose();
    }
  }
});
