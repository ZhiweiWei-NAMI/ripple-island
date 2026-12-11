import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  HUD_INTERACTIVE_SELECTOR,
  clampStickVisualCenter,
  isInteractiveHudTarget,
  isLeftHalfTouch,
  resolveDynamicStickAnchor,
  thumbTravel,
  type SafeBounds,
} from "../src/presentation/thumb.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import { Controls } from "../src/game/input.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

function mockTarget(matchedSelectors: string[]) {
  return {
    closest(selector: string) {
      const parts = selector.split(",").map((s) => s.trim());
      return matchedSelectors.some((m) => parts.includes(m)) ? {} : null;
    },
  };
}

test("T-CHK-042 positive: arbitrary left-half touchdowns dynamically anchor joystick and compute normalized drag vector", () => {
  const landscapeBounds: SafeBounds = { left: 10, top: 8, right: 834, bottom: 382 };
  const portraitBounds: SafeBounds = { left: 8, top: 20, right: 382, bottom: 824 };
  const diameter = 96;
  const landscapeRest = { x: 106, y: 311 };
  const portraitRest = { x: 69, y: 756 };

  // Arbitrary non-HUD locations across upper-left, mid-left, and near the 50% divider
  const touchdowns = [
    { name: "upper-left open field", pt: { x: 260, y: 80 }, bounds: landscapeBounds, restCenter: landscapeRest },
    { name: "mid-left center", pt: { x: 190, y: 195 }, bounds: landscapeBounds, restCenter: landscapeRest },
    { name: "near left-half right divider", pt: { x: 410, y: 220 }, bounds: landscapeBounds, restCenter: landscapeRest },
    { name: "portrait upper-mid left", pt: { x: 120, y: 340 }, bounds: portraitBounds, restCenter: portraitRest },
    { name: "portrait near 50% divider", pt: { x: 185, y: 520 }, bounds: portraitBounds, restCenter: portraitRest },
  ];

  for (const { name, pt, bounds, restCenter } of touchdowns) {
    assert.equal(isLeftHalfTouch(pt, bounds), true, `${name} should be inside left half`);
    const anchor = resolveDynamicStickAnchor(pt, restCenter, diameter, bounds, mockTarget([]));
    assert.ok(anchor, `${name} should dynamically spawn joystick`);
    assert.deepEqual(anchor.origin, pt, `${name} should anchor origin at exact touchdown point`);

    // Initial touchdown without drag produces zero drift
    const zero = thumbTravel(pt, anchor.origin, diameter);
    assert.equal(zero.x, 0, `${name} initial x must be 0`);
    assert.equal(zero.z, 0, `${name} initial z must be 0`);

    // Dragging diagonally from the dynamic anchor computes normalized vector <= 1
    const dragged = thumbTravel({ x: pt.x + 60, y: pt.y - 60 }, anchor.origin, diameter);
    const mag = Math.hypot(dragged.x, dragged.z);
    assert.ok(mag > 0.99 && mag <= 1.0001, `${name} full diagonal drag should normalize to unit circle, got ${mag}`);
    assert.ok(dragged.x > 0.7 && dragged.z < -0.7, `${name} diagonal vector should point north-east`);
  }
});

test("T-CHK-042 positive: edge touchdowns clamp visual dial inside safe bounds without steering drift", () => {
  const bounds: SafeBounds = { left: 12, top: 10, right: 832, bottom: 380 };
  const diameter = 96;
  const margin = diameter / 2 + 2; // 50px
  const restCenter = { x: 108, y: 308 };

  const edgeCases = [
    { x: 16, y: 200 }, // flush left edge
    { x: 20, y: 376 }, // flush bottom-left corner
    { x: 240, y: 14 }, // flush top edge in left half
  ];

  for (const pt of edgeCases) {
    const anchor = resolveDynamicStickAnchor(pt, restCenter, diameter, bounds, mockTarget([]));
    assert.ok(anchor, `edge touch (${pt.x}, ${pt.y}) should spawn joystick`);
    assert.ok(
      anchor.visualCenter.x >= bounds.left + margin &&
        anchor.visualCenter.x <= bounds.right - margin,
      `visualCenter.x (${anchor.visualCenter.x}) must stay clamped inside safe horizontal bounds`,
    );
    assert.ok(
      anchor.visualCenter.y >= bounds.top + margin &&
        anchor.visualCenter.y <= bounds.bottom - margin,
      `visualCenter.y (${anchor.visualCenter.y}) must stay clamped inside safe vertical bounds`,
    );
    // Logical origin stays at touch point so initial vector is strictly zero
    const initial = thumbTravel(pt, anchor.origin, diameter);
    assert.equal(initial.x, 0);
    assert.equal(initial.z, 0);
  }

  // Defensive check: narrow bounds smaller than diameter never produce NaN
  const narrow = clampStickVisualCenter({ x: 30, y: 30 }, 120, { left: 0, top: 0, right: 80, bottom: 80 });
  assert.equal(narrow.x, 40);
  assert.equal(narrow.y, 40);
});

