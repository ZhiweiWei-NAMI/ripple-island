import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CampaignGame } from "../src/game/campaign.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import type { Diary } from "../src/game/simulation.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import {
  FACE_SLIDE_OUT_MARGIN_PX,
  isPointOutsideFaceBox,
  isStickStartAllowed,
  thumbOrigin,
  thumbTravel,
  type HitRectLike,
} from "../src/presentation/thumb.ts";

await readyPhysics();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readText = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const stripCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const loadFixture = (name: string): Diary =>
  JSON.parse(readText(`tests/fixtures/${name}.json`)) as Diary;

function withDomInputShell<T>(
  diary: Diary,
  run: (ctx: {
    game: CampaignGame;
    controls: Controls;
    slots: PointerSlots;
    attackCancels: () => number;
    step: () => ReturnType<Controls["frame"]>;
    steps: (n: number) => ReturnType<Controls["frame"]>[];
    openDrawerSuspend: () => void;
    closeDrawerResume: () => void;
  }) => T,
): T {
  const game = new CampaignGame("low");
  assert.ok(game.load(diary), "expected fixture diary to load");
  game.start();

  const keys = ["window", "HTMLInputElement", "HTMLTextAreaElement", "HTMLButtonElement"] as const;
  const saved = Object.fromEntries(keys.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  const define = (k: string, value: unknown) =>
    Object.defineProperty(globalThis, k, {
      value,
      configurable: true,
      writable: true,
    });
  define("window", new EventTarget());
  for (const k of ["HTMLInputElement", "HTMLTextAreaElement", "HTMLButtonElement"])
    define(k, class {});

  let cancelledCount = 0;
  let panelPlaying = true;
  const controls = new Controls(
    () => panelPlaying && game.state.playing && !game.state.paused,
    () => {},
    () => {
      panelPlaying = false;
      slots.clear();
      game.cancelContactIntents();
      game.pause(true);
      controls.clear();
    },
  );
  const slots = new PointerSlots(controls, () => {
    cancelledCount++;
    game.cancelAttackContactIntent();
  });

  const step = () => {
    const frame = controls.frame();
    game.step(frame);
    return frame;
  };
  const steps = (n: number) => Array.from({ length: n }, step);
  const openDrawerSuspend = () => {
    panelPlaying = false;
    slots.clear();
    game.cancelContactIntents();
    game.pause(true);
    controls.clear();
  };
  const closeDrawerResume = () => {
    controls.clear();
    game.pause(false);
    panelPlaying = true;
  };

  try {
    return run({
      game,
      controls,
      slots,
      attackCancels: () => cancelledCount,
      step,
      steps,
      openDrawerSuspend,
      closeDrawerResume,
    });
  } finally {
    slots.clear();
    controls.dispose();
    game.dispose();
    for (const k of keys) {
      if (saved[k]) Object.defineProperty(globalThis, k, saved[k]!);
      else Reflect.deleteProperty(globalThis, k);
    }
  }
}

test("multitouch positive: left finger (pointerId=1) stick steering runs concurrently with right fingers (pointerId=2..6) attack combo, heavy charge, dodge, guard, tea, and interact with zero cross-release interference", () => {
  const diary = loadFixture("earned-break-wind-gate");
  diary.hero.hp = 62;

  withDomInputShell(diary, ({ game, controls, slots, step, steps }) => {
    const s = game.state;
    assert.ok(game.journey.skills.includes("tide"));
    assert.ok(game.journey.skills.includes("break"));

    // 1. Left thumb (pointerId = 1) lands on left pad and drags full right to sprint.
    const stickCenter = { x: 86, y: 295 };
    const diameter = 94;
    const origin = thumbOrigin({ x: 88, y: 294 }, stickCenter, diameter);
    assert.ok(slots.startStick(1));
    const dragRight = thumbTravel({ x: origin.x + 48, y: origin.y }, origin, diameter);
    assert.ok(dragRight.x > 0.95 && Math.abs(dragRight.z) < 1e-6);
    assert.ok(slots.moveStick(1, dragRight.x, dragRight.z));

    const startX = s.hero.x;
    const walkFrames = steps(10);
    assert.ok(walkFrames.every((f) => f.run && Math.abs(f.x - dragRight.x) < 1e-6));
    assert.ok(s.hero.x > startX + 0.2, "hero must advance right under pointerId=1");

    // 2. Right thumb (pointerId = 2) short-taps normal attack combo while left thumb holds stick;
    //    releasing pointerId = 2 MUST NOT zero pointerId = 1 movement vector.
    const swingsBefore = s.events.filter((e) => e.kind === "swing" && e.source === "hero").length;
    assert.ok(slots.startButton(2, "attack", "touch"));
    const tap1 = step();
    assert.ok(tap1.edges.has("attack") && tap1.heldAttack && Math.abs(tap1.x - dragRight.x) < 1e-6);
    assert.ok(slots.end(2));
    const postRelease1 = steps(25);
    assert.ok(
      postRelease1.every((f) => !f.heldAttack && Math.abs(f.x - dragRight.x) < 1e-6 && f.run),
      "releasing right-hand attack must never zero left-hand stick vector",
    );
    assert.ok(slots.startButton(2, "attack", "touch"));
    step();
    assert.ok(slots.end(2));
    steps(26);
    const swingsAfter = s.events.filter((e) => e.kind === "swing" && e.source === "hero").length;
    assert.equal(swingsAfter - swingsBefore, 2, "expected 2 combo swings while moving");

    // 3. Right finger (pointerId = 2) long-presses attack to charge heavy break while left finger
    //    changes direction AND lifts (pointerId = 1 pointerup); charge progress MUST NOT drop!
    assert.ok(slots.startButton(2, "attack", "touch"));
    for (let i = 0; i < 12; i++) {
      const f = step();
      assert.ok(f.heldAttack);
    }
    assert.ok((game.chargeStatus?.heldTicks ?? 0) >= 12 && !game.chargeStatus?.ready);

    // Left finger steers up-left mid-charge, then lifts completely before charge finishes.
    const dragUpLeft = thumbTravel({ x: origin.x - 40, y: origin.y - 35 }, origin, diameter);
    assert.ok(slots.moveStick(1, dragUpLeft.x, dragUpLeft.z));
    for (let i = 0; i < 5; i++) {
      const f = step();
      assert.ok(f.heldAttack && f.x < -0.5 && f.z < -0.4);
    }
    assert.ok(slots.end(1), "left finger lifts mid-charge");
    for (let i = 0; i < 7; i++) {
      const f = step();
      assert.ok(f.heldAttack && f.x === 0 && f.z === 0);
    }
    assert.equal(s.hero.phase, "charge");
    assert.equal(game.chargeStatus?.ready, true, "lifting left stick must not interrupt right-hand heavy charge");

    // Releasing right finger unleashes heavy-start -> heavy-impact.
    assert.ok(slots.end(2));
    steps(16);
    assert.ok(s.events.some((e) => e.kind === "heavy-start"));
    assert.ok(s.events.some((e) => e.kind === "heavy-impact"));
    steps(20);

    // 4. Re-engage left stick (pointerId = 1) while right finger (pointerId = 3) taps dodge,
    //    and right finger (pointerId = 5) drinks warm tea; releasing either preserves left stick.
    assert.ok(slots.startStick(1));
    assert.ok(slots.moveStick(1, -1, 0));
    steps(4);

    const hpBeforeTea = s.hero.hp;
    controls.press("tea", "touch");
    controls.release("tea");
    const teaFrame = step();
    assert.ok(teaFrame.edges.has("tea") && teaFrame.x === -1);
    assert.ok(s.hero.hp > hpBeforeTea, "drinking tea while steering must heal hero");

    const dodgesBefore = s.events.filter((e) => e.kind === "dodge").length;
    assert.ok(slots.startButton(3, "dodge", "touch"));
    const dodgeFrame = step();
    assert.ok(dodgeFrame.edges.has("dodge") && dodgeFrame.x === -1);
    assert.ok(slots.end(3));
    const afterDodge = steps(22);
    assert.equal(s.events.filter((e) => e.kind === "dodge").length, dodgesBefore + 1);
    assert.ok(afterDodge.every((f) => !f.heldDodge && f.x === -1));

    // 5. Right finger (pointerId = 4) holds Tide Shield (guard) while left finger steers,
    //    then left finger lifts stick — shield MUST remain held until pointerId = 4 releases.
    assert.ok(slots.startButton(4, "guard", "touch"));
    const guardStart = steps(6);
    assert.ok(guardStart.every((f) => f.heldGuard && f.x === -1));
    assert.equal(s.hero.phase, "guard");

    assert.ok(slots.end(1), "left finger releases stick while right finger holds guard");
    const guardStillHeld = steps(8);
    assert.ok(guardStillHeld.every((f) => f.heldGuard && f.x === 0 && f.z === 0));
    assert.equal(s.hero.phase, "guard", "releasing left stick must never drop right-hand Tide Shield");

    assert.ok(slots.end(4), "right finger releases guard");
    const afterGuardRelease = step();
    assert.ok(!afterGuardRelease.heldGuard && s.hero.phase === "idle");

    // 6. Concurrent left stick + right interact edge (pointerId = 6) with clean cross-release.
    assert.ok(slots.startStick(1));
    assert.ok(slots.moveStick(1, 0, -1));
    assert.ok(slots.startButton(6, "interact", "touch"));
    const interactFrame = controls.frame();
    assert.ok(interactFrame.edges.has("interact") && interactFrame.z === -1);
    assert.ok(slots.end(6));
    const stillSteering = controls.frame();
    assert.ok(!stillSteering.edges.has("interact") && stillSteering.z === -1);
    assert.ok(slots.end(1));
    assert.equal(slots.activeCount, 0);
  });
});

test("multitouch negative: duplicate pointerdown, single-finger pointercancel / slide-out, cross-half-screen rejection, and drawer/pause suspend zero-stickiness", () => {
  // 1. Cross-half-screen & bounds rejection across 844x390, 667x375, and 568x320 viewports.
  for (const [vw, vh] of [
    [844, 390],
    [667, 375],
    [568, 320],
  ] as const) {
    const stageRect: HitRectLike = { left: 0, top: 0, right: vw, bottom: vh, width: vw, height: vh };
    const leftReachRect: HitRectLike = {
      left: 0,
      top: vh * 0.5,
      right: vw * 0.5,
      bottom: vh,
      width: vw * 0.5,
      height: vh * 0.5,
    };
    assert.equal(isStickStartAllowed(vw * 0.22, vh * 0.76, leftReachRect, stageRect), true);
    assert.equal(
      isStickStartAllowed(vw * 0.5 + 1, vh * 0.76, { ...leftReachRect, right: vw, width: vw }, stageRect),
      false,
      `right-half touch at ${vw}x${vh} must be rejected by left stick`,
    );
    assert.equal(
      isStickStartAllowed(vw * 0.22, vh * 0.5 - 2, leftReachRect, stageRect),
      false,
      `touch above stick reach area at ${vw}x${vh} must be rejected`,
    );
  }

  // 2. Slide-out hit-box boundary helper: allows natural thumb roll within margin, cancels beyond margin.
  const attackRect: HitRectLike = { left: 720, top: 280, right: 796, bottom: 356, width: 76, height: 76 };
  assert.equal(isPointOutsideFaceBox(758, 318, attackRect), false);
  assert.equal(isPointOutsideFaceBox(720 - FACE_SLIDE_OUT_MARGIN_PX, 318, attackRect), false);
  assert.equal(isPointOutsideFaceBox(720 - FACE_SLIDE_OUT_MARGIN_PX - 1, 318, attackRect), true);
  assert.equal(isPointOutsideFaceBox(300, 318, attackRect), true);

  // 3. Duplicate pointerdown, single-finger pointercancel, and drawer-open auto-suspend in live game.
  const diary = loadFixture("earned-break-wind-gate");
  withDomInputShell(
    diary,
    ({ game, controls, slots, attackCancels, step, steps, openDrawerSuspend, closeDrawerResume }) => {
      const s = game.state;

      // Duplicate pointerdown & ownership isolation
      assert.equal(slots.startStick(1), true);
      assert.equal(slots.startStick(1), false, "duplicate pointerdown with same pointerId on stick must fail");
      assert.equal(slots.startStick(2), false, "second finger must not hijack active stick");
      assert.equal(slots.startButton(1, "attack", "touch"), false, "stick pointerId must not claim action button");
      assert.equal(slots.moveStick(1, Number.NaN, 0), false, "NaN coordinates must be rejected");
      assert.equal(slots.moveStick(99, 1, 0), false, "unowned right-half finger move must not steer stick");
      assert.equal(slots.moveStick(1, 0.75, -0.5), true);

      assert.equal(slots.startButton(2, "attack", "touch"), true);
      assert.equal(slots.startButton(2, "attack", "touch"), false, "duplicate button pointerdown must fail");
      assert.equal(slots.startButton(2, "guard", "touch"), false, "same pointerId cannot claim second button");
      step(); // commit initial attack swing so hero is in attack -> charge progression
      assert.equal(slots.startButton(3, "guard", "touch"), true);

      // Charge attack to ready while holding stick (pointerId=1) and guard-held finger (pointerId=3),
      // then cancel ONLY pointerId=2 (simulating pointercancel or sliding off the attack button).
      steps(22);
      assert.equal(game.chargeStatus?.ready, true);
      const spBeforeCancel = s.hero.stamina;
      const heavyBefore = s.events.filter((e) => e.kind === "heavy-start").length;

      assert.equal(slots.cancel(2), true);
      assert.equal(slots.cancel(2), false, "idempotent second cancel after lostpointercapture must no-op");
      assert.equal(attackCancels(), 1);
      assert.equal(game.chargeStatus, null);
      assert.equal(s.chargeAim, null);

      const afterSingleCancel = step();
      const norm = Math.max(1, Math.hypot(0.75, -0.5));
      assert.ok(Math.abs(afterSingleCancel.x - 0.75 / norm) < 1e-6);
      assert.ok(Math.abs(afterSingleCancel.z - -0.5 / norm) < 1e-6);
      assert.equal(afterSingleCancel.heldGuard, true, "pointerId=3 guard must survive pointerId=2 cancel");
      assert.equal(afterSingleCancel.heldAttack, false);
      assert.equal(s.events.filter((e) => e.kind === "heavy-start").length, heavyBefore);
      assert.ok(s.hero.stamina >= spBeforeCancel, "cancelled charge must not spend heavy stamina");

      assert.equal(slots.end(3), true);
      step();

      // Partial mid-charge (12 ticks, < 23) interrupted by opening backpack / pause drawer:
      // must clear all contacts AND reset partial attackHeld so resuming has zero sticky state or carry-over ticks.
      assert.equal(slots.startButton(4, "attack", "touch"), true);
      step();
      assert.equal(slots.startButton(5, "guard", "touch"), true);
      steps(11);
      assert.equal(game.chargeStatus?.heldTicks, 12);

      openDrawerSuspend();
      assert.equal(slots.activeCount, 0);
      assert.equal(game.state.paused, true);
      const whilePaused = controls.frame();
      assert.equal(whilePaused.x, 0);
      assert.equal(whilePaused.z, 0);
      assert.equal(whilePaused.run, false);
      assert.equal(whilePaused.heldAttack, false);
      assert.equal(whilePaused.heldGuard, false);
      assert.equal(whilePaused.heldDodge, false);
      assert.equal(whilePaused.edges.size, 0);

      closeDrawerResume();
      const swingsAtResume = s.events.filter((e) => e.kind === "swing").length;
      const resumedFrames = steps(15);
      assert.ok(
        resumedFrames.every((f) => f.x === 0 && f.z === 0 && !f.heldAttack && !f.heldGuard && f.edges.size === 0),
      );
      assert.equal(s.hero.phase, "idle");
      assert.equal(s.events.filter((e) => e.kind === "swing").length, swingsAtResume, "no phantom swing after resume");

      // A fresh 12-tick press after closing drawer starts cleanly from 1..12 (never 12+12=24!).
      assert.equal(slots.startButton(7, "attack", "touch"), true);
      steps(12);
      assert.equal(game.chargeStatus?.heldTicks, 12);
      assert.equal(game.chargeStatus?.ready, false);
      assert.equal(slots.end(7), true);
    },
  );
});

test("CSS & mobile landscape layout geometry (844x390, 667x375, 568x320): all interactive hit targets >= 44x44px, zero adjacent hit-box overlap, and touch-action/user-select/callout guards enforced", () => {
  const clamp = (lo: number, val: number, hi: number) => Math.min(hi, Math.max(lo, val));

  for (const [vw, vh] of [
    [844, 390],
    [667, 375],
    [568, 320],
  ] as const) {
    const L = vw <= 370 ? 5 : vw <= 920 ? 12 : 17;
    const R = L;
    const T = vh <= 490 ? 6 : vw <= 920 ? 10 : 14;
    const B = vh <= 490 ? 7 : vw <= 920 ? 10 : 15;
    const safeW = vw - L - R;
    const safeH = vh - T - B;

    // 1. Right-thumb radial action buttons (thumb-deck.css + island-paper-ui.css cliff-launch variant)
    const ax = clamp(46, 0.098 * safeW, 113);
    const ay = clamp(39, 0.163 * safeH, 95);
    const dx = clamp(55, 0.111 * safeW, 114);
    const dyDodge = clamp(5, 0.021 * safeH, 13);
    const sx = clamp(37, 0.071 * safeW, 78);
    const sy = clamp(46, 0.154 * safeH, 84);
    const ix = clamp(12, 0.028 * safeW, 30);
    const iy = clamp(53, 0.182 * safeH, 95);
    const mainSize = clamp(62, Math.min(0.195 * vh, 0.113 * vw), 100);
    const satSize = clamp(46, Math.min(0.133 * vh, 0.078 * vw), 67);

    for (const cliffLaunch of [false, true]) {
      const dodgeSize = cliffLaunch ? Math.max(49, satSize) : satSize;
      const circles = [
        { id: "attack", cx: vw - R - ax, cy: vh - B - ay, d: mainSize },
        { id: "dodge", cx: vw - R - (ax + dx), cy: vh - B - (ay - dyDodge), d: dodgeSize },
        { id: "guard", cx: vw - R - (ax + sx), cy: vh - B - (ay + sy), d: satSize },
        { id: "interact", cx: vw - R - (ax - ix), cy: vh - B - (ay + iy), d: satSize },
      ];
      for (const c of circles) {
        assert.ok(c.d >= 44, `${vw}x${vh} ${c.id} diameter ${c.d} must be >= 44px`);
        assert.ok(
          c.cx - c.d / 2 >= vw * 0.5,
          `${vw}x${vh} ${c.id} must remain strictly in the right half of the viewport`,
        );
      }
      for (let i = 0; i < circles.length; i++) {
        for (let j = i + 1; j < circles.length; j++) {
          const a = circles[i],
            b = circles[j];
          const centerDist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
          const minRequired = a.d / 2 + b.d / 2;
          assert.ok(
            centerDist >= minRequired + 3,
            `${vw}x${vh} (cliffLaunch=${cliffLaunch}) ${a.id} vs ${b.id} overlap or too close: dist=${centerDist.toFixed(2)} < ${minRequired.toFixed(2)}+3`,
          );
        }
      }
    }

    // 2. Left-thumb stick & top-right pocket toolbar buttons
    const stickDiameter = clamp(76, Math.min(0.241 * vh, 0.148 * vw), 119);
    assert.ok(stickDiameter >= 76, `${vw}x${vh} stick ring diameter ${stickDiameter} must be >= 76px (>= 44px)`);
    const leftReachW = Math.max(134, 0.5 * vw);
    const leftReachH = Math.max(97, 0.5 * vh);
    assert.equal(leftReachW, 0.5 * vw, `${vw}x${vh} left thumb reach stays within left 50%`);
    assert.ok(leftReachH >= 160);

    // Top-right toolbar: [pack-shortcut] --(8px)-- [mini chart] --(5px)-- [pause 44x44]
    const pauseRect = { left: vw - R - 44, top: T, right: vw - R, bottom: T + 44, w: 44, h: 44 };
    const chartW = Math.max(52, (vw <= 650 ? 50 : 58) + 8);
    const chartH = Math.max(44, (vw <= 650 ? 42 : 44) + 8);
    const miniRect = {
      left: pauseRect.left - 5 - chartW,
      top: T,
      right: pauseRect.left - 5,
      bottom: T + chartH,
      w: chartW,
      h: chartH,
    };
    const packRect = {
      left: miniRect.left - 8 - 57,
      top: T,
      right: miniRect.left - 8,
      bottom: T + 44,
      w: 57,
      h: 44,
    };
    for (const [name, b] of [
      ["pause", pauseRect],
      ["mini-chart", miniRect],
      ["pack-shortcut", packRect],
    ] as const) {
      assert.ok(b.w >= 44 && b.h >= 44, `${vw}x${vh} ${name} must be >= 44x44px`);
    }
    assert.ok(packRect.right <= miniRect.left - 5 && miniRect.right <= pauseRect.left - 5);
  }

  // 3. Static stylesheet contract verification across all presentation CSS sheets
  const islandPaperCss = stripCssComments(readText("src/presentation/island-paper-ui.css"));
  const assetBookCss = stripCssComments(readText("src/presentation/asset-book.css"));
  const voyagePaperCss = stripCssComments(readText("src/presentation/voyage-paper.css"));
  const questLayoutCss = stripCssComments(readText("src/presentation/quest-layout.css"));
  const vitalTeaCss = stripCssComments(readText("src/presentation/vital-tea.css"));
  const npcBubbleCss = stripCssComments(readText("src/presentation/npc-bubble.css"));
  const fieldCapacityCss = stripCssComments(readText("src/presentation/field-capacity.css"));
  const purpleHeavyCss = stripCssComments(readText("src/presentation/purple-heavy-lesson.css"));
  const openingCoverCss = stripCssComments(readText("src/presentation/opening-cover.css"));
  const fieldCss = stripCssComments(readText("src/presentation/field.css"));
  const thumbDeckCss = stripCssComments(readText("src/presentation/thumb-deck.css"));
  const gearStudioCss = stripCssComments(readText("src/presentation/gear-studio.css"));
  const stickCss = stripCssComments(readText("src/presentation/contrib/stick/stick.css"));
  const fourSlotsCss = stripCssComments(readText("src/presentation/contrib/four-action-slots/four-action-slots.css"));

  assert.match(
    islandPaperCss,
    /\.pf-stage\.pf-touch\s+\.pf-sheet\s+:is\(button,\[role="button"\],\[role="switch"\],summary,select,input\[type="range"\]\)\s*\{\s*min-width\s*:\s*44px\s*;\s*min-height\s*:\s*44px\s*;/,
    "island-paper-ui.css must enforce >= 44x44px on all touch sheet interactive controls",
  );
  assert.match(
    islandPaperCss,
    /\.pf-stage\.pf-touch\s+\.pack-sheet\s+\.pack-layout\s+\.pack-tile:is\(\[aria-pressed="true"\],:focus-visible\)\s*\{\s*transform\s*:\s*none\s*;/,
    "touch pack-tile hit boxes must remain unscaled to prevent grid neighbor overlap",
  );
  assert.match(
    assetBookCss,
    /\.pf-stage\s+\.pf-sheet:has\(\.pf-guide\)\s+\.pf-primary[\s\S]*?min-block-size\s*:\s*44px\s*;\s*min-inline-size\s*:\s*44px\s*;/,
    "asset-book.css must match .pf-sheet:has(.pf-guide) controls with >= 44x44px floor",
  );
  assert.doesNotMatch(
    voyagePaperCss,
    /@keyframes\s+voyage-(?:lift|open)\s*\{[^}]*scale\(/,
    "voyage-lift and voyage-open must not scale modal controls below 44px",
  );
  assert.match(questLayoutCss, /\.q-touch\s+\.q-task-switch\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/);
  assert.match(questLayoutCss, /\.q-touch\s+\.q-log-open\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/);
  assert.match(vitalTeaCss, /\.pf-stage\s+\.q-touch\s+\.pf-provision-shelf\s*>\s*\.pf-tea\s*\{[^}]*width\s*:\s*101px[^}]*height\s*:\s*44px/);
  assert.match(npcBubbleCss, /\.ri-npc-talk\s+\.ri-npc-exit\s*,\s*\.ri-npc-talk\s+\.ri-npc-turn\s*\{[^}]*min-width\s*:\s*52px[^}]*min-height\s*:\s*52px/);
  assert.match(npcBubbleCss, /\.ri-npc-ready\s*\{[^}]*width\s*:\s*44px[^}]*height\s*:\s*47px/);
  assert.match(fieldCapacityCss, /\.pf-stage\s+\.pf-trail-sheet\s+button\s*\{[^}]*width\s*:\s*44px[^}]*min-height\s*:\s*44px/);
  assert.match(purpleHeavyCss, /\.phl-sheet\s+\.phl-close\s*\{[^}]*min-width\s*:\s*62px[^}]*min-height\s*:\s*44px/);
  assert.match(openingCoverCss, /\.pf-stage\s+\.ripple-launch-actions\s+button\s*\{[\s\S]*?min-height\s*:\s*max\(44px[\s\S]*?min-width\s*:\s*44px/);
  assert.match(gearStudioCss, /\.gear-tea\s+summary\s*\{[^}]*min-width\s*:\s*44px[^}]*min-height\s*:\s*44px/);

  for (const [name, css] of [
    ["field.css", fieldCss],
    ["thumb-deck.css", thumbDeckCss],
    ["stick.css", stickCss],
    ["four-action-slots.css", fourSlotsCss],
  ] as const) {
    assert.match(css, /touch-action\s*:\s*none/, `${name} must enforce touch-action: none`);
    assert.match(css, /user-select\s*:\s*none/, `${name} must enforce user-select: none`);
    assert.match(css, /-webkit-user-select\s*:\s*none/, `${name} must enforce -webkit-user-select: none`);
    assert.match(css, /-webkit-touch-callout\s*:\s*none/, `${name} must enforce -webkit-touch-callout: none`);
  }
});
