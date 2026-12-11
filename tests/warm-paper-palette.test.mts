import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkFiles(dir: string, exts: readonly string[]): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.some((ext) => ent.name.endsWith(ext))) out.push(full);
  }
  return out.sort();
}

export function stripCssComments(css: string, sourceName = "inline.css"): string {
  let idx = 0;
  let out = "";
  while (idx < css.length) {
    const start = css.indexOf("/*", idx);
    if (start === -1) {
      out += css.slice(idx);
      break;
    }
    const end = css.indexOf("*/", start + 2);
    if (end === -1) {
      throw new Error(`Unclosed CSS comment in ${sourceName}`);
    }
    out += css.slice(idx, start);
    idx = end + 2;
  }
  return out;
}

export function assertBalancedCssBraces(css: string, sourceName = "inline.css"): void {
  const clean = stripCssComments(css, sourceName);
  let depth = 0;
  let quote: string | null = null;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth < 0) {
        throw new Error(`Unexpected closing brace in ${sourceName}`);
      }
    }
  }
  if (quote) {
    throw new Error(`Unclosed string literal in ${sourceName}`);
  }
  if (depth !== 0) {
    throw new Error(`Unbalanced braces (depth=${depth}) in ${sourceName}`);
  }
}

export type Rgb = readonly [number, number, number];

export function parseColorToRgb(raw: string): Rgb | null {
  const s = raw.trim().toLowerCase();
  const hexMatch = s.match(/^#([0-9a-f]{3,8})$/);
  if (hexMatch) {
    const h = hexMatch[1];
    if (h.length === 3 || h.length === 4) {
      return [
        parseInt(h[0] + h[0], 16),
        parseInt(h[1] + h[1], 16),
        parseInt(h[2] + h[2], 16),
      ];
    }
    if (h.length === 6 || h.length === 8) {
      return [
        parseInt(h.slice(0, 2), 16),
        parseInt(h.slice(2, 4), 16),
        parseInt(h.slice(4, 6), 16),
      ];
    }
  }
  const rgbMatch = s.match(
    /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*,\s*[\d.]+)?\s*\)$/,
  );
  if (rgbMatch) {
    return [Number(rgbMatch[1]), Number(rgbMatch[2]), Number(rgbMatch[3])];
  }
  return null;
}

export function relativeLuminance([r, g, b]: Rgb): number {
  const channel = (c: number) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrastRatio(fg: string, bg: string): number {
  const c1 = parseColorToRgb(fg);
  const c2 = parseColorToRgb(bg);
  if (!c1 || !c2) {
    throw new Error(`Cannot parse colors for contrast: "${fg}" vs "${bg}"`);
  }
  const l1 = relativeLuminance(c1);
  const l2 = relativeLuminance(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function rgbToHsl([r, g, b]: Rgb): readonly [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h * 60, s, l];
}

export function extractCustomProperties(css: string): Map<string, string> {
  const vars = new Map<string, string>();
  const clean = stripCssComments(css);
  const re = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}]+)/g;
  for (const m of clean.matchAll(re)) {
    vars.set(m[1], m[2].trim());
  }
  return vars;
}

export function resolveCssValue(
  value: string,
  tokens: ReadonlyMap<string, string>,
  depth = 0,
): string {
  if (depth > 8 || !value.includes("var(")) return value.trim();
  const resolved = value.replace(
    /var\(\s*(--[a-zA-Z0-9_-]+)\s*(?:,\s*([^)]+))?\)/g,
    (_all, name: string, fallback?: string) => {
      const found = tokens.get(name);
      if (found !== undefined) return found;
      return fallback ? fallback.trim() : _all;
    },
  );
  return resolved === value ? resolved.trim() : resolveCssValue(resolved, tokens, depth + 1);
}

const FORBIDDEN_MMO_HEX_RE = /#(?:172d30|254e49)[0-9a-f]{0,2}\b/i;

