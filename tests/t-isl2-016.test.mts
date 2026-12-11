import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CampaignGame } from "../src/game/campaign.ts";
import { RULE, WORLD } from "../src/game/contract.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { readReceipt } from "../src/game/pickup-receipt.ts";
import { grantSeal } from "../src/game/progression.ts";
import { parseDiary } from "../src/game/save.ts";
import { createSealLessonReader, createTideLessonGate } from "../src/presentation/ember-lesson-gate.ts";
import { learnedAction } from "../src/presentation/learned-action.ts";
import { PICKUP_FLIGHT_MS, PICKUP_HOLD_MS } from "../src/presentation/pickup-flow.ts";
import { pocketGoalTitle } from "../src/presentation/quest-pocket-title.ts";
import { MOON_NEXT_GOAL, WalkNotes, nextIsland, objective } from "../src/presentation/quest.ts";
import { TIDE_PARRY_WINDOW_FRAMES, tideLessonCopy } from "../src/presentation/tide-lesson-model.ts";
import { button, fight, goSite, input, route } from "./route-tools.ts";

await readyPhysics();
const oneSealGate = JSON.parse(
  readFileSync(new URL("./fixtures/earned-one-seal-crab-king-gate.json", import.meta.url), "utf8"),
);
const delay = Math.ceil((PICKUP_HOLD_MS + PICKUP_FLIGHT_MS) * 60 / 1000) + 1;
const steps = (g: CampaignGame, n: number) => {
  for (let i = 0; i < n; i++) g.step(input());
};

