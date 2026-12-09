// Tests the same binding table, actual Controls, and pointer owners used by the React surface.
import test from "node:test";
import assert from "node:assert/strict";
import {
  PAPER_BINDINGS,
  FACE_SLOTS,
  PAD_BINDINGS,
  bindOf,
  keycap,
  heldBind,
  moveCaps,
} from "../src/presentation/bindings.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import { Controls } from "../src/game/input.ts";
import {
  allowWorldLabel,
  overlap,
  placeLabel,
} from "../src/presentation/projection.ts";
test("all physical keycaps have a unique playable dispatch; slot count never changes", () => {
  assert.equal(FACE_SLOTS.length, 4);
  const seen = new Set<string>();
  for (const [id, codes] of Object.entries(PAPER_BINDINGS)) {
    for (const c of codes) {
      assert(!seen.has(c));
      seen.add(c);
      assert.equal(bindOf(c), id);
      assert(heldBind(new Set([c]), id as keyof typeof PAPER_BINDINGS));
    }
    assert(keycap(id as keyof typeof PAPER_BINDINGS).length);
  }
  assert.equal(bindOf("Enter"), undefined);
  assert.equal(bindOf("KeyQ"), undefined);
  assert.equal(moveCaps(), "WASD / ↑←↓→");
  assert.equal(keycap("dodge"), "K / 空格");
  assert.deepEqual(FACE_SLOTS, ["attack", "dodge", "guard", "interact"]);
  assert.deepEqual(PAD_BINDINGS, {
    attack: 2,
    dodge: 1,
    guard: 4,
    interact: 0,
    tea: 3,
    pause: 9,
    run: 10,
  });
});
test("multi-contact stick, held attack and third guard remain independent through real frame()", () => {
  const evt = new EventTarget();
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", {
    value: evt,
    configurable: true,
  });
  const oldNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "navigator", {
    value: { getGamepads: () => [] },
    configurable: true,
  });
  try {
    const physical = new Controls(
        () => true,
        () => {},
        () => {},
      ),
      p = new PointerSlots(physical);
    assert(p.startStick(4));
    assert(!p.startStick(6));
    assert(p.moveStick(4, 1.8, 0));
    assert(p.startButton(7, "attack", "touch"));
    let f = physical.frame();
    assert(f.heldAttack && f.edges.has("attack") && f.run && f.x === 1);
    assert(!p.startButton(4, "guard", "touch"));
    assert(p.startButton(6, "guard", "touch"));
    assert(p.startButton(8, "attack", "touch"));
    f = physical.frame();
    assert(
      f.heldGuard &&
        f.heldAttack &&
        f.edges.has("guard") &&
        !f.edges.has("attack"),
    );
    p.end(7);
    assert(physical.frame().heldAttack);
    p.end(8);
    f = physical.frame();
    assert(!f.heldAttack && f.heldGuard && f.x === 1);
    p.end(4);
    f = physical.frame();
    assert(!f.run && f.x === 0 && f.heldGuard);
    p.clear();
    f = physical.frame();
    assert(!f.heldAttack && !f.heldGuard && f.x === 0 && f.edges.size === 0);
    physical.dispose();
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (oldNav) Object.defineProperty(globalThis, "navigator", oldNav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});
test("object labels stay near the real anchor and outside hero/warning/HUD, or are suppressed", () => {
  for (const [w, h] of [
    [1280, 720],
    [960, 540],
    [844, 390],
    [390, 844],
    [320, 568],
  ])
    for (const side of [-1, 0, 1]) {
      const hero = {
          left: w / 2 - 23,
          top: h / 2 - 51,
          right: w / 2 + 24,
          bottom: h / 2 + 6,
        },
        warning = {
          left: w / 2 + 54,
          top: h / 2 - 27,
          right: w / 2 + 160,
          bottom: h / 2 + 45,
        },
        status = { left: 5, top: 6, right: 166, bottom: 82 },
        actions = {
          left: w - 160,
          top: h - 112,
          right: w - 10,
          bottom: h - 10,
        },
        anchor = { x: w / 2 + side * 29, y: h / 2 + 7 };
      const avoid = [hero, warning, status, actions],
        dims = { w: Math.min(176, w * 0.48), h: 25 };
      const pt = placeLabel(anchor, dims.w, dims.h, { w, h }, avoid);
      assert(pt, "small screen should still place this particular case");
      const b = {
        left: pt.x - dims.w / 2,
        right: pt.x + dims.w / 2,
        top: pt.y - dims.h,
        bottom: pt.y,
      };
      assert(avoid.every((a) => !overlap(a, b)));
      assert(
        b.left >= 5 && b.right <= w - 5 && b.top >= 5 && b.bottom <= h - 5,
      );
      const distance = Math.hypot(
        Math.max(b.left - anchor.x, 0, anchor.x - b.right),
        Math.max(b.top - anchor.y, 0, anchor.y - b.bottom),
      );
      assert(distance <= 105);
    }
  assert.equal(
    placeLabel({ x: -2, y: 2 }, 55, 25, { w: 80, h: 100 }, []),
    null,
  );
  assert.equal(
    placeLabel({ x: 25, y: 30 }, 55, 25, { w: 80, h: 100 }, [
      { left: 0, right: 80, top: 0, bottom: 100 },
    ]),
    null,
  );
});

test("the contextual sign cannot cover the live sword or recovery, and the boat does not inherit a stale dodge lock", () => {
  const s = {
    hero: { x: 2, z: 1, phase: "idle" },
    tick: 17,
    epoch: 3,
    journey: { region: "land" },
  };
  assert(allowWorldLabel(s));
  s.hero.phase = "attack";
  s.tick = 18;
  assert(!allowWorldLabel(s));
  s.hero.phase = "idle";
  s.tick = 33;
  assert(!allowWorldLabel(s));
  s.tick = 35;
  assert(allowWorldLabel(s));
  s.hero.phase = "dodge";
  s.tick = 36;
  assert(!allowWorldLabel(s));
  s.journey.region = "sea";
  s.epoch++;
  assert(allowWorldLabel(s));
});
