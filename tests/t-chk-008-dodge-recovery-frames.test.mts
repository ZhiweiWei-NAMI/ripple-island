import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { DT, type Diary, type Frame } from "../src/game/simulation.ts";
import { RULE } from "../src/game/contract.ts";
import { MIN_STAMINA } from "../src/game/stamina.ts";
import { runFixedClock } from "../src/game/scheduler.ts";
import type { Machine } from "../src/game/GameView";
import { input } from "./route-tools.ts";

await readyPhysics();

const earnedVestibule: Diary = JSON.parse(
  readFileSync(new URL("./fixtures/earned-purple-west-vestibule.json", import.meta.url), "utf8"),
);

function startFreshArena() {
  const g = new CampaignGame("low");
  assert.ok(g.load(earnedVestibule));
  g.start();
  return g;
}

const MAX_RECOVERY_FRAMES = 4;
const MAX_RECOVERY_MS = (MAX_RECOVERY_FRAMES / RULE.hz) * 1000;

test("T-CHK-008 positive: post-roll recovery lock is <= 4 frames (<= 66.7ms) for walk/attack/guard with zero stale pre-roll velocity drag", () => {
  assert.equal(RULE.hz, 60);
  assert.ok(RULE.dodgeRecoveryMax <= MAX_RECOVERY_FRAMES, "RULE.dodgeRecoveryMax must be <= 4 frames");

  // Case A: Sprint in +X, roll in -X (180-deg reversal in open corridor), then immediately steer -X -> 0 stale +X drag and <= 4 frames recovery
  {
    const g = startFreshArena();
    try {
      const h = g.state.hero;
      for (let i = 0; i < 34; i++) g.step(input({ x: 1, run: true }));
      assert.ok(h.vx > 2.5, `expected pre-roll +X sprint speed > 2.5m/s, got ${h.vx}`);

      const rollStartTick = g.state.tick + 1;
      g.step(input({ x: -1, heldDodge: true, edges: new Set(["dodge"]) }));
      assert.equal(h.phase, "dodge");

      for (let i = 1; i < RULE.dodge; i++) {
        g.step(input({ x: -1 }));
        assert.equal(h.phase, "dodge", `still in roll displacement on tick ${i}`);
      }

      // First tick after roll finishes
      let recoveryFrames = -1;
      for (let r = 0; r <= MAX_RECOVERY_FRAMES; r++) {
        g.step(input({ x: -1, run: true }));
        if (h.phase === "walk" && h.vx < -0.1) {
          recoveryFrames = r;
          break;
        }
      }
      assert.ok(
        recoveryFrames >= 0 && recoveryFrames <= MAX_RECOVERY_FRAMES,
        `walk after roll must unlock within <= ${MAX_RECOVERY_FRAMES} frames (got ${recoveryFrames})`,
      );
      assert.ok(
        recoveryFrames * DT * 1000 <= MAX_RECOVERY_MS + 1e-6,
        `recovery duration must be <= ${MAX_RECOVERY_MS.toFixed(2)}ms`,
      );
      assert.ok(
        h.vx < -0.1,
        `stale pre-roll +X velocity must be cleared so -X acceleration starts cleanly on frame 0 (got vx=${h.vx})`,
      );
      assert.equal(g.state.tick - rollStartTick, RULE.dodge + recoveryFrames);
    } finally {
      g.dispose();
    }
  }

  // Case B: Sprint in +X, roll in -X, then release stick -> stops cleanly on first post-roll tick with zero +X drift
  {
    const g = startFreshArena();
    try {
      const h = g.state.hero;
      for (let i = 0; i < 34; i++) g.step(input({ x: 1, run: true }));
      g.step(input({ x: -1, heldDodge: true, edges: new Set(["dodge"]) }));
      for (let i = 1; i < RULE.dodge; i++) g.step(input({}));

      g.step(input({}));
      assert.equal(h.phase, "idle");
      assert.ok(
        Math.hypot(h.vx, h.vz) < 1e-3,
        `releasing stick after roll must stop crisply without stale momentum (vx=${h.vx}, vz=${h.vz})`,
      );
    } finally {
      g.dispose();
    }
  }

  // Case C: Immediate attack after roll ends unlocks within <= 4 frames
  {
    const g = startFreshArena();
    try {
      const h = g.state.hero;
      g.step(input({ z: 1, heldDodge: true, edges: new Set(["dodge"]) }));
      for (let i = 1; i < RULE.dodge; i++) g.step(input({}));

      let recoveryFrames = -1;
      for (let r = 0; r <= MAX_RECOVERY_FRAMES; r++) {
        g.step(input({ heldAttack: true, edges: r === 0 ? new Set(["attack"]) : new Set() }));
        if (h.phase === "attack") {
          recoveryFrames = r;
          break;
        }
      }
      assert.ok(
        recoveryFrames >= 0 && recoveryFrames <= MAX_RECOVERY_FRAMES,
        `attack after roll must unlock within <= ${MAX_RECOVERY_FRAMES} frames (got ${recoveryFrames})`,
      );
    } finally {
      g.dispose();
    }
  }

  // Case D: Immediate guard (Tide Shield) after roll ends unlocks within <= 4 frames
  {
    const g = startFreshArena();
    try {
      const h = g.state.hero;
      g.step(input({ z: 1, heldDodge: true, edges: new Set(["dodge"]) }));
      for (let i = 1; i < RULE.dodge; i++) g.step(input({}));

      let recoveryFrames = -1;
      for (let r = 0; r <= MAX_RECOVERY_FRAMES; r++) {
        g.step(input({ heldGuard: true, edges: r === 0 ? new Set(["guard"]) : new Set() }));
        if (h.phase === "guard") {
          recoveryFrames = r;
          break;
        }
      }
      assert.ok(
        recoveryFrames >= 0 && recoveryFrames <= MAX_RECOVERY_FRAMES,
        `guard after roll must unlock within <= ${MAX_RECOVERY_FRAMES} frames (got ${recoveryFrames})`,
      );
    } finally {
      g.dispose();
    }
  }
});

