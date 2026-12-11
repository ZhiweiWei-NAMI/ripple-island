import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CampaignGame } from "../src/game/campaign.ts";
import {
  freshJourney,
  ITEMS,
  NAMES,
  OUTER,
  SKILLS,
  type Journey,
} from "../src/game/campaign-types.ts";
import { WORLD } from "../src/game/contract.ts";
import { Controls } from "../src/game/input.ts";
import { keeperSpeech } from "../src/game/npc-dialogue.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { grantSeal } from "../src/game/progression.ts";
import { ARCHIPELAGO } from "../src/islands/world.ts";
import { PointerSlots } from "../src/presentation/pointers.ts";
import { objective, WalkNotes } from "../src/presentation/quest.ts";
import { button, goSite, input as stepInput, route } from "./route-tools.ts";

// Compile real .tsx/.ts presentation modules with Vite's bundled esbuild, stubbing CSS & inline binary assets.
const requireFromVite = createRequire(import.meta.resolve("vite"));
const { transformSync } = requireFromVite("esbuild");
const srcRoot = new URL("../src/", import.meta.url).href;

const hook = registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.startsWith(srcRoot)) {
      const [cleanSpec, query] = spec.split("?");
      if (cleanSpec.endsWith(".css")) {
        return { url: new URL(cleanSpec, ctx.parentURL).href, shortCircuit: true };
      }
      if (query === "raw") {
        return { url: new URL(cleanSpec, ctx.parentURL).href + "?raw", shortCircuit: true };
      }
      if (query === "inline" || cleanSpec.endsWith(".webp") || cleanSpec.endsWith(".svg")) {
        return { url: new URL(cleanSpec, ctx.parentURL).href + "?asset", shortCircuit: true };
      }
      if (cleanSpec.startsWith(".") && !/\.[a-z0-9]+$/i.test(cleanSpec)) {
        for (const ext of [".ts", ".tsx", "/index.ts", "/index.tsx"]) {
          const candidate = new URL(cleanSpec + ext, ctx.parentURL);
          if (existsSync(candidate)) return next(candidate.href, ctx);
        }
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith(srcRoot) && url.endsWith(".css")) {
      return { format: "module", shortCircuit: true, source: "export {};" };
    }
    if (url.endsWith("?raw")) {
      const rawText = readFileSync(new URL(url.slice(0, -4)), "utf8");
      return {
        format: "module",
        shortCircuit: true,
        source: `export default ${JSON.stringify(rawText)};`,
      };
    }
    if (url.endsWith("?asset")) {
      return {
        format: "module",
        shortCircuit: true,
        source: 'export default "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";',
      };
    }
    if (url.startsWith(srcRoot) && url.endsWith(".tsx")) {
      let code = readFileSync(new URL(url), "utf8");
      if (code.includes("import.meta.glob")) {
        const dirUrl = new URL("../content/shared/item-symbols/", url);
        const mapObj: Record<string, string> = {};
        if (existsSync(dirUrl)) {
          for (const f of readdirSync(dirUrl)) {
            if (f.endsWith(".svg")) {
              mapObj[`../content/shared/item-symbols/${f}`] = readFileSync(new URL(f, dirUrl), "utf8");
            }
          }
        }
        code = code.replace(
          /import\.meta\.glob(?:<[^>]+>)?\([^)]+\)/g,
          JSON.stringify(mapObj),
        );
      }
      const compiled = transformSync(code, {
        loader: "tsx",
        jsx: "automatic",
        format: "esm",
      }).code;
      return { format: "module", shortCircuit: true, source: compiled };
    }
    return next(url, ctx);
  },
});

