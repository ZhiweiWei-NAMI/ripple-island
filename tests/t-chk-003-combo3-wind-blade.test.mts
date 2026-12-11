import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Vector3 } from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, type Feedback } from "../src/game/contract.ts";
import { ORDINARY_CUT } from "../src/game/ordinary-geometry.ts";
import { PLAYER_REACH, SITE_REACH } from "../src/game/player-reach.ts";
import {
  WIND_BLADE_REACH_CONTRACT,
  WIND_COMBO_STEP,
  WIND_TARGET_HULL,
  WIND_VISUAL_TICKS,
  isCombo3WindRelease,
} from "../src/game/wind-contract.ts";
import {
  WIND_BLADE_PALETTE,
  createWindInk,
  isCyanWhiteWindColor,
} from "../src/fx/wind-ink.ts";
import type { SkillInk } from "../src/fx/skill-ink.ts";
import { button, input } from "./route-tools.ts";

await readyPhysics();

const windReplay = JSON.parse(
  readFileSync(new URL("./fixtures/wind-edge-real-replay.json", import.meta.url), "utf8"),
);

type RecordedPrimitive = {
  kind: "quad" | "tri";
  color: string;
  alpha: number;
  points: { x: number; y: number; z: number }[];
};

function createRecordingInk() {
  const primitives: RecordedPrimitive[] = [];
  const clone = (v: Vector3) => ({ x: v.x, y: v.y, z: v.z });
  const sink: SkillInk = {
    quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: string, alpha: number) {
      primitives.push({ kind: "quad", color, alpha, points: [clone(a), clone(b), clone(c), clone(d)] });
    },
    tri(a: Vector3, b: Vector3, c: Vector3, color: string, alpha: number) {
      primitives.push({ kind: "tri", color, alpha, points: [clone(a), clone(b), clone(c)] });
    },
  };
  return { sink, primitives, clear: () => { primitives.length = 0; } };
}

function performOrdinarySwing(g: CampaignGame, collect: Feedback[]) {
  const s = g.state;
  const startTick = s.tick;
  const seen = new Set(collect.map((e) => e.id));
  const capture = () => {
    for (const e of s.events) {
      if (e.tick > startTick && !seen.has(e.id)) {
        seen.add(e.id);
        collect.push(e);
      }
    }
  };
  g.step(input({ heldAttack: true, edges: new Set(["attack"]) }));
  capture();
  for (let i = 0; i < 36; i++) {
    g.step(input());
    capture();
  }
}

test("T-CHK-003 contract: Return Wind combo-3 reach strictly exceeds ordinary blade reach with cyan-white palette", () => {
  assert.equal(WIND_COMBO_STEP, 3);
  assert.equal(WIND_BLADE_REACH_CONTRACT.ordinaryRadius, ORDINARY_CUT.radius);
  assert.equal(WIND_BLADE_REACH_CONTRACT.combatRadius, PLAYER_REACH.wind);
  assert.equal(WIND_BLADE_REACH_CONTRACT.siteRadius, SITE_REACH.wind);
  assert.ok(
    WIND_BLADE_REACH_CONTRACT.combatRadius >=
      WIND_BLADE_REACH_CONTRACT.ordinaryRadius * WIND_BLADE_REACH_CONTRACT.minCombatReachRatio,
    `combat wind radius (${WIND_BLADE_REACH_CONTRACT.combatRadius}m) must be >= 2.0x ordinary blade reach (${ORDINARY_CUT.radius}m)`,
  );
  assert.ok(
    WIND_BLADE_REACH_CONTRACT.siteRadius > ORDINARY_CUT.radius * 1.5,
    `site wind radius (${WIND_BLADE_REACH_CONTRACT.siteRadius}m) must exceed ordinary blade reach`,
  );
  assert.ok(WIND_BLADE_REACH_CONTRACT.combatHalfAngle >= 0.9, "wide crescent sweep half-angle");
  assert.equal(WIND_VISUAL_TICKS, 24);

  // Verify cyan-white palette chroma properties (cyan body G/B > R, luminous white edge)
  const hexToRgb = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [cr, cg, cb] = hexToRgb(WIND_BLADE_PALETTE.cyanBody);
  assert.ok(cg > cr * 2 && cb > cr * 2, `cyanBody ${WIND_BLADE_PALETTE.cyanBody} must be vivid cyan`);
  const [wr, wg, wb] = hexToRgb(WIND_BLADE_PALETTE.whiteEdge);
  assert.ok(wr >= 235 && wg >= 240 && wb >= 220, `whiteEdge ${WIND_BLADE_PALETTE.whiteEdge} must be bright pale white`);
  assert.equal(isCyanWhiteWindColor(WIND_BLADE_PALETTE.cyanBody), true);
  assert.equal(isCyanWhiteWindColor(WIND_BLADE_PALETTE.whiteEdge), true);
  assert.equal(isCyanWhiteWindColor("#ff0000"), false);
});