test("T-CHK-008 positive: roll recovery is decoupled from stamina regen / consecutive-roll stamina gate", () => {
  const g = startFreshArena();
  try {
    const h = g.state.hero;
    // Set stamina so one dodge succeeds, leaving stamina below MIN_STAMINA.dodge
    h.stamina = MIN_STAMINA.dodge + 2;
    g.step(input({ x: 1, heldDodge: true, edges: new Set(["dodge"]) }));
    assert.equal(h.phase, "dodge");
    for (let i = 1; i < RULE.dodge; i++) g.step(input({}));

    // Stamina is still below MIN_STAMINA.dodge (so a repeat roll is gated)
    assert.ok(h.stamina < MIN_STAMINA.dodge);

    // Pressing walk immediately after roll succeeds in 0 recovery frames (<= 4)
    g.step(input({ x: 1, run: true }));
    assert.equal(h.phase, "walk");
    assert.ok(h.vx > 0.1, "movement must not be blocked by consecutive-roll stamina floor");

    // Pressing attack immediately after succeeds on the next tick (fieldCut stamina floor is 0)
    g.step(input({ heldAttack: true, edges: new Set(["attack"]) }));
    assert.equal(h.phase, "attack", "attack must not be blocked by consecutive-roll stamina floor");
  } finally {
    g.dispose();
  }
});

