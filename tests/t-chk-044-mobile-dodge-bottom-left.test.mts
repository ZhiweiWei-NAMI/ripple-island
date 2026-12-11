import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CampaignGame } from "../src/game/campaign.ts";
import { Controls } from "../src/game/input.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";

await readyPhysics();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const clamp = (lo: number, val: number, hi: number) => Math.max(lo, Math.min(hi, val));

interface ViewportSpec {
  label: string;
  vw: number;
  vh: number;
  safeLeft?: number;
  safeRight?: number;
  safeTop?: number;
  safeBottom?: number;
}

/**
 * Evaluates the live CSS custom properties from src/presentation/thumb-deck.css
 * for a given mobile viewport and safe-area insets.
 */
function evaluateTouchDeckGeometry(thumbCss: string, vp: ViewportSpec) {
  // Confirm the exact radius-anchored rules exist in thumb-deck.css so the geometry
  // model stays locked to the actual production stylesheet.
  assert.match(
    thumbCss,
    /--dodge-gap\s*:\s*clamp\(\s*10px\s*,\s*1\.8%\s*,\s*16px\s*\)/,
    "thumb-deck.css must define compact --dodge-gap: clamp(10px, 1.8%, 16px)",
  );
  assert.match(
    thumbCss,
    /--dx\s*:\s*calc\(\s*\(\s*var\(--main\)\s*\+\s*var\(--sat\)\s*\)\s*\*\s*\.5\s*\+\s*var\(--dodge-gap\)\s*\)/,
    "thumb-deck.css must anchor --dx to half-sum of button diameters plus --dodge-gap",
  );
  assert.match(
    thumbCss,
    /--dy\s*:\s*clamp\(\s*7px\s*,\s*2\.6%\s*,\s*14px\s*\)/,
    "thumb-deck.css must define lower-left vertical offset --dy",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-dodge\s*\{\s*--size\s*:\s*var\(--sat\)\s*;\s*--x\s*:\s*calc\(\s*var\(--ax\)\s*\+\s*var\(--dx\)\s*\)\s*;\s*--y\s*:\s*calc\(\s*var\(--ay\)\s*-\s*var\(--dy\)\s*\)\s*;\s*\}/,
    ".q-touch .pf-dodge must position strictly left (+--dx from right edge) and below (---dy from bottom edge) of .pf-attack",
  );

  // Safe inset margins from field.css (--L/--R: max(17px, env(safe-area-inset-*)), --T: max(14px, ...), --B: max(15px, ...))
  const L = Math.max(17, vp.safeLeft ?? 0);
  const R = Math.max(17, vp.safeRight ?? 0);
  const T = Math.max(14, vp.safeTop ?? 0);
  const B = Math.max(15, vp.safeBottom ?? 0);

  const boxW = vp.vw - L - R;
  const boxH = vp.vh - T - B;
  const isPortrait = vp.vw <= vp.vh;

  let ax: number;
  let ay: number;
  let main: number;
  let sat: number;
  let dx: number;
  let dy: number;
  let sx: number;
  let sy: number;

  if (isPortrait) {
    assert.match(
      thumbCss,
      /@media\s*\(\s*max-aspect-ratio\s*:\s*1\s*\/\s*1\s*\)\s*\{\s*\.q-touch\s+\.pf-faces\s*\{[^}]*--ax\s*:\s*43px[^}]*--ay\s*:\s*50px[^}]*--dx\s*:\s*72px[^}]*--dy\s*:\s*11px[^}]*--main\s*:\s*66px[^}]*--sat\s*:\s*49px/,
      "portrait media query must preserve compact bottom-left dodge geometry",
    );
    ax = 43;
    ay = 50;
    main = 66;
    sat = 49;
    dx = 72;
    dy = 11;
    sx = 53;
    sy = 59;
  } else {
    ax = clamp(46, 0.098 * boxW, 113);
    ay = clamp(39, 0.163 * boxH, 95);
    main = clamp(62, Math.min(0.195 * vp.vh, 0.113 * vp.vw), 100);
    sat = clamp(46, Math.min(0.133 * vp.vh, 0.078 * vp.vw), 67);
    const dodgeGap = clamp(10, 0.018 * boxW, 16);
    dx = (main + sat) * 0.5 + dodgeGap;
    dy = clamp(7, 0.026 * boxH, 14);
    sx = clamp(37, 0.071 * boxW, 78);
    sy = clamp(46, 0.154 * boxH, 84);
  }

  // Screen coordinates (origin top-left; right: var(--x), bottom: var(--y), translate: 50% 50%
  // places element center at (vw - R - x, vh - B - y)).
  const attackX = vp.vw - R - ax;
  const attackY = vp.vh - B - ay;
  const dodgeX = vp.vw - R - (ax + dx);
  const dodgeY = vp.vh - B - (ay - dy);
  const guardX = vp.vw - R - (ax + sx);
  const guardY = vp.vh - B - (ay + sy);

  const rAttack = main / 2;
  const rDodge = sat / 2;
  const rDodgeCliff = Math.max(49, sat) / 2;
  const rGuard = sat / 2;

  const distAttackDodge = Math.hypot(dodgeX - attackX, dodgeY - attackY);
  const edgeGapAttackDodge = distAttackDodge - (rAttack + rDodge);
  const edgeGapAttackDodgeCliff = distAttackDodge - (rAttack + rDodgeCliff);
  const edgeGapDodgeGuard = Math.hypot(dodgeX - guardX, dodgeY - guardY) - (rDodge + rGuard);

  // Distance from dodge circle's bottom edge to the bottom safe-area boundary (vh - B).
  const safeBottomY = vp.vh - B;
  const dodgeBottomEdge = dodgeY + rDodge;
  const bottomClear = safeBottomY - dodgeBottomEdge;
  const dodgeLeftEdge = dodgeX - rDodge;
  const leftClear = dodgeLeftEdge - L;

  // Angle from attack center to dodge center in screen coordinates (x right, y down):
  // Left is 180°, down is 90° -> bottom-left quadrant is (90°, 180°).
  const angleDeg = (Math.atan2(dodgeY - attackY, dodgeX - attackX) * 180) / Math.PI;

  return {
    attackX,
    attackY,
    dodgeX,
    dodgeY,
    rAttack,
    rDodge,
    distAttackDodge,
    edgeGapAttackDodge,
    edgeGapAttackDodgeCliff,
    edgeGapDodgeGuard,
    bottomClear,
    leftClear,
    angleDeg,
  };
}