const [
  { hud },
  { PaperPresentation },
  { OpeningCover },
  { EmberLesson },
  { GlideLesson },
  { PurpleHeavyLesson },
  { NearAction, ActionRail, Stick },
  { NpcBubble },
  { formatFieldNoteText },
  { PackInventory },
  { GearWorkshop },
  { Chart, VoyageScroll },
  { VoyagePostcard },
  { cliffLaunchText, fieldFaceLabel, learnedAction },
  { FourActionSlots },
  { WorldPrompt, resolveWorldPromptVerb },
  { InputGlyphs },
  { PauseModeBlessing },
  { TeaCrystalHud },
  { SeaChartHud },
  { SaveTransferModal },
] = await Promise.all([
  import("../src/game/ui-store.ts"),
  import("../src/presentation/PaperPresentation.tsx"),
  import("../src/presentation/OpeningCover.tsx"),
  import("../src/presentation/EmberLesson.tsx"),
  import("../src/presentation/GlideLesson.tsx"),
  import("../src/presentation/PurpleHeavyLesson.tsx"),
  import("../src/presentation/controls.tsx"),
  import("../src/presentation/NpcBubble.tsx"),
  import("../src/presentation/FieldNote.tsx"),
  import("../src/presentation/PackInventory.tsx"),
  import("../src/presentation/GearWorkshop.tsx"),
  import("../src/presentation/Chart.tsx"),
  import("../src/presentation/VoyagePostcard.tsx"),
  import("../src/presentation/learned-action.ts"),
  import("../src/presentation/contrib/four-action-slots/FourActionSlots.tsx"),
  import("../src/presentation/contrib/world-prompt/WorldPrompt.tsx"),
  import("../src/presentation/contrib/input-glyphs/InputGlyphs.tsx"),
  import("../src/presentation/contrib/pause-mode-blessing/PauseModeBlessing.tsx"),
  import("../src/presentation/contrib/tea-crystal/TeaCrystalHud.tsx"),
  import("../src/presentation/contrib/sea-chart/SeaChartHud.tsx"),
  import("../src/presentation/contrib/save-transfer/SaveTransferModal.tsx"),
]).finally(() => hook.deregister());

await readyPhysics();
// Ensure Zustand useStore() reads current state during renderToStaticMarkup (which invokes getInitialState).
hud.getInitialState = hud.getState;

const FORBIDDEN_KEY_WORDS = /\b(?:WASD|Shift|Space|Esc|Escape)\b/i;
const FORBIDDEN_PRESS_LETTER = /(?:按|长按|轻按|短按|点按|按住)\s*[JKLEBMIRQH]\b/i;
const FORBIDDEN_STANDALONE_KEYCAP = /(?<![A-Za-z])[JKLEBMIRQH](?![A-Za-z])/;

function decodeEntities(html: string): string {
  return html
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function extractVisibleText(html: string): string {
  const withoutTags = html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(withoutTags).replace(/\s+/g, " ").trim();
}

function extractInteractiveAttributes(html: string): string[] {
  const attrs: string[] = [];
  const attrRe = /\b(title|aria-label|aria-description|aria-valuetext)="([^"]*)"/gi;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(html)) !== null) {
    attrs.push(`${m[1]}=${decodeEntities(m[2])}`);
  }
  return attrs;
}

function assertZeroKeyboardGlyphsInHtml(html: string, contextLabel: string): void {
  const kbdMatches = html.match(/<kbd\b/gi) ?? [];
  assert.equal(
    kbdMatches.length,
    0,
    `[${contextLabel}] expected 0 <kbd> elements in touch mode, found ${kbdMatches.length}: ${html.slice(0, 320)}`,
  );
  assert.doesNotMatch(
    html,
    /\baria-keyshortcuts=/i,
    `[${contextLabel}] expected 0 aria-keyshortcuts attributes in touch mode`,
  );

  const visibleText = extractVisibleText(html);
  assertZeroKeyboardGlyphsInText(visibleText, `${contextLabel} (visible text)`);

  for (const attr of extractInteractiveAttributes(html)) {
    const val = attr.slice(attr.indexOf("=") + 1);
    assertZeroKeyboardGlyphsInText(val, `${contextLabel} (${attr})`);
  }
}

function assertZeroKeyboardGlyphsInText(text: string, contextLabel: string): void {
  assert.doesNotMatch(
    text,
    FORBIDDEN_KEY_WORDS,
    `[${contextLabel}] forbidden keyboard word in "${text}"`,
  );
  assert.doesNotMatch(
    text,
    FORBIDDEN_PRESS_LETTER,
    `[${contextLabel}] forbidden key press prompt in "${text}"`,
  );
  assert.doesNotMatch(
    text,
    FORBIDDEN_STANDALONE_KEYCAP,
    `[${contextLabel}] forbidden standalone keyboard letter in "${text}"`,
  );
}

