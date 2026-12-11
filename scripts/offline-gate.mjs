import { transformSync } from "esbuild";

export const OFFLINE_CSP_CONTENT =
  "default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; font-src data:; worker-src blob:; object-src 'none'; base-uri 'none'";

const REQUIRED_NONE_DIRECTIVES = [
  "default-src",
  "connect-src",
  "object-src",
  "base-uri",
];

const EXTERNAL_SCHEME_OR_CDN =
  /(?:https?:|wss?:|ftp:|\/\/|\*(?:\s|$))/i;

const KNOWN_CDN_PATTERN =
  /\b(?:fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|ajax\.googleapis\.com)\b/i;

const EXTERNAL_SCRIPT_NET_PATTERNS = [
  {
    label: "external fetch()",
    re: /\bfetch\s*\(\s*["'`](?:https?:\/\/|\/\/)/gi,
  },
  {
    label: "external XMLHttpRequest.open()",
    re: /\.open\s*\(\s*["'`][A-Z]+["'`]\s*,\s*["'`](?:https?:\/\/|\/\/)/gi,
  },
  {
    label: "external WebSocket/EventSource",
    re: /\bnew\s+(?:WebSocket|EventSource)\s*\(\s*["'`](?:https?:\/\/|wss?:\/\/|\/\/)/gi,
  },
  {
    label: "known external CDN host",
    re: KNOWN_CDN_PATTERN,
  },
];

/**
 * Parses a CSP content string into a directive -> value map.
 */
export function parseCspDirectives(cspContent) {
  const directives = new Map();
  for (const rawPart of cspContent.split(";")) {
    const part = rawPart.trim();
    if (!part) continue;
    const spaceIdx = part.search(/\s/);
    if (spaceIdx === -1) {
      directives.set(part.toLowerCase(), "");
    } else {
      const name = part.slice(0, spaceIdx).toLowerCase();
      const value = part.slice(spaceIdx + 1).trim();
      directives.set(name, value);
    }
  }
  return directives;
}

/**
 * Validates that the HTML document declares a strict offline Content-Security-Policy
 * (`default-src 'none'`, `connect-src 'none'`, `object-src 'none'`, `base-uri 'none'`,
 * and zero network/wildcard origins).
 */
export function validateOfflineCsp(html) {
  const violations = [];
  const metaMatches = [...html.matchAll(/<meta\b[^>]*>/gi)];
  let cspContent = null;

  for (const match of metaMatches) {
    const tag = match[0];
    if (/http-equiv\s*=\s*["']Content-Security-Policy["']/i.test(tag)) {
      const contentMatch = tag.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      if (contentMatch) {
        cspContent = contentMatch[1] ?? contentMatch[2] ?? "";
        break;
      }
    }
  }

  if (cspContent === null || !cspContent.trim()) {
    violations.push("Missing <meta http-equiv=\"Content-Security-Policy\"> offline CSP tag");
    return { ok: false, cspContent: null, violations };
  }

  const directives = parseCspDirectives(cspContent);
  for (const name of REQUIRED_NONE_DIRECTIVES) {
    const val = directives.get(name);
    if (val !== "'none'") {
      violations.push(`CSP directive "${name}" must be "'none'" (got ${JSON.stringify(val ?? null)})`);
    }
  }

  for (const [name, val] of directives.entries()) {
    if (EXTERNAL_SCHEME_OR_CDN.test(val)) {
      violations.push(`CSP directive "${name}" permits external or wildcard origin: ${val}`);
    }
  }

  return { ok: violations.length === 0, cspContent, violations };
}

/**
 * Checks whether a URL value in HTML/CSS is safe for a zero-network single-file HTML bundle.
 * Allows only `data:` URIs and in-document `#anchor` / `#svg-id` references.
 */
function isInlineSafeRef(rawUrl) {
  const value = rawUrl.trim().replace(/^["']|["']$/g, "").trim();
  if (!value) return true;
  if (/^data:/i.test(value)) return true;
  if (value.startsWith("#")) return true;
  return false;
}

/**
 * Validates that an inline `<script type="module">` body parses cleanly as valid ESM.
 */
export function validateInlineScriptSyntax(scriptCode) {
  try {
    transformSync(scriptCode, {
      loader: "js",
      format: "esm",
      target: "es2020",
      minify: false,
    });
    return { ok: true, error: null };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Full fail-fast offline single-file HTML gate validator (T-SYS-008).
 * Verifies:
 * 1. Strict offline CSP (`connect-src 'none'`, `default-src 'none'`, zero external origins).
 * 2. Zero external HTML resource tags (`<script src>`, `<link href>`, `<img src>`, `<iframe>`, etc.).
 * 3. Zero external CSS `@import` or `url(...)` references inside `<style>` or inline `style=""`.
 * 4. Precisely one self-contained inline `<script type="module">` with valid syntax and zero
 *    literal external network calls (`fetch("https://...")`, CDN hosts, etc.).
 */
export function validateOfflineHtml(html, options = {}) {
  const { checkScriptSyntax = true } = options;
  const violations = [];

  if (typeof html !== "string" || !html.trim()) {
    return {
      ok: false,
      violations: ["Offline HTML output is empty"],
      stats: { scriptCount: 0, styleCount: 0, hasCsp: false, hasRoot: false, hasNotices: false },
    };
  }

  if (!/<!doctype\s+html>/i.test(html)) {
    violations.push("Missing <!doctype html> declaration");
  }

  const hasRoot = /<div\b[^>]*\bid=["']root["'][^>]*>/i.test(html);
  if (!hasRoot) {
    violations.push("Missing <div id=\"root\"> mount container");
  }

  const csp = validateOfflineCsp(html);
  violations.push(...csp.violations);

  // Extract inline scripts & styles
  const scriptMatches = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  const styleMatches = [...html.matchAll(/<style\b([^>]*)>([\s\S]*?)<\/style>/gi)];

  // Check every <script> tag: must be inline (no src=)
  for (const m of scriptMatches) {
    const attrs = m[1] || "";
    const srcMatch = attrs.match(/\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    if (srcMatch) {
      const ref = srcMatch[1] ?? srcMatch[2] ?? srcMatch[3] ?? "";
      if (!isInlineSafeRef(ref)) {
        violations.push(`External <script src> is forbidden in offline single-file bundle: ${ref}`);
      }
    }
  }

  if (scriptMatches.length !== 1) {
    violations.push(`Expected precisely 1 inline <script> block, found ${scriptMatches.length}`);
  }
  if (styleMatches.length < 1) {
    violations.push(`Expected at least 1 inline <style> block, found ${styleMatches.length}`);
  }

  // Strip <script>, <style>, and <template id="third-party-notices"> before scanning HTML tags
  const strippedHtml = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<template\b[^>]*\bid=["']third-party-notices["'][^>]*>[\s\S]*?<\/template>/gi, "");

  // Scan remaining HTML tags for any external resource attributes
  const resourceTagRe =
    /<(link|img|video|audio|source|iframe|object|embed|track|base|script)\b([^>]*)>/gi;
  for (const m of strippedHtml.matchAll(resourceTagRe)) {
    const tagName = m[1].toLowerCase();
    const attrs = m[2] || "";
    const attrRe = /\b(src|href|data|poster|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;
    for (const a of attrs.matchAll(attrRe)) {
      const attrName = a[1].toLowerCase();
      const rawVal = a[2] ?? a[3] ?? a[4] ?? "";
      const candidates =
        attrName === "srcset"
          ? rawVal.split(",").map((part) => part.trim().split(/\s+/)[0] || "")
          : [rawVal];
      for (const ref of candidates) {
        if (!isInlineSafeRef(ref)) {
          violations.push(`External HTML resource <${tagName} ${attrName}="${ref}"> is forbidden`);
        }
      }
    }
  }

  // Scan inline style="..." attributes for external url(...)
  for (const m of strippedHtml.matchAll(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const inlineCss = m[1] ?? m[2] ?? "";
    for (const u of inlineCss.matchAll(/\burl\(\s*([^)]+?)\s*\)/gi)) {
      if (!isInlineSafeRef(u[1])) {
        violations.push(`External inline style url(${u[1].trim()}) is forbidden`);
      }
    }
  }

  // Scan every <style> block for @import and external url(...)
  for (const m of styleMatches) {
    const css = m[2] || "";
    for (const imp of css.matchAll(/@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^;\s)]+))/gi)) {
      const ref = imp[1] ?? imp[2] ?? imp[3] ?? "";
      violations.push(`External CSS @import is forbidden in offline bundle: ${ref}`);
    }
    for (const u of css.matchAll(/\burl\(\s*([^)]+?)\s*\)/gi)) {
      const ref = u[1].trim();
      if (!isInlineSafeRef(ref)) {
        violations.push(`External CSS url(${ref}) is forbidden in offline bundle`);
      }
    }
    if (KNOWN_CDN_PATTERN.test(css)) {
      violations.push("Known external CDN reference detected inside <style>");
    }
  }

  // Scan inline <script> body for runtime external fetches/CDNs and syntax validity
  for (const m of scriptMatches) {
    const js = m[2] || "";
    if (!js.trim()) {
      violations.push("Inline <script> body is empty");
      continue;
    }
    for (const { label, re } of EXTERNAL_SCRIPT_NET_PATTERNS) {
      re.lastIndex = 0;
      const hit = re.exec(js);
      if (hit) {
        violations.push(`Forbidden ${label} detected in inline script: ${hit[0]}`);
      }
    }
    if (checkScriptSyntax) {
      const parsed = validateInlineScriptSyntax(js);
      if (!parsed.ok) {
        violations.push(`Inline <script> failed syntax parse: ${parsed.error}`);
      }
    }
  }

  const hasNotices = /<template\b[^>]*\bid=["']third-party-notices["'][^>]*>/i.test(html);

  return {
    ok: violations.length === 0,
    violations,
    stats: {
      scriptCount: scriptMatches.length,
      styleCount: styleMatches.length,
      hasCsp: csp.ok,
      hasRoot,
      hasNotices,
    },
  };
}

/**
 * Fail-fast assertion wrapper used by `scripts/offline.mjs`.
 */
export function assertOfflineHtml(html, options = {}) {
  const result = validateOfflineHtml(html, options);
  if (!result.ok) {
    throw new Error(
      `Offline single-file gate failed (${result.violations.length} violation(s)):\n- ${result.violations.join("\n- ")}`,
    );
  }
  return result;
}
