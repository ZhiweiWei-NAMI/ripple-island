import test from "node:test";
import assert from "node:assert/strict";
import { Vector3 } from "three";
import type { Feedback } from "../src/game/contract.ts";
import { createBreakInk } from "../src/fx/break-ink.ts";
import { createEmberInk } from "../src/fx/ember-ink.ts";
import { createWindInk } from "../src/fx/wind-ink.ts";
import {
  GROUND_CONFORM_OFFSET,
  makeHeavyTreadProbe,
  probeIslandGround,
  resolveGroundConformY,
} from "../src/fx/heavy-tread.ts";
import type { FloorProbe, SkillInk } from "../src/fx/skill-ink.ts";
import {
  ARCHIPELAGO,
  PURPLE_SHORTCUT,
  groundHeight,
  signedLand,
} from "../src/islands/world.ts";
import { MOON_TERRACE, terraceSupport } from "../src/islands/moon-shell/terrace.ts";
import { purpleStoneY } from "../src/islands/world-data/purple-stone-lookout.ts";

const barycentrics = [
  [1 / 3, 1 / 3, 1 / 3],
  [0.5, 0.5, 0],
  [0, 0.5, 0.5],
  [0.5, 0, 0.5],
];

function createCollector() {
  const tris: Vector3[][] = [];
  const pts: Vector3[] = [];
  const sink: SkillInk = {
    tri(a: Vector3, b: Vector3, c: Vector3) {
      const ca = a.clone();
      const cb = b.clone();
      const cc = c.clone();
      tris.push([ca, cb, cc]);
      pts.push(ca, cb, cc);
    },
    quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3) {
      this.tri(a, b, c, "", 1);
      this.tri(c, d, a, "", 1);
    },
  };
  return { sink, tris, pts, clear: () => { tris.length = 0; pts.length = 0; } };
}

function makeHeavyEvent(x: number, y: number, z: number, tick = 100): Feedback {
  return {
    id: 1,
    tick,
    epoch: 1,
    kind: "heavy-impact",
    source: "hero",
    target: "world",
    x,
    y: y + GROUND_CONFORM_OFFSET.heavyPreview,
    z,
    nx: 0,
    nz: 1,
    variant: 0,
    radius: 2.05,
    halfAngle: Math.PI,
  };
}

function makeHeavyPreviewEvent(x: number, y: number, z: number, tick = 100): Feedback {
  return {
    id: 2,
    tick,
    epoch: 1,
    kind: "heavy-start",
    source: "hero",
    target: "world",
    x,
    y: y + GROUND_CONFORM_OFFSET.heavyPreview,
    z,
    nx: 0,
    nz: 1,
    variant: 0,
    radius: 2.05,
    halfAngle: Math.PI,
  };
}

function makeWindEvent(x: number, y: number, z: number, nx = 0, nz = 1, tick = 100): Feedback {
  return {
    id: 3,
    tick,
    epoch: 1,
    kind: "wind-release",
    source: "hero",
    target: "world",
    x,
    y: y + GROUND_CONFORM_OFFSET.windBase,
    z,
    nx,
    nz,
    variant: 0,
    radius: 2.55,
    halfAngle: 0.88,
    windVisualTicks: 24,
    originCutActionId: 10,
  };
}

