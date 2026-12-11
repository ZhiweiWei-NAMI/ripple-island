import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Vector3 } from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { RULE, WORLD, type Feedback } from "../src/game/contract.ts";
import type { SeaShot } from "../src/game/campaign-types.ts";
import type { Cmd } from "../src/game/simulation.ts";
import { isMapleDuet } from "../src/game/story-surfaces.ts";
import {
  FOX_GUST,
  MAPLE_GOLD_GUST_ENVELOPE,
  isMapleGoldGust,
  mapleGoldGustBladeContact,
  mapleGoldGustBladeDistance,
} from "../src/game/maple-gold-gust.ts";
import { createSkillInk } from "../src/fx/skill-ink.ts";
import { makeInkLines, type SkillInk } from "../src/fx/frame-ink.ts";
import { readFlair } from "../src/presentation/combat-receipts-model.ts";
import { button, input } from "./route-tools.ts";

const book = JSON.parse(
  readFileSync(
    new URL("./fixtures/earned-maple-fox-gate.json", import.meta.url),
    "utf8",
  ),
);
await readyPhysics();

const CAM_X = new Vector3(1, 0, 0),
  CAM_Y = new Vector3(0, 1, 0),
  CAM_N = new Vector3(0, 0, 1);

function enterMapleDuet() {
  const g = new CampaignGame("low");
  assert.ok(g.load(book));
  g.start();
  assert.equal(g.state.context?.id, "boss");
  button(g, "interact");
  assert.equal(isMapleDuet(g.state), true);
  assert.deepEqual([g.state.boss?.hp, g.state.adds?.[0].hp], [82, 63]);
  return g;
}

function captureGustPolys(q: SeaShot, low: boolean): Vector3[][] {
  const polys: Vector3[][] = [];
  const ink: SkillInk = {
    tri(a, b, c) {
      polys.push([a.clone(), b.clone(), c.clone()]);
    },
    quad(a, b, c, d) {
      polys.push([a.clone(), b.clone(), c.clone(), d.clone()]);
    },
  };
  createSkillInk(makeInkLines().stroke).liveShot(
    ink,
    q,
    CAM_X,
    CAM_Y,
    CAM_N,
    low,
    false,
  );
  return polys;
}

function pointInConvexPolyXZ(px: number, pz: number, poly: readonly Vector3[]) {
  let pos = false,
    neg = false;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i],
      b = poly[(i + 1) % poly.length];
    const cr = (b.x - a.x) * (pz - a.z) - (b.z - a.z) * (px - a.x);
    if (cr > 1e-12) pos = true;
    else if (cr < -1e-12) neg = true;
    if (pos && neg) return false;
  }
  return true;
}

function distanceToRenderedMeshXZ(
  px: number,
  pz: number,
  polys: readonly (readonly Vector3[])[],
) {
  let best = Infinity;
  for (const poly of polys) {
    if (pointInConvexPolyXZ(px, pz, poly)) return 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i],
        b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x,
        dz = b.z - a.z,
        l2 = dx * dx + dz * dz;
      const t =
        l2 > 0
          ? Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / l2))
          : 0;
      best = Math.min(best, Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t)));
    }
  }
  return best;
}