test("T-ISL2-016 positive: defeating crab-king unlocks 2nd seal (月贝印), tide skill (潮盾) with block/<9f parry lesson, points quest to 紫钟岛, and persists across reload", (t) => {
  const g = new CampaignGame("low");
  const notes = new WalkNotes();
  try {
    assert.ok(g.load(oneSealGate));
    g.start();
    const s = g.state;
    const j = g.journey;
    const lesson = createSealLessonReader(s);
    const q = (mode: "keys" | "touch" | "pad" = "keys") => objective(s, mode, notes)!;

    assert.deepEqual(j.keys, ["morning-moss"]);
    assert.deepEqual(j.skills, ["wind"]);
    assert.equal(nextIsland(j), "moon-shell");
    assert.equal(s.context?.id, "boss");
    assert.equal(lesson(), null);

    // Enter moon-shell boss arena and defeat crab-king
    button(g, "interact");
    assert.equal(j.region, "arena");
    assert.equal(j.encounter, "boss");
    assert.equal(s.boss?.id, "crab-king");
    fight(g);

    assert.equal(s.boss?.hp, 0);
    assert.equal(s.defeated, true);
    assert.ok(j.clears.includes("moon-shell"));
    assert.equal(j.keys.length, 1);
    assert.equal(j.skills.includes("tide"), false);
    assert.equal(q().id, "claim:moon-shell");
    assert.equal(lesson(), null);

    const deadTick = s.tick;
    const cashBefore = j.crystals;
    steps(g, 45);
    route(g, WORLD.arena.reward, 0.28);
    assert.equal(s.context?.id, "reward");
    assert.equal(lesson(), null);

    // Claim the 2nd seal (月贝印) and unlock tide (潮盾)
    const revBefore = g.saveRevision;
    button(g, "interact");
    const claimTick = s.tick;
    assert.equal(g.saveRevision, revBefore + 1);
    assert.equal(s.claimed, true);
    assert.deepEqual(j.keys, ["morning-moss", "moon-shell"]);
    assert.deepEqual(j.skills, ["wind", "tide"]);
    assert.equal(j.crystals, cashBefore + 8);
    assert.deepEqual(readReceipt(s)?.lines, [
      { item: { kind: "seal", island: "moon-shell" }, quantity: 1 },
      { item: { kind: "crystal" }, quantity: 8 },
    ]);

    // Lesson popup timing & one-shot idempotency
    assert.equal(lesson(), null, "waits for visible pickup receipt flight");
    g.pause(true);
    steps(g, delay + 2);
    assert.equal(s.tick, claimTick);
    assert.equal(lesson(), null, "never opens while paused");
    g.pause(false);
    steps(g, delay - 1);
    assert.equal(lesson(), null);
    g.step(input());
    assert.equal(lesson(), "tide");
    const unfoldedTick = s.tick;
    assert.equal(lesson(), null, "opens strictly once");

    // Verify TideLesson copy & learnedAction cover 月贝印, 潮盾, 长按举盾格挡, <9 帧完美弹反, and 紫钟岛
    assert.equal(TIDE_PARRY_WINDOW_FRAMES, RULE.parry);
    assert.equal(TIDE_PARRY_WINDOW_FRAMES, 9);
    for (const mode of ["keys", "touch", "pad"] as const) {
      const copy = tideLessonCopy(mode, j.skills);
      assert.match(copy.eyebrow, /月贝印/);
      assert.equal(copy.title, "潮盾");
      assert.match(copy.lead, /长按.*潮盾/);
      assert.match(copy.lead, /<9 帧/);
      assert.match(copy.lead, /完美弹反/);
      assert.match(copy.holdTitle, /长按举盾格挡/);
      assert.match(copy.holdDetail, /长按/);
      assert.match(copy.parryTitle, /<9 帧完美弹反/);
      assert.match(copy.parryDetail, /<9 帧/);
      assert.match(copy.nextTitle, /紫钟岛/);
      assert.match(copy.nextDetail, /紫钟岛/);
      const learned = learnedAction("tide", mode, j);
      assert.match(learned, /长按.*举盾格挡/);
      assert.match(learned, /<9 帧.*完美弹反/);
    }

    // Verify unlocked tide shield actually enters guard phase on hold
    g.step(input({ edges: new Set(["guard"]), heldGuard: true }));
    assert.equal(s.hero.phase, "guard");
    g.step(input({ heldGuard: false }));

    // Verify quest bar automatically points to 紫钟岛 from arena -> land -> sea
    assert.equal(nextIsland(j), "purple-bell");
    assert.equal(q().id, "exit:moon-shell");
    assert.equal(q().title, MOON_NEXT_GOAL);
    assert.match(q().title, /紫钟岛/);
    assert.match(q().instruction, /西侧双灯.*紫钟岛/);
    assert.equal(pocketGoalTitle(q("touch")), "回岛→紫钟岛");

    // Save & reload persistence check (still no duplicate popup)
    const saved = parseDiary(JSON.stringify(g.diary()));
    assert.ok(saved);
    const reload = new CampaignGame("low");
    try {
      assert.ok(reload.load(saved));
      reload.start();
      const reloadReader = createSealLessonReader(reload.state);
      steps(reload, delay + 5);
      assert.equal(reloadReader(), null);
      assert.equal(readReceipt(reload.state), null);
      assert.deepEqual(reload.journey.keys, ["morning-moss", "moon-shell"]);
      assert.deepEqual(reload.journey.skills, ["wind", "tide"]);
      assert.equal(reload.journey.crystals, cashBefore + 8);
      assert.equal(nextIsland(reload.journey), "purple-bell");
      assert.equal(objective(reload.state, "keys", new WalkNotes())?.id, "moon-shell:dock");
      assert.equal(objective(reload.state, "keys", new WalkNotes())?.title, "回码头，去紫钟岛");
    } finally {
      reload.dispose();
    }

    // Exit arena -> moon-shell land -> board boat -> sea quest points to purple-bell
    route(g, WORLD.arena.exit, 0.32);
    button(g, "interact");
    assert.equal(j.region, "land");
    assert.equal(q().id, "moon-shell:dock");
    assert.equal(q().title, "回码头，去紫钟岛");

    goSite(g, "dock");
    button(g, "interact");
    steps(g, 35);
    assert.equal(j.region, "sea");
    assert.equal(q().id, "sail:purple-bell");
    assert.equal(q().title, "靠泊紫钟岛");
    assert.equal(q().island, "purple-bell");

    t.diagnostic(
      JSON.stringify({
        deadTick,
        claimTick,
        unfoldedTick,
        parryWindowFrames: TIDE_PARRY_WINDOW_FRAMES,
        keys: j.keys,
        skills: j.skills,
        crystals: j.crystals,
        nextIsland: nextIsland(j),
      }),
    );
  } finally {
    g.dispose();
  }
});

