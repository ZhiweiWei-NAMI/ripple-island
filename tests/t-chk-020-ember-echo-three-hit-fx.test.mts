import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Vector3} from "three";
import {CampaignGame} from "../src/game/campaign.ts";
import {readyPhysics} from "../src/game/physics.ts";
import {clearReach} from "../src/game/player-reach.ts";
import {createEmberInk} from "../src/fx/ember-ink.ts";
import {EMBER_COLORS as C} from "../src/fx/ember-paper-colors.ts";
import type {Feedback,Pawn} from "../src/game/contract.ts";
import type {Cmd} from "../src/game/simulation.ts";
import type {SkillInk} from "../src/fx/skill-ink.ts";
import {button,input} from "./route-tools.ts";

await readyPhysics();

type Tri = {a:Vector3;b:Vector3;c:Vector3;col:string;alpha:number};
type InputOne = {x:number;z:number;j?:boolean;k?:boolean};

const load = (name:string) => JSON.parse(readFileSync(new URL("./fixtures/"+name, import.meta.url), "utf8"));
const books = load("earned-ember-entries.json");
const combos = load("ordinary-combo-replays.json");

const AXES = {
  X: new Vector3(1, 0, 0),
  Y: new Vector3(0, 1, 0),
  N: new Vector3(0, 0, 1),
};

function createSink() {
  const tris: Tri[] = [];
  const ink: SkillInk = {
    tri(a, b, c, col, alpha) {
      tris.push({a: a.clone(), b: b.clone(), c: c.clone(), col, alpha});
    },
    quad(a, b, c, d, col, alpha) {
      this.tri(a, b, c, col, alpha);
      this.tri(a, c, d, col, alpha);
    },
  };
  return {ink, tris};
}

function decodeTape(q: any): InputOne[] {
  let k = 0;
  return Array.from({length: q.length}, (_, i) => {
    if (q.inputChanges[k + 1]?.[0] === i + 1) k++;
    const [, x, z, j, a] = q.inputChanges[k];
    return {x, z, j: !!j, k: !!a};
  });
}

function leafGroups(tris: Tri[]): Tri[][] {
  const groups: Tri[][] = [];
  let current: Tri[] = [];
  for (const t of tris) {
    current.push(t);
    if (t.col === C.seedStem && current.filter((x) => x.col === C.seedStem).length === 2) {
      groups.push(current);
      current = [];
    }
  }
  assert.equal(current.length, 0, "every maple leaf group should end cleanly on its 2-tri gold stem");
  return groups;
}

function centroid(tris: Tri[]): Vector3 {
  const sum = new Vector3();
  let n = 0;
  for (const t of tris) {
    sum.add(t.a).add(t.b).add(t.c);
    n += 3;
  }
  return sum.multiplyScalar(1 / Math.max(1, n));
}

function minY(tris: Tri[]): number {
  let y = Infinity;
  for (const t of tris) y = Math.min(y, t.a.y, t.b.y, t.c.y);
  return y;
}

function radialDist(v: Vector3, e: Feedback): number {
  return Math.hypot(v.x - e.x, v.z - e.z);
}

