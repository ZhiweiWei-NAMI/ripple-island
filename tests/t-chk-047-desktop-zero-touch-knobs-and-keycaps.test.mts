import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Journey } from "../src/game/campaign-types.ts";
import type { GameState } from "../src/game/contract.ts";
import type { KeycapBindName } from "../src/presentation/bindings.ts";
import type { InputPort, Modality } from "../src/presentation/pointers.ts";
import type { PresentationMachine } from "../src/presentation/models.ts";

// Register Node 22 ESM hooks so real .tsx presentation components (with .css & static asset imports)
// render directly via react-dom/server without mocking component JSX.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (/\.(?:css|webp|png|svg|jpg|jpeg|mp3|ogg|wav)(?:\?.*)?$/.test(specifier)) {
      return { url: 'data:text/javascript,export default "asset-stub";', shortCircuit: true };
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith("file:")
    ) {
      const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
      for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
        if (fs.existsSync(base + ext)) {
          return { url: pathToFileURL(base + ext).href, shortCircuit: true };
        }
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith("file:") && (url.endsWith(".tsx") || url.endsWith(".ts"))) {
      let source = fs.readFileSync(fileURLToPath(url), "utf8");
      if (source.includes("import.meta.glob")) {
        source = source.replace(/import\.meta\.glob(?:<[^>]*>)?\([^;]*?\)/g, "({})");
      }
      if (url.endsWith(".tsx")) {
        const { outputText } = ts.transpileModule(source, {
          fileName: fileURLToPath(url),
          compilerOptions: {
            module: ts.ModuleKind.ESNext,
            target: ts.ScriptTarget.ES2022,
            jsx: ts.JsxEmit.ReactJSX,
          },
        });
        return { format: "module", source: outputText, shortCircuit: true };
      }
    }
    return nextLoad(url, context);
  },
});

const { freshJourney } = await import("../src/game/campaign-types.ts");
const { hud } = await import("../src/game/ui-store.ts");
hud.getInitialState = hud.getState;
const {
  FACE_SLOTS,
  PAPER_BINDINGS,
  SHELL_BINDINGS,
  bindOf,
  keycap,
  moveCaps,
  shellBindOf,
  shortcut,
} = await import("../src/presentation/bindings.ts");
const { PointerSlots } = await import("../src/presentation/pointers.ts");
const {
  attachHybridModalityListeners,
  resolveDesiredModality,
  resolvePrimaryModality,
} = await import("../src/presentation/use-device-input.ts");

const REPO_ROOT = fileURLToPath(new URL("..", import.meta.url));
const readRepo = (rel: string) => fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");

function installEnv(opts: {
  width: number;
  height: number;
  fine: boolean;
  hover: boolean;
  coarse: boolean;
  maxTouchPoints?: number;
}) {
  const mm = (query: string) => ({
    matches:
      (query.includes("pointer: fine") && opts.fine) ||
      (query.includes("hover: hover") && opts.hover) ||
      (query.includes("pointer: coarse") && opts.coarse),
    addEventListener() {},
    removeEventListener() {},
  });
  Object.defineProperty(globalThis, "matchMedia", { configurable: true, value: mm });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      innerWidth: opts.width,
      innerHeight: opts.height,
      matchMedia: mm,
      addEventListener() {},
      removeEventListener() {},
    },
  });
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { maxTouchPoints: opts.maxTouchPoints ?? 0 },
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null, setItem() {}, removeItem() {} },
  });
  return mm;
}

function makePort(modality: Modality = "keys"): InputPort {
  return {
    modality,
    setStick() {},
    press() {},
    release() {},
    isHeld: () => false,
    clear() {},
    resetToDesktop() {
      (this as { modality: Modality }).modality = "keys";
    },
  } as unknown as InputPort;
}