test("T-CHK-008 negative: variable frame rates (30fps / 60fps / 120fps) keep identical roll duration & <= 66.7ms recovery without sticking", () => {
  const hostRates = [30, 60, 120] as const;

  for (const fps of hostRates) {
    const dtMs = 1000 / fps;
    let fakeNow = 1000;
    let tickCb: (() => void) | null = null;

    const prevPerf = Object.getOwnPropertyDescriptor(globalThis, "performance");
    const prevWin = Object.getOwnPropertyDescriptor(globalThis, "window");
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, "document");

    Object.defineProperty(globalThis, "performance", {
      configurable: true,
      writable: true,
      value: { now: () => fakeNow },
    });
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      writable: true,
      value: {
        setInterval(fn: () => void) {
          tickCb = fn;
          return 1;
        },
        clearInterval() {
          tickCb = null;
        },
      },
    });
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      writable: true,
      value: { hidden: false },
    });

    const g = startFreshArena();
    let stop: (() => void) | null = null;
    try {
      let pendingFrame: Frame = input({});
      const machine = {
        game: g,
        keys: {
          modality: "keyboard",
          pollPad() {},
          frame() {
            const out = pendingFrame;
            // Clear edge commands once consumed by a fixed simulation step
            pendingFrame = input({ x: out.x, z: out.z, run: out.run });
            return out;
          },
        },
        audio: { sync() {} },
        save() {},
      } as unknown as Machine;

      stop = runFixedClock(machine, 0);
      assert.ok(tickCb, "runFixedClock must register its fixed-step driver");

      // Prime one live callback so wasLive becomes true
      tickCb!();

      // Queue dodge edge + hold +Z movement
      pendingFrame = input({ z: 1, run: true, heldDodge: true, edges: new Set(["dodge"]) });

      let dodgeStartMs = -1;
      let dodgeEndMs = -1;
      let walkUnlockMs = -1;

      // Advance 600ms of simulated wall clock at the host frame rate
      const totalFrames = Math.ceil(600 / dtMs);
      for (let f = 0; f < totalFrames; f++) {
        fakeNow += dtMs;
        tickCb!();
        const phase = g.state.hero.phase;
        if (dodgeStartMs < 0 && phase === "dodge") {
          dodgeStartMs = fakeNow;
        } else if (dodgeStartMs >= 0 && dodgeEndMs < 0 && phase !== "dodge") {
          dodgeEndMs = fakeNow;
          if (phase === "walk") walkUnlockMs = fakeNow;
        } else if (dodgeEndMs >= 0 && walkUnlockMs < 0 && phase === "walk") {
          walkUnlockMs = fakeNow;
        }
      }

      assert.ok(dodgeStartMs >= 0, `${fps}fps: dodge must start`);
      assert.ok(dodgeEndMs > dodgeStartMs, `${fps}fps: hero must exit dodge and never get stuck`);
      assert.ok(walkUnlockMs >= dodgeEndMs, `${fps}fps: walk must unlock after dodge`);

      const rollDurationMs = dodgeEndMs - dodgeStartMs;
      const expectedRollMs = (RULE.dodge / RULE.hz) * 1000;
      const recoveryMs = walkUnlockMs - dodgeEndMs;

      assert.ok(
        Math.abs(rollDurationMs - expectedRollMs) <= dtMs + 0.5,
        `${fps}fps: roll duration ${rollDurationMs.toFixed(2)}ms must match ${expectedRollMs.toFixed(2)}ms within 1 host frame`,
      );
      assert.ok(
        recoveryMs <= MAX_RECOVERY_MS + 1e-6,
        `${fps}fps: post-roll recovery ${recoveryMs.toFixed(2)}ms must be <= ${MAX_RECOVERY_MS.toFixed(2)}ms`,
      );
    } finally {
      stop?.();
      g.dispose();
      if (prevPerf) Object.defineProperty(globalThis, "performance", prevPerf);
      else delete (globalThis as Record<string, unknown>).performance;
      if (prevWin) Object.defineProperty(globalThis, "window", prevWin);
      else delete (globalThis as Record<string, unknown>).window;
      if (prevDoc) Object.defineProperty(globalThis, "document", prevDoc);
      else delete (globalThis as Record<string, unknown>).document;
    }
  }
});
