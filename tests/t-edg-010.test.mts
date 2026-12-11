import test from "node:test";
import assert from "node:assert/strict";
import { readyPhysics } from "../src/game/physics.ts";
import { CampaignGame } from "../src/game/campaign.ts";
import { validDiary, type Frame } from "../src/game/simulation.ts";
import { savedJourney } from "../src/game/campaign-save.ts";
import { OUTER, type OuterId } from "../src/game/campaign-types.ts";
import { ARCHIPELAGO, dist, siteOf, walkable } from "../src/islands/world.ts";
import {
  CAMP_FADE_IN_TICKS,
  CAMP_FADE_OUT_TICKS,
  CAMP_RESPAWN_GUARD_TICKS,
  advanceCampFadeIn,
  campFadeInOpacity,
  campFadeOutOpacity,
  selectCampRespawnTarget,
} from "../src/game/camp-respawn.ts";
import { hud, sampleHUD } from "../src/game/ui-store.ts";

await readyPhysics();

const idleFrame = (): Frame => ({
  x: 0,
  z: 0,
  run: false,
  heldAttack: false,
  heldGuard: false,
  heldDodge: false,
  edges: new Set(),
});

function stepN(g: CampaignGame, n: number, f: Frame = idleFrame()) {
  for (let i = 0; i < n; i++) g.step(f);
}

/** Build a valid campaign diary positioned on a given outer island with rich progress to verify preservation. */
function makeIslandDiary(island: OuterId, pos: { x: number; z: number }) {
  const g = new CampaignGame("low");
  const d = g.diary();
  const j = d.journey!;
  const idx = OUTER.indexOf(island);
  const prior = OUTER.slice(0, idx);
  const skillOrder = ["wind", "tide", "break", "ember", "glide"] as const;

  j.island = island;
  j.region = "land";
  j.travel = "foot";
  j.visited = [...new Set(["morning-moss", ...prior, island])];
  j.clears = [...prior];
  j.keys = [...prior];
  j.skills = skillOrder.slice(0, prior.length);
  j.gathered = [...new Set(["morning-moss", island])];
  j.materials["morning-moss"] = 5;
  j.materials[island] = 7;
  j.crystals = 42;
  j.flags = [
    "trade:0",
    `puzzle:${island}`,
    ...(island === "purple-bell" ? ["purple-wall-open"] : []),
    ...(island === "red-maple" ? ["sugar:red-maple"] : []),
  ];
  j.puzzles[island] = island === "purple-bell" ? 3 : 1;
  j.tradeStep = Math.min(idx + 1, 5);
  j.boat = { ...ARCHIPELAGO[island].dock.water, yaw: ARCHIPELAGO[island].dock.yaw, speed: 0 };

  d.hero.x = pos.x;
  d.hero.z = pos.z;
  d.hero.hp = 60;
  d.hero.stamina = 40;
  d.tea = 0;

  assert.equal(savedJourney(j), true, `fixture journey for ${island} must be valid`);
  assert.equal(validDiary(d), true, `fixture diary for ${island} must be valid`);
  return d;
}