test("T-EDG-005 positive: stone stairs (purple-bell) & origami stairs (moon-shell) conform heavy impact, preview, and wind blade without burying or floating", () => {
  const cases = [
    {
      id: "purple-bell" as const,
      label: "石阶",
      origin: (() => {
        const [a, b] = ARCHIPELAGO["purple-bell"].routes.find((r) => r.id === "stairs--low-sign")!.points;
        const d = Math.hypot(b.x - a.x, b.z - a.z);
        return { x: a.x + ((b.x - a.x) / d) * 0.68, z: a.z + ((b.z - a.z) / d) * 0.68 };
      })(),
      support: (p: { x: number; z: number }) => purpleStoneY(p) || undefined,
    },
    {
      id: "moon-shell" as const,
      label: "折纸梯",
      origin: MOON_TERRACE.at(0.69),
      impactCenter: { x: MOON_TERRACE.at(0.69).x + 0.72, z: MOON_TERRACE.at(0.69).z },
      support: (p: { x: number; z: number }) => terraceSupport((q) => groundHeight("moon-shell", q), p),
    },
  ];

  for (const c of cases) {
    const originTop = c.support(c.origin);
    assert.ok(originTop !== undefined && originTop > 0.05, `${c.label} origin must sit on raised stair`);

    const land: FloorProbe = (x, z) => probeIslandGround(c.id, x, z);
    const probe = makeHeavyTreadProbe(() => c.id, land);

    // 1. Heavy impact rim on raised stairs
    const col = createCollector();
    const breakInk = createBreakInk();
    const center = 'impactCenter' in c && c.impactCenter ? c.impactCenter : c.origin;
    const heavy = makeHeavyEvent(center.x, originTop, center.z);
    breakInk.begin(heavy);
    breakInk.impact(col.sink, heavy.tick + 1, false, false, probe, "rim");
    assert.ok(col.tris.length > 60, `${c.label} heavy rim must emit triangles`);

    let stairSamples = 0;
    let minGap = Infinity;
    let maxGap = -Infinity;
    for (const tri of col.tris) {
      for (const w of barycentrics) {
        const p = new Vector3()
          .addScaledVector(tri[0], w[0])
          .addScaledVector(tri[1], w[1])
          .addScaledVector(tri[2], w[2]);
        assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z));
        const top = c.support(p);
        if (top === undefined) continue;
        stairSamples++;
        const gap = p.y - top;
        minGap = Math.min(minGap, gap);
        maxGap = Math.max(maxGap, gap);
      }
    }
    assert.ok(stairSamples > 30, `${c.label} rim must cross raised steps`);
    assert.ok(minGap >= GROUND_CONFORM_OFFSET.min, `${c.label} rim must not bury into step (minGap=${minGap})`);
    assert.ok(maxGap <= GROUND_CONFORM_OFFSET.max, `${c.label} rim must not float above step (maxGap=${maxGap})`);

    // 2. Heavy-start ground preview on raised stairs
    col.clear();
    const preview = makeHeavyPreviewEvent(c.origin.x, originTop, c.origin.z);
    breakInk.preview(col.sink, preview, 2, probe);
    assert.ok(col.pts.length >= 6, `${c.label} heavy preview must draw triangles`);
    for (const pt of col.pts) {
      const ground = probe(pt.x, pt.z);
      assert.ok(ground !== null);
      const gap = pt.y - ground;
      assert.ok(
        gap >= GROUND_CONFORM_OFFSET.min && gap <= GROUND_CONFORM_OFFSET.max,
        `${c.label} preview gap ${gap.toFixed(4)}m must stay in [0.02, 0.06]m`,
      );
    }

    // 3. Wind blade slash wave conforms to stair height instead of flat origin height
    col.clear();
    const windInk = createWindInk();
    const wind = makeWindEvent(c.origin.x, originTop, c.origin.z, 0, 1);
    windInk.begin(wind);
    windInk.draw(col.sink, wind.tick, false, false, probe);
    assert.ok(col.pts.length > 40, `${c.label} wind blade must draw vertices`);
    for (const pt of col.pts) {
      assert.ok(Number.isFinite(pt.y));
      const ground = probe(pt.x, pt.z);
      if (ground !== null) {
        assert.ok(pt.y > ground + 0.05, `${c.label} wind vertex must stay strictly above local stair/ground`);
      }
    }
  }
});