export function hasCardboardBottomShadow(shadowValue: string): boolean {
  const normalized = shadowValue.replace(/\s+/g, " ").trim().toLowerCase();
  // Match 3px-4px solid bottom cardboard offset shadow with warm umber rgba(92, 68, 42, 0.28)
  return /0(?:px)?\s+[34]px\s+0(?:px)?\s+rgba\(\s*92\s*,\s*68\s*,\s*42\s*,\s*0?\.28\s*\)/.test(
    normalized,
  );
}

type CssRuleBlock = {
  selector: string;
  declarations: Map<string, string>;
};

function parseSimpleCssRules(css: string, sourceName: string): CssRuleBlock[] {
  assertBalancedCssBraces(css, sourceName);
  const clean = stripCssComments(css, sourceName);
  const blocks: CssRuleBlock[] = [];

  function walkBlocks(segment: string) {
    let i = 0;
    while (i < segment.length) {
      const open = segment.indexOf("{", i);
      if (open === -1) break;
      const header = segment.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < segment.length && depth > 0) {
        if (segment[j] === "{") depth++;
        else if (segment[j] === "}") depth--;
        j++;
      }
      const body = segment.slice(open + 1, j - 1);
      if (header.startsWith("@media") || header.startsWith("@supports")) {
        walkBlocks(body);
      } else if (!header.startsWith("@keyframes") && !header.startsWith("@font-face")) {
        const decls = new Map<string, string>();
        for (const part of body.split(";")) {
          const colon = part.indexOf(":");
          if (colon === -1) continue;
          const prop = part.slice(0, colon).trim().toLowerCase();
          const val = part
            .slice(colon + 1)
            .replace(/!important/gi, "")
            .trim();
          if (prop && val) decls.set(prop, val);
        }
        blocks.push({ selector: header.replace(/\s+/g, " "), declarations: decls });
      }
      i = j;
    }
  }

  walkBlocks(clean);
  return blocks;
}

export function auditCssSourceForDarkMmoBars(
  css: string,
  tokens: ReadonlyMap<string, string>,
  sourceName = "inline.css",
): string[] {
  const issues: string[] = [];
  if (FORBIDDEN_MMO_HEX_RE.test(css)) {
    issues.push(`${sourceName}: contains forbidden legacy MMO hex (#172d30* / #254e49*)`);
  }
  const rules = parseSimpleCssRules(css, sourceName);
  for (const rule of rules) {
    // Allow 3D viewport sky fallback (.pf-world), 3D modal translucent backdrop (.pf-veil),
    // and miniature geometric indicator pips (e.g. .ri-u04-thumb i)
    if (
      /^\.pf-world\b/.test(rule.selector) ||
      /\.pf-veil\s*$/.test(rule.selector) ||
      /\.ri-u04-thumb\s+i$/.test(rule.selector)
    ) {
      continue;
    }
    for (const prop of ["background", "background-color"]) {
      const raw = rule.declarations.get(prop);
      if (!raw) continue;
      const resolved = resolveCssValue(raw, tokens);
      if (FORBIDDEN_MMO_HEX_RE.test(resolved)) {
        issues.push(`${sourceName} [${rule.selector}]: forbidden MMO hex in ${prop}: ${resolved}`);
        continue;
      }
      // Extract any color tokens in background declaration
      const colorTokens = [
        ...(resolved.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []),
        ...(resolved.match(/rgba?\([^)]+\)/gi) ?? []),
      ];
      for (const token of colorTokens) {
        const rgb = parseColorToRgb(token);
        if (!rgb) continue;
        const lum = relativeLuminance(rgb);
        const [hue, sat] = rgbToHsl(rgb);
        const isDarkTealGreenMmo =
          lum < 0.16 && hue >= 120 && hue <= 215 && sat >= 0.12;
        if (isDarkTealGreenMmo) {
          issues.push(
            `${sourceName} [${rule.selector}]: dark teal-green MMO background "${token}" (lum=${lum.toFixed(3)}, hue=${hue.toFixed(1)})`,
          );
        }
      }
    }
  }
  return issues;
}