function withSimulatedDevice<T>(
  opts: { width: number; height: number; touch: boolean },
  fn: () => T,
): T {
  const prevWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const prevMatchMedia = Object.getOwnPropertyDescriptor(globalThis, "matchMedia");
  const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");

  const matchMedia = (query: string) => {
    const matches = opts.touch
      ? query.includes("pointer: coarse") || query.includes("any-pointer: coarse")
      : query.includes("pointer: fine") || query.includes("any-pointer: fine");
    return {
      matches,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    };
  };

  const fakeWindow = Object.assign(new EventTarget(), {
    innerWidth: opts.width,
    innerHeight: opts.height,
    devicePixelRatio: 2,
    matchMedia,
    performance: globalThis.performance,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis),
  });

  Object.defineProperty(globalThis, "window", { value: fakeWindow, configurable: true });
  Object.defineProperty(globalThis, "matchMedia", { value: matchMedia, configurable: true });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      maxTouchPoints: opts.touch ? 5 : 0,
      getGamepads: () => [],
    },
    configurable: true,
  });

  try {
    return fn();
  } finally {
    if (prevWindow) Object.defineProperty(globalThis, "window", prevWindow);
    else Reflect.deleteProperty(globalThis, "window");
    if (prevMatchMedia) Object.defineProperty(globalThis, "matchMedia", prevMatchMedia);
    else Reflect.deleteProperty(globalThis, "matchMedia");
    if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
    else Reflect.deleteProperty(globalThis, "navigator");
  }
}

function makeMachine(game: CampaignGame, modality: "touch" | "keys") {
  const keys = new Controls(
    () => true,
    () => {},
    () => {},
  );
  keys.modality = modality;
  return {
    game,
    keys,
    audio: {
      unlock() {},
      setMuted() {},
      playUiSfx: () => false,
      playUiDeny() {},
      playPackMenu() {},
      playQuestPing() {},
      playQuestDone() {},
      playVoyagePaper() {},
      playNpcInk() {},
    },
    start() {
      game.start();
    },
    pause() {
      game.pause(true);
    },
    store: async () => {},
    restore: async () => {},
    dispose() {
      keys.dispose();
    },
  };
}

