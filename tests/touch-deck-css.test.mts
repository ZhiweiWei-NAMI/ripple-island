import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

function checkBalancedBraces(css: string, name: string) {
  let depth = 0;
  for (const ch of stripComments(css)) {
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      assert.ok(depth >= 0, `${name} has unmatched closing brace`);
    }
  }
  assert.equal(depth, 0, `${name} has unclosed CSS block`);
}

test("field.css does not retain obsolete legacy touch-grid or shadowed touch layout selectors", () => {
  const fieldCss = stripComments(read("src/presentation/field.css"));
  checkBalancedBraces(fieldCss, "field.css");

  assert.doesNotMatch(
    fieldCss,
    /\.pf-touch\s+\.pf-faces\b/,
    "field.css must not contain legacy .pf-touch .pf-faces 2x2 grid rules",
  );
  assert.doesNotMatch(
    fieldCss,
    /\.pf-touch\s+\.pf-face(?:\s*[,{]|\s+(?!kbd\b))/,
    "field.css must not contain legacy .pf-touch .pf-face layout rules (only defensive kbd hide is allowed)",
  );
  assert.doesNotMatch(
    fieldCss,
    /\.pf-touch\s+\.pf-face-name\b/,
    "field.css must not contain legacy .pf-touch .pf-face-name rules",
  );
  assert.doesNotMatch(
    fieldCss,
    /\.pf-touch\s+\.pf-stage\b/,
    "field.css must not contain impossible .pf-touch .pf-stage descendant selector",
  );
  assert.doesNotMatch(
    fieldCss,
    /\.pf-touch\s+\.pf-note\b/,
    "field.css must not shadow thumb-deck.css .q-touch .pf-note layout",
  );
});

test("thumb-deck.css owns the complete radial touch layout and field.css preserves desktop/base rules", () => {
  const fieldCss = stripComments(read("src/presentation/field.css"));
  const thumbDeckCss = stripComments(read("src/presentation/thumb-deck.css"));
  const presentationTsx = read("src/presentation/PaperPresentation.tsx");

  checkBalancedBraces(thumbDeckCss, "thumb-deck.css");

  for (const pattern of [
    /\.q-touch\s+\.pf-faces\s*\{/,
    /\.q-touch\s+\.pf-face\s*\{[\s\S]*?border-radius\s*:\s*50%/,
    /\.q-touch\s+\.pf-attack\s*\{/,
    /\.q-touch\s+\.pf-dodge\s*\{/,
    /\.q-touch\s+\.pf-guard\s*\{/,
    /\.q-touch\s+\.pf-interact\s*\{/,
    /\.q-touch\s+\.pf-face\s*>\s*small\s*\{[\s\S]*?clip-path\s*:\s*inset\(50%\)/,
    /\.q-touch\s+\.pf-stick\s*\{/,
    /\.q-touch\s+\.pf-note\s*\{/,
    /@media\s*\(\s*max-aspect-ratio\s*:\s*1\s*\/\s*1\s*\)/,
  ]) {
    assert.match(thumbDeckCss, pattern, `thumb-deck.css missing required rule: ${pattern}`);
  }

  for (const pattern of [
    /\.pf-faces\s*\{/,
    /\.pf-face\s*\{/,
    /\.pf-fine\s+\.pf-faces\s*\{/,
    /\.pf-fine\s+\.pf-note\s*\{/,
    /\.pf-stick\s*\{[\s\S]*?border-radius\s*:\s*50%/,
    /\.pf-thumb\s*\{[\s\S]*?border-radius\s*:\s*50%/,
    /\.pf-thumb-reach\s*\{[\s\S]*?position\s*:\s*relative/,
    /\.pf-touch\s+\.pf-face\s+kbd\s*,[\s\S]*?\.pf-touch\s+\.pf-tools\s+kbd\s*\{[\s\S]*?display\s*:\s*none/,
  ]) {
    assert.match(fieldCss, pattern, `field.css missing preserved base/desktop rule: ${pattern}`);
  }

  const fieldIdx = presentationTsx.indexOf('import "./field.css"');
  const thumbIdx = presentationTsx.indexOf('import "./thumb-deck.css"');
  const desktopIdx = presentationTsx.indexOf('import "./desktop-key-deck.css"');
  assert.ok(fieldIdx >= 0 && thumbIdx > fieldIdx, "thumb-deck.css must be imported after field.css");
  assert.ok(desktopIdx > fieldIdx, "desktop-key-deck.css must be imported after field.css");
});