test("T-EDG-010 positive 1: all 5 outer islands recover smoothly to nearest bench/dock with full vitals, preserved progress, and clean fade-in", () => {
  for (const island of OUTER) {
    const bossSite = siteOf(island, "boss")!;
    assert.ok(bossSite, `${island} must have a boss site`);
    const diaryBefore = makeIslandDiary(island, { x: bossSite.x, z: bossSite.z });

    const g = new CampaignGame("low");
    assert.equal(g.load(diaryBefore), true, `load diary on ${island}`);
    g.start();

    // Enter boss arena via real interact edge at boss gate
    g.step({ ...idleFrame(), edges: new Set(["interact"]) });
    assert.equal(g.journey.region, "arena", `${island}: should enter arena`);

    // Snapshot progress before KO
    const materialsBefore = structuredClone(g.journey.materials);
    const gatheredBefore = [...g.journey.gathered];
    const crystalsBefore = g.journey.crystals;
    const flagsBefore = [...g.journey.flags];
    const puzzlesBefore = structuredClone(g.journey.puzzles);
    const keysBefore = [...g.journey.keys];
    const clearsBefore = [...g.journey.clears];
    const skillsBefore = [...g.journey.skills];

    const expectedTarget = selectCampRespawnTarget(island, { x: bossSite.x, z: bossSite.z }, g.journey.flags);
    assert.equal(expectedTarget.island, island);
    assert.equal(walkable(island, expectedTarget, 0.32, g.journey.flags), true);

    // Deplete hero HP & stamina and set residual combat state
    g.state.hero.hp = 0;
    g.state.hero.stamina = 5;
    g.state.hero.hitFlash = 0.2;
    g.journey.ember = 2;
    g.tea = 0;

    // Step 1 tick: enters dead phase & starts fade-out
    stepN(g, 1);
    assert.equal(g.state.hero.phase, "dead", `${island}: should enter dead phase`);
    assert.equal(g.state.campReturn?.phase, "fade-out", `${island}: fade-out should start`);
    const midTick = Math.floor(CAMP_FADE_OUT_TICKS / 2);
    stepN(g, midTick);
    assert.ok(
      (g.state.campReturn?.opacity ?? 0) > 0.2 && (g.state.campReturn?.opacity ?? 0) < 0.9,
      `${island}: fade-out opacity should rise smoothly (got ${g.state.campReturn?.opacity})`,
    );

    // Complete fade-out -> relocates to camp & starts fade-in
    stepN(g, CAMP_FADE_OUT_TICKS - midTick + 1);
    assert.equal(g.journey.island, island, `${island}: must remain on current island`);
    assert.equal(g.journey.region, "land", `${island}: must return to land`);
    assert.equal(g.journey.travel, "foot", `${island}: must return on foot`);
    assert.equal(g.state.hero.phase, "idle", `${island}: hero must recover to idle`);
    assert.equal(g.state.hero.hp, g.state.hero.maxHp, `${island}: HP must be full`);
    assert.equal(g.state.hero.stamina, g.state.hero.maxStamina, `${island}: stamina must be full`);
    assert.equal(g.tea, g.journey.teaMax, `${island}: tea must be refilled`);
    assert.equal(g.state.hero.hitFlash, 0, `${island}: hitFlash cleared`);
    assert.equal(g.journey.ember, 0, `${island}: ember state cleared`);
    assert.equal(g.journey.projectiles.length, 0, `${island}: projectiles cleared`);

    const dCamp = dist(g.state.hero, expectedTarget);
    assert.ok(dCamp < 0.25, `${island}: hero should be at nearest camp (${expectedTarget.label}), dist=${dCamp}`);
    assert.equal(walkable(island, g.state.hero, 0.32, g.journey.flags), true, `${island}: camp pos must be walkable`);

    // Fade-in must be active right after respawn, then strictly reach 0 & clear
    assert.equal(g.state.campReturn?.phase, "fade-in", `${island}: fade-in should begin after relocate`);
    sampleHUD(g, "keys");
    assert.ok(hud.getState().campFade > 0.5, `${island}: HUD campFade should reflect fade-in start`);

    stepN(g, CAMP_FADE_IN_TICKS + 2);
    assert.equal(g.state.campReturn, undefined, `${island}: campReturn must clear completely (no black screen)`);
    sampleHUD(g, "keys");
    assert.equal(hud.getState().campFade, 0, `${island}: HUD campFade must reach 0`);

    // Verify all progress/resources/puzzles preserved
    assert.deepEqual(g.journey.materials, materialsBefore, `${island}: materials preserved`);
    assert.deepEqual(g.journey.gathered, gatheredBefore, `${island}: gathered preserved`);
    assert.equal(g.journey.crystals, crystalsBefore, `${island}: crystals preserved`);
    assert.deepEqual(g.journey.flags, flagsBefore, `${island}: flags preserved`);
    assert.deepEqual(g.journey.puzzles, puzzlesBefore, `${island}: puzzles preserved`);
    assert.deepEqual(g.journey.keys, keysBefore, `${island}: keys preserved`);
    assert.deepEqual(g.journey.clears, clearsBefore, `${island}: clears preserved`);
    assert.deepEqual(g.journey.skills, skillsBefore, `${island}: skills preserved`);

    // Verify save/load round-trip does not lose data or re-trigger death
    const saved = g.diary();
    assert.equal(validDiary(saved), true, `${island}: post-respawn diary valid`);
    assert.equal(savedJourney(saved.journey), true, `${island}: post-respawn journey valid`);
    assert.equal(saved.hero.hp, 100);
    const reloaded = new CampaignGame("low");
    assert.equal(reloaded.load(saved), true, `${island}: post-respawn diary loads cleanly`);
    assert.equal(reloaded.state.campReturn, undefined);
    assert.equal(reloaded.state.hero.hp, 100);
    assert.deepEqual(reloaded.journey.materials, materialsBefore);
    assert.deepEqual(reloaded.journey.flags, flagsBefore);
  }
});

