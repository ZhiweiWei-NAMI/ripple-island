import test from "node:test";
import assert from "node:assert/strict";
import { CampaignGame } from "../src/game/campaign.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { hud, type Panel } from "../src/game/ui-store.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";

await readyPhysics();

function withMockBrowser(run: (win: EventTarget) => void) {
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const patch = (key: string, value: unknown) => {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value, configurable: true });
  };
  const win = new EventTarget();
  patch("window", win);
  patch("navigator", { getGamepads: () => [] });
  if (typeof globalThis.HTMLInputElement === "undefined") {
    patch("HTMLInputElement", class MockHTMLInputElement {});
  }
  if (typeof globalThis.HTMLTextAreaElement === "undefined") {
    patch("HTMLTextAreaElement", class MockHTMLTextAreaElement {});
  }
  if (typeof globalThis.HTMLButtonElement === "undefined") {
    patch("HTMLButtonElement", class MockHTMLButtonElement {});
  }
  try {
    run(win);
  } finally {
    for (const [key, desc] of saved) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

test("T-EDG-008: opening pack/pause immediately suspends joystick, clears pointerId & zeroes vector, and prevents runaway after closing", () => {
  const g = new CampaignGame("low");
  try {
    withMockBrowser(() => {
      const prevPanel = hud.getState().panel;
      hud.setState({ panel: "playing" });
      const c = new Controls(
        () => hud.getState().panel === "playing",
        () => {},
        () => hud.setState({ panel: "pause" }),
      );
      const slots = new PointerSlots(c);
      let stickResetCount = 0;
      const offStick = slots.onSuspend(() => {
        stickResetCount++;
      });
      const offHud = hud.subscribe((state, prev) => {
        if ((state.panel === "playing") !== (prev.panel === "playing")) {
          const live = state.panel === "playing";
          slots.setSuspended(!live);
          if (!live) c.clear();
        }
      });

      try {
        g.start();
        // 1. Left thumb actively pushes virtual joystick (pointerId = 1) while playing.
        assert.equal(slots.startStick(1), true);
        assert.equal(slots.activeStickPointerId(), 1);
        assert.equal(slots.moveStick(1, 0.95, -0.3), true);

        const activeFrame = c.frame();
        assert.ok(Math.hypot(activeFrame.x, activeFrame.z) > 0.9, "joystick vector should be active before modal");
        assert.equal(activeFrame.run, true, "full-deflection joystick should signal run");

        // Advance simulation while moving so the hero has real momentum.
        const startX = g.state.hero.x;
        const startZ = g.state.hero.z;
        for (let i = 0; i < 12; i++) g.step(c.frame());
        const movedBeforeModal = Math.hypot(g.state.hero.x - startX, g.state.hero.z - startZ);
        assert.ok(movedBeforeModal > 0.15, "hero should move under active virtual joystick");

        // 2. Open backpack / pause modal while thumb 1 is still held down (no pointerup).
        g.pause(true);
        hud.setState({ panel: "pause" });

        assert.equal(slots.isSuspended(), true, "PointerSlots must be suspended immediately when modal opens");
        assert.equal(slots.activeStickPointerId(), null, "old stick pointerId must be cleared on modal open");
        assert.equal(slots.wasStick(1), false, "old pointerId must no longer own stick");
        assert.equal(stickResetCount, 1, "mounted stick visual reset listener must fire synchronously");

        const pausedFrame = c.frame();
        assert.deepEqual([pausedFrame.x, pausedFrame.z], [0, 0], "movement vector must immediately zero on modal open");
        assert.equal(pausedFrame.run, false, "run flag must immediately clear on modal open");

        // 3. Close backpack / pause modal without ever receiving pointerup for old finger 1.
        g.start();
        hud.setState({ panel: "playing" });
        assert.equal(slots.isSuspended(), false);
        assert.equal(slots.activeStickPointerId(), null);

        // Residual pointermove from stale pointerId = 1 must NOT revive movement.
        assert.equal(slots.moveStick(1, 0.95, -0.3), false, "stale pointermove after closing modal must be ignored");
        const resumedFrame = c.frame();
        assert.deepEqual([resumedFrame.x, resumedFrame.z], [0, 0], "vector must stay (0, 0) after closing modal");
        assert.equal(resumedFrame.run, false);

        // Settle any pre-pause velocity damping, then verify hero does NOT runaway-sprint over 25 ticks.
        for (let i = 0; i < 6; i++) g.step(c.frame());
        const settledX = g.state.hero.x;
        const settledZ = g.state.hero.z;
        for (let i = 0; i < 25; i++) {
          assert.equal(slots.moveStick(1, 0.95, -0.3), false);
          const f = c.frame();
          assert.deepEqual([f.x, f.z], [0, 0]);
          g.step(f);
        }
        const driftAfterClose = Math.hypot(g.state.hero.x - settledX, g.state.hero.z - settledZ);
        assert.ok(driftAfterClose < 1e-4, `hero must remain still after closing modal, drifted ${driftAfterClose}`);

        // 4. Fresh finger down (pointerId = 2) restores normal joystick control.
        assert.equal(slots.startStick(2), true);
        assert.equal(slots.activeStickPointerId(), 2);
        assert.equal(slots.moveStick(2, -0.8, 0.4), true);
        const freshFrame = c.frame();
        assert.ok(freshFrame.x < -0.5 && freshFrame.z > 0.2, "fresh touch must restore joystick vector");
        for (let i = 0; i < 12; i++) g.step(c.frame());
        const movedAfterFresh = Math.hypot(g.state.hero.x - settledX, g.state.hero.z - settledZ);
        assert.ok(movedAfterFresh > 0.15, "hero must resume moving on fresh finger down");
      } finally {
        offHud();
        offStick();
        slots.clear();
        c.dispose();
        hud.setState({ panel: prevPanel });
      }
    });
  } finally {
    g.dispose();
  }
});

test("T-EDG-008 negative guards: modal blocks left-screen touch wake-up; desktop keyboard movement stays intact", () => {
  withMockBrowser((win) => {
    const prevPanel = hud.getState().panel;
    hud.setState({ panel: "playing" });
    const c = new Controls(
      () => hud.getState().panel === "playing",
      () => {},
      () => hud.setState({ panel: "pause" }),
    );
    const slots = new PointerSlots(c);
    const offHud = hud.subscribe((state, prev) => {
      if ((state.panel === "playing") !== (prev.panel === "playing")) {
        const live = state.panel === "playing";
        slots.setSuspended(!live);
        if (!live) c.clear();
      }
    });

    try {
      // Negative guard 1: while any modal panel is open, left-half-screen touch or direct stick() cannot wake joystick.
      for (const modalPanel of ["pause", "guide", "diary", "title"] as Panel[]) {
        hud.setState({ panel: modalPanel });
        assert.equal(slots.isSuspended(), true);
        assert.equal(slots.startStick(10), false, `startStick must be rejected during ${modalPanel}`);
        assert.equal(slots.moveStick(10, 0.9, 0.3), false, `moveStick must be rejected during ${modalPanel}`);
        assert.equal(slots.startButton(11, "attack", "touch"), false, `startButton must be rejected during ${modalPanel}`);

        // Even a direct stray stick(x, z) call on Controls while inactive must zero joy.
        c.stick(0.9, -0.5);
        const f = c.frame();
        assert.deepEqual([f.x, f.z], [0, 0], `Controls.stick must stay (0, 0) during ${modalPanel}`);
        assert.equal(f.run, false);
        hud.setState({ panel: "playing" });
      }

      // Negative guard 2: desktop keyboard movement remains unaffected during normal play.
      hud.setState({ panel: "playing" });
      const mkKey = (type: "keydown" | "keyup", code: string) => {
        const ev = new Event(type) as Event & {
          code: string;
          altKey: boolean;
          ctrlKey: boolean;
          metaKey: boolean;
          repeat: boolean;
          preventDefault: () => void;
        };
        ev.code = code;
        ev.altKey = false;
        ev.ctrlKey = false;
        ev.metaKey = false;
        ev.repeat = false;
        ev.preventDefault = () => {};
        return ev;
      };

      win.dispatchEvent(mkKey("keydown", "KeyD"));
      const keyMove = c.frame();
      assert.equal(c.modality, "keys");
      assert.equal(keyMove.x, 1);
      assert.equal(keyMove.z, 0);

      win.dispatchEvent(mkKey("keyup", "KeyD"));
      const keyStop = c.frame();
      assert.deepEqual([keyStop.x, keyStop.z], [0, 0]);
    } finally {
      offHud();
      slots.clear();
      c.dispose();
      hud.setState({ panel: prevPanel });
    }
  });
});