test("T-CHK-042 positive: multi-touch isolation with right-hand buttons and immediate zero on lift/cancel/blur", () => {
  const evt = new EventTarget();
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const oldNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "window", { value: evt, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { getGamepads: () => [] },
    configurable: true,
  });

  try {
    const bounds: SafeBounds = { left: 0, top: 0, right: 844, bottom: 390 };
    const diameter = 96;
    const restCenter = { x: 100, y: 316 };
    const controls = new Controls(() => true, () => {}, () => {});
    const slots = new PointerSlots(controls);

    // 1. Left thumb lands in upper-mid left half (pointerId = 11)
    const leftTouch = { x: 230, y: 120 };
    const anchor = resolveDynamicStickAnchor(leftTouch, restCenter, diameter, bounds, mockTarget([]));
    assert.ok(anchor);
    assert.equal(slots.startStick(11), true);

    // Drag left thumb east
    const vec = thumbTravel({ x: leftTouch.x + 50, y: leftTouch.y }, anchor.origin, diameter);
    assert.equal(slots.moveStick(11, vec.x, vec.z), true);
    let frame = controls.frame();
    assert.ok(frame.x > 0.99 && Math.abs(frame.z) < 1e-6);

    // 2. Right thumb presses attack (pointerId = 22) and dodge (pointerId = 33) simultaneously
    assert.equal(slots.startButton(22, "attack", "touch"), true);
    assert.equal(slots.startButton(33, "dodge", "touch"), true);
    // Stray second finger attempting to hijack stick (pointerId = 44) is rejected
    assert.equal(slots.startStick(44), false);
    assert.equal(slots.wasStick(22), false);
    assert.equal(slots.wasStick(44), false);

    // Releasing right-hand buttons does NOT disturb left joystick
    slots.end(22);
    slots.end(33);
    frame = controls.frame();
    assert.ok(frame.x > 0.99, "right-hand button release must not reset left joystick");
    assert.equal(slots.wasStick(11), true);

    // 3. Matching pointerId pointerup zeroes movement immediately
    slots.end(11);
    frame = controls.frame();
    assert.equal(frame.x, 0);
    assert.equal(frame.z, 0);
    assert.equal(slots.wasStick(11), false);

    // 4. pointercancel also zeroes movement immediately
    assert.equal(slots.startStick(12), true);
    assert.equal(slots.moveStick(12, 0, -1), true);
    assert.ok(controls.frame().z < -0.99);
    slots.cancel(12);
    frame = controls.frame();
    assert.equal(frame.x, 0);
    assert.equal(frame.z, 0);

    // 5. Window blur / slots.clear() zeroes movement immediately
    assert.equal(slots.startStick(13), true);
    assert.equal(slots.moveStick(13, -1, 0), true);
    assert.ok(controls.frame().x < -0.99);
    slots.clear();
    frame = controls.frame();
    assert.equal(frame.x, 0);
    assert.equal(frame.z, 0);

    controls.dispose();
  } finally {
    if (oldWindow) Object.defineProperty(globalThis, "window", oldWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (oldNav) Object.defineProperty(globalThis, "navigator", oldNav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
});

test("T-CHK-042 negative: right-half touchdowns never spawn the virtual joystick", () => {
  const landscape: SafeBounds = { left: 10, top: 8, right: 834, bottom: 382 }; // splitX = 422
  const portrait: SafeBounds = { left: 0, top: 0, right: 390, bottom: 844 }; // splitX = 195
  const diameter = 96;
  const restCenter = { x: 106, y: 311 };

  const rightHalfTouches = [
    { pt: { x: 423, y: 200 }, bounds: landscape },
    { pt: { x: 640, y: 300 }, bounds: landscape },
    { pt: { x: 820, y: 120 }, bounds: landscape },
    { pt: { x: 196, y: 500 }, bounds: portrait },
    { pt: { x: 350, y: 700 }, bounds: portrait },
  ];

  for (const { pt, bounds } of rightHalfTouches) {
    assert.equal(isLeftHalfTouch(pt, bounds), false, `(${pt.x}, ${pt.y}) must be rejected as right-half`);
    assert.equal(
      resolveDynamicStickAnchor(pt, restCenter, diameter, bounds, mockTarget([])),
      null,
      `right-half touch (${pt.x}, ${pt.y}) must never spawn joystick`,
    );
  }
});

test("T-CHK-042 negative: interactive top-left HUD controls are never swallowed by joystick hit zone", () => {
  const bounds: SafeBounds = { left: 0, top: 0, right: 844, bottom: 390 };
  const diameter = 96;
  const restCenter = { x: 100, y: 316 };
  const topLeftPt = { x: 64, y: 48 };

  const hudSelectors = [
    "button",
    '[role="button"]',
    ".q-task",
    ".q-field-left",
    ".pf-vitals",
    ".pf-provision-shelf",
    ".pf-pause",
    ".pf-pack-shortcut",
    ".ri-npc-talk",
  ];

  for (const sel of hudSelectors) {
    assert.ok(HUD_INTERACTIVE_SELECTOR.includes(sel), `HUD_INTERACTIVE_SELECTOR should include ${sel}`);
    const target = mockTarget([sel]);
    assert.equal(isInteractiveHudTarget(target), true, `${sel} must be recognized as interactive HUD target`);
    assert.equal(
      resolveDynamicStickAnchor(topLeftPt, restCenter, diameter, bounds, target),
      null,
      `touch on ${sel} must not be swallowed by joystick`,
    );
  }
});

test("T-CHK-042 layout & wiring: full left-half reach, HUD z-index precedence, smooth return, and blur/visibility reset", () => {
  const thumbDeckCss = read("src/presentation/thumb-deck.css");
  const controlsTsx = read("src/presentation/controls.tsx");

  // Full left-half reach in landscape and portrait
  assert.match(
    thumbDeckCss,
    /\.q-touch\s+\.pf-left\s*\{[^}]*top\s*:\s*0[^}]*width\s*:\s*50%[^}]*height\s*:\s*100%/,
    "thumb-deck.css must expand .q-touch .pf-left to full left half (width:50%; height:100%)",
  );
  assert.match(
    thumbDeckCss,
    /@media\s*\(\s*max-aspect-ratio\s*:\s*1\s*\/\s*1\s*\)[\s\S]*?\.q-touch\s+\.pf-left\s*\{[^}]*width\s*:\s*50%\s*;\s*height\s*:\s*100%/,
    "portrait media query must preserve full left-half reach instead of shrinking to bottom-left box",
  );

  // HUD sits above transparent left-half reach
  assert.match(thumbDeckCss, /\.q-touch\s+\.q-left-thumb\s*\{\s*z-index\s*:\s*0\s*;\s*\}/);
  assert.match(
    thumbDeckCss,
    /\.q-touch\s+\.q-field-left\s*,\s*\.q-touch\s+\.q-pocket-head\s*,\s*\.q-touch\s+\.q-right-thumb\s*\{\s*z-index\s*:\s*2\s*;\s*\}/,
  );

  // Smooth return transition when not dragging, disabled under prefers-reduced-motion
  assert.match(thumbDeckCss, /\.q-touch\s+\.pf-stick:not\(\[data-dragging="1"\]\)\s*\{[^}]*transition\s*:\s*transform/);
  assert.match(
    thumbDeckCss,
    /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)[\s\S]*?\.q-touch\s+\.pf-stick\s*,\s*\.q-touch\s+\.pf-stick\s+\.pf-thumb\s*\{\s*transition\s*:\s*none\s*!important\s*;\s*\}/,
  );

  // Stick component wires dynamic anchor + visibilitychange/blur/resize reset
  assert.match(controlsTsx, /resolveDynamicStickAnchor\(/);
  assert.match(controlsTsx, /window\.addEventListener\("blur",\s*clean\)/);
  assert.match(controlsTsx, /document\.addEventListener\("visibilitychange",\s*onVisibility\)/);
});
