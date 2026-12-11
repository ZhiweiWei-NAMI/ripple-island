import test from "node:test";
import assert from "node:assert/strict";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { recoveryInputLife } from "../src/game/action-buffer.ts";
import { keeperSpeech } from "../src/game/npc-dialogue.ts";
import { RULE } from "../src/game/contract.ts";
import type { Cmd } from "../src/game/simulation.ts";
import { button, goSite, input } from "./route-tools.ts";

await readyPhysics();

function enterArena() {
  const g = new CampaignGame("low");
  g.start();
  goSite(g, "skirmish");
  button(g, "interact");
  assert.equal(g.journey.region, "arena");
  return g;
}

function makeRecorder(g: CampaignGame) {
  const s = g.state;
  const origin = s.tick;
  const seen = new Set<number>();
  const events: Array<(typeof s.events)[number] & { rel: number }> = [];

  const step = (opts: { j?: boolean; k?: boolean; e?: boolean; x?: number; z?: number } = {}) => {
    const edges = new Set<Cmd>();
    if (opts.j) edges.add("attack");
    if (opts.k) edges.add("dodge");
    if (opts.e) edges.add("interact");
    g.step(
      input({
        x: opts.x ?? 0,
        z: opts.z ?? 0,
        heldAttack: false,
        heldDodge: false,
        edges,
      }),
    );
    for (const ev of s.events) {
      if (ev.tick >= origin && !seen.has(ev.id)) {
        seen.add(ev.id);
        events.push({ ...ev, rel: ev.tick - origin });
      }
    }
  };

  return {
    step,
    events,
    heroSwings: () =>
      events
        .filter((e) => e.source === "hero" && e.kind === "swing")
        .map((e) => e.rel),
    heroDodges: () =>
      events
        .filter((e) => e.source === "hero" && e.kind === "dodge")
        .map((e) => e.rel),
  };
}

