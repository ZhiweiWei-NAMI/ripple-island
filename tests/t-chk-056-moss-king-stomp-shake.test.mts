import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { OrthographicCamera, Vector3 } from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { FIELD, RULE, type GameState } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { isMorningStory } from "../src/game/story-surfaces.ts";
import {
  listenProjection,
  publishFieldProjection,
  type SurfaceProjection,
} from "../src/presentation/projection.ts";
import {
  MOSS_STOMP_PEAK_METERS,
  MOSS_STOMP_SHAKE_MAX_SECONDS,
  MOSS_STOMP_SHAKE_TICKS,
  mossStompCameraOffset,
  mossStompEnvelope,
  mossStompViewportScale,
  shiftMossStompCamera,
  type ViewportSize,
} from "../src/scene/mossStompShake.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const readRepoFile = (rel: string) =>
  readFileSync(path.join(rootDir, rel), "utf8");
const stripCssComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");

const mossGateDiary = JSON.parse(
  readFileSync(
    new URL("./fixtures/earned-zero-seal-moss-king-gate.json", import.meta.url),
    "utf8",
  ),
);

const DESKTOP_VIEW: ViewportSize = { width: 1280, height: 720 };
const PHONE_LANDSCAPE: ViewportSize = { width: 844, height: 390 };
const PHONE_LANDSCAPE_COMPACT: ViewportSize = { width: 667, height: 375 };
const PHONE_PORTRAIT: ViewportSize = { width: 390, height: 844 };
const PHONE_PORTRAIT_COMPACT: ViewportSize = { width: 375, height: 667 };
const SPLIT_NARROW: ViewportSize = { width: 540, height: 720 };