test("T-CHK-088 (1): Gold Fox visual wind-blade mesh and physical crescent hitbox match within <2mm across 360°, with zero air-pocket false hits", (t) => {
  const heroR = WORLD.metrics.heroRadius;
  assert.equal(heroR, 0.32);
  assert.equal(FOX_GUST.radius, 0.22);
  assert.equal(FOX_GUST.speed, 3.8);
  assert.deepEqual(FOX_GUST.offsets, [-0.12, 0.12]);

  // Envelope sanity: wider at wingtips than 0.22m, thinner along flight axis, hollow behind center.
  assert.ok(
    MAPLE_GOLD_GUST_ENVELOPE.halfSpanSide > 0.234 &&
      MAPLE_GOLD_GUST_ENVELOPE.halfSpanSide < 0.236,
  );
  assert.ok(
    MAPLE_GOLD_GUST_ENVELOPE.frontApex > 0.166 &&
      MAPLE_GOLD_GUST_ENVELOPE.frontApex < 0.169,
  );
  assert.ok(MAPLE_GOLD_GUST_ENVELOPE.centerBack > 0.055);

  const headings: readonly [number, number][] = [
    [0, FOX_GUST.speed],
    [-3.7923700778863525, -0.24068484030419776],
    [-3.740884490025067, 0.6676700025386002],
    [2.6870057685088806, -2.6870057685088806],
  ];

  let maxErrHigh = 0,
    maxErrLow = 0;
  for (const [vx, vz] of headings) {
    const q: SeaShot = {
      id: 7,
      kind: "gust",
      source: "gold-fox",
      reflected: false,
      x: -1.35,
      y: FOX_GUST.y,
      z: 0.42,
      vx,
      vz,
      radius: FOX_GUST.radius,
      ttl: 112,
    };
    assert.equal(isMapleGoldGust(q), true);
    assert.equal(isMapleGoldGust({ ...q, reflected: true }), false);
    assert.equal(isMapleGoldGust({ ...q, source: "sea-lantern" }), false);

    const hiMesh = captureGustPolys(q, false);
    const loMesh = captureGustPolys(q, true);

    for (let deg = 0; deg < 360; deg += 2) {
      const ang = (deg * Math.PI) / 180,
        ca = Math.cos(ang),
        sa = Math.sin(ang);
      const boundary = (hitFn: (x: number, z: number) => boolean) => {
        let lo = 0,
          hi = 1.0;
        for (let k = 0; k < 36; k++) {
          const mid = (lo + hi) * 0.5;
          if (hitFn(q.x + ca * mid, q.z + sa * mid)) lo = mid;
          else hi = mid;
        }
        return (lo + hi) * 0.5;
      };
      const rPhys = boundary(
        (x, z) => !!mapleGoldGustBladeContact(q, { x, z }, heroR),
      );
      const rHi = boundary(
        (x, z) => distanceToRenderedMeshXZ(x, z, hiMesh) <= heroR,
      );
      const rLo = boundary(
        (x, z) => distanceToRenderedMeshXZ(x, z, loMesh) <= heroR,
      );
      maxErrHigh = Math.max(maxErrHigh, Math.abs(rPhys - rHi));
      maxErrLow = Math.max(maxErrLow, Math.abs(rPhys - rLo));
    }
  }

  assert.ok(
    maxErrHigh < 0.0005,
    `High-quality visual vs hitbox error ${maxErrHigh}m exceeded 0.5mm`,
  );
  assert.ok(
    maxErrLow < 0.002,
    `Low-quality visual vs hitbox error ${maxErrLow}m exceeded 2.0mm`,
  );

  // Explicit air-pocket negative probes vs true blade-edge positive probes (shot travelling +Z):
  const northShot: SeaShot = {
    id: 1,
    kind: "gust",
    source: "gold-fox",
    reflected: false,
    x: 0,
    y: 0.62,
    z: 0,
    vx: 0,
    vz: FOX_GUST.speed,
    radius: FOX_GUST.radius,
    ttl: 112,
  };
  // The narrow slit between the two live folds stays air, not a hidden bridge.
  const air = { x: 0, z: 0.112 };
  const paintDistances = [false,true].map(low => distanceToRenderedMeshXZ(air.x, air.z, captureGustPolys(northShot, low)));
  assert.ok(paintDistances.every(d => d > .003), JSON.stringify(paintDistances));
  assert.equal(mapleGoldGustBladeContact(northShot, air, .001), null);
  assert.ok(Math.abs(paintDistances[0] - mapleGoldGustBladeDistance(northShot, air)) < 1e-9);
  assert.ok(Math.abs(paintDistances[1] - paintDistances[0]) < .002);

  // 1) Hollow rear crescent pocket (0.45m < legacy 0.54m circle, yet in empty air behind gold fold):
  assert.equal(mapleGoldGustBladeContact(northShot, { x: 0, z: -0.45 }, heroR), null);
  assert.ok(mapleGoldGustBladeDistance(northShot, { x: 0, z: -0.45 }) > heroR + 0.12);
  // 2) Pre-contact front air gap (0.515m < legacy 0.54m circle, yet 2.8cm ahead of leading sage crest):
  assert.equal(mapleGoldGustBladeContact(northShot, { x: 0, z: 0.515 }, heroR), null);
  // 3) Lateral outer air 5mm clear of wingtip + heroRadius (0.23486 + 0.32 = 0.55486m):
  assert.equal(mapleGoldGustBladeContact(northShot, { x: 0.56, z: 0.01 }, heroR), null);
  assert.equal(mapleGoldGustBladeContact(northShot, { x: -0.56, z: 0.01 }, heroR), null);
  // 4) True visible wingtip graze (0.548m > legacy 0.54m circle, yet overlapping rendered wingtip):
  const wingGraze = mapleGoldGustBladeContact(northShot, { x: 0.548, z: 0.015 }, heroR);
  assert.ok(wingGraze && wingGraze.distance <= heroR);
  // 5) Direct center-crest impact:
  const crestHit = mapleGoldGustBladeContact(northShot, { x: 0, z: 0.46 }, heroR);
  assert.ok(crestHit && crestHit.distance <= heroR);

  t.diagnostic(
    JSON.stringify({
      maxErrHighMm: +(maxErrHigh * 1000).toFixed(4),
      maxErrLowMm: +(maxErrLow * 1000).toFixed(4),
      envelope: MAPLE_GOLD_GUST_ENVELOPE,
    }),
  );
});

