import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  TOUCH_ARC_SPEC,
  circleEdgeGap,
  computeTouchFaceLayout,
  intersectsCentralViewport,
  isWithinSafeBounds,
  polarFromAttack,
  type TouchViewport,
} from "../src/presentation/touch-arc-layout.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const MOBILE_LANDSCAPE_VIEWPORTS: Array<{ name: string; vp: TouchViewport }> = [
  { name: "iPhone SE / 8 landscape (667x375)", vp: { width: 667, height: 375 } },
  {
    name: "iPhone 667x375 with notch & home-bar safe insets",
    vp: { width: 667, height: 375, safeArea: { left: 44, right: 44, top: 0, bottom: 21 } },
  },
  { name: "Android compact landscape (740x360)", vp: { width: 740, height: 360 } },
  { name: "iPhone 13/14 landscape (844x390)", vp: { width: 844, height: 390 } },
  {
    name: "iPhone 13/14 landscape (844x390) with notch safe insets",
    vp: { width: 844, height: 390, safeArea: { left: 47, right: 47, top: 0, bottom: 21 } },
  },
  { name: "iPhone 15/16 Pro Max landscape (932x430)", vp: { width: 932, height: 430 } },
  {
    name: "iPhone 15/16 Pro Max landscape (932x430) with Dynamic Island safe insets",
    vp: { width: 932, height: 430, safeArea: { left: 59, right: 59, top: 0, bottom: 21 } },
  },
  {
    name: "iPhone 14 landscape with cliff-launch expanded dodge (844x390)",
    vp: {
      width: 844,
      height: 390,
      safeArea: { left: 47, right: 47, top: 0, bottom: 21 },
      cliffLaunchDodge: true,
    },
  },
];

test("T-CHK-045: thumb-deck.css defines exact upper-arc custom properties matching TOUCH_ARC_SPEC", () => {
  const css = stripComments(read("src/presentation/thumb-deck.css"));

  assert.match(
    css,
    /--arc-gap\s*:\s*clamp\(\s*11px\s*,\s*2\.6vh\s*,\s*16px\s*\)/,
    "thumb-deck.css must define --arc-gap: clamp(11px, 2.6vh, 16px)",
  );
  assert.match(
    css,
    /--arc-r\s*:\s*calc\(\s*\(\s*var\(--main\)\s*\+\s*var\(--sat\)\s*\)\s*\/\s*2\s*\+\s*var\(--arc-gap\)\s*\)/,
    "thumb-deck.css must anchor --arc-r to (main + sat)/2 + --arc-gap",
  );
  assert.match(
    css,
    new RegExp(`--sx\\s*:\\s*calc\\(\\s*var\\(--arc-r\\)\\s*\\*\\s*${TOUCH_ARC_SPEC.guardCos}\\s*\\)`),
    "guard horizontal arc offset --sx must match TOUCH_ARC_SPEC.guardCos",
  );
  assert.match(
    css,
    new RegExp(`--sy\\s*:\\s*calc\\(\\s*var\\(--arc-r\\)\\s*\\*\\s*${TOUCH_ARC_SPEC.guardSin}\\s*\\)`),
    "guard vertical arc offset --sy must match TOUCH_ARC_SPEC.guardSin",
  );
  assert.match(
    css,
    new RegExp(
      `--ix\\s*:\\s*min\\(\\s*calc\\(\\s*var\\(--arc-r\\)\\s*\\*\\s*${TOUCH_ARC_SPEC.interactCos}\\s*\\)\\s*,\\s*max\\(\\s*0px\\s*,\\s*calc\\(\\s*var\\(--ax\\)\\s*-\\s*var\\(--sat\\)\\s*\\/\\s*2\\s*\\)\\s*\\)\\s*\\)`,
    ),
    "interact horizontal arc offset --ix must clamp inside right safe-area boundary",
  );
  assert.match(
    css,
    new RegExp(`--iy\\s*:\\s*calc\\(\\s*var\\(--arc-r\\)\\s*\\*\\s*${TOUCH_ARC_SPEC.interactSin}\\s*\\)`),
    "interact vertical arc offset --iy must match TOUCH_ARC_SPEC.interactSin",
  );
  assert.match(
    css,
    /\.q-touch\s+\.pf-guard\s*\{[^}]*--x\s*:\s*calc\(\s*var\(--ax\)\s*\+\s*var\(--sx\)\s*\)[^}]*--y\s*:\s*calc\(\s*var\(--ay\)\s*\+\s*var\(--sy\)\s*\)/,
    ".q-touch .pf-guard must position above-left of attack via --sx and --sy",
  );
  assert.match(
    css,
    /\.q-touch\s+\.pf-interact\s*\{[^}]*--x\s*:\s*calc\(\s*var\(--ax\)\s*-\s*var\(--ix\)\s*\)[^}]*--y\s*:\s*calc\(\s*var\(--ay\)\s*\+\s*var\(--iy\)\s*\)/,
    ".q-touch .pf-interact must position above-right of attack via --ix and --iy",
  );
});