function buildArenaCamera(
  mid: Vector3,
  size: ViewportSize,
): OrthographicCamera {
  const aspect = size.width / Math.max(1, size.height);
  const near = aspect < 0.83;
  const minW = near ? 7.4 : 11.8;
  const frameWidth = Math.max(minW, aspect * 7.25);
  const cam = new OrthographicCamera(
    -frameWidth / 2,
    frameWidth / 2,
    frameWidth / (aspect * 2),
    -frameWidth / (aspect * 2),
    0.1,
    110,
  );
  cam.position.set(mid.x, mid.y + 8.2, mid.z + 11.15);
  cam.lookAt(mid);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

function projectToPixels(
  cam: OrthographicCamera,
  worldPoint: Vector3,
  size: ViewportSize,
): { x: number; y: number } {
  const ndc = worldPoint.clone().project(cam);
  return {
    x: ((ndc.x + 1) * size.width) / 2,
    y: ((1 - ndc.y) * size.height) / 2,
  };
}

function openMorningMossBoss(): CampaignGame {
  const g = new CampaignGame("low");
  assert.ok(g.load(mossGateDiary), "should load Morning Moss boss gate fixture");
  g.start();
  assert.equal(g.state.context?.id, "boss");
  button(g, "interact");
  assert.ok(isMorningStory(g.state), "should enter canonical Morning Moss boss arena");
  return g;
}

test("T-CHK-056: envelope constants and live Moss King slam lifecycle enforce zero pre-landing shake, vertical-only <=0.08m peak, <=0.22s decay, and exact 0 rest", () => {
  assert.ok(
    MOSS_STOMP_PEAK_METERS > 0 && MOSS_STOMP_PEAK_METERS <= 0.08,
    `desktop peak (${MOSS_STOMP_PEAK_METERS}m) must be restrained within <= 0.08m`,
  );
  assert.ok(
    MOSS_STOMP_SHAKE_MAX_SECONDS > 0 && MOSS_STOMP_SHAKE_MAX_SECONDS <= 0.22,
    `shake duration (${MOSS_STOMP_SHAKE_MAX_SECONDS}s) must finish within <= 0.22s`,
  );
  assert.equal(mossStompEnvelope(-1), 0);
  assert.equal(mossStompEnvelope(0), 1);
  assert.equal(mossStompEnvelope(MOSS_STOMP_SHAKE_TICKS), 0);
  assert.equal(mossStompEnvelope(MOSS_STOMP_SHAKE_TICKS + 5), 0);

  const g = openMorningMossBoss();
  try {
    const s = g.state;
    const b = s.boss!;
    const mid = new Vector3(0, 1.11, 0);

    let sawWindup = 0;
    let sawAirborne = 0;
    let slamTick = -1;

    // Advance hero past safe threshold and step until Moss King lands its first jump-slam.
    for (let step = 0; step < 360 && slamTick < 0; step++) {
      const moveIn = s.hero.x <= FIELD.arenaSafeX + 0.9 ? 1 : 0;
      g.step(input({ x: moveIn }));

      const landedThisTick = s.events.some(
        (e) =>
          e.epoch === s.epoch &&
          e.tick === s.tick &&
          e.kind === "slam" &&
          e.source === "boss",
      );

      if (s.bossMove === "slam" && b.phase === "windup") {
        sawWindup++;
        const pre = mossStompCameraOffset(s, DESKTOP_VIEW);
        assert.equal(pre.active, false, "windup crouch must never shake early");
        assert.deepEqual([pre.x, pre.y, pre.z], [0, 0, 0]);
      } else if (
        s.bossMove === "slam" &&
        b.phase === "active" &&
        !landedThisTick &&
        (b.phaseT < RULE.slamImpact || !b.grounded)
      ) {
        sawAirborne++;
        const air = mossStompCameraOffset(s, DESKTOP_VIEW);
        assert.equal(air.active, false, "airborne leap must never shake before touchdown");
        assert.deepEqual([air.x, air.y, air.z], [0, 0, 0]);
      }

      if (landedThisTick) {
        slamTick = s.tick;
      }
    }

    assert.ok(sawWindup >= 40, `expected full slam windup ticks, observed ${sawWindup}`);
    assert.ok(sawAirborne >= 15, `expected airborne leap ticks before impact, observed ${sawAirborne}`);
    assert.ok(slamTick > 0, "Moss King should emit grounded slam landing receipt");

    // Sample touchdown instant (age = 0) through full decay and post-decay rest (age = 0..20).
    const samples: { age: number; y: number; env: number }[] = [];
    for (let age = 0; age <= 20; age++) {
      if (age > 0) {
        // Keep hero idle and safe while sampling the post-impact camera decay.
        g.step(input({}));
      }
      assert.equal(s.tick - slamTick, age);

      const unshaken = buildArenaCamera(mid, DESKTOP_VIEW);
      const shaken = buildArenaCamera(mid, DESKTOP_VIEW);
      const off = mossStompCameraOffset(s, DESKTOP_VIEW);
      const appliedY = shiftMossStompCamera(shaken, s, DESKTOP_VIEW);

      assert.equal(off.x, 0, "lateral X camera shake must be strictly 0");
      assert.equal(off.z, 0, "depth Z camera shake must be strictly 0");
      assert.equal(appliedY, off.y);
      assert.equal(shaken.position.x, unshaken.position.x);
      assert.equal(shaken.position.z, unshaken.position.z);
      assert.ok(
        Math.abs(shaken.position.y - (unshaken.position.y + off.y)) < 1e-12,
        "only 3D camera vertical Y axis receives the damped offset",
      );
      assert.ok(
        Math.abs(shaken.quaternion.dot(unshaken.quaternion)) > 0.9999999,
        "camera rotation quaternion must stay 100% invariant (no roll/pitch wobble)",
      );

      samples.push({ age, y: off.y, env: off.envelope });
    }

    // Touchdown instant (age = 0) carries restrained peak <= 0.08m.
    assert.ok(
      samples[0].y > 0.04 && samples[0].y <= 0.08,
      `touchdown peak (${samples[0].y}m) must be perceptible yet <= 0.08m`,
    );

    // Strictly monotonically decaying envelope over active window [0, 12), zero high-frequency buzz.
    let signFlips = 0;
    let prevNonZeroSign = Math.sign(samples[0].y);
    for (let age = 0; age < MOSS_STOMP_SHAKE_TICKS; age++) {
      const cur = samples[age];
      assert.ok(Math.abs(cur.y) <= cur.env + 1e-12);
      assert.ok(Math.abs(cur.y) <= 0.08);
      if (age > 0) {
        assert.ok(
          cur.env < samples[age - 1].env,
          `envelope must decay strictly monotonically at age=${age}`,
        );
      }
      const sgn = Math.sign(cur.y);
      if (sgn !== 0 && sgn !== prevNonZeroSign) {
        signFlips++;
        prevNonZeroSign = sgn;
      }
    }
    assert.ok(
      signFlips <= 1,
      `damped impulse must have at most 1 gentle rebound (no high-frequency tremor), got ${signFlips}`,
    );

    // At age >= 12 ticks (0.20s <= 0.22s), offset and envelope must remain exact 0.
    for (let age = MOSS_STOMP_SHAKE_TICKS; age <= 20; age++) {
      assert.equal(samples[age].env, 0, `envelope must be exact 0 at age=${age}`);
      assert.equal(samples[age].y, 0, `camera offset must settle to exact 0 at age=${age}`);
    }
  } finally {
    g.dispose();
  }
});

test("T-CHK-056: narrow/mobile viewports proportionally attenuate 3D shake and cap projected screen shift to ultra-gentle vertical pixels", () => {
  const g = openMorningMossBoss();
  try {
    const s = g.state;
    while (
      !s.events.some(
        (e) => e.epoch === s.epoch && e.tick === s.tick && e.kind === "slam" && e.source === "boss",
      )
    ) {
      g.step(input({ x: s.hero.x <= FIELD.arenaSafeX + 0.9 ? 1 : 0 }));
    }

    const desktop = mossStompCameraOffset(s, DESKTOP_VIEW, { coarsePointer: false });
    const narrowSplit = mossStompCameraOffset(s, SPLIT_NARROW, { coarsePointer: false });
    const phoneLandscape = mossStompCameraOffset(s, PHONE_LANDSCAPE, { coarsePointer: true });
    const phoneLandscapeCompact = mossStompCameraOffset(s, PHONE_LANDSCAPE_COMPACT, {
      coarsePointer: true,
    });
    const phonePortrait = mossStompCameraOffset(s, PHONE_PORTRAIT, { coarsePointer: true });
    const phonePortraitCompact = mossStompCameraOffset(s, PHONE_PORTRAIT_COMPACT, {
      coarsePointer: true,
    });

    assert.equal(mossStompViewportScale(DESKTOP_VIEW, false), 1);
    assert.ok(narrowSplit.y > 0 && narrowSplit.y < desktop.y);

    for (const [label, sample, view] of [
      ["phone-landscape-844x390", phoneLandscape, PHONE_LANDSCAPE],
      ["phone-landscape-667x375", phoneLandscapeCompact, PHONE_LANDSCAPE_COMPACT],
      ["phone-portrait-390x844", phonePortrait, PHONE_PORTRAIT],
      ["phone-portrait-375x667", phonePortraitCompact, PHONE_PORTRAIT_COMPACT],
    ] as const) {
      assert.ok(
        sample.y > 0 && sample.y <= desktop.y * 0.65 && sample.y <= 0.045,
        `${label} peak (${sample.y}m) must be proportionally attenuated below desktop (${desktop.y}m)`,
      );

      const mid = new Vector3(s.hero.x, 1.11, s.hero.z);
      const probe = new Vector3(s.boss!.x, 0.5, s.boss!.z);
      const baseCam = buildArenaCamera(mid, view);
      const shakeCam = buildArenaCamera(mid, view);
      shiftMossStompCamera(shakeCam, s, view, { coarsePointer: true });

      const p0 = projectToPixels(baseCam, probe, view);
      const p1 = projectToPixels(shakeCam, probe, view);
      const dxPx = Math.abs(p1.x - p0.x);
      const dyPx = Math.abs(p1.y - p0.y);

      assert.ok(dxPx < 1e-6, `${label} must have 0px lateral screen wobble, got ${dxPx}px`);
      assert.ok(
        dyPx > 0.6 && dyPx <= 2.8,
        `${label} vertical screen thud (${dyPx.toFixed(2)}px) must stay gentle (<= 2.8px) to prevent phone dizziness`,
      );
    }
  } finally {
    g.dispose();
  }
});

test("T-CHK-056: prefers-reduced-motion suppresses 3D camera shake to exact 0 while preserving ground slam ripple feedback", () => {
  const g = openMorningMossBoss();
  try {
    const s = g.state;
    while (
      !s.events.some(
        (e) => e.epoch === s.epoch && e.tick === s.tick && e.kind === "slam" && e.source === "boss",
      )
    ) {
      g.step(input({ x: s.hero.x <= FIELD.arenaSafeX + 0.9 ? 1 : 0 }));
    }

    const slamReceipt = s.events.find(
      (e) => e.epoch === s.epoch && e.tick === s.tick && e.kind === "slam" && e.source === "boss",
    );
    assert.ok(slamReceipt, "simulation still emits slam ground contact receipt");

    const mid = new Vector3(0, 1.11, 0);
    for (let age = 0; age < MOSS_STOMP_SHAKE_TICKS; age++) {
      if (age > 0) g.step(input({}));
      const baseCam = buildArenaCamera(mid, DESKTOP_VIEW);
      const calmCam = buildArenaCamera(mid, DESKTOP_VIEW);
      const off = mossStompCameraOffset(s, DESKTOP_VIEW, { reducedMotion: true });
      const shifted = shiftMossStompCamera(calmCam, s, DESKTOP_VIEW, {
        reducedMotion: true,
      });

      assert.equal(off.active, false);
      assert.deepEqual([off.x, off.y, off.z], [0, 0, 0]);
      assert.equal(shifted, 0);
      assert.deepEqual(calmCam.position.toArray(), baseCam.position.toArray());
      assert.deepEqual(calmCam.matrixWorld.elements, baseCam.matrixWorld.elements);
    }

    // Verify FieldFX keeps the ground contact ripple for k === 'slam' independent of calm reduced-motion.
    const fieldFxSource = readRepoFile("src/fx/FieldFX.tsx");
    assert.match(
      fieldFxSource,
      /else if\(k==='slam'\)\{\s*\/\/[^\n]*\n\s*if\(age>8\)return;/,
      "FieldFX must keep rendering ground slam contact ripple arcs without calm suppression",
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-056: negative guards immediately zero camera offset on boss defeat, pause, epoch change, airborne/windup state, or non-Moss-King encounters", () => {
  const g = openMorningMossBoss();
  try {
    const s = g.state;
    while (
      !s.events.some(
        (e) => e.epoch === s.epoch && e.tick === s.tick && e.kind === "slam" && e.source === "boss",
      )
    ) {
      g.step(input({ x: s.hero.x <= FIELD.arenaSafeX + 0.9 ? 1 : 0 }));
    }

    // Confirm active at age = 0, then step 1 tick to age = 1 (still mid-shake while alive).
    assert.ok(mossStompCameraOffset(s, DESKTOP_VIEW).y > 0);
    g.step(input({}));
    assert.ok(mossStompCameraOffset(s, DESKTOP_VIEW).y > 0);

    // 1. Defeated Moss King (hp <= 0 / phase === 'dead' / s.defeated) -> zero residual shake immediately.
    const defeatedHp: GameState = {
      ...s,
      boss: { ...s.boss!, hp: 0 },
    };
    assert.equal(mossStompCameraOffset(defeatedHp, DESKTOP_VIEW).y, 0);

    const defeatedPhase: GameState = {
      ...s,
      boss: { ...s.boss!, phase: "dead" },
    };
    assert.equal(mossStompCameraOffset(defeatedPhase, DESKTOP_VIEW).y, 0);

    const arenaCleared: GameState = {
      ...s,
      defeated: true,
    };
    assert.equal(mossStompCameraOffset(arenaCleared, DESKTOP_VIEW).y, 0);

    // 2. Windup or airborne state -> zero premature shake even if a recent slam event exists in s.events.
    const syntheticWindup: GameState = {
      ...s,
      boss: { ...s.boss!, phase: "windup", phaseT: 10 },
    };
    assert.equal(mossStompCameraOffset(syntheticWindup, DESKTOP_VIEW).y, 0);

    const syntheticAirborne: GameState = {
      ...s,
      boss: { ...s.boss!, phase: "active", phaseT: 9, y: 1.5, grounded: false },
    };
    assert.equal(mossStompCameraOffset(syntheticAirborne, DESKTOP_VIEW).y, 0);

    // 3. Paused or epoch transition -> zero shake.
    assert.equal(mossStompCameraOffset({ ...s, paused: true }, DESKTOP_VIEW).y, 0);
    assert.equal(mossStompCameraOffset({ ...s, epoch: s.epoch + 1 }, DESKTOP_VIEW).y, 0);

    // 4. Other islands / field encounters -> strictly isolated from Moss King stomp shake.
    const fieldEncounter: GameState = {
      ...s,
      journey: { ...s.journey!, encounter: "field" },
    };
    assert.equal(mossStompCameraOffset(fieldEncounter, DESKTOP_VIEW).y, 0);

    const moonCrab: GameState = {
      ...s,
      journey: { ...s.journey!, island: "moon-shell" },
      boss: { ...s.boss!, id: "crab-king", look: "crab-king" },
    };
    assert.equal(mossStompCameraOffset(moonCrab, DESKTOP_VIEW).y, 0);
  } finally {
    g.dispose();
  }
});

test("T-CHK-056: UI, HUD, and mobile touch controls remain 100% isolated (0px projection & CSS transform offset) during Moss King jump-slam landing", () => {
  const g = openMorningMossBoss();
  try {
    const s = g.state;
    while (
      !s.events.some(
        (e) => e.epoch === s.epoch && e.tick === s.tick && e.kind === "slam" && e.source === "boss",
      )
    ) {
      g.step(input({ x: s.hero.x <= FIELD.arenaSafeX + 0.9 ? 1 : 0 }));
    }

    // Attach an interaction context (e.g., retreat lanterns) so target label projection is active too.
    const stateWithContext: GameState = {
      ...s,
      hero: { ...s.hero, phase: "idle" },
      context: {
        id: "retreat",
        label: "原路撤离",
        detail: "回到岔路",
        x: FIELD.arenaSafeX - 0.3,
        y: 0.12,
        z: 0,
      },
    };

    let projectedBaseline: SurfaceProjection | null = null;
    let projectedDuringStomp: SurfaceProjection | null = null;
    const unsubscribe = listenProjection((snap) => {
      projectedDuringStomp = structuredClone(snap);
    });

    try {
      for (const view of [DESKTOP_VIEW, PHONE_LANDSCAPE, PHONE_PORTRAIT]) {
        const mid = new Vector3(stateWithContext.hero.x, 1.11, stateWithContext.hero.z);

        // Baseline frame without stomp shake.
        const calmCam = buildArenaCamera(mid, view);
        publishFieldProjection(calmCam, view, stateWithContext);
        projectedBaseline = structuredClone(projectedDuringStomp);
        assert.ok(projectedBaseline, "should publish baseline UI surface projection");

        // Live stomp frame following GameView's exact pipeline:
        // publishFieldProjection(unshaken cam) -> shiftMossStompCamera(3D cam).
        const liveCam = buildArenaCamera(mid, view);
        publishFieldProjection(liveCam, view, stateWithContext);
        const applied3dOffset = shiftMossStompCamera(liveCam, stateWithContext, view, {
          coarsePointer: view !== DESKTOP_VIEW,
        });

        assert.ok(applied3dOffset > 0, "3D scene camera must receive stomp micro-shake");
        assert.deepEqual(
          projectedDuringStomp,
          projectedBaseline,
          "all projected UI boxes and prompts must have 0.000px displacement during stomp shake",
        );
      }
    } finally {
      unsubscribe();
    }
  } finally {
    g.dispose();
  }

  // Verify GameView pipeline ordering and DOM/CSS layer isolation for HUD & mobile touch controls.
  const gameView = readRepoFile("src/game/GameView.tsx");
  const projCallIdx = gameView.indexOf("publishFieldProjection(cam, size, s)");
  const stompCallIdx = gameView.indexOf("shiftMossStompCamera(cam, s, size");
  assert.ok(
    projCallIdx > 0 && stompCallIdx > projCallIdx,
    "GameView must publish UI projection before applying shiftMossStompCamera to the 3D camera",
  );
  assert.doesNotMatch(
    gameView,
    /\.style\.transform|classList\.add\([^)]*shake/i,
    "GameView must never apply DOM/CSS shake transforms",
  );

  const paperPresentation = readRepoFile("src/presentation/PaperPresentation.tsx");
  const questPanels = readRepoFile("src/presentation/QuestPanels.tsx");
  const worldDivIdx = paperPresentation.indexOf('className="pf-world"');
  const fieldSurfaceIdx = paperPresentation.indexOf("<FieldSurface");
  assert.ok(
    worldDivIdx > 0 && fieldSurfaceIdx > worldDivIdx,
    "FieldSurface (.pf-overlay) must mount as a sibling outside .pf-world WebGL Canvas container",
  );
  assert.match(
    questPanels,
    /className=\{"pf-overlay "\+\(p\.touch\?"q-touch":"q-desktop"\)\}/,
    "FieldSurface must isolate desktop HUD and mobile touch rails inside .pf-overlay",
  );

  // Verify root, HUD, BossBand, TaskCard, and mobile Stick / ActionRail stylesheets carry zero shake rules.
  for (const cssFile of [
    "src/base.css",
    "src/presentation/field.css",
    "src/presentation/thumb-deck.css",
    "src/presentation/boss-band.css",
    "src/presentation/task-note.css",
  ]) {
    const css = stripCssComments(readRepoFile(cssFile));
    assert.doesNotMatch(
      css,
      /@keyframes\s+[a-z0-9_-]*(?:shake|stomp|quake|tremor)/i,
      `${cssFile} must not define screen/UI shake keyframes`,
    );
  }

  const baseCss = stripCssComments(readRepoFile("src/base.css"));
  const fieldCss = stripCssComments(readRepoFile("src/presentation/field.css"));
  const bossBandCss = stripCssComments(readRepoFile("src/presentation/boss-band.css"));
  assert.doesNotMatch(baseCss, /transform\s*:/, "html/body/#root in base.css must have zero transform");
  assert.match(
    bossBandCss,
    /\.pf-stage\s+\.pf-overlay\s+\.bb-band\s*\{[\s\S]*?transform\s*:\s*none\s*;/,
    "BossBand (.bb-band) must keep transform:none pinned to safe-area top",
  );
  for (const selector of [
    /\.pf-stage\s*\{([^}]*)\}/,
    /\.pf-world\s*\{([^}]*)\}/,
    /\.pf-overlay\s*\{([^}]*)\}/,
    /\.pf-vitals\s*\{([^}]*)\}/,
  ]) {
    const m = fieldCss.match(selector);
    assert.ok(m, `expected selector ${selector} in field.css`);
    assert.doesNotMatch(
      m[1],
      /\btransform\s*:/,
      `container ${selector} must not carry transform properties that could shift UI/touch hitboxes`,
    );
  }
});
