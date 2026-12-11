import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readRel(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  assert.equal(clean.length, 6, `Expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

test("T-EDG-015: base.css defines warm cream paper, caramel-brown ink stroke, and custom scrollbar tokens", () => {
  const baseCss = readRel("src/base.css");

  const cream = baseCss.match(/--paper-cream\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const creamTop = baseCss.match(/--paper-cream-top\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const border = baseCss.match(/--paper-border-caramel\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const stroke = baseCss.match(/--paper-ink-stroke\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const track = baseCss.match(/--paper-scroll-track\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const thumb = baseCss.match(/--paper-scroll-thumb\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];
  const thumbHover = baseCss.match(/--paper-scroll-thumb-hover\s*:\s*(#[0-9a-fA-F]{6})\s*;/)?.[1];

  assert.ok(cream && creamTop && border && stroke, "warm paper surface & stroke tokens must exist");
  assert.ok(track && thumb && thumbHover, "warm paper scrollbar tokens must exist");

  // Warm cream paper: high luminance and warm RGB ordering (R >= G > B), no dark cyan/black MMO tint
  for (const hex of [cream, creamTop, track]) {
    const [r, g, b] = parseHexRgb(hex);
    assert.ok(r >= g && g > b, `Expected warm cream tone for ${hex}, got rgb(${r},${g},${b})`);
    assert.ok(relativeLuminance(hex) > 0.75, `Expected bright paper luminance for ${hex}`);
  }

  // Deep caramel-brown ink stroke & scrollbar thumb: warm brown (R > G > B), distinct contrast
  for (const hex of [border, stroke, thumb, thumbHover]) {
    const [r, g, b] = parseHexRgb(hex);
    assert.ok(r > g && g > b, `Expected warm brown tone for ${hex}, got rgb(${r},${g},${b})`);
  }
  assert.ok(relativeLuminance(stroke) < 0.25, "caramel-brown stroke must stay deep enough for crisp linework");
});

test("T-EDG-015: main.tsx imports paper-ui-unification.css after PaperPresentation and rounded-typography.css", () => {
  const mainTsx = readRel("src/main.tsx");
  const presIdx = mainTsx.indexOf('./presentation/PaperPresentation"');
  const roundedIdx = mainTsx.indexOf('./presentation/rounded-typography.css"');
  const unifyIdx = mainTsx.indexOf('./presentation/paper-ui-unification.css"');

  assert.ok(presIdx >= 0, "PaperPresentation import must exist");
  assert.ok(roundedIdx > presIdx, "rounded-typography.css must follow PaperPresentation");
  assert.ok(unifyIdx > roundedIdx, "paper-ui-unification.css must follow rounded-typography.css");
});

test("T-EDG-015: all four panels unify on warm cream paper background and deep brown ink stroke", () => {
  const css = readRel("src/presentation/paper-ui-unification.css");

  // 1. Pack (背包), 2. Quest (任务栏/手记), 3. NPC Bubble (动森气泡), 4. Postcard (明信片弹窗)
  const requiredPanelSelectors = [
    ".pf-stage .pf-sheet.pack-sheet",
    ".pf-stage .pack-sheet .pack-detail",
    ".pf-stage .pf-overlay .q-task",
    ".pf-stage .pf-sheet:has(> .q-journal-scroll)",
    ".pf-stage .ri-npc-talk.ri-npc-cloud .ri-npc-card",
    '.pf-stage .pf-sheet[data-voyage-sheet="postcard"]',
    ".pf-stage .voyage-postcard",
  ];
  for (const sel of requiredPanelSelectors) {
    assert.ok(css.includes(sel), `Expected unified paper rule for ${sel}`);
  }

  assert.match(css, /background-color:\s*var\(--paper-cream\)/);
  assert.match(css, /background-color:\s*var\(--paper-cream-top\)/);
  assert.match(css, /border:\s*1\.5px solid var\(--paper-border-caramel\)/);
  assert.match(css, /border-color:\s*var\(--paper-ink-stroke\)/);

  // Zero dark cyan/black MMO backgrounds or external CDN imports
  assert.doesNotMatch(css, /#1[0-9a-f]{5}|#0[0-9a-f]{5}|@import|https?:\/\//i);
});

test("T-EDG-015: all scrollable containers across the four panels replace native scrollbars with thin warm paper scrollbars", () => {
  const css = readRel("src/presentation/paper-ui-unification.css");

  const scrollContainers = [
    ".pf-stage .pf-sheet",
    ".pf-stage .pack-items",
    ".pf-stage .pack-detail-reading",
    ".pf-stage .gear-catalog",
    ".pf-stage .gear-work-reading",
    ".pf-stage .q-journal-scroll",
    ".pf-stage .paper-menu-reading",
    ".pf-stage .voyage-postcard",
    '.pf-stage .pf-sheet[data-voyage-sheet="postcard"]',
    ".ri-npc-talk.ri-npc-cloud .ri-npc-card",
  ];
  for (const sel of scrollContainers) {
    assert.ok(css.includes(sel), `Expected custom scrollbar rule for ${sel}`);
  }

  assert.match(css, /scrollbar-width:\s*thin\s*;/);
  assert.match(
    css,
    /scrollbar-color:\s*var\(--paper-scroll-thumb\)\s+var\(--paper-scroll-track\)\s*;/,
  );
  assert.match(css, /::-webkit-scrollbar\s*\{[^}]*width:\s*7px;\s*height:\s*7px;/s);
  assert.match(css, /::-webkit-scrollbar-track\s*\{[^}]*background:\s*var\(--paper-scroll-track\);/s);
  assert.match(css, /::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*var\(--paper-scroll-thumb\);/s);
  assert.match(css, /::-webkit-scrollbar-thumb:hover\s*\{[^}]*background:\s*var\(--paper-scroll-thumb-hover\);/s);
});

test("T-EDG-015: mobile/touch clickable controls across all four panels enforce >= 44x44px hit areas", () => {
  const css = readRel("src/presentation/paper-ui-unification.css");

  const touchTargets = [
    ".pack-close",
    ".pf-back",
    ".pack-tabs button",
    ".pack-forge-tabs button",
    ".gear-tabs button",
    ".pack-tile",
    ".pack-use",
    ".gear-actions button",
    ".q-task-switch",
    ".q-log-open",
    ".q-view-setting button",
    ".q-journal-footer button",
    ".ri-npc-exit",
    ".ri-npc-turn",
    ".pf-trail-sheet button",
    ".voyage-stamp-choice",
    ".voyage-postcard-dismiss",
  ];

  // Verify both .pf-touch/.q-touch class scope AND @media (pointer: coarse), (max-width: 750px) scope
  const mediaIdx = css.indexOf("@media (pointer: coarse), (max-width: 750px)");
  assert.ok(mediaIdx > 0, "Expected mobile/coarse pointer media query for 44x44px targets");

  const classScope = css.slice(0, mediaIdx);
  const mediaScope = css.slice(mediaIdx);

  for (const target of touchTargets) {
    assert.ok(classScope.includes(target), `Expected .pf-touch/.q-touch 44px rule for ${target}`);
    assert.ok(mediaScope.includes(target), `Expected mobile media-query 44px rule for ${target}`);
  }

  // Ensure both blocks set both min-width: 44px and min-height: 44px
  const hitAreaMatches = css.match(/min-width:\s*44px;\s*min-height:\s*44px;/g) ?? [];
  assert.ok(
    hitAreaMatches.length >= 2,
    `Expected >= 2 blocks enforcing min-width: 44px; min-height: 44px;, found ${hitAreaMatches.length}`,
  );
});

test("T-EDG-015 negative guard: desktop layout is isolated from touch 44px overrides and keeps viewport containment", () => {
  const css = readRel("src/presentation/paper-ui-unification.css");
  const packCss = readRel("src/presentation/pack-layout.css");

  // 44px rules in paper-ui-unification.css must NEVER appear without .pf-touch/.q-touch or mobile @media
  const lines = css.split("\n");
  const min44LineIdx = lines.findIndex((l) => l.includes("min-width: 44px"));
  assert.ok(min44LineIdx > 0);
  const beforeFirst44 = lines.slice(0, min44LineIdx).join("\n");
  assert.match(beforeFirst44, /\.pf-stage\.pf-touch/, "First 44px rule must be scoped to .pf-stage.pf-touch");

  // Desktop guard keeps .pf-sheet bounded within viewport
  assert.match(
    css,
    /@media\s*\(hover:\s*hover\)\s*and\s*\(pointer:\s*fine\)\s*and\s*\(min-width:\s*751px\)[\s\S]*\.pf-stage:not\(\.pf-touch\)\s*\.pf-sheet\s*\{[^}]*max-width:\s*100%;[^}]*max-height:\s*100%;/s,
  );

  // Existing desktop pack-sheet sizing remains viewport-bounded
  assert.match(packCss, /width:\s*min\(944px,\s*100%\);\s*height:\s*min\(560px,\s*100%\);/);
});