test("T-CHK-045 (positive): guard and interact sit on upper arc above attack with >= 8px gaps across mobile viewports", () => {
  for (const { name, vp } of MOBILE_LANDSCAPE_VIEWPORTS) {
    const layout = computeTouchFaceLayout(vp);
    const { attack, dodge, guard, interact } = layout;

    // 1. Upper arc placement: both centers strictly above primary attack center
    assert.ok(
      guard.cy < attack.cy,
      `${name}: guard centerY (${guard.cy.toFixed(1)}) must be above attack centerY (${attack.cy.toFixed(1)})`,
    );
    assert.ok(
      interact.cy < attack.cy,
      `${name}: interact centerY (${interact.cy.toFixed(1)}) must be above attack centerY (${attack.cy.toFixed(1)})`,
    );

    const guardPolar = polarFromAttack(guard, attack);
    const interactPolar = polarFromAttack(interact, attack);

    // Coherent arc radius around attack center (within <= 4px even if right-edge clamp engages)
    assert.ok(
      Math.abs(guardPolar.radius - interactPolar.radius) <= 4,
      `${name}: guard radius (${guardPolar.radius.toFixed(1)}) and interact radius (${interactPolar.radius.toFixed(1)}) should share upper arc`,
    );

    // Angular span on the upper arc: guard upper-left (-150..-110 deg), interact upper-right/top (-95..-60 deg)
    assert.ok(
      guardPolar.angleDeg >= -150 && guardPolar.angleDeg <= -110,
      `${name}: guard angle ${guardPolar.angleDeg.toFixed(1)}deg outside upper-left arc [-150, -110]`,
    );
    assert.ok(
      interactPolar.angleDeg >= -95 && interactPolar.angleDeg <= -60,
      `${name}: interact angle ${interactPolar.angleDeg.toFixed(1)}deg outside upper arc [-95, -60]`,
    );
    assert.ok(
      guard.cx < interact.cx,
      `${name}: guard (${guard.cx.toFixed(1)}) must remain to the left of interact (${interact.cx.toFixed(1)}) along the arc`,
    );

    // 2. Zero overlap & clear visual separation >= 8px for all pairs involving guard or interact
    const pairs: Array<[typeof guard, typeof attack]> = [
      [guard, interact],
      [guard, attack],
      [interact, attack],
      [guard, dodge],
      [interact, dodge],
    ];
    for (const [a, b] of pairs) {
      const gap = circleEdgeGap(a, b);
      assert.ok(
        gap >= TOUCH_ARC_SPEC.minClearGapPx,
        `${name}: gap(${a.id}, ${b.id}) = ${gap.toFixed(2)}px < ${TOUCH_ARC_SPEC.minClearGapPx}px`,
      );
    }

    // 3. Accessible hit target size (>= 44px)
    assert.ok(
      guard.size >= TOUCH_ARC_SPEC.minHitTargetPx &&
        interact.size >= TOUCH_ARC_SPEC.minHitTargetPx,
      `${name}: satellite button diameter (${guard.size.toFixed(1)}px) must be >= ${TOUCH_ARC_SPEC.minHitTargetPx}px`,
    );
  }
});

test("T-CHK-045 (negative guard): guard and interact never intrude into central 30%-70% viewport or overflow safe-area bounds", () => {
  for (const { name, vp } of MOBILE_LANDSCAPE_VIEWPORTS) {
    const layout = computeTouchFaceLayout(vp);
    for (const btn of [layout.guard, layout.interact]) {
      assert.equal(
        intersectsCentralViewport(btn, layout.viewport),
        false,
        `${name}: ${btn.id} box [${btn.left.toFixed(1)}, ${btn.top.toFixed(1)}..${btn.right.toFixed(1)}, ${btn.bottom.toFixed(1)}] intrudes into central 30%-70% viewport`,
      );
      assert.equal(
        isWithinSafeBounds(btn, layout.safeBounds),
        true,
        `${name}: ${btn.id} overflows safe-area bounds`,
      );
      // Must stay within bottom-right action region (right half of screen)
      assert.ok(
        btn.left > layout.viewport.width * 0.5,
        `${name}: ${btn.id} left edge (${btn.left.toFixed(1)}) must remain in the right half of viewport`,
      );
    }
  }
});

test("T-CHK-045 (negative guard): desktop mode never mounts touch thumb deck or radial touch buttons", () => {
  const deviceInputSrc = read("src/presentation/use-device-input.ts");
  const questPanelsSrc = read("src/presentation/QuestPanels.tsx");
  const controlsSrc = read("src/presentation/controls.tsx");

  // Desktop coarse-pointer check defaults to "keys" when pointer is fine
  assert.match(
    deviceInputSrc,
    /matchMedia\("\(pointer: coarse\)"\)\.matches\s*\?\s*"touch"\s*:\s*"keys"/,
    "use-device-input.ts must default non-coarse (desktop) pointers to keys modality",
  );

  // FieldSurface separates TouchField (.q-touch + .q-right-thumb) from DesktopField (.q-desktop + .q-keyboard-deck)
  assert.match(
    questPanelsSrc,
    /const\s+Front\s*=\s*p\.touch\s*\?\s*TouchField\s*:\s*DesktopField/,
    "FieldSurface must switch between TouchField and DesktopField based on touch flag",
  );
  assert.match(
    questPanelsSrc,
    /className=\{"pf-overlay "\+\(p\.touch\?"q-touch":"q-desktop"\)\}/,
    "Desktop surface must carry q-desktop (never q-touch) so radial touch CSS never activates",
  );

  // ActionFace only renders TouchCrest when input === "touch"
  assert.match(
    controlsSrc,
    /input\s*===\s*"touch"\s*\?\s*<TouchCrest\s+face=\{face\}\s*\/>/,
    "Desktop ActionFace must not render TouchCrest touch-only button artwork",
  );
});
