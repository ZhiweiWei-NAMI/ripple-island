import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { readFileSync } from "node:fs";
import type { IslandId } from "../src/islands/contract.ts";
import { freshJourney } from "../src/game/campaign-types.ts";
import type { GameState } from "../src/game/contract.ts";
import {
  adaptReflectionColor,
  clampReflectionOpacity,
  ISLAND_REFLECTION_PROFILES,
  REFLECTION_CHANNEL_MAX,
  REFLECTION_CHANNEL_MIN,
  REFLECTION_LINEAR_LUMA_MAX,
  REFLECTION_LINEAR_LUMA_MIN,
  REFLECTION_MAX_OPACITY,
  REFLECTION_SRGB_LUMA_MAX,
  REFLECTION_SRGB_LUMA_MIN,
  relativeLuminance,
  resolveReflectionWeatherTint,
  rgbHueDegrees,
  type ReflectionQualityTier,
  type RGB,
} from "../src/scene/reflection-weather-tint.ts";
import {
  campaignWashShader,
  createLiveWash,
  washShader,
  washUniforms,
} from "../src/scene/liveWash.ts";
import { createLocalWaterSprites } from "../src/scene/localWaterSprites.ts";

const OUTER_ISLANDS: readonly IslandId[] = [
  "morning-moss",
  "moon-shell",
  "purple-bell",
  "red-maple",
  "wind-lantern",
];
const ALL_ISLANDS: readonly IslandId[] = [...OUTER_ISLANDS, "lighthouse-center"];

function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function rgbDistance(a: RGB, b: RGB): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

test("T-CHK-029 正例：五岛与灯塔主海面各自具备差异化天气环境光倒影色调", () => {
  const hues = OUTER_ISLANDS.map((id) => ({
    id,
    hue: rgbHueDegrees(ISLAND_REFLECTION_PROFILES[id].ambientSrgb),
  }));

  // Every pair of the 5 outer islands must have a clear hue separation (>= 24 degrees)
  for (let i = 0; i < hues.length; i++) {
    for (let j = i + 1; j < hues.length; j++) {
      const dist = hueDistance(hues[i].hue, hues[j].hue);
      assert.ok(
        dist >= 24,
        `expected distinct hues between ${hues[i].id} (${hues[i].hue.toFixed(1)}°) and ${hues[j].id} (${hues[j].hue.toFixed(1)}°), got ${dist.toFixed(1)}°`,
      );
    }
  }

  // Warm islands (red-maple, wind-lantern) should have R > B; cool sea/mist islands (morning-moss, moon-shell) should have G/B > R
  const maple = ISLAND_REFLECTION_PROFILES["red-maple"].ambientSrgb;
  const lantern = ISLAND_REFLECTION_PROFILES["wind-lantern"].ambientSrgb;
  const moss = ISLAND_REFLECTION_PROFILES["morning-moss"].ambientSrgb;
  const moon = ISLAND_REFLECTION_PROFILES["moon-shell"].ambientSrgb;
  const purple = ISLAND_REFLECTION_PROFILES["purple-bell"].ambientSrgb;
  assert.ok(maple[0] > maple[2], "red-maple reflection tint should be warm amber/russet");
  assert.ok(lantern[0] > lantern[2], "wind-lantern reflection tint should carry sunlit warm gold");
  assert.ok(moss[1] > moss[0], "morning-moss reflection tint should be fresh morning jade-green");
  assert.ok(moon[2] > moon[0], "moon-shell reflection tint should be cool lunar tide blue");
  assert.ok(purple[2] > purple[1], "purple-bell reflection tint should be dusk amethyst");

  // Identical base coat/hull inks adapted across the 5 outer islands must yield distinct colors
  const baseCoat: RGB = [0.032, 0.134, 0.173];
  const baseHull: RGB = [0.080, 0.065, 0.049];
  const adaptedCoats = OUTER_ISLANDS.map((id) =>
    adaptReflectionColor(baseCoat, ISLAND_REFLECTION_PROFILES[id]).srgb,
  );
  const adaptedHulls = OUTER_ISLANDS.map((id) =>
    adaptReflectionColor(baseHull, ISLAND_REFLECTION_PROFILES[id]).srgb,
  );
  for (let i = 0; i < OUTER_ISLANDS.length; i++) {
    for (let j = i + 1; j < OUTER_ISLANDS.length; j++) {
      assert.ok(
        rgbDistance(adaptedCoats[i], adaptedCoats[j]) >= 0.06,
        `coat reflection too similar between ${OUTER_ISLANDS[i]} and ${OUTER_ISLANDS[j]}`,
      );
      assert.ok(
        rgbDistance(adaptedHulls[i], adaptedHulls[j]) >= 0.06,
        `hull reflection too similar between ${OUTER_ISLANDS[i]} and ${OUTER_ISLANDS[j]}`,
      );
    }
  }
});