test("T-CHK-020 positive: 1st & 2nd hits render clear, symmetric, non-overlapping orbiting maple leaves above hero", () => {
  const g = new CampaignGame("low");
  const fx = createEmberInk();
  try {
    assert.ok(g.load(combos.wind.book));
    g.start();
    button(g, "interact");
    assert.equal(g.journey.region, "arena");
    assert.equal(g.journey.ember, 0);

    // 0 stacks before first hit -> zero leaves
    const zeroSink = createSink();
    fx.seeds(zeroSink.ink, g.state.hero, g.journey.ember, g.state.tick, AXES, false, false);
    assert.equal(zeroSink.tris.length, 0, "0 stacks must emit zero maple leaves");

    const tape = decodeTape(combos.wind);
    let heldJ = false, heldK = false;
    let seenHit1 = false, seenHit2 = false;
    let leaf1TriCount = 0, leaf2TriCount = 0;

    for (const step of tape) {
      const len = Math.max(1, Math.hypot(step.x, step.z));
      const edges = new Set<Cmd>();
      if (step.j && !heldJ) edges.add("attack");
      if (step.k && !heldK) edges.add("dodge");
      heldJ = !!step.j;
      heldK = !!step.k;
      g.step(input({x: step.x / len, z: step.z / len, heldAttack: heldJ, heldDodge: heldK, edges}));

      for (const e of g.state.events) {
        if (e.tick !== g.state.tick) continue;
        if (e.kind === "ember-mark") fx.mark(e);
        if (e.kind === "ember-start") fx.start(e);
      }

      if (g.journey.ember === 1 && !seenHit1) {
        seenHit1 = true;
        const s1 = createSink();
        fx.seeds(s1.ink, g.state.hero, g.journey.ember, g.state.tick, AXES, false, false);
        leaf1TriCount = s1.tris.length;
        const groups = leafGroups(s1.tris);
        assert.equal(groups.length, 1, "1st hit must render exactly 1 orbiting maple leaf");
        assert.equal(groups[0][0].col, C.seedEdge, "maple leaf must carry dark outline for readability");
        assert.ok(groups[0].some((t) => t.col === C.seedSpine), "maple leaf must carry bright central spine");
        assert.ok(minY(groups[0]) > g.state.hero.y + 1.3, "1st maple leaf must sit clearly above ground and hero body");
        const c0 = centroid(groups[0]);
        assert.ok(c0.x - g.state.hero.x > 0.45, "1st maple leaf must be offset cleanly to the right flank");
      }

      if (g.journey.ember === 2 && !seenHit2) {
        seenHit2 = true;
        const s2 = createSink();
        fx.seeds(s2.ink, g.state.hero, g.journey.ember, g.state.tick, AXES, false, false);
        leaf2TriCount = s2.tris.length;
        const groups = leafGroups(s2.tris);
        assert.equal(groups.length, 2, "2nd hit must render exactly 2 orbiting maple leaves");
        for (const grp of groups) {
          assert.equal(grp[0].col, C.seedEdge);
          assert.ok(grp.some((t) => t.col === C.seedSpine));
          assert.ok(minY(grp) > g.state.hero.y + 1.3, "both maple leaves must sit clearly above ground and hero body");
        }
        const c0 = centroid(groups[0]);
        const c1 = centroid(groups[1]);
        assert.ok(c0.x - g.state.hero.x > 0.45, "leaf 1 sits on +X flank");
        assert.ok(c1.x - g.state.hero.x < -0.45, "leaf 2 sits on -X flank");
        assert.ok(c0.distanceTo(c1) > 1.0, "the 2 orbiting maple leaves must be well separated without overlap");
      }
    }

    assert.ok(seenHit1 && seenHit2, "replay must reach both 1-stack and 2-stack ember states");
    assert.equal(leaf2TriCount, leaf1TriCount * 2, "2nd hit doubles leaf geometry cleanly");
  } finally {
    g.dispose();
  }
});