test("T-CHK-009 正例 1：收招末尾缓冲窗口内（第 20..24 帧 / 第 44..48 帧）按 J，1→2→3 完整无缝连段零吞键", () => {
  // 逐帧验证收招末尾 5 帧缓冲窗（t=20..24）每一帧按下 J 均精准在第 25 帧衔接第 2 击，
  // 且第 2 击收招末尾窗口（t=44..48）按 J 精准在第 49 帧衔接第 3 击。
  for (const offset of [0, 1, 2, 3, 4]) {
    const tap2 = 20 + offset;
    const tap3 = 44 + offset;
    const g = enterArena();
    try {
      const rec = makeRecorder(g);
      for (let t = 1; t <= 76; t++) {
        rec.step({ j: t === 1 || t === tap2 || t === tap3 });
      }
      assert.deepEqual(
        rec.heroSwings(),
        [1, 1 + RULE.heroAttack, 1 + RULE.heroAttack * 2],
        `收招末尾偏移 +${offset}（tap2=${tap2}, tap3=${tap3}）应无缝衔接 1→2→3 三段连击`,
      );
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-009 正例 2：单次缓冲触发后立即消耗不误连发两段；过早按下（窗口外）不误触发延迟攻击", () => {
  // 场景 A：第 1 击末尾缓冲窗仅按一次 J，严格只连出第 2 击，不会误连第 3 击
  {
    const g = enterArena();
    try {
      const rec = makeRecorder(g);
      for (let t = 1; t <= 80; t++) {
        rec.step({ j: t === 1 || t === 21 });
      }
      assert.deepEqual(
        rec.heroSwings(),
        [1, 25],
        "单次缓冲按键触发第 2 击后必须立即清空，绝不可误连发第 3 击",
      );
    } finally {
      g.dispose();
    }
  }

  // 场景 B：在第 1 击过早帧（t=10 / t=15 / t=19，均在 cutInputTail=6 窗口外）按 J，不误触发延迟第 2 击
  for (const earlyTick of [10, 15, 19]) {
    const g = enterArena();
    try {
      const rec = makeRecorder(g);
      for (let t = 1; t <= 60; t++) {
        rec.step({ j: t === 1 || t === earlyTick });
      }
      assert.deepEqual(
        rec.heroSwings(),
        [1],
        `过早帧 t=${earlyTick} 按 J 处于缓冲窗口外，绝不应误触发延迟第 2 击`,
      );
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-009 负例 1：缓冲普攻后进入翻滚（dodge），残留普攻缓冲立即清空，翻滚结束绝不自动乱挥刀", () => {
  const g = enterArena();
  try {
    const rec = makeRecorder(g);
    for (let t = 1; t <= 65; t++) {
      // t=1 第 1 击；t=20 末尾写入普攻缓冲；t=21 翻滚打断
      rec.step({
        j: t === 1 || t === 20,
        k: t === 21,
        x: t === 21 ? -1 : 0,
      });
    }
    assert.deepEqual(rec.heroDodges(), [21], "第 21 帧应正常执行翻滚");
    assert.deepEqual(
      rec.heroSwings(),
      [1],
      "翻滚必须清空残留普攻缓冲，翻滚结束后绝不可自动乱挥刀",
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-009 负例 2：受击硬直（hurt）期间按 J 或受击打断残留缓冲，恢复后绝不自动乱挥刀", () => {
  // 单元测试：recoveryInputLife 在 hurt / dead / rest 态下对 attack 严格返回 0
  const g = enterArena();
  try {
    const h = g.state.hero;
    for (const blockedPhase of ["hurt", "dead", "rest"] as const) {
      h.phase = blockedPhase;
      h.phaseT = 10;
      h.phaseDuration = 12;
      assert.equal(
        recoveryInputLife(h, "attack"),
        0,
        `${blockedPhase} 态下按 J 绝不可写入普攻缓冲`,
      );
    }
  } finally {
    g.dispose();
  }

  // 端到端场景：第 1 击后进入受击硬直（17 帧），在硬直末尾（剩余 3 帧）按 J，恢复后 30 帧内 0 乱挥刀
  {
    const g2 = enterArena();
    try {
      const rec = makeRecorder(g2);
      // t=1 发起第 1 击
      rec.step({ j: true });
      for (let t = 2; t <= 19; t++) rec.step();
      // t=20 写入普攻缓冲
      rec.step({ j: true });
      // 模拟主角立刻受击进入 hurt 硬直（持续 17 帧）
      g2.state.hero.phase = "hurt";
      g2.state.hero.phaseT = 0;
      g2.state.hero.phaseDuration = 17;

      // 在 hurt 硬直最后 3 帧内再次按 J，随后等待硬直结束并继续观察 30 帧
      for (let i = 1; i <= 47; i++) {
        rec.step({ j: i === 15 });
      }
      assert.deepEqual(
        rec.heroSwings(),
        [1],
        "受击硬直及硬直末尾按 J 均不可在恢复后自动乱挥刀",
      );
    } finally {
      g2.dispose();
    }
  }
});

test("T-CHK-009 负例 3：进入暂停态或 NPC 对话弹窗时清空残留普攻缓冲，恢复后绝不自动乱挥刀", () => {
  // 场景 A：暂停态清空残留普攻缓冲
  {
    const g = enterArena();
    try {
      const rec = makeRecorder(g);
      rec.step({ j: true });
      for (let t = 2; t <= 19; t++) rec.step();
      // t=20 末尾窗口写入普攻缓冲
      rec.step({ j: true });
      g.pause(true);
      for (let i = 0; i < 6; i++) rec.step({ j: i === 2 });
      g.pause(false);
      for (let i = 0; i < 30; i++) rec.step();
      assert.deepEqual(
        rec.heroSwings(),
        [1],
        "暂停态必须清空残留普攻缓冲，解除暂停后绝不可自动乱挥刀",
      );
    } finally {
      g.dispose();
    }
  }

  // 场景 B：晨苔岛阿壳 NPC 对话弹窗打开与对话期间清空残留普攻缓冲
  {
    const g = new CampaignGame("low");
    try {
      g.start();
      goSite(g, "trade");
      assert.equal(g.state.context?.id, "trade");
      const rec = makeRecorder(g);

      // 同时按下 E 与 J 打开阿壳对话弹窗：对话优先并清空普攻输入，绝不挥刀
      rec.step({ e: true, j: true });
      assert.ok(keeperSpeech(g.state) != null, "应成功打开 NPC 对话弹窗");

      // 对话期间连续按 J：均被对话态吞掉并清零普攻缓冲
      for (let i = 0; i < 5; i++) rec.step({ j: true });

      // 翻页/关闭对话弹窗直至退出对话
      for (let guard = 0; guard < 12 && keeperSpeech(g.state) != null; guard++) {
        button(g, "interact");
        rec.step();
      }
      assert.equal(keeperSpeech(g.state), null, "对话弹窗应已关闭");

      // 关闭对话后继续观察 30 帧：绝不可残留普攻缓冲导致自动乱挥刀
      for (let i = 0; i < 30; i++) rec.step();
      assert.deepEqual(
        rec.heroSwings(),
        [],
        "打开 NPC 对话弹窗及对话期间按 J 必须清空残留普攻缓冲，关闭后绝不可自动乱挥刀",
      );
    } finally {
      g.dispose();
    }
  }
});
