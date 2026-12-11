import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { DT } from "../src/game/simulation.ts";
import {
  GUARD_DRAIN_PER_SEC,
  MIN_STAMINA,
  guardDrainPerSec,
} from "../src/game/stamina.ts";
import { RULE } from "../src/game/contract.ts";
import { Controls } from "../src/game/input.ts";
import { runFixedClock } from "../src/game/scheduler.ts";
import { readyPhysics } from "../src/game/physics.ts";
import {
  GUARD_BUTTON_SLOP_PX,
  PointerSlots,
  pointerLeftButtonBounds,
} from "../src/presentation/pointers.ts";
import { PAD_BINDINGS } from "../src/presentation/bindings.ts";
import {
  createStaminaDenialWindow,
  staminaDenialText,
} from "../src/presentation/stamina-denial.ts";
import { createTideInk } from "../src/fx/tide-ink.ts";
import type { SkillInk } from "../src/fx/skill-ink.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

const loadJson = (rel: string) =>
  JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8"));

const zeroSealSave = loadJson("./fixtures/earned-zero-seal-moss-king-gate.json");
const oneSealSave = loadJson("./fixtures/earned-one-seal-crab-king-gate.json");
const twoSealLandSave = loadJson("./fixtures/earned-two-seal-great-bell-gate.json");
const threeSealBreakSave = loadJson("./fixtures/earned-break-wind-gate.json");

function countShieldPrimitives(game: CampaignGame): { tris: number; quads: number } {
  const tide = createTideInk();
  let tris = 0;
  let quads = 0;
  const sink: SkillInk = {
    tri() {
      tris++;
    },
    quad() {
      quads++;
    },
  };
  tide.shield(sink, game.state.hero, { x: 0, y: 0.5, z: 1 }, false, null, 100);
  return { tris, quads };
}