function makeMachine(overrides: {
  modality?: Modality;
  journey?: Partial<Journey> | null;
  state?: Partial<GameState>;
} = {}): PresentationMachine {
  const baseJourney =
    overrides.journey === null
      ? null
      : Object.assign(freshJourney(), {
          skills: ["tide", "break", "ember", "glide"] as Journey["skills"],
          keys: ["morning-moss", "moon-shell", "purple-bell", "red-maple", "wind-lantern"] as Journey["keys"],
          ...overrides.journey,
        });

  const state: GameState = {
    mode: baseJourney?.region === "arena" ? "arena" : "island",
    tick: 120,
    epoch: 1,
    paused: false,
    playing: true,
    claimed: false,
    defeated: false,
    hero: {
      x: 12,
      z: -8,
      vx: 0,
      vz: 0,
      yaw: 0,
      hp: 80,
      maxHp: 100,
      stamina: 90,
      maxStamina: 100,
      phase: "idle",
    },
    boss: null,
    adds: [],
    events: [],
    context: {
      id: "harbor-bell",
      label: "交谈",
      detail: "与守塔学徒对话",
    },
    journey: baseJourney,
    ...overrides.state,
  } as unknown as GameState;

  const keys = makePort(overrides.modality ?? "keys");
  return {
    game: {
      state,
      bossShellLayers: state.boss ? 2 : null,
      chargeStatus: { heldTicks: 10, readyTicks: 30, ready: false },
      diary: () => ({ version: 1 } as any),
      command: () => true,
      setQuality() {},
      setMuted() {},
      pause(v: boolean) {
        state.paused = v;
      },
      dismissTrailNotice() {},
      cancelContactIntents() {},
      cancelAttackContactIntent() {},
      muted: false,
      quality: "high",
      tea: 2,
    },
    keys,
    audio: {
      unlock() {},
      setMuted() {},
      playUiSfx: () => true,
      playPackMenu() {},
      playUiDeny() {},
      playVoyagePaper() {},
      playQuestDone() {},
      playQuestPing() {},
      playNpcInk() {},
    },
    start() {},
    pause() {},
    store: async () => {},
    restore: async () => {},
  };
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  assert.equal(clean.length, 6, `Expected 6-digit hex color, got ${hex}`);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(parseHexRgb(fgHex));
  const l2 = relativeLuminance(parseHexRgb(bgHex));
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

function countTouchKnobLeakage(html: string): number {
  const forbiddenPatterns = [
    /\bdata-joy\b/g,
    /\bdata-stick-area\b/g,
    /\bpf-thumb-reach\b/g,
    /\bpf-stick\b/g,
    /\bri-u04-stick\b/g,
    /\bpf-charge-ring\b/g,
    /\bq-touch\b/g,
    /\bpf-touch\b(?![-a-z])/g,
  ];
  let total = 0;
  for (const re of forbiddenPatterns) {
    const matches = html.match(re);
    if (matches) total += matches.length;
  }
  const faceTouchCrest = html.match(/class="pf-face[^"]*"[^>]*>[\s\S]*?<\/button>/g) ?? [];
  for (const btn of faceTouchCrest) {
    if (btn.includes("pf-touch-crest")) total += 1;
  }
  return total;
}

function extractKbdTexts(html: string): string[] {
  const out: string[] = [];
  const re = /<kbd\b[^>]*>([\s\S]*?)<\/kbd>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    out.push(m[1].replace(/<[^>]+>/g, "").trim());
  }
  return out;
}