test("T-EDG-005 positive: fold-wall bridge (PURPLE_SHORTCUT) conforms heavy impact, preview, and wind blade when open, and rejects when closed", () => {
  // Midpoint on the suspended fold-wall bridge span where signedLand > 0.015
  const bridgePt = { x: 37.08, z: -77.41 };
  assert.ok(
    signedLand(ARCHIPELAGO["purple-bell"], bridgePt) > 0.015,
    "test point must lie on the suspended fold-wall bridge span outside static island land",
  );

  // Closed wall negative guard: probe returns null on suspended span
  assert.equal(probeIslandGround("purple-bell", bridgePt.x, bridgePt.z, []), null);
  const closedProbe = makeHeavyTreadProbe(
    () => "purple-bell",
    (x, z) => probeIslandGround("purple-bell", x, z, []),
    () => [],
  );
  assert.equal(closedProbe(bridgePt.x, bridgePt.z), null);

  // Open wall positive: probe returns exact finite bridge deck height
  const openFlags = ["purple-wall-open"];
  const deckY = probeIslandGround("purple-bell", bridgePt.x, bridgePt.z, openFlags);
  assert.ok(deckY !== null && Number.isFinite(deckY), "open fold-wall bridge must return finite deck height");
  assert.equal(deckY, groundHeight("purple-bell", bridgePt));

  const openProbe = makeHeavyTreadProbe(
    () => "purple-bell",
    (x, z) => probeIslandGround("purple-bell", x, z, openFlags),
    () => openFlags,
  );
  assert.equal(openProbe(bridgePt.x, bridgePt.z), deckY);

  // Heavy impact rim & preview conform to open fold-wall bridge deck
  const col = createCollector();
  const breakInk = createBreakInk();
  const heavy = makeHeavyEvent(bridgePt.x, deckY, bridgePt.z);
  breakInk.begin(heavy);
  breakInk.impact(col.sink, heavy.tick + 1, false, false, openProbe, "rim");
  assert.ok(col.pts.length > 0, "heavy impact must render on open fold-wall bridge");
  for (const pt of col.pts) {
    const g = openProbe(pt.x, pt.z);
    assert.ok(g !== null);
    const gap = pt.y - g;
    assert.ok(
      gap >= GROUND_CONFORM_OFFSET.min && gap <= GROUND_CONFORM_OFFSET.max,
      `bridge heavy rim gap ${gap.toFixed(4)}m must stay in [0.02, 0.06]m`,
    );
  }

  col.clear();
  breakInk.preview(col.sink, makeHeavyPreviewEvent(bridgePt.x, deckY, bridgePt.z), 1, openProbe);
  assert.ok(col.pts.length >= 6, "heavy preview must render on open fold-wall bridge");
  for (const pt of col.pts) {
    const g = openProbe(pt.x, pt.z)!;
    const gap = pt.y - g;
    assert.ok(gap >= GROUND_CONFORM_OFFSET.min && gap <= GROUND_CONFORM_OFFSET.max);
  }

  // Wind blade conforms cleanly on open bridge
  col.clear();
  const windInk = createWindInk();
  const wind = makeWindEvent(bridgePt.x, deckY, bridgePt.z, -0.45, 0.89);
  windInk.begin(wind);
  windInk.draw(col.sink, wind.tick, false, false, openProbe);
  assert.ok(col.pts.length > 40);
  for (const pt of col.pts) {
    assert.ok(Number.isFinite(pt.y));
    const g = openProbe(pt.x, pt.z);
    if (g !== null) assert.ok(pt.y > g + 0.05);
  }
  assert.ok(PURPLE_SHORTCUT.points.length >= 3);
});

test("T-EDG-005 positive: sloped terrain conforms both heavy shockwave and wind blade without uphill burying or downhill floating", () => {
  // Synthetic linear slope (20% grade along +Z: y = 0.25 * z) covering full 2.55m radius -> > 1.0m elevation swing
  const slopeProbe: FloorProbe = (_x, z) => 0.25 * z;
  const originY = slopeProbe(0, 0)!;

  // 1. Heavy impact rim conforms across entire tilted slope
  const col = createCollector();
  const breakInk = createBreakInk();
  const heavy = makeHeavyEvent(0, originY, 0);
  breakInk.begin(heavy);
  breakInk.impact(col.sink, heavy.tick + 1, false, false, slopeProbe, "rim");
  assert.ok(col.pts.length > 100);

  let minY = Infinity;
  let maxY = -Infinity;
  for (const pt of col.pts) {
    minY = Math.min(minY, pt.y);
    maxY = Math.max(maxY, pt.y);
    const localGround = slopeProbe(pt.x, pt.z)!;
    const gap = pt.y - localGround;
    assert.ok(
      gap >= GROUND_CONFORM_OFFSET.min && gap <= GROUND_CONFORM_OFFSET.max,
      `slope heavy rim gap ${gap.toFixed(4)}m at z=${pt.z.toFixed(2)} must stay in [0.02, 0.06]m`,
    );
  }
  assert.ok(maxY - minY > 0.8, `heavy rim must tilt along slope (span=${(maxY - minY).toFixed(3)}m)`);

  // 2. Wind blade conforms smoothly to uphill slope (+Z) instead of burying into terrain
  col.clear();
  const windInk = createWindInk();
  const wind = makeWindEvent(0, originY, 0, 0, 1);
  windInk.begin(wind);
  windInk.draw(col.sink, wind.tick, false, false, slopeProbe);
  assert.ok(col.pts.length > 80);

  let windMinY = Infinity;
  let windMaxY = -Infinity;
  for (const pt of col.pts) {
    windMinY = Math.min(windMinY, pt.y);
    windMaxY = Math.max(windMaxY, pt.y);
    const localGround = slopeProbe(pt.x, pt.z)!;
    const clearance = pt.y - localGround;
    assert.ok(
      clearance >= 0.08 && clearance <= 0.40,
      `slope wind blade clearance ${clearance.toFixed(4)}m must stay strictly above local slope without floating`,
    );
  }
  assert.ok(windMaxY - windMinY > 0.25, `wind blade must follow slope elevation (span=${(windMaxY - windMinY).toFixed(3)}m)`);
});