test("T-CHK-068.1: 习得潮盾后长按格挡按 dt 严格线性平滑扣体，耗尽干净收盾且触发轻提示、不负体力不锁移动", () => {
  for (const tone of ["wind", "tide"] as const) {
    const g = new CampaignGame("low");
    try {
      const save = structuredClone(twoSealLandSave);
      save.journey.tone = tone;
      assert.ok(g.load(save));
      assert.equal(g.state.journey?.region, "land");
      assert.ok(g.state.journey?.skills.includes("tide"));
      g.start();

      const denialWindow = createStaminaDenialWindow(g.state);
      const expectedStepDrain = DT * guardDrainPerSec(tone);
      assert.equal(
        guardDrainPerSec(tone),
        tone === "tide" ? GUARD_DRAIN_PER_SEC.tide : GUARD_DRAIN_PER_SEC.base,
      );

      const samples: number[] = [g.state.hero.stamina];
      let exhaustedTick = -1;
      for (let i = 0; i < 600; i++) {
        g.step(
          input({
            heldGuard: true,
            edges: new Set(i === 0 ? ["guard"] : []),
          }),
        );
        samples.push(g.state.hero.stamina);
        assert.ok(
          g.state.hero.stamina >= 0,
          `stamina must never go negative (got ${g.state.hero.stamina})`,
        );
        if (g.state.hero.stamina === 0) {
          exhaustedTick = i;
          break;
        }
      }

      assert.ok(
        exhaustedTick > 350,
        `must drain smoothly over hundreds of ticks (exhausted at ${exhaustedTick})`,
      );
      // Every non-terminal tick must deduct the exact same linear DT * rate without step jump.
      for (let i = 0; i < exhaustedTick; i++) {
        const delta = samples[i] - samples[i + 1];
        assert.ok(
          Math.abs(delta - expectedStepDrain) < 1e-9,
          `tone=${tone} tick=${i}: expected linear drain ${expectedStepDrain}, got ${delta}`,
        );
      }
      // Terminal tick clamps cleanly to 0, lowers shield immediately, and emits gentle notice.
      assert.equal(g.state.hero.stamina, 0);
      assert.notEqual(g.state.hero.phase, "guard");
      assert.equal(countShieldPrimitives(g).tris + countShieldPrimitives(g).quads, 0);

      const spentEvent = denialWindow.sample();
      assert.ok(spentEvent, "exhaustion must surface on StaminaDenial HUD window");
      assert.equal(spentEvent.kind, "guard-spent");
      assert.equal(staminaDenialText(spentEvent.kind), "体力耗尽，潮盾已收起");
      assert.ok(g.message.includes("体力耗尽"));

      // Even if the player keeps holding guard while pushing movement after exhaustion,
      // movement is never locked and reaches normal full walk/sprint speed immediately.
      let peakSpeed = 0;
      for (let i = 0; i < 30; i++) {
        g.step(input({ x: -1, z: 0, run: true, heldGuard: true }));
        assert.notEqual(g.state.hero.phase, "guard");
        assert.ok(g.state.hero.stamina >= 0);
        peakSpeed = Math.max(peakSpeed, g.state.hero.speed);
      }
      assert.ok(
        peakSpeed > 3.8,
        `character movement must remain unlocked at full sprint speed after guard exhaustion (peakSpeed=${peakSpeed})`,
      );
      assert.ok(g.state.hero.stamina > 0, "stamina must recover normally after regen delay");
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-068.2: 帧率抖动下长按潮盾耗体仅随固定仿真 dt 线性推进，无跳扣或漏扣", () => {
  const oldWin = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldDoc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const oldPerf = Object.getOwnPropertyDescriptor(globalThis, "performance");

  let nowMs = 1000;
  let intervalCb: (() => void) | null = null;
  const fakeWin = Object.assign(new EventTarget(), {
    setInterval(cb: () => void) {
      intervalCb = cb;
      return 1;
    },
    clearInterval() {
      intervalCb = null;
    },
  });
  Object.defineProperty(globalThis, "window", { value: fakeWin, configurable: true });
  Object.defineProperty(globalThis, "document", {
    value: Object.assign(new EventTarget(), { hidden: false }),
    configurable: true,
  });
  Object.defineProperty(globalThis, "performance", {
    value: { now: () => nowMs },
    configurable: true,
  });

  const g = new CampaignGame("low");
  try {
    const save = structuredClone(twoSealLandSave);
    save.journey.tone = "wind";
    assert.ok(g.load(save));
    g.start();

    const controls = new Controls(() => g.state.playing && !g.state.paused, () => {}, () => {});
    const stopClock = runFixedClock(
      {
        game: g as never,
        keys: controls,
        audio: { sync() {} } as never,
        save() {},
      } as never,
      0,
    );

    assert.ok(intervalCb);
    const tickClock: () => void = intervalCb;
    // Prime live state at t = 1000ms
    tickClock();
    controls.press("guard", "touch");

    // Simulate severe frame-rate jitter (20ms, 5ms, 34ms, 9ms, 51ms, 16.7ms, 42ms, 11ms)
    const jitterIntervalsMs = [20, 5, 34, 9, 51, 16.7, 42, 11, 28, 7, 33.3];
    let prevTick = g.state.tick;
    let prevSp = g.state.hero.stamina;
    let totalCommittedTicks = 0;
    for (const dtMs of jitterIntervalsMs) {
      nowMs += dtMs;
      tickClock();
      const dTicks = g.state.tick - prevTick;
      const dSp = prevSp - g.state.hero.stamina;
      totalCommittedTicks += dTicks;
      assert.equal(g.state.hero.phase, "guard");
      assert.ok(
        Math.abs(dSp - dTicks * DT * GUARD_DRAIN_PER_SEC.base) < 1e-9,
        `jitter batch dtMs=${dtMs}ms (dTicks=${dTicks}) expected drain ${dTicks * DT * GUARD_DRAIN_PER_SEC.base}, got ${dSp}`,
      );
      prevTick = g.state.tick;
      prevSp = g.state.hero.stamina;
    }
    assert.ok(totalCommittedTicks >= 14);

    stopClock();
    controls.dispose();
  } finally {
    g.dispose();
    if (oldWin) Object.defineProperty(globalThis, "window", oldWin);
    else Reflect.deleteProperty(globalThis, "window");
    if (oldDoc) Object.defineProperty(globalThis, "document", oldDoc);
    else Reflect.deleteProperty(globalThis, "document");
    if (oldPerf) Object.defineProperty(globalThis, "performance", oldPerf);
    else Reflect.deleteProperty(globalThis, "performance");
  }
});

test("T-CHK-068.3: < 9 帧完美弹反窗内及长按数十帧后松手，均在 1 tick 内立即退出举盾、护盾罩同步消散且满速移动/出刀/翻滚零粘滞", () => {
  // Verify every early parry-window hold length (1, 2, 3, 4, 8 ticks < RULE.parry=9) AND long holds (45, 95 ticks)
  for (const holdTicks of [1, 2, 3, 4, 8, 45, 95]) {
    const g = new CampaignGame("low");
    try {
      assert.ok(g.load(structuredClone(threeSealBreakSave)));
      assert.ok(g.state.journey?.skills.includes("tide"));
      assert.ok(g.state.journey?.skills.includes("break"));
      g.start();

      const guardedCap = 3.08 * 0.35;
      for (let i = 0; i < holdTicks; i++) {
        const pushMove = i >= holdTicks - 2;
        g.step(
          input({
            z: pushMove ? 1 : 0,
            heldGuard: true,
            edges: new Set(i === 0 ? ["guard"] : []),
          }),
        );
        assert.equal(g.state.hero.phase, "guard", `must hold guard at tick ${i + 1}/${holdTicks}`);
        assert.ok(
          g.state.hero.speed <= guardedCap + 0.02,
          `while guarding, speed is capped at ${guardedCap} (got ${g.state.hero.speed})`,
        );
      }
      const speedWhileGuarding = g.state.hero.speed;
      assert.ok(
        countShieldPrimitives(g).tris + countShieldPrimitives(g).quads > 0,
        "3D shield dome must render while holding guard",
      );
      if (holdTicks < RULE.parry) {
        assert.ok(g.state.hero.phaseT < RULE.parry, "must still be inside < 9 parry window before release");
      }

      // Release guard while pushing movement: within 1 tick, phase exits "guard", shield vanishes,
      // and speed immediately breaks past the 0.35x guarded cap on tick 1 and reaches full 3.08 m/s walk!
      g.step(input({ z: 1, heldGuard: false }));
      assert.notEqual(
        g.state.hero.phase,
        "guard",
        `holdTicks=${holdTicks}: releasing guard must exit 'guard' on the very next tick (1 tick)`,
      );
      assert.equal(
        countShieldPrimitives(g).tris + countShieldPrimitives(g).quads,
        0,
        `holdTicks=${holdTicks}: 3D shield dome must dissipate synchronously on release tick`,
      );
      assert.ok(
        g.state.hero.speed > guardedCap + 0.15 && g.state.hero.speed > speedWhileGuarding + 0.5,
        `holdTicks=${holdTicks}: velocity must accelerate past guarded cap immediately on release tick (was ${speedWhileGuarding}, now ${g.state.hero.speed})`,
      );
      for (let k = 0; k < 4; k++) g.step(input({ z: 1, heldGuard: false }));
      assert.ok(
        g.state.hero.speed > 3.0,
        `holdTicks=${holdTicks}: full normal walk speed (~3.08 m/s) must restore cleanly (got ${g.state.hero.speed})`,
      );
    } finally {
      g.dispose();
    }
  }

  // Verify immediate 1-tick attack & dodge responsiveness right on the guard-release tick
  for (const followUp of ["attack", "dodge"] as const) {
    const g = new CampaignGame("low");
    try {
      assert.ok(g.load(structuredClone(threeSealBreakSave)));
      g.start();
      // Hold for 2 ticks (deep inside < 9 parry window, previously locked by phaseT > 3)
      g.step(input({ heldGuard: true, edges: new Set(["guard"]) }));
      g.step(input({ heldGuard: true }));
      assert.equal(g.state.hero.phase, "guard");
      assert.equal(g.state.hero.phaseT, 1);

      // Release guard and trigger attack or dodge on the exact same tick
      g.step(
        input({
          z: 1,
          heldGuard: false,
          heldAttack: followUp === "attack",
          heldDodge: followUp === "dodge",
          edges: new Set([followUp]),
        }),
      );
      assert.equal(
        g.state.hero.phase,
        followUp,
        `releasing guard at phaseT=1 must immediately execute ${followUp} on that tick without sticky lock`,
      );
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-068.4: 桌面键盘 L 松开/失焦/切后台、手柄松开、手机触控抬起/移出/pointercancel 与打开面板均即时收盾零粘滞", () => {
  const oldWin = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldDoc = Object.getOwnPropertyDescriptor(globalThis, "document");
  const oldNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");

  const fakeWin = new EventTarget();
  const fakeDoc = Object.assign(new EventTarget(), { hidden: false });
  const padButtons = Array.from({ length: 16 }, () => ({ pressed: false }));
  Object.defineProperty(globalThis, "window", { value: fakeWin, configurable: true });
  Object.defineProperty(globalThis, "document", { value: fakeDoc, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      getGamepads: () => [{ id: "MockPad", connected: true, axes: [0, 0], buttons: padButtons }],
    },
    configurable: true,
  });

  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(structuredClone(twoSealLandSave)));
    g.start();

    let uiActive = true;
    const controls = new Controls(
      () => uiActive && g.state.playing && !g.state.paused,
      () => {},
      () => g.pause(true),
    );
    const slots = new PointerSlots(
      controls,
      () => g.cancelAttackContactIntent(),
      () => g.cancelGuardContactIntent(),
    );

    const keyEvent = (type: "keydown" | "keyup", code: string) => {
      const ev = Object.assign(new Event(type, { cancelable: true }), {
        code,
        repeat: false,
        altKey: false,
        ctrlKey: false,
        metaKey: false,
      });
      fakeWin.dispatchEvent(ev);
    };

    // 1. Desktop KeyL press (2 ticks inside parry window) -> keyup -> immediate 1-tick exit
    keyEvent("keydown", "KeyL");
    g.step(controls.frame());
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    keyEvent("keyup", "KeyL");
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "KeyL keyup must lower shield within 1 tick");

    // Advance cooldown
    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 2. Desktop window blur while holding KeyL -> clears hold immediately
    keyEvent("keydown", "KeyL");
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    fakeWin.dispatchEvent(new Event("blur"));
    assert.equal(controls.isHeld("guard"), false);
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "window blur must lower shield within 1 tick");

    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 3. Document visibilitychange (tab hidden) while holding KeyL -> clears hold immediately
    keyEvent("keydown", "KeyL");
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    fakeDoc.hidden = true;
    fakeDoc.dispatchEvent(new Event("visibilitychange"));
    fakeDoc.hidden = false;
    assert.equal(controls.isHeld("guard"), false);
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "document.hidden must lower shield within 1 tick");

    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 4. Gamepad LB press -> release -> immediate 1-tick exit
    padButtons[PAD_BINDINGS.guard].pressed = true;
    g.step(controls.frame());
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    padButtons[PAD_BINDINGS.guard].pressed = false;
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "gamepad guard release must lower shield within 1 tick");

    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 5. Mobile touch sub-tick pointercancel: pointerdown + pointercancel before tick leaves 0 ghost shield
    assert.ok(slots.startButton(11, "guard", "touch"));
    assert.ok(slots.cancel(11));
    const cancelledFrame = controls.frame();
    assert.equal(cancelledFrame.heldGuard, false);
    assert.equal(cancelledFrame.edges.has("guard"), false);
    g.step(cancelledFrame);
    assert.notEqual(g.state.hero.phase, "guard", "sub-tick pointercancel must not open a ghost shield");

    // 6. Mobile touch normal pointerup (end) inside < 9 parry window -> 1-tick exit
    assert.ok(slots.startButton(12, "guard", "touch"));
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    assert.ok(slots.end(12));
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "mobile touch pointerup must lower shield within 1 tick");

    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 7. Mobile touch finger slide-out beyond button bounds / pointercancel during active guard
    const buttonRect = { left: 200, right: 264, top: 300, bottom: 364, width: 64, height: 64 };
    assert.equal(pointerLeftButtonBounds({ clientX: 232, clientY: 332 }, buttonRect), false);
    assert.equal(
      pointerLeftButtonBounds({ clientX: 264 + GUARD_BUTTON_SLOP_PX - 1, clientY: 332 }, buttonRect),
      false,
    );
    assert.equal(
      pointerLeftButtonBounds({ clientX: 264 + GUARD_BUTTON_SLOP_PX + 2, clientY: 332 }, buttonRect),
      true,
    );

    assert.ok(slots.startButton(13, "guard", "touch"));
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    // Finger slides outside button bounds -> ActionFace calls slots.cancel(13)
    assert.ok(slots.cancel(13));
    assert.notEqual(
      g.state.hero.phase,
      "guard",
      "finger slide-out / pointercancel must cancel guard intent immediately",
    );
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard");

    for (let i = 0; i < RULE.parry; i++) g.step(controls.frame());

    // 8. Opening Bag / Pause panel while holding guard -> immediate cancel, zero sticky shield on resume
    keyEvent("keydown", "KeyL");
    g.step(controls.frame());
    assert.equal(g.state.hero.phase, "guard");
    // Simulate opening bag/pause overlay (PaperPresentation sets playing=false, pauses game, cancels contact intents)
    uiActive = false;
    g.cancelContactIntents();
    slots.clear();
    g.pause(true);
    assert.notEqual(
      g.state.hero.phase,
      "guard",
      "opening bag/pause panel must immediately lower shield even while paused",
    );
    assert.equal(countShieldPrimitives(g).tris + countShieldPrimitives(g).quads, 0);

    // Resume from bag/pause without pressing L again: shield stays lowered and movement is unlocked
    uiActive = true;
    g.start();
    g.step(controls.frame());
    assert.notEqual(g.state.hero.phase, "guard", "resuming from bag/pause must not resurrect sticky guard");

    slots.clear();
    controls.dispose();
  } finally {
    g.dispose();
    if (oldWin) Object.defineProperty(globalThis, "window", oldWin);
    else Reflect.deleteProperty(globalThis, "window");
    if (oldDoc) Object.defineProperty(globalThis, "document", oldDoc);
    else Reflect.deleteProperty(globalThis, "document");
    if (oldNav) Object.defineProperty(globalThis, "navigator", oldNav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

test("T-CHK-068.5: 负例守卫 — 未习得潮盾前按格挡绝不举盾不白扣体力；体力低于起盾门槛绝不开启幽灵护盾", () => {
  // 1. Pre-Tide (0 seals & 1 seal): pressing or holding guard never raises shield, drains 0 stamina, emits 0 guard events
  for (const preTideSave of [zeroSealSave, oneSealSave]) {
    const g = new CampaignGame("low");
    try {
      assert.ok(g.load(structuredClone(preTideSave)));
      assert.equal(g.state.journey?.skills.includes("tide"), false);
      g.start();

      const sp0 = g.state.hero.stamina;
      for (let i = 0; i < 30; i++) {
        g.step(
          input({
            heldGuard: true,
            edges: new Set(i === 0 || i === 15 ? ["guard"] : []),
          }),
        );
        assert.notEqual(g.state.hero.phase, "guard", "pre-Tide hero must never enter guard phase");
        assert.equal(g.state.hero.stamina, sp0, "pre-Tide guard press must deduct 0 stamina");
      }
      assert.equal(
        g.state.events.filter((e) => e.kind === "guard-denied" || e.kind === "guard-spent").length,
        0,
        "pre-Tide guard press must not emit guard stamina warnings",
      );
    } finally {
      g.dispose();
    }
  }

  // 2. Post-Tide low stamina (< MIN_STAMINA.guard = 7): never opens partial/ghost shield, drains 0 SP, emits guard-denied
  for (const lowSp of [0, 3.5, MIN_STAMINA.guard - 0.01]) {
    const g = new CampaignGame("low");
    try {
      assert.ok(g.load(structuredClone(twoSealLandSave)));
      assert.equal(g.state.journey?.region, "land");
      assert.ok(g.state.journey?.skills.includes("tide"));
      g.start();

      // Freeze passive regen briefly as right after a dodge/attack so exact lowSp is tested at heroAction
      g.state.hero.stamina = lowSp;
      (g as unknown as { regen: number }).regen = 10;
      const denialWindow = createStaminaDenialWindow(g.state);

      for (let i = 0; i < 6; i++) {
        g.step(
          input({
            heldGuard: true,
            edges: new Set(i === 0 ? ["guard"] : []),
          }),
        );
        assert.notEqual(
          g.state.hero.phase,
          "guard",
          `lowSp=${lowSp}: must never open a partial or ghost shield below MIN_STAMINA.guard`,
        );
        assert.equal(countShieldPrimitives(g).tris + countShieldPrimitives(g).quads, 0);
        assert.equal(g.state.hero.stamina, lowSp, "denied guard must not deduct remaining stamina");
      }

      const denied = denialWindow.sample();
      assert.ok(denied, `lowSp=${lowSp}: must emit guard-denied notice`);
      assert.equal(denied.kind, "guard-denied");
      assert.equal(staminaDenialText(denied.kind), "体力不足，无法举盾");
    } finally {
      g.dispose();
    }
  }
});