test("Positive 1: Desktop (1280×720 standard & 900×600 / 800×600 narrow windows, pointer:fine + hover:hover) renders strictly 0 virtual joysticks & 0 virtual touch knobs across all game states", async () => {
  const { PaperPresentation } = await import("../src/presentation/PaperPresentation.tsx");
  const { Stick } = await import("../src/presentation/controls.tsx");
  const { PaperStick } = await import("../src/presentation/contrib/stick/PaperStick.tsx");
  const { PackInventory } = await import("../src/presentation/PackInventory.tsx");
  const { Chart } = await import("../src/presentation/Chart.tsx");
  const { SeaChartHud } = await import("../src/presentation/contrib/sea-chart/SeaChartHud.tsx");

  const desktopViewports = [
    { label: "1280×720 standard desktop", width: 1280, height: 720, maxTouchPoints: 0 },
    { label: "900×600 narrow desktop (<960px)", width: 900, height: 600, maxTouchPoints: 0 },
    { label: "800×600 compact desktop + touch-capable screen", width: 800, height: 600, maxTouchPoints: 10 },
  ];

  for (const vp of desktopViewports) {
    const mm = installEnv({
      width: vp.width,
      height: vp.height,
      fine: true,
      hover: true,
      coarse: vp.maxTouchPoints > 0,
      maxTouchPoints: vp.maxTouchPoints,
    });
    assert.equal(
      resolvePrimaryModality(mm),
      "keys",
      `${vp.label}: pointer:fine + hover:hover must always resolve to desktop "keys", never misclassifying narrow width or maxTouchPoints`,
    );

    const scenarios: Array<{
      name: string;
      panel: "title" | "playing" | "pause" | "guide" | "diary";
      machine: PresentationMachine | null;
      extra?: ReturnType<typeof createElement>;
    }> = [
      {
        name: "opening-cover",
        panel: "title",
        machine: makeMachine({ modality: "keys" }),
      },
      {
        name: "land-exploration",
        panel: "playing",
        machine: makeMachine({
          modality: "keys",
          journey: { island: "morning-moss", region: "land", travel: "foot", encounter: undefined },
        }),
      },
      {
        name: "boss-combat-arena",
        panel: "playing",
        machine: makeMachine({
          modality: "keys",
          journey: { island: "moon-shell", region: "arena", travel: "foot", encounter: "boss" },
          state: {
            mode: "arena",
            boss: { id: "crab-king", name: "月贝巨蟹", hp: 180, maxHp: 220, x: 0, z: 4, phase: "idle" } as any,
            adds: [{ id: "add-1", hp: 30, maxHp: 30, x: 2, z: 3 } as any],
          },
        }),
      },
      {
        name: "sea-sailing",
        panel: "playing",
        machine: makeMachine({
          modality: "keys",
          journey: { island: "morning-moss", region: "sea", travel: "boat", encounter: undefined },
          state: { context: { id: "dock-land", label: "靠岸", detail: "停泊至月贝岛码头" } as any },
        }),
      },
      {
        name: "sky-gliding",
        panel: "playing",
        machine: makeMachine({
          modality: "keys",
          journey: { island: "wind-lantern", region: "sea", travel: "glide", encounter: undefined },
          state: { context: null },
        }),
      },
      {
        name: "npc-dialogue",
        panel: "playing",
        machine: makeMachine({
          modality: "keys",
          journey: { island: "red-maple", region: "land", travel: "foot" },
          state: {
            dialogue: {
              id: 7,
              speaker: "fox",
              title: "赤枫狐匠",
              pages: ["第一页问候，试试按 E 翻页。", "第二页叮嘱，祝顺风航行。"],
              page: 0,
              startedTick: 10,
            } as any,
          },
        }),
      },
      {
        name: "pause-and-guide",
        panel: "pause",
        machine: makeMachine({
          modality: "keys",
          state: { paused: true },
        }),
      },
      {
        name: "backpack-and-workshop",
        panel: "pause",
        machine: makeMachine({ modality: "keys", state: { paused: true } }),
        extra: createElement(PackInventory, {
          heading: "行囊与配装",
          j: freshJourney(),
          tea: 2,
          canDrink: true,
          drink() {},
          workbench: true,
          close() {},
          call: () => true,
          playMenu() {},
          previewHat() {},
          input: "keys",
          state: makeMachine().game.state,
        }),
      },
      {
        name: "sea-chart",
        panel: "pause",
        machine: makeMachine({ modality: "keys", state: { paused: true } }),
        extra: createElement(
          "div",
          null,
          createElement(Chart, { journey: freshJourney(), pilot: null, marked: "moon-shell", at: { x: 0, z: 0 } }),
          createElement(SeaChartHud, { journey: freshJourney(), at: { x: 0, z: 0 }, modality: "keys", expanded: true }),
        ),
      },
    ];

    for (const sc of scenarios) {
      hud.setState({ panel: sc.panel, input: "keys", loading: false, error: "" });
      const html = renderToStaticMarkup(
        createElement(
          "div",
          null,
          createElement(PaperPresentation, {
            machine: sc.machine,
            view: createElement("canvas", { "data-test-canvas": sc.name }),
          }),
          sc.extra ?? null,
        ),
      );
      const leaked = countTouchKnobLeakage(html);
      assert.equal(
        leaked,
        0,
        `${vp.label} / ${sc.name}: expected strictly 0 virtual touch knobs/joysticks, got ${leaked}`,
      );
      assert.match(html, /data-input="keys"/, `${vp.label} / ${sc.name}: root stage must report data-input="keys"`);
      assert.match(html, /\bpf-fine\b/, `${vp.label} / ${sc.name}: root stage must carry .pf-fine`);
    }

    const slots = new PointerSlots(makePort("keys"));
    assert.equal(
      renderToStaticMarkup(createElement(Stick, { slots, mode: "foot", unlock() {}, input: "keys" })),
      "",
      `${vp.label}: Stick must render 0 DOM nodes when input="keys"`,
    );
    assert.equal(
      renderToStaticMarkup(createElement(PaperStick, { slots, travelMode: "foot", input: "keys" })),
      "",
      `${vp.label}: PaperStick must render 0 DOM nodes when input="keys"`,
    );
  }

  const thumbCss = readRepo("src/presentation/thumb-deck.css");
  for (const line of thumbCss.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith(".pf-stage")) {
      assert.match(
        trimmed,
        /data-input="touch"|\.q-touch|\.pf-touch/,
        `thumb-deck.css selector must be scoped strictly to touch modality, got: ${trimmed}`,
      );
    }
  }
});