test("T-CHK-029 杜绝纯黑纯白块：全岛屿、全画质与极端输入下亮度与不透明度均落在自然柔和区间", () => {
  const extremeInputs: readonly RGB[] = [
    [0, 0, 0], // pure black
    [0.002, 0.005, 0.006], // near-black shadow
    [1, 1, 1], // pure white
    [5, 5, 5], // HDR overbright
    [1, 0, 1], // harsh neon magenta
    [0.032, 0.134, 0.173], // courier coat
    [0.080, 0.065, 0.049], // boat hull
    [Number.NaN, -1, 2], // malformed input
  ];
  const tiers: readonly ReflectionQualityTier[] = ["low", "medium", "high"];

  for (const island of ALL_ISLANDS) {
    for (const quality of tiers) {
      for (const weatherWet of [false, true]) {
        for (const beaconLit of [false, true]) {
          const profile = resolveReflectionWeatherTint({
            island,
            region: "land",
            quality,
            weatherWet,
            beaconLit,
          });
          const maxAlpha = clampReflectionOpacity(1.0, profile);
          assert.ok(
            maxAlpha > 0 && maxAlpha <= REFLECTION_MAX_OPACITY,
            `opacity out of soft range on ${island}/${quality}: ${maxAlpha}`,
          );

          for (const input of extremeInputs) {
            const { srgb, linear } = adaptReflectionColor(input, profile);
            const luma = relativeLuminance(srgb);
            assert.ok(
              Number.isFinite(luma) &&
                luma >= REFLECTION_SRGB_LUMA_MIN - 1e-6 &&
                luma <= REFLECTION_SRGB_LUMA_MAX + 1e-6,
              `luminance ${luma.toFixed(4)} escaped [${REFLECTION_SRGB_LUMA_MIN}, ${REFLECTION_SRGB_LUMA_MAX}] on ${island}/${quality} for input ${JSON.stringify(input)}`,
            );
            for (const c of srgb) {
              assert.ok(
                c >= REFLECTION_CHANNEL_MIN - 1e-6 && c <= REFLECTION_CHANNEL_MAX + 1e-6,
                `sRGB channel ${c} escaped safe bounds on ${island}`,
              );
            }
            for (const c of linear) {
              assert.ok(Number.isFinite(c) && c >= 0 && c <= 1);
            }
          }
        }
      }
    }
  }
});

test("T-CHK-029 跨岛切换即时同步：海域入岛与五岛切换时高低画质倒影色调立即更新、零残留", () => {
  const scene = new T.Scene();
  const cam = new T.OrthographicCamera(-8, 8, 6, -6, 0.1, 100);
  cam.position.set(0, 10, 10);
  cam.lookAt(0, 0, 0);
  cam.updateMatrixWorld();

  const seaMat = new T.ShaderMaterial({ uniforms: washUniforms() });
  const wetMat = new T.ShaderMaterial({ uniforms: washUniforms() });
  const wash = createLiveWash(true);
  const local = createLocalWaterSprites(true);
  const inPool = () => false;

  const baseJourney = freshJourney();
  const makeState = (region: "sea" | "land", island: IslandId): GameState =>
    ({
      epoch: 1,
      tick: 120,
      elapsed: 2,
      mode: "field",
      playing: true,
      paused: false,
      hero: { x: 0, y: 0.4, z: 0, yaw: 0, speed: 0, grounded: true, hp: 100, phase: "idle" },
      journey: { ...baseJourney, region, island },
      events: [],
    }) as unknown as GameState;

  const sequence: Array<{ region: "sea" | "land"; island: IslandId; expectedIsland: IslandId }> = [
    { region: "sea", island: "morning-moss", expectedIsland: "lighthouse-center" },
    { region: "land", island: "morning-moss", expectedIsland: "morning-moss" },
    { region: "land", island: "red-maple", expectedIsland: "red-maple" },
    { region: "land", island: "purple-bell", expectedIsland: "purple-bell" },
    { region: "land", island: "moon-shell", expectedIsland: "moon-shell" },
    { region: "land", island: "wind-lantern", expectedIsland: "wind-lantern" },
    { region: "sea", island: "wind-lantern", expectedIsland: "lighthouse-center" },
  ];

  let prevTint: RGB | null = null;
  for (const step of sequence) {
    const st = makeState(step.region, step.island);
    wash.update(scene, cam, st, seaMat, wetMat, inPool);
    local.update(seaMat, wetMat, [], null, st.elapsed);

    const expected = resolveReflectionWeatherTint({
      island: step.island,
      region: step.region,
      weatherWet: false,
      beaconLit: false,
    });

    const seaTint = seaMat.uniforms.washTint.value as T.Vector4;
    const wetTint = wetMat.uniforms.washTint.value as T.Vector4;
    const lowTint = (local.mesh.material as T.ShaderMaterial).uniforms.washTint.value as T.Vector4;

    for (const vec of [seaTint, wetTint, lowTint]) {
      assert.ok(Math.abs(vec.x - expected.ambientLinear[0]) < 1e-6);
      assert.ok(Math.abs(vec.y - expected.ambientLinear[1]) < 1e-6);
      assert.ok(Math.abs(vec.z - expected.ambientLinear[2]) < 1e-6);
      assert.ok(Math.abs(vec.w - expected.blendWeight) < 1e-6);
    }

    const curTint: RGB = [seaTint.x, seaTint.y, seaTint.z];
    if (prevTint) {
      assert.ok(
        rgbDistance(prevTint, curTint) > 0.01,
        `expected immediate tint transition on ${step.region}/${step.island} with zero residual previous tint`,
      );
    }
    prevTint = curTint;
  }

  local.dispose();
  seaMat.dispose();
  wetMat.dispose();
});

test("T-CHK-029 着色器契约：高画质与低画质倒影着色器均绑定 washTint 并执行亮度防纯黑白钳制", () => {
  const localSrc = readFileSync(new URL("../src/scene/localWaterSprites.ts", import.meta.url), "utf8");
  for (const shader of [washShader, campaignWashShader]) {
    assert.match(shader, /uniform vec4 washTint;/);
    assert.match(shader, /vec3 weatherTintWash\(vec3 col\)/);
    assert.ok(shader.includes(REFLECTION_LINEAR_LUMA_MIN.toFixed(3)));
    assert.ok(shader.includes(REFLECTION_LINEAR_LUMA_MAX.toFixed(3)));
  }
  assert.match(localSrc, /uniform vec4 washTint;/);
  assert.match(localSrc, /vec3 weatherTintSprite\(vec3 col\)/);
});
