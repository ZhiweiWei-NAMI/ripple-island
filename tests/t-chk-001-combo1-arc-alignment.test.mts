import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {MossGame,pawn} from "../src/game/simulation.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {RULE,type Pawn} from "../src/game/contract.ts";
import {normalCutStyle} from "../src/game/ordinary-rhythm.ts";
import {
  ORDINARY_CUT,
  ordinaryCombo1Arc,
  ordinarySteel,
  steelPoint,
} from "../src/game/ordinary-geometry.ts";
import {ordinaryContacts} from "../src/game/ordinary-cut.ts";
import {STANDARD_CUT_BODY,STANDARD_CUT_EDGE} from "../src/game/cut-contact.ts";

await readyPhysics();

function makeHero(x:number, z:number, attackYaw:number, variant:0|1 = 0): Pawn {
  const h = pawn({x, z}, 100, attackYaw);
  h.id = "hero";
  h.attackYaw = attackYaw;
  h.variant = variant;
  h.normalCut = normalCutStyle(0); // Combo 1 = "flat"
  return h;
}

function makeTarget(x:number, z:number, id = "foe"): Pawn {
  const b = pawn({x, z}, 40, Math.PI);
  b.id = id;
  return b;
}

function sweepCombo1(g: MossGame, h: Pawn, targets: Pawn[]) {
  const hitIds = new Set<string>();
  const already = new Set<Pawn>();
  for (let age = ORDINARY_CUT.activeFirst; age <= ORDINARY_CUT.activeLast; age++) {
    const contacts = ordinaryContacts(g.state, h, age, targets, [], already);
    for (const c of contacts) {
      if (c.type === "body") {
        hitIds.add(c.who.id ?? "");
        already.add(c.who);
      }
    }
  }
  return hitIds;
}

test("T-CHK-001 positive: Combo 1 visual blade arc and real damage sector share one exact single source of truth", () => {
  assert.equal(normalCutStyle(0), "flat", "Combo 1 must map to flat ordinary cut");
  assert.equal(ORDINARY_CUT.activeFirst, RULE.activeStart);
  assert.equal(ORDINARY_CUT.activeLast, RULE.activeEnd);

  for (const variant of [0, 1] as const) {
    for (const attackYaw of [0, 0.75, -1.2]) {
      const h = makeHero(1.2, -0.8, attackYaw, variant);
      const arc = ordinaryCombo1Arc(h);

      // Verify start/end/bisector/halfAngle identity
      assert.ok(
        Math.abs(Math.abs(arc.endYaw - arc.startYaw) - arc.halfAngle * 2) < 1e-12,
        "Combo 1 sweep span must equal 2 * halfAngle with zero drift"
      );
      assert.ok(
        Math.abs((arc.startYaw + arc.endYaw) * 0.5 - arc.bisectorYaw) < 1e-12,
        "Combo 1 bisector must sit at exact midpoint of startYaw and endYaw"
      );

      // Every active frame ray from ordinarySteel (used by both pose.ts 3D blade and ordinaryContacts)
      // must start at the exact same hilt XZ, sweep within [startYaw, endYaw], and have length ORDINARY_CUT.radius
      const minYaw = Math.min(arc.startYaw, arc.endYaw);
      const maxYaw = Math.max(arc.startYaw, arc.endYaw);
      for (let age = arc.activeFirst; age <= arc.activeLast; age++) {
        const ray = ordinarySteel(h, age);
        const tip = steelPoint(ray, arc.radius);
        assert.ok(Math.abs(ray.x - arc.hiltX) < 1e-12, "visual/damage ray hilt X must match arc.hiltX");
        assert.ok(Math.abs(ray.z - arc.hiltZ) < 1e-12, "visual/damage ray hilt Z must match arc.hiltZ");
        const bladeLen = Math.hypot(tip.x - ray.x, tip.y - ray.y, tip.z - ray.z);
        assert.ok(Math.abs(bladeLen - arc.radius) < 1e-12, "blade 3D length must equal ORDINARY_CUT.radius");
        const rayYaw = Math.atan2(ray.dx, ray.dz);
        const delta = Math.atan2(Math.sin(rayYaw - arc.bisectorYaw), Math.cos(rayYaw - arc.bisectorYaw));
        assert.ok(Math.abs(delta) <= arc.halfAngle + 1e-12, `rayYaw at age=${age} must lie strictly inside halfAngle`);
        if (age === arc.activeFirst) {
          const dStart = Math.atan2(Math.sin(rayYaw - arc.startYaw), Math.cos(rayYaw - arc.startYaw));
          assert.ok(Math.abs(dStart) < 1e-12, "activeFirst ray must align 1:1 with startYaw");
        }
        if (age === arc.activeLast) {
          const dEnd = Math.atan2(Math.sin(rayYaw - arc.endYaw), Math.cos(rayYaw - arc.endYaw));
          assert.ok(Math.abs(dEnd) < 1e-12, "activeLast ray must align 1:1 with endYaw");
        }
        assert.ok(minYaw <= maxYaw);
      }
    }
  }

  // Verify visual renderer (pose.ts & FieldFX.tsx) and combat solver (ordinary-cut.ts) consume the same source
  const poseSrc = readFileSync(new URL("../src/actors/pose.ts", import.meta.url), "utf8");
  assert.match(poseSrc, /bindFlatSteel[\s\S]*ordinarySteel\(a,age\)/, "Combo 1 3D blade pose must read ordinarySteel");
  const fieldFxSrc = readFileSync(new URL("../src/fx/FieldFX.tsx", import.meta.url), "utf8");
  assert.match(fieldFxSrc, /p\.phaseT>=RULE\.activeStart&&p\.phaseT<=RULE\.activeEnd/, "Combo 1 ribbon window must match RULE.activeStart..activeEnd");
});