test("positive: mobile touch viewports (844x390, 667x375, 568x320) emit 0 <kbd> and 0 keyboard letters across all UI states", () => {
  const mobileViewports: ReadonlyArray<readonly [number, number]> = [
    [844, 390],
    [667, 375],
    [568, 320],
  ];

  for (const [width, height] of mobileViewports) {
    const vpTag = `${width}x${height}`;
    withSimulatedDevice({ width, height, touch: true }, () => {
      const game = new CampaignGame("low");
      const machine = makeMachine(game, "touch");
      const slots = new PointerSlots(machine.keys);
      try {
        // 1. Opening cover (fresh + resumed) & Guide modal (0 skills and 5 skills)
        hud.setState({ panel: "title", input: "touch", loading: false, resumed: false, feedback: "" });
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
          `${vpTag} OpeningCover fresh`,
        );

        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(OpeningCover, {
              ready: true,
              label: "继续游记",
              stopover: { island: "晨苔岛", room: "码头营地", seals: 3, total: 5 },
              depart() {},
              guide() {},
            }),
          ),
          `${vpTag} OpeningCover stopover`,
        );

        hud.setState({ panel: "guide", input: "touch" });
        const freshGuideHtml = renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null }));
        assert.match(freshGuideHtml, /data-panel="guide"/);
        assert.match(freshGuideHtml, /data-input="touch"/);
        assert.match(freshGuideHtml, /左侧摇杆/);
        assertZeroKeyboardGlyphsInHtml(freshGuideHtml, `${vpTag} Guide modal (fresh)`);

        // 2. Start new game: spawn onboarding, HUD, Stick, ActionRail, TaskCard, Tea, Pack, Pause, Mini Chart
        game.start();
        hud.setState({ panel: "playing", input: "touch" });
        const spawnPlayHtml = renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null }));
        assert.match(spawnPlayHtml, /data-panel="playing"/);
        assert.match(spawnPlayHtml, /data-input="touch"/);
        assert.match(spawnPlayHtml, /q-touch/);
        assertZeroKeyboardGlyphsInHtml(spawnPlayHtml, `${vpTag} Playing HUD at spawn`);

        const notes = new WalkNotes();
        notes.observe(game.state);
        const spawnGoal = objective(game.state, "touch", notes)!;
        assertZeroKeyboardGlyphsInText(
          `${spawnGoal.title} ${spawnGoal.instruction}`,
          `${vpTag} Spawn quest objective`,
        );

        // 3. World overhead prompts (NearAction & WorldPrompt) across NPC, resource, pier, chest, bench, 3 chimes, lighthouse, cliff launch
        const worldSites: ReadonlyArray<readonly [string, string, string?]> = [
          ["trade", "与阿壳的交换摊交谈", "按 E 交互"],
          ["resource", "采集晨苔露珠", "按 E 采集"],
          ["dock", "扬帆出港", "按 E 登船"],
          ["dock-in:moon-shell", "靠岸下船", "按 E 靠岸"],
          ["chest", "开启纸匣", "按 E 开启"],
          ["rest", "歇脚补茶", "按 E 歇脚"],
          ["puzzle-1", "敲大钟 · 低音", "按 E 敲钟"],
          ["puzzle-2", "敲中钟 · 中音", "按 E 敲钟"],
          ["puzzle-3", "敲小钟 · 高音", "按 E 敲钟"],
          ["lighthouse", "点亮灯塔", "按 E 点亮"],
        ];
        for (const [id, label, legacyVerb] of worldSites) {
          assertZeroKeyboardGlyphsInHtml(
            renderToStaticMarkup(
              createElement(NearAction, { id, label, input: "touch", launch: false }),
            ),
            `${vpTag} NearAction(${id})`,
          );
          assertZeroKeyboardGlyphsInHtml(
            renderToStaticMarkup(
              createElement(WorldPrompt, {
                id,
                verb: label,
                detail: NAMES["morning-moss"],
                input: "touch",
              }),
            ),
            `${vpTag} WorldPrompt(${id})`,
          );
          if (legacyVerb) {
            const cleaned = resolveWorldPromptVerb(id, legacyVerb, "touch");
            assertZeroKeyboardGlyphsInText(cleaned, `${vpTag} WorldPrompt legacy verb(${id})`);
          }
        }
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(NearAction, {
              id: "updraft",
              label: "借风起飞",
              input: "touch",
              launch: true,
            }),
          ),
          `${vpTag} NearAction cliff launch`,
        );

        // 4. NPC dialogue bubble (approach阿壳, trigger real keeper speech & render NpcBubble)
        goSite(game, "trade");
        button(game, "interact");
        assert.ok(keeperSpeech(game.state), "expected active NPC dialogue with Ake");
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(NpcBubble, {
              s: game.state,
              input: "touch",
              interact() {},
            }),
          ),
          `${vpTag} NpcBubble active dialogue`,
        );

        // 5. All 5 skill lessons & learnedAction descriptions (wind / tide / break / ember / glide)
        const fullJourney: Journey = freshJourney();
        for (const isl of OUTER) { fullJourney.clears.push(isl); grantSeal(fullJourney, isl); }
        assert.deepEqual(fullJourney.skills, [...SKILLS]);

        for (const sk of SKILLS) {
          const desc = learnedAction(sk, "touch", fullJourney);
          assertZeroKeyboardGlyphsInText(desc, `${vpTag} learnedAction(${sk})`);
        }
        assertZeroKeyboardGlyphsInText(
          cliffLaunchText("touch"),
          `${vpTag} cliffLaunchText(touch)`,
        );

        // EmberLesson (4th skill card)
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(EmberLesson, {
              input: "touch",
              attack: {
                id: "attack",
                label: fieldFaceLabel("attack", fullJourney.skills),
                description: "轻按挥击，长按蓄力后松开重击",
                active: true,
              },
              close() {},
            }),
          ),
          `${vpTag} EmberLesson`,
        );

        // GlideLesson (5th skill card)
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(GlideLesson, {
              input: "touch",
              journey: fullJourney,
              close() {},
            }),
          ),
          `${vpTag} GlideLesson`,
        );

        // PurpleHeavyLesson (3rd skill card — verify via real earned fixture before Purple Bell altar claim)
        const purpleBefore = JSON.parse(
          readFileSync(new URL("./fixtures/purple-heavy-before-award.json", import.meta.url), "utf8"),
        );
        const purpleGame = new CampaignGame("low");
        try {
          assert.ok(purpleGame.load(purpleBefore));
          purpleGame.start();
          button(purpleGame, "interact");
          route(purpleGame, WORLD.arena.reward, 0.39);
          button(purpleGame, "interact");
          for (let k = 0; k < 4; k++) purpleGame.step(stepInput());
          // Verify Guide with all 5 skills in PaperPresentation on touch
          game.journey.keys.splice(0, game.journey.keys.length, ...OUTER);
          game.journey.skills.splice(0, game.journey.skills.length, ...SKILLS);
          hud.setState({ panel: "guide", input: "touch" });
          assertZeroKeyboardGlyphsInHtml(
            renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
            `${vpTag} Guide with all 5 skills`,
          );
          // Render active PurpleHeavyLesson dialog sheet in touch mode
          const phlTouchHtml = renderToStaticMarkup(
            createElement(PurpleHeavyLesson, {
              state: purpleGame.state,
              input: "touch",
              initialReceipt: 1,
            }),
          );
          assert.match(phlTouchHtml, /破壳重击/);
          assert.match(phlTouchHtml, /右侧「攻 \/ 蓄」/);
          assertZeroKeyboardGlyphsInHtml(phlTouchHtml, `${vpTag} PurpleHeavyLesson open sheet`);
        } finally {
          purpleGame.dispose();
        }

        // 6. Sailing mode & Gliding mode HUD + objectives
        game.journey.region = "sea";
        game.journey.travel = "boat";
        hud.setState({ panel: "playing", input: "touch" });
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
          `${vpTag} Sailing mode HUD`,
        );
        const sailGoal = objective(game.state, "touch", notes)!;
        assertZeroKeyboardGlyphsInText(
          `${sailGoal.title} ${sailGoal.instruction}`,
          `${vpTag} Sailing objective`,
        );

        game.journey.travel = "glide";
        game.journey.gliding = true;
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
          `${vpTag} Gliding mode HUD`,
        );
        const glideGoal = objective(game.state, "touch", notes)!;
        assertZeroKeyboardGlyphsInText(
          `${glideGoal.title} ${glideGoal.instruction}`,
          `${vpTag} Gliding objective`,
        );

        game.journey.gliding = false;
        game.journey.travel = "foot";
        game.journey.region = "land";

        // 7. Pause modal, PackInventory, GearWorkshop, Chart, VoyagePostcard, Diary
        hud.setState({ panel: "pause", input: "touch" });
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
          `${vpTag} Pause home modal`,
        );

        hud.setState({ panel: "diary", input: "touch" });
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(PaperPresentation, { machine, view: null })),
          `${vpTag} SaveJournal diary modal`,
        );

        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(PackInventory, {
              heading: createElement("h2", null, "行囊与配装"),
              input: "touch",
              state: game.state,
              j: fullJourney,
              tea: 2,
              canDrink: true,
              drink() {},
              workbench: false,
              close() {},
              call: () => true,
              playMenu() {},
              previewHat() {},
            }),
          ),
          `${vpTag} PackInventory`,
        );

        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(GearWorkshop, {
              j: fullJourney,
              call: () => true,
            }),
          ),
          `${vpTag} GearWorkshop`,
        );

        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(
              VoyageScroll,
              null,
              createElement(Chart, {
                journey: fullJourney,
                at: ARCHIPELAGO["morning-moss"].center,
                large: true,
                marked: "moon-shell",
              }),
            ),
          ),
          `${vpTag} Sea Chart`,
        );

        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(VoyagePostcard, {
              pattern: null,
              receipt: null,
              input: "touch",
              submit() {},
              close() {},
            }),
          ),
          `${vpTag} VoyagePostcard`,
        );

        // 8. Contrib HUD & modal components in touch mode
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(FourActionSlots, { slots, input: "touch" })),
          `${vpTag} FourActionSlots`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(TeaCrystalHud, { tea: 2, teaMax: 3, awakened: true, crystals: 16, modality: "touch" }),
          ),
          `${vpTag} TeaCrystalHud`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(SeaChartHud, {
              journey: fullJourney,
              at: ARCHIPELAGO["morning-moss"].center,
              expanded: true,
              defaultMarked: "purple-bell",
            }),
          ),
          `${vpTag} SeaChartHud`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(InputGlyphs, { modality: "touch" })),
          `${vpTag} InputGlyphs`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(PauseModeBlessing, { machine: machine as never, journey: fullJourney, input: "touch" }),
          ),
          `${vpTag} PauseModeBlessing`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(createElement(SaveTransferModal, { machine: machine as never })),
          `${vpTag} SaveTransferModal`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(Stick, { slots, mode: "foot", unlock() {} }),
          ),
          `${vpTag} Stick`,
        );
        assertZeroKeyboardGlyphsInHtml(
          renderToStaticMarkup(
            createElement(ActionRail, {
              faces: [
                { id: "attack", label: "攻 / 蓄", description: "轻按挥击，长按蓄力", active: true, weapon: 0 },
                { id: "dodge", label: "闪 / 滑", description: "短按闪避", active: true },
                { id: "guard", label: "潮盾", description: "面向来招按住防守", active: true },
                { id: "interact", label: "与阿壳交谈", touchLabel: "交谈", description: "阿壳的交换摊", active: true, contextId: "trade" },
              ],
              slots,
              input: "touch",
              port: machine.keys,
              state: game.state,
            }),
          ),
          `${vpTag} ActionRail`,
        );
      } finally {
        slots.clear();
        machine.dispose();
        game.dispose();
      }
    });
  }
});