test("T-EDG-010 positive 2: chooses dock camp when closer to dock and rest bench when closer to bench", () => {
  const island: OuterId = "morning-moss";
  const dock = ARCHIPELAGO[island].dock.land;
  const rest = siteOf(island, "rest")!;

  const nearDock = selectCampRespawnTarget(island, dock, []);
  assert.equal(nearDock.kind, "dock");
  assert.equal(nearDock.island, island);
  assert.ok(dist(nearDock, dock) < 0.05);

  const nearRest = selectCampRespawnTarget(island, rest, []);
  assert.equal(nearRest.kind, "rest");
  assert.equal(nearRest.island, island);
  assert.ok(dist(nearRest, rest) < 0.05);

  // Also test on-land death near dock actually relocates to dock camp with full status
  const g = new CampaignGame("low");
  assert.equal(g.load(makeIslandDiary(island, dock)), true);
  g.start();
  g.state.hero.hp = 0;
  stepN(g, CAMP_FADE_OUT_TICKS + CAMP_FADE_IN_TICKS + 4);
  assert.equal(g.journey.island, island);
  assert.ok(dist(g.state.hero, dock) < 0.25, "near-dock KO should recover to dock camp");
  assert.equal(g.state.hero.hp, 100);
  assert.equal(g.state.campReturn, undefined);
});

test("T-EDG-010 positive 3: mid-death diary save lands safely at camp with full vitals and no black screen on reload", () => {
  const island: OuterId = "purple-bell";
  const bossSite = siteOf(island, "boss")!;
  const g = new CampaignGame("low");
  assert.equal(g.load(makeIslandDiary(island, bossSite)), true);
  g.start();
  g.step({ ...idleFrame(), edges: new Set(["interact"]) });
  assert.equal(g.journey.region, "arena");

  g.state.hero.hp = 0;
  stepN(g, 15);
  assert.equal(g.state.hero.phase, "dead");
  assert.equal(g.state.campReturn?.phase, "fade-out");

  // Save mid-fade-out
  const midSave = g.diary();
  assert.equal(validDiary(midSave), true);
  assert.equal(savedJourney(midSave.journey), true);
  assert.equal(midSave.journey!.region, "land");
  assert.equal(midSave.hero.hp, 100);
  assert.equal(midSave.hero.stamina, 100);
  assert.equal(midSave.tea, midSave.journey!.teaMax);

  const g2 = new CampaignGame("low");
  assert.equal(g2.load(midSave), true);
  assert.equal(g2.state.campReturn, undefined);
  assert.equal(g2.state.hero.phase, "idle");
  assert.equal(g2.state.hero.hp, 100);
  assert.equal(g2.journey.island, island);
  assert.equal(walkable(island, g2.state.hero, 0.32, g2.journey.flags), true);
});