test("T-CHK-020 positive: 3rd hit detonates radially expanding fire-ring shockwave synchronized with AoE radius and sparks", () => {
  const g = new CampaignGame("low");
  const fx = createEmberInk();
  try {
    assert.ok(g.load(combos.wind.book));
    g.start();
    button(g, "interact");

    const tape = decodeTape(combos.wind);
    let heldJ = false, heldK = false;
    let detonation: Feedback | null = null;
    let emberContactOnDetonation = 0;

    for (const step of tape) {
      const len = Math.max(1, Math.hypot(step.x, step.z));
      const edges = new Set<Cmd>();
      if (step.j && !heldJ) edges.add("attack");
      if (step.k && !heldK) edges.add("dodge");
      heldJ = !!step.j;
      heldK = !!step.k;
      g.step(input({x: step.x / len, z: step.z / len, heldAttack: heldJ, heldDodge: heldK, edges}));

      for (const e of g.state.events) {
        if (e.tick !== g.state.tick) continue;
        if (e.kind === "ember-mark") fx.mark(e);
        if (e.kind === "ember-start") {
          fx.start(e);
          detonation = e;
          assert.equal(g.journey.ember, 0, "3rd hit detonation must immediately reset journey.ember to 0");
        }
        if (e.kind === "ember-contact" && detonation && e.tick === detonation.tick) {
          emberContactOnDetonation++;
        }
      }
      if (detonation) break;
    }

    assert.ok(detonation, "3rd ordinary hit must emit ember-start detonation");
    const R = detonation.radius!;
    assert.equal(R, 3, "arena Ember Echo detonation radius must match combat AoE range (3.0)");
    assert.ok(emberContactOnDetonation >= 1, "3rd hit detonation must deal AoE ember-contact damage on the same tick");

    // Measure radial shockwave expansion across early ticks (age = 0, 4, 9)
    const shockCrestRadii: number[] = [];
    const sparkRadii: number[] = [];
    let detonationTriPeak = 0;

    for (const age of [0, 4, 9]) {
      const sink = createSink();
      fx.wave(sink.ink, detonation.tick + age, false, false);
      detonationTriPeak = Math.max(detonationTriPeak, sink.tris.length);

      // Every single emitted vertex must strictly respect actual AoE radius R and cover occlusion
      for (const t of sink.tris) {
        for (const v of [t.a, t.b, t.c]) {
          const d = radialDist(v, detonation);
          if (d > 1e-6) {
            const reach = clearReach(detonation, (v.x - detonation.x) / d, (v.z - detonation.z) / d, R, detonation.skillCoverMask ?? 0);
            assert.ok(d <= R + 2e-9, `wave vertex d=${d} must not exceed true AoE radius R=${R}`);
            assert.ok(d <= reach + 3e-9, `wave vertex d=${d} must respect cover occlusion reach=${reach}`);
          }
        }
      }

      // Inner shockwave crest uses C.tip (#ffe08a) at y ≈ e.y - 0.045 + 0.064 (ground-hugging band vs elevated petals)
      const isShockCrest = (t: Tri) => t.col === C.tip && Math.abs(t.a.y - (detonation!.y - 0.045 + 0.064)) < 1e-4 && Math.abs(t.b.y - (detonation!.y - 0.045 + 0.064)) < 1e-4;
      const shockTris = sink.tris.filter(isShockCrest);
      assert.ok(shockTris.length > 0, `age=${age} must render bright shockwave crest triangles`);
      const avgShockR = shockTris.reduce((acc, t) => acc + radialDist(t.a, detonation!), 0) / shockTris.length;
      shockCrestRadii.push(avgShockR);

      // Outward spark burst uses C.spark (#ffd078)
      const sparks = sink.tris.filter((t) => t.col === C.spark);
      assert.ok(sparks.length > 0, `age=${age} must emit fiery spark burst triangles`);
      const avgSparkR = sparks.reduce((acc, t) => acc + radialDist(t.a, detonation!), 0) / sparks.length;
      sparkRadii.push(avgSparkR);
    }

    assert.ok(
      shockCrestRadii[0] < shockCrestRadii[1] && shockCrestRadii[1] < shockCrestRadii[2],
      `shockwave ring must expand monotonically outward (got ${shockCrestRadii.map((n) => n.toFixed(2)).join(" -> ")})`
    );
    assert.ok(shockCrestRadii[0] < R * 0.45, "shockwave starts near detonation core");
    assert.ok(shockCrestRadii[2] > R * 0.80, "shockwave sweeps out to the real AoE rim");
    assert.ok(
      sparkRadii[2] > sparkRadii[0],
      `sparks must burst outward radially (got ${sparkRadii[0].toFixed(2)} -> ${sparkRadii[2].toFixed(2)})`
    );

    // Finisher visual impact must be dramatically stronger than 2-leaf buildup
    const twoLeafSink = createSink();
    fx.seeds(twoLeafSink.ink, g.state.hero, 2, detonation.tick, AXES, false, false);
    assert.ok(detonationTriPeak > twoLeafSink.tris.length * 4, "3rd-hit fire-ring detonation must have far richer visual impact than buildup leaves");

    // Reduced-motion (calm=true) preserves outer boundary semantics without flying sparks or rapid shockwave
    const calmSink = createSink();
    fx.wave(calmSink.ink, detonation.tick + 2, false, true);
    assert.ok(calmSink.tris.some((t) => t.col === C.soot), "reduced motion retains true fire-ring outer rim");
    assert.equal(calmSink.tris.filter((t) => t.col === C.spark).length, 0, "reduced motion omits flying sparks");
    assert.equal(
      calmSink.tris.filter((t) => t.col === C.tip && Math.abs(t.a.y - (detonation!.y - 0.045 + 0.064)) < 1e-4 && Math.abs(t.b.y - (detonation!.y - 0.045 + 0.064)) < 1e-4).length,
      0,
      "reduced motion omits fast-expanding inner shockwave"
    );
  } finally {
    g.dispose();
  }
});

