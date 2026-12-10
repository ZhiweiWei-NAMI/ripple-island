/* Vite is strictly the compiler. Assets are kept in RAM until one offline document
   is ready; there is no preview-server/PWA/dist-assets deliverable. */
import { build } from "vite";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {checkShellIndex} from "./bake-shell-index.mjs";
checkShellIndex();
const result = await build({ build: { write: false } }),
  outputs = (Array.isArray(result) ? result : [result]).flatMap(
    (o) => o.output,
  );
const source = (name) => {
  const item = outputs.find((i) => i.fileName === name.replace(/^\.\//, ""));
  if (!item) throw Error("Missing bundled byte stream: " + name);
  return item.type === "chunk"
    ? item.code
    : typeof item.source === "string"
      ? item.source
      : Buffer.from(item.source).toString("utf8");
};
let html = source("index.html"),
  jsCount = 0,
  cssCount = 0;
html = html.replace(
  /<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g,
  (_m, f) => {
    jsCount++;
    return (
      '<script type="module">' +
      source(f).replace(/<\/script/gi, "<\\/script") +
      "</script>"
    );
  },
);
html = html.replace(
  /<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,
  (_m, f) => {
    cssCount++;
    return "<style>" + source(f) + "</style>";
  },
);
if (jsCount !== 1 || cssCount !== 1)
  throw Error("Expected precisely one script/style input");
const htmlTags = html
  .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
  .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "");
if (
  /<(?:script|link|img|video|audio|source)\b[^>]*(?:src|href)=["'](?!data:)/i.test(
    htmlTags,
  ) ||
  outputs.some(
    (i) =>
      !/^(index\.html|assets\/game\.js|assets\/style\.css)$/.test(i.fileName),
  )
)
  throw Error("Unexpected external asset");
html = html.replace(
  "<head>",
  "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none'; font-src data:; worker-src blob:; object-src 'none'; base-uri 'none'\">",
);
// Keep required redistribution notices in this same file rather than a sidecar.
const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8")),
  notes = [];
for (const [dir, m] of Object.entries(lock.packages || {})) {
  if (!dir || m.dev || m.optional) continue;
  const f = [
    "LICENSE",
    "LICENSE.md",
    "LICENSE.txt",
    "LICENSE-MIT",
    "LICENSE-MIT.txt",
    "LICENSE-MIT.md",
    "COPYING",
  ].find((n) => fs.existsSync(path.join(dir, n)));
  // The published R3F package declares MIT but omits its tagged LICENSE.
  // Include that exact upstream holder notice and MIT terms from the local snapshot.
  if (!f && dir === "node_modules/@react-three/fiber") {
    notes.push(
      "@react-three/fiber " +
        m.version +
        "\n" +
        fs.readFileSync("licenses/react-three-fiber-MIT.txt", "utf8"),
    );
    continue;
  }
  if (!f) throw Error("Missing dependency notice: " + dir);
  if (f) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    notes.push(
      dir.replace(/^.*node_modules\//, "") + " " + m.version + "\n" + text,
    );
  }
}
// Imported, unchanged artwork travels with the offline copy; node_modules/@dimforge/rapier3d-compat
// already includes the full Apache-2.0 terms in this same embedded notice.
const icons=JSON.parse(fs.readFileSync("src/content/shared/item-symbols/provenance.json","utf8"));
notes.push("Ripple Islands inventory SVG artworks: Apache-2.0, unmodified originals.\n"+icons.map(a=>a.key+" — https://github.com/ZhiweiWei-NAMI/ripple-island/pull/"+a.PR+" @ "+a.commit+"; git blob "+a.blob).join("\n"));
const esc = (t) =>
  t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
html = html.replace(
  "</body>",
  '<template id="third-party-notices"><pre>' +
    esc(notes.join("\n\n----\n\n")) +
    "</pre></template></body>",
);
fs.mkdirSync("dist", { recursive: true });
const f = "dist/ripple-archipelago.html";
const others = fs.readdirSync("dist").filter((n) => n !== path.basename(f));
if (others.length)
  throw Error("Other output already in dist: " + others.join(", "));
fs.writeFileSync(f, html);
const bytes = fs.statSync(f).size,
  report = {
    file: f,
    bytes,
    MiB: +(bytes / 1048576).toFixed(3),
    sha256: crypto
      .createHash("sha256")
      .update(fs.readFileSync(f))
      .digest("hex"),
    assetsInline: true,
    networkPolicy: "connect-src none",
    profile: "one portable HTML",
    notices: notes.length,
  };
fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync("qa/build-size.json", JSON.stringify(report, null, 2) + "\n");
console.log(report);