type VolleyTrialMode =
  | "stand_hit"
  | "roll_k_iframe"
  | "tide_parry"
  | "tide_block"
  | "gap_stationary"
  | "gap_walk"
  | "shift_north_hit"
  | "shift_south_hit";

function runVolleyTrial(mode: VolleyTrialMode) {
  const g = enterMapleDuet(),
    s = g.state,
    j = g.journey,
    h = s.hero;
  let fire = -1,
    hpBeforeVolley = 0;
  const keys = new Set<string>(),
    events: Feedback[] = [],
    flairs: ReturnType<typeof readFlair>[] = [],
    minBladeDist = new Map<number, number>(),
    passSides = new Map<number, number>(),
    prevAlong = new Map<number, number>();
  let hurtFrames = 0,
    dodgeIframeWhiff = false;

  try {
    for (let i = 0; i < 480 && j.region === "arena"; i++) {
      const livePre = j.projectiles.filter(
        (v) => v.source === "gold-fox" && !v.reflected,
      );
      if (fire < 0 && livePre.length === 2) {
        fire = s.tick;
        assert.equal(livePre.length, 2);
      }
      const t = fire < 0 ? -1 : s.tick - fire;
      const edges = new Set<Cmd>();

      const southApproach =
        mode === "stand_hit" ||
        mode === "roll_k_iframe" ||
        mode === "tide_parry" ||
        mode === "tide_block" ||
        mode === "shift_south_hit" ||
        mode === "gap_walk";

      if (southApproach) {
        if (t === 2) keys.add("s");
        if (t === 14) {
          keys.clear();
          keys.add("d");
        }
        if (t === 19) keys.clear();
      }
      if (mode === "shift_north_hit") {
        if (t === 2) keys.add("w");
        if (t === 16) keys.clear();
      }
      if (t === 30) hpBeforeVolley = h.hp;

      if (mode === "roll_k_iframe") {
        if (t === 55) {
          keys.add("d");
          edges.add("dodge");
        }
        if (t === 56) keys.clear();
      } else if (mode === "tide_parry") {
        if (t === 61) {
          keys.add("d");
          keys.add("l");
          edges.add("guard");
        }
        if (t === 62) keys.delete("d");
        if (t === 71) keys.delete("l");
      } else if (mode === "tide_block") {
        if (t === 45) {
          keys.add("d");
          keys.add("l");
          edges.add("guard");
        }
        if (t === 46) keys.delete("d");
        if (t === 72) keys.delete("l");
      } else if (mode === "gap_walk") {
        if (t === 42) keys.add("w");
        if (t === 54) {
          keys.clear();
          keys.add("a");
        }
        if (t === 69) keys.clear();
        if (t === 73) keys.add("d");
        if (t === 84) keys.clear();
      }
      // Note: mode === "gap_stationary" intentionally emits ZERO movement, dodge, or guard inputs.

      g.step(
        input({
          x: Number(keys.has("d")) - Number(keys.has("a")),
          z: Number(keys.has("s")) - Number(keys.has("w")),
          heldGuard: keys.has("l"),
          heldDodge: mode === "roll_k_iframe" && t === 55,
          edges,
        }),
      );

      if (fire >= 0 && t >= 0) {
        if (t >= 30 && h.phase === "hurt") hurtFrames++;
        const live = j.projectiles.filter(
          (v) => v.source === "gold-fox" && !v.reflected,
        );
        for (const q of live) {
          const d = mapleGoldGustBladeDistance(q, h);
          minBladeDist.set(q.id, Math.min(minBladeDist.get(q.id) ?? Infinity, d));
          const dx = q.x - h.x,
            dz = q.z - h.z,
            v = Math.hypot(q.vx, q.vz),
            along = (dx * q.vx + dz * q.vz) / v;
          if ((prevAlong.get(q.id) ?? along) < 0 && along >= 0) {
            passSides.set(q.id, (dz * q.vx - dx * q.vz) / v);
          }
          prevAlong.set(q.id, along);
        }
        if (t >= 30) {
          for (const e of s.events) {
            if (e.tick !== s.tick) continue;
            events.push({ ...e });
            const flair = readFlair(e, s);
            if (flair) flairs.push(flair);
            if (
              e.kind === "whiff" &&
              h.phase === "dodge" &&
              h.phaseT >= RULE.iframeFirst &&
              h.phaseT <= RULE.iframeLast
            ) {
              dodgeIframeWhiff = true;
            }
          }
        }
      }

      if (t === 85) {
        return {
          mode,
          fire,
          hpBefore: hpBeforeVolley,
          hpAfter: h.hp,
          heroEnd: { x: h.x, z: h.z },
          hurtFrames,
          dodgeIframeWhiff,
          events,
          flairs,
          minBladeDist: [...minBladeDist.values()],
          passSides: [...passSides.values()],
        };
      }
    }
    assert.fail(`Gold Fox twin volley did not complete for mode=${mode}`);
  } finally {
    g.dispose();
  }
}

