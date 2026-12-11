import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function readRel(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function listCssFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listCssFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".css")) {
      out.push(full);
    }
  }
  return out;
}

function extractBlock(css, selectorPattern) {
  const match = css.match(new RegExp(`${selectorPattern}\\s*\\{([^}]*)\\}`, "m"));
  assert.ok(match, `Expected CSS rule matching ${selectorPattern}`);
  return match[1];
}

function relativeLuminance(hex) {
  const clean = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((offset) => {
    const channel = parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return channel <= 0.03928
      ? channel / 12.92
      : Math.pow((channel + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test("base.css declares unified --font-rounded stack in exact rounded-first priority order", () => {
  const baseCss = readRel("src/base.css");
  const rootBlock = extractBlock(baseCss, ":root");
  const stackMatch = rootBlock.match(/--font-rounded\s*:\s*([^;]+);/);
  assert.ok(stackMatch, "Expected --font-rounded custom property on :root");

  const stack = stackMatch[1].replace(/\s+/g, " ").trim();
  const expectedOrder = [
    "ui-rounded",
    '"Hiragino Maru Gothic ProN"',
    '"Yuanti SC"',
    '"PingFang SC"',
    "sans-serif",
  ];
  let lastIdx = -1;
  for (const token of expectedOrder) {
    const idx = stack.indexOf(token);
    assert.ok(idx > lastIdx, `Expected ${token} in --font-rounded after index ${lastIdx}, got: ${stack}`);
    lastIdx = idx;
  }

  assert.match(rootBlock, /font-family\s*:\s*var\(--font-rounded\)\s*;/);
});

test("main.tsx loads rounded-typography.css after PaperPresentation and all target sheets use --font-rounded", () => {
  const mainTsx = readRel("src/main.tsx");
  const presIdx = mainTsx.indexOf('./presentation/PaperPresentation"');
  const roundedIdx = mainTsx.indexOf('./presentation/rounded-typography.css"');
  assert.ok(presIdx >= 0 && roundedIdx > presIdx, "rounded-typography.css must be imported after PaperPresentation");

  const targets = [
    "src/presentation/rounded-typography.css",
    "src/presentation/vital-tea.css",
    "src/presentation/pack-layout.css",
    "src/presentation/quest-layout.css",
    "src/presentation/npc-bubble.css",
    "src/presentation/pickup-receipt.css",
  ];
  for (const rel of targets) {
    const css = readRel(rel);
    assert.match(css, /var\(--font-rounded\)/, `Expected ${rel} to reference var(--font-rounded)`);
  }

  const npcCss = readRel("src/presentation/npc-bubble.css");
  assert.doesNotMatch(npcCss, /system-ui|Georgia/, "npc-bubble.css must not fall back to raw system-ui or Georgia");

  const receiptCss = readRel("src/presentation/pickup-receipt.css");
  assert.doesNotMatch(receiptCss, /system-ui/, "pickup-receipt.css must use var(--font-rounded) instead of raw system-ui");
});

test("key HUD, pack, quest, dialogue, and pickup numeral selectors use bold rounded tabular-nums capsule badges", () => {
  const roundedCss = readRel("src/presentation/rounded-typography.css");
  const vitalTeaCss = readRel("src/presentation/vital-tea.css");
  const packCss = readRel("src/presentation/pack-layout.css");
  const questCss = readRel("src/presentation/quest-layout.css");
  const npcCss = readRel("src/presentation/npc-bubble.css");
  const receiptCss = readRel("src/presentation/pickup-receipt.css");

  const badgeRules = [
    ["HUD HP/SP meter numeral", extractBlock(roundedCss, "\\.pf-stage\\s+\\.pf-vitals\\s+\\.pf-meter-row\\s*>\\s*b")],
    ["HUD tea cup count", extractBlock(vitalTeaCss, "\\.pf-stage\\s+\\.pf-overlay\\s+\\.pf-tea\\s+\\.pf-tea-count")],
    ["HUD crystal count", extractBlock(vitalTeaCss, "\\.pf-stage\\s+\\.pf-overlay\\s+\\.pf-money\\s*>\\s*b")],
    ["Pack pocket count", extractBlock(packCss, "^\\.pack-count")],
    ["Pack detail count", extractBlock(packCss, "\\.pack-detail\\s+header\\s+\\[data-pack-count\\]")],
    ["Quest log folio badge", extractBlock(questCss, "\\.q-book\\s+li\\s+small")],
    ["NPC dialogue step badge", [
      extractBlock(npcCss, "^\\.ri-npc-step"),
      extractBlock(npcCss, "^\\.ri-npc-step:not\\(:empty\\)::before"),
    ].join(";")],
    ["Pickup receipt gain badge", extractBlock(receiptCss, "\\.pf-pocket-picture\\s+b")],
  ];

  for (const [label, block] of badgeRules) {
    assert.match(block, /var\(--font-rounded\)/, `${label} must use var(--font-rounded)`);
    assert.match(block, /font-variant-numeric\s*:\s*tabular-nums/, `${label} must enable tabular-nums`);
    assert.match(block, /(?:font-weight\s*:\s*(?:700|800)|font\s*:\s*(?:700|800)\b)/, `${label} must use bold 700-800 weight`);
    assert.match(block, /border-radius\s*:\s*999px/, `${label} must render as a capsule badge`);
    assert.match(block, /background\s*:/, `${label} must declare an opaque capsule background`);
  }
});

test("single-page NpcBubble has no count mark, real page ink never enlarges the footer tracks", () => {
  const npc = readRel("src/presentation/npc-bubble.css");
  const scenery = readRel("src/presentation/island-paper-ui.css");
  const component = readRel("src/presentation/NpcBubble.tsx");
  assert.match(component, /<footer className="ri-npc-page"><span className="ri-npc-step" aria-hidden="true"\/>/);
  assert.match(component, /count\.textContent\s*=\s*l\.pages\.length\s*>\s*1\s*\?[^;]+:\s*''\s*;/);

  // Paint only a real count. Preserve the 152px slot and signed two-button
  // row; don't add pixels outside the same measured physical folio.
  const slot = extractBlock(npc, "^\\.ri-npc-step");
  assert.doesNotMatch(slot, /(?:padding|margin|border|width|height|display|background|box-shadow)\s*:/);
  assert.match(slot, /font-size:13px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:\.06em/);
  const ink = extractBlock(npc, "^\\.ri-npc-step:not\\(:empty\\)::before");
  assert.match(ink, /position:absolute;inset:0;z-index:-1;pointer-events:none/);
  assert.match(ink, /box-sizing:border-box;border:0/);
  assert.match(ink, /box-shadow:inset 0 1px 0 #[\da-f]{6};/i);
  const compactInk = extractBlock(npc, "\\.pf-stage\\.pf-touch \\.ri-npc-talk\\.ri-npc-cloud\\[data-overhead-fit\\] \\.ri-npc-step:not\\(:empty\\)::before");
  assert.match(compactInk, /inset:0;border:0/);
  const highLeft = extractBlock(npc, "\\.pf-touch \\.ri-npc-talk\\.ri-npc-cloud\\[data-bell-rail\\]\\[data-bell-award-folio=left\\] \\.ri-npc-step(?!:)");
  assert.match(highLeft, /top:-6px;left:6px;right:auto/);
  assert.match(highLeft, /background:#FFF8E7;color:#755B3B;border-radius:4px;box-shadow:none/);
  const highLeftOverlay = extractBlock(npc, "\\.pf-stage\\.pf-touch \\.ri-npc-talk\\.ri-npc-cloud\\[data-bell-rail\\]\\[data-bell-award-folio=left\\] \\.ri-npc-step:not\\(:empty\\)::before");
  assert.match(highLeftOverlay, /^\s*content:none;\s*$/);
  assert.match(component, /count\.offsetWidth\+\.5,h:count\.offsetHeight\+\.5/);
  assert.doesNotMatch(npc + scenery, /\.ri-npc-step::before\s*\{/);
  const compact = extractBlock(npc, "\\.pf-touch \\.ri-npc-talk\\.ri-npc-cloud\\[data-overhead-fit\\] \\.ri-npc-step");
  assert.match(compact, /position:absolute;top:2px;right:6px/);
  assert.match(compact, /letter-spacing:0;word-spacing:-\.22em;white-space:nowrap/);
  const compactGrid = extractBlock(npc, "\\.pf-touch \\.ri-npc-talk\\.ri-npc-cloud\\[data-overhead-fit\\] \\.ri-npc-page");
  assert.match(compactGrid, /grid-template-columns:52px max-content;justify-content:end/);
  assert.match(scenery, /\.ri-npc-step:not\(:empty\)::before/);
});

test("key title selectors across HUD, sheets, pack, quest, and dialogue use bold rounded typography", () => {
  const roundedCss = readRel("src/presentation/rounded-typography.css");
  const packCss = readRel("src/presentation/pack-layout.css");
  const questCss = readRel("src/presentation/quest-layout.css");
  const npcCss = readRel("src/presentation/npc-bubble.css");

  const titleRules = [
    ["HUD place title", extractBlock(roundedCss, "\\.pf-stage\\s+\\.pf-place\\s+strong")],
    ["Sheet h1/h2", extractBlock(roundedCss, "\\.pf-sheet\\s+h1,[\\s\\S]*?\\.pf-sheet\\s+h2")],
    ["Pack sheet heading", extractBlock(packCss, "\\.pack-sheet\\s+h2")],
    ["Pack detail heading", extractBlock(packCss, "\\.pack-detail\\s+header\\s+h3")],
    ["Quest card heading", extractBlock(questCss, "\\.q-task\\s+strong")],
    ["Quest book heading", extractBlock(questCss, "\\.q-book\\s+h3")],
    ["NPC speaker label", extractBlock(npcCss, "\\.ri-npc-label")],
  ];

  for (const [label, block] of titleRules) {
    assert.match(block, /var\(--font-rounded\)/, `${label} must use var(--font-rounded)`);
    assert.match(block, /font-weight\s*:\s*(?:700|800)/, `${label} must use bold 700-800 weight`);
  }
});

test("badge ink and cream/caramel surfaces meet WCAG AA contrast >= 4.5:1", () => {
  const baseCss = readRel("src/base.css");
  const rootBlock = extractBlock(baseCss, ":root");
  const readVar = (name) => {
    const match = rootBlock.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(match, `Expected hex color token ${name} in :root`);
    return match[1];
  };

  const ink = readVar("--badge-brown-ink");
  const creamBg = readVar("--badge-cream-bg");
  const caramelBg = readVar("--badge-caramel-bg");
  const pickupGoldBg = "#f6d47d";
  const lowSpAlertInk = "#a13f2a";

  for (const [name, fg, bg] of [
    ["cream badge", ink, creamBg],
    ["caramel badge", ink, caramelBg],
    ["pickup gold badge", ink, pickupGoldBg],
    ["low-SP warning on cream badge", lowSpAlertInk, creamBg],
  ]) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 4.5,
      `Expected ${name} contrast (${fg} on ${bg}) >= 4.5:1, got ${ratio.toFixed(2)}:1`,
    );
  }
});

test("100% offline guarantee: zero @import or external font CDN URLs across all CSS and index.html", () => {
  const cssFiles = listCssFiles(path.join(ROOT, "src"));
  assert.ok(cssFiles.length > 0, "Expected CSS files under src/");

  for (const file of cssFiles) {
    const rel = path.relative(ROOT, file);
    const css = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(css, /@import\b/i, `${rel} must not contain @import`);
    assert.doesNotMatch(css, /https?:\/\//i, `${rel} must not reference external http(s) URLs`);
    assert.doesNotMatch(
      css,
      /fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit\.net/i,
      `${rel} must not reference external font CDNs`,
    );
  }

  const indexHtml = readRel("index.html");
  assert.doesNotMatch(indexHtml, /https?:\/\//i, "index.html must not reference external URLs");
  assert.doesNotMatch(indexHtml, /fonts\.googleapis\.com|fonts\.gstatic\.com/i, "index.html must not load external fonts");
});
