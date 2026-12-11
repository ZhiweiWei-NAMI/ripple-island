import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_SPEAKER_BADGE,
  SPEAKER_BADGE_THEMES,
} from "../src/presentation/npc-bubble-model.ts";
import {
  NPC_BUBBLE_BELL_FOLIO_INK,
  NPC_BUBBLE_BODY_INK,
  NPC_BUBBLE_CARD_SURFACES,
  NPC_BUBBLE_CONTROL_INK,
  NPC_BUBBLE_MIN_LINE_HEIGHT,
  NPC_BUBBLE_MIN_MOBILE_FONT_PX,
  NPC_BUBBLE_WCAG_AA_MIN,
  NPC_BUBBLE_WCAG_AAA_TARGET,
  computeMobileBubbleTypography,
  wcagContrastRatio,
} from "../src/presentation/npc-bubble-readability.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const MOBILE_LANDSCAPE_VIEWPORTS = [
  { name: "568x320 (short landscape)", width: 568, height: 320 },
  { name: "667x375 (compact landscape)", width: 667, height: 375 },
  { name: "844x390 (standard landscape)", width: 844, height: 390 },
  { name: "932x430 (large landscape)", width: 932, height: 430 },
] as const;

test("T-CHK-032 positive: all mobile landscape viewports (568x320, 667x375, 844x390, 932x430) enforce >=13px font size and >=1.35 line-height", () => {
  const bubbleCss = stripComments(read("src/presentation/npc-bubble.css"));

  // No clamp(<13px, ...) or rem/em shrink rules anywhere in bubble CSS
  assert.doesNotMatch(
    bubbleCss,
    /font-size\s*:\s*clamp\(\s*(?:[0-9]|1[0-2](?:\.\d+)?)px\b/,
    "npc-bubble.css must never clamp font-size below 13px",
  );
  assert.doesNotMatch(
    bubbleCss,
    /font-size\s*:\s*0?\.[0-8]\d*rem\b/,
    "npc-bubble.css must never shrink font-size with small rem values",
  );

  // Every explicit px font-size on dialogue text/nameplate/controls must be >= 13px
  const explicitSizes = [...bubbleCss.matchAll(/font-size\s*:\s*([0-9.]+)px/g)].map(
    (m) => Number(m[1]),
  );
  assert.ok(explicitSizes.length >= 6, "expected explicit px font-size rules across base & mobile media queries");
  for (const px of explicitSizes) {
    assert.ok(
      px >= NPC_BUBBLE_MIN_MOBILE_FONT_PX,
      `npc-bubble.css font-size ${px}px must be >= ${NPC_BUBBLE_MIN_MOBILE_FONT_PX}px`,
    );
  }

  // Shorthand font: declarations on dialogue body/controls (excluding desktop-only .ri-npc-ready kbd)
  const turnFontMatch = bubbleCss.match(/\.ri-npc-turn\{[^}]*font\s*:\s*\d+\s+([0-9.]+)px/);
  assert.ok(turnFontMatch, "expected .ri-npc-turn shorthand font declaration");
  assert.ok(Number(turnFontMatch[1]) >= NPC_BUBBLE_MIN_MOBILE_FONT_PX);

  // Mobile browser text-size-adjust guard
  assert.match(bubbleCss, /-webkit-text-size-adjust\s*:\s*100%/);
  assert.match(bubbleCss, /text-size-adjust\s*:\s*100%/);

  // Quantitative check across all 4 mobile landscape viewports and layout modes
  for (const vp of MOBILE_LANDSCAPE_VIEWPORTS) {
    for (const mode of [
      { label: "touch-standard", touch: true, overheadFit: false, bellRail: false },
      { label: "touch-overhead-fit", touch: true, overheadFit: true, bellRail: false },
      { label: "touch-bell-rail", touch: true, overheadFit: false, bellRail: true },
    ]) {
      const spec = computeMobileBubbleTypography(vp.width, vp.height, mode);
      assert.ok(
        spec.meetsFontFloor,
        `${vp.name} (${mode.label}): effective typography must stay >= 13px`,
      );
      assert.ok(
        spec.effectiveBodyFontPx >= NPC_BUBBLE_MIN_MOBILE_FONT_PX,
        `${vp.name} (${mode.label}): body ${spec.effectiveBodyFontPx}px must be >= 13px`,
      );
      assert.ok(
        spec.effectiveLabelFontPx >= NPC_BUBBLE_MIN_MOBILE_FONT_PX,
        `${vp.name} (${mode.label}): label ${spec.effectiveLabelFontPx}px must be >= 13px`,
      );
      assert.ok(
        spec.bodyLineHeight >= NPC_BUBBLE_MIN_LINE_HEIGHT,
        `${vp.name} (${mode.label}): line-height ${spec.bodyLineHeight} must be >= ${NPC_BUBBLE_MIN_LINE_HEIGHT}`,
      );
      assert.ok(
        spec.bubbleWidthPx <= vp.width - 24,
        `${vp.name} (${mode.label}): bubble width ${spec.bubbleWidthPx}px must respect 12px horizontal safe margins`,
      );
      assert.ok(
        spec.innerTextWidthPx >= spec.bodyFontPx * 6,
        `${vp.name} (${mode.label}): inner text width ${spec.innerTextWidthPx.toFixed(1)}px must fit >= 6 CJK chars per line without awkward clipping`,
      );
    }
  }
});

test("T-CHK-032 positive: body ink, all 5 NPC nameplates, controls, and outer halos exceed WCAG AA (>=4.5:1) and reach AAA (>=7.0:1)", () => {
  const bubbleCss = stripComments(read("src/presentation/npc-bubble.css"));
  const paperCss = stripComments(read("src/presentation/island-paper-ui.css"));
  const baseCss = stripComments(read("src/base.css"));

  // 1. Body ink (#433424) against every warm cream card gradient stop (#FFFDF5, #FFF8E7, #FBF0D6)
  for (const surface of NPC_BUBBLE_CARD_SURFACES) {
    assert.ok(
      bubbleCss.toUpperCase().includes(surface),
      `npc-bubble.css must retain card surface stop ${surface}`,
    );
    const ratio = wcagContrastRatio(NPC_BUBBLE_BODY_INK, surface);
    assert.ok(
      ratio >= NPC_BUBBLE_WCAG_AAA_TARGET,
      `body ${NPC_BUBBLE_BODY_INK} on ${surface} contrast ${ratio.toFixed(2)}:1 must be >= ${NPC_BUBBLE_WCAG_AAA_TARGET}:1`,
    );
  }

  // 2. All 5 NPC speaker badges + default badge in model & CSS
  for (const badge of [...Object.values(SPEAKER_BADGE_THEMES), DEFAULT_SPEAKER_BADGE]) {
    const ratio = wcagContrastRatio(badge.ink, badge.bg);
    assert.ok(
      ratio >= NPC_BUBBLE_WCAG_AA_MIN && ratio >= NPC_BUBBLE_WCAG_AAA_TARGET,
      `badge ${badge.label} (${badge.ink} on ${badge.bg}) contrast ${ratio.toFixed(2)}:1 must be >= 7.0:1`,
    );
    assert.ok(
      bubbleCss.toUpperCase().includes(badge.bg.toUpperCase()) &&
        bubbleCss.toUpperCase().includes(badge.ink.toUpperCase()),
      `npc-bubble.css must mirror ${badge.id} badge palette (${badge.ink} on ${badge.bg})`,
    );
  }

  // 3. Controls & folio step ink contrast
  for (const surface of NPC_BUBBLE_CARD_SURFACES) {
    const ctrlRatio = wcagContrastRatio(NPC_BUBBLE_CONTROL_INK, surface);
    assert.ok(
      ctrlRatio >= NPC_BUBBLE_WCAG_AAA_TARGET,
      `control ink ${NPC_BUBBLE_CONTROL_INK} on ${surface} contrast ${ctrlRatio.toFixed(2)}:1 must be >= 7.0:1`,
    );
  }
  const bellFolioRatio = wcagContrastRatio(NPC_BUBBLE_BELL_FOLIO_INK, "#FFF8E7");
  assert.ok(
    bellFolioRatio >= NPC_BUBBLE_WCAG_AA_MIN,
    `Bell award folio ${NPC_BUBBLE_BELL_FOLIO_INK} on #FFF8E7 contrast ${bellFolioRatio.toFixed(2)}:1 must be >= 4.5:1`,
  );
  assert.match(bubbleCss, /color:#755B3B/);

  // Global --badge-brown-ink on --badge-cream-bg used by .ri-npc-step
  const badgeCream = baseCss.match(/--badge-cream-bg\s*:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const badgeInk = baseCss.match(/--badge-brown-ink\s*:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(badgeCream && badgeInk);
  assert.ok(
    wcagContrastRatio(badgeInk, badgeCream) >= NPC_BUBBLE_WCAG_AAA_TARGET,
    `.ri-npc-step badge ink ${badgeInk} on ${badgeCream} must be >= 7.0:1`,
  );

  // island-paper-ui.css fallback colors on paper stop #ffedbd
  const fallbackLine = paperCss.match(/\.pf-stage\s+\.ri-npc-talk\s+\.ri-npc-line\s*\{\s*color\s*:\s*(#[0-9a-fA-F]{6})/)?.[1];
  const fallbackStep = paperCss.match(/\.pf-stage\s+\.ri-npc-talk\s+\.ri-npc-step\s*\{\s*color\s*:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(fallbackLine && fallbackStep);
  assert.ok(wcagContrastRatio(fallbackLine, "#ffedbd") >= NPC_BUBBLE_WCAG_AAA_TARGET);
  assert.ok(wcagContrastRatio(fallbackStep, "#ffedbd") >= NPC_BUBBLE_WCAG_AAA_TARGET);

  // 4. Outer border + cream halo + deep grounding shadow for bright sea glare / red maple / dark purple backgrounds
  assert.match(bubbleCss, /border\s*:\s*2\.5px\s+solid\s+#8C6D46/i);
  assert.match(bubbleCss, /box-shadow\s*:\s*0\s+5px\s+0\s+#8C6D46\s*,\s*0\s+10px\s+22px\s+rgba\(36,24,12,0\.34\)/i);
  assert.match(bubbleCss, /border\s*:\s*2px\s+solid\s+rgba\(255,250,236,0\.92\)/i);
});

test("T-CHK-032 negative: no steady-state transform scale shrinks bubble text below 13px, and long Chinese lines wrap inside the bubble without overflow", () => {
  const bubbleCss = stripComments(read("src/presentation/npc-bubble.css"));
  const bubbleTsx = read("src/presentation/NpcBubble.tsx");

  // 1. NpcBubble.tsx applies pure translate3d positioning without scaling down the bubble
  assert.match(bubbleTsx, /el\.style\.transform\s*=\s*'translate3d\('/);
  assert.doesNotMatch(
    bubbleTsx,
    /el\.style\.transform\s*=.*scale\(/,
    "NpcBubble.tsx must not scale the bubble container via inline transform",
  );

  // 2. Steady-state reading CSS (excluding @keyframes entrance and [data-phase=leaving] exit) never applies scale < 1 to .ri-npc-talk / .ri-npc-card / .ri-npc-line
  const withoutLeavingAndKeyframes = bubbleCss
    .replace(/@keyframes[\s\S]*?\}\s*\}/g, "")
    .replace(/[^}]*\[data-phase=leaving\][^{]*\{[^}]*\}/g, "");
  assert.doesNotMatch(
    withoutLeavingAndKeyframes,
    /(?:transform\s*:[^;]*scale\(\s*0?\.[0-9]+|scale\s*:\s*0?\.[0-9]+)/,
    "steady-state reading bubble CSS must never apply scale < 1",
  );

  // 3. Negative guard in computeMobileBubbleTypography catches any artificial container scale-down
  const shrunk = computeMobileBubbleTypography(667, 375, {
    touch: true,
    ancestorScale: 0.8,
  });
  assert.equal(
    shrunk.meetsFontFloor,
    false,
    "negative check: 0.8x ancestor scale on 13.5px body (10.8px effective) must be flagged as failing >=13px floor",
  );
  assert.ok(shrunk.effectiveBodyFontPx < NPC_BUBBLE_MIN_MOBILE_FONT_PX);

  // 4. Long multi-line Chinese copy wrapping rules prevent horizontal overflow
  assert.match(bubbleCss, /max-width\s*:\s*100%/);
  assert.match(bubbleCss, /text-wrap\s*:\s*wrap/);
  assert.match(bubbleCss, /overflow-wrap\s*:\s*anywhere/);
  assert.match(bubbleCss, /max-width\s*:\s*calc\(100%\s*-\s*24px\)/);
});