test("T-CHK-088 (2 & 3): Same-spot positive vs negative control — standing unguarded drops exact 9 HP with red −9 receipt; pressing K roll or L Tide shield takes 0 damage", (t) => {
  const stand = runVolleyTrial("stand_hit");
  const roll = runVolleyTrial("roll_k_iframe");
  const parry = runVolleyTrial("tide_parry");
  const block = runVolleyTrial("tide_block");

  // Positive case: standing unguarded on the blade path drops exact 9 HP and emits red "−9" receipt.
  assert.equal(stand.hpBefore - stand.hpAfter, FOX_GUST.standardEarnedDamage);
  assert.equal(stand.hpBefore - stand.hpAfter, 9);
  assert.ok(stand.hurtFrames > 0);
  const hurtEvents = stand.events.filter(
    (e) => e.kind === "hurt" && e.sourceId === "gold-fox",
  );
  assert.equal(hurtEvents.length, 1);
  assert.deepEqual(hurtEvents[0].health, {
    owner: "hero",
    before: stand.hpBefore,
    after: stand.hpBefore - 9,
  });
  const heroDamageFlairs = stand.flairs.filter((f) => f?.who === "hero");
  assert.deepEqual(heroDamageFlairs, [
    {
      who: "hero",
      kind: "hero",
      text: "−9",
      desc: "自己受到伤害9",
    },
  ]);

  // Negative case A: pressing K (dodge roll) from the exact same spot takes 0 damage, 0 hurt frames, 0 damage flairs.
  assert.equal(roll.hpBefore, stand.hpBefore);
  assert.equal(roll.hpAfter, roll.hpBefore);
  assert.equal(roll.hurtFrames, 0);
  assert.equal(roll.dodgeIframeWhiff, true);
  assert.ok(roll.events.some((e) => e.kind === "dodge"));
  assert.ok(roll.events.some((e) => e.kind === "whiff"));
  assert.ok(!roll.events.some((e) => e.kind === "hurt" || e.health?.owner === "hero"));
  assert.equal(roll.flairs.filter((f) => f?.kind === "hero").length, 0);

  // Negative case B: Tide parry & regular guard block from the exact same spot both take 0 damage.
  assert.equal(parry.hpAfter, parry.hpBefore);
  assert.equal(parry.hurtFrames, 0);
  assert.ok(
    parry.events.some((e) => e.kind === "tide-parry") &&
      parry.events.some((e) => e.kind === "reflect") &&
      parry.events.some((e) => e.kind === "reflect-contact"),
  );
  assert.ok(parry.flairs.some((f) => f?.kind === "parry" && f.text === "弹反!"));

  assert.equal(block.hpAfter, block.hpBefore);
  assert.equal(block.hurtFrames, 0);
  assert.ok(block.events.some((e) => e.kind === "block"));
  assert.ok(block.flairs.some((f) => f?.kind === "block" && f.text === "格挡!"));

  t.diagnostic(
    JSON.stringify({
      stand: { hpBefore: stand.hpBefore, hpAfter: stand.hpAfter, flair: heroDamageFlairs[0] },
      roll: { hpBefore: roll.hpBefore, hpAfter: roll.hpAfter, dodgeIframeWhiff: roll.dodgeIframeWhiff },
      parry: { hpBefore: parry.hpBefore, hpAfter: parry.hpAfter },
      block: { hpBefore: block.hpBefore, hpAfter: block.hpAfter },
    }),
  );
});

