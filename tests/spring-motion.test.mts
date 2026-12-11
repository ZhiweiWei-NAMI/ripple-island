// Verifies T-UIA-003 global --spring-pop curve, press rebound, badge feedback,
// and prefers-reduced-motion degradation across core UI stylesheets.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const CORE_CSS_FILES = [
  "src/base.css",
  "src/presentation/field.css",
  "src/presentation/pack-layout.css",
  "src/presentation/quest-layout.css",
  "src/presentation/pickup-receipt.css",
  "src/presentation/npc-bubble.css",
  "src/presentation/thumb-deck.css",
] as const;

function readCss(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function extractMediaBlocks(css: string, mediaPattern: RegExp): string[] {
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(mediaPattern.source, "g");
  while ((match = regex.exec(css)) !== null) {
    const start = css.indexOf("{", match.index);
    if (start === -1) continue;
    let depth = 0;
    for (let i = start; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") {
        depth--;
        if (depth === 0) {
          blocks.push(css.slice(start + 1, i));
          break;
        }
      }
    }
  }
  return blocks;
}

test("base.css defines global --spring-pop curve and helper timing tokens on :root", () => {
  const base = readCss("src/base.css");
  const rootMatch = base.match(/:root\s*\{([\s\S]*?)\}/);
  assert.ok(rootMatch, "src/base.css must contain a :root rule");
  const rootBody = rootMatch[1];

  assert.match(
    rootBody,
    /--spring-pop\s*:\s*cubic-bezier\(\s*0\.34\s*,\s*1\.56\s*,\s*0\.64\s*,\s*1\s*\)\s*;/,
    ":root must define --spring-pop: cubic-bezier(0.34, 1.56, 0.64, 1)",
  );
  assert.match(rootBody, /--spring-fast\s*:\s*\d+ms\s*;/);
  assert.match(rootBody, /--spring-panel\s*:\s*\d+ms\s*;/);
  assert.match(rootBody, /--spring-press\s*:\s*\d+ms\s*;/);
  assert.match(rootBody, /--spring-press-scale\s*:\s*0\.92\s*;/);
});

test("all core UI stylesheets reference var(--spring-pop) and have balanced braces", () => {
  for (const rel of CORE_CSS_FILES) {
    const css = readCss(rel);
    assert.match(
      css,
      /var\(--spring-pop\)/,
      `${rel} must use var(--spring-pop) for spring motion`,
    );

    let balance = 0;
    for (const ch of css) {
      if (ch === "{") balance++;
      else if (ch === "}") balance--;
      assert.ok(balance >= 0, `${rel} has unmatched closing brace`);
    }
    assert.equal(balance, 0, `${rel} has unclosed CSS block`);
  }
});

test("core panels, cards, buttons, and badges wire spring transitions and 0.92 press rebound", () => {
  const field = readCss("src/presentation/field.css");
  assert.match(field, /\.pf-sheet\s*\{[\s\S]*pf-sheet-pop\s+var\(--spring-panel\)\s+var\(--spring-pop\)/);
  assert.match(field, /scale\(0\.92\)/);
  assert.match(field, /pf-badge-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);

  const pack = readCss("src/presentation/pack-layout.css");
  assert.match(pack, /pack-ink-open\s+var\(--spring-panel\)\s+var\(--spring-pop\)/);
  assert.match(pack, /pack-badge-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);
  assert.match(pack, /transform:\s*scale\(0\.92\)/);

  const quest = readCss("src/presentation/quest-layout.css");
  assert.match(quest, /q-card-pop\s+var\(--spring-panel\)\s+var\(--spring-pop\)/);
  assert.match(quest, /q-badge-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);
  assert.match(quest, /transform:\s*scale\(0\.92\)/);

  const pickup = readCss("src/presentation/pickup-receipt.css");
  assert.match(pickup, /pf-pocket-in\s+var\(--spring-panel\)\s+var\(--spring-pop\)/);
  assert.match(pickup, /pf-gain-pop\s+\.33s\s+var\(--spring-pop\)/);
  assert.match(pickup, /pf-unread-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);

  const npc = readCss("src/presentation/npc-bubble.css");
  assert.match(npc, /npc-page-in\s+var\(--spring-panel\)\s+var\(--spring-pop\)/);
  assert.match(npc, /npc-badge-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);
  assert.match(npc, /scale\(0\.92\)/);

  const thumb = readCss("src/presentation/thumb-deck.css");
  assert.match(thumb, /transition:\s*scale\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);
  assert.match(thumb, /scale:\s*0\.92\s*;/);
  assert.match(thumb, /thumb-hint-pop\s+var\(--spring-fast\)\s+var\(--spring-pop\)/);
});

test("one-shot interaction animations never loop infinitely, and ambient loops stay gated", () => {
  const oneShotNames = [
    "pf-sheet-pop",
    "pf-badge-pop",
    "pack-ink-open",
    "pack-badge-pop",
    "q-card-pop",
    "q-badge-pop",
    "pf-pocket-in",
    "pf-gain-pop",
    "pf-unread-pop",
    "npc-page-in",
    "npc-badge-pop",
    "thumb-hint-pop",
  ];

  const allCss = CORE_CSS_FILES.map((rel) => readCss(rel)).join("\n");
  for (const name of oneShotNames) {
    const usages = allCss.match(new RegExp(`animation\\s*:[^;{}]*${name}[^;{}]*[;}]`, "g")) ?? [];
    assert.ok(usages.length > 0, `expected animation usage for ${name}`);
    for (const usage of usages) {
      assert.doesNotMatch(
        usage,
        /\binfinite\b/,
        `one-shot interaction animation ${name} must not loop infinitely: ${usage}`,
      );
    }
  }

  // Ambient bobbing in npc-bubble.css must only live inside no-preference and be disabled in reduce.
  const npc = readCss("src/presentation/npc-bubble.css");
  const noPrefBlocks = extractMediaBlocks(
    npc,
    /@media\s*\(\s*prefers-reduced-motion\s*:\s*no-preference\s*\)/,
  );
  assert.ok(
    noPrefBlocks.some((b) => b.includes("npc-fold-bob")),
    "ambient npc-fold-bob must be scoped inside prefers-reduced-motion: no-preference",
  );
});

test("every core stylesheet provides prefers-reduced-motion: reduce fallback without breaking centered labels", () => {
  for (const rel of CORE_CSS_FILES) {
    const css = readCss(rel);
    const reduceBlocks = extractMediaBlocks(
      css,
      /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/,
    );
    assert.ok(
      reduceBlocks.length > 0,
      `${rel} must include @media (prefers-reduced-motion: reduce)`,
    );
    const joined = reduceBlocks.join("\n");
    assert.match(
      joined,
      /(animation\s*:\s*none|animation-duration\s*:\s*0s|transition\s*:\s*none|transition-duration\s*:\s*0s)/,
      `${rel} reduce block must disable motion animations/transitions`,
    );
  }

  // Negative check: field.css reduced-motion block must not clobber transform on centered .pf-near/.pf-note/.pf-foe.
  const field = readCss("src/presentation/field.css");
  const fieldReduce = extractMediaBlocks(
    field,
    /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)/,
  ).join("\n");
  assert.doesNotMatch(
    fieldReduce,
    /\.pf-(?:near|note|foe)[^{}]*\{[^}]*transform\s*:\s*none/,
    "field.css reduced-motion block must not override centering transform on .pf-near/.pf-note/.pf-foe",
  );
});