function withMockBrowserGlobals<T>(fn: () => T): T {
  const win = Object.getOwnPropertyDescriptor(globalThis, "window");
  const nav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  Object.defineProperty(globalThis, "window", { value: new EventTarget(), configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: { getGamepads: () => [] },
    configurable: true,
  });
  try {
    return fn();
  } finally {
    if (win) Object.defineProperty(globalThis, "window", win);
    else Reflect.deleteProperty(globalThis, "window");
    if (nav) Object.defineProperty(globalThis, "navigator", nav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
}

test("T-CHK-044: mobile dodge sits tightly adjacent to attack bottom-left across landscape & portrait phones", () => {
  const thumbCss = stripComments(read("src/presentation/thumb-deck.css"));

  const viewports: ViewportSpec[] = [
    { label: "iPhone SE landscape 667x375", vw: 667, vh: 375 },
    { label: "iPhone 13/14 landscape 844x390", vw: 844, vh: 390 },
    { label: "iPhone 13/14 landscape 844x390 + notch safe-area", vw: 844, vh: 390, safeLeft: 44, safeRight: 44, safeBottom: 21 },
    { label: "iPhone 15 Pro Max landscape 932x430", vw: 932, vh: 430 },
    { label: "iPhone 15 Pro Max landscape 932x430 + Dynamic Island safe-area", vw: 932, vh: 430, safeLeft: 59, safeRight: 59, safeBottom: 21 },
    { label: "Compact phone landscape 568x320", vw: 568, vh: 320 },
    { label: "Phone portrait 390x844", vw: 390, vh: 844, safeTop: 47, safeBottom: 34 },
  ];

  for (const vp of viewports) {
    const g = evaluateTouchDeckGeometry(thumbCss, vp);

    // 1. Strictly bottom-left quadrant relative to primary attack button
    assert.ok(
      g.dodgeX < g.attackX,
      `${vp.label}: dodge center must be left of attack center (dodgeX=${g.dodgeX.toFixed(1)}, attackX=${g.attackX.toFixed(1)})`,
    );
    assert.ok(
      g.dodgeY > g.attackY,
      `${vp.label}: dodge center must be below attack center (dodgeY=${g.dodgeY.toFixed(1)}, attackY=${g.attackY.toFixed(1)})`,
    );
    assert.ok(
      g.angleDeg >= 165 && g.angleDeg <= 176,
      `${vp.label}: dodge should sit on the lower-left thumb arc (angle=${g.angleDeg.toFixed(1)}°)`,
    );

    // 2. Compact edge-to-edge clearance: zero overlap, no wide-screen drift
    assert.ok(
      g.edgeGapAttackDodge >= 10 && g.edgeGapAttackDodge <= 18,
      `${vp.label}: attack-dodge edge gap must stay compact in [10px, 18px] (got ${g.edgeGapAttackDodge.toFixed(1)}px)`,
    );
    assert.ok(
      g.edgeGapAttackDodgeCliff >= 8.5,
      `${vp.label}: attack-dodge edge gap under [data-cliff-launch] must remain strictly positive (got ${g.edgeGapAttackDodgeCliff.toFixed(1)}px)`,
    );
    assert.ok(
      g.edgeGapDodgeGuard >= 12,
      `${vp.label}: dodge-guard edge gap must remain >= 12px (got ${g.edgeGapDodgeGuard.toFixed(1)}px)`,
    );

    // 3. Negative guard: bottom and left edges stay strictly inside safe-area bounds
    assert.ok(
      g.bottomClear >= 12,
      `${vp.label}: dodge button must not clip bottom safe area (bottomClear=${g.bottomClear.toFixed(1)}px)`,
    );
    assert.ok(
      g.leftClear >= 0,
      `${vp.label}: dodge button must stay inside left safe area (leftClear=${g.leftClear.toFixed(1)}px)`,
    );

    // 4. Negative guard: hit-point isolation (tapping dodge center never hits attack, and vice versa)
    assert.ok(
      g.distAttackDodge > g.rAttack + 10,
      `${vp.label}: dodge center must lie strictly outside attack hit circle`,
    );
    assert.ok(
      g.distAttackDodge > g.rDodge + 10,
      `${vp.label}: attack center must lie strictly outside dodge hit circle`,
    );
  }
});

test("T-CHK-044: instant pointerdown dodge trigger & zero-stickiness switching from move/attack", () => {
  const controlsTsx = read("src/presentation/controls.tsx");
  const thumbCss = stripComments(read("src/presentation/thumb-deck.css"));

  // Verify touch trigger fires on onPointerDown (never waiting for click/pointerup)
  assert.match(
    controlsTsx,
    /onPointerDown=\{\(e\)\s*=>\s*\{[\s\S]*?slots\.startButton\(e\.pointerId,\s*face\.id,\s*kind\)/,
    "ActionFace must trigger slots.startButton immediately inside onPointerDown",
  );
  assert.match(
    controlsTsx,
    /onClick=\{\(e\)\s*=>\s*\{\s*if\s*\(e\.detail\s*===\s*0\s*&&\s*face\.active\)/,
    "ActionFace onClick must ignore pointer clicks (only handle keyboard/AT detail===0)",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-face\s*\{[^}]*touch-action\s*:\s*none/,
    ".pf-face must set touch-action: none to prevent browser gesture delay",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-face\s*>\s*\*\s*\{\s*pointer-events\s*:\s*none\s*;\s*\}/,
    "child SVG/label inside .pf-face must set pointer-events: none so pointerdown always hits the button",
  );

  // Initialize CampaignGame outside mocked window globals so Rapier physics initializes cleanly
  const game = new CampaignGame("low");
  try {
    game.start();
    withMockBrowserGlobals(() => {
      const controls = new Controls(() => true, () => {}, () => {});
      const slots = new PointerSlots(controls);
      try {
        // Settle initial spawn frame
        game.step(controls.frame());
        assert.equal(game.state.hero.phase, "idle");

        // Case 1: Moving with left virtual thumbstick + instant dodge pointerdown (no pointerup yet)
        assert.ok(slots.startStick(1));
        assert.ok(slots.moveStick(1, 0.85, 0.25));
        game.step(controls.frame());
        assert.equal(game.state.hero.phase, "walk");

        const dodgeCountBefore = game.state.events.filter(e => e.kind === "dodge").length;
        assert.ok(slots.startButton(2, "dodge", "touch"));
        // Step immediately BEFORE calling slots.end(2) — must roll on the very next simulation tick
        game.step(controls.frame());
        assert.equal(game.state.hero.phase, "dodge", "dodge must trigger immediately on pointerdown without waiting for pointerup");
        assert.equal(
          game.state.events.filter(e => e.kind === "dodge").length,
          dodgeCountBefore + 1,
          "dodge event must emit on the exact press tick",
        );

        // Release dodge & stick, let dodge finish and stamina recover
        slots.end(2);
        slots.end(1);
        for (let i = 0; i < 45; i++) game.step(controls.frame());
        assert.equal(game.state.hero.phase, "idle");

        // Case 2: Rapid attack -> dodge switch (buffered mid-swing at phaseT=11, still holding attack pointer)
        assert.ok(slots.startButton(3, "attack", "touch"));
        game.step(controls.frame());
        assert.equal(game.state.hero.phase, "attack");

        // Advance into active swing before early cancel threshold (phaseT = 11)
        for (let i = 0; i < 10; i++) game.step(controls.frame());
        assert.equal(game.state.hero.phase, "attack");

        // Tap dodge while attack pointer 3 is still down (multi-touch / thumb slide)
        assert.ok(slots.startButton(4, "dodge", "touch"));
        let dodgedFromAttack = false;
        for (let i = 0; i < 6; i++) {
          game.step(controls.frame());
          if (game.state.hero.phase === "dodge") {
            dodgedFromAttack = true;
            break;
          }
        }
        assert.ok(
          dodgedFromAttack,
          "rapid attack -> dodge switch must buffer and transition cleanly into dodge without swallowing input",
        );

        // Release both pointers; confirm no sticky held state remains
        slots.end(4);
        slots.end(3);
        const released = controls.frame();
        assert.equal(released.heldDodge, false);
        assert.equal(released.heldAttack, false);
      } finally {
        slots.clear();
        controls.dispose();
      }
    });
  } finally {
    game.dispose();
  }
});

test("T-CHK-044 negative guard: desktop mode does not render circular virtual touch dodge button", () => {
  const questPanelsTsx = read("src/presentation/QuestPanels.tsx");
  const thumbCss = stripComments(read("src/presentation/thumb-deck.css"));
  const desktopCss = stripComments(read("src/presentation/desktop-key-deck.css"));

  // QuestPanels mounts .q-desktop (DesktopField) when touch===false, and .q-touch (TouchField) only when touch===true
  assert.match(
    questPanelsTsx,
    /const\s+Front\s*=\s*p\.touch\s*\?\s*TouchField\s*:\s*DesktopField/,
    "FieldSurface must switch between TouchField and DesktopField based on touch modality",
  );
  assert.match(
    questPanelsTsx,
    /className=\{"pf-overlay "\+\(p\.touch\?"q-touch":"q-desktop"\)\}/,
    "FieldSurface must isolate .q-touch and .q-desktop roots",
  );

  // All circular radial touch dodge rules in thumb-deck.css are strictly scoped under .q-touch
  assert.doesNotMatch(
    thumbCss,
    /(?:^|[},]\s*)\.pf-dodge\b/,
    "thumb-deck.css must never apply unscoped .pf-dodge radial rules outside .q-touch",
  );
  assert.match(
    thumbCss,
    /\.q-touch\s+\.pf-face\s*\{[^}]*border-radius\s*:\s*50%/,
    "circular virtual touch buttons must be scoped strictly to .q-touch",
  );

  // Desktop deck renders rectangular keycap pills under .q-desktop .pf-faces, not 50% circles
  assert.match(
    desktopCss,
    /\.pf-stage:is\(\[data-input="keys"\],\[data-input="pad"\]\)\s+\.q-desktop\s+\.pf-faces\s*\{/,
    "desktop-key-deck.css must style desktop controls under .q-desktop .pf-faces",
  );
  assert.doesNotMatch(
    desktopCss,
    /border-radius\s*:\s*50%/,
    "desktop keycap deck must not render circular virtual touch buttons",
  );
});