test("T-CHK-003 positive: unlocked 3rd ordinary attack emits cyan-white large wind blade FX and hits extended-range foe", () => {
  const g = new CampaignGame("low");
  const s = g.state;
  try {
    assert.ok(g.load(windReplay.book));
    g.start();
    assert.equal(g.journey.skills.includes("wind"), true);
    assert.equal(g.journey.windBeat, 2, "next ordinary swing is combo hit #3");
    button(g, "interact");
    assert.equal(g.journey.region, "arena");

    const ep = s.tick;
    const seen = new Set<number>();
    const events: Feedback[] = [];
    const q = windReplay.near;
    let idx = 0;
    let latest = q.changes[0];
    let prev = false;
    let foeAtRelease = { x: 0, z: 0, hpBefore: 0, hpAfter: 0 };

    for (let t = 1; t <= q.length; t++) {
      if (q.changes[idx + 1]?.[0] === t) latest = q.changes[++idx];
      const [, x, z, j] = latest;
      const l = Math.max(1, Math.hypot(x, z));
      const foeBefore = s.adds!.find((v) => v.id === q.target)!.hp;
      g.step(input({ x: x / l, z: z / l, heldAttack: !!j, edges: new Set(j && !prev ? ["attack"] : []) }));
      prev = !!j;
      for (const e of s.events) {
        if (e.tick > ep && !seen.has(e.id)) {
          seen.add(e.id);
          events.push(e);
        }
      }
      if (s.events.some((e) => e.kind === "wind-release" && e.tick === s.tick)) {
        const foe = s.adds!.find((v) => v.id === q.target)!;
        foeAtRelease = { x: foe.x, z: foe.z, hpBefore: foeBefore, hpAfter: foe.hp };
      }
    }

    const releases = events.filter((e) => e.kind === "wind-release");
    assert.equal(releases.length, 1, "3rd ordinary attack must emit exactly one wind-release");
    const w = releases[0];
    assert.equal(isCombo3WindRelease(w, true), true, "wind-release must satisfy T-CHK-003 reach & timing contract");
    assert.equal(w.radius, PLAYER_REACH.wind);
    assert.equal(w.halfAngle, PLAYER_REACH.windHalf);
    assert.equal(w.windVisualTicks, WIND_VISUAL_TICKS);

    // Confirm the extended-range enemy is strictly beyond ordinary blade reach, yet damaged by wind-contact
    const foeDist = Math.hypot(foeAtRelease.x - w.x, foeAtRelease.z - w.z);
    assert.ok(
      foeDist > ORDINARY_CUT.radius + WIND_TARGET_HULL,
      `target at ${foeDist.toFixed(3)}m must lie beyond ordinary cut reach`,
    );
    assert.ok(
      foeDist <= w.radius! + WIND_TARGET_HULL,
      `target at ${foeDist.toFixed(3)}m must lie inside extended wind-blade reach`,
    );
    const windContacts = events.filter((e) => e.kind === "wind-contact" && e.targetId === q.target);
    assert.equal(windContacts.length, 1, "extended-range foe must receive wind-contact hit");
    assert.equal(foeAtRelease.hpBefore, 21);
    assert.equal(foeAtRelease.hpAfter, 12);

    // Render via createWindInk and verify cyan-white colors + full 3.36m geometry reach
    const windInk = createWindInk();
    const rec = createRecordingInk();
    windInk.begin(w);
    windInk.draw(rec.sink, w.tick, false, false);

    assert.ok(rec.primitives.length >= 40, `expected rich wind crescent strips, got ${rec.primitives.length}`);
    const colorsOnHit = new Set(rec.primitives.map((p) => p.color));
    for (const c of colorsOnHit) {
      assert.equal(isCyanWhiteWindColor(c), true, `unexpected non-cyan-white wind color: ${c}`);
    }
    assert.equal(colorsOnHit.has(WIND_BLADE_PALETTE.cyanBody), true, "must draw vivid cyan blade body");
    assert.equal(colorsOnHit.has(WIND_BLADE_PALETTE.whiteEdge), true, "must draw bright white cutting edge");
    assert.equal(colorsOnHit.has(WIND_BLADE_PALETTE.cyanHighlight), true, "must draw cyan-white highlight");

    let maxRadius = 0;
    for (const prim of rec.primitives) {
      for (const pt of prim.points) {
        maxRadius = Math.max(maxRadius, Math.hypot(pt.x - w.x, pt.z - w.z));
      }
    }
    assert.ok(
      Math.abs(maxRadius - PLAYER_REACH.wind) < 0.02,
      `rendered wind blade outer edge (${maxRadius.toFixed(3)}m) must reach ${PLAYER_REACH.wind}m`,
    );

    // Trailing cyan-white leaves appear on subsequent frames (age >= 2) and expire cleanly at age === 24
    rec.clear();
    windInk.draw(rec.sink, w.tick + 4, false, false);
    const leafTris = rec.primitives.filter((p) => p.kind === "tri");
    assert.ok(leafTris.length > 0, "expected cyan-white trailing leaf triangles at age=4");
    for (const tri of leafTris) {
      assert.equal(isCyanWhiteWindColor(tri.color), true);
    }

    rec.clear();
    windInk.draw(rec.sink, w.tick + WIND_VISUAL_TICKS, false, false);
    assert.equal(rec.primitives.length, 0, "wind blade FX must expire cleanly after WIND_VISUAL_TICKS");
  } finally {
    g.dispose();
  }
});

