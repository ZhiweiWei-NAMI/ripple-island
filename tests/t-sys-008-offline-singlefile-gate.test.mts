import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  OFFLINE_CSP_CONTENT,
  assertOfflineHtml,
  validateInlineScriptSyntax,
  validateOfflineCsp,
  validateOfflineHtml,
} from "../scripts/offline-gate.mjs";

const REPO_ROOT = path.resolve(new URL("..", import.meta.url).pathname);

function makeValidOfflineHtml(overrides?: {
  csp?: string | null;
  headExtra?: string;
  bodyExtra?: string;
  css?: string;
  js?: string;
}) {
  const cspMeta =
    overrides?.csp === null
      ? ""
      : `<meta http-equiv="Content-Security-Policy" content="${overrides?.csp ?? OFFLINE_CSP_CONTENT}">`;
  const css =
    overrides?.css ??
    `body{margin:0;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'/%3E");}`;
  const js =
    overrides?.js ??
    `const root = document.getElementById("root"); const boot = async () => ({ ready: Boolean(root), mode: "offline" }); export { boot };`;
  return [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    cspMeta,
    '<meta charset="utf-8">',
    "<title>涟漪群岛 · 离线单文件</title>",
    `<style>${css}</style>`,
    overrides?.headExtra ?? "",
    "</head>",
    "<body>",
    '<div id="root"></div>',
    overrides?.bodyExtra ?? "",
    `<script type="module">${js}</script>`,
    '<template id="third-party-notices"><pre>MIT License — https://github.com/ZhiweiWei-NAMI/ripple-island</pre></template>',
    "</body>",
    "</html>",
  ].join("");
}