test("T-EDG-010 negative 1: repeated zero-HP triggers and hits during dead phase do not double-penalize or lock into a black screen", () => {
  const island: OuterId = "red-maple";
  const bossSite = siteOf(island, "boss")!;
  const g = new CampaignGame("low");
  const d = makeIslandDiary(island, bossSite);
  d.journey!.assist = true;
  d.journey!.blessing = 0;
  assert.equal(g.load(d), true);
  g.start();

  // Enter boss arena
  g.step({ ...idleFrame(), edges: new Set(["interact"]) });
  assert.equal(g.journey.region, "arena");
  const crystalsBefore = g.journey.crystals;
  const matBefore = g.journey.materials[island];

  // Kill hero and simulate repeated lethal hits / zero-HP writes during collapse
  g.state.hero.hp = 0;
  for (let i = 0; i < 20; i++) {
    g.state.hero.hp = 0;
    stepN(g, 1);
  }
  assert.equal(g.state.hero.phase, "dead");
  assert.ok(g.state.hero.phaseT >= 19, "dead timer must keep advancing instead of resetting on repeated zero HP");

  // Finish collapse & fade-in
  stepN(g, CAMP_FADE_OUT_TICKS + CAMP_FADE_IN_TICKS);
  assert.equal(g.journey.region, "land");
  assert.equal(g.state.hero.phase, "idle");
  assert.equal(g.state.hero.hp, 100);
  assert.equal(g.state.campReturn, undefined);
  assert.equal(g.journey.crystals, crystalsBefore, "crystals must not be deducted");
  assert.equal(g.journey.materials[island], matBefore, "materials must not be deducted");
  assert.equal(g.journey.blessing, 1, "assist blessing increments at most once per KO");

  // Verify fade curves & helper strictly terminate
  assert.equal(campFadeOutOpacity(0), 0);
  assert.equal(campFadeOutOpacity(CAMP_FADE_OUT_TICKS), 1);
  assert.equal(campFadeInOpacity(0), 1);
  assert.equal(campFadeInOpacity(CAMP_FADE_IN_TICKS), 0);
  let tr: ReturnType<typeof advanceCampFadeIn> = {
    phase: "fade-in",
    age: 0,
    duration: CAMP_FADE_IN_TICKS,
    opacity: 1,
    target: selectCampRespawnTarget(island, bossSite, g.journey.flags),
  };
  let ticks = 0;
  while (tr && ticks < 200) {
    tr = advanceCampFadeIn(tr);
    ticks++;
  }
  assert.equal(tr, undefined, "fade-in must terminate in finite ticks");
  assert.ok(ticks <= CAMP_FADE_IN_TICKS, `fade-in terminated in ${ticks} ticks`);
  assert.ok(CAMP_RESPAWN_GUARD_TICKS > 0);
});

test("T-EDG-010 negative 2: unlocked/unvisited islands are never jumped to on KO (land or sea)", () => {
  const g = new CampaignGame("low");
  g.start();
  // Fresh journey: only morning-moss visited, zero keys
  assert.deepEqual(g.journey.visited, ["morning-moss"]);
  assert.deepEqual(g.journey.keys, []);

  // Even if hero dies at the easternmost skirmish point of morning-moss, must stay on morning-moss
  const skirmish = siteOf("morning-moss", "skirmish")!;
  const target = selectCampRespawnTarget("morning-moss", skirmish, g.journey.flags);
  assert.equal(target.island, "morning-moss");

  // Trigger KO while on sea near morning-moss dock
  g.journey.region = "sea";
  g.journey.travel = "boat";
  g.state.hero.hp = 0;
  stepN(g, CAMP_FADE_OUT_TICKS + CAMP_FADE_IN_TICKS + 4);

  assert.equal(g.journey.island, "morning-moss", "must stay on current unlocked island");
  assert.equal(g.journey.region, "land");
  assert.deepEqual(g.journey.visited, ["morning-moss"], "must not unlock or visit other islands");
  assert.equal(g.state.hero.hp, 100);
  assert.equal(g.state.campReturn, undefined);
});