export function auditTsxSourceForDarkMmoBars(tsx: string, sourceName = "inline.tsx"): string[] {
  const issues: string[] = [];
  if (FORBIDDEN_MMO_HEX_RE.test(tsx)) {
    issues.push(`${sourceName}: contains forbidden legacy MMO hex (#172d30* / #254e49*)`);
  }
  const inlineBgMatches = tsx.matchAll(
    /style=\{\{[^}]*\bbackground(?:Color)?\s*:\s*["'`]([^"'`]+)["'`]/g,
  );
  for (const m of inlineBgMatches) {
    const val = m[1];
    if (FORBIDDEN_MMO_HEX_RE.test(val)) {
      issues.push(`${sourceName}: inline background uses forbidden MMO color "${val}"`);
      continue;
    }
    const rgb = parseColorToRgb(val);
    if (rgb && relativeLuminance(rgb) < 0.16) {
      const [hue, sat] = rgbToHsl(rgb);
      if (hue >= 120 && hue <= 215 && sat >= 0.12) {
        issues.push(`${sourceName}: inline dark teal-green MMO background "${val}"`);
      }
    }
  }
  return issues;
}

const baseCssPath = path.join(ROOT, "src/base.css");
const presentationDir = path.join(ROOT, "src/presentation");
const allCssFiles = [baseCssPath, ...walkFiles(presentationDir, [".css"])];
const allTsxFiles = walkFiles(presentationDir, [".tsx"]);

function buildGlobalTokenMap(): Map<string, string> {
  const merged = new Map<string, string>();
  for (const file of [
    baseCssPath,
    path.join(presentationDir, "field.css"),
    path.join(presentationDir, "island-paper-ui.css"),
  ]) {
    const vars = extractCustomProperties(fs.readFileSync(file, "utf8"));
    for (const [k, v] of vars) {
      if (!merged.has(k) || file === baseCssPath) {
        merged.set(k, v);
      }
    }
  }
  for (const [k, v] of merged) {
    merged.set(k, resolveCssValue(v, merged));
  }
  return merged;
}

test("T-UIA-001 positive: global cream warm-paper tokens, caramel border, 4px cardboard shadow, and functional capsule palette", () => {
  const baseCss = fs.readFileSync(baseCssPath, "utf8");
  const rootTokens = extractCustomProperties(baseCss);

  assert.equal(rootTokens.get("--paper-cream")?.toLowerCase(), "#fff8e7");
  assert.equal(rootTokens.get("--paper-border-caramel")?.toLowerCase(), "#8c6d46");
  assert.equal(
    rootTokens.get("--paper-board-shadow"),
    "0 4px 0 rgba(92, 68, 42, 0.28)",
  );
  assert.ok(hasCardboardBottomShadow(rootTokens.get("--paper-board-shadow")!));
  assert.ok(hasCardboardBottomShadow(rootTokens.get("--paper-board-shadow-sm")!));

  // Verify soft lime, soft apricot, and soft coral pink functional capsule color families
  const limeRgb = parseColorToRgb(rootTokens.get("--pill-lime-bg")!)!;
  const apricotRgb = parseColorToRgb(rootTokens.get("--pill-apricot-bg")!)!;
  const coralRgb = parseColorToRgb(rootTokens.get("--pill-coral-bg")!)!;
  assert.ok(limeRgb && apricotRgb && coralRgb, "functional pill RGB values must parse");

  const [limeH, limeS, limeL] = rgbToHsl(limeRgb);
  const [apricotH, apricotS, apricotL] = rgbToHsl(apricotRgb);
  const [coralH, coralS, coralL] = rgbToHsl(coralRgb);

  assert.ok(limeH >= 65 && limeH <= 115 && limeS >= 0.3 && limeL >= 0.72, "soft lime hue/lightness");
  assert.ok(apricotH >= 32 && apricotH <= 52 && apricotS >= 0.5 && apricotL >= 0.72, "soft apricot hue/lightness");
  assert.ok(coralH >= 5 && coralH <= 28 && coralS >= 0.45 && coralL >= 0.75, "soft coral pink hue/lightness");
});

test("T-UIA-001 positive: all 39 CSS files have balanced braces and all 6 core UI surfaces + capsules + 12 contrib widgets use cream paper, caramel border, and 3-4px cardboard shadow", () => {
  assert.ok(allCssFiles.length >= 38, `expected >= 38 CSS files, found ${allCssFiles.length}`);
  const tokens = buildGlobalTokenMap();

  for (const file of allCssFiles) {
    const content = fs.readFileSync(file, "utf8");
    assertBalancedCssBraces(content, path.relative(ROOT, file));
  }

  const requiredSurfaces: readonly {
    name: string;
    file: string;
    selectorMatch: (sel: string) => boolean;
    expectedBgHex?: string;
    bgProp?: string;
    expectCaramelBorder?: boolean;
    borderProp?: string;
    expectBoardShadow?: boolean;
    shadowProp?: string;
  }[] = [
    {
      name: "HUD vitals/tools/walk/mini/foe",
      file: "src/presentation/island-paper-ui.css",
      selectorMatch: (s) => s.includes(".pf-vitals,.pf-tools,.pf-walk,.pf-mini,.pf-foe"),
      expectedBgHex: "#fff8e7",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Pickup receipt slip",
      file: "src/presentation/pickup-receipt.css",
      selectorMatch: (s) => s === ".pf-pocket-slip",
      expectedBgHex: "#fff8e7",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Pickup gain soft-lime capsule",
      file: "src/presentation/pickup-receipt.css",
      selectorMatch: (s) => s === ".pf-pocket-gain",
      expectedBgHex: "#dcecc2",
    },
    {
      name: "Pickup count soft-apricot capsule",
      file: "src/presentation/pickup-receipt.css",
      selectorMatch: (s) => s === ".pf-pocket-picture b",
      expectedBgHex: "#fce1a6",
      expectCaramelBorder: true,
    },
    {
      name: "Quest task card",
      file: "src/presentation/quest-layout.css",
      selectorMatch: (s) => s === ".q-task",
      expectedBgHex: "#fff8e7",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Quest toggle soft-lime capsule",
      file: "src/presentation/quest-layout.css",
      selectorMatch: (s) => s === ".q-toggle",
      expectedBgHex: "#dcecc2",
    },
    {
      name: "Quest journal open soft-apricot capsule",
      file: "src/presentation/quest-layout.css",
      selectorMatch: (s) => s === ".q-log-open",
      expectedBgHex: "#fce1a6",
    },
    {
      name: "Backpack items tray",
      file: "src/presentation/pack-layout.css",
      selectorMatch: (s) => s === ".pack-items",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Backpack detail panel",
      file: "src/presentation/pack-layout.css",
      selectorMatch: (s) => s === ".pack-detail",
      expectedBgHex: "#fff8e7",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Backpack close soft-coral capsule",
      file: "src/presentation/pack-layout.css",
      selectorMatch: (s) => s === ".pack .pack-close",
      expectedBgHex: "#fad4c8",
      expectBoardShadow: true,
    },
    {
      name: "Desktop key deck keycaps",
      file: "src/presentation/desktop-key-deck.css",
      selectorMatch: (s) => s.endsWith(".q-desktop .pf-faces > .pf-face"),
      expectedBgHex: "#fff8e7",
      bgProp: "--key-paper",
      expectCaramelBorder: true,
      borderProp: "--key-edge",
      expectBoardShadow: true,
      shadowProp: "--key-shadow",
    },
    {
      name: "Pause & diary sheet",
      file: "src/presentation/island-paper-ui.css",
      selectorMatch: (s) => s.includes('[data-panel="pause"],[data-panel="diary"]) .pf-sheet'),
      expectedBgHex: "#fff8e7",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
    {
      name: "Pause primary soft-apricot capsule",
      file: "src/presentation/island-paper-ui.css",
      selectorMatch: (s) => s.endsWith(".pf-sheet .pf-primary"),
      expectedBgHex: "#fce1a6",
      expectCaramelBorder: true,
      expectBoardShadow: true,
    },
  ];

  for (const surface of requiredSurfaces) {
    const raw = fs.readFileSync(path.join(ROOT, surface.file), "utf8");
    const rules = parseSimpleCssRules(raw, surface.file);
    const matched = rules.find((r) => surface.selectorMatch(r.selector));
    assert.ok(matched, `Missing rule for ${surface.name} in ${surface.file}`);

    const localVars = new Map(tokens);
    for (const [k, v] of matched.declarations) {
      if (k.startsWith("--")) localVars.set(k, resolveCssValue(v, localVars));
    }

    if (surface.expectedBgHex) {
      const bgRaw = surface.bgProp
        ? matched.declarations.get(surface.bgProp)
        : (matched.declarations.get("background") ?? matched.declarations.get("background-color"));
      assert.ok(bgRaw, `${surface.name} should declare background`);
      const bg = resolveCssValue(bgRaw, localVars).toLowerCase();
      assert.ok(
        bg.includes(surface.expectedBgHex),
        `${surface.name} background should resolve to ${surface.expectedBgHex}, got "${bg}"`,
      );
    }
    if (surface.expectCaramelBorder) {
      const borderRaw = surface.borderProp
        ? matched.declarations.get(surface.borderProp)
        : (matched.declarations.get("border") ?? matched.declarations.get("border-color"));
      assert.ok(borderRaw, `${surface.name} should declare border/border-color`);
      const border = resolveCssValue(borderRaw, localVars).toLowerCase();
      assert.ok(
        border.includes("#8c6d46"),
        `${surface.name} border should resolve to #8c6d46, got "${border}"`,
      );
    }
    if (surface.expectBoardShadow) {
      const shadowRaw = surface.shadowProp
        ? matched.declarations.get(surface.shadowProp)
        : matched.declarations.get("box-shadow");
      assert.ok(shadowRaw, `${surface.name} should declare cardboard box-shadow`);
      const shadow = resolveCssValue(shadowRaw, localVars);
      assert.ok(
        hasCardboardBottomShadow(shadow),
        `${surface.name} shadow should include 3-4px rgba(92, 68, 42, 0.28) cardboard shadow, got "${shadow}"`,
      );
    }
  }

  // Verify every contrib widget stylesheet uses the cardboard shadow and caramel border
  const contribCssFiles = walkFiles(path.join(presentationDir, "contrib"), [".css"]);
  assert.equal(contribCssFiles.length, 12);
  for (const file of contribCssFiles) {
    const rel = path.relative(ROOT, file);
    const content = fs.readFileSync(file, "utf8");
    const rules = parseSimpleCssRules(content, rel);
    const hasCaramel = rules.some((r) =>
      Array.from(r.declarations.values()).some((v) =>
        resolveCssValue(v, tokens).toLowerCase().includes("#8c6d46"),
      ),
    );
    const hasBoardShadow = rules.some((r) =>
      Array.from(r.declarations.entries()).some(
        ([k, v]) =>
          (k === "box-shadow" || k === "filter") &&
          hasCardboardBottomShadow(resolveCssValue(v, tokens)),
      ),
    );
    assert.ok(hasCaramel, `${rel} must use warm caramel border (#8c6d46)`);
    assert.ok(hasBoardShadow, `${rel} must use 3-4px cardboard shadow`);
  }
});