test("T-CHK-003 negative: without Return Wind unlocked, 3rd ordinary attack emits zero wind FX and keeps ordinary reach", () => {
  const g = new CampaignGame("low");
  try {
    g.start();
    assert.equal(g.journey.skills.includes("wind"), false, "fresh journey does not have wind unlocked");

    const events: Feedback[] = [];
    for (let swing = 1; swing <= 3; swing++) {
      performOrdinarySwing(g, events);
    }

    const swings = events.filter((e) => e.kind === "swing" && e.source === "hero" && e.bladeActionId !== undefined);
    assert.equal(swings.length, 3, "all 3 ordinary swings must commit");
    assert.equal(events.filter((e) => e.kind === "wind-start").length, 0, "locked: zero wind-start");
    assert.equal(events.filter((e) => e.kind === "wind-release").length, 0, "locked: zero wind-release");
    assert.equal(events.filter((e) => e.kind === "wind-contact").length, 0, "locked: zero wind-contact");
    assert.equal(g.journey.windBeat, 0, "locked: windBeat stays 0");

    // Feeding every emitted event into createWindInk produces zero geometry
    const windInk = createWindInk();
    const rec = createRecordingInk();
    for (const e of events) {
      windInk.begin(e);
      windInk.draw(rec.sink, e.tick, false, false);
    }
    assert.equal(rec.primitives.length, 0, "locked: zero wind blade primitives rendered");
  } finally {
    g.dispose();
  }
});

test("T-CHK-003 negative guard: unlocked ordinary hits #1 and #2 never misfire wind blade; #3 triggers reliably", () => {
  const g = new CampaignGame("low");
  try {
    assert.ok(g.load(windReplay.book));
    g.start();
    assert.equal(g.journey.skills.includes("wind"), true);

    // Spend the pre-loaded windBeat=2 on land so we start cleanly from windBeat=0
    const warmup: Feedback[] = [];
    performOrdinarySwing(g, warmup);
    assert.equal(warmup.filter((e) => e.kind === "wind-release").length, 1);
    assert.equal(g.journey.windBeat, 0);

    // Hit #1 (0 -> 1): must NOT emit wind
    const hit1Events: Feedback[] = [];
    performOrdinarySwing(g, hit1Events);
    assert.equal(g.journey.windBeat, 1);
    assert.equal(hit1Events.filter((e) => e.kind === "wind-start" || e.kind === "wind-release").length, 0);

    // Hit #2 (1 -> 2): must NOT emit wind
    const hit2Events: Feedback[] = [];
    performOrdinarySwing(g, hit2Events);
    assert.equal(g.journey.windBeat, 2);
    assert.equal(hit2Events.filter((e) => e.kind === "wind-start" || e.kind === "wind-release").length, 0);

    // Hit #3 (2 -> 0): MUST emit wind-start + wind-release with valid land reach & cyan-white FX
    const hit3Events: Feedback[] = [];
    performOrdinarySwing(g, hit3Events);
    assert.equal(g.journey.windBeat, 0);

    const starts = hit3Events.filter((e) => e.kind === "wind-start");
    const releases = hit3Events.filter((e) => e.kind === "wind-release");
    const swing3 = hit3Events.find((e) => e.kind === "swing" && e.source === "hero" && e.bladeActionId !== undefined)!;
    assert.equal(starts.length, 1, "hit #3 must emit wind-start");
    assert.equal(releases.length, 1, "hit #3 must emit wind-release");
    assert.equal(releases[0].tick - swing3.tick, RULE.activeStart + 1);
    assert.equal(isCombo3WindRelease(releases[0], false), true);

    const windInk = createWindInk();
    const rec = createRecordingInk();
    windInk.begin(releases[0]);
    windInk.draw(rec.sink, releases[0].tick, false, false);
    assert.ok(rec.primitives.length >= 40, "hit #3 must render cyan-white wind crescent");
    assert.ok(rec.primitives.every((p) => isCyanWhiteWindColor(p.color)));
  } finally {
    g.dispose();
  }
});