test("positive: FieldNote adaptive prompt formatter converts all simulation & keyboard-polluted hints into clean touch phrasing", () => {
  const cases: ReadonlyArray<readonly [string, RegExp]> = [
    ["五色伞张开了。穿过气流环回力，按闪身键收伞。", /点按收伞键收伞/],
    ["靠近纸匣后按 E 开启", /点按互动键开启/],
    ["按 [E] 交互", /点按互动键/],
    ["按 J 挥击木桩，长按 J 蓄力破壳", /点按普攻键挥击木桩.*长按普攻键蓄力破壳/],
    ["点按 K 翻滚闪避，或按 Space 跃开", /点按闪避键翻滚闪避.*闪避键/],
    ["面向来招按住 L 格挡弹反", /长按潮盾格挡弹反/],
    ["用 WASD 移动，按住 Shift 快跑", /拖动左摇杆移动.*推满左摇杆快跑/],
    ["W / S 给帆，A / D 掌舵；驶到双浮标之间松舵。", /上下推左摇杆给帆，左右推左摇杆掌舵/],
    ["按 B / I 打开行囊，按 M 查看海图，按 R 喝茶，按 Q 切换，按 Esc 暂停", /点按行囊.*点按海图.*点按暖茶.*点按切换键.*点按暂停/],
    ["右上角 [B] 行囊、[M] 海图、[Esc] 手记", /行囊.*海图.*暂停键/],
  ];

  for (const [raw, expectedTouchPattern] of cases) {
    const converted = formatFieldNoteText(raw, "touch", {
      skills: [...SKILLS],
      travel: "foot",
    });
    assert.match(converted, expectedTouchPattern, `unexpected touch conversion for "${raw}" -> "${converted}"`);
    assertZeroKeyboardGlyphsInText(converted, `formatFieldNoteText("${raw}", "touch")`);
  }

  // Non-key multi-letter words (JSON, HTML, 1 MB, IndexedDB) remain intact
  const fileNote = "请导出 JSON 游记（小于 1 MB）或移动 HTML 文件；IndexedDB 可续玩。";
  assert.equal(formatFieldNoteText(fileNote, "touch"), fileNote);
});