test("T-UIA-001 & T-UIF-002 positive: body/capsule text contrast >= 4.5:1 and graphic/focus contrast >= 3:1", () => {
  const tokens = buildGlobalTokenMap();
  const paperSurfaces = [
    ["--paper-cream", tokens.get("--paper-cream")!],
    ["--paper-cream-top", tokens.get("--paper-cream-top")!],
    ["--paper-cream-warm", tokens.get("--paper-cream-warm")!],
    ["--paper-cream-muted", tokens.get("--paper-cream-muted")!],
  ] as const;

  for (const [bgName, bgHex] of paperSurfaces) {
    const bodyRatio = contrastRatio(tokens.get("--paper-ink")!, bgHex);
    const mutedRatio = contrastRatio(tokens.get("--paper-ink-muted")!, bgHex);
    assert.ok(
      bodyRatio >= 4.5,
      `--paper-ink on ${bgName} (${bgHex}) must be >= 4.5:1, got ${bodyRatio.toFixed(2)}`,
    );
    assert.ok(
      mutedRatio >= 4.5,
      `--paper-ink-muted on ${bgName} (${bgHex}) must be >= 4.5:1, got ${mutedRatio.toFixed(2)}`,
    );
  }

  // Functional pill text contrast >= 4.5:1
  const pillTextPairs = [
    ["lime pill", tokens.get("--pill-lime-ink")!, tokens.get("--pill-lime-bg")!],
    ["lime pill hover", tokens.get("--pill-lime-ink")!, tokens.get("--pill-lime-hover")!],
    ["apricot pill", tokens.get("--pill-apricot-ink")!, tokens.get("--pill-apricot-bg")!],
    ["apricot pill hover", tokens.get("--pill-apricot-ink")!, tokens.get("--pill-apricot-hover")!],
    ["coral pill", tokens.get("--pill-coral-ink")!, tokens.get("--pill-coral-bg")!],
    ["coral pill hover", tokens.get("--pill-coral-ink")!, tokens.get("--pill-coral-hover")!],
  ] as const;

  for (const [label, fg, bg] of pillTextPairs) {
    const r = contrastRatio(fg, bg);
    assert.ok(r >= 4.5, `${label} contrast (${fg} on ${bg}) must be >= 4.5:1, got ${r.toFixed(2)}`);
  }

  // Graphic state borders, meter fills, and keyboard focus contrast >= 3:1
  const cream = tokens.get("--paper-cream")!;
  const track = tokens.get("--paper-cream-muted")!;
  const graphicPairs = [
    ["caramel border on cream", tokens.get("--paper-border-caramel")!, cream],
    ["caramel border on warm paper", tokens.get("--paper-border-caramel")!, tokens.get("--paper-cream-warm")!],
    ["lime border on cream", tokens.get("--pill-lime-border")!, cream],
    ["coral border on cream", tokens.get("--pill-coral-border")!, cream],
    ["focus ring on cream", tokens.get("--paper-focus-ring")!, cream],
    ["focus ring on apricot pill", tokens.get("--paper-focus-ring")!, tokens.get("--pill-apricot-bg")!],
    ["focus ring on lime pill", tokens.get("--paper-focus-ring")!, tokens.get("--pill-lime-bg")!],
    ["focus ring on coral pill", tokens.get("--paper-focus-ring")!, tokens.get("--pill-coral-bg")!],
    ["HP fill on meter track", tokens.get("--paper-hp-fill")!, track],
    ["SP fill on meter track", tokens.get("--paper-sp-fill")!, track],
  ] as const;

  for (const [label, fg, bg] of graphicPairs) {
    const r = contrastRatio(fg, bg);
    assert.ok(r >= 3.0, `${label} contrast (${fg} on ${bg}) must be >= 3:1, got ${r.toFixed(2)}`);
  }

  // Also scan every CSS rule declaring both explicit color & background(-color) across all UI stylesheets
  for (const file of allCssFiles) {
    const rel = path.relative(ROOT, file);
    const rules = parseSimpleCssRules(fs.readFileSync(file, "utf8"), rel);
    for (const rule of rules) {
      const fgRaw = rule.declarations.get("color");
      const bgRaw = rule.declarations.get("background-color") ?? rule.declarations.get("background");
      if (!fgRaw || !bgRaw) continue;
      const fg = resolveCssValue(fgRaw, tokens);
      const bg = resolveCssValue(bgRaw, tokens);
      if (!parseColorToRgb(fg) || !parseColorToRgb(bg)) continue;
      const r = contrastRatio(fg, bg);
      assert.ok(
        r >= 4.5,
        `${rel} [${rule.selector}] text "${fg}" on "${bg}" must be >= 4.5:1, got ${r.toFixed(2)}`,
      );
    }
  }
});