test("T-EDG-005 positive: flat ground zero-regression between probed and unprobed FX", () => {
  const flatProbe: FloorProbe = () => 0;

  // Heavy impact rim
  const a = createCollector();
  const b = createCollector();
  const heavy = makeHeavyEvent(0, 0, 0);
  const breakA = createBreakInk();
  const breakB = createBreakInk();
  breakA.begin(heavy);
  breakB.begin(heavy);
  breakA.impact(a.sink, heavy.tick + 1, false, false, flatProbe, "rim");
  breakB.impact(b.sink, heavy.tick + 1, false, false, undefined, "rim");
  assert.equal(a.pts.length, b.pts.length);
  for (let i = 0; i < a.pts.length; i++) {
    assert.ok(Math.abs(a.pts[i].y - b.pts[i].y) < 1e-9, "flat ground heavy rim must have zero regression");
  }

  // Wind blade
  a.clear();
  b.clear();
  const wind = makeWindEvent(0, 0, 0, 0, 1);
  const windA = createWindInk();
  const windB = createWindInk();
  windA.begin(wind);
  windB.begin(wind);
  windA.draw(a.sink, wind.tick, false, false, flatProbe);
  windB.draw(b.sink, wind.tick, false, false, undefined);
  assert.equal(a.pts.length, b.pts.length);
  for (let i = 0; i < a.pts.length; i++) {
    assert.ok(Math.abs(a.pts[i].y - b.pts[i].y) < 1e-9, "flat ground wind blade must have zero regression");
  }
});

test("T-EDG-005 negative guard: missing sampler, out-of-bounds coordinates, or NaN sampler safely fall back without NaN or extreme floating", () => {
  // Out-of-bounds / open water / NaN coordinate checks
  assert.equal(probeIslandGround("purple-bell", 120, -120), null);
  assert.equal(probeIslandGround("purple-bell", Number.NaN, 0), null);
  assert.equal(resolveGroundConformY(Number.NaN, 0, 0, 0.04), null);
  assert.equal(resolveGroundConformY(0, 0, Number.NaN, 0.04, undefined), 0.04);

  // Faulty NaN sampler falls back cleanly to baseline ground height
  const nanProbe: FloorProbe = () => Number.NaN;
  assert.ok(Math.abs(resolveGroundConformY(1, 2, 0.3, 0.04, nanProbe)! - 0.34) < 1e-9);

  const col = createCollector();
  const heavy = makeHeavyEvent(0, 0.25, 0);
  const breakInk = createBreakInk();
  breakInk.begin(heavy);
  breakInk.impact(col.sink, heavy.tick + 1, false, false, nanProbe, "rim");
  assert.ok(col.pts.length > 0);
  for (const pt of col.pts) {
    assert.ok(Number.isFinite(pt.y), "NaN sampler must not produce NaN vertices in break-ink");
    assert.ok(pt.y >= 0.25 + GROUND_CONFORM_OFFSET.min && pt.y <= 0.25 + GROUND_CONFORM_OFFSET.max);
  }

  col.clear();
  const wind = makeWindEvent(0, 0.25, 0, 0, 1);
  const windInk = createWindInk();
  windInk.begin(wind);
  windInk.draw(col.sink, wind.tick, false, false, nanProbe);
  assert.ok(col.pts.length > 0);
  for (const pt of col.pts) {
    assert.ok(Number.isFinite(pt.y), "NaN sampler must not produce NaN vertices in wind-ink");
    assert.ok(pt.y >= 0.25 && pt.y <= 0.80, "NaN sampler must not cause extreme floating in wind-ink");
  }

  // Ember wave with NaN sampler also stays finite and bounded
  col.clear();
  const ember = createEmberInk();
  const mark: Feedback = {
    id: 10,
    tick: 50,
    epoch: 1,
    kind: "ember-mark",
    source: "hero",
    target: "hero",
    x: 0,
    y: 0.25,
    z: 0,
    nx: 0,
    nz: 1,
    variant: 0,
    originCutActionId: 7,
    emberMark: { count: 3, via: "ordinary", targetId: "dummy" },
  };
  const start: Feedback = {
    ...mark,
    id: 11,
    kind: "ember-start",
    target: "world",
    y: 0.25 + GROUND_CONFORM_OFFSET.windBase,
    radius: 2.28,
    halfAngle: Math.PI,
  };
  ember.mark(mark);
  ember.start(start);
  ember.wave(col.sink, 50, false, false, nanProbe, "rim");
  assert.ok(col.pts.length > 0);
  for (const pt of col.pts) {
    assert.ok(Number.isFinite(pt.y), "NaN sampler must not produce NaN vertices in ember-ink");
    assert.ok(pt.y >= 0.25 + GROUND_CONFORM_OFFSET.min && pt.y <= 0.25 + GROUND_CONFORM_OFFSET.max);
  }
});