test("T-CHK-001 positive: grazing target collision circle on outer arc edge or side arc edge reliably registers hit", () => {
  const g = new MossGame("low");
  try {
    const h = makeHero(0, 0, 0, 0);
    const arc = ordinaryCombo1Arc(h);

    // 1. Outer-edge grazing along center ray (age = 8): target collision circle overlaps outer arc edge
    const midRay = ordinarySteel(h, 8);
    const horizCos = Math.hypot(midRay.dx, midRay.dz);
    const outerReachXZ = arc.radius * horizCos;
    const outerGrazeTangent = makeTarget(
      arc.hiltX + Math.sin(0) * (outerReachXZ + STANDARD_CUT_BODY - 0.002),
      arc.hiltZ + Math.cos(0) * (outerReachXZ + STANDARD_CUT_BODY - 0.002),
      "outer-graze"
    );

    // 2. Side-edge grazing just past startYaw: target center is outside startYaw, but its collision circle grazes the side edge
    const sideYaw = arc.startYaw;
    const ux = Math.sin(sideYaw), uz = Math.cos(sideYaw);
    // Outward normal pointing away from bisector
    const outSign = sideYaw > arc.bisectorYaw ? 1 : -1;
    const nx = outSign * uz, nz = -outSign * ux;
    const along = 1.05;
    const sideCircleGraze = makeTarget(
      arc.hiltX + ux * along + nx * (STANDARD_CUT_BODY - 0.01),
      arc.hiltZ + uz * along + nz * (STANDARD_CUT_BODY - 0.01),
      "side-circle-graze"
    );
    const sideEdgeGraze = makeTarget(
      arc.hiltX + ux * along + nx * (STANDARD_CUT_BODY + STANDARD_CUT_EDGE * 0.5),
      arc.hiltZ + uz * along + nz * (STANDARD_CUT_BODY + STANDARD_CUT_EDGE * 0.5),
      "side-edge-graze"
    );

    const hits = sweepCombo1(g, h, [outerGrazeTangent, sideCircleGraze, sideEdgeGraze]);
    assert.ok(hits.has("outer-graze"), "target grazing the Combo 1 outer arc edge must hit");
    assert.ok(hits.has("side-circle-graze"), "target whose collision circle grazes the Combo 1 side edge must hit");
    assert.ok(hits.has("side-edge-graze"), "target lightly scraping the Combo 1 paper blade side edge must hit");
  } finally {
    g.dispose();
  }
});

test("T-CHK-001 negative: targets completely outside Combo 1 radius or sweep angle strictly take 0 hits", () => {
  const g = new MossGame("low");
  try {
    const h = makeHero(0, 0, 0, 0);
    const arc = ordinaryCombo1Arc(h);

    // 1. Strictly outside outer arc radius (even after accounting for STANDARD_CUT_BODY)
    const midRay = ordinarySteel(h, 8);
    const horizCos = Math.hypot(midRay.dx, midRay.dz);
    const outerReachXZ = arc.radius * horizCos;
    const outsideRadius = makeTarget(
      arc.hiltX,
      arc.hiltZ + outerReachXZ + STANDARD_CUT_BODY + 0.03,
      "outside-radius"
    );

    // 2. Strictly outside side sweep angle (both startYaw side and endYaw side)
    const makeOutsideSide = (edgeYaw: number, id: string) => {
      const ux = Math.sin(edgeYaw), uz = Math.cos(edgeYaw);
      const outSign = edgeYaw > arc.bisectorYaw ? 1 : -1;
      const nx = outSign * uz, nz = -outSign * ux;
      const cross = STANDARD_CUT_BODY + STANDARD_CUT_EDGE + 0.05;
      return makeTarget(arc.hiltX + ux * 1.0 + nx * cross, arc.hiltZ + uz * 1.0 + nz * cross, id);
    };
    const outsideStartSide = makeOutsideSide(arc.startYaw, "outside-start-angle");
    const outsideEndSide = makeOutsideSide(arc.endYaw, "outside-end-angle");

    // 3. Behind hero
    const behindHero = makeTarget(0, -0.8, "behind-hero");

    const hits = sweepCombo1(g, h, [outsideRadius, outsideStartSide, outsideEndSide, behindHero]);
    assert.equal(hits.size, 0, `targets outside Combo 1 arc must strictly take 0 hits (unexpectedly hit: ${[...hits].join(", ")})`);
  } finally {
    g.dispose();
  }
});