test("Positive 2: 100% bindings.ts keycap text alignment across HUD slots, top bar, 3D world prompts, NPC dialogue, and skill lessons + WCAG AAA contrast >= 7:1", async () => {
  const { PaperPresentation } = await import("../src/presentation/PaperPresentation.tsx");
  const { EmberLesson } = await import("../src/presentation/EmberLesson.tsx");
  const { GlideLesson } = await import("../src/presentation/GlideLesson.tsx");
  const { PurpleHeavyLesson } = await import("../src/presentation/PurpleHeavyLesson.tsx");
  const { FourActionSlots } = await import("../src/presentation/contrib/four-action-slots/FourActionSlots.tsx");
  const { WorldPrompt } = await import("../src/presentation/contrib/world-prompt/WorldPrompt.tsx");
  const { InputGlyphs } = await import("../src/presentation/contrib/input-glyphs/InputGlyphs.tsx");
  const { TeaCrystalHud } = await import("../src/presentation/contrib/tea-crystal/TeaCrystalHud.tsx");
  const { PauseModeBlessing } = await import(
    "../src/presentation/contrib/pause-mode-blessing/PauseModeBlessing.tsx"
  );
  const { SeaChartHud } = await import("../src/presentation/contrib/sea-chart/SeaChartHud.tsx");

  installEnv({ width: 1280, height: 720, fine: true, hover: true, coarse: false });

  const allPhysicalCodes = new Set<string>();
  for (const [id, codes] of [
    ...Object.entries(PAPER_BINDINGS),
    ...Object.entries(SHELL_BINDINGS),
  ]) {
    for (const c of codes) {
      assert.ok(!allPhysicalCodes.has(c), `Duplicate physical key code ${c} on ${id}`);
      allPhysicalCodes.add(c);
      if (id in PAPER_BINDINGS) assert.equal(bindOf(c), id);
      else assert.equal(shellBindOf(c), id);
    }
  }

  const expectedCaps: Record<KeycapBindName, string> = {
    up: "W / ↑",
    left: "A / ←",
    down: "S / ↓",
    right: "D / →",
    run: "Shift",
    attack: "J",
    dodge: "K / 空格",
    guard: "L",
    interact: "E",
    tea: "H",
    pause: "Esc",
    pack: "B / I",
    chart: "M",
  };
  for (const [k, expected] of Object.entries(expectedCaps) as Array<[KeycapBindName, string]>) {
    assert.equal(keycap(k), expected, `bindings.ts keycap("${k}") mismatch`);
    assert.ok(!/^\[.*\]$/.test(keycap(k)), `keycap("${k}") must not contain raw brackets`);
    assert.notEqual(keycap(k), keycap(k).toLowerCase(), `keycap("${k}") must use canonical uppercase/standard casing`);
  }
  assert.equal(moveCaps(), "WASD / ↑←↓→");

  const machine = makeMachine({
    modality: "keys",
    journey: { island: "morning-moss", region: "land", travel: "foot" },
    state: {
      context: { id: "lantern-post", label: "点灯", detail: "点亮引路纸灯" } as any,
    },
  });
  hud.setState({ panel: "playing", input: "keys", loading: false, error: "" });
  const fieldHtml = renderToStaticMarkup(
    createElement(PaperPresentation, {
      machine,
      view: createElement("div"),
    }),
  );
  const fieldKbds = extractKbdTexts(fieldHtml);

  for (const slot of FACE_SLOTS) {
    assert.ok(
      fieldKbds.includes(keycap(slot)),
      `Desktop HUD bottom action slot "${slot}" missing canonical keycap "${keycap(slot)}" in [${fieldKbds.join(", ")}]`,
    );
  }
  assert.ok(fieldKbds.includes(moveCaps()), "Desktop walk strip must show canonical moveCaps()");
  assert.ok(fieldKbds.includes(keycap("run")), "Desktop walk strip must show Shift run keycap");
  assert.ok(fieldKbds.includes(keycap("tea")), "Desktop HUD tea button must show H keycap from bindings.ts");
  assert.ok(fieldKbds.includes(keycap("pack")), "Desktop top bar pack button must show B / I keycap from bindings.ts");
  assert.ok(fieldKbds.includes(keycap("chart")), "Desktop mini sea chart must show M keycap from bindings.ts");
  assert.ok(fieldKbds.includes(keycap("pause")), "Desktop top bar pause button must show Esc keycap from bindings.ts");

  assert.match(fieldHtml, /class="pf-near"[\s\S]*?<kbd class="keycap">E<\/kbd>/);
  assert.match(fieldHtml, /class="ri-npc-ready"[\s\S]*?<kbd class="keycap"[^>]*>E<\/kbd>/);
  assert.match(fieldHtml, /class="ri-npc-turn"[\s\S]*?<kbd class="keycap ri-npc-turn-key"[^>]*>E<\/kbd>/);
  assert.equal(shortcut("pack"), "B I");
  assert.equal(shortcut("chart"), "M");
  assert.match(fieldHtml, /aria-keyshortcuts="B I"/);
  assert.match(fieldHtml, /aria-keyshortcuts="M"/);

  for (const capText of fieldKbds) {
    assert.notEqual(capText, "e", "Found lowercase 'e' keycap");
    assert.doesNotMatch(capText, /^\[.*\]$/, `Found bracketed raw key text: ${capText}`);
  }

  const slots = new PointerSlots(makePort("keys"));
  const emberHtml = renderToStaticMarkup(
    createElement(EmberLesson, {
      input: "keys",
      attack: { id: "attack", label: "挥击", description: "挥击", active: true },
      close() {},
    }),
  );
  assert.deepEqual(extractKbdTexts(emberHtml), [keycap("attack")]);
  assert.match(emberHtml, /<kbd class="keycap">J<\/kbd>/);

  const glideHtml = renderToStaticMarkup(
    createElement(GlideLesson, { input: "keys", journey: freshJourney(), close() {} }),
  );
  assert.deepEqual(extractKbdTexts(glideHtml), [keycap("dodge"), keycap("dodge")]);
  assert.match(glideHtml, /<kbd class="keycap">K \/ 空格<\/kbd>/);

  const purpleHtml = renderToStaticMarkup(
    createElement(PurpleHeavyLesson, { state: machine.game.state, input: "keys", initialReceipt: 1 }),
  );
  assert.deepEqual(extractKbdTexts(purpleHtml), [keycap("attack")]);
  assert.match(purpleHtml, /<kbd class="keycap">J<\/kbd>/);

  const fourSlotsHtml = renderToStaticMarkup(createElement(FourActionSlots, { slots, input: "keys" }));
  assert.deepEqual(
    extractKbdTexts(fourSlotsHtml),
    FACE_SLOTS.map((s) => keycap(s)),
  );

  const worldPromptHtml = renderToStaticMarkup(
    createElement(WorldPrompt, { id: "bell", verb: "敲钟", input: "keys" }),
  );
  assert.deepEqual(extractKbdTexts(worldPromptHtml), [keycap("interact")]);

  const glyphsHtml = renderToStaticMarkup(createElement(InputGlyphs, { modality: "keys", compact: false }));
  assert.deepEqual(extractKbdTexts(glyphsHtml), [
    moveCaps(),
    keycap("run"),
    keycap("attack"),
    keycap("dodge"),
    keycap("guard"),
    keycap("interact"),
    keycap("tea"),
    keycap("pack"),
    keycap("chart"),
    keycap("pause"),
  ]);

  const teaHudHtml = renderToStaticMarkup(
    createElement(TeaCrystalHud, { tea: 2, crystals: 15, modality: "keys" }),
  );
  assert.deepEqual(extractKbdTexts(teaHudHtml), [keycap("tea")]);

  const pauseBlessingHtml = renderToStaticMarkup(
    createElement(PauseModeBlessing, { machine, journey: freshJourney(), modality: "keys" }),
  );
  assert.deepEqual(extractKbdTexts(pauseBlessingHtml), [keycap("pause")]);

  const seaChartHudHtml = renderToStaticMarkup(
    createElement(SeaChartHud, { journey: freshJourney(), at: { x: 0, z: 0 }, modality: "keys" }),
  );
  assert.deepEqual(extractKbdTexts(seaChartHudHtml), [keycap("chart")]);

  const baseCss = readRepo("src/base.css");
  const readToken = (name: string) => {
    const m = baseCss.match(new RegExp(`${name}\\s*:\\s*(#[0-9a-fA-F]{6})`));
    assert.ok(m, `Missing ${name} in src/base.css :root`);
    return m[1];
  };
  const keycapPairs: Array<[string, string, string]> = [
    ["normal (--keycap-ink on --keycap-bg)", readToken("--keycap-ink"), readToken("--keycap-bg")],
    ["hover (--keycap-ink on --keycap-bg-hover)", readToken("--keycap-ink"), readToken("--keycap-bg-hover")],
    ["pressed (--keycap-ink-pressed on --keycap-bg-pressed)", readToken("--keycap-ink-pressed"), readToken("--keycap-bg-pressed")],
    ["disabled (--keycap-ink-disabled on --keycap-bg-disabled)", readToken("--keycap-ink-disabled"), readToken("--keycap-bg-disabled")],
  ];
  for (const [stateName, fg, bg] of keycapPairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 7.0,
      `Keycap ${stateName} (${fg} on ${bg}) contrast ${ratio.toFixed(2)}:1 is below required 7.0:1`,
    );
  }

  for (const relCss of [
    "src/presentation/desktop-key-deck.css",
    "src/presentation/island-paper-ui.css",
    "src/presentation/npc-bubble.css",
    "src/presentation/ember-lesson.css",
    "src/presentation/contrib/four-action-slots/four-action-slots.css",
    "src/presentation/contrib/world-prompt/world-prompt.css",
    "src/presentation/contrib/input-glyphs/input-glyphs.css",
    "src/presentation/contrib/tea-crystal/tea-crystal.css",
    "src/presentation/contrib/pause-mode-blessing/pause-mode-blessing.css",
    "src/presentation/contrib/sea-chart/sea-chart.css",
  ]) {
    const css = readRepo(relCss);
    assert.match(css, /var\(--keycap-bg/, `${relCss} must use unified var(--keycap-bg)`);
    assert.match(css, /var\(--keycap-ink/, `${relCss} must use unified var(--keycap-ink)`);
  }
});

test("Negative guards: real mobile coarse pointer activates touch HUD without regression, while hybrid touchscreen desktop immediately returns to 0-knob desktop keycap view on keyboard or mouse click", async () => {
  const { PaperPresentation } = await import("../src/presentation/PaperPresentation.tsx");

  const mobileMm = installEnv({
    width: 844,
    height: 390,
    fine: false,
    hover: false,
    coarse: true,
    maxTouchPoints: 5,
  });
  assert.equal(resolvePrimaryModality(mobileMm), "touch");

  const mobileMachine = makeMachine({
    modality: "touch",
    journey: { island: "morning-moss", region: "land", travel: "foot" },
  });
  hud.setState({ panel: "playing", input: "touch", loading: false, error: "" });
  const touchHtml = renderToStaticMarkup(
    createElement(PaperPresentation, {
      machine: mobileMachine,
      view: createElement("div"),
    }),
  );

  assert.match(touchHtml, /data-input="touch"/, "Mobile coarse mode must activate data-input='touch'");
  assert.match(touchHtml, /\bpf-touch\b/, "Mobile coarse mode must mount .pf-touch");
  assert.match(touchHtml, /\bq-touch\b/, "Mobile coarse mode must mount .q-touch radial deck");
  assert.match(touchHtml, /\bpf-thumb-reach\b/, "Mobile coarse mode must mount virtual joystick reach zone");
  assert.match(touchHtml, /\bpf-stick\b/, "Mobile coarse mode must mount virtual joystick .pf-stick");
  const touchCrestCount = (touchHtml.match(/class="pf-touch-crest"/g) ?? []).length;
  assert.ok(
    touchCrestCount >= 4,
    `Mobile coarse mode must render >= 4 TouchCrest action knobs, got ${touchCrestCount}`,
  );
  assert.match(touchHtml, /\bpf-charge-ring\b/, "Mobile coarse mode must render attack charge ring");

  const hybridMm = installEnv({
    width: 1280,
    height: 720,
    fine: true,
    hover: true,
    coarse: true,
    maxTouchPoints: 10,
  });
  const primary = resolvePrimaryModality(hybridMm);
  assert.equal(primary, "keys", "Touchscreen laptop with fine pointer + hover must start in pure desktop 'keys'");

  const listeners = new Map<string, Set<(ev: any) => void>>();
  const bus = {
    addEventListener(type: string, fn: (ev: any) => void) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type: string, fn: (ev: any) => void) {
      listeners.get(type)?.delete(fn);
    },
    emit(type: string, ev: any) {
      for (const fn of listeners.get(type) ?? []) fn(ev);
    },
  };

  let sampledModality: Modality = "keys";
  let physicalOverride: Modality | null = null;
  let touchCancelledCount = 0;
  let desktopResetCount = 0;

  const port = {
    get modality() {
      return sampledModality;
    },
    set modality(v: Modality) {
      sampledModality = v;
    },
    setStick() {},
    press(_action: any, source: Modality = "keys") {
      sampledModality = source;
    },
    release() {},
    clear() {},
    resetToDesktop() {
      desktopResetCount += 1;
      if (sampledModality === "touch") sampledModality = "keys";
    },
  } as unknown as InputPort & { resetToDesktop(): void };
  const slots = new PointerSlots(port);

  const detach = attachHybridModalityListeners(bus, {
    onDesktop() {
      slots.clear();
      touchCancelledCount += 1;
      port.resetToDesktop();
      physicalOverride = "keys";
    },
    onTouch() {
      physicalOverride = "touch";
      sampledModality = "touch";
    },
  });

  assert.equal(resolveDesiredModality(primary, port.modality, physicalOverride), "keys");

  slots.startButton(41, "attack", "touch");
  bus.emit("pointerdown", { pointerType: "touch" });
  assert.equal(resolveDesiredModality(primary, port.modality, physicalOverride), "touch");

  bus.emit("keydown", { code: "KeyB", metaKey: false, ctrlKey: false, altKey: false });
  const afterKeyModality = resolveDesiredModality(primary, port.modality, physicalOverride);
  assert.equal(afterKeyModality, "keys", "Keyboard press must immediately restore hybrid device to 'keys'");
  assert.ok(touchCancelledCount >= 1 && desktopResetCount >= 1, "Lingering touch contacts must be cancelled on desktop key press");

  const hybridAfterKeyMachine = makeMachine({ modality: afterKeyModality });
  hud.setState({ panel: "playing", input: afterKeyModality });
  const afterKeyHtml = renderToStaticMarkup(
    createElement(PaperPresentation, { machine: hybridAfterKeyMachine, view: createElement("div") }),
  );
  assert.equal(countTouchKnobLeakage(afterKeyHtml), 0, "0 lingering touch knobs allowed after keyboard press on hybrid laptop");

  bus.emit("touchstart", {});
  assert.equal(resolveDesiredModality(primary, port.modality, physicalOverride), "touch");

  bus.emit("pointerdown", { pointerType: "mouse" });
  const afterMouseModality = resolveDesiredModality(primary, port.modality, physicalOverride);
  assert.equal(afterMouseModality, "keys", "Fine mouse click must immediately restore hybrid device to 'keys'");

  const hybridAfterMouseMachine = makeMachine({ modality: afterMouseModality });
  hud.setState({ panel: "playing", input: afterMouseModality });
  const afterMouseHtml = renderToStaticMarkup(
    createElement(PaperPresentation, { machine: hybridAfterMouseMachine, view: createElement("div") }),
  );
  assert.equal(countTouchKnobLeakage(afterMouseHtml), 0, "0 lingering touch knobs allowed after fine mouse click on hybrid laptop");

  detach();
});