test("T-ISL2-016 negative: before defeating crab-king, 月贝印 and 潮盾 stay locked and quest does not skip to 紫钟岛", () => {
  const g = new CampaignGame("low");
  const notes = new WalkNotes();
  try {
    assert.ok(g.load(oneSealGate));
    g.start();
    const s = g.state;
    const j = g.journey;
    const tideGate = createTideLessonGate(s);

    // Enter boss arena without defeating crab-king
    button(g, "interact");
    assert.equal(s.boss?.id, "crab-king");
    assert.ok((s.boss?.hp ?? 0) > 0);
    assert.equal(s.defeated, false);

    // Attempting to claim seal early fails
    const cashBefore = j.crystals;
    assert.equal(grantSeal(j, "moon-shell"), false);
    assert.deepEqual(j.keys, ["morning-moss"]);
    assert.deepEqual(j.skills, ["wind"]);
    assert.equal(j.crystals, cashBefore);
    assert.equal(s.claimed, false);
    assert.equal(nextIsland(j), "moon-shell");
    assert.equal(objective(s, "keys", notes)?.id, "boss-fight:moon-shell");

    // Holding guard while tide is locked must not raise shield
    g.step(input({ edges: new Set(["guard"]), heldGuard: true }));
    assert.notEqual(s.hero.phase, "guard");

    steps(g, delay + 2);
    assert.equal(tideGate(), false);
  } finally {
    g.dispose();
  }
});

test("T-ISL2-016 negative: duplicate claim, fresh mount, and boss arena revisit never double-grant, replay popup, or reset quest", () => {
  const g = new CampaignGame("low");
  const notes = new WalkNotes();
  try {
    assert.ok(g.load(oneSealGate));
    g.start();
    const s = g.state;
    const j = g.journey;
    const lesson = createSealLessonReader(s);

    button(g, "interact");
    fight(g);
    steps(g, 45);
    route(g, WORLD.arena.reward, 0.28);
    button(g, "interact");
    const crystalsAfterFirst = j.crystals;
    const claimsAfterFirst = s.events.filter((e) => e.kind === "claim").length;
    assert.equal(claimsAfterFirst, 1);

    // Consume the one-shot popup
    steps(g, delay);
    assert.equal(lesson(), "tide");
    assert.equal(lesson(), null);

    // Duplicate altar interaction & direct grantSeal call must be no-ops
    button(g, "interact");
    assert.equal(grantSeal(j, "moon-shell"), false);
    assert.deepEqual(j.keys, ["morning-moss", "moon-shell"]);
    assert.deepEqual(j.skills, ["wind", "tide"]);
    assert.equal(j.crystals, crystalsAfterFirst);
    assert.equal(s.events.filter((e) => e.kind === "claim").length, 1);
    assert.equal(lesson(), null);
    assert.equal(createSealLessonReader(s)(), null, "fresh mount must not replay consumed receipt");

    // Exit and re-enter moon-shell boss gate: must not reset clears/keys/skills or re-open popup
    route(g, WORLD.arena.exit, 0.32);
    button(g, "interact");
    assert.equal(j.region, "land");
    goSite(g, "boss");
    button(g, "interact");
    assert.equal(j.region, "arena");
    assert.equal(s.defeated, true);
    assert.equal(s.claimed, true);
    steps(g, delay + 2);
    assert.equal(lesson(), null);
    assert.deepEqual(j.keys, ["morning-moss", "moon-shell"]);
    assert.deepEqual(j.skills, ["wind", "tide"]);
    assert.equal(j.crystals, crystalsAfterFirst);
    assert.equal(nextIsland(j), "purple-bell");
    assert.equal(objective(s, "keys", notes)?.id, "exit:moon-shell");
    assert.equal(objective(s, "keys", notes)?.title, MOON_NEXT_GOAL);
  } finally {
    g.dispose();
  }
});