test("negative guard: desktop keyboard/mouse mode keeps WASD, J, K, L, E, Shift, B/I, H, and Esc keycaps intact", () => {
  withSimulatedDevice({ width: 1280, height: 720, touch: false }, () => {
    const game = new CampaignGame("low");
    const machine = makeMachine(game, "keys");
    const slots = new PointerSlots(machine.keys);
    try {
      game.start();
      for (const isl of OUTER) { game.journey.clears.push(isl); grantSeal(game.journey, isl); }

      // Playing HUD on desktop must show WASD, Shift, J, K / 空格, L, E, H, B / I, Esc inside <kbd>
      hud.setState({ panel: "playing", input: "keys", loading: false });
      const playingHtml = renderToStaticMarkup(
        createElement(PaperPresentation, { machine, view: null }),
      );
      const playingKbds = [...playingHtml.matchAll(/<kbd[^>]*>([\s\S]*?)<\/kbd>/gi)].map((m) =>
        decodeEntities(m[1]).trim(),
      );
      assert.ok(playingKbds.length >= 8, `expected >= 8 desktop <kbd> caps, got ${playingKbds.length}; html=${playingHtml.slice(0, 350)}`);
      for (const expectedCap of ["WASD / ↑←↓→", "Shift", "J", "K / 空格", "L", "E", "H", "B / I", "Esc"]) {
        assert.ok(
          playingKbds.includes(expectedCap),
          `desktop playing HUD missing <kbd>${expectedCap}</kbd>; actual: ${JSON.stringify(playingKbds)}`,
        );
      }

      // Guide modal on desktop must show keyboard bindings
      hud.setState({ panel: "guide", input: "keys" });
      const guideHtml = renderToStaticMarkup(
        createElement(PaperPresentation, { machine, view: null }),
      );
      assert.match(guideHtml, /<kbd>WASD \/ ↑←↓→<\/kbd>/);
      assert.match(guideHtml, /<kbd>Shift<\/kbd>/);
      assert.match(guideHtml, /<kbd>J<\/kbd>/);
      assert.match(guideHtml, /<kbd>K \/ 空格<\/kbd>/);
      assert.match(guideHtml, /<kbd>L<\/kbd>/);
      assert.match(guideHtml, /<kbd>E<\/kbd>/);
      assert.match(guideHtml, /<kbd>Esc<\/kbd>/);

      // Desktop world prompts & lessons preserve E / J / K
      const nearHtml = renderToStaticMarkup(
        createElement(NearAction, { id: "trade", label: "与阿壳的交换摊交谈", input: "keys" }),
      );
      assert.match(nearHtml, /<kbd>E<\/kbd>/);

      const wpHtml = renderToStaticMarkup(
        createElement(WorldPrompt, { id: "trade", verb: "交谈", input: "keys" }),
      );
      assert.match(wpHtml, /<kbd class="ri-u07-key">E<\/kbd>/);

      const phlDeskHtml = renderToStaticMarkup(
        createElement(PurpleHeavyLesson, {
          state: game.state,
          input: "keys",
          initialReceipt: 1,
        }),
      );
      assert.match(phlDeskHtml, /<strong>J<\/strong>/);

      const emberHtml = renderToStaticMarkup(
        createElement(EmberLesson, {
          input: "keys",
          attack: { id: "attack", label: ITEMS.weapon[0], description: "挥击", active: true },
          close() {},
        }),
      );
      assert.match(emberHtml, /<kbd>J<\/kbd>/);

      const glideHtml = renderToStaticMarkup(
        createElement(GlideLesson, { input: "keys", journey: game.journey, close() {} }),
      );
      assert.match(glideHtml, /K \/ 空格/);

      const fourHtml = renderToStaticMarkup(
        createElement(FourActionSlots, { slots, input: "keys" }),
      );
      assert.match(fourHtml, /<kbd class="ri-u05-cap">J<\/kbd>/);
      assert.match(fourHtml, /<kbd class="ri-u05-cap">E<\/kbd>/);

      const glyphsHtml = renderToStaticMarkup(
        createElement(InputGlyphs, { modality: "keys" }),
      );
      assert.match(glyphsHtml, /<kbd class="ri-u06-kbd">WASD \/ ↑←↓→<\/kbd>/);

      const pauseBlessingHtml = renderToStaticMarkup(
        createElement(PauseModeBlessing, {
          machine: machine as never,
          journey: game.journey,
          input: "keys",
        }),
      );
      assert.match(pauseBlessingHtml, /<kbd>Esc<\/kbd>/);

      // formatFieldNoteText is a strict no-op on desktop
      const rawDesktop = "用 WASD 移动，按住 Shift 快跑，按 E 开启纸匣，长按 J 蓄力。";
      assert.equal(formatFieldNoteText(rawDesktop, "keys", game.journey), rawDesktop);
    } finally {
      slots.clear();
      machine.dispose();
      game.dispose();
    }
  });
});
