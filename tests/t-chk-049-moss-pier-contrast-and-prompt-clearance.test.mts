import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as T from "three";

import { openDay } from "../src/scene/daylight-palette.ts";
import {
  quayLayout,
  pierTimberPalette,
  pierSilhouetteLayout,
} from "../src/islands/harbour-planks.ts";
import {
  ARCHIPELAGO,
  groundHeight,
  siteOf,
  walkable,
} from "../src/islands/world.ts";
import {
  PIER_AND_BOAT_THEMES,
  buildPierAndBoatVariant,
} from "../src/content/shared/environment/pier-and-boat/PierAndBoatModule.ts";
import {
  DOCK_BOARDING_REACH,
  DOCK_NO_PROMPT_DISTANCE,
  dockBoardingReady,
} from "../src/game/harbor.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import {
  BOTTOM_BAR_CLEARANCE_PX,
  WORLD_PROMPT_TAIL_PX,
  listenProjection,
  placeLabel,
  publishFieldProjection,
  rectClearancePx,
  rectIntersectionArea,
  type ScreenBox,
  type SurfaceProjection,
} from "../src/presentation/projection.ts";
import { interactionGlyph } from "../src/presentation/interaction-glyph.ts";
import { input, button } from "./route-tools.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      context.parentURL &&
      !/\.[a-z]+$/i.test(specifier)
    ) {
      const parentPath = fileURLToPath(context.parentURL);
      for (const ext of [".ts", ".tsx", ".mjs", ".js"]) {
        const candidateUrl = new URL(specifier + ext, pathToFileURL(parentPath));
        if (existsSync(fileURLToPath(candidateUrl))) {
          return nextResolve(candidateUrl.href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

await readyPhysics();

const clampNum = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function hexToLinearRgb(hex: string): T.Color {
  return new T.Color(hex);
}

/** Three.js ACESFilmicToneMapping (exposure = 1.0) -> linear display RGB */
function acesFilmicChannel(x: number): number {
  const v = Math.max(0, x);
  const a = v * (v + 0.0245786) - 0.000090537;
  const b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clampNum(a / b, 0, 1);
}

function acesToneMapLinear(c: T.Color): T.Color {
  const r = c.r / 0.6,
    g = c.g / 0.6,
    b = c.b / 0.6;
  const ir = 0.59719 * r + 0.35458 * g + 0.04823 * b;
  const ig = 0.07600 * r + 0.90834 * g + 0.01566 * b;
  const ib = 0.02840 * r + 0.13383 * g + 0.83777 * b;
  const fr = acesFilmicChannel(ir);
  const fg = acesFilmicChannel(ig);
  const fb = acesFilmicChannel(ib);
  return new T.Color(
    clampNum(1.60475 * fr - 0.53108 * fg - 0.07367 * fb, 0, 1),
    clampNum(-0.10208 * fr + 1.10813 * fg - 0.00605 * fb, 0, 1),
    clampNum(-0.00327 * fr - 0.07276 * fg + 1.07602 * fb, 0, 1),
  );
}

function relativeLuminance(linearDisplay: T.Color): number {
  return 0.2126 * linearDisplay.r + 0.7152 * linearDisplay.g + 0.0722 * linearDisplay.b;
}

function wcagContrast(a: T.Color, b: T.Color): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function linearFogBlend(surfaceLinear: T.Color, fogDepth: number): { factor: number; color: T.Color } {
  const factor = clampNum(
    (fogDepth - openDay.fogNear) / (openDay.fogFar - openDay.fogNear),
    0,
    1,
  );
  const mist = hexToLinearRgb(openDay.mist);
  return {
    factor,
    color: surfaceLinear.clone().lerp(mist, factor),
  };
}

/** Integrate CampaignScene / MossScene hemisphere + directional lights on diffuse paper timber */
function shadeTimberInMorningMist(
  albedoHex: string,
  normal: T.Vector3,
  fogDepth: number,
  tier: "high" | "low",
): { fogFactor: number; displayLinear: T.Color; hsl: { h: number; s: number; l: number } } {
  const albedo = hexToLinearRgb(albedoHex);
  const n = normal.clone().normalize();
  const sky = hexToLinearRgb(openDay.fill);
  const ground = hexToLinearRgb(openDay.bounce);
  const sun = hexToLinearRgb(openDay.sun);
  const edge = hexToLinearRgb(openDay.edge);

  const hemiMix = 0.5 * n.y + 0.5;
  const hemiIrr = ground.clone().lerp(sky, hemiMix).multiplyScalar(openDay.fillPower * 0.5);

  const keyDir = new T.Vector3(-6.5, 11.3, 4.9).normalize();
  const keyNdotL = Math.max(0, n.dot(keyDir));
  const keyIrr = sun.clone().multiplyScalar((openDay.keyPower * keyNdotL) / Math.PI);

  const rimDir = new T.Vector3(6, 5, -8).normalize();
  const rimNdotL = tier === "high" ? Math.max(0, n.dot(rimDir)) : 0;
  const rimIrr = edge.clone().multiplyScalar((0.56 * rimNdotL) / Math.PI);

  const roughnessAtten = tier === "high" ? 0.96 : 1.0;
  const totalLight = hemiIrr
    .clone()
    .add(keyIrr)
    .add(rimIrr)
    .multiplyScalar(roughnessAtten);

  const lit = new T.Color(
    albedo.r * totalLight.r,
    albedo.g * totalLight.g,
    albedo.b * totalLight.b,
  );
  const fogged = linearFogBlend(lit, fogDepth);
  const displayLinear = acesToneMapLinear(fogged.color);
  const hsl = { h: 0, s: 0, l: 0 };
  displayLinear.getHSL(hsl);
  return { fogFactor: fogged.factor, displayLinear, hsl };
}

function buildHarbourOrthoCamera(
  hero: { x: number; y: number; z: number },
  widthPx: number,
  heightPx: number,
): T.OrthographicCamera {
  const aspect = widthPx / heightPx;
  const near = aspect < 0.83;
  const focus = new T.Vector3(
    hero.x + (near ? 0.5 : 1.35),
    0.46,
    hero.z - 0.2,
  );
  const minW = near ? 7.3 : 12.1;
  const frameWidth = Math.max(minW, aspect * 6.35);
  const cam = new T.OrthographicCamera(
    -frameWidth / 2,
    frameWidth / 2,
    frameWidth / (aspect * 2),
    -frameWidth / (aspect * 2),
    0.1,
    110,
  );
  cam.position.set(focus.x, focus.y + 8.2, focus.z + 11.15);
  cam.lookAt(focus);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  return cam;
}

function buildViewportBottomBars(
  w: number,
  h: number,
  modality: "keys" | "touch",
): ScreenBox[] {
  const L = 17,
    R = 17,
    T_INSET = 14,
    B = 15;
  if (modality === "keys") {
    const walkBox: ScreenBox = {
      left: L,
      right: L + 216,
      top: h - B - 44,
      bottom: h - B,
    };
    const facesWidth = Math.min(480, w - L - R - 158);
    const facesBox: ScreenBox = {
      left: w - R - facesWidth,
      right: w - R,
      top: h - B - 46,
      bottom: h - B,
    };
    const noteW = Math.min(320, w * 0.57);
    const noteBox: ScreenBox = {
      left: w / 2 - noteW / 2,
      right: w / 2 + noteW / 2,
      top: h - B - 60 - 31,
      bottom: h - B - 60,
    };
    return [walkBox, facesBox, noteBox];
  }

  const innerW = w - L - R;
  const innerH = h - T_INSET - B;
  const ax = clampNum(innerW * 0.098, 46, 113);
  const ay = clampNum(innerH * 0.163, 39, 95);
  const dx = clampNum(innerW * 0.111, 55, 114);
  const sx = clampNum(innerW * 0.071, 37, 78);
  const ix = clampNum(innerW * 0.028, 12, 30);
  const sy = clampNum(innerH * 0.154, 46, 84);
  const iy = clampNum(innerH * 0.182, 53, 95);
  const mainSize = clampNum(Math.min(0.195 * h, 0.113 * w), 62, 100);
  const satSize = clampNum(Math.min(0.133 * h, 0.078 * w), 46, 67);
  const dyDodge = clampNum(innerH * 0.021, 5, 13);

  const circleBox = (rightOff: number, bottomOff: number, size: number): ScreenBox => {
    const cx = w - R - rightOff;
    const cy = h - B - bottomOff;
    return {
      left: cx - size / 2,
      right: cx + size / 2,
      top: cy - size / 2,
      bottom: cy + size / 2,
    };
  };

  const attack = circleBox(ax, ay, mainSize);
  const dodge = circleBox(ax + dx, ay - dyDodge, satSize);
  const guard = circleBox(ax + sx, ay + sy, satSize);
  const interact = circleBox(ax - ix, ay + iy, satSize);

  const leftReachW = Math.max(134, innerW * 0.5);
  const leftReachH = Math.max(97, innerH * 0.5);
  const stickSize = clampNum(Math.min(0.241 * h, 0.148 * w), 76, 119);
  const stickCx = L + leftReachW * 0.2349;
  const stickCy = h - B - leftReachH * 0.3792;
  const stick: ScreenBox = {
    left: stickCx - stickSize / 2,
    right: stickCx + stickSize / 2,
    top: stickCy - stickSize / 2,
    bottom: stickCy + stickSize / 2,
  };

  const noteW = Math.min(260, w * 0.4);
  const note: ScreenBox = {
    left: w / 2 - noteW / 2,
    right: w / 2 + noteW / 2,
    top: h - B - 30,
    bottom: h - B,
  };

  return [attack, dodge, guard, interact, stick, note];
}

test("T-CHK-049 Positive 1: Morning Moss pier deck, deep-brown curb beams & bollards retain crisp post-fog contrast across high/low tiers", async () => {
  const moss = ARCHIPELAGO["morning-moss"];
  const pier = moss.routes.find((r) => r.kind === "pier")!;
  const q = quayLayout(pier.points[0], pier.points[1]);
  const pal = pierTimberPalette("morning-moss");
  const sil = pierSilhouetteLayout(q);

  assert.equal(openDay.fogNear, 25);
  assert.equal(openDay.fogFar, 56);
  assert.equal(sil.flanks.length, 2);
  assert.equal(sil.posts.length, 6);
  assert.equal(sil.posts.filter((p) => p.bollard).length, 2);

  const cam = buildHarbourOrthoCamera(
    { x: moss.dock.land.x, y: q.top, z: moss.dock.land.z },
    1280,
    720,
  );
  const samplePoints = [
    ...q.panels.map((p) => new T.Vector3(p.x, q.top, p.z)),
    ...sil.flanks.map((f) => new T.Vector3(f.x, f.top, f.z)),
    ...sil.posts.map((p) => new T.Vector3(p.x, p.topY, p.z)),
  ];
  const fogDepths = samplePoints.map((pt) => -pt.clone().applyMatrix4(cam.matrixWorldInverse).z);
  const minDepth = Math.min(...fogDepths);
  const maxDepth = Math.max(...fogDepths);
  assert.ok(
    minDepth > 12 && maxDepth < openDay.fogNear,
    `Expected pier camera depth [${minDepth.toFixed(3)}, ${maxDepth.toFixed(3)}]m to sit cleanly inside fogNear=${openDay.fogNear}m`,
  );

  const wideFog = linearFogBlend(hexToLinearRgb(pal.planks[0]), 28);
  assert.ok(
    wideFog.factor < 0.12,
    `Expected 28m wide-shot fog factor < 0.12, got ${wideFog.factor.toFixed(4)}`,
  );

  const mistySeaFoamLinear = new T.Color(0.087, 0.321, 0.350)
    .lerp(new T.Color(0.54, 0.68, 0.64), 0.88)
    .lerp(new T.Color(0.76, 0.78, 0.68), 0.35);
  const mistySeaFoamDisplay = acesToneMapLinear(linearFogBlend(mistySeaFoamLinear, maxDepth).color);
  const berthWaterDisplay = acesToneMapLinear(
    linearFogBlend(new T.Color(0.087, 0.321, 0.350), maxDepth).color,
  );
  const foamHsl = { h: 0, s: 0, l: 0 };
  mistySeaFoamDisplay.getHSL(foamHsl);
  const waterHsl = { h: 0, s: 0, l: 0 };
  berthWaterDisplay.getHSL(waterHsl);

  const upNormal = new T.Vector3(0, 1, 0);
  const sideNormal = new T.Vector3(q.uz, 0.18, -q.ux).normalize();

  for (const tier of ["high", "low"] as const) {
    const deck = shadeTimberInMorningMist(pal.planks[0], upNormal, maxDepth, tier);
    const curbSide = shadeTimberInMorningMist(pal.curbSide, sideNormal, maxDepth, tier);
    const curbDeep = shadeTimberInMorningMist(pal.curbDeep, sideNormal, maxDepth, tier);
    const bollard = shadeTimberInMorningMist(pal.pilingBody, sideNormal, maxDepth, tier);

    assert.equal(deck.fogFactor, 0, "Working harbour distance must suffer 0 fog washout");
    assert.ok(
      deck.hsl.s > 0.28,
      `[${tier}] Deck plank must keep warm timber saturation (>0.28), got ${deck.hsl.s.toFixed(3)}`,
    );

    const hueDiffFoam = Math.abs(deck.hsl.h - foamHsl.h) * 360;
    const wrappedFoamHue = Math.min(hueDiffFoam, 360 - hueDiffFoam);
    const hueDiffWater = Math.abs(deck.hsl.h - waterHsl.h) * 360;
    const wrappedWaterHue = Math.min(hueDiffWater, 360 - hueDiffWater);
    assert.ok(
      wrappedFoamHue >= 115 && wrappedWaterHue >= 150,
      `[${tier}] Warm timber plank and misty sea must separate cleanly in hue (foam=${wrappedFoamHue.toFixed(1)} deg, water=${wrappedWaterHue.toFixed(1)} deg)`,
    );

    const curbVsFoam = wcagContrast(curbSide.displayLinear, mistySeaFoamDisplay);
    const deepVsFoam = wcagContrast(curbDeep.displayLinear, mistySeaFoamDisplay);
    const curbVsWater = wcagContrast(curbSide.displayLinear, berthWaterDisplay);
    const curbVsDeck = wcagContrast(curbSide.displayLinear, deck.displayLinear);
    const bollardVsFoam = wcagContrast(bollard.displayLinear, mistySeaFoamDisplay);
    const bollardVsWater = wcagContrast(bollard.displayLinear, berthWaterDisplay);

    assert.ok(curbVsFoam >= 6.0, `[${tier}] Curb fold-beam vs misty sea foam contrast ${curbVsFoam.toFixed(2)} < 6.0`);
    assert.ok(deepVsFoam >= 6.5, `[${tier}] Deep fold edge vs misty sea foam contrast ${deepVsFoam.toFixed(2)} < 6.5`);
    assert.ok(curbVsWater >= 4.5, `[${tier}] Curb fold-beam vs berth water contrast ${curbVsWater.toFixed(2)} < 4.5`);
    assert.ok(curbVsDeck >= 4.5, `[${tier}] Curb fold-beam vs warm deck plank contrast ${curbVsDeck.toFixed(2)} < 4.5`);
    assert.ok(bollardVsFoam >= 6.0, `[${tier}] Mooring bollard vs misty sea foam contrast ${bollardVsFoam.toFixed(2)} < 6.0`);
    assert.ok(bollardVsWater >= 4.5, `[${tier}] Mooring bollard vs berth water contrast ${bollardVsWater.toFixed(2)} < 4.5`);
  }

  const pbTheme = PIER_AND_BOAT_THEMES["morning-moss"];
  const pbCurb = shadeTimberInMorningMist(pbTheme.pilingDeep, sideNormal, maxDepth, "high");
  assert.ok(
    wcagContrast(pbCurb.displayLinear, mistySeaFoamDisplay) >= 6.5,
    "PierAndBoatModule morning-moss outer curb must maintain >= 6.5:1 contrast against misty sea foam",
  );
  const pbBuilt = buildPierAndBoatVariant("pier-with-moored-boat", "morning-moss", "boarding-ready");
  assert.ok(
    pbBuilt.pierPart && pbBuilt.pierPart.surfaceTriangles > 100 && pbBuilt.degenerateTriangles === 0,
    "PierAndBoatModule pier geometry should build cleanly with zero degenerate triangles",
  );
  pbBuilt.pierPart?.geometry.dispose();
  pbBuilt.boatPart?.geometry.dispose();
  pbBuilt.ropePart?.geometry.dispose();

  const { buildIsle } = await import("../src/scene/campaignLand.ts");
  const isleMesh = buildIsle("morning-moss");
  const colorAttr = isleMesh.solid.getAttribute("color");
  assert.ok(colorAttr && colorAttr.count > 100);
  const targetPlank = hexToLinearRgb(pal.planks[0]);
  const targetCurb = hexToLinearRgb(pal.curbDeep);
  let foundPlank = false,
    foundCurb = false;
  for (let i = 0; i < colorAttr.count; i++) {
    const r = colorAttr.getX(i),
      g = colorAttr.getY(i),
      b = colorAttr.getZ(i);
    if (Math.hypot(r - targetPlank.r, g - targetPlank.g, b - targetPlank.b) < 0.03) foundPlank = true;
    if (Math.hypot(r - targetCurb.r, g - targetCurb.g, b - targetCurb.b) < 0.03) foundCurb = true;
    if (foundPlank && foundCurb) break;
  }
  isleMesh.solid.dispose();
  isleMesh.plants.dispose();
  isleMesh.emit.dispose();
  isleMesh.wet.dispose();
  assert.ok(foundPlank, "buildIsle('morning-moss') solid mesh must contain warm deck plank vertices");
  assert.ok(foundCurb, "buildIsle('morning-moss') solid mesh must contain deep-brown curb vertices");
});

test("T-CHK-049 Positive 2: Boarding prompt maintains 0px overlap and >=12px clearance from all bottom-bar elements across 1280x720, 844x390, 667x375, 568x320", () => {
  const moss = ARCHIPELAGO["morning-moss"];
  const pier = moss.routes.find((r) => r.kind === "pier")!;
  const q = quayLayout(pier.points[0], pier.points[1]);
  const dockSite = siteOf("morning-moss", "dock")!;

  assert.equal(DOCK_BOARDING_REACH, 2.2);
  assert.equal(BOTTOM_BAR_CLEARANCE_PX, 12);
  assert.equal(interactionGlyph("dock"), "sail");

  const game = new CampaignGame("low");
  game.start();
  assert.equal(game.state.journey?.island, "morning-moss");

  const sampledHeroPoses: Array<{ x: number; z: number; y: number }> = [
    { x: dockSite.x, z: dockSite.z, y: q.top },
  ];
  for (let t = 0.0; t <= q.len + 0.05; t += 0.16) {
    for (const s of [-0.58, -0.35, 0, 0.35, 0.58]) {
      const x = q.a.x + q.ux * t + q.uz * s;
      const z = q.a.z + q.uz * t - q.ux * s;
      const d = Math.hypot(x - dockSite.x, z - dockSite.z);
      if (d <= DOCK_BOARDING_REACH && walkable("morning-moss", { x, z })) {
        sampledHeroPoses.push({ x, z, y: groundHeight("morning-moss", { x, z }) });
      }
    }
  }
  assert.ok(
    sampledHeroPoses.length >= 45,
    `Expected >=45 walkable pier boarding samples, got ${sampledHeroPoses.length}`,
  );

  for (const pos of sampledHeroPoses) {
    const h = game.state.hero;
    h.x = pos.x;
    h.z = pos.z;
    h.y = pos.y;
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.yaw = moss.dock.yaw;
    game.syncCtx();
    assert.equal(
      game.state.context?.id,
      "dock",
      `Expected dock boarding prompt at (${pos.x.toFixed(2)}, ${pos.z.toFixed(2)})`,
    );
    assert.equal(game.state.context?.label, "扬帆出港");
  }

  const viewports = [
    { w: 1280, h: 720, modality: "keys" as const, nearSize: [112, 32] as const, worldSize: [148, 38] as const },
    { w: 844, h: 390, modality: "touch" as const, nearSize: [122, 36] as const, worldSize: [176, 40] as const },
    { w: 667, h: 375, modality: "touch" as const, nearSize: [122, 36] as const, worldSize: [176, 40] as const },
    { w: 568, h: 320, modality: "touch" as const, nearSize: [122, 36] as const, worldSize: [176, 40] as const },
  ];

  let latestProj: SurfaceProjection | null = null;
  const unsub = listenProjection((p) => {
    latestProj = p;
  });

  try {
    for (const vp of viewports) {
      const bottomBars = buildViewportBottomBars(vp.w, vp.h, vp.modality);

      for (const pos of sampledHeroPoses) {
        const cam = buildHarbourOrthoCamera(pos, vp.w, vp.h);
        publishFieldProjection(
          cam,
          { width: vp.w, height: vp.h },
          {
            hero: { x: pos.x, y: pos.y, z: pos.z, phase: "idle" },
            tick: 120,
            epoch: 1,
            journey: { region: "land", island: "morning-moss", travel: "foot" },
            context: { id: "dock", x: dockSite.x, y: q.top + 0.04, z: dockSite.z },
          },
        );
        assert.ok(latestProj && latestProj.target?.id === "dock");
        const proj = latestProj!;

        const [nw, nh] = vp.nearSize;
        const nearPlaced = placeLabel(
          proj.target!,
          nw,
          nh,
          proj,
          [proj.hero, ...proj.warnings, ...bottomBars],
          6,
          { bottomBars, bottomClearance: BOTTOM_BAR_CLEARANCE_PX },
        );
        assert.ok(
          nearPlaced,
          `NearAction must resolve a valid clamped position on ${vp.w}x${vp.h}`,
        );
        const nearBox: ScreenBox = {
          left: Math.round(nearPlaced.x) - nw / 2,
          top: Math.round(nearPlaced.y) - nh,
          right: Math.round(nearPlaced.x) + nw / 2,
          bottom: Math.round(nearPlaced.y),
        };
        assert.ok(
          vp.h - nearBox.bottom >= BOTTOM_BAR_CLEARANCE_PX,
          `NearAction bottom edge clearance ${vp.h - nearBox.bottom}px < 12px on ${vp.w}x${vp.h}`,
        );
        for (const bar of bottomBars) {
          assert.equal(
            rectIntersectionArea(nearBox, bar),
            0,
            `NearAction overlapped bottom bar on ${vp.w}x${vp.h}`,
          );
          const clr = rectClearancePx(nearBox, bar);
          assert.ok(
            clr >= BOTTOM_BAR_CLEARANCE_PX,
            `NearAction clearance ${clr.toFixed(2)}px < 12px on ${vp.w}x${vp.h}`,
          );
        }

        const [ww, wh] = vp.worldSize;
        const worldPlaced = placeLabel(
          proj.target!,
          ww,
          wh,
          proj,
          [proj.hero, ...proj.warnings, ...bottomBars],
          6,
          {
            bottomBars,
            bottomClearance: BOTTOM_BAR_CLEARANCE_PX,
            tailAllowance: WORLD_PROMPT_TAIL_PX,
          },
        );
        assert.ok(
          worldPlaced,
          `WorldPrompt must resolve a valid clamped position on ${vp.w}x${vp.h}`,
        );
        const worldBoxWithTail: ScreenBox = {
          left: Math.round(worldPlaced.x) - ww / 2,
          top: Math.round(worldPlaced.y) - wh,
          right: Math.round(worldPlaced.x) + ww / 2,
          bottom: Math.round(worldPlaced.y) + WORLD_PROMPT_TAIL_PX,
        };
        assert.ok(
          vp.h - worldBoxWithTail.bottom >= BOTTOM_BAR_CLEARANCE_PX,
          `WorldPrompt tail bottom clearance ${vp.h - worldBoxWithTail.bottom}px < 12px on ${vp.w}x${vp.h}`,
        );
        for (const bar of bottomBars) {
          assert.equal(
            rectIntersectionArea(worldBoxWithTail, bar),
            0,
            `WorldPrompt overlapped bottom bar on ${vp.w}x${vp.h}`,
          );
          const clr = rectClearancePx(worldBoxWithTail, bar);
          assert.ok(
            clr >= BOTTOM_BAR_CLEARANCE_PX,
            `WorldPrompt clearance ${clr.toFixed(2)}px < 12px on ${vp.w}x${vp.h}`,
          );
        }
      }

      for (const fracX of [0.18, 0.35, 0.5, 0.68, 0.84]) {
        for (const offBottom of [8, 22, 40, 62]) {
          const anchor = { x: vp.w * fracX, y: vp.h - offBottom };
          const heroBox: ScreenBox = {
            left: anchor.x - 22,
            right: anchor.x + 22,
            top: anchor.y - 64,
            bottom: anchor.y,
          };
          const [ww, wh] = vp.worldSize;
          const clamped = placeLabel(
            anchor,
            ww,
            wh,
            { w: vp.w, h: vp.h },
            [heroBox, ...bottomBars],
            6,
            {
              bottomBars,
              bottomClearance: BOTTOM_BAR_CLEARANCE_PX,
              tailAllowance: WORLD_PROMPT_TAIL_PX,
            },
          );
          assert.ok(
            clamped,
            `Extreme lower-screen anchor (${anchor.x.toFixed(1)}, ${anchor.y.toFixed(1)}) must still clamp cleanly on ${vp.w}x${vp.h}`,
          );
          const boxWithTail: ScreenBox = {
            left: Math.round(clamped.x) - ww / 2,
            top: Math.round(clamped.y) - wh,
            right: Math.round(clamped.x) + ww / 2,
            bottom: Math.round(clamped.y) + WORLD_PROMPT_TAIL_PX,
          };
          for (const bar of bottomBars) {
            assert.equal(rectIntersectionArea(boxWithTail, bar), 0);
            assert.ok(rectClearancePx(boxWithTail, bar) >= BOTTOM_BAR_CLEARANCE_PX);
          }
        }
      }
    }
  } finally {
    unsub();
  }
});

test("T-CHK-049 Negative Guard (T-ISL1-002): Distance >2.6m, off-pier shore road, or back-turned inland walk never shows boarding prompt or forces embarkation", () => {
  const moss = ARCHIPELAGO["morning-moss"];
  const pier = moss.routes.find((r) => r.kind === "pier")!;
  const q = quayLayout(pier.points[0], pier.points[1]);
  const dockSite = siteOf("morning-moss", "dock")!;
  const dockRoom = moss.rooms.find((r) => r.id === "dock")!;

  assert.equal(DOCK_NO_PROMPT_DISTANCE, 2.6);

  const game = new CampaignGame("low");
  game.start();

  // 1) Distance > 2.6m along inland pier axis (even if facing seaward toward dock)
  for (const distMeters of [2.62, 3.05, 4.1, 5.5]) {
    const x = dockSite.x - q.ux * distMeters;
    const z = dockSite.z - q.uz * distMeters;
    const h = game.state.hero;
    h.x = x;
    h.z = z;
    h.y = groundHeight("morning-moss", { x, z });
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.yaw = moss.dock.yaw;
    game.syncCtx();
    assert.equal(dockBoardingReady("morning-moss", h), false);
    assert.notEqual(
      game.state.context?.id,
      "dock",
      `Must not activate dock prompt at distance ${distMeters}m > 2.6m`,
    );
    button(game, "interact");
    assert.equal(game.state.journey?.region, "land");
    assert.equal(game.state.journey?.travel, "foot");
  }

  // 2) Off-pier shore soil within <= 2.2m radial distance of dock.land
  for (const lateralOffset of [-1.05, 1.05]) {
    const x = dockSite.x - q.ux * 1.3 + q.uz * lateralOffset;
    const z = dockSite.z - q.uz * 1.3 - q.ux * lateralOffset;
    const d = Math.hypot(x - dockSite.x, z - dockSite.z);
    assert.ok(d <= DOCK_BOARDING_REACH);
    const h = game.state.hero;
    h.x = x;
    h.z = z;
    h.y = groundHeight("morning-moss", { x, z });
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.yaw = moss.dock.yaw;
    game.syncCtx();
    assert.equal(dockBoardingReady("morning-moss", h), false);
    assert.notEqual(game.state.context?.id, "dock");
    button(game, "interact");
    assert.equal(game.state.journey?.region, "land");
  }

  // 3) Standing on the wooden pier (d = 1.15m <= 2.2m) with back turned toward the boat (facing inland)
  {
    const h = game.state.hero;
    h.x = dockSite.x - q.ux * 1.15;
    h.z = dockSite.z - q.uz * 1.15;
    h.y = q.top;
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.yaw = moss.dock.yaw + Math.PI;
    game.syncCtx();
    assert.equal(dockBoardingReady("morning-moss", h), false);
    assert.notEqual(game.state.context?.id, "dock");
    button(game, "interact");
    assert.equal(game.state.journey?.region, "land");
    assert.equal(game.state.journey?.travel, "foot");
  }

  // 4) Dynamic walk-away from pier onto land road while pressing interact repeatedly in-stride
  {
    const h = game.state.hero;
    h.x = dockSite.x - q.ux * 0.45;
    h.z = dockSite.z - q.uz * 0.45;
    h.y = q.top;
    h.yaw = moss.dock.yaw + Math.PI;
    let maxReachedDist = 0;
    for (let step = 0; step < 115; step++) {
      const dx = dockRoom.at.x - h.x;
      const dz = dockRoom.at.z - h.z;
      const dm = Math.hypot(dx, dz) || 1;
      game.step(
        input({
          x: dx / dm,
          z: dz / dm,
          run: true,
          edges: step % 8 === 3 ? new Set(["interact"]) : new Set(),
        }),
      );
      maxReachedDist = Math.max(
        maxReachedDist,
        Math.hypot(h.x - dockSite.x, h.z - dockSite.z),
      );
      assert.notEqual(
        game.state.context?.id,
        "dock",
        `Walking inland away from pier must never flash dock prompt (step ${step})`,
      );
      assert.equal(
        game.state.journey?.region,
        "land",
        `Pressing interact while walking inland must never force embarkation (step ${step})`,
      );
    }
    assert.ok(
      maxReachedDist > DOCK_NO_PROMPT_DISTANCE,
      `Expected walk-away trajectory to pass >2.6m onto land road, reached ${maxReachedDist.toFixed(2)}m`,
    );
  }

  // 5) Positive control: returning onto pier facing seaward within <= 2.2m restores prompt & clean boarding
  {
    const h = game.state.hero;
    h.x = dockSite.x - q.ux * 1.4;
    h.z = dockSite.z - q.uz * 1.4;
    h.y = q.top;
    h.vx = 0;
    h.vz = 0;
    h.speed = 0;
    h.yaw = moss.dock.yaw;
    game.syncCtx();
    assert.equal(game.state.context?.id, "dock");
    assert.equal(game.state.context?.label, "扬帆出港");
    button(game, "interact");
    assert.equal(game.state.journey?.region, "sea");
    assert.equal(game.state.journey?.travel, "boat");
  }
});
