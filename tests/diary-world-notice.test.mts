import test from "node:test";
import assert from "node:assert/strict";
import { CampaignGame } from "../src/game/campaign.ts";
import { readyPhysics } from "../src/game/physics.ts";
import { hud, sampleHUD } from "../src/game/ui-store.ts";
import { ARCHIPELAGO, MOON_TIDE_GATE } from "../src/islands/world.ts";
import { fixture, mount } from "./armor-019-play.ts";
import { button, goSite, input, route } from "./route-tools.ts";

await readyPhysics();
const moon = fixture("guard-019-moon.json")["moon-first-ordinary-block"];
function firstFight() {
  const g = mount(moon, "boss");
  button(g, "interact");
  assert.equal(g.state.boss?.id, "crab-king");
  assert.match(g.message, /西侧双灯之间可随时撤退/);
  assert.ok(g.state.tick < g.messageUntil);
  return g;
}
function hint(g: CampaignGame) {
  sampleHUD(g, "keys");
  return hud.getState().hint;
}

test("a rejected diary and an ordinary pause/resume keep the current encounter notice and its deadline", () => {
  const g = firstFight();
  try {
    const text = g.message, expiry = g.messageUntil, epoch = g.state.epoch, before = g.diary();
    g.pause(true);
    const wrong = structuredClone(moon.book);
    wrong.hero.x = 333; wrong.hero.z = 555; // valid shape, not an allowable landing
    assert.equal(g.load(wrong), false);
    g.start();
    assert.equal(g.state.epoch, epoch);
    assert.equal(g.messageUntil, expiry);
    assert.equal(g.message, text);
    assert.equal(hint(g), text);
    assert.deepEqual(g.diary(), before);
  } finally { g.dispose(); }
});

test("land and sea diary epochs drop the prior encounter notice; destination context, new notices and keeper history survive", () => {
  const g = firstFight(), writer = new CampaignGame("low");
  try {
    writer.start();
    goSite(writer, "dock"); button(writer, "interact");
    while (writer.journey.transition) writer.step(input());
    const sea = writer.diary();
    route(writer, ARCHIPELAGO["purple-bell"].dock.water, .25);
    button(writer, "interact");
    while (writer.journey.transition) writer.step(input());
    goSite(writer, "rest");
    const shore = writer.diary();
    assert.equal(shore.journey!.island, "purple-bell");
    assert.equal(shore.keeperLogVersion, 1);
    for (const dest of [shore, sea]) {
      const before = g.message, ep = g.state.epoch;
      assert.ok(before && g.state.tick < g.messageUntil);
      assert.ok(g.load(dest)); assert.ok(g.state.epoch > ep);
      assert.notEqual(hint(g), before);
      assert.ok(!g.message || g.messageUntil <= g.state.tick);
      // Compare the full save to the same loader on a fresh world, not to a
      // manually normalised list (ordinary migration/normalisation is allowed).
      const clean = new CampaignGame("low");
      try { assert.ok(clean.load(dest)); assert.deepEqual(g.diary(), clean.diary()); }
      finally { clean.dispose(); }
      if (dest === shore) {
        assert.deepEqual(g.diary().journey?.keeperTalk, shore.journey?.keeperTalk);
        assert.equal(g.diary().keeperLogVersion, 1);
        assert.equal(g.state.context?.id, "rest");
        button(g, "interact");
        assert.match(hint(g), /歇脚喝茶/); assert.ok(g.state.tick < g.messageUntil);
      } else { assert.equal(g.journey.region, "sea"); assert.notEqual(hint(g), ""); }
    }
  } finally { g.dispose(); writer.dispose(); }
});

test("same-island legacy restore retains its own recovery warning, not an old fight notice or a new save marker", () => {
  const g = firstFight();
  try {
    const old = structuredClone(moon.book);
    const chamber = ARCHIPELAGO["moon-shell"].sites.find(s => s.kind === "chest")!;
    old.hero.x = chamber.x; old.hero.z = chamber.z;
    assert.ok(!old.keeperLogVersion && !old.journey!.keeperTalk);
    const epoch = g.state.epoch;
    assert.ok(g.load(old)); assert.ok(g.state.epoch > epoch);
    assert.equal(hint(g), MOON_TIDE_GATE.label + "尚未打开，已落在入口外。游记和物资保留。");
    assert.ok(g.state.tick < g.messageUntil);
    assert.equal(g.state.hero.x, MOON_TIDE_GATE.safeReturn.x);
    assert.equal(g.state.hero.z, MOON_TIDE_GATE.safeReturn.z);
    assert.equal(g.diary().keeperLogVersion, undefined);
    assert.deepEqual(g.journey.flags, old.journey!.flags);
    assert.deepEqual(g.journey.keys, old.journey!.keys);
    // Same-island normal import also invalidates the prior recovery notice.
    assert.ok(g.load(moon.book));
    assert.ok(!g.message || g.messageUntil <= g.state.tick);
    assert.equal(g.state.context?.id, "boss");
  } finally { g.dispose(); }
});