test("T-CHK-020 negative: whiffed swings do not stack or detonate, and post-detonation leaves cleanly clear to zero", () => {
  const g = new CampaignGame("low");
  const fx = createEmberInk();
  try {
    assert.ok(g.load(combos.wind.book));
    g.start();
    button(g, "interact");

    // Run a backward-air-cut whiff replay from fixture (facing away from enemy)
    const whiffTape = decodeTape(combos.wind);
    for (let i = 176; i < whiffTape.length; i++) whiffTape[i] = {x: i < 188 ? -1 : 0, z: 0, j: i === 176};
    let heldJ = false, heldK = false;
    let startsBeforeWhiff = 0;

    for (const step of whiffTape) {
      const len = Math.max(1, Math.hypot(step.x, step.z));
      const edges = new Set<Cmd>();
      if (step.j && !heldJ) edges.add("attack");
      if (step.k && !heldK) edges.add("dodge");
      heldJ = !!step.j;
      heldK = !!step.k;
      g.step(input({x: step.x / len, z: step.z / len, heldAttack: heldJ, heldDodge: heldK, edges}));
      for (const e of g.state.events) {
        if (e.tick !== g.state.tick) continue;
        if (e.kind === "ember-start") startsBeforeWhiff++;
      }
    }

    assert.equal(startsBeforeWhiff, 0, "whiffed swings must never trigger false fire-ring detonation");
    assert.equal(g.journey.ember, 2, "whiffed swing after 2 stacks must preserve 2 stacks without falsely spending or stacking");

    // Now test clean post-detonation zero-residue guard on createEmberInk
    const hero: Pawn = {
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, attackYaw: 0,
      hp: 100, maxHp: 100, grounded: true, phase: "idle", phaseT: 0, phaseDuration: 1,
      progress: 0, actionId: 1, invuln: 0, poise: 0,
    };
    const mark3: Feedback = {
      id: 10, tick: 200, epoch: 1, kind: "ember-mark", source: "hero", target: "hero",
      x: 0, y: 0, z: 0, nx: 0, nz: 1, variant: 0, originCutActionId: 7,
      emberMark: {count: 3, via: "ordinary", targetId: "moss-king"},
    };
    const start3: Feedback = {
      id: 11, tick: 200, epoch: 1, kind: "ember-start", source: "hero", target: "world",
      x: 0, y: 0.045, z: 0, nx: 0, nz: 1, variant: 0, radius: 3, halfAngle: Math.PI,
      skillCoverMask: 0, originCutActionId: 7,
      emberMark: {count: 3, via: "ordinary", targetId: "moss-king"},
    };
    fx.mark(mark3);
    fx.start(start3);

    // After spent-mark window (age >= 9) and fire-ring window (age >= 20), zero ghost leaves and zero ring triangles
    const afterLeaves = createSink();
    fx.seeds(afterLeaves.ink, hero, 0, 209, AXES, false, false);
    assert.equal(afterLeaves.tris.length, 0, "after 3rd-hit detonation expires, zero ghost maple leaves may remain");

    const afterWave = createSink();
    fx.wave(afterWave.ink, 220, false, false);
    assert.equal(afterWave.tris.length, 0, "after fire-ring duration expires, zero fire-ring geometry may remain");
  } finally {
    g.dispose();
  }
});
