import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { InstancedMesh, MeshBasicMaterial, Object3D, OctahedronGeometry } from "three";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { objective, WalkNotes } from "../src/presentation/quest.ts";
import { QuestPreference, GUIDE_TAP_GAP_MS } from "../src/presentation/quest-preferences.ts";
import { QUEST_TRAIL_MAX_DOTS, createQuestTrailCache, stepQuestTrailFrame } from "../src/presentation/quest-trail-frame.ts";
import { setTrail, readTrail, clearTrail } from "../src/presentation/trail-link.ts";
import { input } from "./route-tools.ts";

await readyPhysics();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

function makeTrailMeshes() {
  const geo = new OctahedronGeometry(1, 0);
  const matDark = new MeshBasicMaterial({ color: "#22564d" });
  const matLit = new MeshBasicMaterial({ color: "#fff3a1" });
  const base = new InstancedMesh(geo, matDark, QUEST_TRAIL_MAX_DOTS);
  const glow = new InstancedMesh(geo, matLit, QUEST_TRAIL_MAX_DOTS);
  base.count = 0;
  glow.count = 0;
  base.visible = false;
  glow.visible = false;
  return {
    base,
    glow,
    dummy: new Object3D(),
    cache: createQuestTrailCache(),
    dispose() {
      geo.dispose();
      matDark.dispose();
      matLit.dispose();
    },
  };
}