test("positive: build config, index.html, and offline.mjs enforce single-file offline packaging", () => {
  const indexHtml = fs.readFileSync(path.join(REPO_ROOT, "index.html"), "utf8");
  assert.equal(/https?:\/\//i.test(indexHtml), false, "index.html must contain zero external URLs");

  const viteConfig = fs.readFileSync(path.join(REPO_ROOT, "vite.config.ts"), "utf8");
  assert.match(viteConfig, /base:\s*["']\.\/["']/);
  assert.match(viteConfig, /publicDir:\s*false/);
  assert.match(viteConfig, /cssCodeSplit:\s*false/);
  assert.match(viteConfig, /assetsInlineLimit:\s*Infinity/);
  assert.match(viteConfig, /inlineDynamicImports:\s*true/);

  const offlineScript = fs.readFileSync(path.join(REPO_ROOT, "scripts/offline.mjs"), "utf8");
  assert.match(offlineScript, /assertOfflineHtml\s*\(/);
  assert.match(offlineScript, /OFFLINE_CSP_CONTENT/);
});

test("positive: self-contained offline HTML passes strict CSP, zero-external-link, and ESM syntax gate", () => {
  const html = makeValidOfflineHtml();
  const csp = validateOfflineCsp(html);
  assert.equal(csp.ok, true, `CSP should pass: ${csp.violations.join("; ")}`);

  const res = assertOfflineHtml(html, { checkScriptSyntax: true });
  assert.equal(res.ok, true);
  assert.equal(res.violations.length, 0);
  assert.equal(res.stats.scriptCount, 1);
  assert.equal(res.stats.styleCount, 1);
  assert.equal(res.stats.hasCsp, true);
  assert.equal(res.stats.hasRoot, true);
  assert.equal(res.stats.hasNotices, true);

  // Built dist/ripple-archipelago.html, when present in workspace, must also pass full gate
  const distFile = path.join(REPO_ROOT, "dist/ripple-archipelago.html");
  if (fs.existsSync(distFile)) {
    const builtHtml = fs.readFileSync(distFile, "utf8");
    const builtRes = assertOfflineHtml(builtHtml, { checkScriptSyntax: true });
    assert.equal(builtRes.ok, true);
    assert.equal(builtRes.stats.scriptCount, 1);
    assert.equal(builtRes.stats.styleCount, 1);
    assert.equal(builtRes.stats.hasCsp, true);
    assert.equal(builtRes.stats.hasNotices, true);
  }
});

test("negative fail-fast: rejects injected external <script src>, <link href>, <img>, <iframe>, and relative assets", () => {
  const cases: Array<{ name: string; html: string; expectMatch: RegExp }> = [
    {
      name: "external CDN script tag",
      html: makeValidOfflineHtml({
        headExtra: '<script src="https://cdn.example.com/x.js"></script>',
      }),
      expectMatch: /External <script src>/i,
    },
    {
      name: "Google Fonts stylesheet link",
      html: makeValidOfflineHtml({
        headExtra:
          '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+SC">',
      }),
      expectMatch: /External HTML resource <link href=/i,
    },
    {
      name: "external img src",
      html: makeValidOfflineHtml({
        bodyExtra: '<img src="https://example.com/banner.png" alt="">',
      }),
      expectMatch: /External HTML resource <img src=/i,
    },
    {
      name: "relative non-inlined asset img",
      html: makeValidOfflineHtml({
        bodyExtra: '<img src="./assets/icon.png" alt="">',
      }),
      expectMatch: /External HTML resource <img src=/i,
    },
    {
      name: "external iframe",
      html: makeValidOfflineHtml({
        bodyExtra: '<iframe src="https://example.com/embed"></iframe>',
      }),
      expectMatch: /External HTML resource <iframe src=/i,
    },
  ];

  for (const c of cases) {
    const res = validateOfflineHtml(c.html, { checkScriptSyntax: false });
    assert.equal(res.ok, false, `${c.name} must fail gate`);
    assert.ok(
      res.violations.some((v: string) => c.expectMatch.test(v)),
      `${c.name} violations did not match ${c.expectMatch}: ${res.violations.join(" | ")}`,
    );
    assert.throws(() => assertOfflineHtml(c.html, { checkScriptSyntax: false }));
  }
});

test("negative fail-fast: rejects CSS @import, external url(...), weakened CSP, runtime fetches, and syntax errors", () => {
  const cssImport = validateOfflineHtml(
    makeValidOfflineHtml({
      css: '@import url("https://fonts.googleapis.com/css2?family=Inter"); body{margin:0;}',
    }),
    { checkScriptSyntax: false },
  );
  assert.equal(cssImport.ok, false);
  assert.ok(cssImport.violations.some((v: string) => /@import/i.test(v)));

  const cssUrl = validateOfflineHtml(
    makeValidOfflineHtml({
      css: 'body{background-image:url("https://cdn.example.com/paper.png");}',
    }),
    { checkScriptSyntax: false },
  );
  assert.equal(cssUrl.ok, false);
  assert.ok(cssUrl.violations.some((v: string) => /External CSS url/i.test(v)));

  const inlineStyleUrl = validateOfflineHtml(
    makeValidOfflineHtml({
      bodyExtra: '<div style="background:url(https://cdn.example.com/tile.png)"></div>',
    }),
    { checkScriptSyntax: false },
  );
  assert.equal(inlineStyleUrl.ok, false);
  assert.ok(inlineStyleUrl.violations.some((v: string) => /inline style url/i.test(v)));

  const missingCsp = validateOfflineHtml(makeValidOfflineHtml({ csp: null }), {
    checkScriptSyntax: false,
  });
  assert.equal(missingCsp.ok, false);
  assert.ok(missingCsp.violations.some((v: string) => /Missing .*Content-Security-Policy/i.test(v)));

  const weakCsp = validateOfflineHtml(
    makeValidOfflineHtml({
      csp: "default-src 'self'; connect-src https://api.example.com; object-src 'none'; base-uri 'none'",
    }),
    { checkScriptSyntax: false },
  );
  assert.equal(weakCsp.ok, false);
  assert.ok(weakCsp.violations.some((v: string) => /connect-src/i.test(v)));

  const externalFetch = validateOfflineHtml(
    makeValidOfflineHtml({
      js: `fetch("https://api.example.com/telemetry");`,
    }),
    { checkScriptSyntax: true },
  );
  assert.equal(externalFetch.ok, false);
  assert.ok(externalFetch.violations.some((v: string) => /external fetch/i.test(v)));

  const externalWs = validateOfflineHtml(
    makeValidOfflineHtml({
      js: `new WebSocket("wss://live.example.com/sock");`,
    }),
    { checkScriptSyntax: true },
  );
  assert.equal(externalWs.ok, false);
  assert.ok(externalWs.violations.some((v: string) => /WebSocket/i.test(v)));

  const brokenSyntax = validateInlineScriptSyntax("const broken = ;");
  assert.equal(brokenSyntax.ok, false);
  const brokenHtml = validateOfflineHtml(makeValidOfflineHtml({ js: "const broken = ;" }), {
    checkScriptSyntax: true,
  });
  assert.equal(brokenHtml.ok, false);
  assert.ok(brokenHtml.violations.some((v: string) => /failed syntax parse/i.test(v)));
});