test("T-CHK-088 (4): Centerline twin-gust gap negative control — standing or walking between the two blades without K/L takes 0 damage, while shifting left or right into either blade drops 9 HP", (t) => {
  const stationaryGap = runVolleyTrial("gap_stationary");
  const walkGap = runVolleyTrial("gap_walk");
  const northBlade = runVolleyTrial("shift_north_hit");
  const southBlade = runVolleyTrial("shift_south_hit");

  // 1) Stationary in the twin-gust centerline corridor (no K dodge, no L shield, no walk):
  // Both blades split past opposite shoulders with ~9.2cm clearance outside heroRadius (0.32m), 0 damage!
  assert.equal(stationaryGap.hpAfter, stationaryGap.hpBefore);
  assert.equal(stationaryGap.hurtFrames, 0);
  assert.equal(stationaryGap.events.length, 0);
  assert.equal(stationaryGap.passSides.length, 2);
  assert.ok(
    stationaryGap.passSides[0] * stationaryGap.passSides[1] < 0,
    `Expected opposite shoulder passes, got ${JSON.stringify(stationaryGap.passSides)}`,
  );
  assert.equal(stationaryGap.minBladeDist.length, 2);
  assert.ok(
    stationaryGap.minBladeDist.every((d) => d > WORLD.metrics.heroRadius + 0.08),
    `Expected both blades >8cm clear of hero cylinder on centerline, got ${JSON.stringify(stationaryGap.minBladeDist)}`,
  );

  // 2) Walking through the centerline gap without K/L also takes 0 damage:
  assert.equal(walkGap.hpAfter, walkGap.hpBefore);
  assert.equal(walkGap.hurtFrames, 0);
  assert.equal(walkGap.passSides.length, 2);
  assert.ok(walkGap.passSides[0] * walkGap.passSides[1] < 0);
  assert.ok(
    !walkGap.events.some((e) =>
      ["dodge", "block", "reflect", "tide-parry", "hurt"].includes(e.kind),
    ),
  );

  // 3) Shifting laterally north (-z) into the left (-0.12) blade or south (+z) into the right (+0.12) blade drops exact 9 HP with red "−9" receipt:
  for (const hitTrial of [northBlade, southBlade]) {
    assert.equal(hitTrial.hpBefore - hitTrial.hpAfter, 9);
    const hurt = hitTrial.events.filter(
      (e) => e.kind === "hurt" && e.sourceId === "gold-fox",
    );
    assert.equal(hurt.length, 1);
    assert.deepEqual(hurt[0].health, {
      owner: "hero",
      before: hitTrial.hpBefore,
      after: hitTrial.hpBefore - 9,
    });
    assert.deepEqual(
      hitTrial.flairs.filter((f) => f?.who === "hero"),
      [{ who: "hero", kind: "hero", text: "−9", desc: "自己受到伤害9" }],
    );
  }

  t.diagnostic(
    JSON.stringify({
      stationaryGap: {
        hpBefore: stationaryGap.hpBefore,
        hpAfter: stationaryGap.hpAfter,
        passSides: stationaryGap.passSides.map((v) => +v.toFixed(4)),
        minBladeDist: stationaryGap.minBladeDist.map((v) => +v.toFixed(4)),
      },
      walkGap: {
        hpBefore: walkGap.hpBefore,
        hpAfter: walkGap.hpAfter,
        passSides: walkGap.passSides.map((v) => +v.toFixed(4)),
      },
      northBlade: { hpBefore: northBlade.hpBefore, hpAfter: northBlade.hpAfter },
      southBlade: { hpBefore: southBlade.hpBefore, hpAfter: southBlade.hpAfter },
    }),
  );
});