test("T-CHK-033: single click turns ground guide dots ON; second click immediately extinguishes all dots on the exact frame", () => {
  const storage = makeMemoryStorage();
  const pref = new QuestPreference(storage);
  const game = new CampaignGame("low");
  const notes = new WalkNotes();
  const meshes = makeTrailMeshes();

  try {
    game.start();
    game.step(input());
    const state = game.state;
    const goal = objective(state, "keys", notes);
    assert.ok(goal.target, "starting quest goal must provide a valid ground target");

    // Start from OFF state
    const off0 = pref.toggleGuide(100);
    assert.equal(off0?.lights, false);
    setTrail(state, pref.value.lights, goal);
    stepQuestTrailFrame(state, readTrail(state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
    assert.equal(meshes.base.visible, false);
    assert.equal(meshes.glow.visible, false);
    assert.equal(meshes.base.count, 0);
    assert.equal(meshes.glow.count, 0);
    assert.deepEqual(meshes.base.userData.waypoints, []);

    // Click #1 (OFF -> ON): ground dots illuminate immediately on the first frame
    const on1 = pref.toggleGuide(100 + GUIDE_TAP_GAP_MS);
    assert.equal(on1?.lights, true);
    setTrail(state, pref.value.lights, goal);
    stepQuestTrailFrame(state, readTrail(state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);

    assert.equal(meshes.base.visible, true, "footing layer must be visible immediately when toggled ON");
    assert.equal(meshes.glow.visible, true, "glow layer must be visible immediately when toggled ON");
    assert.ok(meshes.base.count > 0, `expected >0 guide dots when ON, got ${meshes.base.count}`);
    assert.equal(meshes.glow.count, meshes.base.count, "footing and glow dot counts must match");
    assert.equal(
      (meshes.base.userData.waypoints as unknown[]).length,
      meshes.base.count,
      "userData.waypoints length must match active dot count",
    );

    // Click #2 (ON -> OFF): ALL ground dots extinguish on the VERY NEXT single frame with zero residue
    const off2 = pref.toggleGuide(100 + GUIDE_TAP_GAP_MS * 2);
    assert.equal(off2?.lights, false);
    setTrail(state, pref.value.lights, goal);
    stepQuestTrailFrame(state, readTrail(state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);

    assert.equal(meshes.base.visible, false, "footing layer must be hidden on the exact OFF frame");
    assert.equal(meshes.glow.visible, false, "glow layer must be hidden on the exact OFF frame");
    assert.equal(meshes.base.count, 0, "footing InstancedMesh.count must be strictly 0 on the exact OFF frame");
    assert.equal(meshes.glow.count, 0, "glow InstancedMesh.count must be strictly 0 on the exact OFF frame");
    assert.deepEqual(meshes.base.userData.waypoints, [], "userData.waypoints must be cleared to [] on OFF");
    assert.equal(meshes.cache.points.length, 0, "cached points must be cleared on OFF");

    // Multi-cycle idempotence at the exact same hero position (OFF -> ON -> OFF -> ON -> OFF)
    let now = 100 + GUIDE_TAP_GAP_MS * 3;
    for (const expectedOn of [true, false, true, false]) {
      const next = pref.toggleGuide(now);
      now += GUIDE_TAP_GAP_MS;
      assert.equal(next?.lights, expectedOn);
      setTrail(state, pref.value.lights, goal);
      stepQuestTrailFrame(state, readTrail(state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
      assert.equal(meshes.base.visible, expectedOn);
      assert.equal(meshes.glow.visible, expectedOn);
      if (expectedOn) {
        assert.ok(meshes.base.count > 0 && meshes.glow.count === meshes.base.count);
      } else {
        assert.equal(meshes.base.count, 0);
        assert.equal(meshes.glow.count, 0);
        assert.deepEqual(meshes.base.userData.waypoints, []);
      }
    }
  } finally {
    clearTrail(game.state);
    meshes.dispose();
    game.dispose();
  }
});

test("T-CHK-033 negative guard: while OFF, hero movement, goal advancement, and save-load/new-game never re-light dots", () => {
  const storage = makeMemoryStorage();
  const pref = new QuestPreference(storage);
  const game = new CampaignGame("low");
  const notes = new WalkNotes();
  const meshes = makeTrailMeshes();

  try {
    game.start();
    game.step(input());

    // Explicitly turn guide OFF
    assert.equal(pref.toggleGuide(500)?.lights, false);
    const goal1 = objective(game.state, "touch", notes);
    setTrail(game.state, pref.value.lights, goal1);
    stepQuestTrailFrame(game.state, readTrail(game.state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
    assert.equal(meshes.base.visible, false);
    assert.equal(meshes.base.count, 0);

    // 1. Hero moves across multiple ticks while OFF -> dots stay strictly extinguished
    const startX = game.state.hero.x;
    for (let i = 0; i < 20; i++) {
      game.step(input({ x: 1, z: 0 }));
      setTrail(game.state, pref.value.lights, objective(game.state, "touch", notes));
      stepQuestTrailFrame(game.state, readTrail(game.state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
      assert.equal(meshes.base.visible, false);
      assert.equal(meshes.glow.visible, false);
      assert.equal(meshes.base.count, 0);
      assert.equal(meshes.glow.count, 0);
    }
    assert.ok(Math.abs(game.state.hero.x - startX) > 0.05, "hero should have moved during negative test");

    // 2. Quest goal advances (skipping route stop) while OFF -> dots never secretly turn on
    notes.skip(game.journey);
    const goal2 = objective(game.state, "touch", notes);
    assert.notEqual(goal2.id, goal1.id, "quest goal should have advanced");
    setTrail(game.state, pref.value.lights, goal2);
    stepQuestTrailFrame(game.state, readTrail(game.state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
    assert.equal(meshes.base.visible, false);
    assert.equal(meshes.glow.visible, false);
    assert.equal(meshes.base.count, 0);
    assert.equal(meshes.glow.count, 0);

    // 3. Save & reload + recreated QuestPreference -> stays deterministically OFF with zero dirty residue
    const saved = game.diary();
    assert.ok(game.load(saved));
    game.start();
    game.step(input());
    const reloadedPref = new QuestPreference(storage);
    assert.equal(reloadedPref.value.lights, false, "reloaded QuestPreference must keep guide OFF");
    setTrail(game.state, reloadedPref.value.lights, objective(game.state, "keys", new WalkNotes()));
    stepQuestTrailFrame(game.state, readTrail(game.state), meshes.base, meshes.glow, meshes.cache, meshes.dummy);
    assert.equal(meshes.base.visible, false);
    assert.equal(meshes.glow.visible, false);
    assert.equal(meshes.base.count, 0);
    assert.equal(meshes.glow.count, 0);
    assert.deepEqual(meshes.base.userData.waypoints, []);
  } finally {
    clearTrail(game.state);
    meshes.dispose();
    game.dispose();
  }
});

test("T-CHK-033 UI & accessibility sync contract: TaskCard, PaperPresentation, QuestTrail, and touch z-index isolation", () => {
  const questPanels = read("src/presentation/QuestPanels.tsx");
  const presentation = read("src/presentation/PaperPresentation.tsx");
  const questTrail = read("src/presentation/QuestTrail.tsx");
  const thumbCss = read("src/presentation/thumb-deck.css");

  // TaskCard binds highlight state, aria-pressed, aria-label, and label text to the same `on` prop
  assert.match(questPanels, /data-guide=\{on\?"lit":"unlit"\}/);
  assert.match(questPanels, /className="q-task-switch"\s+\{\.\.\.tap\(toggle\)\}\s+aria-pressed=\{on\}/);
  assert.match(questPanels, /aria-label=\{'当前任务：'\+g\.title\+'，'\+\(on\?'关闭引路':'开启引路'\)\}/);
  assert.match(questPanels, /className=\{'q-toggle'\+\(!on\?' q-off':''\)\}><GuideLamp on=\{on\}\/>\{on\?'引路开':'引路关'\}/);

  // PaperPresentation commits setTrail synchronously in useLayoutEffect before paint/useFrame
  assert.match(
    presentation,
    /useLayoutEffect\(\(\)=>\{if\(!s\)return;setTrail\(s,playing&&questView\.lights,currentGoal\);return\(\)=>clearTrail\(s\);\},\[s,playing,questView\.lights,sceneKey\]\)/,
    "PaperPresentation must sync setTrail(s, playing && questView.lights, currentGoal) in useLayoutEffect and clear on unmount",
  );

  // QuestTrail mounts both InstancedMesh layers with count={0} and visible={false}
  assert.match(questTrail, /name="quest\.path\.footing"[^>]*count=\{0\}[^>]*visible=\{false\}/);
  assert.match(questTrail, /name="quest\.path\.lights"[^>]*count=\{0\}[^>]*visible=\{false\}/);

  // Touch task card sits above left virtual stick pickup area (z-index: 1) so taps never leak to stick
  assert.match(thumbCss, /\.q-touch\s+\.q-task\s*\{\s*z-index\s*:\s*1\s*;\s*\}/);
});