test("T-UIA-001 negative: zero #172d30* / #254e49* or dark teal-green MMO panel backgrounds across all UI CSS and TSX files", () => {
  const tokens = buildGlobalTokenMap();
  const violations: string[] = [];

  for (const file of allCssFiles) {
    const rel = path.relative(ROOT, file);
    violations.push(...auditCssSourceForDarkMmoBars(fs.readFileSync(file, "utf8"), tokens, rel));
  }
  for (const file of allTsxFiles) {
    const rel = path.relative(ROOT, file);
    violations.push(...auditTsxSourceForDarkMmoBars(fs.readFileSync(file, "utf8"), rel));
  }

  assert.deepEqual(violations, []);
});

test("T-UIA-001 negative regression probes: detector accurately catches injected dark MMO bars, low contrast, missing cardboard shadow, and broken CSS", () => {
  const tokens = buildGlobalTokenMap();

  // Probe 1: injected #172d30f2 dark teal-black HUD bar
  const mmoSample1 = `.pf-vitals { background: #172d30f2; color: #fff8e7; }`;
  const issues1 = auditCssSourceForDarkMmoBars(mmoSample1, tokens, "probe-172d30.css");
  assert.ok(issues1.length > 0 && issues1.some((msg) => msg.includes("172d30")));

  // Probe 2: injected #254e49ed dull dark green MMO bar in CSS and TSX inline style
  const mmoSample2 = `.pf-tools { background-color: #254e49ed; }`;
  const issues2 = auditCssSourceForDarkMmoBars(mmoSample2, tokens, "probe-254e49.css");
  assert.ok(issues2.length > 0 && issues2.some((msg) => msg.includes("254e49")));

  const tsxSample = `export const BadBar = () => <div style={{ background: "#254e49ed" }}>HUD</div>;`;
  const tsxIssues = auditTsxSourceForDarkMmoBars(tsxSample, "BadBar.tsx");
  assert.ok(tsxIssues.length > 0 && tsxIssues.some((msg) => msg.includes("254e49")));

  // Probe 3: injected generic dark teal rgba MMO bar without exact literal hex
  const mmoSample3 = `.q-touch .pf-tea:before { background: rgba(23, 45, 48, 0.92); }`;
  const issues3 = auditCssSourceForDarkMmoBars(mmoSample3, tokens, "probe-rgba.css");
  assert.ok(issues3.length > 0 && issues3.some((msg) => msg.includes("dark teal-green MMO")));

  // Probe 4: low-contrast body ink (< 4.5:1) and low-contrast focus ring (< 3:1)
  assert.ok(contrastRatio("#9a8f7e", "#FFF8E7") < 4.5);
  assert.ok(contrastRatio("#f4bc4e", "#FFF8E7") < 3.0);

  // Probe 5: blurred dark MMO drop shadow rejected by cardboard shadow detector
  assert.equal(hasCardboardBottomShadow("0 2px 8px rgba(16, 46, 45, 0.35)"), false);

  // Probe 6: unbalanced CSS braces rejected
  assert.throws(() => assertBalancedCssBraces(".pf-vitals { background: #fff8e7;", "broken.css"));
});
